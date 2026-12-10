---
name: new-article
description: Scaffold a new article for /articles/, or publish a drafted one. Use whenever Nico wants to start writing a post, an article or a write-up about something on this site — and whenever he says an article is ready to go live.
---

# New article

The articles are where Nico says why the tools exist. Everything else on this site
is a thing that works and says nothing; an article is the sentence next to it.

**Read this before doing anything else: you are building the file, not the
article.** The whole of your job is an empty page with the right frontmatter on
it. See "The one rule" in CLAUDE.md — the `---` fence in an `.mdx` file is the
line, and below it is Nico's and only Nico's.

## 1. Find out what it's about

Ask, unless he has already said:

- What is the article about? You need a title only — his words, not a title you
  invent from the topic. If he gives you a subject rather than a title, ask for
  the title or use the subject verbatim and tell him it is a placeholder for him
  to change.
- Which tools on the site does it cover? There may be several, or none.

Don't ask more than that. An outline, an angle, a structure, a "what are the key
points you want to hit" — none of that is yours to gather, and asking for it
invites you to write the thing.

## 2. Create the file

Slug the title (lowercase, hyphens) and write
`src/content/articles/<slug>.mdx` containing **frontmatter and nothing else**:

```mdx
---
title: What He Called It
date: 2026-12-10
draft: true
---
```

`date` is today. `draft: true` always — a new article is not published by the act
of being created.

That is the entire file. No `description`, no `tools`, no heading, no comment, no
blank section to fill in. Anything beyond those four lines is something for him to
delete, and a placeholder is the exact failure the blog was removed for in
`f4af6f4`.

If he gave you tools in step 1, add the `tools` block too — it is structure, not
prose, and the labels are his words:

```mdx
tools:
  - label: Etude Builder
    href: /music/etude-builder
```

## 3. Tell him what's available, in the terminal

Print this to him. **Do not write any of it into the file.**

- `description:` — one optional sentence. It shows under the title on
  `/articles/`, becomes the page's meta description, and is the item's summary in
  the feed. Leaving it out is fine; the index just shows the title and date.
- `tools:` — a list of `{label, href}`, rendered as link rows at the foot of the
  article. Add or change them any time.
- A component can be embedded in a paragraph with **no import line**:

  ```mdx
  <Etude notes="1 3 5 1u" rhythm="e" mode="dorian" key="D" />
  ```

  The etude builder's **Copy as component** button writes that tag for whatever is
  on screen, so he can build the etude he wants and paste it in rather than
  working out the props. `<AbcTrack>` is available the same way. Anything else
  needs adding to the registry in `src/components/ArticleBody.astro` first — offer
  to do that, it is frame work and it is yours.
- `npm run dev` shows drafts; `npm run build` leaves them out. So he can read it in
  place, in the real layout, with the embedded components actually running, while
  it stays off the built site, out of the feed and out of the offline cache.

## 4. Stop

Say the file is ready and where it is. Then **stop.**

Do not write a first line to get him going. Do not suggest an outline. Do not
offer to draft it, sketch it, rough it out or "put something down he can edit" —
an edited draft of yours is still your words wearing his name, which is the thing
this whole section exists to prevent. If he asks you outright to write it, say
plainly that the prose is his and offer the parts that are yours: the structure,
an embedded component, the styling, the publishing.

An empty body is the job done correctly, not a job half done.

## Publishing one

When he says an article is ready:

1. Remove `draft: true` from the frontmatter.
2. Set `date` to today, unless he wants the date he started it.
3. `npm run check` and `npm run build`. Confirm it appears in `dist/articles/` and
   in `dist/rss.xml`.
4. Hand off to the `commit-push` skill.

## Deleting one

`rm` the file, then **`rm -rf node_modules/.astro` before the next build.** The
content layer's store is `node_modules/.astro/data-store.json` — not the `.astro/`
folder at the root, which is only generated types — and it still holds the deleted
entry otherwise, so the build fails trying to render a file that is gone.
