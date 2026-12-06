// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Model pane for micro-qwen4: the token's path through its five layers, one row per layer.
//   · how the layer mixes tokens: Gated DeltaNet keeps a memory of fixed size (three 32×32 matrices, one per value
//     head) with its own write strength (β) and keep factor (decay) at every token; the attention layer and the loop
//     decoder look at earlier tokens (their weights here, the details in the Attention view);
//   · the 24 experts: the router's probabilities, the two picked ones with their weights, the shared expert's gate;
//   · what each block added to the score of the chosen token (contrib.js partLogit, as in the micro-qwen3 views);
//   · the loop memory this token leaves for layer 5 of the later tokens;
//   · below, the history of the picks of one layer over the whole run (click a row to choose the layer).
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4"); nothing is recomputed except the projections.
import { t as tx } from './i18n.js';
import { partLogit } from './contrib.js';

const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const AMB = '242,179,61', LIL = '169,140,240';
const show = (t) => (t === undefined ? '' : t.replace(/\n/g, '↵').replace(/ /g, '·'));
const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);

export class Q4View {
  constructor(canvas, engine) {
    this.cv = canvas; this.e = engine; this.step = null; this.steps = null; this.cur = 0; this.histLayer = 0;
    this.hits = []; this.hov = null; this.onLayer = null;
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener('mousemove', (e) => this.hover(e));
    canvas.addEventListener('mouseleave', () => { this.hov = null; this.draw(); });
    canvas.addEventListener('click', (e) => this.click(e));
  }

  // step: the current step; steps: the whole run (the history below); cur: index of step in steps
  set(step, steps = this.steps, cur = this.cur) {
    this.step = step; this.steps = steps; this.cur = cur;
    if (step) this.scores = this.score(step);
    this.draw();
  }

  // what the mixer and the experts of every layer added to the score of the chosen token
  score(s) {
    const { layers: L, dim: d } = this.e.info, tok = s.output, out = [];
    const part = (arr, l) => partLogit(this.e, s, arr.subarray(l * d, (l + 1) * d), tok);
    for (let l = 0; l < L; l++) out.push({ mix: part(s.mixOut, l), moe: part(s.mlpOut, l) });
    out.emb = partLogit(this.e, s, s.resid.subarray(0, d), tok);
    out.total = partLogit(this.e, s, s.resid.subarray(L * d, (L + 1) * d), tok);
    return out;
  }

  draw() {
    const cv = this.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    this.hits = [];
    const s = this.step; if (!s) return;
    const i = this.e.info, L = i.layers, E = i.experts, K = i.topK, NV = i.gdnHeads, DK = i.gdnKeyDim, DV = i.gdnValueDim;
    const sans = css('--sans'), mono = css('--mono'), cText = css('--text'), cMuted = css('--muted'), cDim = css('--dim'), cCh = css('--chosen');
    // history of the picks: only when the rows keep at least 30 px each
    const histH = H >= 280 ? Math.min(96, Math.max(48, H - 22 - 22 - 34 - 5 * 38)) : 0;
    const top = 22, memH = 22, rowsH = H - top - memH - (histH ? histH + 26 : 0) - 8;
    const rh = Math.max(26, Math.min(64, rowsH / L));
    const labW = 92, scW = 44, gap = 14;
    const avail = W - 12 - labW - 2 * scW - 3 * gap;
    const mixW = Math.min(avail * 0.42, 3 * (rh + 10) + 20), moeW = avail - mixW;
    const xMix = 12 + labW, xSc1 = xMix + mixW + gap, xMoe = xSc1 + scW + gap, xSc2 = xMoe + moeW + gap;
    // column titles
    g.font = '10.5px ' + sans; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = cDim;
    g.fillText(tx('q4v.col.mix'), xMix, 10);
    g.fillText(tx('q4v.col.moe', { e: E, k: K }), xMoe, 10);
    g.textAlign = 'right';
    g.fillText(tx('q4v.col.score'), xSc1 + scW, 10); g.fillText(tx('q4v.col.score'), xSc2 + scW, 10);
    const scoreCell = (x, y, v, key) => {
      g.font = '11px ' + mono; g.textAlign = 'right';
      g.fillStyle = Math.abs(v) < 0.05 ? cDim : v > 0 ? `rgb(${AMB})` : `rgb(${LIL})`;
      g.fillText(sgn(v), x + scW, y);
      this.hits.push({ x, y: y - 8, w: scW, h: 16, tip: tx(key, { v: sgn(v), tok: show(this.e.tokenText[s.output]) }) });
    };
    const kindName = (l) => tx('q4v.kind.' + i.layerKinds[l]);
    for (let l = 0; l < L; l++) {
      const y = top + l * rh, cy = y + rh / 2, kind = i.layerKinds[l];
      // the row: the history below shows this layer
      if (l === this.histLayer && histH) { g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(6, y + 1, W - 12, rh - 2); }
      if (l > 0) { g.strokeStyle = '#2a2f36'; g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); }
      g.textAlign = 'left'; g.font = '600 11.5px ' + sans; g.fillStyle = cText;
      g.fillText(tx('q4v.layer', { n: l + 1 }), 14, cy - 7);
      g.font = '10.5px ' + sans; g.fillStyle = kind === 'gdn' ? cMuted : `rgb(${AMB})`;
      g.fillText(kindName(l), 14, cy + 7);
      this.hits.push({ x: 6, y, w: labW, h: rh, tip: tx('q4v.tip.' + kind), layer: l });
      // the mixer
      const sq = Math.max(12, Math.min(rh - 10, (mixW - 20) / NV - 12));
      if (kind === 'gdn') {
        const St = s.gdnState, base = l * NV * DK * DV;
        let mx = 1e-6; for (let k = base; k < base + NV * DK * DV; k++) mx = Math.max(mx, Math.abs(St[k]));
        for (let h = 0; h < NV; h++) {
          const x = xMix + h * (sq + 12), y0 = cy - sq / 2, c = sq / Math.max(DK, DV);
          for (let a = 0; a < DK; a++) for (let b = 0; b < DV; b++) {
            const v = St[base + (h * DK + a) * DV + b] / mx, al = Math.min(1, Math.abs(v)) ** 0.6;
            if (al < 0.03) continue;
            g.fillStyle = `rgba(${v >= 0 ? AMB : LIL},${al})`; g.fillRect(x + b * c, y0 + a * c, c + 0.2, c + 0.2);
          }
          g.strokeStyle = '#31363e'; g.strokeRect(x - 0.5, y0 - 0.5, sq + 1, sq + 1);
          // write strength β and keep factor (decay) of this head at this token: two thin bars to the right
          const be = s.gdnBeta[l * NV + h], de = s.gdnDecay[l * NV + h];
          g.fillStyle = '#2a2f36'; g.fillRect(x + sq + 3, y0, 3, sq); g.fillRect(x + sq + 7, y0, 3, sq);
          g.fillStyle = `rgb(${AMB})`; g.fillRect(x + sq + 3, y0 + sq * (1 - be), 3, sq * be);
          g.fillStyle = cMuted; g.fillRect(x + sq + 7, y0 + sq * (1 - de), 3, sq * de);
          this.hits.push({ x, y: y0, w: sq + 11, h: sq, tip: tx('q4v.tip.state', { h: h + 1, b: be.toFixed(2), d: de.toFixed(2), dk: DK, dv: DV }) });
        }
      } else {
        // the attention weights of this token over the earlier ones (mean of the heads); the last one is itself
        const n = s.pos + 1, H4 = i.heads, w = new Float32Array(n), x0 = xMix, ww = mixW - 8, y0 = cy - sq / 2;
        for (let h = 0; h < H4; h++) for (let p = 0; p < n; p++) w[p] += s.attnP[(l * H4 + h) * n + p] / H4;
        let mx = 1e-6, best = 0; for (let p = 0; p < n; p++) if (w[p] > mx) { mx = w[p]; best = p; }
        const bw = ww / Math.max(n, 24);
        g.fillStyle = '#2a2f36'; g.fillRect(x0, y0 + sq - 1, ww, 1);
        for (let p = 0; p < n; p++) {
          const hh = Math.max(0.5, (sq - 2) * w[p] / mx);
          g.fillStyle = p === best ? `rgb(${AMB})` : `rgba(${AMB},0.45)`;
          g.fillRect(x0 + p * bw, y0 + sq - 1 - hh, Math.max(0.6, bw - 0.4), hh);
        }
        const src = kind === 'decoder' ? 'q4v.tip.loopRead' : 'q4v.tip.attnRead';
        this.hits.push({ x: x0, y: y0, w: ww, h: sq, tip: tx(src, { n, best: best === n - 1 ? tx('q4v.self') : `${show(this.e.tokenText[this.steps[best]?.input ?? s.input])} #${best}`, p: (100 * mx).toFixed(0) }), attn: l });
      }
      scoreCell(xSc1, cy, this.scores[l].mix, kind === 'gdn' ? 'q4v.tip.scoreGdn' : 'q4v.tip.scoreAttn');
      // the experts: probability of the router as amber, the picked two outlined, their weight inside
      const cw = Math.max(6, Math.min(24, (moeW - 30) / (E + 1.6))), ch = Math.min(cw * 1.25, rh - 12), y0 = cy - ch / 2;
      const P = s.routerP.subarray(l * E, (l + 1) * E), picks = s.pick.slice(l * K, (l + 1) * K), pw = s.pickW.slice(l * K, (l + 1) * K);
      let pm = 1e-6; for (const p of P) pm = Math.max(pm, p);
      for (let e = 0; e < E; e++) {
        const x = xMoe + e * cw, k = picks.indexOf(e);
        g.fillStyle = `rgba(${AMB},${0.06 + 0.8 * (P[e] / pm) ** 0.8})`; g.fillRect(x + 0.5, y0, cw - 1.5, ch);
        if (k >= 0) {
          g.strokeStyle = cCh; g.lineWidth = 1.5; g.strokeRect(x, y0 - 0.5, cw - 0.5, ch + 1); g.lineWidth = 1;
          if (cw >= 18) { g.font = '9px ' + mono; g.textAlign = 'center'; g.fillStyle = '#1a1406'; g.fillText((100 * pw[k]).toFixed(0), x + cw / 2 - 0.5, cy); }
        }
        this.hits.push({ x, y: y0, w: cw, h: ch, tip: tx(k >= 0 ? 'q4v.tip.picked' : 'q4v.tip.expert', { e: e + 1, p: (100 * P[e]).toFixed(1), w: k >= 0 ? (100 * pw[k]).toFixed(0) : '' }), layer: l });
      }
      // the shared expert: always on, its gate is a number from 0 to 1
      const xs = xMoe + E * cw + 8, sg = s.sharedG[l];
      g.fillStyle = `rgba(${LIL},${0.12 + 0.75 * sg})`; g.fillRect(xs, y0, cw * 1.6, ch);
      g.strokeStyle = 'rgba(169,140,240,0.6)'; g.strokeRect(xs - 0.5, y0 - 0.5, cw * 1.6 + 1, ch + 1);
      this.hits.push({ x: xs, y: y0, w: cw * 1.6, h: ch, tip: tx('q4v.tip.shared', { g: sg.toFixed(2) }), layer: l });
      scoreCell(xSc2, cy, this.scores[l].moe, 'q4v.tip.scoreMoe');
    }
    // encoder and decoder brackets: the loop memory is taken after layer 3 and read by layer 5 of the later tokens
    const enc = i.layerKinds.length - 2, yb0 = top + 3, yb1 = top + enc * rh - 3, yb2 = top + L * rh - 3;
    g.strokeStyle = cDim; g.lineWidth = 1;
    g.beginPath(); g.moveTo(9, yb0); g.lineTo(6, yb0); g.lineTo(6, yb1); g.lineTo(9, yb1); g.stroke();
    g.beginPath(); g.moveTo(9, yb1 + 6); g.lineTo(6, yb1 + 6); g.lineTo(6, yb2); g.lineTo(9, yb2); g.stroke();
    this.hits.push({ x: 0, y: yb0, w: 10, h: yb1 - yb0, tip: tx('q4v.tip.encoder') }, { x: 0, y: yb1 + 6, w: 10, h: yb2 - yb1 - 6, tip: tx('q4v.tip.decoder') });
    // the loop memory of this token
    const ym = top + L * rh + 4, mem = s.mem;
    g.textAlign = 'left'; g.font = '10.5px ' + sans; g.fillStyle = cMuted; g.textBaseline = 'middle';
    g.fillText(tx('q4v.mem'), 14, ym + memH / 2);
    let mm = 1e-6; for (const x of mem) mm = Math.max(mm, Math.abs(x));
    const mw = W - xMix - 12 - scW - gap, cwm = mw / mem.length;
    for (let j = 0; j < mem.length; j++) {
      const v = mem[j] / mm, al = Math.min(1, Math.abs(v)) ** 0.7;
      g.fillStyle = `rgba(${v >= 0 ? AMB : LIL},${al})`; g.fillRect(xMix + j * cwm, ym + 5, Math.max(0.6, cwm - 0.3), memH - 10);
    }
    g.strokeStyle = '#31363e'; g.strokeRect(xMix - 0.5, ym + 4.5, mw + 1, memH - 9);
    this.hits.push({ x: xMix, y: ym, w: mw, h: memH, tip: tx('q4v.tip.mem', { d: mem.length }) });
    g.font = '11px ' + mono; g.textAlign = 'right'; g.fillStyle = cCh;
    g.fillText(sgn(this.scores.total), W - 12, ym + memH / 2);
    this.hits.push({ x: W - 12 - scW, y: ym, w: scW, h: memH, tip: tx('q4v.tip.total', { v: sgn(this.scores.total), e: sgn(this.scores.emb), tok: show(this.e.tokenText[s.output]) }) });
    // the history of the picks of one layer: one column per step, one row per expert, brightness = weight
    if (histH && this.steps) {
      const yh = ym + memH + 22, n = this.steps.length, l = this.histLayer;
      g.font = '10.5px ' + sans; g.textAlign = 'left'; g.fillStyle = cDim;
      g.fillText(tx('q4v.hist', { n: l + 1 }), 14, yh - 9);
      const hw = W - xMix - 12, sw = hw / n, eh = histH / E;
      g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(xMix, yh, hw, histH);
      for (let t = 0; t < n; t++) {
        const st = this.steps[t];
        for (let k = 0; k < K; k++) {
          const e = st.pick[l * K + k], w = st.pickW[l * K + k];
          g.fillStyle = `rgba(${AMB},${0.25 + 0.75 * w})`; g.fillRect(xMix + t * sw, yh + e * eh, Math.max(0.8, sw - 0.2), Math.max(1, eh - 0.4));
        }
      }
      g.fillStyle = cCh; g.fillRect(xMix + this.cur * sw, yh - 2, Math.max(1, sw), histH + 4);
      g.textAlign = 'right'; g.fillStyle = cDim; g.font = '9.5px ' + mono;
      g.fillText('1', xMix - 6, yh + eh / 2); g.fillText(String(E), xMix - 6, yh + histH - eh / 2);
      this.hits.push({ x: xMix, y: yh, w: hw, h: histH, hist: { x0: xMix, sw, eh, yh } });
    }
    // tooltip
    if (this.hov) {
      const { tip, mx, my } = this.hov;
      g.font = '11px ' + sans; g.textAlign = 'left';
      const lines = tip.split('\n'), w = Math.max(...lines.map((x) => g.measureText(x).width)) + 14, h = lines.length * 15 + 8;
      const x = Math.min(W - w - 4, mx + 12), y = Math.min(H - h - 4, my + 12);
      g.fillStyle = '#0f1114f0'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#31363e'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      g.fillStyle = cText; lines.forEach((ln, k) => g.fillText(ln, x + 7, y + 11 + k * 15));
    }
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
    let tip = h && h.tip;
    if (h && h.hist) {
      const t = Math.floor((mx - h.hist.x0) / h.hist.sw), ex = Math.floor((my - h.hist.yh) / h.hist.eh), st = this.steps[t];
      if (st) {
        const K = this.e.info.topK, l = this.histLayer, k = st.pick.slice(l * K, (l + 1) * K).indexOf(ex);
        tip = tx('q4v.tip.hist', { t: t + 1, tok: show(this.e.tokenText[st.input]), e: ex + 1, w: k >= 0 ? (100 * st.pickW[l * K + k]).toFixed(0) + '%' : '—' });
      }
    }
    this.cv.style.cursor = h && (h.layer !== undefined || h.attn !== undefined || h.hist) ? 'pointer' : '';
    this.hov = tip ? { tip, mx, my } : null;
    this.draw();
  }

  click(e) {
    const { h, mx } = this.hit(e);
    if (!h) return;
    if (h.hist) { const t = Math.floor((mx - h.hist.x0) / h.hist.sw); if (this.onStep && this.steps[t]) this.onStep(t); return; }
    if (h.attn !== undefined && this.onAttn) this.onAttn(h.attn);
    if (h.layer !== undefined) { this.histLayer = h.layer; this.draw(); }
  }
}
