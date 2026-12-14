// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// The Experts tab of micro-qwen4: in every layer the router gives each of the 24 experts a probability, the two best
// work on this token, and the shared expert works always, scaled by its gate (0..1).
//   · above: the current token, one row per layer; brightness = router probability, outlined = picked (weight inside);
//     on the right, what each working expert added to the score of the chosen token (trace expOut, contrib.js);
//   · below: the two picked experts of one layer as cards: the tokens it usually takes (measured once on dataset
//     stories, scripts/expert-habits.mjs → model4-experts.json), the tokens its output pushes up at this step (logit
//     lens of expOut), and the text so far lit where the focused expert worked in this story.
// The numbers are the engine's own trace (TRACE.md, "micro-qwen4").
import { Q4Canvas, AMB, LIL, show, sgn, tx } from './q4canvas.js';
import { partLogit } from './contrib.js';

const rms = (v) => { let s = 0; for (const x of v) s += x * x; return Math.sqrt(s / v.length); };

export class ExpertsView extends Q4Canvas {
  constructor(canvas, engine) { super(canvas, engine); this.sel = -1; this.focus = -1; this.habits = null; this.noHabits = false; this.onStep = null; }   // noHabits: own weights, no measurement

  // highlight one layer (from the Model tab)
  setLayer(l) { this.sel = l; this.focus = -1; this.draw(); }
  // what every expert usually takes, measured on dataset stories (model4-experts.json)
  setHabits(j) { this.habits = j; this.draw(); }

  prepare(s) {
    const { layers: L, topK: K, experts: E } = this.e.info, tok = s.output;
    // what every working expert (K picked, then the shared one) added to the score of the chosen token
    this.parts = [];
    for (let l = 0; l < L; l++) {
      const row = [];
      for (let j = 0; j <= K; j++) row.push(partLogit(this.e, s, this.out(s, l, j), tok));
      this.parts.push(row);
    }
    // how often every expert was picked over the run, per layer
    if (this.steps && this.usedFor !== this.steps) {
      this.usedFor = this.steps;
      this.used = Array.from({ length: L }, () => new Int32Array(E));
      for (const st of this.steps) for (let l = 0; l < L; l++) for (let k = 0; k < K; k++) this.used[l][st.pick[l * K + k]]++;
    }
  }

  out(s, l, j) { const { dim: d, topK: K } = this.e.info; return s.expOut.subarray((l * (K + 1) + j) * d, (l * (K + 1) + j + 1) * d); }

  // the layer shown below: the chosen one, or the one where the two picked experts moved the score most
  layer() {
    if (this.sel >= 0) return this.sel;
    let best = 0, bv = -1;
    this.parts.forEach((r, l) => { const v = Math.abs(r[0]) + Math.abs(r[1]); if (v > bv) { bv = v; best = l; } });
    return best;
  }

  // the tokens expert e of layer l usually takes: [{ tok, c, r }] (c: picked on it, r: times the token was read)
  habitsOf(l, e) {
    const h = this.habits && this.habits.layers[l] && this.habits.layers[l][e];
    return h ? { share: h.share, top: h.top.map(([tok, c, r]) => ({ tok, c, r })) } : null;
  }

  // the tokens the output of working expert j of layer l pushes up most at this step, above the vocabulary average
  pushes(s, l, j, n) {
    const v = this.out(s, l, j), rv = rms(v);
    if (rv < 1e-9) return [];
    const d = this.e.info.dim, RL = this.e.info.residLayers ?? this.e.info.layers, xf = s.resid.subarray(RL * d, (RL + 1) * d);
    const lg = this.e.lens(v), k = rv / rms(xf);
    let mu = 0; for (const x of lg) mu += x; mu /= lg.length;
    const best = [];
    for (let t = 0; t < lg.length; t++) {
      if (this.e.isService && this.e.isService(t)) continue;
      if (best.length < n || lg[t] > best[best.length - 1].x) { best.push({ tok: t, x: lg[t] }); best.sort((a, b) => b.x - a.x); if (best.length > n) best.pop(); }
    }
    return best.map((b) => ({ tok: b.tok, v: (b.x - mu) * k }));
  }

  // a row of mono pills from x0 to x0 + w (the ones that fit), each with its tooltip
  pills(g, items, x0, y, w, h, fill) {
    const f = this.f; let x = x0;
    g.font = '11px ' + f.mono; g.textAlign = 'left';
    for (const it of items) {
      const lab = show(this.e.tokenText[it.tok]), pw = g.measureText(lab).width + 10;
      if (x + pw > x0 + w) break;
      g.fillStyle = fill(it); g.fillRect(x, y, pw, h);
      g.fillStyle = f.text; g.fillText(lab, x + 5, y + h / 2 + 0.5);
      if (it.tip) this.hits.push({ x, y, w: pw, h, tip: it.tip });
      x += pw + 5;
    }
  }

  paint(g, W, H) {
    const s = this.step, i = this.e.info, L = i.layers, E = i.experts, K = i.topK, f = this.f;
    const tok = show(this.e.tokenText[s.output]), inTok = show(this.e.tokenText[s.input]);
    const top = 24, labW = 70, partW = Math.min(240, Math.max(150, W * 0.28));
    const rh = Math.max(22, Math.min(30, (H - top) * 0.3 / L));
    const xE = 12 + labW, cellsW = W - xE - 12 - partW - 16;
    const cw = Math.max(5, Math.min(26, cellsW / (E + 2.2))), shW = cw * 1.6, xS = xE + E * cw + 8, xP = W - 12 - partW;
    const lD = this.layer(), habitLine = (l, e) => {
      const h = this.habitsOf(l, e);
      return h && h.top.length ? '\n' + tx('q4e.tip.habits', { h: h.top.slice(0, 5).map((x) => '«' + show(this.e.tokenText[x.tok]) + '»').join(' ') }) : '';
    };
    // titles
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4e.col.experts', { e: E, k: K }), xS - xE - 8), xE, 10);
    g.fillText(this.fit(g, tx('q4e.col.shared'), xP - xS - 8), xS, 10);
    g.fillText(this.fit(g, tx('q4e.col.part', { tok }), W - 12 - xP), xP, 10);
    for (let l = 0; l < L; l++) {
      const y = top + l * rh, cy = y + rh / 2, ch = rh - 8, y0 = cy - ch / 2;
      if (l === lD) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(6, y, W - 12, rh); }
      g.textAlign = 'left'; g.font = '600 11.5px ' + f.sans; g.fillStyle = l === lD ? f.text : f.muted;
      g.fillText(tx('q4v.layer', { n: l + 1 }), 14, cy);
      this.hits.push({ x: 6, y, w: labW, h: rh, layer: l, go: true, tip: tx('q4e.tip.layer', { l: l + 1 }) });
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
        this.hits.push({ x, y: y0, w: cw, h: ch, layer: l, expert: e, go: true, tip: tx(k >= 0 ? 'q4e.tip.picked' : 'q4e.tip.expert', {
          e: e + 1, l: l + 1, p: (100 * P[e]).toFixed(1), w: k >= 0 ? (100 * pw[k]).toFixed(0) : '', v: k >= 0 ? sgn(this.parts[l][k]) : '', tok, u, n }) + habitLine(l, e) });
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

    // below: the two picked experts of one layer, as cards
    const l = lD, picks = Array.from(s.pick.slice(l * K, (l + 1) * K)), pw = s.pickW.slice(l * K, (l + 1) * K);
    const fk = Math.max(0, picks.indexOf(this.focus)), yD = top + L * rh + 12;
    if (H - yD < 60) return;
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(12, yD - 6, W - 24, 1);
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4e.cards', { l: l + 1, tok: inTok, a: picks[0] + 1, b: picks[1] + 1 }), W - 24), 12, yD + 6);
    const gap = 10, cwd = (W - 24 - gap * (K - 1)) / K, chh = 78, yC = yD + 16;
    picks.forEach((e, k) => {
      const cx = 12 + k * (cwd + gap), on = k === fk, h = this.habitsOf(l, e);
      g.fillStyle = on ? 'rgba(242,179,61,0.08)' : 'rgba(255,255,255,0.03)'; g.fillRect(cx, yC, cwd, chh);
      g.strokeStyle = on ? f.chosen : 'rgba(255,255,255,0.08)'; g.lineWidth = on ? 1.5 : 1; g.strokeRect(cx + 0.5, yC + 0.5, cwd - 1, chh - 1); g.lineWidth = 1;
      this.hits.push({ x: cx, y: yC, w: cwd, h: 22, card: e, go: true, tip: tx('q4e.tip.card', { l: l + 1, e: e + 1, s: h ? (100 * K * h.share).toFixed(1) : '—', n: this.habits ? this.habits.stories : 0 }) });
      g.font = '600 12px ' + f.sans; g.fillStyle = on ? f.chosen : f.text; g.textAlign = 'left';
      const name = tx('q4e.expert', { e: e + 1 }); g.fillText(name, cx + 8, yC + 12);
      const nw = g.measureText(name).width;
      g.font = '11px ' + f.sans; g.fillStyle = f.muted; g.textAlign = 'right';
      g.fillText(this.fit(g, tx('q4e.weight', { w: (100 * pw[k]).toFixed(0), v: sgn(this.parts[l][k]), tok }), cwd - 24 - nw), cx + cwd - 8, yC + 12);
      // the tokens it usually takes, then what it pushes up now
      const labW2 = Math.min(118, cwd * 0.36), xT = cx + 8 + labW2, wT = cwd - 16 - labW2;
      g.font = '10.5px ' + f.sans; g.fillStyle = f.dim; g.textAlign = 'left';
      g.fillText(this.fit(g, tx('q4e.takes'), labW2 - 6), cx + 8, yC + 36);
      g.fillText(this.fit(g, tx('q4e.pushes'), labW2 - 6), cx + 8, yC + 60);
      if (h && h.top.length) {
        const n = this.habits.stories;
        this.pills(g, h.top.slice(0, 6).map((x) => ({ ...x, tip: tx('q4e.tip.habit', { tok: show(this.e.tokenText[x.tok]), a: Math.round(100 * x.c / x.r), r: x.r, b: Math.round(100 * x.c / (h.share * this.habits.tokens * K)), e: e + 1, n }) })),
          xT, yC + 27, wT, 18, (x) => `rgba(${AMB},${(0.12 + 0.5 * x.c / x.r).toFixed(3)})`);
      } else { g.fillStyle = f.dim; g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillText(this.fit(g, tx(h ? 'q4e.takesNone' : this.noHabits ? 'q4e.takesOwn' : 'q4e.takesWait'), wT), xT, yC + 36); }
      const ps = this.pushes(s, l, k, 4);
      this.pills(g, ps.map((x) => ({ ...x, tip: tx('q4e.tip.push', { tok: show(this.e.tokenText[x.tok]), v: sgn(x.v), e: e + 1 }) })),
        xT, yC + 51, wT, 18, (x) => (x.tok === s.output ? 'rgba(242,179,61,0.55)' : 'rgba(255,255,255,0.07)'));
    });

    // where the focused expert worked in this story
    if (!this.steps) return;
    const e = picks[fk], np = s.pos + 1, yT = yC + chh + 18;
    if (H - yT < 30) return;
    const wOf = (p) => { const st = this.steps[p], k = Array.from(st.pick.slice(l * K, (l + 1) * K)).indexOf(e); return k >= 0 ? st.pickW[l * K + k] : 0; };
    let nw = 0; for (let p = 0; p < np; p++) if (wOf(p) > 0) nw++;
    g.font = '10.5px ' + f.sans; g.textAlign = 'left'; g.fillStyle = f.dim;
    g.fillText(this.fit(g, tx('q4e.story', { e: e + 1, k: nw, n: np }), W - 24), 12, yT);
    this.textSoFar(g, { x0: 12, y0: yT + 14, w: W - 24, maxY: H - 8, np, weight: wOf, next: -1,
      tip: (p, w) => tx(w > 0 ? 'q4e.tip.tok' : 'q4e.tip.tokNo', { p: p + 1, tok: show(this.e.tokenText[this.steps[p].input]), e: e + 1, w: (100 * w).toFixed(0) }) });
  }

  click(h) {
    if (h.step !== undefined) { if (this.onStep) this.onStep(h.step); return; }
    if (h.card !== undefined) { this.focus = h.card; this.draw(); return; }
    if (h.expert !== undefined) { this.sel = h.layer; this.focus = h.expert; this.draw(); return; }
    if (h.layer !== undefined) { this.sel = this.sel === h.layer ? -1 : h.layer; this.focus = -1; this.draw(); }
  }
}
