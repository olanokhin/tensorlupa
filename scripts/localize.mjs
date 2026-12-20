// Перед публикацией: делает готовые страницы на каждом языке с текстами прямо в HTML (для поисковиков и превью).
// Английский — без префикса (dist/index.html, dist/studio.html), остальные — dist/<язык>/… (dist/ru/studio.html).
// В браузере язык всё равно определяется адресом, так что страницы и без этого шага работают (локальный сервер).
//   node scripts/localize.mjs dist
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import vm from 'node:vm';
import * as LD from './jsonld.mjs';
import { ogImage } from './og/paths.mjs';

const root = new URL('..', import.meta.url).pathname;
const out = process.argv[2] || 'dist';
const ctx = { window: {} };
for (const l of ['en', 'ru']) vm.runInNewContext(readFileSync(`${root}web/i18n/${l}.js`, 'utf8'), ctx);
vm.runInNewContext(readFileSync(`${root}web/i18n/glossary.js`, 'utf8'), ctx);   // подсказки терминов собираются из глоссария
const D = ctx.window.MQ_DICTS, LANGS = ['en', 'ru'], SITE = 'https://tensorlupa.com/';
const LOCALE = { en: 'en_US', ru: 'ru_RU' };
// страница → путь на сайте и ключи заголовка/описания
const PAGES = { 'index.html': { path: '', title: 'meta.land.title', desc: 'meta.land.desc' }, 'studio.html': { path: 'studio', title: 'meta.studio.title', desc: 'meta.studio.desc' },
  'flash.html': { path: 'flash', title: 'meta.flash.title', desc: 'meta.flash.desc' },
  'contact.html': { path: 'contact', title: 'meta.contact.title', desc: 'meta.contact.desc' },
  'support.html': { path: 'support', title: 'meta.support.title', desc: 'meta.support.desc' },
  'author.html': { path: 'author', title: 'meta.author.title', desc: 'meta.author.desc' },
  'llm-visualization-tools.html': { path: 'llm-visualization-tools', title: 'meta.tools.title', desc: 'meta.tools.desc' },
  'models/micro-qwen3.html': { path: 'models/micro-qwen3', title: 'meta.mq3.title', desc: 'meta.mq3.desc' },
  'models/micro-qwen4-umolt.html': { path: 'models/micro-qwen4-umolt', title: 'meta.mq4.title', desc: 'meta.mq4.desc' } };
// разметка schema.org (scripts/jsonld.mjs): лендинг — сайт и студия, страницы моделей — модель и «хлебные крошки»
const HOME = { en: 'TensorLupa', ru: 'TensorLupa' };
const GRAPH = {
  'author.html': (l, g) => [{ '@type': 'ProfilePage', '@id': url(l, 'author') + '#page', url: url(l, 'author'), name: g('meta.author.title'),
    inLanguage: l, mainEntity: { '@id': LD.PERSON['@id'] } }, { ...LD.PERSON, image: SITE + 'media/author.jpg', jobTitle: 'Applied AI Engineer' }],
  'llm-visualization-tools.html': (l, g) => [LD.toolsPage(l, g('meta.tools.title'), g('meta.tools.desc')), LD.PERSON,
    LD.breadcrumbs([[HOME[l], LD.pageUrl(l, '')], [g('tools.h1'), LD.pageUrl(l, 'llm-visualization-tools')]])],
  'index.html': (l, g) => [LD.website(), LD.app(g('meta.land.desc')), LD.PERSON, faqPage(l, g)],
  'models/micro-qwen3.html': (l, g) => [LD.model('micro-qwen3', l, g('meta.mq3.desc')), LD.PERSON,
    LD.breadcrumbs([[HOME[l], LD.pageUrl(l, '')], ['micro-qwen3', LD.pageUrl(l, 'models/micro-qwen3')]])],
  'models/micro-qwen4-umolt.html': (l, g) => [LD.model('micro-qwen4-umolt', l, g('meta.mq4.desc')), LD.PERSON,
    LD.breadcrumbs([[HOME[l], LD.pageUrl(l, '')], ['micro-qwen4-UMoLT', LD.pageUrl(l, 'models/micro-qwen4-umolt')]])],
};
// вопросы главной (home.faq.qN / aN): FAQPage из тех же строк, что видны на странице; [[id|слово]] → слово
function faqPage(l, g) {
  const plain = (s) => s.replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1');
  const qa = []; for (let i = 1; g(`home.faq.q${i}`); i++) qa.push([plain(g(`home.faq.q${i}`)), plain(g(`home.faq.a${i}`))]);
  const u = url(l, '');
  return { '@type': 'FAQPage', '@id': u + '#faq', url: u, inLanguage: l,
    mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
}
// Impressum и Datenschutz сюда не входят: это статичные страницы на немецком и английском, без русской версии

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => esc(s).replace(/"/g, '&quot;');
const url = (l, path) => SITE + (l === 'en' ? '' : l + '/') + path;
// [[id|слово]] в текстах главной и страниц моделей: термин глоссария, ссылка на статью Docs (как делает страница в браузере)
const SLUG = Object.fromEntries(ctx.window.MQ_GLOSSARY.terms.filter((x) => x.slug).map((x) => [x.id, x.slug]));
const terms = (s, l) => s.replace(/\[\[(\w+)\|([^\]]+)\]\]/g, (m, id, w) =>
  SLUG[id] ? `<a class="term" data-term="${id}" href="/${l === 'en' ? '' : l + '/'}docs/glossary/${SLUG[id]}/">${w}</a>` : w);

for (const [file, page] of Object.entries(PAGES)) {
  const src = readFileSync(`${root}web/${file}`, 'utf8');
  for (const l of LANGS) {
    const g = (k) => { const v = D[l][k] ?? D.en[k]; return typeof v === 'string' ? v : null; };
    let html = src, n = 0;
    html = html.replace(/(<([a-z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)(<\/\2>)/g, (m, open, tag, key, close) => {
      const v = g(key); if (v == null) return m; n++; return open + terms(esc(v), l) + close;
    });
    for (const [data, name] of [['data-i18n-title', 'title'], ['data-i18n-ph', 'placeholder'], ['data-i18n-label', 'data-label'], ['data-i18n-alt', 'alt']]) {
      html = html.replace(new RegExp(`<[a-z0-9]+\\b[^>]*\\s${data}="([^"]+)"[^>]*>`, 'g'), (m, key) => {
        const v = g(key); if (v == null || new RegExp(`\\s${name}=`).test(m)) return m;
        n++; return m.replace(`${data}="${key}"`, `${data}="${key}" ${name}="${attr(v)}"`);
      });
    }
    const pre = l === 'en' ? '' : l + '/';
    html = html.replace(/<html lang="[^"]*">/, `<html lang="${l}">`)
      .replace(/(<a\b[^>]*\shref=")(\.\/|studio|flash|contact|support|author|llm-visualization-tools|docs\/|models\/)([^"]*)("[^>]*\sdata-local)/g, (m, a, href, rest, b) => a + pre + (href === './' ? '' : href) + rest + b)
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(g(page.title))}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(g(page.desc))}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${attr(g(page.title))}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${attr(g(page.desc))}">`)
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url(l, page.path)}">\n` +
        LANGS.map((x) => `<link rel="alternate" hreflang="${x}" href="${url(x, page.path)}">`).join('\n') +
        `\n<link rel="alternate" hreflang="x-default" href="${url('en', page.path)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url(l, page.path)}">\n<meta property="og:locale" content="${LOCALE[l]}">`);
    // своя карточка для ссылки у каждой страницы и языка (scripts/og/cards.mjs)
    html = html.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${ogImage(l, page.path)}">`)
      .replace(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${attr(g(page.title))}">`);
    html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, '');
    if (GRAPH[file]) html = html.replace('</head>', LD.script(GRAPH[file](l, g)) + '\n</head>');
    const dir = l === 'en' ? out : `${out}/${l}`;
    mkdirSync(dirname(`${dir}/${file}`), { recursive: true });   // models/… лежит в подпапке
    writeFileSync(`${dir}/${file}`, html);
    console.log(`${dir}/${file}: ${n} текстов`);
  }
}
