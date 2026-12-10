// Content collections.
//
// The articles are the one part of this site whose content is *authored* rather than
// computed — everything else here is a tool whose content is its own output. So the
// loader reads files off disk and this schema is only the frontmatter each article
// has to carry.
//
// The division of labour this schema encodes, and the reason it is so small: the
// frontmatter is structural and Claude may write it; the body below it is Nico's
// prose and Claude may never write a word of it. Every field here is therefore a
// *fact about* the article (when, what it points at, whether it is ready) rather
// than anything a reader reads as writing — except `title` and `description`, which
// are Nico's sentences and are his to fill in.

// `z` is imported from zod rather than re-exported from `astro:content`, which is
// deprecated in Astro 6 (and emits a hint on `npm run check`). The version is pinned to
// the range Astro itself depends on, so there is one zod in the tree.
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "zod";

const articles = defineCollection({
  // The filename is the slug, and nested folders are allowed, so an article can be
  // filed under a subject later without its URL being decided here.
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/articles" }),
  schema: z.object({
    title: z.string(),
    // `date: 2026-12-10` in the frontmatter arrives as a Date, via zod's coercion.
    date: z.coerce.date(),
    // Optional on purpose. A new article is scaffolded with frontmatter and nothing
    // else, and nothing in it should be a placeholder waiting to be deleted — so an
    // article with no description simply shows none. When present it is one
    // sentence: it sits under the title on the index, and is the page's meta
    // description and its entry in the feed.
    description: z.string().optional(),
    // The tools an article is about. A list, because an article may well cover
    // several — the shift page and the etude builder are one story. Spelled as a
    // label and an href rather than a path looked up in a table, because the label
    // is a word a visitor reads, which makes it Nico's, which means it belongs in
    // his file.
    tools: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
    // Kept out of a production build but visible in `npm run dev`, so a half-written
    // article can be read in place, in the real layout, without being published or
    // precached.
    draft: z.boolean().default(false),
  }),
});

export const collections = { articles };
