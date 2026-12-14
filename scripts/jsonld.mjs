// Structured data (schema.org JSON-LD) of the site: one graph with fixed @id for the author, the site, the studio and
// both models, so search engines and AI assistants can tell they are one person and one project.
// Used by scripts/localize.mjs (landing, model pages, the tools comparison) and docsite/src/starlightRouteData.ts (Docs).
// The author is described in full on olanokhin.com; here only a reference with the same @id.

export const SITE = 'https://tensorlupa.com';
export const ID = {
  person: 'https://olanokhin.com/#person',
  website: `${SITE}/#website`,
  app: `${SITE}/#app`,
  model: (id) => `${SITE}/models/${id}#model`,
};

export const PERSON = {
  '@type': 'Person', '@id': ID.person, name: 'Alex Anokhin', url: 'https://olanokhin.com/',
  alternateName: ['Alexandr Anokhin', 'Александр Анохин'],
  sameAs: ['https://github.com/olanokhin', 'https://www.linkedin.com/in/olanokhin/', 'https://huggingface.co/olanokhin'],
};

const LICENSE = 'https://www.apache.org/licenses/LICENSE-2.0';
const DATASETS = ['https://huggingface.co/datasets/roneneldan/TinyStories', 'https://huggingface.co/datasets/roneneldan/TinyStoriesInstruct'];

// the home of each model is /models/<id>; Docs has its card and the story of how it was made
export const MODELS = {
  'micro-qwen3': {
    name: 'micro-qwen3', repo: 'https://github.com/olanokhin/micro-qwen3-esp32', hf: 'https://huggingface.co/olanokhin/micro-qwen3',
    languages: ['C', 'Python'], docs: ['docs/model/micro-qwen3/', 'docs/model/how-it-was-made/', 'docs/model/next-token/'],
  },
  'micro-qwen4-umolt': {
    name: 'micro-qwen4-UMoLT', repo: 'https://github.com/olanokhin/micro-qwen4-umolt', hf: 'https://huggingface.co/olanokhin/micro-qwen4-umolt',
    languages: ['Python', 'C'], docs: ['docs/model/micro-qwen4-umolt/', 'docs/model/how-micro-qwen4-was-made/'],
  },
};
// which model a Docs page of the models section is about
export const DOCS_MODEL = Object.fromEntries(Object.entries(MODELS).flatMap(([id, m]) => m.docs.map((d) => [d, id])));

export const pageUrl = (lang, path) => `${SITE}/${lang === 'en' ? '' : lang + '/'}${path}`;
const ref = (id) => ({ '@id': id });

export const website = () => ({
  '@type': 'WebSite', '@id': ID.website, name: 'TensorLupa', url: `${SITE}/`, inLanguage: ['en', 'ru'], publisher: ref(ID.person),
});

export function app(description) {
  return {
    '@type': 'WebApplication', '@id': ID.app, name: 'TensorLupa', url: `${SITE}/`, description,
    applicationCategory: 'EducationalApplication', operatingSystem: 'Any modern browser on a computer or a phone',
    browserRequirements: 'Requires JavaScript and WebAssembly', isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, inLanguage: ['en', 'ru'], license: LICENSE,
    image: `${SITE}/media/og.png`, screenshot: `${SITE}/media/demo-poster.jpg`,
    sameAs: ['https://github.com/olanokhin/tensorlupa'], author: ref(ID.person), isPartOf: ref(ID.website),
  };
}

export function model(id, lang, description) {
  const m = MODELS[id];
  return {
    '@type': 'SoftwareSourceCode', '@id': ID.model(id), name: m.name, description, url: pageUrl(lang, `models/${id}`),
    codeRepository: m.repo, sameAs: [m.hf], license: LICENSE, programmingLanguage: m.languages,
    runtimePlatform: ['ESP32-S3 microcontroller', 'Web browser (WebAssembly)'], isBasedOn: DATASETS,
    subjectOf: m.docs.map((d) => pageUrl(lang, d)), author: ref(ID.person), isPartOf: ref(ID.app),
  };
}

// /llm-visualization-tools: the page and the four tools it compares, in the order of its table (names and addresses only)
export const TOOLS = [
  ['TensorLupa', `${SITE}/studio`],
  ['Transformer Explainer', 'https://poloclub.github.io/transformer-explainer/'],
  ['LLM Visualization', 'https://bbycroft.net/llm'],
  ['dentro.de/ai', 'https://dentro.de/ai/visualizations/next-word-prediction/'],
];
export function toolsPage(lang, name, description) {
  const url = pageUrl(lang, 'llm-visualization-tools');
  return {
    '@type': 'WebPage', '@id': `${url}#page`, url, name, description, inLanguage: lang, dateModified: '2026-12-14',
    author: ref(ID.person), isPartOf: ref(ID.website), about: ref(ID.app),
    mainEntity: { '@type': 'ItemList', itemListElement: TOOLS.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, url: u })) },
  };
}

export const breadcrumbs = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});

// a <script> block; "<" is escaped so that a text with "</script>" cannot close the tag
export const script = (nodes) => '<script type="application/ld+json">' +
  JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }, null, 1).replace(/</g, '\\u003c') + '</script>';
