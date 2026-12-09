// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Loop tab of micro-qwen4. After the encoder (layers 1–3) every token leaves its loop memory; layer 5 of the later
// tokens reads these memories with attention, like a second pass over the text that costs no second pass.
//   · above: the text so far, every token tinted by how much layer 5 of the current token reads its memory; beside
//     it the memories read most, with the points each one gave the chosen token (contrib.js memoryParts: the parts
//     add up to the loop's part of the score);
//   · below: what the loop added to the chosen token at every step of the run; a click goes to that step.
// Heads: all four (the mean weight, the sum of points) or one. The numbers are the engine's own trace (TRACE.md).
import { Q4Canvas, AMB, LIL, show, sgn, tx } from './q4canvas.js';
import { memoryParts } from './contrib.js';

const rms = (a) => { let q = 0; for (const x of a) q += x * x; return Math.sqrt(q / a.length); };

export class LoopView extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.head = -1; this.onStep = null; }

  // the loop's part of the chosen token's score at every step: dot(dir, mixOut[decoder]) / rms(stream), as contrib.js
  scores() {
    if (this.scFor === this.steps) return this.sc;
    const i = this.e.info, d = i.dim, L = i.layers, dec = i.layerKinds.indexOf('decoder');
    this.sc = this.steps.map((s) => {
      if (s.output < 0) return 0;
      const dir = this.e.scoreDir(s.output), v = s.mixOut.subarray(dec * d, (dec + 1) * d);
      let y = 0; for (let k = 0; k < d; k++) y += dir[k] * v[k];
      return y / rms(s.resid.subarray(L * d, (L + 1) * d));
    });
    this.scFor = this.steps;
    return this.sc;
  }

  prepare(s) {
    const i = this.e.info, H = i.heads, np = s.pos + 1;
    this.dec = i.layerKinds.indexOf('decoder');
    this.parts = s.output >= 0 && this.steps ? memoryParts(this.e, this.steps, this.cur, this.dec, s.output) : null;
    this.wAll = Array.from({ length: H }, (_, h) => s.attnP.subarray((this.dec * H + h) * np, (this.dec * H + h + 1) * np));
  }

  // weight and points of memory p for the chosen head (or all of them: the mean weight, the sum of points)
  w(p) { const W = this.wAll; if (this.head >= 0) return W[this.head][p]; let y = 0; for (const r of W) y += r[p]; return y / W.length; }
  pt(p) { const P = this.parts; if (!P) return 0; if (this.head >= 0) return P[this.head][p]; let y = 0; for (const r of P) y += r[p]; return y; }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, f = this.f, np = s.pos + 1, n = this.steps ? this.steps.length : 0, L5 = this.dec + 1;
    const txt = (t) => show(this.e.tokenText[t]), out = s.output >= 0 ? txt(s.output) : '';
    const sc = n ? this.scores() : [], loopV = sc[this.cur] ?? 0;
    let best = 0; for (let p = 1; p < np; p++) if (this.w(p) > this.w(best)) best = p;
    // the sentence: who was read most and what the loop gave (up to two lines)
    g.textAlign = 'left'; g.font = '12px ' + f.sans; g.fillStyle = f.text;
    const say = out ? tx('q4l.say', { n: L5, in: txt(s.input), tok: txt(this.steps[best].input), p: best + 1, w: (100 * this.w(best)).toFixed(0), v: sgn(this.parts ? this.pt(best) : 0), out })
      : tx('q4l.sayNoOut', { n: L5, in: txt(s.input), tok: txt(this.steps[best].input), p: best + 1, w: (100 * this.w(best)).toFixed(0) });
    const sayLines = this.wrap(g, say, W - 26, 2);
    sayLines.forEach((ln, k) => g.fillText(ln, 14, 12 + k * 16));
    const yA = 12 + sayLines.length * 16 + 10;
    // the heads: all, 1..H
    g.font = '10.5px ' + f.sans;
    let hx = W - 12;
    const chips = [-1, ...Array.from({ length: i.heads }, (_, h) => h)].reverse().map((h) => {
      const label = h < 0 ? tx('q4l.all') : String(h + 1), w = g.measureText(label).width + 14;
      hx -= w + 4; return { h, label, x: hx + 4, w };
    });
    for (const c of chips) {
      const on = c.h === this.head, cy0 = yA - 8;
      g.fillStyle = on ? 'rgba(242,179,61,0.18)' : 'rgba(255,255,255,0.04)'; g.fillRect(c.x, cy0, c.w, 17);
      g.strokeStyle = on ? `rgba(${AMB},0.7)` : '#31363e'; g.strokeRect(c.x + 0.5, cy0 + 0.5, c.w - 1, 16);
      g.fillStyle = on ? `rgb(${AMB})` : f.muted; g.textAlign = 'center'; g.fillText(c.label, c.x + c.w / 2, yA + 0.5);
      this.hits.push({ x: c.x, y: cy0, w: c.w, h: 17, go: true, head: c.h, tip: c.h < 0 ? tx('q4l.tip.all', { h: i.heads }) : tx('q4l.tip.head', { h: c.h + 1 }) });
    }
    const cx0 = chips[chips.length - 1].x;   // the leftmost chip ("all")
    g.textAlign = 'right'; g.fillStyle = f.dim; g.fillText(tx('q4l.heads'), cx0 - 8, yA + 0.5);
    const chipsX = cx0 - 8 - g.measureText(tx('q4l.heads')).width - 12;

    // layout: the text and the top list above, the history below
    const histH = Math.max(70, Math.min(170, H * 0.3)), yB = H - histH - 6, topW = Math.min(300, Math.max(200, W * 0.34));
    const xT = W - 12 - topW, textW = xT - 14 - 18;
    g.font = '10.5px ' + f.sans; g.fillStyle = f.dim;
    g.textAlign = 'left'; g.fillText(this.fit(g, tx('q4l.story', { n: L5 }), Math.min(textW, chipsX - 14)), 14, yA);
    g.fillText(this.fit(g, tx('q4l.top', { out }), topW), xT, yA + 20);

    // the text so far, token by token; the lines that do not fit scroll off the top
    const fs = Math.max(11, Math.min(13.5, W / 70)), lh = Math.round(fs * 1.75), y0 = yA + 14, maxY = yB - 18, y0T = yA + 32;
    g.font = fs + 'px ' + f.mono;
    const boxes = []; let x = 14, line = 0;
    let wm = 1e-6; for (let p = 0; p < np; p++) wm = Math.max(wm, this.w(p));
    for (let p = 0; p < np; p++) {
      const id = this.steps[p].input, svc = this.e.isService ? this.e.isService(id) : false, t = this.e.tokenText[id] ?? '';
      const lab = t.replace(/\n/g, '↵'), w = Math.max(6, g.measureText(lab).width) + (svc ? 6 : 0);
      if (x + w > 14 + textW && x > 14) { x = 14; line++; }
      boxes.push({ p, lab, x, line, w, svc });
      x += w + (svc ? 3 : 0);
      if (t.endsWith('\n')) { x = 14; line++; }
    }
    let fitLines = Math.max(1, Math.floor((maxY - y0) / lh)), first = Math.max(0, boxes[boxes.length - 1].line - fitLines + 1), yT = y0;
    if (first > 0) { fitLines = Math.max(1, fitLines - 1); first = Math.max(0, boxes[boxes.length - 1].line - fitLines + 1); yT = y0 + 16; }
    if (first > 0) { g.fillStyle = f.dim; g.font = '10px ' + f.sans; g.textAlign = 'left'; g.fillText(tx('q4l.earlier', { k: first }), 14, y0 + 6); g.font = fs + 'px ' + f.mono; }
    for (const b of boxes) {
      if (b.line < first) continue;
      const y = yT + (b.line - first) * lh + 4, wt = this.w(b.p), a = wt / wm, cur = b.p === np - 1;
      if (a > 0.02) { g.fillStyle = `rgba(${AMB},${(0.08 + 0.8 * a ** 0.7).toFixed(3)})`; g.fillRect(b.x, y, b.w, lh - 6); }
      if (cur) { g.strokeStyle = f.chosen; g.lineWidth = 1.5; g.strokeRect(b.x - 1, y - 1, b.w + 2, lh - 4); g.lineWidth = 1; }
      if (b.svc) { g.strokeStyle = '#3a3f47'; g.strokeRect(b.x + 0.5, y + 0.5, b.w - 1, lh - 7); }
      g.fillStyle = a > 0.5 ? '#1a1406' : b.svc ? f.dim : f.text; g.textAlign = 'left'; g.fillText(b.lab, b.x + (b.svc ? 3 : 0), y + (lh - 6) / 2 + 0.5);
      this.hits.push({ x: b.x, y, w: b.w, h: lh - 6, go: true, step: b.p, tip: () => tx(cur ? 'q4l.tip.self' : 'q4l.tip.tok', {
        p: b.p + 1, tok: show(this.e.tokenText[this.steps[b.p].input]), n: L5, w: (100 * wt).toFixed(1), v: sgn(this.pt(b.p), 2), out }) });
    }
    // what comes out: the chosen token after the current one
    const lb = boxes[boxes.length - 1];
    if (out && lb.line >= first) {
      g.font = fs + 'px ' + f.mono; g.fillStyle = f.chosen;
      const ax = lb.x + lb.w + 6, ay = yT + (lb.line - first) * lh + 4 + (lh - 6) / 2 + 0.5, nx = '→ ' + this.e.tokenText[s.output].replace(/\n/g, '↵');
      if (ax + g.measureText(nx).width <= 14 + textW) g.fillText(nx, ax, ay);
      else if (lb.line - first + 1 < fitLines + 1 && yT + (lb.line - first + 1) * lh + lh < maxY + lh) g.fillText(nx, 14, ay + lh);
    }

    // the memories read most, with their points
    const order = Array.from({ length: np }, (_, p) => p).sort((a, b) => this.w(b) - this.w(a));
    const room = yB - 14 - y0T, K = Math.min(np, 6, Math.max(2, Math.floor(room / 18 - 2.4))), rh = Math.max(16, Math.min(26, room / (K + 2.4))), nameW = 78, xb = xT + nameW + 50, bw = topW - nameW - 50 - 56;
    g.font = '11px ' + f.mono;
    let shown = 0;
    for (let k = 0; k < K; k++) {
      const p = order[k], y = y0T + k * rh, cy = y + rh / 2, wt = this.w(p), v = this.pt(p);
      g.textAlign = 'left'; g.fillStyle = f.text; g.fillText(this.fit(g, '“' + show(this.e.tokenText[this.steps[p].input]) + '”', nameW), xT, cy);
      g.fillStyle = f.dim; g.font = '10px ' + f.sans; g.textAlign = 'right'; g.fillText(tx('q4l.step', { p: p + 1 }), xb - 6, cy); g.font = '11px ' + f.mono;
      g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(xb, cy - 5, bw, 10);
      g.fillStyle = `rgba(${AMB},0.85)`; g.fillRect(xb, cy - 5, Math.max(1, bw * wt), 10);
      g.textAlign = 'right'; g.fillStyle = Math.abs(v) < 0.05 ? f.dim : v > 0 ? `rgb(${AMB})` : `rgb(${LIL})`; g.fillText(this.parts ? sgn(v) : '', W - 12, cy);
      this.hits.push({ x: xT, y, w: topW, h: rh, go: true, step: p, tip: tx('q4l.tip.row', { p: p + 1, tok: show(this.e.tokenText[this.steps[p].input]), n: L5, w: (100 * wt).toFixed(1), v: sgn(v, 2), out }) });
      shown += v;
    }
    if (this.parts) {
      const yr = y0T + K * rh, rest = (this.head >= 0 ? this.parts[this.head].reduce((a, b) => a + b, 0) : this.parts.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0)) - shown;
      g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.muted;
      if (np > K) {
        g.fillText(tx('q4l.rest', { k: np - K }), xT, yr + rh / 2);
        g.font = '11px ' + f.mono; g.textAlign = 'right'; g.fillText(sgn(rest), W - 12, yr + rh / 2);
      }
      const yt = yr + (np > K ? rh : 0) + 4;
      g.strokeStyle = '#3a3f47'; g.beginPath(); g.moveTo(xT, yt + 0.5); g.lineTo(W - 12, yt + 0.5); g.stroke();
      const tot = shown + (np > K ? rest : 0);
      g.font = '600 11px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.chosen;
      g.fillText(this.fit(g, tx(this.head >= 0 ? 'q4l.totalHead' : 'q4l.total', { h: this.head + 1, out }), topW - 60), xT, yt + rh / 2 + 2);
      g.font = '11px ' + f.mono; g.textAlign = 'right'; g.fillText(sgn(this.head >= 0 ? tot : loopV), W - 12, yt + rh / 2 + 2);
      this.hits.push({ x: xT, y: yt, w: topW, h: rh, tip: tx('q4l.tip.total', { v: sgn(loopV, 2), out, n: L5 }) });
    }

    // the loop's part of the score at every step of the run
    if (!n) return;
    const xh = 14, hw = W - 26, sw = hw / n, top = yB + 14, hh = histH - 18;
    let lo = 0, hi = 0, sum = 0; for (const v of sc) { lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; }
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4l.hist', { n, m: sgn(sum / n, 2) }), hw), xh, yB + 4);
    const span = Math.max(1e-6, hi - lo), Y = (v) => top + hh * (hi - v) / span;
    g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(xh, top, hw, hh);
    for (let t = 0; t < n; t++) {
      const v = sc[t], a = Y(Math.max(0, v)), b = Y(Math.min(0, v));
      g.fillStyle = v >= 0 ? `rgba(${AMB},${t === this.cur ? 1 : 0.7})` : `rgba(${LIL},${t === this.cur ? 1 : 0.7})`;
      g.fillRect(xh + t * sw + (sw > 3 ? 0.5 : 0), a, Math.max(0.8, sw - (sw > 3 ? 1 : 0.2)), Math.max(0.8, b - a));
    }
    g.font = '9.5px ' + f.mono; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(sgn(hi), xh + 3, top + 6); if (lo < -0.05) g.fillText(sgn(lo), xh + 3, top + hh - 5);
    g.strokeStyle = '#4a4f57'; g.beginPath(); g.moveTo(xh, Y(0) + 0.5); g.lineTo(xh + hw, Y(0) + 0.5); g.stroke();
    this.cursor(g, xh, sw, top + hh + 3, 2);
    this.hits.push({ x: xh, y: top, w: hw, h: hh + 6, go: true, steps: { sw }, tip: (mx) => {
      const t = this.stepAt(mx, xh, sw), st = this.steps[t];
      return st ? tx('q4l.tip.hist', { t: t + 1, in: show(this.e.tokenText[st.input]), out: st.output >= 0 ? show(this.e.tokenText[st.output]) : '', v: sgn(sc[t], 2) }) : '';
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
    if (h.head !== undefined) { this.head = h.head; this.draw(); return; }
    if (h.steps) { const t = this.stepAt(mx, h.x, h.steps.sw); if (t >= 0 && this.onStep) this.onStep(t); return; }
    if (h.step !== undefined && this.onStep) this.onStep(h.step);
  }
}
