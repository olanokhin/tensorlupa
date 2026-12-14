// Страница прошивки: выбор модели и кнопка ESP Web Tools (vendor/esp-web-tools). Кнопка открывает системное окно выбора порта
// и пишет образ выбранной модели (firmware/manifest*.json, один файл со смещением 0) по Web Serial. Меню языка — в nav.js.
// Выбор модели живёт в адресе (?m=q4, как в студии): ссылку «прошить micro-qwen4» можно дать прямо.
// Тексты, которые у моделей разные, стоят в HTML оба (data-only="q3" / "q4"), видна та модель, что в html[data-m]:
// его ставит скрипт в <head> по адресу, а здесь — выбор человека. Без JavaScript видны обе.
import './nav.js';
import { track } from './track.js';
const M = { q3: 'firmware/manifest.json', q4: 'firmware/manifest-q4.json' };
const install = document.querySelector('esp-web-install-button');
function pick(m, push) {
  if (!M[m]) m = 'q3';
  document.documentElement.dataset.m = m;
  document.querySelectorAll('.flash-model').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.m === m)));
  install.setAttribute('manifest', M[m]);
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
