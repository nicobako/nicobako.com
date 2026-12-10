// /rss.xml — the articles' feed. `@astrojs/rss` writes the XML (the escaping, the
// dates, the self link); this file only says what goes in it. Drafts are excluded by
// `publishedArticles`, as they are everywhere else.
//
// `site` must be set in astro.config.mjs: `rss()` throws without it, because a feed
// reader cannot resolve a relative URL.
//
// The feed's own `description` is the site's tagline rather than a line written for
// the feed, because a line written for the feed would be a line a reader reads that
// Nico didn't write. It is his to replace when he wants the feed to say something of
// its own.
import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { publishedArticles } from "../articles/articles.ts";

export const GET: APIRoute = async (context) =>
  rss({
    title: "Nico Bako — Articles",
    description: "Nico Bako's digital cornucopia",
    site: context.site!,
    customData: "<language>en</language>",
    items: (await publishedArticles()).map((article) => ({
      title: article.data.title,
      description: article.data.description,
      pubDate: article.data.date,
      link: `/articles/${article.id}/`,
    })),
  });
