// Links from Docs into the studio (href="/studio?…", "/ru/studio?…"): every one is read the way the studio reads it
// (editor.js readLink), the story is run on the engine with the link's settings, and the link must
//   · name the mode (mode=guide or mode=lab): the article decides what the reader sees, not the last saved mode;
//   · have a seed and words (w) or a story start (p);
//   · point at a step that exists (s below the number of steps; the studio would quietly show the last one);
//   · have a valid view (v=attn.L.H | experts.L.E | memory.L.H | loop.STAGE.READER), if it has one.
//   node scripts/docs-links.mjs      exit 1 on any problem
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { QK, DEF, DEF4, linkDefaults, parseWords } from '../web/core.js';
import { loadEngine, Engine, Corpus } from '../web/engine/engine.js';
import { loadEngine4 } from '../web/engine/engine4.js';

const ROOT = new URL('..', import.meta.url).pathname;
const W = (f) => join(ROOT, 'web', f);
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.mdx?$/.test(f)) files.push(p); } })(join(ROOT, 'docsite/src/content/docs'));

const links = [];
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/(?:href="|\]\()(?:\/[a-z]{2})?\/studio\?([^"\s)]+)/g)) {
    links.push({ file: f.slice(ROOT.length), line: text.slice(0, m.index).split('\n').length, q: new URLSearchParams(m[1].replace(/&amp;/g, '&')) });
  }
}

const engines = {};
async function engineFor(q) {
  const key = q.get('m') === 'q4' ? 'q4' : q.get('q') === '8' ? 'q8' : 'q4bit';
  if (!engines[key]) {
    if (key === 'q4') {
      const { models } = JSON.parse(readFileSync(join(ROOT, 'models.json'), 'utf8'));
      engines[key] = await loadEngine4(new Uint8Array(readFileSync(W(models[0].file))));
    } else {
      const e = await loadEngine(new Uint8Array(readFileSync(W(key === 'q8' ? 'model-8bit.bin' : 'model.bin'))));
      e.corpus = new Corpus(new Uint8Array(readFileSync(W('corpus-4grams.bin'))));
      engines[key] = e;
    }
  }
  return engines[key];
}

const VIEW = /^(attn(\.\d+\.\d+)?|experts(\.\d+(\.\d+)?)?|memory(\.\d+\.\d+)?|loop\.[1-4]\.\d+)$/;
const problems = [];
for (const L of links) {
  const { q } = L, at = `${L.file}:${L.line}`, bad = (msg) => problems.push(`${at}: ${msg}`);
  if (!['guide', 'lab'].includes(q.get('mode'))) bad('no mode=guide or mode=lab');
  if (!q.has('seed')) { bad('no seed'); continue; }
  if (!q.has('w') && !q.has('p')) { bad('no words (w) and no story start (p)'); continue; }
  if (q.has('v') && !VIEW.test(q.get('v'))) bad(`view v=${q.get('v')} is not a valid view`);
  const q4 = q.get('m') === 'q4';
  if (q.has('v') && !q4 && !/^attn/.test(q.get('v'))) bad('micro-qwen3 has only the attn view');
  // the settings as readLink: what the link does not name takes the defaults of that model and time
  const D = q4 ? DEF4 : linkDefaults(q), P = {};
  for (const [key, short] of Object.entries(QK)) P[key] = q.has(short) ? (typeof DEF[key] === 'boolean' ? q.get(short) === '1' : Number(q.get(short))) : D[key];
  P.seed = Math.max(1, Math.min(99999, Number(q.get('seed')) || 1));
  const e = await engineFor(q);
  e.settings({ temperature: P.temperature, topK: P.topK, seed: P.seed, wbBase: P.wbBase, wbTau: P.wbTau, wbStart: P.wbStart,
    fsm: P.fsm, corpusPenalty: P.loopPenalty && !q4, minP: P.minP, maxNew: P.maxNew });
  let run;
  if (q.has('p')) run = e.run(q.get('p'), '');
  else {
    const words = parseWords(q.get('w')).words.join(', ');
    run = q4 ? e.runOrder(words, Number(q.get('f')) || 0, q.get('sent') || '') : e.run(Engine.orderPrompt(words), words);
  }
  const n = run.steps.length;
  if (q.has('s') && !(Number(q.get('s')) >= 0 && Number(q.get('s')) < n)) bad(`step s=${q.get('s')} does not exist (${n} steps)`);
}

if (problems.length) { for (const p of problems) console.error('docs-links: ' + p); console.error(`docs-links: ${problems.length} problems in ${links.length} links`); process.exit(1); }
console.log(`docs-links: ${links.length} studio links in ${files.length} pages, all with a mode and an existing step`);
