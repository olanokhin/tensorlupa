// Главная и страницы моделей: живая трасса на первом экране, переключатель языка; на главной ещё видео и счётчик.
// Трасса — настоящая: первые 40 токенов истории seed 1111 (dragon, cookie, school), записанные движком студии на 8-битной версии с правилами по умолчанию (штраф за повторы, min-p 0.02),
// и на каждом шаге четыре самых вероятных кандидата. Модель здесь не загружается — страница лёгкая и для телефона.

const TRACE3 = [["Once",[["Once",1],["One",0],["The",0],["Lily",0]]],[" upon",[[" upon",1],[" there",0],[",",0],[" a",0]]],[" a",[[" a",1],[" time",0],[" the",0],[" an",0]]],[" time",[[" time",1],[" little",0],[" while",0],[" long",0]]],[",",[[",",0.966],[" there",0.034],[" in",0],[" a",0]]],[" there",[[" there",1],[" in",0],[" a",0],[" two",0]]],[" was",[[" was",1],[" were",0],[" lived",0],[" be",0]]],[" a",[[" a",1],[" an",0],[" two",0],[" another",0]]],[" little",[[" little",0.812],[" big",0.099],[" boy",0.061],[" school",0.029]]],[" girl",[[" girl",0.694],[" boy",0.306],[" school",0],[" duck",0]]],[" named",[[" named",1],[" called",0],[".",0],[" who",0]]],[" Lily",[[" Lily",1],[" Lucy",0],[" Sue",0],[" Sarah",0]]],[".",[[".",1],[" who",0],[" and",0],[".\n",0]]],[" She",[[" She",0.962],[" Lily",0.038],[" One",0],[" They",0]]],[" loved",[[" loved",1],[" had",0],[" was",0],[" liked",0]]],[" to",[[" to",1],[" playing",0],[" cookies",0],[" going",0]]],[" play",[[" play",0.707],[" eat",0.15],[" read",0.142],[" draw",0]]],[" with",[[" with",0.789],[" in",0.139],[" outside",0.072],[" at",0]]],[" her",[[" her",1],[" cookies",0],[" toys",0],[" cookie",0]]],[" toys",[[" toys",1],[" dolls",0],[" friends",0],[" toy",0]]],[" and",[[" and",0.968],[",",0.032],[".",0],[" in",0]]],[" eat",[[" eat",0.471],[" read",0.332],[" run",0.098],[" her",0.061]]],[" cookies",[[" cookies",0.363],[" snacks",0.286],[" yummy",0.184],[" candy",0.132]]],[".",[[".",1],[" with",0],[".\n",0],[",",0]]],[" One",[[" One",1],[" But",0],[" Her",0],[" She",0]]],[" day",[[" day",1],[" sunny",0],[" night",0],[" morning",0]]],[",",[[",",1],[" she",0],[" her",0],[" Lily",0]]],[" she",[[" she",0.514],[" Lily",0.435],[" her",0.051],[" while",0]]],[" went",[[" went",0.771],[" saw",0.136],[" was",0.054],[" found",0.039]]],[" to",[[" to",0.974],[" outside",0.026],[" for",0],[" on",0]]],[" school",[[" school",0.717],[" the",0.283],[" her",0],[" a",0]]],[" and",[[" and",0.603],[" with",0.298],[" to",0.1],[" because",0]]],[" saw",[[" saw",0.955],[" found",0.045],[" played",0],[" met",0]]],[" a",[[" a",0.748],[" her",0.252],[" an",0],[" many",0]]],[" dragon",[[" dragon",0.782],[" big",0.218],[" cookie",0],[" little",0]]],[".",[[".",0.494],[" on",0.381],[" in",0.125],[" with",0]]],[" The",[[" The",0.769],[" She",0.148],[" It",0.084],[" Her",0]]],[" dragon",[[" dragon",1],[" princess",0],[" knight",0],[" story",0]]],[" was",[[" was",1],[" said",0],[" had",0],[" looked",0]]],[" big",[[" very",0.456],[" big",0.39],[" scared",0.079],[" a",0.036]]]];
// micro-qwen4-UMoLT: первые 40 токенов истории seed 278 (dragon, cookie, school), 8 бит, правила студии по умолчанию для этой модели.
const TRACE4 = [["One",[["Once",0.872],["One",0.128],["The",0],["It",0]]],[" day",[[" day",1],[" morning",0],[" night",0],[" S",0]]],[",",[[",",1],[" a",0],[" there",0],[" in",0]]],[" a",[[" a",0.976],[" there",0.024],[" Mommy",0],[" it",0]]],[" little",[[" little",0.521],[" boy",0.409],[" big",0.046],[" girl",0.024]]],[" boy",[[" boy",0.799],[" girl",0.201],[" dragon",0],[" bird",0]]],[" named",[[" named",0.954],[" was",0.046],[" went",0],[" and",0]]],[" Tim",[[" Tim",1],[" Timmy",0],[" Tom",0],[" Jack",0]]],[" went",[[" went",0.964],[" was",0.036],[" had",0],[" wanted",0]]],[" to",[[" to",1],[" with",0],[" for",0],[" outside",0]]],[" school",[[" school",1],[" the",0],[" his",0],[" a",0]]],[".",[[".",1],[" with",0],[" for",0],[" and",0]]],[" He",[[" He",0.95],[" It",0.028],[" At",0.022],[" The",0]]],[" was",[[" was",0.841],[" had",0.109],[" saw",0.05],[" liked",0]]],[" very",[[" very",0.919],[" a",0.056],[" excited",0.025],[" happy",0]]],[" excited",[[" excited",0.532],[" happy",0.267],[" hungry",0.187],[" tired",0.015]]],[" because",[[" because",0.517],[" to",0.458],[".",0.025],[" for",0]]],[" he",[[" he",0.825],[" today",0.072],[" it",0.053],[" his",0.05]]],[" had",[[" had",0.651],[" was",0.156],[" loved",0.1],[" knew",0.077]]],[" a",[[" a",0.794],[" never",0.206],[" to",0],[" his",0]]],[" cookie",[[" cookie",0.908],[" big",0.053],[" new",0.039],[" fun",0]]],[" in",[[" in",1],[".",0],[" for",0],[" to",0]]],[" his",[[" his",1],[" the",0],[" her",0],[" front",0]]],[" bag",[[" bag",0.829],[" hand",0.132],[" pocket",0.039],[" back",0]]],[".",[[".",1],[".\n",0],["!",0],[" to",0]]],[" Tim",[[" He",0.499],[" The",0.319],[" Tim",0.138],[" It",0.044]]],[" loved",[[" loved",0.66],[" wanted",0.192],[" was",0.074],["'s",0.059]]],[" cookies",[[" cookies",1],[" cookie",0],[" his",0],[" the",0]]],[".",[[",",0.586],[".",0.141],[" because",0.068],[" and",0.066]]],[" He",[[" He",0.918],[" They",0.052],[" It",0.03],[" The",0]]],[" was",[[" wanted",0.187],[" knew",0.183],[" could",0.182],[" was",0.12]]],[" ready",[[" a",0.251],[" also",0.168],[" happy",0.096],[" ready",0.095]]],[" to",[[" to",1],[" for",0],[" and",0],[" the",0]]],[" eat",[[" eat",1],[" share",0],[" go",0],[" take",0]]],[" it",[[" it",0.71],[" them",0.29],[" the",0],[" one",0]]],[".\n",[[".\n",0.473],[" at",0.198],[" after",0.131],[".",0.127]]],["At",[["At",0.899],["In",0.069],["When",0.032],["Tim",0]]],[" school",[[" school",0.919],[" the",0.032],[" home",0.026],[" lunch",0.023]]],[",",[[",",1],[" was",0],[" Tim",0],[" the",0]]],[" Tim",[[" Tim",1],[" the",0],[" he",0],[" there",0]]]];
const TRACE = document.querySelector('.trace[data-model="q4"]') ? TRACE4 : TRACE3;

const D = window.MQ_DICTS || {}, L = window.MQ_LANG || 'en';
const t = (k) => (D[L] && D[L][k]) ?? D.en[k] ?? k;
const $ = (id) => document.getElementById(id);
const show = (s) => s.replace(/\n/g, '↵');
const pct = (p) => (p < 0.01 ? '<1' : Math.round(100 * p)) + '%';

// ---------------------------------------------------------------- трасса
const box = $('trace-text'), list = $('tc-list');
const spans = TRACE.map(([tok], i) => {
  const s = document.createElement('span');
  s.className = 'tok'; s.textContent = show(tok); s.dataset.i = i; s.tabIndex = -1;
  return s;
});
const caret = document.createElement('span'); caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');

function choose(i) {
  spans.forEach((s, k) => s.classList.toggle('on', k === i));
  const [tok, top] = TRACE[i];
  list.innerHTML = top.map(([c, p]) => `<li class="${c === tok ? 'picked' : ''}"><code>${show(c).replace(/ /g, '·').replace(/</g, '&lt;')}</code>` +
    `<span class="tc-bar"><i style="width:${Math.max(1.5, 100 * p)}%"></i></span><span class="p">${pct(p)}</span></li>`).join('');
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let typing = true;
function finish() { typing = false; box.replaceChildren(...spans); box.classList.add('done'); spans.forEach((s) => (s.tabIndex = 0)); }

// в конце — шаг, где модель сомневалась сильнее всего (у фаворита меньше всего шансов): там выбор виден лучше всего
const SPOT = TRACE.reduce((best, [, top], i) => (top[0][1] < TRACE[best][1][0][1] ? i : best), 0);
if (reduce) { finish(); choose(SPOT); }
else {
  // одна оркестрованная сцена: предложение печатается само, под курсором — из чего модель выбирала
  let i = 0;
  const step = () => {
    if (!typing) return;
    box.append(spans[i]); box.append(caret); choose(i);
    i++;
    if (i < TRACE.length) setTimeout(step, /[.!?,]$/.test(TRACE[i - 1][0]) ? 420 : 170);
    else { caret.remove(); finish(); choose(SPOT); }
  };
  setTimeout(step, 500);
}
// после печати — наведите или нажмите на любой токен; клавиатура тоже
const pick = (e) => { const s = e.target.closest('.tok'); if (s && !typing) choose(Number(s.dataset.i)); };
box.addEventListener('mouseover', pick); box.addEventListener('click', pick); box.addEventListener('focusin', pick);
if (matchMedia('(hover: none)').matches) $('trace-hint').textContent = t('land.trace.tap');

// ---------------------------------------------------------------- термины: как в студии (DESIGN.md, Terms и Links to Docs)
// Подчёркнутый термин ведёт на статью Docs. С мышью при наведении сначала видно объяснение в одну фразу из глоссария
// и «Подробнее в Docs»; на телефоне касание сразу открывает статью.
if (matchMedia('(hover: hover)').matches) {
  const tip = document.createElement('div'); tip.className = 'gloss-tip'; tip.hidden = true; document.body.appendChild(tip);
  let timer = 0, grace = 0, cur = null;
  const hide = () => { clearTimeout(timer); clearTimeout(grace); tip.hidden = true; cur = null; };
  document.addEventListener('pointerover', (e) => {
    if (tip.contains(e.target)) { clearTimeout(grace); return; }
    const el = e.target.closest('a.term');
    if (el === cur) { clearTimeout(grace); return; }
    if (!el) { if (!tip.hidden) { clearTimeout(grace); grace = setTimeout(hide, 300); } else hide(); return; }
    hide();
    const text = t('gl.' + el.dataset.term);
    if (text === 'gl.' + el.dataset.term) return;
    cur = el;
    timer = setTimeout(() => {
      tip.textContent = text;
      const a = document.createElement('a'); a.className = 'gloss-more'; a.href = el.href; a.textContent = t('gl.more'); tip.appendChild(a);
      tip.hidden = false;
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (r.bottom + 8 + h < innerHeight ? r.bottom + 8 : r.top - h - 8) + 'px';
    }, 250);
  });
  addEventListener('scroll', hide, true);
}

// ---------------------------------------------------------------- видео: играет, только когда на экране
const film = $('film');
if (film) new IntersectionObserver(([e]) => { if (e.isIntersecting) { film.preload = 'auto'; film.play().catch(() => {}); } else film.pause(); }, { threshold: 0.35 }).observe(film);

// ---------------------------------------------------------------- шапка: меню языка и «Поддержать» (общие для страниц сайта)
import './nav.js';

// ---------------------------------------------------------------- счётчики: набегающие числа
// Числа набегают от нуля, когда полоса впервые видна; потом страница раз в 30 секунд спрашивает свежие значения
// и докручивает разницу — счётчик живой, пока страница открыта.
const nf = new Intl.NumberFormat(L);
// одно число: сколько историй написано по просьбе посетителей (номера браузеров счётчик не хранит, «людей» не считает)
const nums = { runs: document.querySelector('.ctr-num[data-key="runs"]') };   // null на странице модели: счётчик там не запускается
const shown = { runs: 0 };
let target = null, seen = false;
function roll(key, to, ms) {
  const from = shown[key], t0 = performance.now(), el = nums[key];
  if (reduce || from === to) { shown[key] = to; el.textContent = nf.format(to); return; }
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = nf.format(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(tick); else shown[key] = to;
  };
  requestAnimationFrame(tick);
}
function render(first) {
  if (!target || !seen) return;
  for (const k of ['runs']) {
    if (!first && target[k] > shown[k]) { nums[k].classList.add('up'); setTimeout(() => nums[k].classList.remove('up'), 700); }   // вспышка: +1 вживую
    roll(k, target[k], first ? 1800 : 900);
  }
  for (const k of ['runs']) document.querySelector(`.ctr-${k} .ctr-label`).textContent = t(`land.ctr.${k}`)(target[k]);
}
async function load(first) {
  try {
    const r = await fetch('/api/stats', { cache: 'no-store' }); if (!r.ok) return;
    const st = await r.json(); if (typeof st.runs !== 'number') return;
    target = st; $('counters').hidden = false; render(first);
  } catch { /* без сервера (локальная разработка) — полосы нет */ }
}
// счётчик только на главной; на странице модели его нет
if ($('counters')) {
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { seen = true; render(true); o.disconnect(); } }, { threshold: 0.4 }).observe($('counters'));
  load(true);
  setInterval(() => { if (!document.hidden) load(false); }, 30000);
}
