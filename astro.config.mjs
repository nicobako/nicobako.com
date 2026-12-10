// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import pwa from './src/pwa/integration.mjs';

// https://astro.build/config
export default defineConfig({
	// Absolute URLs: the canonical link tags, the Open Graph URLs and every link
	// inside /rss.xml, which a feed reader cannot resolve relatively.
	site: 'https://nicobako.com',
	// MDX is the articles' format: an .mdx body is Nico's prose and nothing else, and
	// a component can be embedded in a paragraph of it (see 'Articles' in CLAUDE.md).
	integrations: [mdx(), pwa()],
	// Astro's default inlines any stylesheet under 4 KB, which put a byte-identical
	// copy of Layout's global CSS (5.7 KB) into all 562 pages. Extracting it instead
	// cuts the built HTML from 9.01 to 7.22 MB — the generated etude and printable
	// variants are most of the page count, so a shared, cached stylesheet is worth
	// the extra request far more here than on a site with a handful of pages.
	// Code blocks in articles. Shiki's default is one theme baked into inline styles,
	// which would put a hardcoded dark background on a light page and break the site's
	// one styling rule: consume the tokens, never hardcode a colour. `defaultColor:
	// false` makes it emit both themes as CSS custom properties instead and write no
	// colour of its own, so ArticleBody decides what is used when — the token colours
	// come from Shiki, the frame around them from the site's own tokens.
	markdown: {
		shikiConfig: {
			themes: { light: 'github-light', dark: 'github-dark' },
			defaultColor: false,
		},
	},
	build: { inlineStylesheets: 'never' },
});
