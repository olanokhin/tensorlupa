// The same model up to rounding? node test_replay4.mjs model.mq4w "words" FEATURES dump.bin
// Completion: FEATURES = C and "words" is the prompt (cli4 --complete)
// dump.bin: from the native build (cli4 --dump): its answer tokens and the raw logits of every step. Here
// WebAssembly goes over the same text (viz_force) and compares the logits step by step (the rule: see the end).
import { readFileSync } from 'node:fs';
import { loadEngine4 } from './engine4.js';
const [, , model, words, feats, dump] = process.argv;
const buf = readFileSync(dump), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
let o = 0; const nt = dv.getInt32(o, true); o += 4;
const toks = []; for (let i = 0; i < nt; i++) { toks.push(dv.getInt32(o, true)); o += 4; }
const n = dv.getInt32(o, true); o += 4;
const e = await loadEngine4(new Uint8Array(readFileSync(model)));
const V = e.info.vocab;
e.settings({ maxNew: 200 });
if (feats === 'C') e.begin(words, ''); else e.beginOrder(words, Number(feats), '');
e.force(toks);
let s = 0, maxAbs = 0, maxLogit = 0, argmaxSame = 0, outSame = 0, edge = 0;
const t0 = performance.now();
for (let r; (r = e.step()) && s < n; s++) {
  let a1 = 0, a2 = 0, stepMax = 0;
  for (let i = 0; i < V; i++) {
    const nat = dv.getFloat32(o + (s * V + i) * 4, true), w = r.logitsRaw[i];
    stepMax = Math.max(stepMax, Math.abs(nat - w)); maxLogit = Math.max(maxLogit, Math.abs(nat));
    if (nat > dv.getFloat32(o + (s * V + a1) * 4, true)) a1 = i;
    if (w > r.logitsRaw[a2]) a2 = i;
  }
  maxAbs = Math.max(maxAbs, stepMax); edge += stepMax > 1e-3;
  argmaxSame += a1 === a2;
  if (r.kind === 'gen') outSame += r.output === toks[r.genIndex];
}
const ms = performance.now() - t0;
console.log(`${s} steps of ${n}: max |logit diff| ${maxAbs.toExponential(2)} (logits up to ${maxLogit.toFixed(1)}), ` +
  `steps above 1e-3: ${edge}, leader the same at ${argmaxSame}/${s}, the given text passed: ${outSame}/${nt}; ` +
  `${(1000 * s / ms).toFixed(0)} steps/s with the trace`);
// the same code without FMA: logits agree to float rounding (~1e-6), except where an int8 value (activations, KV
// cache) sits on a rounding edge after a 1-ulp difference of libm's expf/sqrtf: then up to ~0.2, the leader the same
if (maxAbs > 0.5 || argmaxSame !== s || outSame !== nt) { console.log('MISMATCH'); process.exit(1); }
