// TensorLupa на Cloudflare: статика отдаётся сама (assets), сюда приходят только /api/*.
//   POST /api/run      — студия написала историю: +1 прогон. Тело не нужно, номер браузера не отправляется
//   GET  /api/stats    — { runs } для главной
//   POST /api/contact  — форма связи: письмо автору через привязку send_email (MAIL) на адрес CONTACT_TO
//   POST /api/ev       — событие воронки (Э2): имя и несколько коротких меток из списка ниже, без номера браузера и адреса
//   /admin/*           — закрытые страницы для автора (HTML), сейчас /admin/stats
//   /api/admin/*       — закрытое API для автора (JSON), сейчас /api/admin/stats
//   Обе части закрыты Cloudflare Access (приложение «TensorLupa admin»), и воркер сам проверяет токен входа
//   (worker/access.js) один раз для всего, что под ними: новый адрес админки защищён без отдельного кода.
// Счётчик — один Durable Object: он обрабатывает запросы строго по очереди, поэтому одновременные «+1» не теряются.
// Личных данных нет: хранится одно число. Текст историй, слова и адрес страницы не отправляются.
// Защита от накрутки и спама: лимиты в минуту и в час с одного адреса. Адрес хранится только в памяти объекта,
// в виде хеша, и забывается вместе с окном лимита. До 2026-12 счётчик хранил случайный номер браузера (mq.uid);
// таблица с этими номерами удаляется при первом запуске объекта (см. constructor).

import { DurableObject } from 'cloudflare:workers';
import { EmailMessage } from 'cloudflare:email';
import { accessEmail } from './access.js';

const RUN_LIMIT = 60;        // прогонов в минуту с одного адреса: живой человек с кубиком до этого не доходит
const MAIL_LIMIT = 5;        // писем в час с одного адреса
const MAIL_DAY = 100;        // писем в сутки всего: чтобы бот с многих адресов не завалил ящик
const EV_LIMIT = 300;        // событий в минуту с одного адреса
const SITES = /^https:\/\/(www\.)?tensorlupa\.com$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname;
    const admin = path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');
    if (!admin && !path.startsWith('/api/')) return env.ASSETS.fetch(request);
    const stub = env.COUNTER.get(env.COUNTER.idFromName('global'));
    if (admin) return adminRoute(request, env, stub, url);
    if (url.pathname === '/api/stats' && request.method === 'GET') {
      return json(await stub.stats(), { 'cache-control': 'public, max-age=30' });
    }
    const ip = await hash(request.headers.get('cf-connecting-ip') || '');
    if (url.pathname === '/api/run' && request.method === 'POST') {
      const ok = await stub.run(ip);
      return json({ ok }, {}, ok ? 200 : 429);
    }
    if (url.pathname === '/api/contact' && request.method === 'POST') return contact(request, env, stub, ip);
    if (url.pathname === '/api/ev' && request.method === 'POST') return ev(request, stub, ip);
    return json({ error: 'not found' }, {}, 404);
  },
};

// ---------------------------------------------------------------- воронка (Э2)
// Событие — имя из EV и метки из его списка. Значение метки — короткое слово [a-z0-9-], не больше 16 символов:
// так в базу не попадёт ни текст, ни адрес, ни номер. Хранится только число событий за день по каждому набору меток.
// Общие метки у всех событий: dev (phone, desktop) и lang (en, ru).
const COMMON = ['dev', 'lang'];
export const EV = {
  view: ['page'],                         // открыли страницу сайта или Docs
  click: ['page', 'from', 'to'],          // переход по ссылке: где стоит (from) и куда ведёт (to)
  s_open: ['via', 'model'],               // студия открыта: по присланной ссылке (link) или с нуля (fresh)
  s_ready: ['model'],                     // модель загрузилась
  tour_offer: [], tour_go: [], tour_no: [],
  // n — имя шага урока (web/lessons/intro.js), model — ветка урока (q3, q4); tour_act — задание шага выполнено
  tour_step: ['n', 'model'], tour_act: ['n', 'model'], tour_end: ['n', 'done', 'model'],
  s_story: ['tour', 'how', 'model'],      // первая история за открытие: своя (own) или сама (auto: по ссылке, в туре)
  s_explore: ['tour', 'how'],             // первый раз потрогали разбор: токен, перемотка, ползунок
  s_docs: ['tour', 'from'],               // открыли статью Docs из студии
  share_open: ['tour'], share_do: ['how', 'page'],   // page=home: «Отправить себе ссылку» на главной с телефона
  l_story: ['how'],                       // главная: история первого экрана, live или запись (rec-slow, rec-fail, rec-touch)
  s_local: [],                            // в студию загрузили свою модель
  s_model: ['to'], s_mode: ['to'], s_view: ['v'],
  flash_pick: ['m'], flash_connect: ['m'], flash_done: ['m'],
  contact_sent: [],
};
async function ev(request, stub, ip) {
  const origin = request.headers.get('origin') || '';
  if (!SITES.test(origin)) return new Response(null, { status: 204 });
  let b = {};
  try { const t = await request.text(); if (t.length > 600) return new Response(null, { status: 204 }); b = JSON.parse(t); } catch { return new Response(null, { status: 204 }); }
  const keys = EV[b.e];
  if (!keys) return new Response(null, { status: 204 });
  const tags = [];
  for (const k of [...COMMON, ...keys].sort()) {
    const v = b[k];
    if (v === undefined || v === null || v === '') continue;
    const sv = String(v);
    if (!/^[a-z0-9-]{1,16}$/.test(sv)) return new Response(null, { status: 204 });
    tags.push(k + '=' + sv);
  }
  await stub.ev(ip, b.e, tags.join('&'));
  return new Response(null, { status: 204 });
}

// Админка: сначала вход (без верного токена Access — 403 на любой адрес), потом маршрут.
async function adminRoute(request, env, stub, url) {
  const nostore = { 'cache-control': 'no-store' };
  if (!(await accessEmail(request, env))) return new Response('Forbidden', { status: 403, headers: nostore });
  const p = url.pathname.replace(/\/$/, '');
  if (request.method !== 'GET') return json({ error: 'not found' }, nostore, 404);
  if (p === '/admin') return Response.redirect(url.origin + '/admin/stats', 302);
  const days = Math.max(1, Math.min(90, Number(url.searchParams.get('days')) || 7));
  if (p === '/api/admin/stats') return json({ days, rows: await stub.evRows(days) }, nostore);
  if (p === '/admin/stats') {
    return new Response(statsHtml(days, await stub.evRows(days)), { headers: { 'content-type': 'text/html; charset=utf-8', ...nostore, 'x-robots-tag': 'noindex' } });
  }
  return p.startsWith('/api/') ? json({ error: 'not found' }, nostore, 404) : new Response('Not found', { status: 404, headers: nostore });
}

// Строки вида { day, e, k, n } превращаются в воронки. Шаги считаются как число событий; переход — доля от предыдущего шага.
function statsHtml(days, rows) {
  const tag = (k) => Object.fromEntries(k ? k.split('&').map((x) => x.split('=')) : []);
  const R = rows.map((r) => ({ ...r, t: tag(r.k) }));
  const sum = (e, f = () => true) => R.filter((r) => r.e === e && f(r.t)).reduce((a, r) => a + r.n, 0);
  const by = (e, key, f = () => true) => { const m = {}; for (const r of R) if (r.e === e && f(r.t)) { const v = r.t[key] ?? '·'; m[v] = (m[v] || 0) + r.n; } return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '');
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const funnel = (title, steps, note = '') => `<section><h2>${esc(title)}</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}<table><tr><th>шаг</th><th>число</th><th>от предыдущего</th></tr>` +
    steps.map(([name, n], i) => `<tr><td>${esc(name)}</td><td class="n">${n}</td><td class="p">${i ? pct(n, steps[i - 1][1]) : ''}</td></tr>`).join('') + '</table></section>';
  const split = (title, e, key, f) => { const list = by(e, key, f); const tot = list.reduce((a, x) => a + x[1], 0);
    return `<section><h2>${esc(title)}</h2><table><tr><th>${esc(key)}</th><th>число</th><th>доля</th></tr>` + list.map(([v, n]) => `<tr><td>${esc(v)}</td><td class="n">${n}</td><td class="p">${pct(n, tot)}</td></tr>`).join('') + '</table></section>'; };
  const click = (f) => sum('click', f);
  const toStudio = (t) => t.to === 'studio' || t.to === 'studio-q4';
  const own = (t) => t.how === 'own';
  const tours = ['took', 'declined', 'pending', 'none'];
  const tourCol = (e, f = () => true) => tours.map((x) => sum(e, (t) => t.tour === x && f(t)));
  const tourTable = `<section><h2>Студия по туру</h2><p class="note">took: прошли тур в этом открытии; declined: отказались; pending: предложение висело без ответа; none: предложения не было (уже видели тур или телефон).</p><table><tr><th>шаг</th>${tours.map((x) => `<th>${x}</th>`).join('')}</tr>` +
    [['своя история', tourCol('s_story', own)], ['разбор', tourCol('s_explore')], ['Docs из студии', tourCol('s_docs')], ['открыли «Поделиться»', tourCol('share_open')]]
      .map(([n, c]) => `<tr><td>${n}</td>${c.map((v) => `<td class="n">${v}</td>`).join('')}</tr>`).join('') + '</table></section>';
  const daysList = [...new Set(R.map((r) => r.day))].sort().reverse();
  const daily = `<section><h2>По дням</h2><table><tr><th>день</th><th>главная</th><th>→ студия</th><th>студия открыта</th><th>модель готова</th><th>своя история</th><th>разбор</th></tr>` +
    daysList.map((d) => { const D = (e, f = () => true) => R.filter((r) => r.day === d && r.e === e && f(r.t)).reduce((a, r) => a + r.n, 0);
      return `<tr><td>${d}</td><td class="n">${D('view', (t) => t.page === 'home')}</td><td class="n">${D('click', (t) => t.page === 'home' && toStudio(t))}</td><td class="n">${D('s_open')}</td><td class="n">${D('s_ready')}</td><td class="n">${D('s_story', own)}</td><td class="n">${D('s_explore')}</td></tr>`; }).join('') + '</table></section>';
  const body = [
    funnel('Основная воронка', [['открыли главную', sum('view', (t) => t.page === 'home')], ['с главной в студию', click((t) => t.page === 'home' && toStudio(t))],
      ['студия открыта', sum('s_open')], ['модель загрузилась', sum('s_ready')], ['своя история', sum('s_story', own)], ['потрогали разбор', sum('s_explore')], ['открыли Docs из студии', sum('s_docs')]],
      'Студию открывают и не с главной (Docs, ссылки), поэтому переход «главная → студия открыта» может быть больше 100%.'),
    split('С главной в студию: какой кнопкой', 'click', 'from', (t) => t.page === 'home' && toStudio(t)),
    split('Студия открыта: как', 's_open', 'via'), split('Студия открыта: модель', 's_open', 'model'), split('Студия открыта: устройство', 's_open', 'dev'),
    funnel('Тур', [['предложили', sum('tour_offer')], ['согласились', sum('tour_go')], ['дошли до конца', sum('tour_end', (t) => t.done === '1')]], `Отказались: ${sum('tour_no')}.`),
    split('Тур: на каком шаге вышли', 'tour_end', 'n', (t) => t.done !== '1'),
    split('Тур: задание шага выполнено', 'tour_act', 'n'), split('Тур: модель', 'tour_step', 'model', (t) => t.n === 'what'),
    tourTable,
    split('Главная: история первого экрана', 'l_story', 'how'),
    split('Главная: «Отправить себе ссылку»', 'share_do', 'how', (t) => t.page === 'home'),
    funnel('Поделиться', [['своя история', sum('s_story', own)], ['открыли «Поделиться»', sum('share_open')], ['поделились', sum('share_do', (t) => !t.page)]], `Пришли по присланной ссылке: ${sum('s_open', (t) => t.via === 'link')}.`),
    split('Поделиться: как', 'share_do', 'how', (t) => !t.page),
    funnel('Своя модель', [['открыли блокнот Colab', click((t) => t.to === 'colab')], ['загрузили свою модель в студию', sum('s_local')]]),
    split('Colab: откуда', 'click', 'page', (t) => t.to === 'colab'),
    funnel('Docs', [['открыли Docs', sum('view', (t) => t.page === 'docs')], ['из Docs в студию', click((t) => t.page === 'docs' && toStudio(t))]]),
    funnel('Плата', [['открыли /flash', sum('view', (t) => t.page === 'flash')], ['нажали «Подключить плату»', sum('flash_connect')], ['установка завершилась', sum('flash_done')]]),
    split('Плата: модель', 'flash_connect', 'm'),
    funnel('Поддержка', [['переход на /support', click((t) => t.to === 'support')], ['открыли /support', sum('view', (t) => t.page === 'support')], ['Ko-fi', click((t) => t.to === 'kofi')], ['GitHub Sponsors', click((t) => t.to === 'sponsors')]],
      'Ko-fi и Sponsors считаются от открывших /support, каждый отдельно.'),
    split('Поддержка: со страницы', 'click', 'page', (t) => t.to === 'support'),
    split('Поддержка: из какого места', 'click', 'from', (t) => t.to === 'support'),
    split('Глубина: смена модели', 's_model', 'to'), split('Глубина: режим', 's_mode', 'to'), split('Глубина: окна', 's_view', 'v'),
    split('Уход на GitHub и Hugging Face', 'click', 'to', (t) => t.to === 'github' || t.to === 'hf'),
    funnel('Связь', [['открыли /contact', sum('view', (t) => t.page === 'contact')], ['письмо отправлено', sum('contact_sent')]]),
    daily,
  ].join('');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>TensorLupa: статистика</title><style>
body{margin:0;padding:24px;background:#16171b;color:#eceef2;font:15px/1.5 system-ui,sans-serif}h1{font-size:24px;margin:0 0 6px}
nav a{color:#f2b33d;margin-right:14px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:18px;margin-top:20px}
section{background:rgba(255,255,255,.05);border-radius:14px;padding:14px 16px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
h2{font-size:15px;margin:0 0 8px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:4px 6px;border-top:1px solid rgba(255,255,255,.07)}
th{color:#8b8f99;font-weight:500}.n,.p{text-align:right;font-variant-numeric:tabular-nums}.p{color:#f2b33d}.note{color:#8b8f99;font-size:13px;margin:0 0 8px}
</style></head><body><h1>Статистика TensorLupa</h1><nav>За: <a href="?days=1">сегодня</a><a href="?days=7">7 дней</a><a href="?days=30">30 дней</a><a href="?days=90">90 дней</a> · сейчас ${days} дн. · <a href="/api/admin/stats?days=${days}">json</a></nav>
<main>${body}</main></body></html>`;
}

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
                   INSERT OR IGNORE INTO totals VALUES ('runs', 0);
                   CREATE TABLE IF NOT EXISTS ev (day TEXT, e TEXT, k TEXT, n INTEGER, PRIMARY KEY (day, e, k));`);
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
  async ev(ipHash, e, k) {
    if (this.limited('e' + ipHash, Math.floor(Date.now() / 60000), 60000, EV_LIMIT)) return false;
    const day = new Date().toISOString().slice(0, 10);
    this.sql.exec(`INSERT INTO ev VALUES (?, ?, ?, 1) ON CONFLICT (day, e, k) DO UPDATE SET n = n + 1`, day, e, k);
    return true;
  }
  async evRows(days) {
    const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
    return this.sql.exec(`SELECT day, e, k, n FROM ev WHERE day >= ? ORDER BY day`, from).toArray();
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
