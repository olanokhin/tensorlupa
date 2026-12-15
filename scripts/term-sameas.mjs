// Glossary term → the same concept on Wikidata and Wikipedia, for schema.org `sameAs` on the term page
// (docsite/src/starlightRouteData.ts). sameAs means "this is the same thing", so only exact matches go here:
// no neighbouring concept, no redirect to a section of a bigger article. A term without an exact match is left out.
// Checked through the Wikipedia and Wikidata APIs on 2026-12-15 (pageprops.wikibase_item, ru langlinks).
// Missing on purpose: attention-head, completion, fsm (constrained decoding, not the machine itself), gated-deltanet,
// grouped-query-attention, kv-cache, rope, swiglu, top-k (only sections or redirects), instruct, logit-bias,
// logit-lens, logits (Wikipedia's Logit is the log-odds function), loop-memory, max-new-tokens, min-p, prompt,
// qk-norm, repetition-penalty, residual-stream, sampling, special-tokens, temperature, token.
const W = (t) => 'https://en.wikipedia.org/wiki/' + encodeURIComponent(t.replaceAll(' ', '_')).replaceAll('%2C', ',');
const R = (t) => 'https://ru.wikipedia.org/wiki/' + encodeURIComponent(t.replaceAll(' ', '_'));
const D = (q) => 'https://www.wikidata.org/wiki/' + q;

export const TERM_SAMEAS = {
  'attention': [D('Q103701642'), W('Attention (machine learning)')],
  'context-window': [D('Q125619872'), W('Context window')],
  'entropy': [D('Q204570'), W('Entropy (information theory)'), R('Информационная энтропия')],
  'language-model': [D('Q115305900'), W('Large language model'), R('Большая языковая модель')],
  'mixture-of-experts': [D('Q30688561'), W('Mixture of experts')],
  'mlp': [D('Q2991667'), W('Multilayer perceptron'), R('Многослойный перцептрон Румельхарта')],
  'ngram-layer': [D('Q117075311'), W('Word n-gram language model')],
  'rmsnorm': [D('Q134720185')],
  'seed': [D('Q1886131'), W('Random seed')],
  'transformer': [D('Q85810444'), W('Transformer (deep learning)'), R('Трансформер (модель машинного обучения)')],
};
