/* Brew Brawl service worker. The build fills in the versions and file lists. */
const SHELL = 'brew-brawl-shell-__SHELL_VERSION__';
// Kept across releases that do not change the art, so a deploy does not cost players another download
const ASSETS = 'brew-brawl-assets-__ASSET_VERSION__';
const SHELL_URLS = __SHELL_URLS__;
const ASSET_URLS = __ASSET_URLS__;
const SLOW_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await (await caches.open(SHELL)).addAll(SHELL_URLS);
      const assets = await caches.open(ASSETS);
      const have = new Set((await assets.keys()).map((req) => req.url));
      const missing = ASSET_URLS.filter((url) => !have.has(new URL(url, self.location.href).href));
      // One failed picture must not cancel the install; it is fetched when needed
      await Promise.allSettled(missing.map((url) => assets.add(url)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // The host may keep caches of its own on this domain: only touch ours
      const old = (await caches.keys()).filter((key) => key.startsWith('brew-brawl-') && key !== SHELL && key !== ASSETS);
      await Promise.all(old.map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

/** Newest copy first; the saved one when offline or when the network takes too long. */
async function networkFirst(req, key) {
  const network = fetch(req).then(async (res) => {
    if (res.ok) await (await caches.open(SHELL)).put(key, res.clone());
    return res;
  });
  network.catch(() => {});
  const saved = await caches.match(key);
  if (!saved) return network;
  const timeout = new Promise((resolve) => setTimeout(resolve, SLOW_MS, saved));
  return Promise.race([network.then((res) => (res.ok ? res : saved)), timeout]).catch(() => saved);
}

async function cacheFirst(req) {
  const saved = await caches.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.status === 200) {
    const copy = res.clone();
    const cache = await caches.open(new URL(req.url).searchParams.has('v') ? ASSETS : SHELL);
    cache.put(req, copy).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Query strings (?demo, ?_t) share one saved copy
  if (req.mode === 'navigate') event.respondWith(networkFirst(req, './'));
  else if (url.pathname.includes('/gameconfig/')) event.respondWith(networkFirst(req, url.origin + url.pathname));
  else event.respondWith(cacheFirst(req));
});
