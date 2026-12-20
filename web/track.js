// Воронка (Э2): события на наш же сервер (tensorlupa.com/api/ev), без номера браузера, куки и адреса страницы.
// Событие — имя и несколько коротких меток из списка, который знает воркер (worker/index.js, EV): страница, кнопка,
// модель. Каждое событие уходит не больше одного раза за открытие страницы, поэтому переходы считаются как отношение
// соседних шагов. Ничего не хранится в браузере ради статистики.
// Не отправляется: на локальном сервере и в домашней сети, на workers.dev, из автоматических браузеров и с устройств,
// где задано localStorage.setItem('mq.nocount', '1') — те же правила, что у счётчика историй.

export function quiet() {
  if (/^(127\.0\.0\.1|localhost|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|.*\.local|.*\.workers\.dev)$/.test(location.hostname)) return true;
  if (navigator.webdriver) return true;
  try { if (localStorage.getItem('mq.nocount')) return true; } catch { /* без хранилища считаем как обычно */ }
  return false;
}
// для проверки на своём компьютере: localStorage.setItem('mq.evtest', '1') — события уходят и с localhost
const testing = (() => { try { return !!localStorage.getItem('mq.evtest'); } catch { return false; } })();

const sent = new Set();
const dev = () => (window.MQ_MOBILE ?? matchMedia('(max-width: 759px), (pointer: coarse)').matches) ? 'phone' : 'desktop';
const lang = () => window.MQ_LANG || (/^\/ru(\/|$)/.test(location.pathname) ? 'ru' : 'en');

// track('s_story', { how: 'own' }, 's_story') — третий аргумент: ключ «один раз за открытие» (по умолчанию имя + метки)
export function track(e, tags = {}, once) {
  const key = once || e + JSON.stringify(tags);
  if (sent.has(key)) return; sent.add(key);
  if (quiet() && !testing) return;
  const body = JSON.stringify({ e, dev: dev(), lang: lang(), ...tags });
  // статистика не должна мешать странице ни при каких условиях. referrerPolicy 'origin', а не 'no-referrer': при
  // no-referrer браузер шлёт заголовок Origin: null, и воркер отбросил бы событие; путь страницы не уходит и так
  try { fetch('/api/ev', { method: 'POST', body, keepalive: true, referrerPolicy: 'origin', headers: { 'content-type': 'text/plain' } }).catch(() => {}); } catch { /* — */ }
}

// Куда ведёт ссылка: короткое имя цели или '' (тогда клик не считается).
export function target(href) {
  let u; try { u = new URL(href, document.baseURI); } catch { return ''; }
  const h = u.hostname.replace(/^www\./, ''), p = u.pathname.replace(/^\/ru(?=\/)/, '');
  if (h === 'ko-fi.com') return 'kofi';
  if (h === 'github.com') return p.startsWith('/sponsors') ? 'sponsors' : 'github';
  if (h === 'huggingface.co') return 'hf';
  if (h === 'colab.research.google.com') return 'colab';
  if (h === 'calendar.google.com') return 'call';           // запись на 15-минутный звонок
  if (h === 'olanokhin.com') return 'olanokhin';
  if (h === 'linkedin.com') return 'linkedin';
  if (u.origin !== location.origin) return '';
  if (p.startsWith('/studio')) return u.searchParams.get('m') === 'q4' ? 'studio-q4' : 'studio';
  if (p.startsWith('/models/micro-qwen3')) return 'model-q3';
  if (p.startsWith('/models/micro-qwen4')) return 'model-q4';
  if (p.startsWith('/docs')) return 'docs';
  if (p.startsWith('/support')) return 'support';
  if (p.startsWith('/flash')) return 'flash';
  if (p.startsWith('/contact')) return 'contact';
  if (p.startsWith('/author')) return 'author';
  if (p.startsWith('/llm-visualization-tools')) return 'tools';
  return '';
}

// Где на странице стоит ссылка: шапка, подвал, первый экран (главная или вторая кнопка), трасса, видео, карточка
// модели, «С чего начать», блок автора, последняя кнопка страницы, статья Docs.
function area(a) {
  if (a.closest('header, .bar')) return 'header';
  if (a.closest('footer, .foot')) return 'footer';
  if (a.closest('.trace')) return 'trace';
  if (a.closest('.film-link')) return 'film';
  if (a.closest('.cta-end, .lp-end')) return 'end';
  // блоки главной (index.html): у каждого своя метка, чтобы вторую и последнюю белые кнопки и ссылки блоков различать
  const lp = a.closest('.lp-gain, .lp-who, .lp-usp, .lp-chip, .lp-own');
  if (lp) return lp.className.match(/lp-(gain|who|usp|chip|own)/)[1];
  const plan = a.closest('.plan');
  if (plan) return /qwen4/i.test(plan.textContent) ? 'plan-q4' : 'plan-q3';
  if (a.closest('.path')) return 'path';
  if (a.closest('.author')) return 'author';
  if (a.closest('.faq')) return 'faq';
  if (a.closest('.ap-hero')) return a.classList.contains('btn-open') ? 'hero-main' : 'hero-alt';
  if (a.closest('.hero')) return a.classList.contains('btn-open') ? 'hero-main' : a.classList.contains('btn-ghost') ? 'hero-alt' : 'hero';
  if (a.classList.contains('try-link')) return 'try';
  return 'body';
}

// Все переходы по ссылкам страницы одним обработчиком: событие click { page, from, to }. Средняя кнопка и Ctrl тоже.
export function trackClicks(page) {
  const on = (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
    if (a.hasAttribute('data-share')) return;   // на телефоне белая кнопка не ведёт в студию, а отправляет ссылку: share_do
    const to = target(a.href); if (!to) return;
    track('click', { page, from: area(a), to });
  };
  document.addEventListener('click', on, true);
  document.addEventListener('auxclick', (ev) => { if (ev.button === 1) on(ev); }, true);
}
