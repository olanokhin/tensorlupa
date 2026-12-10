// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Memory tab of micro-qwen4: what the model keeps from the past besides the attention cache.
// Gated DeltaNet layers (1, 3, 4) have 3 heads each; every head keeps one 32×32 table, the same size at any story
// length. At every token the head keeps a share of the old table (decay, 0..1) and writes the token into it with
// strength β. The tab answers three questions:
//   · above, a card per head: how long it remembers (the half-life of its usual decay, in tokens) and, on a strip, how
//     much it kept at every step of the run (dark: it forgot; that happens at the ends of sentences);
//   · below, for the chosen head: what it still remembers now, the text tinted by how much of each token's write is
//     still in the table (contrib.js gdnWrites, exact: the writes add up to the engine's own table), the tokens held
//     most, and the table itself.
// The loop memory, the other memory of micro-qwen4, has its own tab (q4loop.js).
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4").
import { Q4Canvas, AMB, LIL, show, tx } from './q4canvas.js';
import { gdnWrites, halfLife } from './contrib.js';

export class MemoryView extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.sel = null; this.onStep = null; }

  // the heads of the GDN layers, with their usual decay (the median over the run, step 0 has no memory to keep)
  heads() {
    if (this.hdFor === this.steps) return this.hd;
    const i = this.e.info, NV = i.gdnHeads, st = this.steps.slice(1);
    this.hd = [];
    i.layerKinds.forEach((k, l) => {
      if (k !== 'gdn') return;
      for (let h = 0; h < NV; h++) {
        const d = st.map((s) => s.gdnDecay[l * NV + h]).sort((a, b) => a - b), med = d.length ? d[d.length >> 1] : 0;
        this.hd.push({ l, h, med, half: halfLife(med) });
      }
    });
    this.hdFor = this.steps;
    if (!this.sel || !this.hd.some((x) => x.l === this.sel.l && x.h === this.sel.h)) this.sel = this.longest(-1);
    else this.sel = this.hd.find((x) => x.l === this.sel.l && x.h === this.sel.h);
    return this.hd;
  }
  longest(l) { const c = this.hd.filter((x) => l < 0 || x.l === l); return c.reduce((a, b) => (b.half > a.half ? b : a), c[0]); }

  // the model schema opens a layer: its head with the longest memory
  setLayer(l) { if (this.steps) { this.heads(); if (l >= 0) this.sel = this.longest(l); } this.draw(); }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, f = this.f, NV = i.gdnHeads, DK = i.gdnKeyDim, DV = i.gdnValueDim;
    if (!this.steps) return;
    const hd = this.heads(), n = this.steps.length, layers = [...new Set(hd.map((x) => x.l))], sel = this.sel;
    const hn = (x) => (x.half < 1 ? '<1' : x.half > 200 ? '>200' : Math.round(x.half)), lenTxt = (x) => tx('q4m.len', { n: hn(x) });

    // the cards: a row per layer, a card per head
    g.textAlign = 'left'; g.font = '10.5px ' + f.sans; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4m.cards'), W - 24), 12, 10);
    const labW = 50, gap = 6, cw = (W - 12 - labW - 12 - gap * (NV - 1)) / NV, ch = 34, top = 22;
    layers.forEach((l, r) => {
      const y = top + r * (ch + gap);
      g.textAlign = 'left'; g.font = '600 11.5px ' + f.sans; g.fillStyle = f.text; g.fillText(tx('q4v.layer', { n: l + 1 }), 12, y + 10);
      g.font = '10px ' + f.sans; g.fillStyle = f.muted; g.fillText('GDN', 12, y + 25);
      this.hits.push({ x: 6, y, w: labW, h: ch, tip: tx('q4v.tip.gdn') });
      for (const x of hd.filter((q) => q.l === l)) {
        const cx = 12 + labW + x.h * (cw + gap), on = sel && x.l === sel.l && x.h === sel.h;
        g.fillStyle = on ? 'rgba(242,179,61,0.10)' : 'rgba(255,255,255,0.03)'; g.fillRect(cx, y, cw, ch);
        g.strokeStyle = on ? `rgba(${AMB},0.7)` : '#2a2f36'; g.strokeRect(cx + 0.5, y + 0.5, cw - 1, ch - 1);
        g.font = '600 11px ' + f.sans; g.fillStyle = on ? `rgb(${AMB})` : f.text; g.textAlign = 'left';
        const hname = tx('q4m.head', { h: x.h + 1 }); g.fillText(hname, cx + 7, y + 10);
        const hw = g.measureText(hname).width;
        g.font = '10.5px ' + f.sans; g.fillStyle = f.muted; g.textAlign = 'right';
        const room = cw - 20 - hw, full = lenTxt(x);   // a narrow card: just ≈N (the title line says what N is)
        g.fillText(g.measureText(full).width <= room ? full : this.fit(g, tx('q4m.lenShort', { n: hn(x) }), room), cx + cw - 7, y + 10);
        // how much it kept at every step: bright, it kept; dark, it forgot
        const sx = cx + 7, sw = (cw - 14) / n, sy = y + 19, sh = 10;
        g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(sx, sy, cw - 14, sh);
        for (let t = 1; t < n; t++) {
          const d = this.steps[t].gdnDecay[x.l * NV + x.h];
          g.fillStyle = `rgba(${AMB},${(0.05 + 0.85 * d * d).toFixed(3)})`; g.fillRect(sx + t * sw, sy, Math.max(0.6, sw + 0.1), sh);
        }
        g.fillStyle = f.chosen; g.fillRect(sx + this.cur * sw, sy - 2, Math.max(1, sw), sh + 4);
        this.hits.push({ x: cx, y, w: cw, h: 17, go: true, head: x, tip: tx('q4m.tip.card', { l: x.l + 1, h: x.h + 1, n: hn(x), d: Math.round(100 * x.med) }) });
        this.hits.push({ x: sx, y: sy - 2, w: cw - 14, h: sh + 4, go: true, steps: { sw }, x0: sx, tip: (mx) => {
          const t = this.stepAt(mx, sx, sw), st = this.steps[t];
          if (!st) return '';
          return t === 0 ? tx('q4m.tip.first', { tok: show(this.e.tokenText[st.input]) })
            : tx('q4m.tip.step', { t: t + 1, tok: show(this.e.tokenText[st.input]), d: Math.round(100 * st.gdnDecay[x.l * NV + x.h]), b: st.gdnBeta[x.l * NV + x.h].toFixed(2) });
        } });
      }
    });

    // the chosen head now
    if (!sel) return;
    const yD = top + layers.length * (ch + gap) + 8, l = sel.l, h = sel.h, tok = show(this.e.tokenText[s.input]);
    g.strokeStyle = '#2a2e35'; g.beginPath(); g.moveTo(12, yD - 4.5); g.lineTo(W - 12, yD - 4.5); g.stroke();
    const d = s.gdnDecay[l * NV + h], b = s.gdnBeta[l * NV + h];
    g.font = '12px ' + f.sans; g.fillStyle = f.text; g.textAlign = 'left';
    const say = this.cur === 0 ? tx('q4m.sayFirst', { l: l + 1, h: h + 1, tok, b: b.toFixed(2) })
      : tx('q4m.say', { l: l + 1, h: h + 1, tok, d: Math.round(100 * d), b: b.toFixed(2) });
    const lines = this.wrap(g, say, W - 24, 2);
    lines.forEach((ln, k) => g.fillText(ln, 12, yD + 10 + k * 16));
    const yA = yD + 10 + lines.length * 16 + 8;

    const wr = gdnWrites(this.e, this.steps, this.cur, l, h), np = s.pos + 1;
    const sideW = Math.min(250, Math.max(170, W * 0.3)), xS = W - 12 - sideW, textW = xS - 12 - 18;
    g.font = '10.5px ' + f.sans; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4m.story'), textW), 12, yA);
    const tipTok = (p) => tx('q4m.tip.tok', { p: p + 1, tok: show(this.e.tokenText[this.steps[p].input]), b: wr[p].beta.toFixed(2), k: Math.round(100 * wr[p].kept), m: Math.round(100 * wr[p].held) });
    this.textSoFar(g, { x0: 12, y0: yA + 14, w: textW, maxY: H - 8, np, weight: (p) => wr[p].held, next: -1, tip: tipTok });

    // beside: the tokens held most, then the table itself
    g.font = '10.5px ' + f.sans; g.fillStyle = f.dim; g.textAlign = 'left';
    g.fillText(this.fit(g, tx('q4m.most'), sideW), xS, yA);
    const order = wr.map((w, p) => p).sort((a, c) => wr[c].held - wr[a].held), K = Math.min(4, np), rh = 18, nameW = 74, bw = sideW - nameW - 40;
    for (let k = 0; k < K; k++) {
      const p = order[k], cy = yA + 16 + k * rh, v = wr[p].held;
      g.font = '11px ' + f.mono; g.textAlign = 'left'; g.fillStyle = f.text;
      g.fillText(this.fit(g, '“' + show(this.e.tokenText[this.steps[p].input]) + '”', nameW), xS, cy);
      g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(xS + nameW, cy - 5, bw, 10);
      g.fillStyle = `rgba(${AMB},0.85)`; g.fillRect(xS + nameW, cy - 5, Math.max(1, bw * v), 10);
      g.textAlign = 'right'; g.fillStyle = f.muted; g.fillText(Math.round(100 * v) + '%', W - 12, cy);
      this.hits.push({ x: xS, y: cy - rh / 2, w: sideW, h: rh, go: true, step: p, tip: tipTok(p) });
    }
    const yM = yA + 16 + K * rh + 4, sq = Math.max(0, Math.min(sideW - 4, H - yM - 26, 150));
    if (sq < 40) return;
    g.font = '10.5px ' + f.sans; g.fillStyle = f.dim; g.textAlign = 'left';
    g.fillText(this.fit(g, tx('q4m.table', { dk: DK, dv: DV }), sideW), xS, yM + 6);
    const y0 = yM + 16, St = s.gdnState, base = (l * NV + h) * DK * DV, cwx = sq / DV, chy = sq / DK;
    let mx = 1e-6; for (let k = base; k < base + DK * DV; k++) mx = Math.max(mx, Math.abs(St[k]));
    for (let a = 0; a < DK; a++) for (let c = 0; c < DV; c++) {
      const v = St[base + a * DV + c] / mx, al = Math.min(1, Math.abs(v)) ** 0.6;
      if (al < 0.03) continue;
      g.fillStyle = `rgba(${v >= 0 ? AMB : LIL},${al})`; g.fillRect(xS + c * cwx, y0 + a * chy, cwx + 0.2, chy + 0.2);
    }
    g.strokeStyle = '#31363e'; g.strokeRect(xS - 0.5, y0 - 0.5, sq + 1, sq + 1);
    this.hits.push({ x: xS, y: y0, w: sq, h: sq, tip: (mx2, my2) => {
      const c = Math.min(DV - 1, Math.floor((mx2 - xS) / cwx)), a = Math.min(DK - 1, Math.floor((my2 - y0) / chy));
      return tx('q4m.tip.cell', { h: h + 1, a: a + 1, b: c + 1, v: St[base + a * DV + c].toFixed(3) });
    } });
  }

  // text in at most max lines of width w (the last one cut with an ellipsis)
  wrap(g, text, w, max) {
    const words = text.split(' '), lines = [];
    let ln = '';
    for (const wd of words) {
      const tr = ln ? ln + ' ' + wd : wd;
      if (g.measureText(tr).width <= w || !ln) ln = tr; else { lines.push(ln); ln = wd; }
    }
    if (ln) lines.push(ln);
    if (lines.length > max) { lines.length = max; lines[max - 1] = this.fit(g, lines[max - 1] + ' …', w); }
    return lines;
  }

  click(h, mx) {
    if (h.head) { this.sel = h.head; this.draw(); return; }
    if (h.steps) { const t = this.stepAt(mx, h.x0, h.steps.sw); if (t >= 0 && this.onStep) this.onStep(t); return; }
    if (h.step !== undefined && this.onStep) this.onStep(h.step);
  }
}
