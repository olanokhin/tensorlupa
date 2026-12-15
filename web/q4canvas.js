// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The base of the flat micro-qwen4 views (q4view.js, q4experts.js, q4memory.js, q4loop.js): a canvas that redraws on resize,
// a list of hit areas with tooltips, and a click handler. A subclass draws in paint(g, W, H) and pushes hit areas:
// { x, y, w, h, tip, ...anything its click() reads }; tip(mx, my) may be a function for areas with many cells.
import { t as tx } from './i18n.js';

export const AMB = '242,179,61', LIL = '169,140,240';
export const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export const show = (t) => (t === undefined ? '' : t.replace(/\n/g, '↵').replace(/ /g, '·'));
export const sgn = (v, n = 1) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(n);
export { tx };

export class Q4Canvas {
  constructor(canvas, engine) {
    this.cv = canvas; this.e = engine; this.step = null; this.steps = null; this.cur = 0;
    this.hits = []; this.hov = null; this.onClick = null;   // onClick(h): after the view's own click (the studio's lesson listens)
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener('mousemove', (e) => this.hover(e));
    canvas.addEventListener('mouseleave', () => { this.hov = null; this.cv.style.cursor = ''; this.draw(); });
    canvas.addEventListener('click', (e) => { const { h, mx, my } = this.hit(e); if (h) { this.click(h, mx, my); this.onClick?.(h); } });
  }

  // step: the current step; steps: the whole run; cur: index of step in steps
  set(step, steps = this.steps, cur = this.cur) {
    this.step = step; this.steps = steps; this.cur = cur;
    if (step) this.prepare(step);
    this.draw();
  }
  prepare() {}
  click() {}

  draw() {
    const cv = this.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    this.hits = [];
    if (!this.step) return;
    this.f = { sans: css('--sans'), mono: css('--mono'), text: css('--text'), muted: css('--muted'), dim: css('--dim'), chosen: css('--chosen') };
    g.textBaseline = 'middle';
    this.paint(g, W, H);
    if (this.hov) this.tooltip(g, W, H);
  }

  tooltip(g, W, H) {
    const { tip, mx, my } = this.hov;
    g.font = '11px ' + this.f.sans; g.textAlign = 'left'; g.textBaseline = 'middle';
    const lines = tip.split('\n'), w = Math.max(...lines.map((x) => g.measureText(x).width)) + 14, h = lines.length * 15 + 8;
    const x = Math.max(4, Math.min(W - w - 4, mx + 12)), y = Math.max(4, Math.min(H - h - 4, my + 12));
    g.fillStyle = '#0f1114f0'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#31363e'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.fillStyle = this.f.text; lines.forEach((ln, k) => g.fillText(ln, x + 7, y + 11 + k * 15));
  }

  hit(e) {
    const rc = this.cv.getBoundingClientRect(), mx = e.clientX - rc.left, my = e.clientY - rc.top;
    for (let k = this.hits.length - 1; k >= 0; k--) {
      const h = this.hits[k];
      if (mx >= h.x && mx < h.x + h.w && my >= h.y && my < h.y + h.h) return { h, mx, my };
    }
    return { h: null, mx, my };
  }

  hover(e) {
    const { h, mx, my } = this.hit(e);
    const tip = h && (typeof h.tip === 'function' ? h.tip(mx, my) : h.tip);
    this.cv.style.cursor = h && h.go ? 'pointer' : '';
    this.hov = tip ? { tip, mx, my } : null;
    this.draw();
  }

  // text cut to width w with an ellipsis
  fit(g, text, w) {
    if (g.measureText(text).width <= w) return text;
    let a = 0, b = text.length;
    while (a < b) { const m = (a + b + 1) >> 1; if (g.measureText(text.slice(0, m) + '…').width <= w) a = m; else b = m - 1; }
    return a ? text.slice(0, a) + '…' : '';
  }

  // The text so far, token by token in mono, every token tinted amber by weight(p) (scaled to the largest); service
  // tokens dim with a thin rim, the current one in a --chosen frame, then "→ next" in nextColor. The lines that do
  // not fit scroll off the top. tip(p, w) gives a token's tooltip; a click goes to its step. o: { x0, y0, w, maxY, np,
  // weight, tip, next, nextColor }. Loop and Memory share it (DESIGN.md, Flat model views).
  textSoFar(g, o) {
    const f = this.f, { x0, y0, w: textW, maxY, np } = o;
    const fs = Math.max(11, Math.min(13.5, this.cv.clientWidth / 70)), lh = Math.round(fs * 1.75);
    g.font = fs + 'px ' + f.mono;
    const boxes = []; let x = x0, line = 0;
    let wm = 1e-6; for (let p = 0; p < np; p++) wm = Math.max(wm, o.weight(p));
    for (let p = 0; p < np; p++) {
      const id = this.steps[p].input, svc = this.e.isService ? this.e.isService(id) : false, t = this.e.tokenText[id] ?? '';
      const lab = t.replace(/\n/g, '↵'), w = Math.max(6, g.measureText(lab).width) + (svc ? 6 : 0);
      if (x + w > x0 + textW && x > x0) { x = x0; line++; }
      boxes.push({ p, lab, x, line, w, svc });
      x += w + (svc ? 3 : 0);
      if (t.endsWith('\n')) { x = x0; line++; }
    }
    let fitLines = Math.max(1, Math.floor((maxY - y0) / lh)), first = Math.max(0, boxes[boxes.length - 1].line - fitLines + 1), yT = y0;
    if (first > 0) { fitLines = Math.max(1, fitLines - 1); first = Math.max(0, boxes[boxes.length - 1].line - fitLines + 1); yT = y0 + 16; }
    if (first > 0) { g.fillStyle = f.dim; g.font = '10px ' + f.sans; g.textAlign = 'left'; g.fillText(tx('q4l.earlier', { k: first }), x0, y0 + 6); g.font = fs + 'px ' + f.mono; }
    for (const b of boxes) {
      if (b.line < first) continue;
      const y = yT + (b.line - first) * lh + 4, wt = o.weight(b.p), a = wt / wm, cur = b.p === np - 1;
      if (a > 0.02) { g.fillStyle = `rgba(${AMB},${(0.08 + 0.8 * a ** 0.7).toFixed(3)})`; g.fillRect(b.x, y, b.w, lh - 6); }
      if (cur) { g.strokeStyle = f.chosen; g.lineWidth = 1.5; g.strokeRect(b.x - 1, y - 1, b.w + 2, lh - 4); g.lineWidth = 1; }
      if (b.svc) { g.strokeStyle = '#3a3f47'; g.strokeRect(b.x + 0.5, y + 0.5, b.w - 1, lh - 7); }
      g.fillStyle = a > 0.5 ? '#1a1406' : b.svc ? f.dim : f.text; g.textAlign = 'left'; g.fillText(b.lab, b.x + (b.svc ? 3 : 0), y + (lh - 6) / 2 + 0.5);
      this.hits.push({ x: b.x, y, w: b.w, h: lh - 6, go: true, step: b.p, tip: () => o.tip(b.p, wt) });
    }
    const lb = boxes[boxes.length - 1];
    if (o.next >= 0 && lb.line >= first) {
      g.font = fs + 'px ' + f.mono; g.fillStyle = o.nextColor || f.chosen;
      const ax = lb.x + lb.w + 6, ay = yT + (lb.line - first) * lh + 4 + (lh - 6) / 2 + 0.5, nx = '→ ' + this.e.tokenText[o.next].replace(/\n/g, '↵');
      if (ax + g.measureText(nx).width <= x0 + textW) g.fillText(nx, ax, ay);
      else if (lb.line - first + 1 < fitLines + 1 && yT + (lb.line - first + 1) * lh + lh < maxY + lh) g.fillText(nx, x0, ay + lh);
    }
  }

  // a column per step of the run: index of the step under x, the cursor at the current one
  stepAt(x, x0, sw) { const t = Math.floor((x - x0) / sw); return this.steps && t >= 0 && t < this.steps.length ? t : -1; }
  cursor(g, x0, sw, y, h) { g.fillStyle = this.f.chosen; g.fillRect(x0 + this.cur * sw, y - 2, Math.max(1, sw), h + 4); }
}
