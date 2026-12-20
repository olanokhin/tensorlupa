# TensorLupa design system

All tokens live in one block at the top of `editor.css` (`:root`, "ДИЗАЙН-СИСТЕМА"). New styles use tokens, not raw numbers. Scripts that draw shapes (`split.js`, `stage.js`, `cards.js`) read the same tokens with `getComputedStyle`, so a change in CSS reaches them too.

## Look

Monochrome dark glass. Colour belongs to data only:
- amber (`--pos`, #f2b33d): attention and the chosen token;
- lilac (`--neg`, #a98cf0): contribution and logit bias.

No decorative colour glows in backgrounds.

## Text

| Token | Use |
|---|---|
| `--ink-1` | primary: values, active items |
| `--ink-2` | secondary: titles, labels |
| `--ink-3` | tertiary: status, notes, inactive |

Type scale:

| Token | Size | Use |
|---|---|---|
| `--fs-1` | 11px | small notes under settings, table heads |
| `--fs-2` | 12px | labels, status, breadcrumbs, tabs |
| `--fs-3` | 12.5px | panel and card titles |
| `--fs-4` | 13px | menu items, card text, brand |
| `--fs-5` | 14px | article text, tour card title |
| `--fs-6` | 17px | headings inside Docs articles |

UI text uses `--ui`. Tokens, numbers and the story text use `--mono`.

## Spacing

- Steps: `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16.
- `--gap` (6px) is the space between large surfaces: columns, windows side by side, the screen edge. It is the only gap at that level:
  - it includes the draggable border between windows, which has a wider invisible grab zone;
  - it includes the space between neighbouring tabs.

  Every tab has the same shape and width, with 10px concave flares at the base, so nothing jumps on switching.
  - Inactive tabs lie under the window: the window and the active tab's flares cover their flares.
  - Inactive tabs tuck 6px under the window edge, so they are overlapped rather than cut off.
  - The label and the close button sit on the same line in both states. Tabbed windows have no backdrop blur: Chrome would paint the blur over the whole rectangle and ignore the tab shape.
  - Each model has its own set of window tabs and remembers its own layout. micro-qwen3: Model, Attention, Docs. micro-qwen4 adds Experts (next to Model) and Memory (next to Attention). A view shows one idea; details of another idea go to their own tab, and a click in the overview opens that tab (`Split.show`).
  - The Model window keeps the same 3D / 2D pair for every model. The 3D draws the model's own layers in one visual language (glass plates, amber plus, lilac minus, the score line on top): micro-qwen4 has five plates per layer (mixer heads, stream, 24 experts and the shared one with the working ones outlined, the working experts' neurons in one band each, stream). Texts that differ by model live under `m4.*` and fall back to `m.*` (`View3D.key`).
- `--pad` (12px) is the inner padding from the edge of any surface to its content. It applies to:
  - tab labels (a non-first tab adds its 10px concave flare);
  - window rows such as "3D / 2D";
  - panel and card titles, setting labels, card arrows;
  - the top bar on all four sides;
  - Docs articles.

  Text starts 12px from the edge everywhere.
- `--head` (34px) is the height of every header: panel titles, side cards, the tab strip.
- `--bar-h` is the height of the top bar: `--ctl-h` plus `--pad` above and below.
- `--ctl-h` (32px) is the height of controls in the top bar.
- Stacked panels and cards overlap by 8px (`OVERLAP` in `stage.js` and `cards.js`).

## Radii

Nested shapes are rounded less than the shape around them.

| Token | Size | Use |
|---|---|---|
| `--r-surface` | 16px | windows, panels, cards, top bar, menus |
| `--r-tab` | 12px | top corners of window tabs |
| `--r-control` | 10px | buttons, fields, code blocks, images in articles |
| `--r-chip` | 6px | tokens, breadcrumbs, number fields, inline code |
| circle | 50% | icon buttons, slider knobs, switches |

The window area (`#stage`) rounds only its bottom corners. Its top corners would cut the first tab's corner.

## Controls

Three kinds of control, and nothing else. The tokens are at the end of `editor.css` ("НАВБАР: ТРИ ВИДА ЭЛЕМЕНТОВ").

| Kind | What it is for | Look |
|---|---|---|
| Field | something the person sets: the model, the mode, the words, Guide / Lab | dark and inset: `--field-bg`, `--field-shadow` |
| Button | an action: Tour, Docs, Share, another story, About, language | one glass for all: `--btn-bg`, `--btn-shadow`, the lens rim `--btn-rim` |
| Primary button | the one main action, Generate | the bright top rim and the light inside |

Rules:
- Every control is `--ctl-h` (32px) high with radius `--r-control`. An icon-only button is the same 32 × 32 square,
  never a circle. Circles are for knobs, switches and the round buttons inside the 3D views.
- One font for all controls: `--ctl-font` (12.5px, weight 500). The primary button is weight 600. Mono is only for
  what the person types as tokens (the words, the story start).
- Parts of one input join into one field with hairline dividers: model · mode · words. The focus ring goes around
  the whole field.
- A choice between two modes is a segmented control inside a field, not an on/off switch.
- Groups: `--gap` (6px) between controls of one group, `--s4` (16px) between groups. The top bar has four groups:
  the brand; what to generate (the field, Generate, another story); how to look (Guide / Lab); help and links
  (Tour, Docs, Share, About, language).
- The top bar has the same controls in Guide and in Lab, in the same places. Nothing appears, disappears or moves
  when the mode changes, so a control never slides from under the pointer. Reference text (layers, heads,
  vocabulary) belongs in the model menu, not in the bar; the status line shows only loading and errors.

Dropdown menus are separate glass tiles on the top level of the page. The entrance animation goes on the tiles,
never on their container: while a container is translucent or scaled, the tiles inside cannot blur the page behind
them, and the blur would pop in at the end.

## Flat model views

The micro-qwen4 tabs Experts, Memory and Loop are canvases on one base (`q4canvas.js`). They share one grammar:

- A view never squeezes its blocks into a short window. Memory (340 px) and Loop (380 px) have a minimum height; below it
  the canvas keeps that height and scrolls inside its window (a 1280×720 screen gives the window ~164 px). A lesson
  step that needs a part further down scrolls the window to it (`reveal:loopPlayer`).

- Amber is plus, lilac is minus, the chosen token is `--chosen`. Brightness is size, never a third colour.
- A dim title line above each block says what it shows and what a click does.
- The run history is a strip at the bottom: a column per step, the cursor under the current step, a click goes to
  that step. Its tooltip names the step and the token.
- Points to the score are mono numbers on the right edge, signed (`+15.3`, `−0.1`).
- A choice inside a view (the heads in Loop) is a row of small square chips at the right of its block: the active
  chip has the amber rim and a faint amber fill. One chip, "all", is always first.
- Text drawn in a view (Loop's text so far, Memory's "what the head still remembers") is mono, every token tinted by
  its value; service tokens are dim with a thin rim, the current token has a `--chosen` frame and its output follows
  it after an arrow. Both use `Q4Canvas.textSoFar`.
- Many units of the same kind (Memory's nine heads) are a grid of small cards, one row per layer with the layer name
  on the left. A card says in words what matters about the unit (Memory: "memory ≈19 tokens", shortened to "≈19" on
  a narrow pane) and carries a thin strip of that unit over the whole run, brightness = size, with the cursor. A click
  on the card picks the unit: amber rim and faint fill, its detail is drawn below the grid. A click on the strip
  goes to that step. Raw internals (the 32 × 32 table) stay, small, at the side of the detail, with a line that says
  what they are.
- The two units that worked at this step (Experts' picked pair) are two cards side by side under the rows they
  belong to. A card: name, weight and part of the score on the first line, then labelled rows of mono pills (what
  it usually takes, what it pushes up now). A pill's brightness is how strongly the token belongs to it; the token
  the story writes next is the amber pill. A number measured once outside the run (a dataset pass, as
  `model4-experts.json`) says so in its tooltip: on what and how much. The card in focus has the amber rim, and the
  text so far below is lit where that unit worked.
- A player inside a view (Loop's passes) is one row: a dim label, a square ▶ button (❚❚ while playing), then the
  stages as chips joined by dim arrows, the active one amber. ▶ starts from the first stage and stops on the last;
  a click on a chip stops it there. Below it, candidates are mono pills tinted by probability; the token the story
  has next gets a `--chosen` rim. A token that differs from the final stage is lilac (the arrow after the text,
  the note on the right). When the pane is narrow the label goes first, then the stage names shorten to numbers.
- A dot above a history column marks a step with a special event (Loop: the loop changed the first place); the
  title line says what the dot means.
- Data that takes a moment to compute (Loop's passes) is computed after the first paint, once per run, with a dim
  "running…" line in its place.

## Terms

Every term has one source: `web/i18n/glossary.js`. Read it before writing any label, tooltip or article.

- **In labels** a term is written the way a reader will meet it in papers, code and documentation. Most stay in
  English in every language (attention, top-k, logit bias, RMSNorm); some have an established word (token, logits);
  some are translated (residual stream). The file says which, and how the term is shortened where space is tight.
- **The translation and a one-sentence explanation** are never written by hand next to a label. They come from the
  glossary: in the tooltip of an underlined term, and on the terms page of Docs.
- **Tooltips have one form and one order.** English: the explanation, which starts with the term. Other languages:
  the English term first, then the word in the reader's language, then the explanation, whatever the label says:
  "Attention · внимание. …", "Token · токен. …", "Residual stream · остаточный поток. …".
- **Do not add `gl.<term>` keys to the dictionaries** for terms: add the term to the glossary. Dictionary `gl.` keys
  are only for explanations of controls that are not terms (replay speed, autoplay).
- **`node scripts/glossary.mjs`** builds `web/i18n/GLOSSARY.md` and the terms page, and fails if an underlined term
  has no entry, a language is not filled in, or a label uses a form the glossary forbids. It runs on every deploy.
- **A new language** is a dictionary `web/i18n/<code>.js` plus `word` and `tip` for every term in the glossary.

## Links to Docs

Every place in the studio that points to a Docs article does it the same way: a glossary tooltip, the card of a
step in the 3D model view, anything added later.

- **Look:** the class `.gloss-more`. Amber `#f2b33d`, weight 600, on its own line under the explanation, underline
  only on hover. Do not restyle it per place.
- **Text:** the key `gl.more` ("Read more in Docs"). Do not write a new wording for a new place.
- **Behaviour:** a plain click opens the article in the studio's own Docs tab next to the story (`openDoc(href)` in
  `editor.js`; from another module, dispatch `mq-open-doc` on `window` with the address). With Ctrl, ⌘ or Shift it
  opens as an ordinary link in a new browser tab, so keep `href`, `target="_blank"` and `rel="noopener"` on it.
- **Address:** `/docs/glossary/<slug>/`, with the language prefix (`/ru/…`) for other languages.
- **Only for written articles:** show the link only if the slug is in `/docs/pages.json`, which the Docs build
  writes. A term without an article gets the explanation and no link.

## Tour and lessons

The Guide tour is lesson 1. A lesson is data (`web/lessons/<id>.js`), played by `web/tour.js`; later lessons for
signed-in users use the same player.

- **A step shows one place and asks for one action.** The panels of the step are lit, the rest is shaded, clicks pass
  through the shade, so the action is done in the studio itself. Most steps have a task line; a step without an action
  is the exception (an introduction, the end).
- **The card:** step number, title, one or two sentences, the task line (`.tc-task`, a copper dot that pulses until
  the task is done), then the reaction line (`.tc-after`) with the numbers of this very run. Lesson links on the last
  card look like `.gloss-more`, in one line, and behave like every link to Docs.
- **Next is never locked.** Before the task it is dimmed (`.tc-next.dim`), after it lights up. Skip is always there;
  Esc ends; arrows page the lesson unless the focus is in a field or slider of the studio; Enter on a slider is Next.
- **Numbers are never typed into lesson texts.** `{name}` takes a number or a word from the engine or the trace;
  `{name|form|form|form}` adds the word in the right plural form. A text that depends on the model has a variant per
  model (`q3`, `q4`); a text that depends on the data has variants with a condition (`{ if: 'name' }`).
- **Branches by model:** a step with `models: ['q4']` exists only for that model. Shared steps first, the model's own
  steps next, the shared end last.
- **Where the card goes:** beside the lit panel if it fits, else a corner or an edge of the screen, the first place
  that covers nothing lit (or the least). Below 800 px of height the card is compact (320 px wide, smaller type).
  Checked at 1280×720, 1366×768, 1440×900 and 1920×1080.
- **A step that changes a setting puts it back** when the lesson moves on (the temperature step), and the card says so.
- **Phone:** no tour; a line under the empty story points to the text lesson in Docs.

## Glass rim

| Token | Value |
|---|---|
| `--rim-w` | 1px |
| `--rim-top` | 42% white at the top edge |
| `--rim-low` | 8% white |
| `--rim-fade` | 48px |

The rim fades from `--rim-top` to `--rim-low` over `--rim-fade`. The fade is in pixels, so tall and short surfaces look the same. Tabbed windows draw the same rim in SVG.

Deliberate exceptions:
- an inactive tab fades to zero at the bottom, because it is open towards its window;
- "What just happened" (Guide) adds an amber highlight from the centre of its top edge.

## Motion

- Dragged pieces (cards, bottom panels, windows) follow the pointer, and the others slide aside in about 200 to 340 ms.
- Text that changes on a new step fades in once, and not during fast playback.

## Phone

A narrow screen gets its own layout of the same studio (`mobile.js`, `mobile.css`, rules under `html.m`): the same
model, the same experiment links and the same numbers, in one column for a thumb. `studio.html` chooses the layout by
width (under 760px, or a touch screen under 520px high for a phone on its side). The 3D view and three.js are not
loaded there at all.

- **Order, top to bottom:** top bar, story, tabs, the window of the chosen tab, player. The story is above the
  tabs because a word in it chooses the step that every tab shows.
- **Four tabs:** Model, Logits, Attention, Docs, as one segmented control in a field. On a big screen these are
  separate windows; on a phone only one is visible.
- **Player:** always pinned to the bottom. Settings are a sheet that grows out of the player by its grabber (tap, or
  swipe up and down). It covers at most half the screen, so the story stays visible and rewrites live. Its cards are
  slides that scroll sideways: Prompt, Sampling, Constraints, Replay speed.
- **Touch sizes:** anything a finger hits is at least 40px high (`--m-tap`); slider knobs are 22px. Text fields
  use 16px type, otherwise iOS zooms the page on focus.
- **Model without 3D:** one line, left to right. On top, the token the model read and the token it wrote. Under
  them the pipeline: the embedding and three layers, attention and MLP in each. A block is drawn as a step: from
  which score to which it moved the written word (amber up, lilac down), so the line shows both how the model is
  built and which block decided the step. The numbers are those of the score line above the 3D model, from the same
  code (`contrib.js`). A tap on a block opens its inner steps, the heads of attention and the link to Docs under
  the pipeline. Scores of other candidates are not shown here: on a phone a second row of numbers is noise.
- **Attention:** tapping a strip picks a head; sliding along a strip only previews tokens, because a finger cannot
  hit one of 130 columns. A token is picked exactly from the "Looks at" list under the strips.
- **Shared code:** defaults, experiment links, tested seeds and the run counter live in `core.js`; score
  contributions in `contrib.js`. Both layouts import them, so a change of a default or of the math reaches both.
- **Terms:** an underlined term shows its glossary tooltip on tap (on a big screen, on hover), with the same
  "Read more in Docs" link, which opens the Docs tab. A tap anywhere else closes it. A term inside the label of a
  switch shows the tooltip and does not flip the switch.
- **Share:** the button in the top bar hands the experiment link to the phone's own share sheet. Without one the
  link is copied; where copying is not allowed either (a page not on https), the link is shown for copying by hand.
- **Speed:** a story is computed in portions. If it is not done in 150 ms, the device is slow: the story is then
  written on screen token by token, settings rerun it when a slider is released, and the tab is not recomputed
  on every token during playback. Measure speed on a phone only over https: over plain http from a local network
  an iPhone runs the page 50 to 70 times slower.
- Tokens, glass, buttons, sliders, token pills, links to Docs and the glossary rules are the same as on a big
  screen. Do not restyle them for the phone; only sizes change.

## Site pages

Pages outside the studio (home, `/models/…`, `/flash`, `/contact`, `/impressum`, `/datenschutz`, 404) share `landing.css`: the
same dark background, glass and type as the studio, with one wide text column.

**Where a page goes: root or Docs.** Decide this before writing the page.
- **Root** (`/name`, own layout, `landing.css`): pages about TensorLupa itself, where the reader chooses or acts:
  home, studio, `/models/<id>`, `/flash`, `/author`, `/support`, `/contact`, legal pages, comparisons with other
  tools (`/llm-visualization-tools`), and future product pages (tours, accounts).
- **Docs** (`/docs/…`, Starlight): pages that explain: glossary terms, teaching articles, "how it was made" stories,
  architecture cards, measurements.
- Three questions:
  1. Is the reader choosing or acting? Then root. Learning? Then Docs.
  2. Does it need its own layout (cards, a live trace, a form, action buttons)? Then root.
  3. One query, one owner page. If a root page and a Docs page could answer the same query, the root page owns it.
     The Docs page takes the narrower technical angle, gets a different title and links up. Example:
     `/docs/model/micro-qwen3` is "micro-qwen3 architecture" and links to `/models/micro-qwen3`.
- Put the main keyword in the slug, with no dates. A page moved after it was indexed gets a 301 from the old address.

- **Footer:** every page ends with the same footer. The first row is the author line and the profile links; the
  second, `.foot-legal`, is Impressum, Privacy and Contact, in this order. The studio has no footer: the same three
  links sit at the bottom of About (`.ab-legal`); in Docs they come from `docsite/src/components/Footer.astro`.
- **Legal pages** (`.legal`): German first, because it is the binding text, then English on the same page, switched
  by two buttons at the top (`.legal-langs`). No Russian version. Footer links in other languages point to
  `datenschutz#en`. The Datenschutz describes only what is live: a new server feature, a new provider or anything
  new kept in the browser changes that page in the same commit.
- **Forms** (`.cf`): fields are dark and inset like the studio's fields, 16px type so iOS does not zoom, the label
  above the field, "optional" in a dim small note. One primary button; the status line to its right says what
  happened in plain words (amber for done, red for an error). A hidden trap field (`.cf-trap`) catches bots.
- **Home** (rebuilt in December 2026 for strangers from social networks) follows the visitor's questions in this
  order: what this is, who offers it, why me, why now. Inverted pyramid: the first screen says everything that matters
  (what it is, what the visitor gets, that it is free), later screens only unfold it. One target action on the whole
  page: get the first story and continue with it in the studio. The white button to the story the hero wrote (`a[data-story]`) stands only in three places: the hero, after "What
  you get" and the final offer. Its label fits the place (`lp.go.hero`, `lp.go.gain`, `lp.go.end`). Sections that end
  in their own actions (the author block with its links and coffee, the model cards with "Try it" and "About", the
  recipe cards) carry no extra white button: the same button after every screen nags.
  - **First screen** (`.lp-hero`): one centred column with as little text as possible. The H1 carries the target
    query ("LLM visualization", «визуализация работы нейросети»), one line of lede, then the one thing people
    remember: the live card (`.lp-live`) where the model writes the opening of a story, two sentences in a large mono
    type, with the candidates of the chosen word in one row under a rule (`.lp-cands`: one chip per word, its fill is the probability, amber for the chosen word, lilac for the rest); on narrow screens the four chips form a fixed 2×2 grid, and the card reserves the height of the whole opening before typing, so nothing jumps. Then one line of reveal
    (`.lp-status`: "Nobody recorded this." in amber, then the real time of the run), the white button and "Free. No
    sign-up." The model is not waiting for a click: micro-qwen3 (8-bit, 1.1 MB, preloaded from the `<head>`) starts loading with the
    page, and the model writes the opening from a random checked order (`PICKS_ALL`) with the studio defaults, so the
    button opens exactly that story and the rest of it waits there. The corpus table for the repetition penalty is not
    loaded: it never fires in two sentences, and `node web/engine/test_landing.mjs` checks that the openings match the
    studio token for token. While it loads, the card shows only a blinking caret (the candidate row stays hidden until
    it has candidates); after 1.5 s a dim line under the card says how much of the model has loaded. Typing runs at
    reading speed; the time named is the model's own. In a background tab, or with reduced motion, the opening appears
    at once. The recorded opening (dragon, cookie, school, seed 1111, the same as the studio makes) types instead of the model in
    three cases, each with its own line under the card: on a touch-only device always ("This is a recording. Live,
    the model writes in the browser on a computer"); on a computer when the first word has not come 3.5 s after the
    page opened ("the model is still loading, N%", then "The model has loaded"); on a computer when the model fails
    to start (open the page in a recent Chrome, Firefox or Safari). A recording also switches the final offer to its
    other heading and lede. The automatic story does not count in
    `/api/run`: nobody asked for it.
  - **The board block** (`.lp-chip`) follows the model cards: the guess "if it fits in a tab, where else does it
    run?" Text on the left, the board picture on the right (above the text on narrow screens), three facts as lines
    with an amber rule (72 and 38 tokens per second, no internet), a home-project line, the board spec small, and a
    secondary "Flash a board" button. The board is a bonus, so the block never moves above the models.
  - **Phones and tablets** (`MQ_TOUCH`: a coarse pointer and no fine one, set in the `<head>` of `index.html` and
    `studio.html`; an iPad with a trackpad counts as a computer). The home page shows the recording, loads no model,
    and every white button becomes "Send yourself the link" (the share sheet, or copy where there is none) with "The
    studio opens on a computer" under the hero button. The studio does not load on them: a stub with the same button
    keeps the address, so the link sent to oneself opens the same story on a computer. Model pages, Docs and the flash
    page stay as they are. `mobile.js` stays in the repository for a later phone studio.
  - **Cards in the order benefit, advantage, feature** (`.gain`, and `.plan-baf` for the model cards): the benefit is
    the heading, the advantage is the body text, the feature (a number, a function name) is a small dim line under a
    rule. Technology is the proof of a benefit, never the headline.
  - Then: what you get (`.lp-gain`, the layer without a technical background), who made it (`.lp-who`: the author
    line in the passive voice, open source, the counter), the second USP for students and developers (`.lp-usp`: the
    pain of tutorials about GPT-2, the Qwen4 architecture, the comparison page as proof, the two model cards), make
    your own model (`.lp-own`: Colab, "Load from computer", the challenge), common questions (`.faq`), the final offer
    (`.lp-end`). The ESP32-S3 board is one quiet line with a link to `/flash` (`.lp-board`), never part of the promise:
    the promise is that the model runs in the browser tab. No video on the home page: people took the recording for
    the live interface.
- **Terms on site pages:** in a text key, `[[id|word]]` marks a glossary term (`id` from `glossary.js`). The page
  renders it as `a.term`: dotted underline as in the studio, a link to `/docs/glossary/<slug>/`; with a mouse the
  glossary tooltip and `.gloss-more` show first, on a phone a tap opens the article. `localize.mjs` renders the same
  link into the prebuilt HTML. Two or three terms per screen at most.
- **Questions** (`.faq`): the questions a newcomer asks before trying, and the ones people type into search. Each is
  a native `<details>` with the question in `<summary>` (weight 600, a `+` that turns into `−` when open) and an
  answer of two or three sentences; a link to read further, if any, is one `.chain-link` under the answer. All closed
  by default, one column, thin rim lines between items, no glass cards. The texts live in the dictionaries
  (`home.faq.qN`, `home.faq.aN`), and `localize.mjs` builds the page's FAQPage markup from the same strings, so the
  markup never says more than the page.
- **Author** (`/author`, `.author-page`): who made TensorLupa, why, what the author works on. The one page whose white
  button is not the studio but the free 15-minute call (the same booking link as on olanokhin.com); next to it, in the same row,
  three square glass buttons with grey icons and a tooltip (`.ap-soc`, the height of the button): LinkedIn, GitHub,
  olanokhin.com. No second text button and no coffee here: the cup is in the header. First screen: photo left (`.ap-photo`, 180px, above the text on a phone), name, role
  in amber, lede, call. Every author line on the site links here: the name in the home `.author` block
  (`.author-name`), the name in the footer of every site page and the author link in the Docs footer.
- **Where to start** (`.path-grid`, no longer on the home page since December 2026): three ways into the project as cards. Each has a line icon (`.path-ico`,
  amber stroke 1.6, like the logo) and a "You need:" line (`.path-need`) above the button, so the effort reads at a
  glance. No time estimates: they depend on hardware and would not hold.
- **Buttons on site pages** (`landing.css`): two sizes and two colours, nothing else. Large `.btn-open` / `.btn-ghost`:
  44px high, 20px side padding, 16px weight 600, radius 12px. Small, add `.btn-small`: 38px, 14px, 14px, radius 10px.
  The primary (white) and the secondary (glass) of one size share height, padding and font, so side by side they line
  up; only the fill differs. Sizes live in `--btn-h`, `--btn-pad`, `--btn-fs`, `--btn-r`: never set a button's font or
  padding in a page rule. The studio keeps its own 32px controls (above).
- **Support** (`/support`): one button to the Ko-fi page as a plain link (no widget, no third-party script or
  cookie on our pages), monthly support named in the text, never preselected. In the header of every site page: Docs (book), Support (cup),
  language (globe), all one kind: grey 18px line icon and a word (`.bar-ico`), icons only on a phone, no accent colour
  in the header. Sign-in will go rightmost as the only button. No GitHub in the site header:
  it is in the footer. Also in every footer and as one quiet link in the author block; never in the body of the first
  screen. The header script is `nav.js`, shared by all site pages.
  On /support one button, Ko-fi; GitHub Sponsors only as a quiet text link under it.
  In the studio: one square glass button with the cup (same colour as the other toolbar icons) next to Share (desktop and phone), opens `/support` in a
  new tab so the story is not interrupted; no reminders or prompts. The cup icon is the same drawing everywhere
  (cup, handle, saucer, two lines of steam). GitHub Sponsors lives in the repositories (`FUNDING.yml`).
- **Comparison** (`/llm-visualization-tools`, `.tools-page`): a site page, not Docs, because people who search for it
  are choosing a tool. Order: lede, why TensorLupa exists (the author's words in `.tools-why`), the table, a card per
  tool, where the others are stronger, other tools, the studio button. The table (`.tools-table`) has tools as rows
  and short yes/no features as columns, never long text in a cell:
  - a cell is a mark (`.mk`: ✓ yes, ✗ no in `--ink-3`, ◐ partly) plus the word in `.vh` (visually hidden: "Yes",
    "No", "Partly"), so search engines, AI assistants and screen readers read words, not glyphs; a qualified answer
    adds a short `.tc-note` under the mark ("replays recorded runs");
  - the one text column is the model architecture: its name (`.tc-arch`, "GPT-2") and under it the date it came out
    (`.tc-date`, month and year, "February 2019"); the table note says what the date means;
  - no colour for our own row: the comparison stays neutral;
  - details (author, model and size, settings) go to the cards below (`.tool-card`, glass, the rows are `.plan-row`
    with a `.plan-k` label, as in the home model cards), next to what each tool is best for;
  - on a phone (640px and narrower) each row becomes a card with CSS only: the column name comes from the cell's
    `data-label` (`data-i18n-label` in the HTML, filled by the page script and by `localize.mjs`).
  A new comparison reuses this table; Docs has no comparison tables.
- **Model pages** (`/models/<id>`, `.model-page`): one template for every model. First screen as on the home
  page (name in the mono font, one sentence, the live trace, "Try it in the studio" and "Put it on a board"),
  then: what it can do (bars, `.inst-steps`), at a glance (`.spec-table`), how it is built (`.arch-flow`: chips
  in a row, the repeated layer in a frame with `× N`, the output chip amber), key decisions (`.dec-list`, final
  results only), on a microcontroller, train your own, resources (`.res-list`), author. The path to the result
  stays in the "How it was made" pages of Docs; the model page links there.
- /flash model chooser: two glass cards as a radiogroup (`.flash-models`, `.flash-model`), amber outline on the chosen one;
- Text that differs per model is written in the HTML for every model (`data-only="q3"` / `"q4"`), never swapped in by script: an inline script in `<head>` sets `html[data-m]` from `?m=`, CSS hides the other model. Without JavaScript all models stay visible, so search engines and AI assistants see every firmware and command. Each model's CLI block starts with a `.flash-for` label (name and version).
  the choice lives in the URL (`?m=q4`), one ESP Web Tools manifest per model (`firmware/manifest.json`,
  `firmware/manifest-q4.json`). Texts that differ by model are dictionary pairs: `key` and `key.q4`.
- **Site footer** (`.foot-map`), the same on every site page except the German Impressum and Datenschutz: four columns
  (Try it, Learn, How it was made, Author) that link every standalone page, then the author line and the legal links.
  A new standalone page goes into this footer, so no page is reachable only from search.
