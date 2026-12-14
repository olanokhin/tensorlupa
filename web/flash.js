// Страница прошивки: выбор модели и кнопка ESP Web Tools (vendor/esp-web-tools). Кнопка открывает системное окно выбора порта
// и пишет образ выбранной модели (firmware/manifest*.json, один файл со смещением 0) по Web Serial. Меню языка — в nav.js.
// Выбор модели живёт в адресе (?m=q4, как в студии): ссылку «прошить micro-qwen4» можно дать прямо.
// Тексты, которые у моделей разные, лежат в словаре парами: ключ (micro-qwen3) и ключ.q4.
import './nav.js';
import { track } from './track.js';
const $ = (id) => document.getElementById(id), L = window.MQ_LANG || 'en';
const D = window.MQ_DICTS || {}, g = (k) => (D[L] && D[L][k]) ?? (D.en && D.en[k]);
const M = {
  q3: { manifest: 'firmware/manifest.json', wifi: 'micro-qwen3', file: 'micro-qwen3-esp32s3-v1.2.2.bin',
    rel: 'https://github.com/olanokhin/micro-qwen3-esp32/releases/tag/v1.2.2', repo: 'https://github.com/olanokhin/micro-qwen3-esp32' },
  q4: { manifest: 'firmware/manifest-q4.json', wifi: 'micro-qwen4', file: 'micro-qwen4-umolt-esp32s3-v1.0.0.bin',
    rel: 'https://github.com/olanokhin/micro-qwen4-umolt/releases/tag/v1.0.0', repo: 'https://github.com/olanokhin/micro-qwen4-umolt' },
};
const install = document.querySelector('esp-web-install-button');
function pick(m, push) {
  const c = M[m] || M.q3; if (!M[m]) m = 'q3';
  document.querySelectorAll('.flash-model').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.m === m)));
  install.setAttribute('manifest', c.manifest);
  $('wifi-name').textContent = c.wifi; $('cli-file').textContent = c.file; $('rel-link').href = c.rel; $('repo-link').href = c.repo;
  document.querySelectorAll('.flash-steps [data-i18n], .flash-more [data-i18n]').forEach((e) => {
    const k = e.dataset.i18n, v = m === 'q4' ? g(k + '.q4') ?? g(k) : g(k);
    if (typeof v === 'string') e.textContent = v;
  });
  if (push) { const u = new URL(location.href); if (m === 'q4') u.searchParams.set('m', 'q4'); else u.searchParams.delete('m'); history.replaceState(null, '', u); }
}
document.querySelectorAll('.flash-model').forEach((b) => b.addEventListener('click', () => { pick(b.dataset.m, true); track('flash_pick', { m: b.dataset.m }); }));
// воронка платы: нажали «Подключить плату», затем установка дошла до конца. Окно установки ESP Web Tools
// (ewt-install-dialog) появляется в body; его состояние смотрим раз в секунду, пока окно открыто.
const curM = () => document.querySelector('.flash-model[aria-checked="true"]')?.dataset.m || 'q3';
install.addEventListener('click', () => {
  const m = curM(); track('flash_connect', { m });
  const watch = setInterval(() => {
    const d = document.querySelector('ewt-install-dialog');
    if (d && d._installState && d._installState.state === 'finished') { track('flash_done', { m }); clearInterval(watch); }
    if (!d && performance.now() - t0 > 120000) clearInterval(watch);   // окно не открылось или закрыто: две минуты и хватит
  }, 1000), t0 = performance.now();
});
pick(new URLSearchParams(location.search).get('m') === 'q4' ? 'q4' : 'q3', false);
