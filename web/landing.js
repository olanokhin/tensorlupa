// Главная и страницы моделей: трасса на первом экране, переключатель языка, подсказки терминов; на главной ещё счётчик.
// Страницы моделей показывают записанную трассу: первые 40 токенов истории, записанные движком студии на 8-битной версии
// с правилами по умолчанию (штраф за повторы, min-p 0.02), и на каждом шаге четыре самых вероятных кандидата.
// Главная (.lp-live) сама загружает micro-qwen3 в браузер и пишет настоящую историю (см. «живая модель» ниже);
// записанная трасса seed 1111 там только запасной вариант, если модель не запустилась.
const TRACE3 = [["Once",[["Once",1],["One",0],["The",0],["Lily",0]]],[" upon",[[" upon",1],[" there",0],[",",0],[" a",0]]],[" a",[[" a",1],[" time",0],[" the",0],[" an",0]]],[" time",[[" time",1],[" little",0],[" while",0],[" long",0]]],[",",[[",",0.966],[" there",0.034],[" in",0],[" a",0]]],[" there",[[" there",1],[" in",0],[" a",0],[" two",0]]],[" was",[[" was",1],[" were",0],[" lived",0],[" be",0]]],[" a",[[" a",1],[" an",0],[" two",0],[" another",0]]],[" little",[[" little",0.812],[" big",0.099],[" boy",0.061],[" school",0.029]]],[" girl",[[" girl",0.694],[" boy",0.306],[" school",0],[" duck",0]]],[" named",[[" named",1],[" called",0],[".",0],[" who",0]]],[" Lily",[[" Lily",1],[" Lucy",0],[" Sue",0],[" Sarah",0]]],[".",[[".",1],[" who",0],[" and",0],[".\n",0]]],[" She",[[" She",0.962],[" Lily",0.038],[" One",0],[" They",0]]],[" loved",[[" loved",1],[" had",0],[" was",0],[" liked",0]]],[" to",[[" to",1],[" playing",0],[" cookies",0],[" going",0]]],[" play",[[" play",0.707],[" eat",0.15],[" read",0.142],[" draw",0]]],[" with",[[" with",0.789],[" in",0.139],[" outside",0.072],[" at",0]]],[" her",[[" her",1],[" cookies",0],[" toys",0],[" cookie",0]]],[" toys",[[" toys",1],[" dolls",0],[" friends",0],[" toy",0]]],[" and",[[" and",0.968],[",",0.032],[".",0],[" in",0]]],[" eat",[[" eat",0.471],[" read",0.332],[" run",0.098],[" her",0.061]]],[" cookies",[[" cookies",0.363],[" snacks",0.286],[" yummy",0.184],[" candy",0.132]]],[".",[[".",1],[" with",0],[".\n",0],[",",0]]],[" One",[[" One",1],[" But",0],[" Her",0],[" She",0]]],[" day",[[" day",1],[" sunny",0],[" night",0],[" morning",0]]],[",",[[",",1],[" she",0],[" her",0],[" Lily",0]]],[" she",[[" she",0.514],[" Lily",0.435],[" her",0.051],[" while",0]]],[" went",[[" went",0.771],[" saw",0.136],[" was",0.054],[" found",0.039]]],[" to",[[" to",0.974],[" outside",0.026],[" for",0],[" on",0]]],[" school",[[" school",0.717],[" the",0.283],[" her",0],[" a",0]]],[" and",[[" and",0.603],[" with",0.298],[" to",0.1],[" because",0]]],[" saw",[[" saw",0.955],[" found",0.045],[" played",0],[" met",0]]],[" a",[[" a",0.748],[" her",0.252],[" an",0],[" many",0]]],[" dragon",[[" dragon",0.782],[" big",0.218],[" cookie",0],[" little",0]]],[".",[[".",0.494],[" on",0.381],[" in",0.125],[" with",0]]],[" The",[[" The",0.769],[" She",0.148],[" It",0.084],[" Her",0]]],[" dragon",[[" dragon",1],[" princess",0],[" knight",0],[" story",0]]],[" was",[[" was",1],[" said",0],[" had",0],[" looked",0]]],[" big",[[" very",0.456],[" big",0.39],[" scared",0.079],[" a",0.036]]]];
// micro-qwen4-UMoLT: первые 40 токенов истории seed 278 (dragon, cookie, school), 8 бит, правила студии по умолчанию для этой модели.
const TRACE4 = [["One",[["Once",0.872],["One",0.128],["The",0],["It",0]]],[" day",[[" day",1],[" morning",0],[" night",0],[" S",0]]],[",",[[",",1],[" a",0],[" there",0],[" in",0]]],[" a",[[" a",0.976],[" there",0.024],[" Mommy",0],[" it",0]]],[" little",[[" little",0.521],[" boy",0.409],[" big",0.046],[" girl",0.024]]],[" boy",[[" boy",0.799],[" girl",0.201],[" dragon",0],[" bird",0]]],[" named",[[" named",0.954],[" was",0.046],[" went",0],[" and",0]]],[" Tim",[[" Tim",1],[" Timmy",0],[" Tom",0],[" Jack",0]]],[" went",[[" went",0.964],[" was",0.036],[" had",0],[" wanted",0]]],[" to",[[" to",1],[" with",0],[" for",0],[" outside",0]]],[" school",[[" school",1],[" the",0],[" his",0],[" a",0]]],[".",[[".",1],[" with",0],[" for",0],[" and",0]]],[" He",[[" He",0.95],[" It",0.028],[" At",0.022],[" The",0]]],[" was",[[" was",0.841],[" had",0.109],[" saw",0.05],[" liked",0]]],[" very",[[" very",0.919],[" a",0.056],[" excited",0.025],[" happy",0]]],[" excited",[[" excited",0.532],[" happy",0.267],[" hungry",0.187],[" tired",0.015]]],[" because",[[" because",0.517],[" to",0.458],[".",0.025],[" for",0]]],[" he",[[" he",0.825],[" today",0.072],[" it",0.053],[" his",0.05]]],[" had",[[" had",0.651],[" was",0.156],[" loved",0.1],[" knew",0.077]]],[" a",[[" a",0.794],[" never",0.206],[" to",0],[" his",0]]],[" cookie",[[" cookie",0.908],[" big",0.053],[" new",0.039],[" fun",0]]],[" in",[[" in",1],[".",0],[" for",0],[" to",0]]],[" his",[[" his",1],[" the",0],[" her",0],[" front",0]]],[" bag",[[" bag",0.829],[" hand",0.132],[" pocket",0.039],[" back",0]]],[".",[[".",1],[".\n",0],["!",0],[" to",0]]],[" Tim",[[" He",0.499],[" The",0.319],[" Tim",0.138],[" It",0.044]]],[" loved",[[" loved",0.66],[" wanted",0.192],[" was",0.074],["'s",0.059]]],[" cookies",[[" cookies",1],[" cookie",0],[" his",0],[" the",0]]],[".",[[",",0.586],[".",0.141],[" because",0.068],[" and",0.066]]],[" He",[[" He",0.918],[" They",0.052],[" It",0.03],[" The",0]]],[" was",[[" wanted",0.187],[" knew",0.183],[" could",0.182],[" was",0.12]]],[" ready",[[" a",0.251],[" also",0.168],[" happy",0.096],[" ready",0.095]]],[" to",[[" to",1],[" for",0],[" and",0],[" the",0]]],[" eat",[[" eat",1],[" share",0],[" go",0],[" take",0]]],[" it",[[" it",0.71],[" them",0.29],[" the",0],[" one",0]]],[".\n",[[".\n",0.473],[" at",0.198],[" after",0.131],[".",0.127]]],["At",[["At",0.899],["In",0.069],["When",0.032],["Tim",0]]],[" school",[[" school",0.919],[" the",0.032],[" home",0.026],[" lunch",0.023]]],[",",[[",",1],[" was",0],[" Tim",0],[" the",0]]],[" Tim",[[" Tim",1],[" the",0],[" he",0],[" there",0]]]];
import { track } from './track.js';
const LIVE = document.querySelector('.lp-live');
const TRACE = document.querySelector('.trace[data-model="q4"]') ? TRACE4 : TRACE3;

const D = window.MQ_DICTS || {}, L = window.MQ_LANG || 'en';
const t = (k) => (D[L] && D[L][k]) ?? D.en[k] ?? k;
const $ = (id) => document.getElementById(id);
const pct = (p) => (p < 0.01 ? '<1' : Math.round(100 * p)) + '%';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- трасса: текст печатается, под ним кандидаты шага
// trace: [[токен, [[кандидат, p] × 4]], …]. В истории перевод строки — настоящий перенос (на главной история целая,
// с абзацами); в списке кандидатов он виден как ↵.
const box = $('trace-text'), list = $('tc-list');
const inText = (s) => (LIVE ? s.replace(/\n/g, '↵\n') : s.replace(/\n/g, '↵'));
// на главной кандидат — просто слово (пробел перед ним не помечается), на страницах моделей пробел виден как ·
const inList = (s) => (LIVE && s.trim() ? s.trim() : s.replace(/\n/g, '↵').replace(/ /g, '·')).replace(/</g, '&lt;');
let cur = { trace: [], spans: [] }, typing = false, timer = 0;
const caret = document.createElement('span'); caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');

function choose(i) {
  cur.spans.forEach((s, k) => s.classList.toggle('on', k === i));
  const [tok, top] = cur.trace[i];
  list.innerHTML = top.map(([c, p]) => `<li class="${c === tok ? 'picked' : ''}"><code>${inList(c)}</code>` +
    `<span class="tc-bar"><i style="width:${Math.max(1.5, 100 * p)}%"></i></span><span class="p">${pct(p)}</span></li>`).join('');
}
function finish() {
  typing = false; clearTimeout(timer); caret.remove();
  box.replaceChildren(...cur.spans); box.classList.add('done'); cur.spans.forEach((s) => (s.tabIndex = 0));
  // в конце — шаг, где модель сомневалась сильнее всего (у фаворита меньше всего шансов): там выбор виден лучше всего
  // (среди слов: сомнение на точке или запятой показывает выбор хуже)
  const tr = cur.trace, word = (i) => /[A-Za-z]/.test(tr[i][0]);
  const spot = tr.reduce((best, [, top], i) => (word(i) && (!word(best) || top[0][1] < tr[best][1][0][1]) ? i : best), 0);
  choose(spot);
}
// одна оркестрованная сцена: история печатается сама, под курсором — из чего модель выбирала. fast: пауза короче
// (на главной история целая, 100–160 токенов, и печать укладывается в несколько секунд)
function play(trace, { onDone = null, fast = false } = {}) {
  clearTimeout(timer);
  cur = { trace, spans: trace.map(([tok], i) => {
    const s = document.createElement('span'); s.className = 'tok'; s.textContent = inText(tok); s.dataset.i = i; s.tabIndex = -1; return s;
  }) };
  box.classList.remove('done');
  // главная: окно заранее занимает высоту всего текста, поэтому карточка не растёт, пока слова печатаются
  if (LIVE) { box.style.minHeight = ''; box.replaceChildren(...cur.spans); box.style.minHeight = box.offsetHeight + 'px'; }
  box.replaceChildren();
  const done = () => { finish(); if (onDone) onDone(); };
  if (reduce) { done(); return; }
  typing = true;
  let i = 0;
  const step = () => {
    if (!typing) return;
    // вкладка в фоне: браузер замедляет таймеры до секунды на токен, и печать растянулась бы на минуты. Тогда
    // история появляется сразу целиком и ждёт человека, когда он вернётся
    if (document.hidden) { done(); return; }
    box.append(cur.spans[i]); box.append(caret); choose(i);
    i++;
    if (i >= trace.length) { done(); return; }
    const prev = trace[i - 1][0];
    timer = setTimeout(step, /\n/.test(prev) ? (fast ? 260 : 420) : /[.!?,]$/.test(prev) ? (fast ? 130 : LIVE ? 300 : 420) : fast ? 38 : LIVE ? 90 : 170);
  };
  timer = setTimeout(step, fast ? 120 : 500);
}
// после печати — наведите или нажмите на любой токен; клавиатура тоже
const pick = (e) => { const s = e.target.closest('.tok'); if (s && !typing) choose(Number(s.dataset.i)); };
box.addEventListener('mouseover', pick); box.addEventListener('click', pick); box.addEventListener('focusin', pick);
if (matchMedia('(hover: none)').matches && $('trace-hint')) $('trace-hint').textContent = t('land.trace.tap');

if (!LIVE) play(TRACE);

// ---------------------------------------------------------------- живая модель (главная)
// Пока человек читает заголовок, micro-qwen3 (8 бит) загружается в браузер и пишет начало истории по-настоящему, на
// его компьютере. Слова и seed — случайный из проверенных заказов студии (PICKS_ALL): каждый визит новая история, и
// все они прочитаны глазами. Настройки — студийные по умолчанию (DEF), поэтому кнопка открывает в студии ровно эту
// историю, и продолжение ждёт там. Первый экран показывает только начало, два предложения.
// Таблица корпуса для штрафа за повторы (2,2 МБ) здесь не грузится: в начале историй штраф не срабатывает ни разу,
// и у всех заказов PICKS_ALL два предложения без таблицы совпадают со студией токен в токен, вместе с вероятностями
// кандидатов (проверка: node web/engine/test_landing.mjs). Поэтому грузится только модель (1,1 МБ) и движок.
// Ожидание: в окне с первой отрисовки мигает курсор; если модель грузится дольше полутора секунд, под окном видно,
// сколько уже загружено. Печать идёт со скоростью чтения, в раскрытии названо настоящее время счёта этих двух
// предложений. Автозапуск не идёт в счётчик историй (/api/run): её никто не просил.
// Запись (начало истории dragon, cookie, school, seed 1111, совпадает со студией) печатается вместо модели:
//  - на телефоне и планшете всегда (MQ_TOUCH, правило в <head>): модель туда не грузится, а все белые кнопки
//    становятся «Отправить себе ссылку», потому что студия открывается на компьютере;
//  - на компьютере, если за 3,5 с от открытия страницы модель не написала первое слово (медленная сеть): под окном
//    видно, сколько загружено, а когда модель загрузилась — что в студии она напишет историю вживую;
//  - на компьютере, если модель не запустилась (старый браузер, ошибка загрузки): с советом открыть свежий браузер.
const endsSentence = (tok) => /[.!?]["']?\s*$/.test(tok);
// начало истории: до конца второго предложения (точка, ! или ?, можно с кавычкой после)
function opening(trace, n = 2) {
  let k = 0;
  for (let i = 0; i < trace.length; i++) if (endsSentence(trace[i][0]) && ++k === n) return trace.slice(0, i + 1);
  return trace;
}
const REC = ['dragon, cookie, school', 1111];
const studioHref = (words, seed) => window.MQ_PREFIX + 'studio?w=' + words.split(/[ ,]+/).filter(Boolean).map(encodeURIComponent).join(',') + '&seed=' + seed + '&q=8';
// все белые кнопки страницы ведут в студию с этой историей (тот же адрес, что делает «Поделиться» в студии)
const link = (words, seed) => document.querySelectorAll('a[data-story]').forEach((a) => a.setAttribute('href', studioHref(words, seed)));

// телефон: кнопка отправляет ссылку себе (меню «Поделиться», а где его нет — копирует)
async function shareLink(ev) {
  ev.preventDefault();
  const a = ev.currentTarget, url = new URL(a.getAttribute('href'), document.baseURI).href;
  if (navigator.share) {
    try { await navigator.share({ title: t('lp.share.title'), url }); track('share_do', { how: 'native', page: 'home' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); } catch { track('share_do', { how: 'prompt', page: 'home' }); window.prompt(t('lp.share'), url); return; }
  track('share_do', { how: 'copy', page: 'home' });
  a.textContent = t('lp.share.copied');
  clearTimeout(a._back); a._back = setTimeout(() => { a.textContent = t('lp.share'); }, 3000);
}

async function live() {
  const status = $('lp-status'), revealH = $('lp-reveal-h'), revealP = $('lp-reveal-p');
  const nf = new Intl.NumberFormat(L, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const secs = (ms) => (ms < 1000 ? nf.format(Math.max(ms, 10) / 1000) : new Intl.NumberFormat(L, { maximumFractionDigits: 1 }).format(ms / 1000));
  const show = (heading, text) => {
    revealH.hidden = !heading; revealP.textContent = text;
    status.classList.remove('loading'); void status.offsetWidth; status.classList.add('shown');
  };
  // запись вместо модели; text — строка под окном после печати (функция: она может смениться, пока идёт печать)
  let recording = false, recDone = false;
  // l_story: какую историю увидел посетитель первого экрана, один раз за открытие
  const story = (how) => track('l_story', { how }, 'l_story');
  const record = (text, how) => {
    recording = true; story(how);
    link(...REC);
    $('lp-end-h').textContent = t('lp.end.h.alt'); $('lp-end-p').textContent = t('lp.end.p.alt');
    status.classList.remove('loading'); revealP.textContent = '';
    play(opening(TRACE3), { onDone: () => { recDone = true; show(false, text()); } });
  };

  if (window.MQ_TOUCH) {
    document.querySelectorAll('a[data-story]').forEach((a) => { a.textContent = t('lp.share'); a.setAttribute('data-share', ''); a.addEventListener('click', shareLink); });
    document.querySelector('.lp-hero .cta-note').textContent = t('lp.share.note');
    record(() => t('lp.rec.touch'), 'rec-touch');
    return;
  }

  const { PICKS_ALL, DEF, fetchModel } = await import('./core.js');
  const [words, , seed] = PICKS_ALL[Math.floor(Math.random() * PICKS_ALL.length)];
  link(words, seed);

  // ожидание: через 1,5 с под окном видно, сколько модели загружено; через 3,5 с от открытия страницы — запись
  let got = 0, ready = false, failed = false;
  const recText = () => (failed ? t('lp.rec.fail') : ready ? t('lp.rec.ready') : t('lp.rec.slow').replace('{p}', got));
  const progress = () => {
    if (recording) { if (recDone) revealP.textContent = recText(); }
    else if (status.classList.contains('loading')) revealP.textContent = t('lp.loading').replace('{p}', got);
  };
  const slow = setTimeout(() => { if (!recording) { status.classList.add('loading'); progress(); } }, 1500);
  const late = setTimeout(() => record(recText, 'rec-slow'), Math.max(0, 3500 - performance.now()));
  const stop = () => { clearTimeout(slow); clearTimeout(late); };

  let trace, ms;
  try {
    const [{ loadEngine, Engine }, model] = await Promise.all([import('./engine/engine.js'),
      fetchModel('model-8bit.bin', (n, total) => { if (total) { got = Math.floor(100 * n / total); progress(); } })]);
    if (recording) { ready = true; stop(); progress(); return; }
    const eng = await loadEngine(model);
    // прогон, как в студии (editor.js, generate): те же настройки и промпт заказа; шаги только до конца второго предложения
    eng.settings({ temperature: DEF.temperature, topK: DEF.topK, seed, wbBase: DEF.wbBase, wbTau: DEF.wbTau, wbStart: DEF.wbStart,
      fsm: DEF.fsm, corpusPenalty: false, minP: DEF.minP, maxNew: DEF.maxNew });
    const t0 = performance.now();
    eng.begin(Engine.orderPrompt(words), words);
    trace = [];
    for (let r, k = 0; k < 2 && (r = eng.step());) {
      if (r.kind !== 'gen' || r.output <= 2) continue;
      trace.push([eng.tokenText[r.output], r.topk.slice(0, 4).map((c) => [eng.tokenText[c.tok], c.p])]);
      if (endsSentence(eng.tokenText[r.output])) k++;
    }
    ms = performance.now() - t0;
  } catch (e) {
    console.warn('landing: the model did not start, showing the recording', e);
    stop(); failed = true;
    if (recording) progress(); else record(recText, 'rec-fail');
    return;
  }
  stop();
  if (recording) { ready = true; progress(); return; }
  if (status.classList.contains('loading')) { status.classList.remove('loading'); revealP.textContent = ''; }
  story('live');
  play(trace, { onDone: () => show(true, t('lp.reveal.p').replace('{s}', secs(ms))) });
}

if (LIVE) live();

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
    target = st; $('counters').hidden = false;
    // подпись сразу (число докрутится, когда счётчик покажется на экране): без неё до прокрутки виден ключ словаря
    document.querySelector('.ctr-runs .ctr-label').textContent = t('land.ctr.runs')(st.runs);
    render(first);
  } catch { /* без сервера (локальная разработка) — полосы нет */ }
}
// счётчик только на главной; на странице модели его нет
if ($('counters')) {
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { seen = true; render(true); o.disconnect(); } }, { threshold: 0.4 }).observe($('counters'));
  load(true);
  setInterval(() => { if (!document.hidden) load(false); }, 30000);
}
