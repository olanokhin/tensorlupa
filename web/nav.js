// Шапка страниц сайта: меню языка (тот же перечень, что в студии). Подключают главная, страницы моделей, /flash, /contact, /support.
// Выбор ведёт на эту же страницу в другом языке: / ↔ /ru/. Новый язык — словарь в i18n/ и строка в LANGS (i18n.js).
import { LANGS, langUrl } from './i18n.js';
import { track, trackClicks } from './track.js';
const $ = (id) => document.getElementById(id), L = window.MQ_LANG || 'en';
const D = window.MQ_DICTS || {}, t = (k) => (D[L] && D[L][k]) ?? (D.en && D.en[k]) ?? k;
const btn = $('lang'), menu = $('lang-menu');
if (btn && menu) {
  $('lang-code').textContent = L.toUpperCase();
  if (btn.dataset.i18nTitle) btn.title = t(btn.dataset.i18nTitle);
  menu.innerHTML = LANGS.map((x) => `<a role="menuitem" href="${langUrl(x.code)}" lang="${x.code}"${x.code === L ? ' aria-current="true"' : ''}>${x.name}</a>`).join('');
  const open = (on) => { menu.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.hidden); });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) open(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
}
// «Поддержать» в шапке: на узком экране видна только чашка, слово остаётся подсказкой и для экранных читалок
const sup = document.querySelector('.bar-support');
if (sup) { sup.title = t('foot.support'); sup.setAttribute('aria-label', t('foot.support')); }

// Воронка (track.js): какая это страница, событие «открыли» и все переходы по ссылкам
const path = location.pathname.replace(/^\/ru(?=\/|$)/, '') || '/';
export const PAGE = path === '/' ? 'home' : path.startsWith('/models/micro-qwen3') ? 'mq3' : path.startsWith('/models/micro-qwen4') ? 'mq4'
  : path.startsWith('/flash') ? 'flash' : path.startsWith('/support') ? 'support' : path.startsWith('/contact') ? 'contact' : path.startsWith('/author') ? 'author' : path.startsWith('/llm-visualization-tools') ? 'tools' : 'other';
track('view', { page: PAGE });
trackClicks(PAGE);

