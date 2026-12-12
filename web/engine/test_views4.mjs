// The numbers of the micro-qwen4 tabs, checked against the engine itself: node test_views4.mjs model.mq4w
//   Memory: the writes of a Gated DeltaNet head (contrib.js gdnWrites) add up to the state the engine holds.
//   Experts: the router's probabilities sum to 1, the picks are its top-k, the pick weights are those
//            probabilities renormalized, the experts' outputs add up to the layer's, the shares of the habit
//            file sum to 1 per layer.
//   Loop: the "as generated" pass of the pass player gives the token the story has next the same probability
//         as the step that generated it (temperature 1 on the raw logits; pass 1 differs by ~0.2), and every
//         read sums to 1.
import { readFileSync } from 'node:fs';
import { loadEngine4 } from './engine4.js';
import { gdnWrites } from '../contrib.js';
const [, , model, habitsPath] = process.argv;
const e = await loadEngine4(new Uint8Array(readFileSync(model)));
const I = e.info, { layers: L, experts: E, topK: K, gdnHeads: NV, gdnKeyDim: DK, gdnValueDim: DV } = I;
const fails = [];
const check = (name, worst, tol) => { console.log(`${name}: worst ${worst.toExponential(2)} (limit ${tol})`); if (!(worst <= tol)) fails.push(name); };

e.settings({ seed: 3, maxNew: 200 });
const run = e.runOrder('dog ball', 1, '');
const steps = run.steps, T = steps.length;

// Memory
const gdn = I.layerKinds.map((k, l) => (k === 'gdn' ? l : -1)).filter((l) => l >= 0);
let wMax = 0;
for (const t of [5, Math.floor(T / 2), T - 1]) for (const l of gdn) for (const h of [0, NV >> 1, NV - 1]) {
  const S = gdnWrites(e, steps, t, l, h).state(), G = steps[t].gdnState.subarray((l * NV + h) * DK * DV, (l * NV + h + 1) * DK * DV);
  let scale = 0; for (let x = 0; x < G.length; x++) scale = Math.max(scale, Math.abs(G[x]));
  for (let x = 0; x < G.length; x++) wMax = Math.max(wMax, Math.abs(S[x] - G[x]) / Math.max(scale, 1e-6));
}
check(`memory: writes rebuild the state (${gdn.length} GDN layers, 3 heads, 3 steps; relative)`, wMax, 1e-3);

// Experts
const moe = I.layerKinds.map((_, l) => l);
let pSum = 0, topBad = 0, wBad = 0;
for (const s of steps) for (const l of moe) {
  const P = s.routerP.subarray(l * E, (l + 1) * E), pk = Array.from(s.pick.slice(l * K, (l + 1) * K)), pw = s.pickW.slice(l * K, (l + 1) * K);
  let z = 0; for (const p of P) z += p; pSum = Math.max(pSum, Math.abs(z - 1));
  const kth = Math.min(...pk.map((x) => P[x]));
  for (let x = 0; x < E; x++) if (!pk.includes(x) && P[x] > kth + 1e-7) topBad++;
  const zk = pk.reduce((a, x) => a + P[x], 0);
  pk.forEach((x, k) => { wBad = Math.max(wBad, Math.abs(pw[k] - P[x] / zk)); });
}
check(`experts: router probabilities sum to 1 (${T} steps × ${L} layers)`, pSum, 1e-4);
check('experts: picks are the top-k of the router', topBad, 0);
check('experts: pick weights are the picked probabilities renormalized', wBad, 1e-4);
// what the tab shows per expert (expOut: the picked ones by weight, then the shared one by its gate) adds up to the
// MoE output of the layer, so the contributions on the right add up too
let oBad = 0;
for (const s of steps) for (const l of moe) for (let x = 0; x < I.dim; x++) {
  let sum = 0; for (let j = 0; j <= K; j++) sum += s.expOut[(l * (K + 1) + j) * I.dim + x];
  oBad = Math.max(oBad, Math.abs(sum - s.mlpOut[l * I.dim + x]));
}
check('experts: the experts\' outputs add up to the layer output', oBad, 1e-4);
if (habitsPath) {
  const hb = JSON.parse(readFileSync(habitsPath, 'utf8'));
  let hs = 0; for (const lay of hb.layers) hs = Math.max(hs, Math.abs(lay.reduce((a, x) => a + (x ? x.share : 0), 0) - 1));
  check(`experts: habit shares sum to 1 per layer (${hb.layers.length} layers)`, hs, 2e-3);
}

// Loop
const gen = steps.filter((s) => s.kind === 'gen'), nP = run.nPrompt;
const kinds = I.layerKinds, lp = e.loopPasses(3, kinds.indexOf('attention'), kinds.indexOf('decoder'), T);
let gBad = 0, rSum = 0, n = 0;
for (let p = 0; p + 1 < lp.n; p++) {
  const st = steps[p], nxt = steps[p + 1];
  const want = nxt.input, lg = st.logitsRaw; let mx = -Infinity; for (const v of lg) mx = Math.max(mx, v);
  let z = 0; for (const v of lg) z += Math.exp(v - mx);
  const pRec = Math.exp(lg[want] - mx) / z, a = lp.at(3, p);
  if (st.kind === 'gen') { gBad = Math.max(gBad, Math.abs(a.pOut - pRec)); n++; }
  for (let q = 0; q <= 3; q++) for (const r of lp.at(q, p).read) { let s = 0; for (const v of r) s += v; if (s > 0) rSum = Math.max(rSum, Math.abs(s - 1)); }
}
check(`loop: "as generated" matches the recorded steps (${n} steps; probability of the next token)`, gBad, 1e-3);
check('loop: every read of layers 2 and 5 sums to 1', rSum, 1e-4);

if (fails.length) { console.log('MISMATCH: ' + fails.join('; ')); process.exit(1); }
console.log('views: OK');
