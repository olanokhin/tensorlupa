// Share cards (Open Graph images, 1200×630): what each card says. Facts come from the site's own texts:
// the i18n dictionaries (model specs, /flash) and the Docs pages (title, "In one sentence", description).
// The headline and the short line under it are card copy, kept here in both languages.
// Used by scripts/og/cards.mjs (renders the PNGs), scripts/localize.mjs and the Docs middleware (which image a page
// shows) and scripts/check-dist.mjs (a card is missing or older than its text).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import vm from 'node:vm';

const ROOT = new URL('../..', import.meta.url).pathname;
export const LANGS = ['en', 'ru'];
export { OG_DIR, ogKey, ogImage, ogFile } from './paths.mjs';
import { ogKey, ogFile } from './paths.mjs';

function dicts() {
  const ctx = { window: {} };
  for (const l of LANGS) vm.runInNewContext(readFileSync(`${ROOT}web/i18n/${l}.js`, 'utf8'), ctx);
  return ctx.window.MQ_DICTS;
}
let G = null;
function glossary() {
  if (!G) { const ctx = {}; vm.runInNewContext(readFileSync(`${ROOT}web/i18n/glossary.js`, 'utf8'), ctx); G = ctx.MQ_GLOSSARY; }
  return G;
}
const firstSentences = (s, n) => s.split(/(?<=\.)\s+/).slice(0, n).join(' ');
// a sentence on a card starts with a capital, unless it starts with a name like min-p, top-k or micro-qwen3
const capital = (s) => (/^[^\s(]*[-\d]/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1));
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();

const COPY = {
  en: {
    studio: ['Watch a language model think', 'A real model writes a story token by token in your browser. Every candidate, head and layer is on screen.'],
    flash: ['Put the model on a microcontroller', 'Flash micro-qwen3 or micro-qwen4-UMoLT onto an ESP32-S3 from your browser. The board writes stories offline.'],
    flashNeed: 'ESP32-S3 N16R8 · a USB data cable · Chrome or Edge',
    home: ['LLM visualization on a real model', 'A real model writes a story in your browser.\nSee why it picks every word.'],
    compare: ['Comparison', 'TensorLupa, Transformer Explainer, LLM Visualization and dentro.de/ai side by side: does the model really run, can you give it your own text, can you go back to any token.'],
    model: 'Model', docs: 'Docs', glossary: 'Glossary', models: 'The models',
  },
  ru: {
    studio: ['Смотрите, как думает языковая модель', 'Настоящая модель пишет историю по токену прямо в браузере. Каждый кандидат, голова и слой на экране.'],
    flash: ['Модель на микроконтроллере', 'Прошейте micro-qwen3 или micro-qwen4-UMoLT на ESP32-S3 прямо из браузера. Плата пишет истории без интернета.'],
    flashNeed: 'ESP32-S3 N16R8 · USB-кабель с передачей данных · Chrome или Edge',
    home: ['Визуализация работы нейросети', 'Настоящая языковая модель пишет историю в вашем браузере.\nВидно, почему она выбирает каждое слово.'],
    compare: ['Сравнение', 'TensorLupa, Transformer Explainer, LLM Visualization и dentro.de/ai рядом: работает ли модель на самом деле, можно ли дать ей свой текст и вернуться к любому токену.'],
    model: 'Модель', docs: 'Документация', glossary: 'Словарь', models: 'Модели',
  },
};

// the example on the landing card (scripts/og/og.js): the default story, step 75, odds taken from the studio
const CHOICE = { line: ['Lily wanted to ', 'be', ' friends\nwith it.'], rows: [['play', 50], ['be', 27, true], ['touch', 22], ['see', 2]] };

function pageCards(D) {
  const out = [];
  for (const l of LANGS) {
    const g = (k) => D[l][k] ?? D.en[k], c = COPY[l];
    out.push({ key: 'home', lang: l, kind: 'choice', brand: 'TensorLupa', title: c.home[0], sub: c.home[1], url: `tensorlupa.com${l === 'en' ? '' : '/ru'}`, label: g('land.trace.chose'), ...CHOICE });
    out.push({ key: 'studio', lang: l, kind: 'choice', brand: 'TensorLupa', title: c.studio[0], sub: c.studio[1], url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}studio`, label: g('land.trace.chose'), ...CHOICE });
    out.push({ key: 'flash', lang: l, kind: 'list', brand: 'TensorLupa', title: c.flash[0], sub: c.flash[1], url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}flash`,
      label: g('flash.pick'), rows: [['micro-qwen3', g('flash.m3.size'), g('flash.m3.what')], ['micro-qwen4-UMoLT', g('flash.m4.size'), g('flash.m4.what')]], foot: c.flashNeed });
    for (const [id, name, k, specs] of [['micro-qwen3', 'micro-qwen3', 'mq3', [1, 2, 3, 7]], ['micro-qwen4-umolt', 'micro-qwen4-UMoLT', 'mq4', [1, 3, 4, 5]]]) {
      out.push({ key: `models-${id}`, lang: l, kind: 'spec', brand: 'TensorLupa', kicker: c.model, title: name, sub: firstSentences(g(`${k}.lede`), 2),
        url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}models/${id}`, label: g(`${k}.spec.h`) ?? g('mq3.spec.h'),
        rows: specs.map((n) => [g(`${k}.spec.${n}.k`), g(`${k}.spec.${n}.v`)]) });
    }
    out.push({ key: 'support', lang: l, kind: 'plain', brand: 'TensorLupa', title: g('meta.support.title'), sub: g('meta.support.desc'), url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}support` });
    out.push({ key: 'author', lang: l, kind: 'plain', brand: 'TensorLupa', title: g('meta.author.title'), sub: g('meta.author.desc'), url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}author` });
    // the comparison: the wide text layout of a Docs card (the address of the page does not fit the narrow column)
    out.push({ key: 'llm-visualization-tools', lang: l, kind: 'docs', brand: 'TensorLupa', kicker: c.compare[0], title: g('tools.h1'), sub: c.compare[1], url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}llm-visualization-tools` });
    out.push({ key: 'contact', lang: l, kind: 'plain', brand: 'TensorLupa', title: g('meta.contact.title').split(' · ')[0], sub: g('meta.contact.desc'), url: `tensorlupa.com/${l === 'en' ? '' : 'ru/'}contact` });
  }
  return out;
}

function frontmatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---/); const o = {};
  if (m) for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) o[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return o;
}

function docsCards() {
  const base = `${ROOT}docsite/src/content/docs/`, out = [];
  (function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.mdx?$/.test(e.name)) continue;
      const rel = relative(base, p).replace(/\.mdx?$/, '').replace(/(^|\/)index$/, '');   // docs/glossary/attention, ru/docs
      const lang = rel.startsWith('ru/') ? 'ru' : 'en', path = rel.replace(/^ru\/?/, '') + '/', c = COPY[lang];
      const src = readFileSync(p, 'utf8'), fm = frontmatter(src);
      let one = src.match(/\n\*\*(?:In one sentence|Одной фразой):\*\*\s*([\s\S]*?)(?:\n\s*\n|\s*$)/);
      const oneId = src.match(/<OneSentence id="([^"]+)"/);   // первая строка из глоссария, как подсказка студии
      if (oneId) { const t = glossary().terms.find((x) => x.id === oneId[1]); if (t && t[lang]) one = [null, glossary().tipOf(t, lang)]; }
      const kicker = path.startsWith('docs/glossary/') ? c.glossary : path.startsWith('docs/model/') ? c.models : c.docs;
      out.push({ key: ogKey(path), lang, kind: 'docs', brand: 'TensorLupa Docs', kicker, title: fm.title,
        sub: capital(plain(one ? one[1] : fm.description || '')), url: `tensorlupa.com/${lang === 'en' ? '' : 'ru/'}${path.replace(/\/$/, '')}` });
    }
  })(base);
  return out;
}

export function allCards() {
  return [...pageCards(dicts()), ...docsCards()].map((c) => ({ ...c, file: ogFile(c.key, c.lang) }));
}
// what a card depends on: its text and the template (scripts/og/template.mjs), so a new design redraws every card
const TEMPLATE = readFileSync(`${ROOT}scripts/og/template.mjs`, 'utf8');
export const cardHash = (c) => createHash('sha256').update(TEMPLATE).update(JSON.stringify(c)).digest('hex').slice(0, 16);
