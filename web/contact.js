// Форма связи (contact.html): поля уходят на /api/contact, воркер отправляет письмо автору (worker/index.js).
// Ловушки для ботов: скрытое поле website и время с открытия страницы (t, в мс): форма, отправленная быстрее трёх
// секунд, молча «уходит» в никуда. Сообщения об ошибках из словаря: contact.err.*
import { track } from './track.js';
const D = window.MQ_DICTS || {}, L = window.MQ_LANG || 'en';
const t = (k) => (D[L] && D[L][k]) || D.en[k] || k;
const form = document.getElementById('cf'), status = document.getElementById('cf-status'), btn = form.querySelector('button');
const opened = performance.now();
const say = (key, kind) => { status.textContent = t(key); status.className = 'cf-status' + (kind ? ' ' + kind : ''); };

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  if (!/^\S+@\S+\.\S{2,}$/.test(f.email.trim()) || f.message.trim().length < 10) return say('contact.err.invalid', 'err');
  btn.disabled = true; say('contact.sending');
  try {
    const r = await fetch('/api/contact', {
      method: 'POST', headers: { 'content-type': 'application/json' }, referrerPolicy: 'no-referrer',
      body: JSON.stringify({ ...f, t: Math.round(performance.now() - opened), lang: L }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { form.reset(); say('contact.ok', 'ok'); track('contact_sent'); }
    else say(`contact.err.${['invalid', 'limit', 'off'].includes(j.error) ? j.error : 'fail'}`, 'err');
  } catch { say('contact.err.fail', 'err'); }
  btn.disabled = false;
});
