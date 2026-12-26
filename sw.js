/* Knowledge Nexus — service worker
   Caches the complete app shell so the workspace opens offline.
   Bump CACHE_VERSION whenever the shell changes in a release. */

const CACHE_VERSION = "knowledge-nexus-v1.1.2";

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/app.css",
  "./js/app.js",
  "./js/db.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/utils.js",
  "./js/pwa.js",
  "./js/editor.js",
  "./js/views/shared.js",
  "./js/views/dashboard.js",
  "./js/views/projects.js",
  "./js/views/vault.js",
  "./js/views/learning.js",
  "./js/views/journal.js",
  "./js/views/snippets.js",
  "./js/views/editor.js",
  "./js/views/analytics.js",
  "./js/views/data.js",
  "./assets/fonts/manrope-latin-wght-normal.woff2",
  "./assets/fonts/jetbrains-mono-latin-wght-normal.woff2",
  "./assets/fonts/chakra-petch-latin-600-normal.woff2",
  "./assets/icons/icon.svg",
  "./assets/icons/maskable.svg",
  "./assets/vendor/codemirror/codemirror.js",
  "./assets/vendor/codemirror/codemirror.css",
  "./assets/vendor/codemirror/mode/xml.js",
  "./assets/vendor/codemirror/mode/javascript.js",
  "./assets/vendor/codemirror/mode/css.js",
  "./assets/vendor/codemirror/mode/htmlmixed.js",
  "./assets/vendor/codemirror/mode/clike.js",
  "./assets/vendor/codemirror/mode/php.js",
  "./assets/vendor/codemirror/mode/python.js",
  "./assets/vendor/codemirror/mode/sql.js",
  "./assets/vendor/codemirror/mode/shell.js",
  "./assets/vendor/codemirror/mode/swift.js",
  "./assets/vendor/codemirror/mode/go.js",
  "./assets/vendor/codemirror/addon/simple.js",
  "./assets/vendor/codemirror/mode/rust.js",
  "./assets/vendor/codemirror/mode/ruby.js",
  "./assets/vendor/codemirror/mode/yaml.js",
  "./assets/vendor/codemirror/mode/markdown.js",
  "./assets/vendor/codemirror/addon/matchbrackets.js",
  "./assets/vendor/codemirror/addon/closebrackets.js",
  "./assets/vendor/codemirror/addon/active-line.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: try the network for the latest shell, fall back to the cached page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (await cache.match("./index.html")) || (await cache.match("./")) || Response.error();
        })
    );
    return;
  }

  // Static assets: serve from cache immediately, refresh quietly when online.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || network;
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
