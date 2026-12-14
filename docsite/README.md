# TensorLupa Docs

Astro + Starlight. English pages live in `src/content/docs/docs/`, Russian in `src/content/docs/ru/docs/`;
on the site they are `/docs/…` and `/ru/docs/…`. Build: `./node_modules/.bin/astro build` (the deploy script
does it and copies the result next to the landing and the studio).

## Glossary addresses

Every term has one fixed address, `/docs/glossary/<slug>/`. Link to a term every time it is mentioned, even if
its page is not written yet: `scripts/pending-links.mjs` turns links to missing pages into plain text after the
build, and they become links by themselves once the page exists.

| Section | Slugs |
| --- | --- |
| Basics (in this order) | `language-model`, `token`, `prompt`, `special-tokens`, `completion`, `instruct`, `transformer`, `residual-stream`, `attention`, `mlp`, `logits`, `sampling` |
| Settings and inspector | `temperature`, `top-k`, `seed`, `max-new-tokens`, `repetition-penalty`, `logit-bias`, `fsm`, `entropy`, `logit-lens`, `attention-head` |

A new page also goes into the sidebar in `astro.config.mjs`, and into `DOCS` in `web/editor.js` so the studio
tooltip for that term gets a "Read more in Docs" link.

## Sources

Cite only from `REFERENCES.md` (every link there was checked); each page ends with a `## References` list.

## Page outline: every page is a short lesson

A page is read in layers, like a news story: the meaning first, then a little more, then everything. A reader who
clicked a term in the studio gets the answer in five seconds; one who keeps scrolling gets the whole lesson. Search
engines and AI assistants quote the first lines, so the answer always comes first. The same sections later become
the scenes of a video recorded in the studio, with the page text as the voice-over.

**Before writing: a query card** in the SEO notes, kept outside this repo:
the main query with its volume (Google Keyword Planner, Yandex Wordstat), 3 to 6 questions people ask about it
(Google "People also ask", search suggestions, Wordstat) with volumes, and who ranks now. One query has one
owner page (see "Where a page goes" in `web/DESIGN.md`).

| # | Section | What goes in | Why |
|---|---|---|---|
| 1 | Title | `title`: the term as people search it ("Language model (LLM)"). `head` title: the main query and our hook ("What is an LLM? Shown on a real one"). `description`: the answer plus what only we show | search result |
| 2 | One sentence | `<OneSentence id="…" />`: the studio tooltip from `web/i18n/glossary.js`, never typed by hand | studio, snippet, AI answer |
| 3 | Lead | one short paragraph that answers the main query in plain words, if the one sentence does not already | AI answer |
| 4 | How it works | 2 to 4 short paragraphs, plain words; each term links to its page on first use | scene 1 |
| 5 | A real step | real numbers from micro-qwen3 or micro-qwen4-UMoLT: what nobody else can show | scene 2, citations |
| 6 | Where it is in the studio | screenshot or video, then `## Try it` with a link that opens the studio at that step | scene 3 |
| 7 | In our models | the numbers of micro-qwen3 and micro-qwen4-UMoLT | facts |
| 8 | A bit of history | 2 or 3 sentences: who, when, link to the paper | scene 4, sources |
| 9 | `## Questions` | 3 to 6 questions in the exact wording people search, from the query card. Each answer is one paragraph whose first sentence stands alone. The section becomes FAQPage JSON-LD by itself (at least 2 questions, `**Question?** Answer.`) | AI answers, "People also ask" |
| 10 | Next | the next lesson, so pages read as a chain | internal links, next video |
| 11 | `## References` | primary sources | trust |

Rules for the text: every section opens with its answer, so it can be read on its own; numbers come with units and
where they were measured; no em dashes; terms as in `web/i18n/glossary.js`.

## Languages

English first. A Russian page is the same slug under `src/content/docs/ru/docs/`; until it exists, Starlight
shows the English text with a notice, and `scripts/pending-links.mjs` points its studio links to `/ru/studio`.

## Planned passes

- **Lessons**: bring every page to the outline above, starting with the queries of the highest volume.
- **Model links**: the model lives at `github.com/olanokhin/micro-qwen3-esp32` (firmware, C core, training) and
  `huggingface.co/olanokhin/micro-qwen3` (weights); link mentions of the model to them.
