// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// Точное разложение логита по частям модели. Считается одинаково во всех видах: в 3D-окне «Модель», в окне «Внимание»
// и в колонке «Модель» на телефоне, поэтому числа в них совпадают.
//
// Финальная норма делит весь остаточный поток на его rms, поэтому вклад части потока в логит токена — это её
// проекция через норму и словарь (engine.lens) в масштабе фактического потока. Вклады эмбеддинга, attention и MLP
// всех слоёв в сумме дают логит модели (расхождение в сотых).

const rms = (a) => { let q = 0; for (const x of a) q += x * x; return Math.sqrt(q / a.length); };

// сколько очков вектор v (часть остаточного потока шага step) добавил логиту токена tok
export function partLogit(engine, step, v, tok) {
  // residLayers: micro-qwen4's attention view counts only the attention layers, the stream has all of them (q4.js)
  const { dim: d } = engine.info, L = engine.info.residLayers ?? engine.info.layers, xf = step.resid.subarray(L * d, (L + 1) * d);
  const rv = rms(v); return rv < 1e-9 ? 0 : engine.lens(v)[tok] * rv / rms(xf);
}

// вклад головы h слоя l: её выход через W_o, прочитанный логит-линзой. Четыре головы слоя в сумме дают вклад attention
export function headPart(engine, step, l, h, tok) {
  const { dim: d, heads: H, headDim: hd } = engine.info, Wo = engine.weights(l, 'o'), ho = step.headOut, v = new Float32Array(d);
  for (let i = 0; i < d; i++) { let y = 0; const row = i * H * hd + h * hd; for (let j = 0; j < hd; j++) y += Wo[row + j] * ho[(l * H + h) * hd + j]; v[i] = y; }
  return partLogit(engine, step, v, tok);
}

// Цепочка счёта токена по ходу потока: счёт после эмбеддинга, затем для каждого слоя вклад attention, счёт после
// него, вклад MLP и счёт на выходе слоя. Элементы: { kind: 'run' | 'attn' | 'mlp', layer, mid, value }.
export function scoreChain(engine, step, tok) {
  const { layers: L, dim: d } = engine.info, vec = new Float32Array(d), out = [];
  const total = (l, mid) => { for (let i = 0; i < d; i++) vec[i] = step.resid[l * d + i] + (mid ? step.attnOut[l * d + i] : 0); return partLogit(engine, step, vec, tok); };
  const delta = (arr, l) => partLogit(engine, step, Float32Array.from(arr.subarray(l * d, (l + 1) * d)), tok);
  out.push({ kind: 'run', layer: -1, mid: false, value: total(0, false) });
  for (let l = 0; l < L; l++) {
    out.push({ kind: 'attn', layer: l, value: delta(step.attnOut, l) });
    out.push({ kind: 'run', layer: l, mid: true, value: total(l, true) });
    out.push({ kind: 'mlp', layer: l, value: delta(step.mlpOut, l) });
    out.push({ kind: 'run', layer: l, mid: false, value: total(l + 1, false) });
  }
  return out;
}

// int8 as the C engine (mq4.c quant_s8): a scale per row, halves away from zero
function q8(x) {
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v));
  const sc = m / 127 + 1e-12, q = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const t = Math.sign(x[i]) * Math.round(Math.abs(x[i]) / sc); q[i] = Math.max(-127, Math.min(127, t)) * sc; }
  return q;
}

// micro-qwen4: how many points each loop memory gave token tok through the decoder layer dec at step t of the run.
// Head h reads the value of memory p with weight a[h][p]; its output is gate_h ⊙ Σ_p a[h][p]·v_p, then the out
// projection, so the score splits exactly over (head, memory): (a[h][p] v_p)·(gate_h ⊙ r_h) / rms(stream), with
// r_h = W_o(head h)ᵀ · dir(tok). As in the engine, v_p sits in the cache as int8 and the weights a[h][·] are
// rounded to int8 before the sum, so the parts add up to the loop's score. Returns parts[h][p] (H × (pos+1)).
export function memoryParts(engine, steps, t, dec, tok) {
  const s = steps[t], { dim: d, heads: H, headDim: hd, kvHeads: G } = engine.info, np = s.pos + 1;
  const dir = engine.scoreDir(tok), Wo = engine.weights(dec, 'o'), L = engine.info.layers;
  const xf = s.resid.subarray(L * d, (L + 1) * d), scale = 1 / rms(xf), parts = [];
  const vq = [], vsc = [];       // the cache: value rows as int8 times their scale
  for (let p = 0; p < np; p++) for (let g = 0; g < G; g++) {
    const v = q8(steps[p].vOut.subarray((dec * G + g) * hd, (dec * G + g + 1) * hd));
    let m = 0; for (const x of v) m = Math.max(m, Math.abs(x));
    vsc[p * G + g] = m / 127 + 1e-12; vq[p * G + g] = v;
  }
  for (let h = 0; h < H; h++) {
    const r = new Float32Array(hd), gate = s.attnGate.subarray((dec * H + h) * hd, (dec * H + h + 1) * hd), g = Math.floor(h / (H / G));
    for (let i = 0; i < d; i++) { const di = dir[i], row = i * H * hd + h * hd; for (let j = 0; j < hd; j++) r[j] += Wo[row + j] * di; }
    for (let j = 0; j < hd; j++) r[j] *= gate[j] * scale;
    const a = s.attnP.subarray((dec * H + h) * np, (dec * H + h + 1) * np), w = new Float32Array(np), row = new Float32Array(np);
    // attend_q8: the weights times the value scales, rounded to int8, then over the int8 values
    for (let p = 0; p < np; p++) w[p] = a[p] * vsc[p * G + g];
    const wq = q8(w);
    for (let p = 0; p < np; p++) {
      const v = vq[p * G + g], k = wq[p] / vsc[p * G + g];
      let y = 0; for (let j = 0; j < hd; j++) y += r[j] * v[j];
      row[p] = k * y;
    }
    parts.push(row);
  }
  return parts;
}

// Gated DeltaNet unrolled (mq4.h, gdn_k/gdn_v): at every token a head keeps a·(I − β·k·kᵀ) of its state and adds
// β·k·vᵀ, so its state after token t is a sum of the writes of the tokens before it:
//   S_t = Σ_j (P_tj k_j)(β_j v_j)ᵀ,   P_tj = M_t ⋯ M_j+1,   M_i = a_i (I − β_i k_i k_iᵀ).
// k_j has length 1, so |P_tj k_j| (0..1) is the share of token j's write that is still there, and β_j·|P_tj k_j| how
// much of it the memory holds now, as a share of a full write. Exact, the same sum the engine runs (state() checks it).
export function gdnWrites(e, steps, t, l, h) {
  const i = e.info, NV = i.gdnHeads, NK = i.gdnKeyHeads, DK = i.gdnKeyDim, rep = NV / NK;
  const key = (s) => s.gdnK.subarray((l * NK + Math.floor(h / rep)) * DK, (l * NK + Math.floor(h / rep) + 1) * DK);
  const beta = (s) => s.gdnBeta[l * NV + h], decay = (s) => s.gdnDecay[l * NV + h];
  const out = [];
  for (let j = 0; j <= t; j++) {
    const u = Float64Array.from(key(steps[j]));
    for (let k = j + 1; k <= t; k++) {
      const ki = key(steps[k]), b = beta(steps[k]), a = decay(steps[k]);
      let dot = 0; for (let x = 0; x < DK; x++) dot += ki[x] * u[x];
      for (let x = 0; x < DK; x++) u[x] = a * (u[x] - b * ki[x] * dot);
    }
    let n = 0; for (let x = 0; x < DK; x++) n += u[x] * u[x];
    const kept = Math.sqrt(n);
    out.push({ u, beta: beta(steps[j]), kept, held: beta(steps[j]) * kept });
  }
  // the state rebuilt from the writes, [dk][dv], to compare with the engine's own (gdnState)
  out.state = () => {
    const DV = i.gdnValueDim, S = new Float64Array(DK * DV);
    out.forEach((w, j) => { const v = steps[j].gdnV.subarray((l * NV + h) * DV, (l * NV + h + 1) * DV);
      for (let x = 0; x < DK; x++) for (let y = 0; y < DV; y++) S[x * DV + y] += w.u[x] * w.beta * v[y]; });
    return S;
  };
  return out;
}

// Half-life of a decay: in how many tokens a memory keeps half of what it had, a^n = 1/2 (∞ for a ≥ 1)
export const halfLife = (a) => (a >= 0.99999 ? Infinity : a <= 1e-6 ? 0 : Math.log(0.5) / Math.log(a));
