// IndexNow: after a deploy, tell Bing, Yandex and the other IndexNow engines which pages changed.
//   node scripts/indexnow.mjs dist            submit pages that are new or changed since the last submission
//   node scripts/indexnow.mjs dist --dry      only list them
//   node scripts/indexnow.mjs dist --seed     record the current pages as sent, send nothing (after changing what is hashed)
// The key is the name of the one web/<32 hex>.txt file (its text is the same key); engines fetch it to check
// that the site is ours. What was sent is kept in .indexnow.json (not in git): a page is sent again only when its
// content differs, so a deploy without changes sends nothing. Content is what a search engine reads as the page:
// <title>, meta description, canonical and hreflang links, JSON-LD and <main>. The header and footer are left out,
// so an edit to them (an icon, a footer link) does not resubmit the whole site.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SITE = 'https://tensorlupa.com', HOST = 'tensorlupa.com';
const root = new URL('..', import.meta.url).pathname, dist = process.argv[2] || 'dist', dry = process.argv.includes('--dry'), seed = process.argv.includes('--seed');
const keyFile = readdirSync(`${root}web`).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) { console.error('indexnow: no web/<key>.txt'); process.exit(1); }
const key = keyFile.slice(0, 32);
if (readFileSync(`${root}web/${keyFile}`, 'utf8').trim() !== key) { console.error('indexnow: the key file must hold its own name'); process.exit(1); }

const urls = new Set();
for (const f of readdirSync(dist).filter((f) => /^sitemap.*\.xml$/.test(f) && f !== 'sitemap-index.xml'))
  for (const m of readFileSync(`${dist}/${f}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) urls.add(m[1]);
const fileOf = (u) => { const p = u.slice(SITE.length) || '/'; return `${dist}${p.endsWith('/') ? p + 'index.html' : p + '.html'}`; };

const content = (html) => {
  const main = html.match(/<main[\s>][\s\S]*<\/main>/);
  if (!main) return null;
  const head = [...html.matchAll(/<title>[\s\S]*?<\/title>|<meta name="description"[^>]*>|<link rel="(?:canonical|alternate)"[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/g)].map((m) => m[0]);
  // Docs (Starlight) keeps its page footer inside <main>: leave it out like the site footer
  return head.join('\n') + '\n' + main[0].replace(/<footer[\s>][\s\S]*?<\/footer>/g, '');
};

const stateFile = `${root}.indexnow.json`, state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};
const next = {}, changed = [];
for (const u of urls) {
  const f = fileOf(u);
  if (!existsSync(f)) { console.error(`indexnow: ${u} is in a sitemap, but ${f} is missing`); process.exit(1); }
  const c = content(readFileSync(f, 'utf8'));
  if (c === null) { console.error(`indexnow: ${f} has no <main>`); process.exit(1); }
  next[u] = createHash('sha256').update(c).digest('hex').slice(0, 16);
  if (state[u] !== next[u]) changed.push(u);
}
console.log(`indexnow: ${changed.length} of ${urls.size} pages new or changed`);
if (seed) { writeFileSync(stateFile, JSON.stringify(next, null, 1)); console.log('indexnow: recorded as sent, nothing sent'); process.exit(0); }
if (dry || !changed.length) { if (dry) console.log(changed.join('\n')); process.exit(0); }

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key, keyLocation: `${SITE}/${keyFile}`, urlList: changed }),
});
// 200 and 202 are both "accepted"; anything else is reported, but the deploy itself already happened
if (res.status === 200 || res.status === 202) { writeFileSync(stateFile, JSON.stringify({ ...state, ...next }, null, 1)); console.log(`indexnow: sent, ${res.status}`); }
else console.error(`indexnow: ${res.status} ${await res.text()}`);
