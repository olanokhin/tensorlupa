// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The schema of micro-qwen4 in the Model tab: where the score of the chosen token comes from. The embedding, then in
// every layer the mixer (Gated DeltaNet, attention or the loop decoder) and the experts each add a part; the parts
// add up to the score (contrib.js partLogit, the same lens as the micro-qwen3 views). A waterfall: every bar starts
// where the previous one ended. A click on a row opens its details: Memory (Gated DeltaNet), Loop, Attention, Experts.
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4").
import { Q4Canvas, AMB, LIL, show, sgn, tx } from './q4canvas.js';
import { partLogit } from './contrib.js';

export class Q4View extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.onOpen = null; }

  prepare(s) {
    const { layers: L, dim: d } = this.e.info, tok = s.output, rows = [];
    const part = (arr, l) => partLogit(this.e, s, arr.subarray(l * d, (l + 1) * d), tok);
    rows.push({ kind: 'emb', v: partLogit(this.e, s, s.resid.subarray(0, d), tok) });
    for (let l = 0; l < L; l++) {
      rows.push({ kind: this.e.info.layerKinds[l], l, v: part(s.mixOut, l) });
      rows.push({ kind: 'moe', l, v: part(s.mlpOut, l) });
    }
    this.rows = rows;
    this.total = partLogit(this.e, s, s.resid.subarray(L * d, (L + 1) * d), tok);
  }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, f = this.f, L = i.layers, rows = this.rows, tok = show(this.e.tokenText[s.output]);
    const top = 10, n = rows.length + 1, rh = Math.max(12, Math.min(30, (H - top - 6) / n));
    const labW = Math.min(190, Math.max(130, W * 0.3)), numW = 52, x0 = 14 + labW, bw = W - x0 - numW - 18;
    // the scale: from the lowest to the highest point of the running sum (and 0)
    let run = 0, lo = 0, hi = 0;
    for (const r of rows) { r.from = run; run += r.v; r.to = run; lo = Math.min(lo, run); hi = Math.max(hi, run); }
    lo = Math.min(lo, this.total); hi = Math.max(hi, this.total);
    const span = Math.max(1e-6, hi - lo), X = (v) => x0 + 6 + (bw - 12) * (v - lo) / span;
    // the zero line
    g.strokeStyle = '#3a3f47'; g.beginPath(); g.moveTo(X(0) + 0.5, top - 4); g.lineTo(X(0) + 0.5, top + n * rh); g.stroke();
    const enc = i.layerKinds.indexOf('decoder') - 1;   // the encoder: the layers before the decoder part (U-MoLT 3+2)
    rows.forEach((r, k) => {
      const y = top + k * rh, cy = y + rh / 2, isMix = r.kind !== 'emb' && r.kind !== 'moe';
      if (isMix && r.l > 0) { g.strokeStyle = '#2a2f36'; g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); }
      // the loop memory is taken here: after the encoder layers, before the decoder
      if (isMix && r.l === enc + 1) {
        g.strokeStyle = 'rgba(169,140,240,0.55)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); g.setLineDash([]);
      }
      g.textAlign = 'left';
      let label, sub = '', tip, open;
      if (r.kind === 'emb') { label = tx('q4s.emb'); tip = tx('q4s.tip.emb', { v: sgn(r.v), tok }); }
      else if (r.kind === 'moe') { label = tx('q4s.moe'); tip = tx('q4v.tip.scoreMoe', { v: sgn(r.v), tok }) + '\n' + tx('q4s.tip.open.experts'); open = 'experts'; }
      else {
        label = tx('q4v.layer', { n: r.l + 1 }); sub = tx('q4v.kind.' + r.kind);
        open = r.kind === 'gdn' ? 'memory' : r.kind === 'decoder' ? 'loop' : 'attention';
        tip = tx(r.kind === 'gdn' ? 'q4v.tip.scoreGdn' : r.kind === 'decoder' ? 'q4v.tip.scoreLoop' : 'q4v.tip.scoreAttn', { v: sgn(r.v), tok }) + '\n' + tx('q4s.tip.open.' + open);
      }
      if (isMix || r.kind === 'emb') {
        g.font = '600 11.5px ' + f.sans; g.fillStyle = f.text; g.fillText(label, 14, cy);
        if (sub) { const w = g.measureText(label).width; g.font = '10.5px ' + f.sans; g.fillStyle = r.kind === 'gdn' ? f.muted : `rgb(${AMB})`; g.fillText(sub, 14 + w + 8, cy); }
      } else { g.font = '10.5px ' + f.sans; g.fillStyle = f.muted; g.fillText(label, 26, cy); }
      // the bar from the running sum before this part to after it; a thin connector to the next bar
      const a = X(r.from), b = X(r.to), bh = Math.max(6, rh - 9);
      g.fillStyle = Math.abs(r.v) < 0.05 ? '#4a4f57' : r.v > 0 ? `rgba(${AMB},0.9)` : `rgba(${LIL},0.9)`;
      g.fillRect(Math.min(a, b), cy - bh / 2, Math.max(1.5, Math.abs(b - a)), bh);
      if (k + 1 < rows.length) { g.strokeStyle = '#4a4f57'; g.beginPath(); g.moveTo(b + 0.5, cy + bh / 2); g.lineTo(b + 0.5, cy + rh - bh / 2); g.stroke(); }
      g.font = '11px ' + f.mono; g.textAlign = 'right';
      g.fillStyle = Math.abs(r.v) < 0.05 ? f.dim : r.v > 0 ? `rgb(${AMB})` : `rgb(${LIL})`;
      g.fillText(sgn(r.v), W - 12, cy);
      this.hits.push({ x: 6, y, w: W - 12, h: rh, tip, open, l: r.l, go: !!open });
    });
    // the score: the sum of all parts
    const y = top + rows.length * rh, cy = y + rh / 2, bh = Math.max(6, rh - 9);
    g.strokeStyle = '#3a3f47'; g.beginPath(); g.moveTo(8, y + 0.5); g.lineTo(W - 8, y + 0.5); g.stroke();
    g.textAlign = 'left'; g.font = '600 11.5px ' + f.sans; g.fillStyle = f.chosen; g.fillText(tx('q4s.total'), 14, cy);
    g.fillRect(Math.min(X(0), X(this.total)), cy - bh / 2, Math.max(1.5, Math.abs(X(this.total) - X(0))), bh);
    g.font = '11px ' + f.mono; g.textAlign = 'right'; g.fillText(sgn(this.total), W - 12, cy);
    this.hits.push({ x: 6, y, w: W - 12, h: rh, tip: tx('q4s.tip.total', { v: sgn(this.total), tok }) });
    // encoder and decoder brackets; the dashed line between them is where the loop memory is taken
    const yb0 = top + 3 + rh, yb1 = top + (1 + 2 * (enc + 1)) * rh - 3, yb2 = top + (1 + 2 * L) * rh - 3;
    g.strokeStyle = f.dim; g.lineWidth = 1;
    g.beginPath(); g.moveTo(9, yb0); g.lineTo(6, yb0); g.lineTo(6, yb1); g.lineTo(9, yb1); g.stroke();
    g.beginPath(); g.moveTo(9, yb1 + 6); g.lineTo(6, yb1 + 6); g.lineTo(6, yb2); g.lineTo(9, yb2); g.stroke();
    this.hits.push({ x: 0, y: yb0, w: 9, h: yb1 - yb0, tip: tx('q4v.tip.encoder') }, { x: 0, y: yb1 + 6, w: 9, h: yb2 - yb1 - 6, tip: tx('q4v.tip.decoder') });
    this.hits.push({ x: 6, y: yb1 - 1, w: W - 12, h: 8, tip: tx('q4s.tip.memHere'), open: 'loop', go: true });
  }

  click(h) { if (h.open && this.onOpen) this.onOpen(h.open, h.l); }
}
