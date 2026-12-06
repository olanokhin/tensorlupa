// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// micro-qwen4 in the views made for micro-qwen3. Of its five layers only two have attention (layer 2, and layer 5:
// the loop's decoder, which reads the memory of the earlier tokens); the three Gated DeltaNet layers keep a memory
// of fixed size instead. The attention view gets an engine and steps that show only the attention layers, in the
// layout it knows (layers × heads × positions); the numbers are the model's own, nothing is recomputed.

// which layers have attention, and their names in the views ('a.layer.q4': "layer 2", "layer 5 · loop")
export function attnLayers(e) { return e.info.layerKinds.map((k, l) => (k === 'gdn' ? -1 : l)).filter((l) => l >= 0); }

// multiplications per token outside attention over the cache: every matrix the token passes (the experts it picks,
// not all 24), the GDN memory update and read, the output layer. The growth chart compares attention with this.
function macs(i) {
  const d = i.dim, kd = i.gdnKeyHeads * i.gdnKeyDim, vd = i.gdnHeads * i.gdnValueDim, ahd = i.heads * i.headDim, kv = 2 * i.kvHeads * i.headDim;
  const moe = i.experts * d + i.topK * 3 * d * i.inter + 3 * d * i.sharedInter + d;
  let n = i.vocab * d;
  for (const k of i.layerKinds) {
    if (k === 'gdn') n += (2 * kd + vd + vd + 2 * i.gdnHeads) * d + vd * d + 3 * i.gdnHeads * i.gdnKeyDim * i.gdnValueDim;
    else if (k === 'attention') n += (2 * ahd + kv) * d + ahd * d;
    else n += 2 * ahd * d + kv * d + ahd * d;          // decoder: queries and gates, memory keys and values, out
    n += moe;
  }
  return n;
}

// an engine-like object for AttentionView, GrowthChart and contrib.js: layers = the attention layers only
export function attnEngine(e) {
  const A = attnLayers(e), i = e.info;
  return {
    real: e, layers: A, tokenText: e.tokenText,
    info: { ...i, layers: A.length, residLayers: i.layers, layerNames: A.map((l) => ({ n: l + 1, kind: i.layerKinds[l] })), macs: macs(i) },
    weights: (l, which) => e.weights(A[l], which),
    lens: (x) => e.lens(x),
  };
}

// the steps in the attention layout: attnP, headOut and vOut of the attention layers; the rest as recorded
export function attnSteps(ae, steps) {
  const A = ae.layers, i = ae.real.info, H = i.heads, hd = i.headDim, KV = i.kvHeads;
  return steps.map((s) => {
    const n = s.pos + 1, attnP = new Float32Array(A.length * H * n), headOut = new Float32Array(A.length * H * hd), vOut = new Float32Array(A.length * KV * hd);
    A.forEach((l, k) => {
      attnP.set(s.attnP.subarray(l * H * n, (l + 1) * H * n), k * H * n);
      headOut.set(s.headOut.subarray(l * H * hd, (l + 1) * H * hd), k * H * hd);
      vOut.set(s.vOut.subarray(l * KV * hd, (l + 1) * KV * hd), k * KV * hd);
    });
    return { ...s, attnP, headOut, vOut };
  });
}
