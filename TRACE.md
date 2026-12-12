# Trace format

The browser engine (`web/engine/engine.js` over `engine/viz.c` compiled to WebAssembly) records every step of a run
as a plain JS object. The editor only reads these records, so scrubbing back in time never recomputes anything.

A **step** = one input token at position `pos` → one forward pass → logits → (for answer tokens) word bias, automaton,
suffix mask, optional loop penalty → the chosen token. Prompt steps are recorded too (their next token is known).

```js
run = { prompt, words, nPrompt, settings, steps: [step, …] }

step = {
  kind: 'prompt' | 'gen',   pos, input, output,       // token ids; output of the last gen step may be a stop token (≤ 2)
  genIndex,                 // index of this token in the answer (gen steps)
  // model internals (L layers, d = 112, I = 336, H = 4 heads)
  resid:     Float32Array((L+1)·d),   // residual stream before each layer and after the last
  attnOut:   Float32Array(L·d),       // attention contribution of each layer (after o_proj)
  mlpOut:    Float32Array(L·d),       // MLP contribution (after down_proj);  resid[l+1] = resid[l] + attnOut[l] + mlpOut[l]
  mlpAct:    Float32Array(L·I),       // SwiGLU "neurons": silu(gate)·up
  attnP:     Float32Array(L·H·(pos+1)),  // attention weights of this token over positions 0..pos, per layer and head
  finalNorm: Float32Array(d),         // input of the output layer
  headOut:   Float32Array(L·H·hd),    // attention head outputs (before o_proj)
  vOut:      Float32Array(L·KV·hd),   // value vector of this token (what later tokens read from it)
  // decoding, stage by stage
  logitsRaw:   Float32Array(V),       // model output
  logitsFinal: Float32Array(V),       // after bias, automaton mask, loop penalty; masked tokens = -1e30
  bias:    [{tok, val}],              // word bias (incl. the automaton's +4 to a second piece); forced piece: val = 1e9
  loop:    [{tok, val}],              // loop penalty (off by default)
  forced:  token | -1,                // automaton forced this piece (no sampling)
  form:    index | -1,                // a normal form of a requested word just ended → letter-continuations banned
  allowed: [token],                   // …except these (continuations to other normal forms)
  topk:    [{tok, p}],                // sampling candidates and probabilities after temperature and top-k
  entropy,                            // bits, of that distribution
  sampleR,                            // where the random draw landed, as a share of the probability mass
  words:   [{text, state, k, pieces, used}],  // state: 0 waiting, 1 started (k = 1), 2 assembling (k ≥ lock),
                                              //        3 form just completed, 4 used
  wordsUsed,
  wb: {base, u0, u, t, tau},          // word bias now: base · (u + u0 + 1) · (1 + t / tau)
}
```

Logit lens: `engine.lens(step.resid.subarray(l·d, (l+1)·d))` → Float32Array(V) — what the model would predict from the
residual stream after layer `l` (final RMSNorm + output layer). For `l = L` it equals `logitsRaw` exactly.

"Same text" mode (for comparing settings later): `engine.begin(prompt, words); engine.force(answerTokens)` — every
stage is computed as usual, but the answer tokens are taken from the list instead of being sampled.

## Checks

- `engine/cli model.bin` (native): lens(resid[L]) == logits, residual stream adds up, attention sums to 1, and the
  tokens equal a copy of the firmware loop for the same seed (12 runs).
- `web/engine/test_node.mjs`, `test_replay.mjs` (WebAssembly in Node): on the same text, logits match the native build
  to ~4·10⁻⁶ (float rounding in `expf`/`sqrtf` between libm's); where an int8 KV-cache value sits on a rounding edge,
  up to ~0.2 with the same leading token. Free runs match token for token in 16 of 20 stories.
- Speed in Node: ~1500 steps per second with full tracing.

## micro-qwen4

The second model has its own WebAssembly module (`web/engine/mq4viz.{js,wasm}` over `engine/viz4.c`, the C engine of
micro-qwen4 `engine/mq4.c` with 8-bit weights) and wrapper (`web/engine/engine4.js`, `Engine4` extends `Engine`).
The decoding is the same code (`microqwen.c`: word bias, automaton, loop penalty, sampling); the order is made of
service tokens: `engine.beginOrder(words, features, sentence)`, features as bits (`FEATURE.dialogue | FEATURE.moral`).
In an answer the ids without text (service tokens, the reserved block) are masked; `<|endoftext|>` is the only stop.

A step has the decoding fields above and, instead of the qwen3 internals (L = 5 layers: GDN, attention, GDN, GDN,
U-MoLT decoder; d = 192, H = 4 heads, E = 24 experts, K = 2 per token, NV = 3 GDN value heads, DK = DV = 32):

```js
  resid:     Float32Array((L+1)·d),   // residual stream before each layer and after the last
  mixOut:    Float32Array(L·d),       // the mixer's contribution: GDN or attention (after its out projection)
  mlpOut:    Float32Array(L·d),       // the MoE contribution;  resid[l+1] = resid[l] + mixOut[l] + mlpOut[l]
  attnP:     Float32Array(L·H·(pos+1)),  // attention weights (attention and decoder layers; GDN rows are zero)
  headOut:   Float32Array(L·H·hd),    // gated head outputs (attention layers)
  gdnBeta:   Float32Array(L·NV),      // GDN write strength per value head
  gdnDecay:  Float32Array(L·NV),      // how much of the memory it keeps at this token, a = exp(g)
  gdnOut:    Float32Array(L·NV·DV),   // head outputs after the gated norm
  gdnState:  Float32Array(L·NV·DK·DV),   // the GDN memory after this token (float)
  routerP:   Float32Array(L·E),       // router probabilities
  pick:      [L·K],                   // the experts picked, best first;  pickW: their weights (sum 1)
  sharedG:   Float32Array(L),         // the shared expert's gate
  expOut:    Float32Array(L·(K+1)·d), // what each picked expert (best first), then the shared one, adds (weighted);
                                      // the K+1 rows sum to mlpOut
  expAct:    Float32Array(L·(K+1)·I), // their hidden activations silu(gate)·up, I = max(expert width, shared width)
  mem:       Float32Array(d),         // this token's loop memory: what the decoder layer of later tokens reads
  finalNorm: Float32Array(d),
```

Checks: `engine/cli4 model.mq4w` (native; the trace adds up: lens(resid[L]) equals the logits exactly, the residual
stream sums, attention, router and picked weights sum to 1, the expert rows sum to mlpOut) and `web/engine/test_replay4.mjs` (WebAssembly against the
native build on the same text: logits to ~5·10⁻⁶ except one step at an int8 rounding edge, the leader the same at
every step). `sh build.sh check` runs both, and fails when the micro-qwen4 weights are not in `web/` (`node scripts/fetch-models.mjs`); it also replays two Completion runs (`cli4 --complete`) and checks the numbers of the Memory, Experts and Loop tabs against the engine (`web/engine/test_views4.mjs`) (or `MODEL4=path`). Speed: ~850 steps
per second with the full trace in Node and in the browser.
