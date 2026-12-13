// TensorLupa на Cloudflare: статика отдаётся сама (assets), сюда приходят только /api/*.
//   POST /api/run      — студия написала историю: +1 прогон. Тело не нужно, номер браузера не отправляется
//   GET  /api/stats    — { runs } для главной
//   POST /api/contact  — форма связи: письмо автору через привязку send_email (MAIL) на адрес CONTACT_TO
// Счётчик — один Durable Object: он обрабатывает запросы строго по очереди, поэтому одновременные «+1» не теряются.
// Личных данных нет: хранится одно число. Текст историй, слова и адрес страницы не отправляются.
// Защита от накрутки и спама: лимиты в минуту и в час с одного адреса. Адрес хранится только в памяти объекта,
// в виде хеша, и забывается вместе с окном лимита. До 2026-12 счётчик хранил случайный номер браузера (mq.uid);
// таблица с этими номерами удаляется при первом запуске объекта (см. constructor).

import { DurableObject } from 'cloudflare:workers';
import { EmailMessage } from 'cloudflare:email';

const RUN_LIMIT = 60;        // прогонов в минуту с одного адреса: живой человек с кубиком до этого не доходит
const MAIL_LIMIT = 5;        // писем в час с одного адреса
const MAIL_DAY = 100;        // писем в сутки всего: чтобы бот с многих адресов не завалил ящик
const SITES = /^https:\/\/(www\.)?tensorlupa\.com$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const stub = env.COUNTER.get(env.COUNTER.idFromName('global'));
    if (url.pathname === '/api/stats' && request.method === 'GET') {
      return json(await stub.stats(), { 'cache-control': 'public, max-age=30' });
    }
    const ip = await hash(request.headers.get('cf-connecting-ip') || '');
    if (url.pathname === '/api/run' && request.method === 'POST') {
      const ok = await stub.run(ip);
      return json({ ok }, {}, ok ? 200 : 429);
    }
    if (url.pathname === '/api/contact' && request.method === 'POST') return contact(request, env, stub, ip);
    return json({ error: 'not found' }, {}, 404);
  },
};

// Форма связи. Ответы: ok, invalid (поле не прошло проверку), limit (слишком часто), off (почта не настроена), fail.
async function contact(request, env, stub, ip) {
  const origin = request.headers.get('origin') || '';
  if (!SITES.test(origin)) return json({ ok: false, error: 'origin' }, {}, 403);
  let f = {};
  try { f = await request.json(); } catch { /* пустое тело */ }
  const s = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, n);
  const name = s(f.name, 100).replace(/\s+/g, ' '), email = s(f.email, 254), message = s(f.message, 5000);
  // ловушки для ботов: скрытое поле заполнено или форма отправлена быстрее, чем человек успел бы её прочитать.
  // Боту отвечаем «ok», чтобы он не подбирал обход
  if (f.website || !(Number(f.t) >= 3000)) return json({ ok: true });
  if (!/^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(email) || message.length < 10) return json({ ok: false, error: 'invalid' }, {}, 400);
  if (!env.MAIL || !env.CONTACT_TO) return json({ ok: false, error: 'off' }, {}, 503);
  if (!(await stub.mail(ip))) return json({ ok: false, error: 'limit' }, {}, 429);
  const from = env.CONTACT_FROM || 'form@tensorlupa.com';
  const lang = /^[a-z]{2}$/.test(f.lang) ? f.lang : '';
  const body = `${message}\n\n-- \n${name || '(no name)'} <${email}>\n${lang ? `lang: ${lang}\n` : ''}tensorlupa.com/contact\n`;
  try {
    await env.MAIL.send(new EmailMessage(from, env.CONTACT_TO, mime({ from, to: env.CONTACT_TO, replyTo: email, name, body })));
    return json({ ok: true });
  } catch (e) {
    console.error('contact:', e && e.message);
    return json({ ok: false, error: 'fail' }, {}, 502);
  }
}

// Письмо в формате MIME: текст в base64, UTF-8. В заголовки идут только проверенные значения без переводов строк,
// имя отправителя формы только внутри закодированной темы.
function mime({ from, to, replyTo, name, body }) {
  const b64 = (str) => { let bin = ''; for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b); return btoa(bin); };
  const lines = b64(body).match(/.{1,76}/g) || [];
  return [
    `From: TensorLupa <${from}>`,
    `To: <${to}>`,
    `Reply-To: <${replyTo}>`,
    `Subject: =?UTF-8?B?${b64(`TensorLupa: ${name || replyTo}`)}?=`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@tensorlupa.com>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    ...lines,
    '',
  ].join('\r\n');
}

export class Counter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`DROP TABLE IF EXISTS users;
                   CREATE TABLE IF NOT EXISTS totals (k TEXT PRIMARY KEY, v INTEGER);
                   INSERT OR IGNORE INTO totals VALUES ('runs', 0);`);
    this.recent = new Map();                               // ключ → { окно, сколько, когда забыть } — только в памяти
  }
  // окно лимита: win — номер минуты, часа или суток, ms — его длина. Записи старше своего окна стираются не реже
  // раза в 10 секунд, поэтому хеш адреса не живёт в памяти дольше окна (и не дольше жизни объекта)
  limited(key, win, ms, limit) {
    const now = Date.now();
    if (now - (this.purged || 0) > 10000) { this.purged = now; for (const [k, v] of this.recent) if (v.exp <= now) this.recent.delete(k); }
    const r = this.recent.get(key);
    if (!r || r.win !== win) { this.recent.set(key, { win, n: 1, exp: (win + 1) * ms }); return false; }
    return ++r.n > limit;
  }
  async run(ipHash) {
    if (this.limited('r' + ipHash, Math.floor(Date.now() / 60000), 60000, RUN_LIMIT)) return false;
    this.sql.exec(`UPDATE totals SET v = v + 1 WHERE k = 'runs'`);
    return true;
  }
  async mail(ipHash) {
    const H = 3600000, D = 86400000;
    return !this.limited('m' + ipHash, Math.floor(Date.now() / H), H, MAIL_LIMIT) && !this.limited('mail-day', Math.floor(Date.now() / D), D, MAIL_DAY);
  }
  async stats() {
    return { runs: this.sql.exec(`SELECT v FROM totals WHERE k = 'runs'`).one().v };
  }
}

const json = (obj, headers = {}, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...headers } });

async function hash(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tensorlupa:' + s));
  return [...new Uint8Array(d).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
