// Docs head, page by page: schema.org JSON-LD (the same graph and @id as the landing, scripts/jsonld.mjs),
// a title without the site name twice, og:locale as en_US / ru_RU, and the size and alt of the shared og:image.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import * as LD from '../../scripts/jsonld.mjs';

const LOCALE: Record<string, string> = { en: 'en_US', ru: 'ru_RU' };
const T = {
  en: { docs: 'Docs', set: 'TensorLupa glossary', alt: 'TensorLupa: a sentence written by the model, with the candidates it chose between' },
  ru: { docs: 'Документация', set: 'Словарь TensorLupa', alt: 'TensorLupa: предложение, написанное моделью, и варианты, из которых она выбирала' },
};

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const { entry, siteTitle, head, lastUpdated } = route;
  const lang = route.lang === 'ru' ? 'ru' : 'en';
  const t = T[lang];
  const d = entry.data;

  const title = head.find((h) => h.tag === 'title');
  if (title && d.title === siteTitle) title.content = siteTitle;   // «TensorLupa Docs | TensorLupa Docs» on /docs/
  for (const h of head) if (h.tag === 'meta' && h.attrs?.property === 'og:locale') h.attrs.content = LOCALE[lang];
  head.push(
    { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
    { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
    { tag: 'meta', attrs: { property: 'og:image:alt', content: t.alt } },
  );

  // entry.id: docs/glossary/attention, ru/docs/glossary/attention, docs (the index)
  const path = entry.id.replace(/^ru\//, '').replace(/\/?$/, '/');   // docs/glossary/attention/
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
  else if (path.startsWith('docs/glossary/')) page = {
    '@type': 'TechArticle', ...common, headline: d.title,
    about: { '@type': 'DefinedTerm', '@id': url + '#term', name: d.title, description: d.description, url, inDefinedTermSet: { '@id': set['@id'] } },
  };
  else {
    const model = LD.DOCS_MODEL[path];
    page = { '@type': 'TechArticle', ...common, headline: d.title, ...(model ? { about: { '@id': LD.ID.model(model), name: LD.MODELS[model].name } } : {}) };
  }

  const nodes = [page, LD.breadcrumbs(crumbs), LD.website(), LD.PERSON];
  if (path.startsWith('docs/glossary/') || path === 'docs/terms/') nodes.push(set);
  const json = LD.script(nodes).replace(/^<script[^>]*>|<\/script>$/g, '');
  head.push({ tag: 'script', attrs: { type: 'application/ld+json' }, content: json });
});
