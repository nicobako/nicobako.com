// Asks the browser to keep this site's storage (localStorage, IndexedDB and the
// service worker's cache) when the device runs low on space. Without it, storage
// is "best-effort": Chrome may evict a little-used origin whole, which would take
// the etude shelf and the ABC editor's tunes with it. Persisted storage is only
// removed by the person clearing it.
//
// Asked only from the installed app. Chrome and Safari grant or refuse silently,
// but Firefox answers persist() with a permission prompt, and a prompt on every
// first visit in a browser tab would be a nuisance. Running installed is the
// signal that someone means to keep using the site, and it is also the case
// Chrome grants automatically. persisted() is checked first so the request is
// made once rather than on every load.
async function requestPersistentStorage(): Promise<void> {
	if (!navigator.storage?.persist) return;
	const installed =
		window.matchMedia('(display-mode: standalone)').matches ||
		window.matchMedia('(display-mode: fullscreen)').matches ||
		window.matchMedia('(display-mode: minimal-ui)').matches;
	if (!installed) return;
	try {
		if (await navigator.storage.persisted()) return;
		await navigator.storage.persist();
	} catch {
		// Refused or unsupported: storage stays best-effort, which is how it began.
	}
}

window.addEventListener('load', () => void requestPersistentStorage());

// Registers the service worker emitted by the build (see integration.mjs).
// There is no `sw.js` during `astro dev`, so registration only happens in
// production builds — run `npm run build && npm run preview` to exercise it.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
	window.addEventListener('load', async () => {
		try {
			const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

			// When a new build installs alongside an existing controller, let it
			// take over right away. Pages already open keep the assets they
			// loaded; the next navigation gets the new build.
			registration.addEventListener('updatefound', () => {
				const installing = registration.installing;
				if (!installing) return;

				installing.addEventListener('statechange', () => {
					if (installing.state === 'installed' && navigator.serviceWorker.controller) {
						installing.postMessage('SKIP_WAITING');
					}
				});
			});
		} catch (error) {
			console.error('Service worker registration failed', error);
		}
	});
}
