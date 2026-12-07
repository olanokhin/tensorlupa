// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Experts tab of micro-qwen4: in every layer the router gives each of the 24 experts a probability, the two best
// work on this token, and the shared expert works always, scaled by its gate (0..1).
//   · above: the current token, one row per layer; brightness = router probability, outlined = picked (weight inside);
//     on the right, what each working expert added to the score of the chosen token (trace expOut, contrib.js);
//   · below: the picks over the whole run, one band per layer (a column per step, a row per expert); a click on
//     a band moves to that step.
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4").
import { Q4Canvas, AMB, LIL, show, sgn, tx } from './q4canvas.js';
import { partLogit } from './contrib.js';

export class ExpertsView extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.sel = -1; this.onStep = null; }

  // highlight one layer (from the Model tab)
  setLayer(l) { this.sel = l; this.draw(); }

  prepare(s) {
    const { layers: L, dim: d, topK: K, experts: E } = this.e.info, tok = s.output;
    // what every working expert (K picked, then the shared one) added to the score of the chosen token
    this.parts = [];
    for (let l = 0; l < L; l++) {
      const row = [];
      for (let j = 0; j <= K; j++) row.push(partLogit(this.e, s, s.expOut.subarray((l * (K + 1) + j) * d, (l * (K + 1) + j + 1) * d), tok));
      this.parts.push(row);
    }
    // how often every expert was picked over the run, per layer
    if (this.steps && this.usedFor !== this.steps) {
      this.usedFor = this.steps;
      this.used = Array.from({ length: L }, () => new Int32Array(E));
      for (const st of this.steps) for (let l = 0; l < L; l++) for (let k = 0; k < K; k++) this.used[l][st.pick[l * K + k]]++;
    }
  }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, L = i.layers, E = i.experts, K = i.topK, f = this.f;
    const tok = show(this.e.tokenText[s.output]);
    const top = 24, labW = 70, partW = Math.min(240, Math.max(150, W * 0.28));
    const rh = Math.max(22, Math.min(32, (H - top) * 0.36 / L));
    const xE = 12 + labW, cellsW = W - xE - 12 - partW - 16;
    const cw = Math.max(5, Math.min(26, cellsW / (E + 2.2))), shW = cw * 1.6, xS = xE + E * cw + 8, xP = W - 12 - partW;
    // titles
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4e.col.experts', { e: E, k: K }), xS - xE - 8), xE, 10);
    g.fillText(this.fit(g, tx('q4e.col.shared'), xP - xS - 8), xS, 10);
    g.fillText(this.fit(g, tx('q4e.col.part', { tok }), W - 12 - xP), xP, 10);
    for (let l = 0; l < L; l++) {
      const y = top + l * rh, cy = y + rh / 2, ch = rh - 8, y0 = cy - ch / 2;
      if (l === this.sel) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(6, y, W - 12, rh); }
      g.textAlign = 'left'; g.font = '600 11.5px ' + f.sans; g.fillStyle = f.text;
      g.fillText(tx('q4v.layer', { n: l + 1 }), 14, cy);
      this.hits.push({ x: 6, y, w: labW, h: rh, layer: l, go: true });
      const P = s.routerP.subarray(l * E, (l + 1) * E), picks = Array.from(s.pick.slice(l * K, (l + 1) * K)), pw = s.pickW.slice(l * K, (l + 1) * K);
      let pm = 1e-6; for (const p of P) pm = Math.max(pm, p);
      for (let e = 0; e < E; e++) {
        const x = xE + e * cw, k = picks.indexOf(e);
        g.fillStyle = `rgba(${AMB},${0.06 + 0.8 * (P[e] / pm) ** 0.8})`; g.fillRect(x + 0.5, y0, cw - 1.5, ch);
        if (k >= 0) {
          g.strokeStyle = f.chosen; g.lineWidth = 1.5; g.strokeRect(x, y0 - 0.5, cw - 0.5, ch + 1); g.lineWidth = 1;
          if (cw >= 18) { g.font = '9px ' + f.mono; g.textAlign = 'center'; g.fillStyle = '#1a1406'; g.fillText((100 * pw[k]).toFixed(0), x + cw / 2 - 0.5, cy); }
        }
        const u = this.used ? this.used[l][e] : 0, n = this.steps ? this.steps.length : 0;
        this.hits.push({ x, y: y0, w: cw, h: ch, tip: tx(k >= 0 ? 'q4e.tip.picked' : 'q4e.tip.expert', {
          e: e + 1, l: l + 1, p: (100 * P[e]).toFixed(1), w: k >= 0 ? (100 * pw[k]).toFixed(0) : '', v: k >= 0 ? sgn(this.parts[l][k]) : '', tok, u, n }) });
      }
      const sg = s.sharedG[l];
      g.fillStyle = `rgba(${LIL},${0.12 + 0.75 * sg})`; g.fillRect(xS, y0, shW, ch);
      g.strokeStyle = 'rgba(169,140,240,0.6)'; g.strokeRect(xS - 0.5, y0 - 0.5, shW + 1, ch + 1);
      this.hits.push({ x: xS, y: y0, w: shW, h: ch, tip: tx('q4e.tip.shared', { g: sg.toFixed(2), v: sgn(this.parts[l][K]), tok }) });
      // contributions: "#5 +1.2  #17 −0.3  shared +0.8"
      g.font = '11px ' + f.mono; g.textAlign = 'left';
      const need = g.measureText(picks.map((e, k) => '#' + (e + 1) + ' ' + sgn(this.parts[l][k])).join('   ') + '   ' + tx('q4e.sharedShort') + ' ' + sgn(this.parts[l][K])).width + 30;
      if (need > partW) g.font = Math.max(8, 11 * partW / need).toFixed(1) + 'px ' + f.mono;
      let x = xP;
      const put = (label, v, col) => {
        g.fillStyle = f.dim; g.fillText(label, x, cy); x += g.measureText(label).width + 3;
        g.fillStyle = Math.abs(v) < 0.05 ? f.dim : v > 0 ? `rgb(${AMB})` : `rgb(${LIL})`; g.fillText(sgn(v), x, cy);
        x += g.measureText(sgn(v)).width + (col ? 10 : 0);
      };
      picks.forEach((e, k) => put('#' + (e + 1), this.parts[l][k], true));
      put(tx('q4e.sharedShort'), this.parts[l][K], false);
      this.hits.push({ x: xP, y: y0, w: partW, h: ch, tip: tx('q4e.tip.parts', { tok, v: sgn(this.parts[l].reduce((a, b) => a + b, 0)) }) });
    }
    // the picks over the run: one band per layer, or only the chosen layer when the bands would be too thin
    if (!this.steps) return;
    const yh0 = top + L * rh + 30, avail = H - yh0 - 8, n = this.steps.length;
    if (avail < 40) return;
    const all = avail / L >= 34, layers = all ? [...Array(L).keys()] : [Math.max(0, this.sel)];
    const bh = all ? avail / L - 6 : avail, eh = bh / E, hw = W - xE - 12, sw = hw / n;
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(tx('q4e.hist', { n }), xE, yh0 - 12);
    layers.forEach((l, b) => {
      const yb = yh0 + b * (bh + 6);
      g.fillStyle = l === this.sel ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.025)'; g.fillRect(xE, yb, hw, bh);
      for (let t = 0; t < n; t++) {
        const st = this.steps[t];
        for (let k = 0; k < K; k++) {
          const e = st.pick[l * K + k], w = st.pickW[l * K + k];
          g.fillStyle = `rgba(${AMB},${0.25 + 0.75 * w})`; g.fillRect(xE + t * sw, yb + e * eh, Math.max(0.8, sw - 0.2), Math.max(1, eh - 0.3));
        }
      }
      g.textAlign = 'left'; g.font = '11px ' + f.sans; g.fillStyle = l === this.sel ? f.text : f.muted;
      g.fillText(tx('q4v.layer', { n: l + 1 }), 14, yb + Math.min(bh / 2, 10));
      if (bh >= 40) { g.font = '9.5px ' + f.mono; g.fillStyle = f.dim; g.textAlign = 'right'; g.fillText('1', xE - 5, yb + eh / 2); g.fillText(String(E), xE - 5, yb + bh - eh / 2); }
      this.hits.push({ x: xE, y: yb, w: hw, h: bh, go: true, hist: { l, yb, eh, sw }, tip: (mx, my) => {
        const t = this.stepAt(mx, xE, sw), ex = Math.floor((my - yb) / eh), st = this.steps[t];
        if (!st) return '';
        const k = Array.from(st.pick.slice(l * K, (l + 1) * K)).indexOf(ex);
        return tx('q4e.tip.hist', { l: l + 1, t: t + 1, tok: show(this.e.tokenText[st.input]), e: ex + 1, w: k >= 0 ? (100 * st.pickW[l * K + k]).toFixed(0) + '%' : '—' });
      } });
    });
    this.cursor(g, xE, sw, yh0, layers.length * (bh + 6) - 6);
  }

  click(h, mx) {
    if (h.hist) { const t = this.stepAt(mx, h.x, h.hist.sw); if (t >= 0 && this.onStep) this.onStep(t); return; }
    if (h.layer !== undefined) this.setLayer(this.sel === h.layer ? -1 : h.layer);
  }
}
