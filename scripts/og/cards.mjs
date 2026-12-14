// Draws the share cards (web/media/og/<page>.<lang>.png, 1200×630) in Chrome and writes web/media/og/manifest.json
// with the hash of each card's text and template. Only cards that changed are drawn again; --all draws every card.
// The PNGs are committed like the other images; scripts/check-dist.mjs stops a deploy with a missing or stale card.
//   node scripts/og/cards.mjs [--all] [--only <key>]
// Needs playwright-core: from node_modules, or PLAYWRIGHT_CORE=/path/to/playwright-core, or the copy that the
// Playwright MCP keeps in ~/.npm/_npx. The browser is the installed Google Chrome (channel chrome).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { allCards, cardHash, OG_DIR } from './texts.mjs';
import { cardHtml, fit } from './template.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const OUT = `${ROOT}web/${OG_DIR}`;
const args = process.argv.slice(2), all = args.includes('--all'), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

async function playwright() {
  try { return await import('playwright-core'); } catch {}
  const cands = process.env.PLAYWRIGHT_CORE ? [process.env.PLAYWRIGHT_CORE] : [];
  const npx = join(homedir(), '.npm/_npx');
  if (existsSync(npx)) for (const d of readdirSync(npx)) cands.push(join(npx, d, 'node_modules/playwright-core'));
  for (const c of cands) if (existsSync(join(c, 'index.mjs'))) return import(pathToFileURL(join(c, 'index.mjs')).href);
  throw new Error('playwright-core not found: set PLAYWRIGHT_CORE=/path/to/playwright-core');
}

mkdirSync(OUT, { recursive: true });
const manPath = `${OUT}/manifest.json`;
const man = existsSync(manPath) ? JSON.parse(readFileSync(manPath, 'utf8')) : {};
const cards = allCards();
const todo = cards.filter((c) => (only ? c.key === only : all || man[c.file] !== cardHash(c) || !existsSync(`${ROOT}web/${c.file}`)));
const logo = 'data:image/svg+xml;base64,' + readFileSync(`${ROOT}web/media/logo.svg`).toString('base64');

if (todo.length) {
  const { chromium } = await playwright();
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const bad = [];
  for (const c of todo) {
    await page.setContent(cardHtml(c, logo), { waitUntil: 'load' });
    const err = await page.evaluate(fit);
    if (err) bad.push(`${c.file}: ${err}`);
    await page.screenshot({ path: `${ROOT}web/${c.file}`, type: 'png' });
    man[c.file] = cardHash(c);
  }
  await browser.close();
  if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
}
// cards of pages that are gone
const live = new Set(cards.map((c) => c.file));
for (const f of Object.keys(man)) if (!live.has(f)) { delete man[f]; if (existsSync(`${ROOT}web/${f}`)) unlinkSync(`${ROOT}web/${f}`); }
writeFileSync(manPath, JSON.stringify(Object.fromEntries(Object.entries(man).sort()), null, 1) + '\n');
console.log(`og cards: ${todo.length} drawn, ${cards.length} in all`);
