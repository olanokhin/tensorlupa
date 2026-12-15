// Docs head, page by page: schema.org JSON-LD (the same graph and @id as the landing, scripts/jsonld.mjs),
// a title without the site name twice, og:locale as en_US / ru_RU, and the page's own share card.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import * as LD from '../../scripts/jsonld.mjs';
import { ogImage } from '../../scripts/og/paths.mjs';
import { TERM_SAMEAS } from '../../scripts/term-sameas.mjs';

const LOCALE: Record<string, string> = { en: 'en_US', ru: 'ru_RU' };
const T = {
  en: { docs: 'Docs', set: 'TensorLupa glossary' },
  ru: { docs: 'Документация', set: 'Словарь TensorLupa' },
};

// пары [вопрос, ответ] из раздела вопросов в исходном тексте страницы; разметка markdown снята, ссылки остаются словами
function faq(body?: string): [string, string][] {
  const sec = (body || '').split(/^## /m).find((s) => /^(Questions|Вопросы)\s*\n/.test(s));
  if (!sec) return [];
  const plain = (s: string) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
  return sec.split(/\n\s*\n/).slice(1).map((p) => p.trim().match(/^\*\*([^*]+\?)\*\*\s+([\s\S]+)$/))
    .filter((m): m is RegExpMatchArray => !!m).map((m) => [plain(m[1]), plain(m[2])]);
}

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const { entry, siteTitle, head, lastUpdated } = route;
  const lang = route.lang === 'ru' ? 'ru' : 'en';
  const t = T[lang];
  const d = entry.data;

  const title = head.find((h) => h.tag === 'title');
  if (title && d.title === siteTitle) title.content = siteTitle;   // «TensorLupa Docs | TensorLupa Docs» on /docs/
  for (const h of head) if (h.tag === 'meta' && h.attrs?.property === 'og:locale') h.attrs.content = LOCALE[lang];
  // entry.id: docs/glossary/attention, ru/docs/glossary/attention, docs (the index)
  const path = entry.id.replace(/^ru\//, '').replace(/\/?$/, '/');   // docs/glossary/attention/

  // the page's own share card (scripts/og/cards.mjs): its title and one-sentence definition
  for (const h of head) if (h.tag === 'meta' && h.attrs?.property === 'og:image') h.attrs.content = ogImage(lang, path);
  head.push(
    { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
    { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
    { tag: 'meta', attrs: { property: 'og:image:alt', content: d.title } },
  );
  const url = LD.pageUrl(lang, path);
  const crumbs: [string, string][] = [['TensorLupa', LD.pageUrl(lang, '')], [t.docs, LD.pageUrl(lang, 'docs/')]];
  if (path !== 'docs/') crumbs.push([d.title, url]);
  const set = { '@type': 'DefinedTermSet', '@id': LD.pageUrl(lang, 'docs/terms/') + '#set', name: t.set, url: LD.pageUrl(lang, 'docs/terms/') };
  const common = {
    '@id': url + '#page', url, name: d.title, description: d.description, inLanguage: lang,
    isPartOf: { '@id': LD.ID.website }, author: { '@id': LD.ID.person }, publisher: { '@id': LD.ID.person },
    ...(lastUpdated ? { dateModified: lastUpdated.toISOString().slice(0, 10) } : {}),
  };

  let page: Record<string, unknown>;
  if (path === 'docs/') page = { '@type': 'CollectionPage', ...common, about: { '@id': LD.ID.app } };
  else if (path === 'docs/terms/') page = { '@type': 'CollectionPage', ...common, mainEntity: { '@id': set['@id'] } };
  else if (path.startsWith('docs/glossary/')) {
    // the same concept on Wikidata and Wikipedia, exact matches only (scripts/term-sameas.mjs)
    const same = TERM_SAMEAS[path.slice('docs/glossary/'.length, -1)];
    page = {
      '@type': 'TechArticle', ...common, headline: d.title,
      about: { '@type': 'DefinedTerm', '@id': url + '#term', name: d.title, description: d.description, url, inDefinedTermSet: { '@id': set['@id'] },
        ...(same ? { sameAs: same } : {}) },
    };
  }
  else {
    const model = LD.DOCS_MODEL[path];
    page = { '@type': 'TechArticle', ...common, headline: d.title, ...(model ? { about: { '@id': LD.ID.model(model), name: LD.MODELS[model].name } } : {}) };
  }

  const nodes = [page, LD.breadcrumbs(crumbs), LD.website(), LD.PERSON];
  // раздел «## Questions» / «## Вопросы» страницы (абзацы «**Вопрос?** Ответ.») — ещё и FAQPage: тот же текст, что виден
  // запись студии в статье (<figure class="doc-video"><video … data-upload data-duration><figcaption>) — VideoObject
  // Google (Search Console, 2026-12-15): uploadDate — дата и время с часовым поясом; в статье пишут только дату
  // (data-upload="2026-12-14"), время ставится полдень, UTC+1
  const uploadDate = (v: string) => /T/.test(v) ? v : `${v}T12:00:00+01:00`;
  const vm = (entry.body || '').match(/<video\s[^>]*src="([^"]+)"[^>]*poster="([^"]+)"[^>]*data-upload="([^"]+)"[^>]*data-duration="([^"]+)"[^>]*><\/video><figcaption>([^<]+)<\/figcaption>/);
  if (vm) {
    const abs = (u: string) => new URL(u, url).href;
    nodes.push({ '@type': 'VideoObject', '@id': url + '#video', name: d.title, description: vm[5], thumbnailUrl: abs(vm[2]),
      contentUrl: abs(vm[1]), uploadDate: uploadDate(vm[3]), duration: vm[4], inLanguage: lang, isPartOf: { '@id': url + '#page' } });
  }
  const qa = faq(entry.body);
  if (qa.length >= 2) nodes.push({
    '@type': 'FAQPage', '@id': url + '#faq', url, inLanguage: lang, isPartOf: { '@id': url + '#page' },
    mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  });
  if (path.startsWith('docs/glossary/') || path === 'docs/terms/') nodes.push(set);
  const json = LD.script(nodes).replace(/^<script[^>]*>|<\/script>$/g, '');
  head.push({ tag: 'script', attrs: { type: 'application/ld+json' }, content: json });
});
