// Проигрыватель уроков (первый урок: тур по Гайду, web/lessons/intro.js). Урок — данные: шаги с подсветкой, тексты
// на двух языках, задание и реакция на него. Студия даёт проигрывателю словари по именам из урока (ctx):
//   prep[имя](arg)   — подготовить студию перед шагом ('open:story' → prep.open('story'));
//   anchors[имя]()   — элемент для подсветки '@имя' (то, что селектором не найти);
//   vars[имя]()      — число или слово для {имя} в тексте: из движка и трассы, а не вписанное руками;
//   cond[имя]()      — условие варианта текста ({ if: 'имя' });
//   on(событие, fn)  — подписка на действие человека (done шага), возвращает отписку;
//   act[имя]()       — кнопки последнего шага; link(page) — открыть урок в Docs, docHref(page) — его адрес;
//   model ('q3'|'q4'), lang, t (общие подписи кнопок), track(событие, метки).
// Подсветка: затемнение с «окнами» (SVG evenodd) и кольца вокруг панелей; клики проходят насквозь, поэтому задание
// выполняется в самой студии. «Далее» видна всегда: до задания приглушена, после него загорается (человек не
// застрянет, если что-то не сработало). Esc или «Пропустить» — выход; стрелки листают урок, кроме случая, когда
// фокус в поле или ползунке студии (стрелки тогда его); Enter на ползунке — «Далее».

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function startTour(lesson, ctx, { onEnd } = {}) {
  const { lang, model, t } = ctx;
  const steps = lesson.steps.filter((s) => !s.models || s.models.includes(model));
  // текст поля: { en, ru } | { q3: {…}, q4: {…} } | [{ if, en, ru }, …]; пустая строка — поля нет
  const pick = (f) => {
    if (!f) return '';
    if (Array.isArray(f)) f = f.find((o) => !o.if || ctx.cond[o.if]?.()) || {};
    if (f[model] && typeof f[model] === 'object') f = f[model];
    return f[lang] ?? f.en ?? '';
  };
  // {имя} и {имя|форма|форма|форма}: число со словом в нужной форме (Intl.PluralRules)
  const plural = new Intl.PluralRules(lang);
  const fill = (s) => s.replace(/\{(\w+)((?:\|[^|}]*)*)\}/g, (all, name, forms) => {
    const fn = ctx.vars[name];
    if (!fn) { console.warn('lesson: no var', name); return all; }
    const v = fn();
    if (!forms) return esc(v);
    const f = forms.slice(1).split('|'), cat = plural.select(Number(v));
    const word = lang === 'ru' ? f[{ one: 0, few: 1 }[cat] ?? 2] : f[cat === 'one' ? 0 : 1];
    return `${esc(v)} ${esc(word ?? f[f.length - 1])}`;
  });

  let i = 0, done = false, off = null;
  const NS = 'http://www.w3.org/2000/svg';
  const shade = document.createElementNS(NS, 'svg'); shade.setAttribute('class', 'tour-shade-svg');
  const path = document.createElementNS(NS, 'path'); path.setAttribute('fill-rule', 'evenodd'); shade.appendChild(path);
  const rings = document.createElement('div'); rings.className = 'tour-rings';
  const card = document.createElement('div'); card.className = 'cc-mod tour-card';
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
  document.body.append(shade, rings, card);

  const rr = (x, y, w, h, r) => `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}` +
    `H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
  // Где сейчас подсвечиваемые элементы. Окна студии можно переставлять, сворачивать и складывать во вкладки, поэтому
  // место каждый раз берётся у самого элемента, а скрытые и пустые элементы пропускаются.
  const measure = () => {
    const s = steps[i], list = s.anchor ? [].concat(s.anchor) : [];
    return list.map((q) => (q[0] === '@' ? ctx.anchors[q.slice(1)]?.() : document.querySelector(q))).filter((el) => el && !el.closest('[hidden]'))
      .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight)
      .map((r) => ({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 }));
  };
  let follow = 0, last = '';
  const fit = () => {
    const rects = measure(), key = JSON.stringify(rects) + innerWidth + 'x' + innerHeight + ':' + card.offsetWidth + 'x' + card.offsetHeight;
    if (key === last) return; last = key;
    shade.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
    path.setAttribute('d', `M0,0H${innerWidth}V${innerHeight}H0Z` + rects.map((r) => rr(r.x, r.y, r.w, r.h, 16)).join(''));
    rings.innerHTML = rects.map((r) => `<i style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></i>`).join('');
    position(rects);
  };
  // Карточка — рядом с панелью (справа, слева, снизу, сверху), иначе в углу или у края экрана; из всех мест берётся
  // первое, где она ничего подсвеченного не закрывает, а если такого нет — где закрывает меньше всего
  const position = (rects) => {
    const w = card.offsetWidth, h = card.offsetHeight, m = 16, W = innerWidth, H = innerHeight;
    const clampX = (x) => Math.max(m, Math.min(W - w - m, x)), clampY = (y) => Math.max(m, Math.min(H - h - m, y));
    let p;
    if (steps[i].place === 'center' || !rects.length) p = { x: W / 2 - w / 2, y: H / 2 - h / 2 };
    else {
      const r = rects[0], c = [];
      if (rects.length === 1) c.push({ x: r.x + r.w + m, y: r.y }, { x: r.x - m - w, y: r.y }, { x: r.x, y: r.y + r.h + m }, { x: r.x, y: r.y - m - h });
      c.push({ x: W / 2 - w / 2, y: m }, { x: W - w - m, y: m }, { x: m, y: m }, { x: W - w - m, y: H - h - m }, { x: m, y: H - h - m },
        { x: W / 2 - w / 2, y: H - h - m }, { x: W - w - m, y: H / 2 - h / 2 }, { x: m, y: H / 2 - h / 2 });
      const fits = (q) => q.x >= m - 0.5 && q.y >= m - 0.5 && q.x + w <= W - m + 0.5 && q.y + h <= H - m + 0.5;
      const over = (q) => rects.reduce((a, b) => a + Math.max(0, Math.min(q.x + w, b.x + b.w) - Math.max(q.x, b.x)) * Math.max(0, Math.min(q.y + h, b.y + b.h) - Math.max(q.y, b.y)), 0);
      const ok = c.filter(fits);
      p = ok.find((q) => over(q) === 0) || ok.reduce((a, b) => (over(b) < over(a) ? b : a), ok[0] || c[0]);
    }
    card.style.left = clampX(p.x) + 'px';
    card.style.top = clampY(p.y) + 'px';
  };

  const render = (fresh) => {
    const s = steps[i], isLast = i === steps.length - 1, task = pick(s.task);
    const had = !fresh && document.activeElement && card.contains(document.activeElement) ? document.activeElement.classList[0] : '';
    const btns = (s.buttons || []).map((b, k) => `<button class="tc-act" data-k="${k}">${esc(pick(b))}</button>`).join('');
    const links = s.links ? (s.links[model] || []) : [];
    card.dataset.step = s.id; card.classList.toggle('wait', !!task && !done);
    card.innerHTML = `<div class="tc-n">${i + 1} / ${steps.length}</div><div class="tc-title">${fill(pick(s.title))}</div><p>${fill(pick(s.body))}</p>` +
      (task ? `<p class="tc-task${done ? ' ok' : ''}">${fill(task)}</p>` : '') +
      (task && done && s.after ? `<p class="tc-after">${fill(pick(s.after))}</p>` : '') +
      (links.length ? `<p class="tc-links">${esc(pick(s.links.title))} ${links.map((l, k) => `<a href="${esc(ctx.docHref(l.page))}" target="_blank" rel="noopener" data-l="${k}">${esc(pick(l))}</a>`).join(' · ')}</p>` : '') +
      (btns ? `<div class="tc-acts">${btns}</div>` : '') +
      `<div class="tc-btns"><button class="tc-skip">${t(isLast ? 'tour.close' : 'tour.skip')}</button><span class="tc-sp"></span>` +
      `${i ? `<button class="tc-back">${t('tour.back')}</button>` : ''}` +
      (isLast ? '' : `<button class="tc-next${task && !done ? ' dim' : ''}">${t('tour.next')}</button>`) + '</div>';
    card.querySelector('.tc-next')?.addEventListener('click', () => go(i + 1));
    card.querySelector('.tc-skip').onclick = end;
    const b = card.querySelector('.tc-back'); if (b) b.onclick = () => go(i - 1);
    card.querySelectorAll('.tc-act').forEach((el) => { el.onclick = () => { const a = s.buttons[Number(el.dataset.k)].act; end(); ctx.act[a]?.(); }; });
    // ссылка на урок — как все ссылки на Docs (DESIGN.md): щелчок открывает вкладку Docs, с Ctrl/⌘/Shift — новую вкладку браузера
    card.querySelectorAll('.tc-links a').forEach((el) => { el.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); end(); ctx.link(links[Number(el.dataset.l)].page); }; });
    // фокус: на новом шаге — на «Далее» (или первую кнопку); при обновлении реакции — там, где был (в карточке), и
    // не отнимается у студии (ползунок температуры продолжает слушать стрелки)
    if (fresh) (card.querySelector('.tc-next') || card.querySelector('.tc-act'))?.focus({ preventScroll: true });
    else if (had) card.querySelector('.' + had)?.focus({ preventScroll: true });
    last = ''; fit();
  };

  // задание выполнено: реакция по числам после того, как студия пересчитала (живой пересчёт идёт в следующем кадре)
  let raf = 0;
  const onDone = () => {
    if (!done) ctx.track('tour_act', { n: steps[i].id, model });
    done = true;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => render(false)); });
  };

  const place = () => {
    const s = steps[i];
    for (const p of s.prep || []) { const [name, arg] = p.split(':'); ctx.prep[name]?.(arg); }
    done = false;
    off = s.done ? ctx.on(s.done, onDone) : null;
    ctx.track('tour_step', { n: s.id, model });
    render(true);
    // подготовка часто раскрывает панель или переключает вкладку, и окна ещё едут на место: подсветка идёт за ними
    cancelAnimationFrame(follow); const until = performance.now() + 900;
    const loop = () => { fit(); if (s.live || performance.now() < until) follow = requestAnimationFrame(loop); };
    follow = requestAnimationFrame(loop);
  };
  const leave = () => {
    const s = steps[i];
    off?.(); off = null; cancelAnimationFrame(raf);
    for (const p of s.leave || []) { const [name, arg] = p.split(':'); ctx.prep[name]?.(arg); }
  };
  const go = (k) => { leave(); i = k; place(); };
  // клавиши урока не должны заодно листать плеер; в поле или на ползунке стрелки остаются им
  const key = (e) => {
    const k = e.key, tg = e.target, field = tg && (tg.tagName === 'INPUT' || tg.tagName === 'SELECT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable);
    if (k === 'Enter' && tg?.type === 'range') { e.preventDefault(); if (i < steps.length - 1) go(i + 1); return; }
    if (k !== 'Escape' && k !== 'ArrowRight' && k !== 'ArrowLeft') return;
    if (k !== 'Escape' && field) return;
    e.preventDefault(); e.stopPropagation();
    if (k === 'Escape') end(); else if (k === 'ArrowRight') { if (i < steps.length - 1) go(i + 1); } else if (i) go(i - 1);
  };
  const refit = () => { last = ''; fit(); };
  let ended = false;
  const end = () => {
    if (ended) return; ended = true;
    leave(); cancelAnimationFrame(follow); shade.remove(); rings.remove(); card.remove();
    removeEventListener('keydown', key, true); removeEventListener('resize', refit);
    onEnd?.({ reached: i + 1, total: steps.length, id: steps[i].id, last: i === steps.length - 1 });
  };
  addEventListener('keydown', key, true); addEventListener('resize', refit);
  place();
  return { end };
}
