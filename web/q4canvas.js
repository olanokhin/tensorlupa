// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The base of the flat micro-qwen4 views (q4view.js, q4experts.js, q4memory.js): a canvas that redraws on resize,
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
    this.hits = []; this.hov = null;
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener('mousemove', (e) => this.hover(e));
    canvas.addEventListener('mouseleave', () => { this.hov = null; this.cv.style.cursor = ''; this.draw(); });
    canvas.addEventListener('click', (e) => { const { h, mx, my } = this.hit(e); if (h) this.click(h, mx, my); });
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

  // a column per step of the run: index of the step under x, the cursor at the current one
  stepAt(x, x0, sw) { const t = Math.floor((x - x0) / sw); return this.steps && t >= 0 && t < this.steps.length ? t : -1; }
  cursor(g, x0, sw, y, h) { g.fillStyle = this.f.chosen; g.fillRect(x0 + this.cur * sw, y - 2, Math.max(1, sw), h + 4); }
}
