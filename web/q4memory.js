// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Memory tab of micro-qwen4: what the model keeps from the past besides the attention cache.
//   · Gated DeltaNet layers (1, 3, 4): every value head keeps one 32×32 matrix, the same size at any story length.
//     At every token the head first lets the matrix fade (decay, 0..1: how much it keeps), then writes the token's
//     key and value into it with strength β. Here: the matrices after the current token, and β and decay over the run.
//   · the loop memory: every token leaves a vector after the encoder (layers 1–3, through mem_norm); layer 5 of the
//     later tokens reads these vectors with attention. Here: the vectors of all tokens of the run and, under them,
//     how much layer 5 of the current token reads each one.
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4").
import { Q4Canvas, AMB, LIL, show, tx } from './q4canvas.js';

export class MemoryView extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.sel = -1; this.onStep = null; }

  setLayer(l) { this.sel = l; this.draw(); }

  // the loop memory of the whole run as a picture: a column per step, a row per number (each column normed)
  memImage() {
    if (this.imgFor === this.steps) return this.img;
    const n = this.steps.length, d = this.e.info.dim, c = document.createElement('canvas');
    c.width = n; c.height = d;
    const cx = c.getContext('2d'), im = cx.createImageData(n, d), A = AMB.split(',').map(Number), B = LIL.split(',').map(Number);
    for (let t = 0; t < n; t++) {
      const m = this.steps[t].mem; let mx = 1e-6; for (const x of m) mx = Math.max(mx, Math.abs(x));
      for (let j = 0; j < d; j++) {
        const v = m[j] / mx, a = Math.min(1, Math.abs(v)) ** 0.7, col = v >= 0 ? A : B, o = (j * n + t) * 4;
        im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = Math.round(255 * a);
      }
    }
    cx.putImageData(im, 0, 0);
    this.imgFor = this.steps; this.img = c;
    return c;
  }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, f = this.f, NV = i.gdnHeads, DK = i.gdnKeyDim, DV = i.gdnValueDim;
    const gdn = i.layerKinds.map((k, l) => (k === 'gdn' ? l : -1)).filter((l) => l >= 0);
    const dec = i.layerKinds.indexOf('decoder'), n = this.steps ? this.steps.length : 0;
    // the loop memory block takes about a third of the height (at least 70 px), the Gated DeltaNet rows the rest
    const top = 22, labW = 74, loopH = Math.max(70, Math.min(220, H * 0.34));
    const rh = Math.max(30, Math.min(150, (H - top - loopH - 26) / gdn.length));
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
      g.font = '10.5px ' + f.sans; g.fillStyle = f.muted; g.fillText('Gated DeltaNet', 14, cy + 7);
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
    // the loop memory of every token and what layer 5 of this token reads
    if (!n || dec < 0) return;
    const yl = top + gdn.length * rh + 26, rdH = Math.max(14, Math.min(26, H * 0.06)), imH = Math.max(16, H - yl - 12 - rdH - 8), hw = W - xM - 12, sw = hw / n;
    g.font = '600 11.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.text;
    g.fillText(tx('q4m.loop'), 14, yl + 2);
    g.font = '10.5px ' + f.sans; g.fillStyle = f.dim; g.fillText(this.fit(g, tx('q4m.loop.sub', { d: i.dim, n: dec + 1 }), W - 12 - xM), xM, yl - 12);
    this.hits.push({ x: 6, y: yl - 8, w: labW, h: 20, tip: tx('q4v.tip.mem', { d: i.dim }) });
    const y1 = yl + 12;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.memImage(), xM, y1, hw, imH);
    // tokens after this one have not happened yet for layer 5 of this token
    if (this.cur + 1 < n) { g.fillStyle = 'rgba(12,14,17,0.72)'; g.fillRect(xM + (this.cur + 1) * sw, y1, hw - (this.cur + 1) * sw, imH); }
    g.strokeStyle = '#31363e'; g.strokeRect(xM - 0.5, y1 - 0.5, hw + 1, imH + 1);
    this.hits.push({ x: xM, y: y1, w: hw, h: imH, go: true, steps: { sw }, tip: (mx2) => {
      const t = this.stepAt(mx2, xM, sw), st = this.steps[t];
      return st ? tx('q4m.tip.mem', { t: t + 1, tok: show(this.e.tokenText[st.input]), d: i.dim }) : '';
    } });
    // layer 5's attention of this token over the memories (mean of the heads)
    const H4 = i.heads, np = s.pos + 1, w = new Float32Array(np), yr = y1 + imH + 4;
    for (let h = 0; h < H4; h++) for (let p = 0; p < np; p++) w[p] += s.attnP[(dec * H4 + h) * np + p] / H4;
    let wm = 1e-6; for (const x of w) wm = Math.max(wm, x);
    g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(xM, yr, hw, rdH);
    for (let p = 0; p < np; p++) {
      const hh = Math.max(0.5, (rdH - 2) * w[p] / wm);
      g.fillStyle = `rgba(${AMB},${0.35 + 0.65 * w[p] / wm})`; g.fillRect(xM + p * sw, yr + rdH - hh, Math.max(0.8, sw - 0.3), hh);
    }
    g.font = '9.5px ' + f.sans; g.textAlign = 'right'; g.fillStyle = f.muted;
    g.fillText(this.fit(g, tx('q4m.read', { n: dec + 1 }), labW - 4), xM - 6, yr + rdH / 2);
    this.hits.push({ x: xM, y: yr, w: hw, h: rdH, go: true, steps: { sw }, tip: (mx2) => {
      const p = this.stepAt(mx2, xM, sw);
      if (p < 0 || p >= np) return tx('q4m.tip.future');
      return tx('q4m.tip.read', { n: dec + 1, tok: show(this.e.tokenText[this.steps[p].input]), p: p + 1, v: (100 * w[p]).toFixed(1) });
    } });
    this.cursor(g, xM, sw, y1, imH + rdH + 4);
  }

  click(h, mx) {
    if (h.steps) { const t = this.stepAt(mx, h.x, h.steps.sw); if (t >= 0 && this.onStep) this.onStep(t); return; }
    if (h.layer !== undefined) this.setLayer(this.sel === h.layer ? -1 : h.layer);
  }
}
