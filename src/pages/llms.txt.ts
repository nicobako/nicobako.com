// `/llms.txt` — the site described for an AI agent: which tool to reach for, and how to
// spell its URL. See `src/site/llms.ts` for what goes in it and why it is allowed to hold
// sentences no page here may.
//
// `src/pages/rss.xml.ts` is the shape this follows: a `GET` under `src/pages/` that
// returns something other than HTML, resolved once at build time. Astro writes it to
// `dist/llms.txt`, where the service worker's walk picks it up like any other file.
import type { APIRoute } from "astro";
import { llmsText } from "../site/llms.ts";

export const GET: APIRoute = async () =>
  new Response(await llmsText(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
