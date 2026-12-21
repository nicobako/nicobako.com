# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## The one rule

**The words on this site are Nico's. Never write or rewrite them.**

Not a blog post, not an About paragraph, not a section blurb, not a `description`
prop, not a tagline. Helping means the frame around the words: the schema, the
pages, the layout, the styling, and — where he asks for one — an empty skeleton
to fill in.

This site was cut from 646 pages to 29 precisely because it had filled up with
prose nobody wrote. If a change would add a sentence a visitor reads, don't; add
the markup and leave the sentence to Nico. Code comments are the exception —
they explain how things work and they should stay thorough.

The sharpest case is an **article**. A file under `src/content/articles/` is
frontmatter and then Nico's prose, and the `---` fence is the line. Claude may
create the file, write the structural frontmatter, fix the markup and style it,
and may **never write, rewrite, extend, summarise, "tighten", outline or fill a
placeholder in a single line below that fence.** Not when asked to "improve the
article" — that means the frame around it. Not a first sentence to get him
started, not a heading, not a stub to replace later. An empty body is the correct
output, and a scaffolded article that still has an empty body is not an unfinished
job.

The second rule follows from the first: **a page has to earn its keep.** The test
is whether Nico opens it. Not whether it is clever, not whether it generates
nicely from a table. Anything a visitor would sooner ask their own AI to make for
them does not belong here.

## What this is

`nicobako.com` — Nico Bako's personal site, built with **Astro 6** as a static
site. No backend, no client-side framework, no database. A home page, articles,
violin practice tools, a few timers, two printables, and an ISO 8601 date explorer. There is no page *about*
Nico: what a visitor can infer from the things he made, and from what he chooses
to write about them, is as much as the site says about him, and that is
deliberate — see "What isn't here".

## Commands

Requires Node `>=22.12.0`.

- `npm run dev` — local dev server at `localhost:4321` (hot reload)
- `npm run build` — production build to `./dist/`
- `npm run preview` — serve the built `./dist/` locally
- `npm run check` — TypeScript / Astro type checking via `astro check` (the only automated correctness gate; no test framework or linter configured)

`tsconfig.json` extends `astro/tsconfigs/strict`.

## Pages

| Route | File |
|---|---|
| `/` | `src/pages/index.astro` |
| `/articles/`, `/articles/{slug}` | `src/pages/articles/`, content in `src/content/articles/` |
| `/dates/`, `/dates/iso-8601` | `src/pages/dates/` |
| `/music/`, `/music/{metronome,drone,vibrato,ear-training,etude-builder,abc-editor}` | `src/pages/music/` |
| `/music/etudes/`, `/music/etudes/{ascending-and-descending-on-a-string,shift-isolation}` | `src/pages/music/etudes/` |
| `/timers/`, `/timers/{timer,stopwatch,pomodoro,interval,meditation,noise}` | `src/pages/timers/` |
| `/printables/`, `/printables/bookmark-calendar` (+ a page per year), `/printables/sketchbook` | `src/pages/printables/` |
| `/printables/planner/`, `/printables/planner/{yearly,quarterly,monthly,weekly,week-at-a-glance,lists,index-sheet,calendex,habits,recurring,recurring-weekly,recurring-daily,budget,calories,mood,practice,japanese-kana,japanese-kanji}` | `src/pages/printables/planner/` |
| `/offline` | `src/pages/offline.astro` |

48 pages, plus one per article. Keep it that way: every page is precached by the
service worker, so a new one costs install size as well as attention. An article
is the one page type that may be added freely — that is what the section is for.

`/music/etudes/` is the etudes: a page per study, each a form over the props of
the component that *is* that study. A new study is a page there, not a page
under `/music/`.

## Architecture

### Rendering chain

- `src/layouts/Layout.astro` — the HTML document shell. Accepts `title` and `description` props (with defaults). Composes `Header` + `Footer`, exposes `<slot />` for page content. Owns **all global CSS** via `<style is:global>`, including the design-token `:root` custom properties and their `prefers-color-scheme: dark` overrides.
- `src/pages/*.astro` — each file is a route. Pages import `Layout` and pass content into its slot. `src/content/articles/*.mdx` is the one exception to "a file is a route": those are a content collection, routed by `pages/articles/[article].astro` — see "Articles".
- `src/site/navigation.ts` — the site's map of itself: `SECTIONS` (the list on the home page) and the path-label table a breadcrumb trail is written from. Both live here because a section's name in the list and its name in a trail are otherwise the same fact said twice. Neither carries a blurb — see the one rule. The home page styles `SECTIONS` as full-width menu rows (hairline between each, an arrow on the right), not cards, because a one-word label in a card reads as a card someone forgot to finish.
- `src/components/` — shared UI pieces. `Header.astro` is the brand and a Share menu, and nothing else — **no section links and no off-site links**: the home page's list is the way into the site, and the breadcrumb every page carries is the way back out. The Share menu (Share…, Copy link, Print) is on every page because an installed PWA has no browser toolbar to do any of the three; Share… only appears where `navigator.share` exists. It is the only print, share or copy-link control on the site. `Footer.astro` renders the copyright line and the site's **one** link off itself, to GitHub — a pointer to the code fits in a line, so it does not need a page. `SimpleLink.astro` and `Link.astro` are small link primitives. `Etude.astro` is one etude from its props — see "The `<Etude>` component" below.

### Breadcrumbs

Every page but the home page carries one, and **no page passes its own trail**:
`Layout.astro` derives it from `Astro.url.pathname` through `breadcrumbTrail`,
so a new page cannot forget one and two pages cannot disagree about what a
section is called. The trail is the ancestors only, Home first — a breadcrumb is
the way *out* of where you are, so it doesn't repeat the page you are on.

A label comes from `PATH_LABELS` in `src/site/navigation.ts`, and otherwise from
`titleize` of the segment. Only paths with pages *under* them can ever appear, so
that table is the site's directories and nothing else. A generated segment that
no table can name is passed in as `crumbLabels`; nothing needs that today.

### How pages are built

This is a static site: nothing runs on a server, and a `---` block runs once, at build
time. Four rules keep pages declarative — they are the house style, and reversing any
of them should be a deliberate decision:

1. **Markup is written as markup.** Never build HTML by concatenating strings and
   injecting it with `set:html` or `innerHTML`. Logic modules under `src/` return
   *data* (arrays, records); `.astro` templates map that data to elements. Where the
   browser genuinely has to re-render, it builds nodes with `document.createElement`.
2. **Prefer a static component over a control.** The default answer to "the user might
   want this a bit different" is a component with props plus a short, hand-picked list
   of presets — not a panel of sliders. The etude builder is the standing exception: every
   other page *shows* something, while that page is used to *make* something, so the
   controls there are the product rather than a way around writing it down. An etude it
   has built opens in the ABC editor, which is the quiet version. The one other exception
   is `/music/etudes/ascending-and-descending-on-a-string`, a single study whose variations
   (figure, rhythm, bowing, string, key, positions) are the study, as an etude book's page
   of variants is — and every control there is a short select, not a text box.
3. **Variation that is purely visual belongs in CSS.** Prefer setting a CSS custom
   property over rebuilding DOM.
4. **Variation that changes content belongs in a route.** A control that picks between
   a known, finite set of contents should be links to pre-rendered pages, not client
   rendering — as the bookmark calendar's `[year].astro` + `getStaticPaths()` does.
5. **A page driven by user input is a form over a component's props.** Data flows one
   way: controls → props → component. The thing the page shows is a reusable component
   in `src/components/` whose props say everything about it, and the page is only a user
   interface for setting those props — it renders the component with its defaults at
   build time and redraws *that same component* in the browser when a control changes.
   Nothing about what the thing *is* lives on the page. The point is that the component
   can be embedded anywhere else, several times, with fixed props — in an article Nico
   writes about it, say — and show exactly what the interactive page shows for those
   settings. So a new interactive widget is built in this order:
   - a logic module under `src/` that takes the props and returns data, throwing nothing;
   - a `.astro` component with those props that builds at build time and **throws** when
     its props don't build, so a bad embed fails `npm run build`;
   - a small `redraw…(root, props)` browser function beside the logic module, which the
     page (and only an interactive page) calls;
   - the page: controls, a `readProps()` from them, the query string as the store.

   `<Etude>` + the etude builder (`etudes/props.ts`, `etudes/mount.ts`),
   `<AscendingDescending>` + its page (`etudes/climb.ts`, `etudes/climb-mount.ts`) and
   `<DateExplorer>` + `/dates/iso-8601` (`dates/explorer.ts`, `dates/mount.ts`) are the
   worked examples. Older pages (the timers, the drone, the ear trainer)
   predate this rule; bring one into line when it is next changed substantially, not
   as a sweep.

Client `<script>` is for what only the browser can do: audio, timing, persistence,
font measurement, `window.print()`.

Rule 4 cuts both ways. Generating a page per variant is cheap to write and
expensive to own: this is how the site ended up with 418 etude pages and a
74-page planner. Generate a route only when a reader would actually open each one.

### Articles

`/articles/` is the one part of the site whose content is *authored* rather than
computed. Everything else here is a tool that produces its own content; an article
is Nico saying why he built one — what problem it solved, and why it mattered
enough to build. The tools stay wordless and the words live next door.

**This is the blog, back.** It was removed in `f4af6f4`, and that removal is worth
understanding before touching this, because its reason does not apply to what
replaced it: the blog was deleted because it had filled with AI-written prose and
nobody was writing it. The rule was about *who writes*, never about whether the
site may have writing. Nico is writing now. So the machinery came back in December
2026 and **the one rule got sharper rather than weaker** — see "The one rule".

- **The format is MDX** (`@astrojs/mdx`), and the reason is the one rule rather
  than convenience. An `.mdx` file is frontmatter and then prose, so the boundary
  between what Claude may write and what it may not is a line in the file instead
  of a judgement call. It also lets an article embed a live component mid-paragraph,
  which is exactly what rule 5 under "How pages are built" was written for.
- `src/content.config.ts` — the `articles` collection and its schema. Every field is
  a *fact about* the article rather than writing, except `title` and `description`,
  which are Nico's sentences. `description` is **optional**, so a scaffolded article
  holds nothing waiting to be deleted. `tools` is a list of `{label, href}`: a list
  because one article may well cover several tools, and written out rather than
  looked up in a table because a label is a word a visitor reads, which makes it
  Nico's, which puts it in his file. `z` is imported from `zod` directly — the
  re-export from `astro:content` is deprecated in Astro 6 and trips `npm run check`.
- `src/articles/articles.ts` — `publishedArticles()`, `formatDate`, `isoDate`. One
  query, so the index, an article and the feed cannot disagree about what is
  published or how a date is written.
- **`draft: true` is the whole drafting workflow.** It shows in `npm run dev` and is
  excluded from `npm run build`, so a half-written article can be read in its real
  layout with its components actually running, while staying out of the built site,
  the feed and the service worker's precache. One gotcha: **deleting an article's
  file needs `rm -rf node_modules/.astro` before the next build.** The content
  layer's store is `node_modules/.astro/data-store.json`, not the `.astro/` folder
  at the root, and it still holds the deleted entry otherwise — the build then fails
  rendering a file that is gone.
- `components/ArticleBody.astro` — the prose, and the **registry of components an
  article may embed**. They are handed to `<Content components={{ … }} />`, which MDX
  resolves for any capitalised tag the body does not import, so an article writes

      <Etude notes="1 3 5 1u" rhythm="e" mode="dorian" key="D" />

  with no import line above the first sentence — which is what keeps an article file
  frontmatter and prose and nothing else. A tag naming something not in the registry
  fails the build rather than rendering nothing. Keep the list short and add to it
  when Nico wants to embed something new. The file also holds the styling for what
  Markdown emits that `Layout.astro`'s global sheet has no rule for.
- `pages/articles/[article].astro` is the frame: title, date, and the article's
  `tools` as a `LinkList`. It writes no sentence of its own — everything a visitor
  reads is Nico's frontmatter or Nico's body. There is deliberately **no heading
  over the tools list**, because a heading would be a word he didn't write and a row
  of tool names needs no introducing; the list is named for a screen reader only.
- `pages/articles/index.astro` is **the one index on the site that is not a bare
  `LinkList`**, because an article has a date and `LinkListItem` has no room for one.
  Widening that component so a single list could carry a date and a summary would put
  two shapes into the thing every other section index uses, so this list has its own
  markup and nothing else changed. An empty collection renders the heading and
  nothing else: no "nothing here yet" line, which would be a sentence a visitor reads
  that Nico didn't write.
- `pages/rss.xml.ts` — `/rss.xml`, from the same query, with the discovery tag in
  `Layout.astro` and the item in the Share menu. The feed's own `description` is the
  site's tagline rather than a line written for the feed; it is Nico's to replace.
- **Code blocks.** `markdown.shikiConfig` in `astro.config.mjs` sets both themes and
  `defaultColor: false`, so Shiki emits its colours as CSS custom properties instead
  of baking one theme into inline styles. Without it a code block ships a hardcoded
  dark background that beats the site's tokens and renders dark on a light page.

**Writing an article is Nico's; scaffolding one is the `new-article` skill.** It
creates the file with frontmatter and an empty body, and stops.

### What isn't here

The site carries **no page about Nico**, and the About page was removed on purpose
after being built. The reasoning, so it isn't re-litigated or quietly undone:

- A visitor can infer plenty from the tools, the etudes and the printables — and
  now from what Nico writes about them. That is the amount he wants to say.
  Someone who wants to know him can look around.
- Being explicit about biography is a commitment he isn't making right now.
  "Not yet" is the state, not "forgotten".

So: do not add an About, Now, Uses, Contact or Links page, and do not put
biography, a location or a job history into any page's prose — not in a section
index, not in a `description` prop, and not into an article. If a change would
tell a visitor something about Nico rather than give them something to use, it
belongs to him to decide, and the answer today is no.

**The articles are not an exception to this; they are what makes it workable.** An
opinion Nico writes under his own name in `/articles/` is him choosing to say it. A
sentence about him that Claude puts on a page is not. The rule was never "the site
must say nothing" — it was "Claude says nothing for him".

The blog was removed with the About page, in `f4af6f4`, and came back in December
2026 as `/articles/`. See "Articles" under Architecture for what it is and why that
removal does not apply to it.

### Music subsystem

`src/music/` holds pure TypeScript logic modules imported by their Astro pages via `<script>`:

- `metronome/metronome.ts` — `Metronome`, a Web Audio scheduler (look-ahead scheduling with `setInterval`). Accepts a `skipPercent` to randomly drop beats.
- `drone/drone.ts` — `Drone` and `NOTES` (one octave C4–C5), one-shot `pluck()` and sustained `startNote`/`stopNote`. `drone.astro` computes the piano key layout in its frontmatter. The key colours are hardcoded, not CSS tokens, because white and black keys have to stay white and black in either theme.
- `vibrato/vibrato.ts` — `Vibrato`, a sustained tone whose pitch swings *below* the note and back up to it, plus the `SPEEDS` and `WIDTHS` preset tables. The note is the ceiling of the swing rather than its centre, which is what vibrato actually is, so the modulation is two nodes and not one: a sine LFO scaled to half the width plus a constant offset of *minus* half the width, summed into `detune` so the swing lands in `[-width, 0]` cents. Width is in cents because a finger's travel is a distance: it means the same thing on every note. Settings live in the query string.
- `ear-training/ear-training.ts` — derives the twenty-four keys from a tonic letter plus an accidental plus a mode (so a key is three values, not seven spellings), and returns the note pool for the selected octaves and the I–IV–V–I cadence that fixes the key. A key is described as all twelve semitones above its tonic, each marked diatonic or not, which is what lets the accidentals be a filter over one table rather than a second table. These tables are the only ones under `src/music/` that also reach the browser rather than resolving at build time, because the reader changes key while listening. Only *text* is rebuilt — the twelve answer buttons are markup, and both the solfège/letter choice and whether accidentals are in play are attributes (`data-labels`, `data-accidentals`) that CSS reads. Auto-play schedules each part from the length of the one before it, which the synth reports, so `setTimeout` only ever waits out silence. It answers by ear — `answerRun` climbs the notes in play from the tonic up to the question — and holds a screen wake lock while it runs.
- `synth.ts` — `ToneSynth`, single notes, chords and melodies placed on the audio clock rather than held by hand the way `Drone` is. Used by the ear trainer.
- `abc-track/` — `track.ts` is `Track`, one rendered tune that can be redrawn (`update`): notation, warnings, playback, and whichever of the download buttons and transpose row its markup carries. The ABC editor keeps one per tune; `components/AbcTrack.astro` is one drawn at build time, mounted by `abc-track.ts`. The component's only props are `abcText`, `transposition`, `audio` and `downloads`, because everything else abcjs understands is said in the ABC source itself. The source travels to the browser as data attributes and the component's `<script>` (hoisted and bundled once per page) hands it to abcjs; a page that redraws a track later gets it with `trackFor(root)`, which mounts on demand so script order does not matter. `transposition` shifts notation *and* playback: abcjs reads `visualTranspose` as a transposing-instrument offset and subtracts it back out of the MIDI, so the synth gets a matching `midiTranspose`. Playback samples come from `soundfont.ts`: a tune on the default piano plays from `public/soundfonts/FluidR3_GM/acoustic_grand_piano-mp3/` (the 88 notes, precached, ~2.2 MB, CC BY 3.0 with `CREDITS.txt` beside them), and a tune that names any other instrument fetches from abcjs's CDN at first Play, so only those are silent offline. A copy of the samples on the site needs `soundFontVolumeMultiplier: 3`, because abcjs recognises its own FluidR3 samples by URL and only boosts them there.
- `abc-editor/` — the ABC editor page's logic and its `localStorage` persistence.
- `etudes/lanes.ts` — the etude builder's four axes as things you can *tap*: each lane's
  vocabulary as data, one token as a record rather than a string, and the writer that
  spells that record the way `etude.ts` reads it. The grammar has one definition — the
  token regexes exported from `etude.ts` — and two directions, so a chip can never spell
  something its own lane cannot parse. Data only; `components/EtudeLane.astro` maps a
  chip to an element and a keypress to `applyKey`, and `keyState` is read back out of the
  token so a keypad cannot disagree with the chip it is editing.
- `etudes/props.ts`, `etudes/mount.ts` — the `<Etude>` component's interface and its browser side; see "The `<Etude>` component" below.
- `etudes/shelf.ts` — the builder's saved etudes, in `localStorage`. An etude is already a
  URL, so what is stored is a name and a query string and nothing else; every call is
  wrapped against a browser that throws on `localStorage`, and a shelf that cannot be read
  is empty rather than an error.
- `etudes/climb.ts` — the logic behind `components/AscendingDescending.astro`
  (*Ascending and Descending on a String*), with `climb-mount.ts` as its browser
  side: a figure of fingers
  (`1 3 2 4`) played in each position up one string, then backwards coming down. It
  writes an etude's fingered notes and hands them to `<Etude>`, so it is not a second
  generator. Positions are `positions.ts`'s, shared with `shift.ts`; the figure is
  ranks 1–4 within the hand's four notes, which is what lets "open string" add one window
  below first position (played 0 1 2 3) without changing the figure's length. A figure
  that reads the same backwards skips the top window on the way down. Violin and viola
  only — a cellist's hand and positions don't work this way.
- `etudes/positions.ts` — **where a finger is**: the left hand on violin and viola as a
  string, a position and a finger (a `Stop`), and the window of four scale steps under
  the hand. This was `climb.ts`'s and is now shared, because a shift is two of these and
  the rule for a shift's intermediate note is written in exactly those terms. Positions
  are diatonic; **position 0 is the open string**, the window below first position, and
  exists only when the open string is in the key. `handFor` resolves an instrument, a
  mode and a key offset once and then answers every question about where a finger goes,
  each with `null` rather than a throw, because the caller is the one with a message to
  write. Violin and viola only, for the reason `climb.ts` already gave.
- `etudes/shift.ts` — **shifting**, with `components/Shift.astro` as its interface and
  `shift-mount.ts` as its browser side. In real music a shift is invisible; practising
  one means breaking it open by sounding the note the sliding finger passes through, and
  that extra note is what this writes. Two ways to carry the hand, and the whole rule is
  `intermediateStop`, four lines: **old finger, old string** puts the intermediate on the
  old string, with the old finger, in the *new* position; **new finger, new string** puts
  it on the new string, with the new finger, in the *old* position. Going down is the
  same function with `from` and `to` swapped, and gives a different note — which is why
  it is a function and not something each etude writes out.

  The other half is `withShifts`, and it is the reusable one: **the rhythm and the bowing
  are stated over the *real* notes, and the intermediate is absorbed into the bow of the
  note it slides with, taking half of that note's time.** So the bow sequence is never
  altered by a shift (Nico's constraint), and because the stolen time comes out of the
  intermediate's own side, the real notes keep their places in the bar — including when
  the whole shift is slurred under one bow. `h h` with bowing `1` becomes `q q h` / `2 1`
  for ofos and `h q q` / `1 2` for nfns, which is exactly how an etude book prints it.
  A shift with one finger on one string is degenerate — the slide lands straight on its
  target — and writes no intermediate rather than a repeated pitch.

  `shiftEtude` is the shift-isolation etude: the shift, the shift back down, and a repeat
  sign, because isolating a shift means practising it both ways several times. The pivot
  note is written twice, once as the ascent's arrival and once as the descent's
  departure, since each shift is a gesture with its own intermediate and its own bow. A
  stop is one prop spelled `g1.3` — string, position, finger — rather than three, and
  `g0.0` is the open string. Ladders of shifts are Nico's to write; don't build them.
- `etudes/presets.ts` — rhythms and bowings **filed by figure length**, the way etude
  books print them: a rhythm has one value per note of the figure and declares its meter,
  a bowing's slurs divide the figure. Checked at module load, so a misfiled preset fails
  the build. Standalone: used by the climb and shift pages, *not* wired into the
  builder. The file under 2 is a shift's two real notes.
- `abc-pitch.ts` / `abc-key.ts` — `abcPitch` writes the letter and octave marks for a note *n* letters above written middle C; `TONIC_SPELLINGS` mirrors abcjs's own unconfigurable key-signature spellings.

#### Etudes

`src/music/etudes/` is the etude model, and **`<Etude>` is its interface**. The 418
pre-generated etude pages are gone; what survives is the model, and Nico intends to
write etudes again — by hand, as `<Etude>` elements on pages of his own.

##### The `<Etude>` component

`components/Etude.astro` renders one etude from **props that are the builder's
fields**: `title`, `notes`, `rhythm`, `bowing`, `articulation`, `mode`, `key`,
`instrument`, `octave`, `meter`, `tempo`, `length`, `repeat`, `bowMarks`, `startUpBow`,
plus `audio`/`downloads` for the track. All optional; a written etude says only what makes
it itself:

```astro
<Etude notes="1 3 5 1u" rhythm="e" bowing="2" mode="dorian" key="D" />
```

`key` is a tonic in the etude's mode (`"D"` with Dorian is D Dorian) or a semitone
offset. `repeat` closes the tune with `:|` and nothing else — in ABC a repeat with no
opening sign goes back to the beginning, and the beginning is where an exercise repeats
from. The etude is built at build time and **throws** if it does not build, so a bad
etude fails `npm run build` rather than shipping a blank staff.

**The builder is a form over these props, and must stay one.** It renders `<Etude id="etude"
downloads />` and redraws that same component in the browser (`etudes/mount.ts`). The
interface lives in one place, `etudes/props.ts`: `EtudeProps`, `ETUDE_DEFAULTS` (what the
builder opens on), `buildFromProps` (what both sides build with), `toSearch`/`fromSearch`
(the builder's query string, legacy links included) and `componentSource` (the builder's
"Copy as component", which writes the `<Etude … />` for what is on screen, defaults left
out). To change the interface, change `EtudeProps` and run `npm run check`: `EtudeSettings`
and `PARAM_NAMES` make a new prop a type error in the defaults, in `fromSearch`, and in the
builder's `readSettings` and `WRITERS` until each has handled it.

- `scale.ts` — the seven diatonic modes, as **rotations** of one parent scale rather than sets of intervals over a fixed tonic: the mode decides which letter degree 1 sits on (Ionian C, Dorian D, Aeolian A), so every unaltered degree is a white key, the tune is always written `K:C`, and there is no table of semitone offsets or key signatures per mode. `KEYS` resolves all 7 × 12 keys at build time, and each label comes from the *parent major* at that offset so the page and the staff can never disagree.
- `etude.ts` — what an etude *is*, and the generator that turns one into ABC. Notes, rhythm and bowing cycle independently and the tune runs until they realign (`cycleLength`), which is the whole premise: five notes against a rhythm of three against a bowing of two do not repeat for thirty notes. A **finger is part of its note**, written after it — `3.2` is degree 3, second finger. The notes are spelled for a phone keyboard: digits, letters, `.` and `,` only — `u`/`d` after a degree for an octave up or down, `s`/`b` in front for sharp or flat, `,` to join a double stop (`1.1,3.3`). Parsing is case-insensitive, since a phone capitalises the first letter of a field. `fromLegacyNotes` respells the old `1'`/`7,`/`1+3` syntax so bookmarked builder links still open. The **key** is a transposition handed to abcjs and picks a pitch *class* only; the **root octave** is the register the music is written in — keeping those apart is what lets changing the key never move the octave. The **articulation** cycles with the other axes, and is optional. A token that is a *word* may carry a trailing repeat count (`q14 h`), unambiguous because a rhythm letter is not a number; each count is capped at `MAX_NOTES` where it is read. A *leading* `3` on a rhythm token makes a triplet, expanded at parse time into one slot per note so nothing downstream knows about tuplets. A slot carries the duration it is *written* at and, separately, the time it *takes*, counted in thirds of a unit so a triplet member's two-thirds stays a whole number. `defineEtude` fills the generator's defaults; the ones a person sees are `ETUDE_DEFAULTS` in `props.ts`. The clef is one token on the key line and nothing more: in ABC a letter names an absolute pitch whatever clef is in force, which is the entire viola and cello story.
- `tables/` — the vocabularies the model and the keypads are built from, and nothing more. `instruments.ts`: an `Instrument` is violin, viola or cello — a clef, a default root octave, the open strings and the range the check reads. `rhythms.ts`: the five letters and their words, which is what the rhythm lane's keys are labelled with; `etude.ts` owns what each is *worth*. `articulations.ts`: the twelve techniques, two layers because **a symbol cannot name a bow stroke** — a dot is staccato on the string, spiccato off it or sautillé faster still — so each `Technique` declares the decoration drawn on every note *and* the short instruction written once above the run. **Fingerings are not a table**: a finger only means something against a particular note, so it is written on the note.

### What isn't in the etude code any more

There were **presets**: named patterns (`NOTE_PATTERNS`, `RHYTHMS`, `BOWINGS`,
`ARTICULATIONS` in a `presets/` folder, listed by `families.ts`), each with an
AI-written `description`, a page per family under `/music/presets/`, and a picker
on the builder that filled a lane from them. All of it is gone, and the reasoning
so it isn't rebuilt:

- A list of named patterns in the code is **someone else's answer to which
  patterns are worth having**, shipped to everyone who opens the page. The
  patterns worth keeping are the ones Nico built, and those go on the shelf
  (`shelf.ts`) under the names he gave them.
- The descriptions were the last body of prose on the site that wasn't his.

Nico has since brought rhythms and bowings back **on his terms**, as
`etudes/presets.ts`: filed by how many notes they cover, standalone rather than in
the builder, with no names and no descriptions — a preset is its own label. So:
**don't re-add a `Fill…` picker to the builder, a presets page, or names,
descriptions and blurbs on any table.** The lists in `presets.ts` and the figures
in `climb.ts` are a starting set for Nico to prune; don't grow them on your own. `ETUDE_DEFAULTS` in
`props.ts` is the one pattern in the code, because a tool has to open on
something playable. Etudes Nico writes by hand as `<Etude>` elements are his, and
are the intended way back for presets; don't write them for him. Git history has the lot (`f4af6f4` and before) if any of it
comes back.

### Printables subsystem

- `calendar/calendar.ts` — ISO-8601 week maths and the row builders; `calendar/years.ts` decides which years get pages (one back, three forward — each is a real precached page, so keep the range small). Rendered by `components/BookmarkTable.astro` and `BookmarkSheet.astro`, with `YearPicker.astro` as a pair of links.
- `booklet/mini-zine.ts` — the eight-page mini zine: one side of a landscape US Letter sheet, folded into a 2 × 4 grid with one slit along the middle crease, and collapsed into a booklet with no staples. It declares only the page layout (which page is in which panel, and which are upside down); the folds, the cut and each fold's direction are *derived*, because the paper is a single ring running through the pages in reading order — neighbouring panels are joined exactly when their pages are consecutive, a leaf folds printing-out, a spread folds printing-in. The module throws, failing the build, if a layout cannot form that ring.

  `components/MiniZine.astro` is the sheet: eight named slots, `page-1` to `page-8`, in reading order and written the right way up; it places them (through `MiniZinePanel.astro`), turns over the upside-down ones, numbers the inside pages and draws the cut. `MiniZineSteps.astro` is the screen-only folding instructions. What goes in the slots comes from `components/paper/`, which is shared with the planner: `Page` (a stack with a `gap`), `CoverTitle`, `Heading` (`page` or `section` level, with an optional write-in rule for a date), `Block` (a named region that shares the page's spare height), `Blank`, `Box`, `Rules` (ruled lines, optionally numbered or with a checkbox), `Table` (columns as data, empty rows or printed row labels, optionally on a fixed `cell` grid or with a spanning `group` column), `WritingBoxes` (田字格 squares), `KanaChart`, `GraphPage` (a page on a printed 5 mm grid) and `Grid` (dots or squares, drawn as an SVG pattern because CSS background hairlines drop out of print). Everything in the folder is sized in `em`, so the same part works at any sheet's scale — this sheet sets a panel's font size to a tenth of a printed inch, a planner sheet sets it in millimetres. Astro only accepts static slot names, which is why the eight panels are written out rather than mapped.

  Only one booklet survives, `/printables/sketchbook`. Its drawing prompts are
  AI-written placeholder content; they are Nico's to replace.

#### Planner

`/printables/planner/*` is the A5 binder: eighteen pages, each one A4 sheet except the calendex,
which is eight — a page may stack several `PlannerSpread`s, and each prints on its
own sheet.

The whole section rests on one arrangement, not on one paper size, which
`printables/planner/spread.ts` states and every component derives from: **a
sheet is printed landscape, cut once down the middle, and both halves are
punched along that cut.** A page punched on its *right* edge hangs to the left
of the rings, so the two halves of a sheet face each other in the binder — the
sheet is read as the spread it was laid out as. That is why a page's margins
mirror (the gutter is always the edge nearest the middle of the sheet), why
the gutter is wide (`PUNCH_DEPTH`, checked by `checkSheet` at build time), and
why the cut is drawn.

- **The paper is data.** A `SheetFormat` in `SHEETS` is a size in millimetres,
  how many pages across, a body size and the margins; `a4` (two A5 pages),
  `letter` (two half-letter) and `b5` (two B6) are there now, and another size
  is another entry and nothing else. A page prints on it with
  `<PlannerSpread sheet={SHEETS.b5}>`; the default is A4. `PUNCH_DEPTH` is not
  per-format, because it is a property of the punch rather than of the paper.
- `components/PlannerSpread.astro` is the sheet: a named slot per page, the
  mirrored margins, and the cut line with a tick at each edge, all derived from
  the format — the cut is drawn between the columns, so a one-column format
  draws none. It draws no hole positions: a 20-hole, a 6-ring and a 2-hole
  punch each have their own pitch, so the sheet keeps the gutter clear and lets
  the punch decide. It sets a panel's font size to the format's body size in
  millimetres, and every part in `components/paper/` is sized in `em` off that,
  which is what lets the same parts work at any sheet size and on a mini zine.
  The one string of CSS built by hand on the site is its `@page` rule: `size`
  cannot read a custom property and an Astro `<style>` cannot carry an
  expression, so the printed size is written out with `set:html`.
- **The printed sheet fits the page; it does not demand it.** `@page` asks for
  a paper size and the browser is not obliged to give it back: the paper loaded
  may be another size, a printer's own margins can shrink the printable area,
  and Chrome's **Scale** setting divides the page box by whatever percentage is
  in it — anything over spills onto a second, blank sheet, which is what a
  "Scale: Custom 150" left over from an earlier print job does. So in print the
  sheet keeps its proportions and takes the *smaller* of what it wants and what
  the page is (`min(100vh, …mm)`, less a fraction for rounding), and everything
  inside measures itself against the sheet's own width through a container
  query rather than against the paper. Changing that back to fixed millimetres
  is how the two-page bug comes back.

  **Testing this needs DevTools, not the CLI.** `google-chrome --print-to-pdf`
  silently shrinks a page to fit, so it reports one page whatever the CSS says.
  Drive `Page.printToPDF` over the debugging port instead, with
  `preferCSSPageSize: false`, explicit `paperWidth`/`paperHeight`, zero margins
  and a `scale` — that is the path the print dialog takes, and at `scale: 1.5`
  it reproduces the bug on the old CSS and prints one page on the new.
- **What fits is still a judgement.** Twenty ruled lines fit an A5 page and
  crowd a B6 one, and nothing can measure a page at build time. So a page that
  has outgrown its paper *shows* itself: panels clip only in print, and on
  screen an over-full page spills past the sheet's outline. Look at a sheet on
  screen after changing its size or adding rows to it. `WritingBoxes` is the
  exception that handles itself — it shrinks to the height left rather than
  spilling, because squares that stay square can.
- The sheets are **undated**: a month's days are printed (the 14th is the 14th
  in every year) but a year, a month name on a quarterly or a week number is a
  rule you write on. One page each, rather than a page per week per year. If
  dated variants are ever wanted, the shape to add is a *hybrid*: generated
  dates for the monthly, quarterly and yearly sheets, which are few pages, and
  the weekly left blank. Nico has flagged that as a maybe, not a plan.
- A spread earns its format when a row runs across the cut. The habit grid is
  the clearest case — days 1–16 on the left page, 17–31 on the right, one habit
  per row — and the calorie and mood sheets split a month the same way. Both
  pages of such a sheet carry the same heading, because identical headings are
  what keeps the rows at the same height on either side of the cut.
- The **recurring** sheets are one shape: a task per row, a period per
  column, and a cell to write *when* in that period it was done (a day of the
  month, a weekday), because the last time is what plans the next. They are
  deliberately **tight** — rows of 1.3 em, for small handwriting — because
  Nico would rather have few dense sheets than a stack: a year is eight
  sheets. `recurring` is yearly and quarterly stacked on the left page and
  twelve months on the right; `recurring-weekly` is the year's ISO weeks in
  two bands, each running across the cut (1–13 | 14–26, 27–39 | 40–53);
  `recurring-daily` is the habit grid at half height, two months to a sheet,
  ticked rather than written in. `printables/planner/periods.ts` holds the
  period columns. A heading row that is written in rather than printed (the
  years) takes `Table`'s `headHeight`.
- The **calendex** (`printables/planner/calendex.ts`) is the one sheet set laid
  on a fixed grid rather than filling its pages: `Table`'s `cell` prop makes
  every row one 5 mm cell and every column a whole number of them, so its
  tables line up like graph paper, and `paper/GraphPage.astro` prints that
  grid faintly behind them (an SVG pattern, whole cells only). Years and
  four years of quarters | two years of months — each year a run of rows with
  a cell beside it to write the year in, which is `Table`'s `group` prop (a
  leading column of `rowspan` cells, a heavier rule closing each run) — ISO weeks 1–26 | 27–53, then a month to a page with the
  days a month never has hatched out — sixteen A5 pages. It is drawn in two
  greys mixed from `--text` and `--bg` on a wrapper (`--ink` for lines and
  type, `--grid-ink` for the squares) rather than in black.
- `printables/planner/days.ts` holds that split (`dayRows`, `dayColumns`), so
  no page counts to 16 itself.
- `printables/japanese/kana.ts` is the gojūon as one table, not two: a row
  carries the romaji once with both spellings beside it, and the chart throws
  at build time if a row ever drifts out of step with its readings. Kana and
  kanji are set in `--font-ja`.

### Dates subsystem

`/dates/iso-8601` is the **ISO 8601 date explorer**, ported from an explorer Nico built
as a Claude artifact. **Every word on it is his, from that artifact** — the notes, the
row names, the pattern reference — so treat them like any other text of his: carry them
over, never reword or add to them.

- `dates/iso.ts` — the maths: the ten time frames (`LEVELS`), ISO weeks, stepping,
  writing a moment in each form, and `parse`, which reads every form the explorer shows
  back to its frame. **A moment is a wall-clock reading held in a `Date`'s UTC fields**,
  so nothing depends on the time zone of the browser or the build machine; only the
  "with UTC offset" rows take a zone, as a parameter (`zoneOffset`, through `Intl`).
- `dates/explorer.ts` — the view as data (`explorerView`): crumbs, facts, the
  representations table and a `Viz` per kind of frame. Its props are `at` (the frame,
  as any form `parse` reads) and an optional `point` inside it, which is what lets the
  trail keep "December 17 at 10:17" while you look at the year. **The query string is the
  store** (`?at=2026-03&t=2026-03-17T10:17:42`), and every cell is a real link carrying
  one, so an embedded explorer works without script by opening the page.
- `components/DateExplorer.astro` — the component; throws on an `at` it can't read.
  `dates/mount.ts` — `redrawExplorer`, which builds **the same elements** with
  `createElement`. These two are a pair: change one and change the other, and keep the
  class names, which are what the styles read. When both were written they produced
  identical DOM at every level; re-check that after touching either (render each level at
  build time on a scratch page, redraw it in the browser, compare). The styles are
  `is:global` under `.date-explorer` because redrawn elements carry no scope attribute,
  and use **container queries**, so the explorer stacks to whatever width it is given.
- `pages/dates/iso-8601.astro` — renders the component on the build day, then redraws it
  on today in the reader's zone. It adds the text box, "Now", the arrow keys and the
  pattern reference, intercepts the explorer's links to redraw without a reload
  (`pushState`, so Back works), and **breaks out of `--measure`** to the artifact's
  width, because two panels side by side don't fit a reading column.

### Timers subsystem

`src/timers/` holds the clocks behind `/timers/*`; `shared/countdown.ts` is the
pause-safe `Countdown` every timer but the stopwatch runs on. It keeps an end-time
timeout next to its 200 ms tick, because a hidden tab may run a repeating tick only
once a minute, and the finish is what the notification hangs on.

`shared/notify.ts` — the system notification sent when a timer finishes (and, for
the Pomodoro and interval timers, when each phase or interval does). They are
written to read on a **watch**: Android mirrors them to a paired Fitbit as the
title then the body, on a screen a few words wide with no glyphs for most emoji,
so a title is two or three words, a body one short sentence, and there are no
emoji. They go through the service worker's `showNotification`, because Android
Chrome throws on `new Notification()`; one tag per page with `renotify`, so a new
one replaces the last and still buzzes. Permission is asked on Start (it needs a
user gesture), a skipped phase sends nothing, and `components/TimerNotifications.astro`
is the one line under each timer saying whether notifications are on. The service
worker's `notificationclick` focuses the timer's tab.

`noise/noise.ts` — the noise machine: white, pink and brown static, with a sleep
timer (up to twelve hours) that fades out. It plays through an `<audio>` element looping a WAV rendered
in memory, **not** straight out of Web Audio, because a media element is what a
phone keeps playing with the screen off or the app in the background, and what the
Media Session API puts on the lock screen; iOS suspends a bare `AudioContext` on
lock. Pink and brown are filtered, so a buffer's end does not meet its start: each
loop is rendered a second long and the overhang crossfaded into the beginning,
which is what keeps the seam from clicking. Closing the tab still stops it —
nothing on a static site can play after its page is gone. No notification at the
end of the sleep timer, on purpose: it would wake the person it was for.

### `/llms.txt` — the site for an agent

`src/site/llms.ts` writes `/llms.txt` (routed by `src/pages/llms.txt.ts`, which follows
`rss.xml.ts`: a `GET` under `src/pages/` that returns something other than HTML). It
exists because of how Nico actually uses the site: he asks an AI to "make me something
with nicobako.com" and wants a **link back to nicobako.com**. An MCP endpoint cannot
serve that — MCP over HTTP is JSON-RPC over `POST` and a static host only answers `GET` —
but nothing needs serving, because eight pages take their whole state from the query
string, so **a URL is the API call**. The file is what lets an agent build one.

It is **not an index of the site**. An index says what exists; this says *which tool to
reach for given what was asked*, and how to spell that tool's URL. The routing section is
the point — the etude builder takes *patterns* and writes the music, the ABC editor takes
*the music itself*, and sight-reading is always the ABC editor because a drill is built to
repeat and reading practice must not.

**Written frame, generated inserts.** The judgement is written in `llms.ts`; every fact is
read out of the module that owns it — `PARAM_NAMES` and `ETUDE_DEFAULTS`, the climb and
shift defaults, the token regexes `etude.ts` exports, the vocabulary tables, and
`publishedArticles()` so drafts stay out for free. **Every example URL is built by calling
the real `toSearch`/`climbToSearch`/`shiftToSearch`**, so a published example cannot rot
into a dead link and a renamed parameter fails `npm run check`. Vibrato, ear training and
noise read their parameters inline in the page's own script and export no grammar, so
those three are written out by hand with a comment naming the page; bringing them onto
rule 5's shape would fix that.

**This is the one file where Claude writes explanatory sentences that reach the public,**
and the line it stays on is worth stating so it is not re-litigated or quietly widened.
`/llms.txt` is never rendered, never linked from the UI and has no reader but a machine,
so it sits with the code comments — the standing exception to the one rule, because it
explains how things work. That permits **operational routing only**: what a tool makes,
and when it applies. It does not permit a sentence about Nico, a biography, a location, or
any claim that a tool is good or worth using. A fixed route gets its label and its URL; an
article gets Nico's own `title`, his optional `description`, and its date. **Pages are
still not covered by this** — the exception is for machine-facing files, and a sentence a
visitor reads is as forbidden as it ever was.

Two things to check when changing it: the parameter tables are Markdown, so `choices()`
separates values with the one character a table cell cannot hold and `table()` escapes it
— an unescaped pipe silently splits the row. And a bad value does not 404 here; the page
loads and shows the problem by its control, so a wrong example fails quietly. Round-trip
every generated URL through its `fromSearch` after touching this.

### PWA subsystem

The site is an installable, offline-capable PWA. No PWA library is used —
`@vite-pwa/astro` only supports Astro ≤ 5 — so the three pieces are hand-rolled:

- `public/manifest.webmanifest` — name, colours, icons, and app shortcuts. Its
  `theme_color`/`background_color` must be the **light** theme values, since a
  manifest can only carry one of each (the per-scheme `<meta name="theme-color">`
  tags in `Layout.astro` still handle the browser UI). Audit `shortcuts` whenever
  a route is removed.
- `src/pwa/service-worker.js` — the service worker source. It is *not* bundled by
  Astro; `__CACHE_NAME__` and `__PRECACHE_MANIFEST__` are placeholders.
- `src/pwa/integration.mjs` — an Astro integration (registered in
  `astro.config.mjs`) that runs on `astro:build:done`, walks `dist/`, fills in
  those two placeholders, and writes `dist/sw.js`. The cache name is a hash of
  every built file, so each build installs a fresh cache and the `activate`
  handler deletes the previous one.
- `src/pwa/register.ts` — registration, imported by `Layout.astro`. Guarded by
  `import.meta.env.PROD`, because `sw.js` only exists in a build. Test the PWA
  with `npm run build && npm run preview`, never with `npm run dev`.

The whole site is precached (203 files, ~4.1 MB, of which 88 files and ~2.2 MB are
the piano samples), so every page works offline after the first visit. An article is
precached like any other page; a draft is not, since it never reaches `dist/`. An
embedded etude plays offline on the site's own piano; only a tune that sets another
instrument still needs abcjs's CDN — see `abc-track/` under "Music subsystem". `npm run build` prints the file count; check it when adding pages.
Caching is network-first for navigations, cache-first for hashed `/_astro/` assets,
and stale-while-revalidate for everything else same-origin. A navigation to a page
that was never cached falls back to `src/pages/offline.astro`.

Icons in `public/icons/` are PNG renders of `public/icon.svg` (rounded, for
`purpose: any`) and `public/icon-maskable.svg` (full-bleed, glyph inside the 80%
safe zone). Edit the SVG sources and re-render the PNGs if the mark changes.

### Theming conventions

- Syntax highlighting in an article's code blocks is the one place a third party wants to supply colours; `astro.config.mjs` makes Shiki hand them over as custom properties instead. See "Articles".
- All colours are CSS custom properties defined in `Layout.astro` (e.g. `--bg`, `--text`, `--muted`, `--border`, `--surface`, `--accent`, `--accent-text`), with `prefers-color-scheme: dark` overrides. Never hardcode colours in page or component files — consume the tokens.
- `--measure: 46rem` is the shared max-width used by header, main, and footer.
- `--font-ja` is the Japanese face used by the kana chart and the kanji sheet; most systems fall back to an installed CJK font on their own, but on a sheet meant to be copied by hand the letterforms are the content.
- Styles in page and component files are Astro-scoped by default; only `Layout.astro`'s `<style is:global>` affects the whole document.
- `build.inlineStylesheets: 'never'` in `astro.config.mjs` keeps stylesheets as shared, hashed files in `/_astro/` instead of inlining them. This mattered far more at 646 pages than at 29, but one cached stylesheet is still cheaper than a copy per page.
