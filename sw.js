// Offline support: app shell is precached; same-origin GETs are served cache-first and refreshed in the background.
const VERSION = "gymboard-v10"; // keep in sync with js/version.js
const SHELL = [
  "./", "index.html", "css/app.css", "manifest.webmanifest",
  "js/app.js", "js/version.js", "js/backup.js", "js/xlsx.js", "js/dom.js", "js/csv.js", "js/program.js", "js/stats.js", "js/store.js", "js/timer.js", "js/charts.js",
  "js/views/common.js", "js/views/today.js", "js/views/session.js", "js/views/program.js", "js/views/exercise.js", "js/views/progress.js", "js/views/settings.js",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/favicon-96.png",
  "templates/index.json", "templates/blank.csv", "templates/gymboard-template.xlsx",
];
// cache: "reload" skips the browser's HTTP cache, so a new version never precaches old files
self.addEventListener("install", e => {
  const fresh = u => new Request(u, { cache: "reload" });
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(SHELL.map(fresh));
    // every program template listed in the index, so templates work offline too
    const { templates } = await (await c.match("templates/index.json")).json();
    await c.addAll(templates.map(t => fresh(`templates/${t.file}`)));
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (req.mode === "navigate") return (await cache.match("index.html")) || Response.error();
    return Response.error();
  }));
});
