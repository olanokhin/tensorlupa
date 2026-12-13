// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// Общее для обеих раскладок студии (editor.js для большого экрана, mobile.js для телефона): умолчания, ссылка на
// эксперимент, проверенные seed, версии весов, разбор слов заказа, счётчик прогонов.

// ссылка на эксперимент: слова (или текст), seed, шаг и настройки, отличные от умолчаний, — в адресе страницы.
// Прогон детерминирован, поэтому по ссылке у получателя ровно та же история и тот же шаг.
export const DEF = { temperature: 0.6, topK: 40, minP: 0.02, wbBase: 2, wbTau: 100, wbStart: 0.5, fsm: true, loopPenalty: true, maxNew: 200 };
export const QK = { temperature: 't', topK: 'k', minP: 'mp', wbBase: 'wb', wbTau: 'tau', wbStart: 'cs', fsm: 'fsm', loopPenalty: 'rp', maxNew: 'n' };

// Ссылка без q — из времён одной 4-битной версии без штрафа и min-p (ими записаны примеры в Docs): для неё
// умолчания тех времён, чтобы история осталась прежней. Новые ссылки всегда пишут q.
export const legacyLink = (q) => q.has('seed') && !q.has('q');
export function linkDefaults(q) { return legacyLink(q) ? { ...DEF, loopPenalty: false, minP: 0 } : DEF; }

export const DEMO_SEED = { 8: 1111, 4: 3 };

// То же для режима Completion с началом по умолчанию «Once upon a time»: перебор 1500 seed на каждую версию весов
// (история закончилась сама, без повторов трёх слов подряд и одинаковых предложений), лучшие прочитаны глазами.
export const COMPLETION_SEED = { 8: 1246, 4: 633 };

// одна модель, две версии весов: 8 бит — по умолчанию, качество как у полных весов; 4 бит (W4R) — сжатая, как на плате
// ESP32. Выбор версии хранится в браузере и попадает в ссылку на эксперимент (q=8 / q=4): получатель увидит ту же
// историю. Старые ссылки без q сделаны на 4-битной версии — она для них и остаётся
// micro-qwen4 (arch 'qwen4'; shown as micro-qwen4-UMoLT): the second model, our hybrid after Qwen3.8-Flash-Next (Gated DeltaNet +
// attention, MoE) with U-MoLT loops, which Qwen4 itself does not have; 8-bit;
// chosen with m=q4 in the link and 'mq.model' = 'q4' in the browser; the qwen3 versions keep q=8 / q=4.
// Its weights are not in git: scripts/fetch-models.mjs fetches them by models.json (the name carries the hash)
export const MODELS = [
  { id: 'micro-qwen3', arch: 'qwen3', bits: 8, file: 'model-8bit.bin', params: 1056656 },
  { id: 'micro-qwen3', arch: 'qwen3', bits: 4, file: 'model.bin', params: 1056656 },
  { id: 'micro-qwen4-UMoLT', arch: 'qwen4', bits: 8, file: 'micro-qwen4-umolt-8bit-cc3aaea0.mq4w', habits: 'model4-experts.json', params: 15220082 },
];
// Weights with progress and a plain error. Without the check of r.ok a 404 page went to the engine and failed as an
// unreadable model; a lost connection failed the same way. kind: 'net' (no answer or cut off) or 'http' (status).
// onProgress(got, total): total is 0 when the server sends no Content-Length (or a compressed size that got passes).
export async function fetchModel(url, onProgress) {
  const fail = (kind, status) => Object.assign(new Error(kind === 'http' ? 'HTTP ' + status : 'network'), { kind, status });
  let r;
  try { r = await fetch(url); } catch { throw fail('net'); }
  if (!r.ok) throw fail('http', r.status);
  const total = Number(r.headers.get('content-length')) || 0;
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const reader = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    let x; try { x = await reader.read(); } catch { throw fail('net'); }
    if (x.done) break;
    parts.push(x.value); got += x.value.length;
    if (onProgress) onProgress(got, total && got <= total ? total : 0);
  }
  const out = new Uint8Array(got); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
// the reason of a failed load in words, for the status line and the note in the story pane
export const loadReason = (e, t) => (e.kind === 'net' ? t('load.net') : e.kind === 'http' ? t('load.http', { s: e.status }) : e.message);
export const mbText = (n, lang) => { const s = (n / 1e6).toFixed(1); return lang === 'ru' ? s.replace('.', ',') : s; };
// The 4-gram table of the repetition penalty is in micro-qwen3 token ids: it fits a model of one's own only with the
// same vocabulary. vocabKey: FNV-1a over the token texts; Q3_VOCAB: that of micro-qwen3 (both versions)
export function vocabKey(texts) {
  let h = 0x811c9dc5;
  for (const s of texts) { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); h = Math.imul(h ^ 0xffff, 0x01000193); }
  return (h >>> 0).toString(16);
}
export const Q3_VOCAB = 'a4587b0a';
export const MODELS3 = MODELS.filter((m) => m.arch === 'qwen3');
// micro-qwen4: its own defaults. The corpus penalty is off (its table is in micro-qwen3 token ids), answers are longer
// (micro-qwen4's evals allow 320 tokens). Seeds: the same search as for micro-qwen3 (all words, ended by itself, no
// repeated sentences, fewest repeated three-word runs), picked from 300 seeds per order.
export const DEF4 = { ...DEF, loopPenalty: false, maxNew: 320 };
export const DEMO_SEED4 = 278;
export const COMPLETION_SEED4 = 40;


// Ключевые слова: движок понимает до трёх английских слов (a–z, дефис, апостроф, до 23 букв), разделители — пробел
// или запятая. Лишние и неанглийские слова не уходят ни в движок, ни в промпт (иначе модель просят то, что не подталкивают),
// а под полем появляется тихая подсказка.
const WORD_RE = /^[a-z][a-z'-]{0,22}$/i;
export function parseWords(raw) {
  const all = raw.split(/[ ,]+/).filter(Boolean);
  const ok = all.filter((w) => WORD_RE.test(w)).map((w) => w.toLowerCase());
  return { words: ok.slice(0, 3), foreign: ok.length < all.length, extra: ok.length > 3 };
}

// Проверенные заказы: слова + seed, отобранные перебором 600 seed на комбинацию и чтением историй
// (все слова на месте, история закончилась сама, мало повторов). Клик — вписать и сгенерировать.
// готовые заказы: лучший seed для каждой версии весов — [слова, seed для 4 бит, seed для 8 бит]
// (подобраны под штраф с учётом корпуса и min-p 0.02: перебор 1500 seed, все слова, конец сам, без повторов и обломков)
export const PICKS_ALL = [
  ['dragon, cookie, school', 3, 1111], ['share, toy, kind', 147, 1238], ['find, treasure, brave', 319, 705],
  ['run, dog, fast', 1158, 1339], ['fly, kite, red', 670, 1409], ['play, ball, happy', 273, 711], ['robot, moon', 1002, 474],
];
// the same orders for micro-qwen4: [words, seed]
export const PICKS4 = [
  ['dragon, cookie, school', 278], ['share, toy, kind', 182], ['find, treasure, brave', 275],
  ['run, dog, fast', 148], ['fly, kite, red', 51], ['play, ball, happy', 187], ['robot, moon', 298],
];

// Счётчик прогонов на главной: после истории, которую человек запустил сам (не ссылка и не тур), — анонимный «+1» на наш же сервер (tensorlupa.com/api/run).
// Отправляется только случайный номер браузера (localStorage), без текста и слов и без адреса страницы (no-referrer). Пересчёты от ползунков не считаются —
// иначе одно движение дало бы сотню «прогонов». На локальном сервере разработки не отправляется.
export function countRun() {
  // не считаем локальный сервер разработки, адреса домашней сети (студию смотрят с телефона по Wi-Fi) и
  // предварительные версии на workers.dev: в счётчике только прогоны на самом сайте
  if (/^(127\.0\.0\.1|localhost|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|.*\.local|.*\.workers\.dev)$/.test(location.hostname)) return;
  // браузер под управлением программы (автоматические проверки сайта, роботы): это не посетитель
  if (navigator.webdriver) return;
  // Свои устройства и проверки сайта можно исключить из счёта: localStorage.setItem('mq.nocount', '1').
  // Признак webdriver ловит не всё: часть автоматических браузеров его прячет.
  try { if (localStorage.getItem('mq.nocount')) return; } catch { /* без хранилища считаем как обычно */ }
  // Счётчик не должен мешать истории ни при каких условиях. crypto.randomUUID есть только на https: без него
  // вызов бросал исключение и обрывал генерацию до показа первого шага.
  try {
    const uid = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(''));
    let id = null;
    try { id = localStorage.getItem('mq.uid'); if (!id) { id = uid(); localStorage.setItem('mq.uid', id); } }
    catch { id = (countRun.tmp ||= uid()); }   // без хранилища — номер только на эту загрузку
    fetch('/api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }), keepalive: true, referrerPolicy: 'no-referrer' }).catch(() => {});
  } catch (e) { console.warn(e); }
}

// вероятности из логитов при температуре T (по всему словарю, как полоса логитов в Лабе)
export function softmaxT(l, T) {
  let m = -Infinity; for (const x of l) if (x > m) m = x;
  const p = new Float64Array(l.length); let z = 0;
  for (let i = 0; i < l.length; i++) { const e = l[i] <= -1e29 ? 0 : Math.exp((l[i] - m) / T); p[i] = e; z += e; }
  for (let i = 0; i < l.length; i++) p[i] /= z;
  return p;
}

// термин подсказки → страница Docs (/docs/glossary/<slug>/). Какие страницы уже написаны, студия узнаёт из
// /docs/pages.json (его пишет сборка Docs); у остальных терминов — только подсказка, без ссылки.
export const DOC_SLUG = {
  languageModel: 'language-model', token: 'token', prompt: 'prompt', specialTokens: 'special-tokens', mode: 'instruct', model: 'transformer',
  embedding: 'residual-stream', residualStream: 'residual-stream', attention: 'attention', head: 'attention-head',
  weights: 'attention-head', valueWeighted: 'attention-head', mlp: 'mlp', logits: 'logits', logitLens: 'logit-lens',
  sampling: 'sampling', sampleDraw: 'sampling', pOut: 'sampling', temperature: 'temperature', topK: 'top-k', minP: 'min-p', seed: 'seed',
  maxNew: 'max-new-tokens', loopPenalty: 'repetition-penalty', wbBase: 'logit-bias', wbTau: 'logit-bias',
  wbStart: 'logit-bias', logitBias: 'logit-bias', keywords: 'logit-bias', fsm: 'fsm', entropy: 'entropy',
  gdn: 'gated-deltanet', moe: 'mixture-of-experts', loopMemory: 'loop-memory', orderFeatures: 'instruct',
};
