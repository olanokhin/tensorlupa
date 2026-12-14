// The look of a share card (1200×630): the style of web/media/og.png (scripts/og/og.js), one page per card.
// Kinds: choice (the model's candidates, as on the landing card), spec (a model at a glance), list (/flash),
// plain (a headline only), docs (an article: section, title, its one-sentence definition).
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const br = (s) => esc(s).replace(/\n/g, '<br>');

const CSS = `
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; background: #17191d; color: #f1f2f4;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, sans-serif;
    background-image: radial-gradient(rgba(255,255,255,0.055) 1px, transparent 1.2px); background-size: 22px 22px; }
  .left { position: absolute; left: 72px; top: 72px; bottom: 64px; width: 500px; display: flex; flex-direction: column; }
  .wide .left { width: 1056px; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 28px; font-weight: 650; letter-spacing: -0.01em; }
  .brand img { width: 44px; height: 44px; }
  .kicker { margin-top: 34px; font: 600 19px ui-monospace, SFMono-Regular, Menlo, monospace; color: #f2b33d; letter-spacing: 0.06em; text-transform: uppercase; }
  h1, .sub { flex-shrink: 0; }
  h1 { margin-top: 26px; font-size: 64px; line-height: 1.05; font-weight: 700; letter-spacing: -0.03em; overflow: hidden; }
  .nokicker h1 { margin-top: 38px; }
  .sub { margin-top: 26px; font-size: 25px; line-height: 1.42; color: #b4b9c2; overflow: hidden; }
  .k-docs .sub { font-size: 30px; color: #c9cdd4; padding-left: 24px; border-left: 4px solid #9a7fd6; }
  .url { margin-top: auto; font: 600 21px ui-monospace, SFMono-Regular, Menlo, monospace; color: #f2b33d; }
  .panel { position: absolute; left: 608px; top: 50%; transform: translateY(-50%); width: 520px; padding: 30px 32px 28px; border-radius: 24px;
    background: #24262b; box-shadow: 0 0 0 1px rgba(255,255,255,0.13), 0 30px 60px rgba(0,0,0,0.35); }
  .lab { font-size: 16px; color: #8a909a; }
  .line { margin-top: 16px; font: 26px/1.7 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: pre-wrap; }
  .line b { font-weight: 500; background: #e9a93a; color: #1b1c1f; border-radius: 6px; padding: 2px 6px; }
  .line i { font-style: normal; color: #8a909a; }
  .rows { margin-top: 20px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.09); }
  .row { display: grid; grid-template-columns: 112px 1fr 64px; align-items: center; height: 34px; font: 22px ui-monospace, SFMono-Regular, Menlo, monospace; color: #c9cdd4; }
  .row .t { height: 8px; border-radius: 4px; background: rgba(255,255,255,0.07); overflow: hidden; }
  .row .t span { display: block; height: 100%; border-radius: 4px; background: #9a7fd6; }
  .row .p { text-align: right; color: #b4b9c2; }
  .row.on, .row.on .p { color: #f2b33d; } .row.on .t span { background: #f2b33d; }
  .spec { margin-top: 14px; }
  .spec div { display: grid; grid-template-columns: 150px 1fr; gap: 16px; padding: 12px 0; border-top: 1px solid rgba(255,255,255,0.09); font-size: 20px; line-height: 1.35; }
  .spec div:first-child { border-top: 0; }
  .spec dt { color: #8a909a; } .spec dd { color: #f1f2f4; font-weight: 550; }
  .item { padding: 16px 0; border-top: 1px solid rgba(255,255,255,0.09); }
  .item:first-of-type { border-top: 0; }
  .item .n { font: 600 24px ui-monospace, SFMono-Regular, Menlo, monospace; color: #f2b33d; }
  .item .s { margin-left: 10px; font-size: 18px; color: #8a909a; }
  .item .w { margin-top: 6px; font-size: 19px; line-height: 1.4; color: #c9cdd4; }
  .foot { margin-top: 10px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.09); font-size: 16px; color: #8a909a; }
  .mark { position: absolute; right: 120px; top: 50%; transform: translateY(-50%); width: 300px; height: 300px; opacity: 0.95; }
`;

function panel(c) {
  if (c.kind === 'choice') return `<div class="panel"><div class="lab">${esc(c.label)}</div>
    <div class="line">${esc(c.line[0])}<b>${esc(c.line[1])}</b><i>${esc(c.line[2])}</i></div>
    <div class="rows">${c.rows.map(([w, p, on]) => `<div class="row${on ? ' on' : ''}"><span>·${esc(w)}</span><span class="t"><span style="width:${p}%"></span></span><span class="p">${p}%</span></div>`).join('')}</div></div>`;
  if (c.kind === 'spec') return `<div class="panel"><div class="lab">${esc(c.label)}</div>
    <dl class="spec">${c.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`;
  if (c.kind === 'list') return `<div class="panel"><div class="lab">${esc(c.label)}</div>
    ${c.rows.map(([n, s, w]) => `<div class="item"><span class="n">${esc(n)}</span><span class="s">${esc(s)}</span><div class="w">${esc(w)}</div></div>`).join('')}
    <div class="foot">${esc(c.foot)}</div></div>`;
  return '';
}

// h1 and .sub shrink until the column fits (fit() runs in the page before the screenshot)
export function cardHtml(c, logo) {
  const wide = c.kind === 'docs';
  return `<!doctype html><html lang="${c.lang}"><head><meta charset="utf-8"><style>${CSS}</style></head>
  <body class="${wide ? 'wide ' : ''}k-${c.kind}${c.kicker ? '' : ' nokicker'}">
    <div class="left">
      <div class="brand"><img src="${logo}" alt="">${esc(c.brand)}</div>
      ${c.kicker ? `<div class="kicker">${esc(c.kicker)}</div>` : ''}
      <h1 data-min="44">${esc(c.title)}</h1>
      ${c.sub ? `<p class="sub" data-min="20">${br(c.sub)}</p>` : ''}
      <p class="url">${esc(c.url)}</p>
    </div>
    ${panel(c)}
    ${c.kind === 'plain' ? `<img class="mark" src="${logo}" alt="">` : ''}
  </body></html>`;
}

// runs in the page: shrink the text, then the title, until the address below has room; returns what it could not fit
export function fit() {
  const col = document.querySelector('.left'), url = col.querySelector('.url');
  const last = () => col.querySelector('.sub') || col.querySelector('h1');
  const over = () => url.getBoundingClientRect().top < last().getBoundingClientRect().bottom + 28
    || [...col.querySelectorAll('h1, .sub')].some((e) => e.scrollWidth > e.clientWidth + 1);   // a long word, as «микроконтроллере»
  for (const sel of ['.sub', 'h1']) {   // the text gives way first, down to its minimum, then the title
    const e = col.querySelector(sel); if (!e) continue;
    let size = parseFloat(getComputedStyle(e).fontSize);
    while (over() && size > +e.dataset.min) { size -= 1; e.style.fontSize = size + 'px'; }
  }
  return over() ? 'text does not fit' : '';
}
