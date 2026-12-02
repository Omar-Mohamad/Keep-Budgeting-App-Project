const CACHE_NAME = "keep-pwa-shell-v5";
const BASE_PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urlsToCache = new Set(self.__PRECACHE_ASSETS || BASE_PRECACHE_URLS);

      try {
        const htmlRes = await fetch("/index.html", { cache: "reload" });
        if (htmlRes.ok) {
          const htmlText = await htmlRes.clone().text();
          await cache.put(new Request("/index.html"), htmlRes.clone());
          await cache.put(new Request("/"), htmlRes);

          const assetMatches = htmlText.matchAll(
            /(?:src|href)=["'](\/assets\/[^"']+)["']/g,
          );
          for (const match of assetMatches) {
            urlsToCache.add(match[1]);
          }
        }
      } catch (err) {
        console.warn(
          "[SW] Failed to parse /index.html assets during install:",
          err,
        );
      }

      await Promise.all(
        Array.from(urlsToCache).map(async (url) => {
          if (url === "/" || url === "/index.html") return;
          try {
            const response = await fetch(url, { cache: "reload" });
            if (response.ok) {
              await cache.put(new Request(url), response);
            }
          } catch (err) {
            console.warn("[SW] Skipped precache URL:", url, err);
          }
        }),
      );
    })(),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept Microsoft Graph, Entra login, Google Fonts, or Vite dev HMR
  if (url.origin !== self.location.origin || url.pathname.startsWith("/@")) {
    return;
  }

  // Navigation requests: network-first with cached index.html fallback offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put("/index.html", copy));
          }
          return response;
        })
        .catch(
          async () => (await caches.match("/index.html")) || Response.error(),
        ),
    );
    return;
  }

  // Static assets (.css, .js, icons): cache-first with background refresh
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());

      return cached || networkFetch;
    }),
  );
});
