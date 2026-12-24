/// <reference lib="webworker" />

/**
 * Service worker source. This file is never bundled by Astro — the build
 * integration in `src/pwa/integration.mjs` reads it, substitutes the two
 * placeholders below with the real build output, and writes the result to
 * `dist/sw.js`.
 *
 * Caching strategy:
 *   - navigations   → network first, falling back to the precached page, then
 *                     to the offline page. Keeps HTML fresh, still works offline.
 *   - /_astro/*     → cache first. Those filenames contain a content hash, so a
 *                     cached copy can never be stale.
 *   - everything    → stale while revalidate. Instant response, refreshed in the
 *     else on origin   background (favicon, manifest, icons, …).
 *
 *   - abcjs's       → the site's own copy if it has the instrument, else cache
 *     samples          first, in a cache of their own that outlives a build.
 *                      Offline, a note that was never fetched is played on the
 *                      site's own piano instead of not at all.
 *
 * Every other cross-origin request is left alone entirely.
 */

// `self` is typed as a Window by the ambient DOM lib; this is what it really is.
const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const CACHE_NAME = '__CACHE_NAME__';
/** @type {string[]} */
const PRECACHE_URLS = __PRECACHE_MANIFEST__;
const OFFLINE_URL = '/offline/';

/**
 * How every lookup in the precache is made. `ignoreVary` is what makes the
 * site's scripts work offline: a host may answer with `Vary: Origin`, a module
 * script is requested with an `Origin` header, and the precache's own requests
 * have none — so without it the cache holds the script and refuses to return
 * it, and the page opens with nothing on it working. No file here differs by
 * request header, so there is nothing for `Vary` to protect.
 */
const MATCH = { ignoreSearch: true, ignoreVary: true };

/**
 * Where abcjs fetches every instrument but the piano (see
 * `src/music/abc-track/soundfont.ts`), the notes already fetched from there, and
 * the site's own copies, which are precached: the piano and the drum kit.
 * The samples never change, so their cache is not named after the build and
 * `activate` leaves it be.
 */
const REMOTE_SAMPLES = 'https://paulrosen.github.io/midi-js-soundfonts/FluidR3_GM/';
const SAMPLES_CACHE = 'nicobako-samples';
const LOCAL_SAMPLES = '/soundfonts/FluidR3_GM/';

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)),
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const names = await caches.keys();
			await Promise.all(
				names
					.filter((name) => name !== CACHE_NAME && name !== SAMPLES_CACHE)
					.map((name) => caches.delete(name)),
			);
			await sw.clients.claim();
		})(),
	);
});

// The page asks the waiting worker to take over as soon as a new build is
// installed, so an update lands on the next navigation instead of waiting for
// every tab to close.
sw.addEventListener('message', (event) => {
	if (event.data === 'SKIP_WAITING') {
		sw.skipWaiting();
	}
});

// A timer's notification (src/timers/shared/notify.ts) brings its page back to
// the front: the tab that is already running it if there is one, else a new one.
sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url = new URL(event.notification.data?.url ?? '/', sw.location.origin).href;

	event.waitUntil(
		(async () => {
			const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
			const open = windows.find((client) => client.url === url);
			if (open) return open.focus();
			return sw.clients.openWindow(url);
		})(),
	);
});

sw.addEventListener('fetch', (event) => {
	const request = event.request;

	// Range requests (media seeking) and anything that isn't a plain same-origin
	// GET go straight to the network.
	if (request.method !== 'GET' || request.headers.has('range')) return;

	if (request.url.startsWith(REMOTE_SAMPLES)) {
		event.respondWith(remoteSample(request));
		return;
	}

	const url = new URL(request.url);
	if (url.origin !== sw.location.origin) return;

	if (request.mode === 'navigate') {
		event.respondWith(networkFirst(request));
		return;
	}

	if (url.pathname.startsWith('/_astro/')) {
		event.respondWith(cacheFirst(request));
		return;
	}

	event.respondWith(staleWhileRevalidate(request));
});

/**
 * Fresh HTML when online; the precached copy of the page — or the offline
 * page — when not.
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function networkFirst(request) {
	const cache = await caches.open(CACHE_NAME);
	try {
		const response = await fetch(request);
		if (response.ok) cache.put(request, response.clone());
		return response;
	} catch (error) {
		const cached = await matchDocument(cache, new URL(request.url));
		if (cached) return cached;

		const offline = await cache.match(OFFLINE_URL, MATCH);
		if (offline) return offline;

		throw error;
	}
}

/**
 * A page can be precached under a slightly different URL than the one the
 * browser navigates to (`/music/drone` vs `/music/drone/`), so try the
 * equivalent forms before giving up.
 * @param {Cache} cache
 * @param {URL} url
 * @returns {Promise<Response | undefined>}
 */
async function matchDocument(cache, url) {
	const pathname = url.pathname;
	const withSlash = pathname.endsWith('/') ? pathname : `${pathname}/`;
	const candidates = [pathname, withSlash, `${withSlash}index.html`];

	for (const candidate of candidates) {
		const response = await cache.match(candidate, MATCH);
		if (response) return response;
	}

	return undefined;
}

/**
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function cacheFirst(request) {
	const cache = await caches.open(CACHE_NAME);
	const cached = await cache.match(request, MATCH);
	if (cached) return cached;

	const response = await fetch(request);
	if (response.ok) cache.put(request, response.clone());
	return response;
}

/**
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function staleWhileRevalidate(request) {
	const cache = await caches.open(CACHE_NAME);
	const cached = await cache.match(request, MATCH);

	const network = fetch(request)
		.then((response) => {
			if (response.ok) cache.put(request, response.clone());
			return response;
		})
		.catch(() => undefined);

	const response = cached ?? (await network);
	if (response) return response;

	return Response.error();
}

/**
 * One note abcjs asked its own host for. An instrument under `LOCAL_SAMPLES`
 * never leaves the site, so carrying another one is a matter of adding its
 * folder there. For the rest, the fallback is the same note on the piano: the
 * wrong instrument at the right pitch is still the tune. Drums are the
 * exception, because their "notes" are not pitches, and need no fallback since
 * the whole kit is here. Only a failed connection falls back; an answer from the
 * host, even a 404, is passed on as it is.
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function remoteSample(request) {
	const [folder, note] = new URL(request.url).pathname.split('/').slice(-2);
	const cache = await caches.open(CACHE_NAME);
	const local = await cache.match(`${LOCAL_SAMPLES}${folder}/${note}`, MATCH);
	if (local) return local;

	const samples = await caches.open(SAMPLES_CACHE);
	const cached = await samples.match(request.url, MATCH);
	if (cached) return cached;

	try {
		const response = await fetch(request);
		if (response.ok) await samples.put(request.url, response.clone());
		return response;
	} catch {
		const piano =
			folder === 'percussion-mp3'
				? undefined
				: await cache.match(`${LOCAL_SAMPLES}acoustic_grand_piano-mp3/${note}`, MATCH);
		return piano ?? Response.error();
	}
}
