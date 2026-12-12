// What every expert of micro-qwen4 usually takes: the model reads real stories (TinyStoriesInstruct valid, "write"
// pairs with words, the story forced token by token, nothing sampled) and for every layer and expert we count on which
// input tokens the router picked it (either of the two picks). Writes web/model4-experts.json for the Experts tab.
//   node scripts/expert-habits.mjs <valid.jsonl> [stories=600] [model=web/micro-qwen4-umolt-8bit-cc3aaea0.mq4w]
// valid.jsonl is micro-qwen4's data-hot/noFC-valid/valid.jsonl (scripts/prepare_instruct.py there).
// Per expert: share = its picks / all picks of the layer; top = up to 8 tokens ranked by (c / picks of the expert) ×
// (c / times the token was read): tokens that are both common for the expert and mostly sent to it. Each top item is
// [token id, c, times read].
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

const [, , VALID, NS = '600', MODEL = 'web/micro-qwen4-umolt-8bit-cc3aaea0.mq4w'] = process.argv;
if (!VALID) { console.error('usage: node scripts/expert-habits.mjs <valid.jsonl> [stories] [model]'); process.exit(1); }
const { loadEngine4 } = await import(new URL('../web/engine/engine4.js', import.meta.url));
const e = await loadEngine4(new Uint8Array(readFileSync(MODEL)));
const { layers: L, experts: E, topK: K } = e.info, S = Number(NS);
const WORDS = 4100, ASSISTANT = 4098;

const cnt = Array.from({ length: L * E }, () => new Map()), picks = new Int32Array(L * E), read = new Map();
let stories = 0, tokens = 0;
const t0 = Date.now();
for await (const line of createInterface({ input: createReadStream(VALID) })) {
  if (stories >= S) break;
  const r = JSON.parse(line);
  if (r.task !== 'write' || !r.clean) continue;
  const ids = r.ids, w = ids.indexOf(WORDS), a = r.answer_start;
  if (w < 0 || ids[a - 1] !== ASSISTANT) continue;
  let end = w + 1; while (end < a && ids[end] < 4097) end++;
  const words = ids.slice(w + 1, end).map((t) => e.tokenText[t]).join('').replace(/,/g, ' ').trim().split(/\s+/).join(' ');
  const answer = ids.slice(a);
  if (answer.length < 8) continue;
  e.beginOrder(words, 0, '');
  const p = e.M._malloc(answer.length * 4);
  e.M.HEAP32.set(answer, p >> 2); e.M._viz_force(p, answer.length); e.M._free(p);
  for (let st; (st = e.step());) {
    if (st.kind !== 'gen') continue;          // the story only: the order is the same few service tokens
    const tok = st.input; tokens++; read.set(tok, (read.get(tok) || 0) + 1);
    for (let l = 0; l < L; l++) for (let k = 0; k < K; k++) {
      const x = l * E + st.pick[l * K + k]; picks[x]++; cnt[x].set(tok, (cnt[x].get(tok) || 0) + 1);
    }
  }
  stories++;
}
const out = { model: MODEL.split('/').pop(), source: 'TinyStoriesInstruct valid, write pairs with words, story forced', stories, tokens, layers: [] };
for (let l = 0; l < L; l++) {
  const row = [];
  for (let x = 0; x < E; x++) {
    const n = picks[l * E + x], m = cnt[l * E + x];
    const top = [...m].filter(([, c]) => c >= 5).map(([t, c]) => [t, c, read.get(t), (c / n) * (c / read.get(t))])
      .sort((u, v) => v[3] - u[3]).slice(0, 8).map((u) => u.slice(0, 3));
    row.push({ share: +(n / (tokens * K)).toFixed(4), top });
  }
  out.layers.push(row);
}
writeFileSync('web/model4-experts.json', JSON.stringify(out));
console.log(`${stories} stories, ${tokens} tokens, ${((Date.now() - t0) / 1000).toFixed(0)} s → web/model4-experts.json`);
