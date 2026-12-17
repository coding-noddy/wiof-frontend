/*
 * WIOF service worker: an offline page, nothing more.
 *
 * WIOF is always fetched from the network, exactly as without a service
 * worker; this never caches the site's pages, code or data, so a new
 * release is never held back. Only when a page can't load at all (no
 * connection) does it show /offline.html instead of the browser's error.
 * Installed apps (Android, from Google Play) need this to open cleanly offline.
 */
const CACHE = 'wiof-offline-v1';
const OFFLINE_URL = '/offline.html';
const OFFLINE_FILES = [OFFLINE_URL, '/offline.js', '/assets/app-icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(OFFLINE_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wiof-offline-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Page loads only. Everything else (code, images, Firebase) is left to the browser untouched.
  if (req.mode !== 'navigate') return;
  event.respondWith(
    fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error())
  );
});
