// The site bundle before it goes out: every page, Docs, both engines, every model file the studio names (with the
// sha256 of models.json for the weights that are not in git), the firmware of /flash. Nothing that must not ship
// (notes, tests, half-downloaded files), and no file above the 25 MiB limit of a Cloudflare static asset.
//   node scripts/check-dist.mjs dist
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = process.argv[2] || join(ROOT, 'dist');
const errs = [];
const has = (f) => existsSync(join(DIST, f)) && statSync(join(DIST, f)).size > 0;
const need = (f, why) => { if (!has(f)) errs.push(`missing ${f}${why ? ` (${why})` : ''}`); };

for (const f of ['index.html', 'studio.html', 'flash.html', '404.html', 'ru/index.html', 'ru/studio.html',
  'impressum.html', 'datenschutz.html', 'contact.html', 'ru/contact.html', 'contact.js', 'track.js', 'nav.js', 'support.html', 'ru/support.html', 'author.html', 'ru/author.html', 'media/author.jpg',
  'llm-visualization-tools.html', 'ru/llm-visualization-tools.html',
  'models/micro-qwen3.html', 'ru/models/micro-qwen3.html', 'models/micro-qwen4-umolt.html', 'ru/models/micro-qwen4-umolt.html',
  'docs/index.html', 'ru/docs/index.html', 'docs/pages.json', 'favicon.svg', 'robots.txt', 'sitemap.xml']) need(f, 'page');

// _redirects (Cloudflare static assets): every target is a page in dist/, and no source is still a page there
need('_redirects', 'redirects');
if (has('_redirects')) for (const line of readFileSync(join(DIST, '_redirects'), 'utf8').split('\n')) {
  const [from, to] = line.trim().split(/\s+/);
  if (!from || from.startsWith('#')) continue;
  const page = (p) => [p.replace(/\/$/, '') + '.html', p.replace(/\/?$/, '/index.html')].map((f) => f.replace(/^\//, ''));
  if (!page(to).some(has)) errs.push(`_redirects: ${from} goes to ${to}, which is not in dist`);
  if (page(from).some(has)) errs.push(`_redirects: ${from} is still a page in dist`);
}

for (const f of ['engine/engine.js', 'engine/engine4.js', 'engine/mqviz.js', 'engine/mq4viz.js']) need(f, 'engine');
for (const f of ['engine/mqviz.wasm', 'engine/mq4viz.wasm']) {
  need(f, 'engine');
  if (has(f) && readFileSync(join(DIST, f)).subarray(0, 4).toString('latin1') !== '\0asm') errs.push(`${f} is not WebAssembly`);
}

// every file web/core.js names for a model (weights, expert habits), and the corpus table of the repetition penalty
const core = readFileSync(join(ROOT, 'web/core.js'), 'utf8');
const named = [...core.matchAll(/\b(?:file|habits): '([^']+)'/g)].map((m) => m[1]);
if (!named.length) errs.push('web/core.js names no model file');
for (const f of named) need(f, 'web/core.js');
need('corpus-4grams.bin', 'repetition penalty');

const sha = (f) => createHash('sha256').update(readFileSync(join(DIST, f))).digest('hex');
for (const m of JSON.parse(readFileSync(join(ROOT, 'models.json'), 'utf8')).models) {
  if (!named.includes(m.file)) errs.push(`models.json: ${m.file} is not named in web/core.js`);
  if (has(m.file) && sha(m.file) !== m.sha256) errs.push(`${m.file}: sha256 differs from models.json`);
}

// the firmware that /flash offers
for (const mf of ['firmware/manifest.json', 'firmware/manifest-q4.json']) {   // micro-qwen3 и micro-qwen4-UMoLT
  if (has(mf)) {
    const man = JSON.parse(readFileSync(join(DIST, mf), 'utf8'));
    for (const b of man.builds) for (const p of b.parts) need(`firmware/${p.path}`, mf);
  } else need(mf, '/flash');
}

// schema.org JSON-LD: every block parses, and the pages that must carry it do (scripts/jsonld.mjs)
const ldPages = [], htmlFiles = [];
for (const f of ['index.html', 'ru/index.html', 'models/micro-qwen3.html', 'ru/models/micro-qwen4-umolt.html', 'docs/index.html', 'ru/docs/glossary/attention/index.html']) {
  if (has(f) && !readFileSync(join(DIST, f), 'utf8').includes('application/ld+json')) errs.push(`${f}: no JSON-LD`);
}
(function walkLd(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { walkLd(p); continue; }
    if (!e.name.endsWith('.html')) continue;
    htmlFiles.push(p);
    for (const m of readFileSync(p, 'utf8').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(m[1]); ldPages.push(p); } catch (err) { errs.push(`${relative(DIST, p)}: JSON-LD does not parse (${err.message})`); }
    }
  }
})(DIST);

// share cards (scripts/og/cards.mjs): each one exists, is 1200×630 and was drawn from the current text; every page's
// og:image is a file of the bundle
const { allCards, cardHash } = await import('./og/texts.mjs');
const ogMan = has('media/og/manifest.json') ? JSON.parse(readFileSync(join(DIST, 'media/og/manifest.json'), 'utf8')) : {};
let stale = 0;
for (const c of allCards()) {
  if (!has(c.file)) { errs.push(`missing ${c.file} (node scripts/og/cards.mjs)`); continue; }
  const png = readFileSync(join(DIST, c.file));
  if (png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630) errs.push(`${c.file} is not 1200×630`);
  if (ogMan[c.file] !== cardHash(c)) stale++;
}
if (stale) errs.push(`${stale} share cards are older than their text: node scripts/og/cards.mjs, then commit web/media/og`);
for (const p of htmlFiles) {
  const m = readFileSync(p, 'utf8').match(/<meta property="og:image" content="https:\/\/tensorlupa\.com\/([^"]+)"/);
  if (m && !has(m[1])) errs.push(`${relative(DIST, p)}: og:image ${m[1]} is not in the bundle`);
}

let files = 0, bytes = 0;
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name), r = relative(DIST, p);
    if (e.isDirectory()) { walk(p); continue; }
    const n = statSync(p).size; files++; bytes += n;
    if (n > 25 * 1024 * 1024) errs.push(`${r}: ${(n / 1048576).toFixed(1)} MiB, above the 25 MiB asset limit`);
    if (/(^|\/)\./.test(r) || /\.(md|part)$/.test(r) || /(^|\/)engine\/test_/.test(r)) errs.push(`${r} must not ship`);
  }
})(DIST);

if (errs.length) { for (const e of errs) console.error('dist: ' + e); console.error(`dist: ${errs.length} problems, stopped`); process.exit(1); }
console.log(`dist: ${files} files, ${(bytes / 1e6).toFixed(1)} MB, complete (${named.length} model files, weights checked by sha256; JSON-LD on ${ldPages.length} pages)`);
