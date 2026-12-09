// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Memory tab of micro-qwen4: what the model keeps from the past besides the attention cache.
//   · Gated DeltaNet layers (1, 3, 4): every value head keeps one 32×32 matrix, the same size at any story length.
//     At every token the head first lets the matrix fade (decay, 0..1: how much it keeps), then writes the token's
//     key and value into it with strength β. Here: the matrices after the current token, and β and decay over the run.
// The loop memory, the other memory of micro-qwen4, has its own tab (q4loop.js).
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4").
import { Q4Canvas, AMB, LIL, show, tx } from './q4canvas.js';

export class MemoryView extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.sel = -1; this.onStep = null; }

  setLayer(l) { this.sel = l; this.draw(); }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, f = this.f, NV = i.gdnHeads, DK = i.gdnKeyDim, DV = i.gdnValueDim;
    const gdn = i.layerKinds.map((k, l) => (k === 'gdn' ? l : -1)).filter((l) => l >= 0);
    const n = this.steps ? this.steps.length : 0;
    const top = 22, labW = 104, rh = Math.max(30, Math.min(170, (H - top - 8) / gdn.length));
    const sq = Math.max(20, Math.min(rh - 8, 110)), xM = 12 + labW, xS = xM + NV * (sq + 20) + 6, sW = W - xS - 12;
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4m.col.state', { dk: DK, dv: DV }), (sW > 60 ? xS : W - 12) - xM - 8), xM, 10);
    if (sW > 60) g.fillText(this.fit(g, tx('q4m.col.gates', { n }), sW), xS, 10);
    gdn.forEach((l, r) => {
      const y = top + r * rh, cy = y + rh / 2, y0 = cy - sq / 2;
      if (l === this.sel) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(6, y, W - 12, rh); }
      if (r > 0) { g.strokeStyle = '#2a2f36'; g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); }
      g.textAlign = 'left'; g.font = '600 11.5px ' + f.sans; g.fillStyle = f.text;
      g.fillText(tx('q4v.layer', { n: l + 1 }), 14, cy - 7);
      g.font = '10.5px ' + f.sans; g.fillStyle = f.muted; g.fillText(this.fit(g, 'Gated DeltaNet', labW - 10), 14, cy + 7);
      this.hits.push({ x: 6, y, w: labW, h: rh, tip: tx('q4v.tip.gdn'), layer: l, go: true });
      const St = s.gdnState, base = l * NV * DK * DV;
      let mx = 1e-6; for (let k = base; k < base + NV * DK * DV; k++) mx = Math.max(mx, Math.abs(St[k]));
      for (let h = 0; h < NV; h++) {
        const x = xM + h * (sq + 20), cwx = sq / DV, chy = sq / DK;
        for (let a = 0; a < DK; a++) for (let b = 0; b < DV; b++) {
          const v = St[base + (h * DK + a) * DV + b] / mx, al = Math.min(1, Math.abs(v)) ** 0.6;
          if (al < 0.03) continue;
          g.fillStyle = `rgba(${v >= 0 ? AMB : LIL},${al})`; g.fillRect(x + b * cwx, y0 + a * chy, cwx + 0.2, chy + 0.2);
        }
        g.strokeStyle = '#31363e'; g.strokeRect(x - 0.5, y0 - 0.5, sq + 1, sq + 1);
        const be = s.gdnBeta[l * NV + h], de = s.gdnDecay[l * NV + h];
        g.fillStyle = '#2a2f36'; g.fillRect(x + sq + 4, y0, 4, sq); g.fillRect(x + sq + 10, y0, 4, sq);
        g.fillStyle = `rgb(${AMB})`; g.fillRect(x + sq + 4, y0 + sq * (1 - be), 4, sq * be);
        g.fillStyle = f.muted; g.fillRect(x + sq + 10, y0 + sq * (1 - de), 4, sq * de);
        this.hits.push({ x, y: y0, w: sq, h: sq, tip: (mx2, my2) => {
          const b = Math.min(DV - 1, Math.floor((mx2 - x) / cwx)), a = Math.min(DK - 1, Math.floor((my2 - y0) / chy));
          return tx('q4m.tip.cell', { h: h + 1, a: a + 1, b: b + 1, v: St[base + (h * DK + a) * DV + b].toFixed(3) });
        } });
        this.hits.push({ x: x + sq + 2, y: y0, w: 14, h: sq, tip: tx('q4v.tip.state', { h: h + 1, b: be.toFixed(2), d: de.toFixed(2), dk: DK, dv: DV }) });
      }
      // β (amber) and decay (grey) of the three heads over the run, one thin lane per head
      if (sW > 60 && n) {
        const sw = sW / n, lh = sq / NV;
        g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(xS, y0, sW, sq);
        for (let h = 0; h < NV; h++) {
          const ly = y0 + h * lh, line = (key, col) => {
            g.strokeStyle = col; g.beginPath();
            for (let t = 0; t < n; t++) { const v = this.steps[t][key][l * NV + h], px = xS + (t + 0.5) * sw, py = ly + lh - 2 - (lh - 4) * v; t ? g.lineTo(px, py) : g.moveTo(px, py); }
            g.stroke();
          };
          line('gdnDecay', 'rgba(160,166,176,0.7)'); line('gdnBeta', `rgb(${AMB})`);
        }
        this.cursor(g, xS, sw, y0, sq);
        this.hits.push({ x: xS, y: y0, w: sW, h: sq, go: true, steps: { sw }, tip: (mx2, my2) => {
          const t = this.stepAt(mx2, xS, sw), h = Math.min(NV - 1, Math.floor((my2 - y0) / lh)), st = this.steps[t];
          return st ? tx('q4m.tip.gates', { t: t + 1, tok: show(this.e.tokenText[st.input]), h: h + 1, b: st.gdnBeta[l * NV + h].toFixed(2), d: st.gdnDecay[l * NV + h].toFixed(2) }) : '';
        } });
      }
    });
  }

  click(h, mx) {
    if (h.steps) { const t = this.stepAt(mx, h.x, h.steps.sw); if (t >= 0 && this.onStep) this.onStep(t); return; }
    if (h.layer !== undefined) this.setLayer(this.sel === h.layer ? -1 : h.layer);
  }
}
