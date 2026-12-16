/**
 * Self-destructing service worker.
 *
 * The app no longer uses a service worker: app.js unregisters any that exist
 * and clears their caches on startup, to avoid iOS Safari cache-staleness bugs
 * that kept serving an old app shell. Nothing registers this file anymore.
 *
 * It exists only as a recovery path: a browser that still has an OLD caching
 * service worker registered will, on its next update check, fetch this script,
 * install it, wipe every cache, unregister itself, and reload open tabs — so a
 * stuck, stale install heals itself instead of needing a manual cache clear.
 */

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        try {
            const keys = await caches.keys();
            await Promise.all(keys.map((key) => caches.delete(key)));
        } catch (_) { /* ignore */ }

        try {
            await self.registration.unregister();
        } catch (_) { /* ignore */ }

        // Reload any open windows so they load fresh from the network.
        try {
            const clients = await self.clients.matchAll({ type: 'window' });
            for (const client of clients) {
                client.navigate(client.url);
            }
        } catch (_) { /* ignore */ }
    })());
});

// While briefly alive, never serve from cache — always go to the network.
self.addEventListener('fetch', (event) => {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
