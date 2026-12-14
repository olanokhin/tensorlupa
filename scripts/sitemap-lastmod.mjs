// <lastmod> in the Docs sitemap that Astro builds: the date of the last commit of each page's source file.
// Only Docs: there one .md/.mdx file is the whole text of the page. The landing, the studio and the model pages
// take their texts from shared dictionaries (web/i18n), so a date from git would not say when that page changed.
//   node scripts/sitemap-lastmod.mjs docsite/dist/sitemap-0.xml
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const file = process.argv[2];
const SRC = `${ROOT}docsite/src/content/docs/`;
let xml = readFileSync(file, 'utf8'), set = 0, missing = [];

xml = xml.replace(/<url><loc>https:\/\/tensorlupa\.com\/([^<]*)<\/loc>(?!<lastmod>)/g, (m, path) => {
  const base = path.replace(/\/$/, '');   // docs/glossary/attention, ru/docs, docs
  const src = [`${base}.mdx`, `${base}.md`, `${base}/index.mdx`, `${base}/index.md`].map((f) => SRC + f).find(existsSync);
  if (!src) { missing.push(path); return m; }
  const day = execFileSync('git', ['log', '-1', '--format=%cs', '--', src], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!day) { missing.push(path); return m; }
  set++;
  return `${m}<lastmod>${day}</lastmod>`;
});
writeFileSync(file, xml);
if (missing.length) { console.error(`sitemap-lastmod: no source or no commit for ${missing.join(', ')}`); process.exit(1); }
console.log(`sitemap-lastmod: ${set} pages dated`);
