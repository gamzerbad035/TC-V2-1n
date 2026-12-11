const version = "coovanta-offline-till-v1";
const assets = ["index.html", "terminal.css", "terminal.js", "sw.js"].map(
  (path) => new URL(path, self.registration.scope).href,
);
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(assets))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  if (event.request.method === "GET" && assets.includes(event.request.url))
    event.respondWith(
      caches
        .open(version)
        .then(
          async (cache) =>
            (await cache.match(event.request)) || fetch(event.request),
        ),
    );
});
