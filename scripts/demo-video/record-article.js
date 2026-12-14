// Видео к статье «How a language model works» (docs/how-a-language-model-works): тот же приём, что record.js
// (подменённые часы, кадр на каждую 1/30 секунды, свой курсор), но один шаг истории про Лили.
// Сценарий (Лаб, окно 1440×900, шаг «One day,» → « she», температура 1, как в таблицах статьи):
//   1. пауза на шаге: Logits показывает she 73%, Lily 19%;
//   2. голова 4 слоя 3 во «Внимании»: наведение и щелчок, история красится её весами (Lily 81%);
//   3. ползунок temperature: 1 → 1.5 → 0.6 → 1, вероятности меняются на глазах;
//   4. Play: история дописывается токен за токеном.
// Кадры f_00000.jpg, … в DIR; сборка: OUT=article-step POSTER_AT=6.5 sh scripts/demo-video/encode.sh <DIR>
async (page) => {
  const P = 'Once%20upon%20a%20time%2C%20there%20was%20a%20little%20girl%20named%20Lily.%20She%20loved%20to%20play%20outside.%20One%20day%2C';
  const URL = `http://127.0.0.1:8791/studio?p=${P}&seed=1&t=1&s=21&q=8&mode=lab`;
  const DIR = globalThis.FRAMES_DIR || '.playwright-mcp/article-take1', FPS = 30;
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:8791/');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('mq.tour.seen', '1'); localStorage.setItem('mq.hint.seen', '1'); localStorage.setItem('mq.nocount', '1'); });
  await ctx.addInitScript(() => { const now = performance.now.bind(performance); window.__realNow = now; });
  await p.clock.install();
  await p.goto(URL); await p.waitForTimeout(5000);
  await p.clock.pauseAt(new Date(Date.now() + 2000));
  const clockOk = await p.evaluate(() => {
    const real = window.__realNow, fake = performance.now.bind(performance); let off = 0;
    const a = real(), b = fake(); for (let i = 0, x = 0; i < 3e6; i++) x += i;
    const ok = real() > a && fake() === b;
    performance.now = () => fake() + off;
    const e = window.__viz.engine, run = e.run.bind(e); e.run = (...args) => { const t = real(), r = run(...args); off += real() - t; return r; };
    return ok;
  });
  await p.evaluate(() => {
    const c = document.createElement('div'); c.id = 'demo-cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;z-index:99999;pointer-events:none;transform:translate(-100px,-100px)';
    c.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22"><path d="M3 2l15 7.5-6.2 1.9L9.6 18z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    let cx = -100, cy = -100, k = 1; c.style.transformOrigin = '3px 2px';
    const put = () => { c.style.transform = `translate(${cx - 3}px,${cy - 2}px) scale(${k})`; };
    addEventListener('mousemove', (e) => { cx = e.clientX; cy = e.clientY; put(); }, true);
    addEventListener('mousedown', () => { k = 0.8; put(); }, true); addEventListener('mouseup', () => { k = 1; put(); }, true);
  });
  let n = 0, mx = 720, my = 450; const t0 = Date.now();
  const tick = async (k = 1) => { for (let i = 0; i < k; i++) { await p.clock.runFor(1000 / FPS); await p.screenshot({ path: `${DIR}/f_${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 }); } };
  const wait = (ms) => tick(Math.round(ms * FPS / 1000));
  const move = async (x, y, ms = 500) => { const k = Math.max(4, Math.round(ms * FPS / 1000));
    for (let i = 1; i <= k; i++) { const u = i / k, e = u * u * (3 - 2 * u); await p.mouse.move(mx + (x - mx) * e, my + (y - my) * e); await tick(); } mx = x; my = y; };
  const center = async (sel, nth = 0) => { const b = await p.locator(sel).nth(nth).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const press = async () => { await p.mouse.down(); await tick(2); await p.mouse.up(); await tick(1); };
  const click = async (x, y, ms) => { await move(x, y, ms); await tick(3); await press(); };
  const step = () => p.evaluate(() => document.getElementById('story-sub')?.textContent || '');
  await p.mouse.move(mx, my);

  // 1. шаг «One day,»: кандидаты в Logits
  await wait(2500);
  const s1 = await step();
  // 2. голова 4 слоя 3
  const c = await p.locator('#attn-canvas').boundingBox(), ry = await p.evaluate(() => window.__viz.attn.geometry().rowY(2, 3) + 5);
  await move(c.x + 250, c.y + ry, 900); await wait(1300);
  await press(); await wait(2600);
  // 3. температура: 1 → 1.5 → 0.6 → 1
  const r = await p.locator('.ctl-slider input[type=range]').first().boundingBox(), X = (v) => r.x + 8 + (r.width - 16) * (v - 0.05) / 1.45, Y = r.y + r.height / 2;
  await move(X(1), Y, 900); await tick(3); await p.mouse.down(); await tick(2);
  await move(X(1.5), Y, 1000); await wait(1500);
  await move(X(0.6), Y, 1300); await wait(1500);
  await move(X(1), Y, 900); await p.mouse.up(); await wait(1000);
  const s2 = await step();
  // 4. Play
  await click(...await center('#t-play'), 900); await move(mx + 120, my - 160, 500); await wait(6500);

  const stat = await step();
  const temp = await p.evaluate(() => document.querySelector('.ctl-slider .ctl-v').value);
  await p.evaluate(() => localStorage.clear()); await ctx.close();
  return { frames: n, videoSeconds: n / FPS, tookSeconds: (Date.now() - t0) / 1000, temp, clockOk, s1, s2, stat, errs };
}
