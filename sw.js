const CACHE = "xn-cache-v2";
const URLS = [
 "index.html",
 "css/style.css",
 "css/addons.css",
  "css/profile.css",
 "js/storage.js",
 "js/api.js",
 "js/memory.js",
 "js/character.js",
 "js/voice.js",
 "js/chat.js",
 "js/app.js",
 "manifest.json"
];

self.addEventListener("install", function(e) {
  e.waitUntil(
    caches.open(CACHE).then(function(cache) {
      return cache.addAll(URLS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function(e) {
  e.waitUntil(
    caches.keys().then(function(names) {
      return Promise.all(
        names.filter(function(n) { return n !== CACHE; }).map(function(n) { return caches.delete(n); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function(e) {
  e.respondWith(
    caches.match(e.request).then(function(resp) {
      return resp || fetch(e.request);
    })
  );
});
