// Wrapper over the WebAssembly engine of micro-qwen4 (engine/viz4.c, module mq4viz.{js,wasm}). It extends the qwen3
// wrapper (engine.js): the same settings, forcing, logit lens and decoding records; the order is made of service
// tokens, and a step also records the GDN memory, the MoE router and the loop memory. Format: TRACE.md, "micro-qwen4".
import createMQ4Viz from './mq4viz.js';
import { Engine } from './engine.js';

// service tokens of micro-qwen4 (scripts/prepare_instruct.py in micro-qwen4: 4097 + index)
export const SERVICE = ['USER', 'ASSISTANT', 'SUMMARIZE', 'WORDS', 'FEATURES', 'PLOT', 'SENTENCE', 'DIALOGUE',
  'BAD_ENDING', 'MORAL', 'TWIST', 'FORESHADOWING', 'CONFLICT'];
// features of an order, as bits (viz4.h viz_begin_order)
export const FEATURE = { dialogue: 1, badEnding: 2, moral: 4, twist: 8 };

export async function loadEngine4(modelBytes, wasmOptions = {}) {
  const M = await createMQ4Viz(wasmOptions);
  const e = new Engine4(M);
  e.load(modelBytes);
  return e;
}

export class Engine4 extends Engine {
  constructor(M) {
    super(M);
    const c = (name, ret, args) => M.cwrap(name, ret, args);
    Object.assign(this.f, {
      beginOrder: c('viz_begin_order', 'number', ['string', 'number', 'string']),
      orderLen: c('viz_order_len', 'number', []),
      orderTok: c('viz_order_tok', 'number', ['number']),
    });
    for (const n of ['tr_mix_out', 'tr_gdn_beta', 'tr_gdn_decay', 'tr_gdn_out', 'tr_gdn_state', 'tr_gdn_k', 'tr_gdn_v', 'tr_router_p',
      'tr_pick', 'tr_pick_w', 'tr_shared_g', 'tr_exp_out', 'tr_exp_act', 'tr_mem', 'tr_attn_gate']) {
      this.f[n] = c('viz_' + n, 'number', []);
    }
    this.f.scoreDir = c('viz_score_dir', 'number', ['number']);
    this.f.loopReplay = c('viz_loop_replay', 'number', ['number', 'number', 'number', 'number']);
    for (const n of ['lp_top_id', 'lp_top_p', 'lp_pout', 'lp_read']) this.f[n] = c('viz_' + n, 'number', []);
  }

  load(bytes) {
    const M = this.M, p = M._malloc(bytes.length);
    M.HEAPU8.set(bytes, p);
    const rc = this.f.load(p, bytes.length);
    M._free(p);
    if (rc) throw new Error('model failed to load: ' + rc);
    const i = (k) => this.f.info(k);
    const L = i(3);
    this.info = {
      vocab: i(0), dim: i(1), inter: i(2), layers: L, heads: i(4), kvHeads: i(5), headDim: i(6), maxPos: i(7),
      experts: i(8), topK: i(9), gdnHeads: i(10), gdnKeyDim: i(11), gdnValueDim: i(12), sharedInter: i(13),
      loops: i(14), gdnKeyHeads: i(15),
      // 'gdn' | 'attention' | 'decoder' (U-MoLT: reads the loop memory of the earlier tokens)
      layerKinds: Array.from({ length: L }, (_, l) => ['gdn', 'attention', 'decoder'][i(16 + l)]),
    };
    const dec = new TextDecoder('utf-8');
    this.tokenBytes = []; this.tokenText = [];
    for (let t = 0; t < this.info.vocab; t++) {
      const n = this.f.tokLen(t), ptr = this.f.tokPtr(t);
      const b = M.HEAPU8.slice(ptr, ptr + n);
      this.tokenBytes.push(b);
      const s = t - 4097;
      this.tokenText.push(t === 0 ? '<|endoftext|>' : s >= 0 ? (s < SERVICE.length ? SERVICE[s] : `<reserved ${s}>`) : dec.decode(b));
    }
    this.serviceFrom = 4097;
  }

  // the answer limit of micro-qwen4's evals (scripts/instruct_eval.py --max-new 320)
  settings(s = {}) { super.settings({ maxNew: 320, ...s }); }

  isService(t) { return t >= this.serviceFrom; }

  // An order: words ('dog, ball'), features (bits of FEATURE), sentence ('' for none). Returns the order's length.
  beginOrder(words = '', features = 0, sentence = '') {
    if (!this.cfg) this.settings();
    this.gen = [];
    this.reqWords = words.split(/[ ,]+/).filter(Boolean).map((w) => w.toLowerCase());
    const n = this.f.beginOrder(words, features, sentence);
    this.order = Array.from({ length: n }, (_, k) => this.f.orderTok(k));
    return n;
  }

  // Plain continuation of a text (the base model's task).
  begin(prompt, words = '') {
    const n = super.begin(prompt, words);
    this.order = Array.from({ length: n }, (_, k) => this.f.orderTok(k));
    return n;
  }

  step() {
    let cp = null;
    if (this.cfg.corpusPenalty && this.corpus) {
      cp = this.corpusPenaltyStep();
      const ex = new Float32Array(this.M.HEAPF32.buffer, this.f.extra(), this.info.vocab);
      ex.fill(0); for (const x of cp) ex[x.tok] += x.val;
      this.f.extraOn(cp.length ? 1 : 0);
    } else this.f.extraOn(0);
    const k = this.f.step();
    if (k <= 0) return null;
    const { vocab: V, dim: d, layers: L, heads: H, maxPos: P, experts: E, topK: K, gdnHeads: NV, gdnKeyDim: DK,
      gdnValueDim: DV } = this.info;
    const si = (i) => this.f.si(i), pos = si(0);
    const ap = this.f.tr_attn_p() >> 2, attnP = new Float32Array(L * H * (pos + 1));
    for (let x = 0; x < L * H; x++) attnP.set(this.M.HEAPF32.subarray(ap + x * P, ap + x * P + pos + 1), x * (pos + 1));
    const nb = si(6), nl = si(7), na = si(8), nk = si(9), nw = si(11);
    const bt = this.i32(this.f.bias_tok, nb), bv = this.f32(this.f.bias_val, nb);
    const lt = this.i32(this.f.loop_tok, nl), lv = this.f32(this.f.loop_val, nl);
    const kt = this.i32(this.f.topk_tok, nk), kp = this.f32(this.f.topk_p, nk);
    const words = [];
    for (let w = 0; w < nw; w++) {
      words.push({ text: this.M.UTF8ToString(this.f.wordText(w)), state: this.f.wordInt(w, 0), k: this.f.wordInt(w, 1),
        pieces: this.f.wordInt(w, 2), used: !!this.f.wordInt(w, 3) });
    }
    return {
      kind: k === 1 ? 'prompt' : 'gen', pos, input: si(1), output: si(2), forced: si(4), form: si(5), genIndex: si(10),
      resid: this.f32(this.f.tr_resid, (L + 1) * d),
      mixOut: this.f32(this.f.tr_mix_out, L * d), mlpOut: this.f32(this.f.tr_mlp_out, L * d), attnP,
      headOut: this.f32(this.f.tr_head_out, L * H * this.info.headDim),
      attnGate: this.f32(this.f.tr_attn_gate, L * H * this.info.headDim),
      vOut: this.f32(this.f.tr_v_out, L * this.info.kvHeads * this.info.headDim),
      gdnBeta: this.f32(this.f.tr_gdn_beta, L * NV), gdnDecay: this.f32(this.f.tr_gdn_decay, L * NV),
      gdnOut: this.f32(this.f.tr_gdn_out, L * NV * DV), gdnState: this.f32(this.f.tr_gdn_state, L * NV * DK * DV),
      gdnK: this.f32(this.f.tr_gdn_k, L * this.info.gdnKeyHeads * DK), gdnV: this.f32(this.f.tr_gdn_v, L * NV * DV),
      routerP: this.f32(this.f.tr_router_p, L * E), pick: this.i32(this.f.tr_pick, L * K),
      pickW: this.f32(this.f.tr_pick_w, L * K), sharedG: this.f32(this.f.tr_shared_g, L),
      expOut: this.f32(this.f.tr_exp_out, L * (K + 1) * d),
      expAct: this.f32(this.f.tr_exp_act, L * (K + 1) * Math.max(this.info.inter, this.info.sharedInter)),
      mem: this.f32(this.f.tr_mem, d), finalNorm: this.f32(this.f.tr_final_norm, d),
      logitsRaw: this.f32(this.f.logits_raw, V), logitsFinal: this.f32(this.f.logits_final, V),
      bias: bt.map((t, i) => ({ tok: t, val: bv[i] })),
      loop: k === 2 && cp && si(4) < 0 ? cp : lt.map((t, i) => ({ tok: t, val: lv[i] })),
      allowed: this.i32(this.f.allowed, na), topk: kt.map((t, i) => ({ tok: t, p: kp[i] })),
      sampleR: this.f.sf(0), entropy: this.f.sf(1),
      words, wordsUsed: si(12),
      wb: { base: this.f.wb(0), u0: this.f.wb(1), u: this.f.wb(2), t: this.f.wb(3), tau: this.f.wb(4) },
    };
  }

  // A whole run of an order: { order, words, features, sentence, nPrompt, settings, steps }.
  runOrder(words = '', features = 0, sentence = '', onStep = null) {
    const nPrompt = this.beginOrder(words, features, sentence), steps = [];
    for (let r; (r = this.step());) { steps.push(r); if (r.kind === 'gen' && r.output > 0) this.gen.push(r.output); if (onStep) onStep(r); }
    return { order: this.order, words, features, sentence, nPrompt, settings: { ...this.cfg }, steps };
  }

  run(prompt, words = '', onStep = null) {
    const nPrompt = this.begin(prompt, words), steps = [];
    for (let r; (r = this.step());) { steps.push(r); if (r.kind === 'gen' && r.output > 0) this.gen.push(r.output); if (onStep) onStep(r); }
    return { prompt, words, nPrompt, settings: { ...this.cfg }, steps };
  }

  // The direction of token tok's score in the residual stream (its output-layer row times the final norm weights):
  // the score a part v of the stream adds is dot(dir, v) / rms(the stream after the last layer), as contrib.js
  // Loop passes of the story generated so far (viz4.c viz_loop_replay): passes loops as in training, then the
  // generation pass. Per pass q (0..passes-1: loop q+1; passes: generation) and step p: the model's own top
  // candidates (tok, p) at temperature 1, the probability of the token the story has next, and what layers la and lb
  // read (mean weight over heads, per earlier position). Rebuilds nothing else: the engine ends as the story left it.
  loopPasses(passes, la, lb, nSteps) {
    const N = this.f.loopReplay(passes, la, lb, nSteps);
    if (N <= 0) return null;
    const Q = passes + 1, K = 6;
    const ids = this.i32(this.f.lp_top_id, Q * N * K), ps = this.f32(this.f.lp_top_p, Q * N * K);
    const pout = this.f32(this.f.lp_pout, Q * N), read = this.f32(this.f.lp_read, Q * 2 * N * N);
    const at = (q, p) => {
      const o = (q * N + p) * K, top = [];
      for (let k = 0; k < K; k++) if (ids[o + k] >= 0) top.push({ tok: ids[o + k], p: ps[o + k] });
      return { top, pOut: pout[q * N + p], read: [0, 1].map((w) => read.subarray(((q * 2 + w) * N + p) * N, ((q * 2 + w) * N + p) * N + p + 1)) };
    };
    return { passes, n: N, at };
  }

  scoreDir(tok) { const p = this.f.scoreDir(tok); return p ? this.M.HEAPF32.slice(p >> 2, (p >> 2) + this.info.dim) : null; }

  // The out projection of layer l in float ('o': [dim × heads·headDim] for attention layers), as Engine.weights.
  weights(layer, which) {
    if (which !== 'o') throw new Error('weights: only "o" in the micro-qwen4 engine');
    this.wcache = this.wcache || {};
    if (!this.wcache[layer]) {
      const cols = this.info.layerKinds[layer] === 'gdn' ? this.info.gdnHeads * this.info.gdnValueDim : this.info.heads * this.info.headDim;
      const p = this.f.weights(layer, 0) >> 2;
      this.wcache[layer] = this.M.HEAPF32.slice(p, p + this.info.dim * cols);
    }
    return this.wcache[layer];
  }
}
