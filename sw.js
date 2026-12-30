const CACHE_PREFIX = "reiseliste-becca-";
const CACHE = CACHE_PREFIX + "v2";
const SCOPE = new URL(self.registration.scope);
const HOME = new URL("./", SCOPE).href;
const SHELL = new URL("index.html", SCOPE).href;
const ASSETS = [
  SHELL,
  ...["manifest.webmanifest", "icon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]
    .map(path => new URL(path, SCOPE).href)
];
const ASSET_URLS = new Set(ASSETS.slice(1));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function loadPage(request) {
  const cache = await caches.open(CACHE);
  // Prefer the newest HTML online; preserve the last working copy offline.
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok && (response.headers.get("content-type") || "").includes("text/html")) {
      try { await cache.put(SHELL, response.clone()); }
      catch (error) { console.warn("Offline-Kopie konnte nicht aktualisiert werden:", error); }
      return response;
    }
    return (await cache.match(SHELL)) || response;
  } catch (error) {
    return (await cache.match(SHELL)) || Response.error();
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin) return;
  // Only intercept the app's own HTML entry points and assets.
  const path = url.origin + url.pathname;
  if (request.mode === "navigate" && (path === HOME || path === SHELL)) {
    event.respondWith(loadPage(request));
    return;
  }
  if (ASSET_URLS.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(request)) || fetch(request);
    })());
  }
});
