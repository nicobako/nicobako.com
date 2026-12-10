// The articles' data layer: which ones exist, in what order, and how a date is
// written. It is kept out of the pages so that the index, an article and the feed
// all agree without repeating the query — three places deciding separately what
// counts as published is three places to get it wrong.

import { getCollection, type CollectionEntry } from "astro:content";

export type Article = CollectionEntry<"articles">;

/**
 * Every published article, newest first.
 *
 * An article with `draft: true` is kept out of a production build but shown by
 * `npm run dev`. That is the whole of the drafting workflow: a half-written article
 * can be read in its real layout, with its embedded components actually running,
 * while being invisible to the built site — and so to the service worker's precache
 * and to the feed, since both are built from `dist/`.
 */
export async function publishedArticles(): Promise<Article[]> {
  const articles = await getCollection("articles", ({ data }) =>
    import.meta.env.PROD ? !data.draft : true,
  );
  return articles.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

/** `2026-12-10` → `10 December 2026`. */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    // The frontmatter's date is a plain day with no time in it, so it is parsed as
    // midnight UTC. Formatting it in any other zone can print the day before.
    timeZone: "UTC",
  });
}

/** `2026-12-10`, for a `<time datetime>` attribute. */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
