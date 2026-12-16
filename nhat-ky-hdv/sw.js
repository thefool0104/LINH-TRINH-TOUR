const CACHE_NAME = "nhat-ky-hdv-v12";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json?v=12",
  "./icon.svg",
  "./css/styles.css?v=12",
  "./js/helpers.js?v=12",
  "./js/db.js?v=12",
  "./js/state.js?v=12",
  "./js/sync.js?v=12",
  "./js/views-today.js?v=12",
  "./js/views-ops.js?v=12",
  "./js/views-vault.js?v=12",
  "./js/modals.js?v=12",
  "./js/main.js?v=12"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "no-cache" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Network-first (revalidating HTTP cache) for same-origin app assets;
// falls back immediately to Cache Storage when offline.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  let reqUrl;
  try {
    reqUrl = new URL(event.request.url);
    if (reqUrl.origin !== self.location.origin) return;
  } catch (_) {
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === "navigate") return caches.match("./index.html");
          return undefined;
        })
      )
  );
});
