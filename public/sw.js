const CACHE = "picu-exams-v120";
const APP_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png"];

self.addEventListener("install", (e) => {
  // No skipWaiting: the new worker waits until the user taps "Update now"
  // in the app, so a session is never interrupted mid-question.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_SHELL)));
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(request, response) {
  if (response.ok && new URL(request.url).origin === location.origin) {
    const copy = response.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return response;
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  const isNavigation = e.request.mode === "navigate";
  const isAppCode = /\.(?:js|css|html|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/");

  if (isNavigation || isAppCode) {
    // Network-first for the app shell and code, so updates appear immediately.
    // no-store bypasses the HTTP cache (GitHub Pages serves max-age=600).
    e.respondWith(
      fetch(e.request, { cache: "no-store" })
        .then((res) => putInCache(e.request, res))
        .catch(() =>
          caches.match(e.request, { ignoreSearch: true })
            .then((hit) => hit || (isNavigation ? caches.match("./index.html") : Response.error()))
        )
    );
    return;
  }

  // Cache-first for images/icons (offline question figures), refreshed in background.
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const network = fetch(e.request)
        .then((res) => putInCache(e.request, res))
        .catch(() => hit);
      return hit || network;
    })
  );
});
