// Service worker : ouvre l'appli instantanément depuis le cache, puis la met à jour en arrière-plan.
// Après une mise à jour sur GitHub, la nouvelle version s'affiche à l'ouverture SUIVANTE.
const PREFIXE = "politique-";
const CACHE = PREFIXE + "v8";
const FICHIERS = ["./", "index.html", "config.js", "riche.js", "app.js", "qr.js", "partage.js", "mode-emploi.js", "synchro.js", "manifest.json", "icone-192.png", "icone-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(FICHIERS.map(f => c.add(new Request(f, { cache: "reload" })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  // on ne supprime que NOS anciens caches (la généalogie est sur la même adresse jean2nnn.github.io)
  e.waitUntil(caches.keys()
    .then(noms => Promise.all(noms.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const moteur = url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/");
  if (url.origin !== self.location.origin && !moteur) return;

  e.respondWith(caches.open(CACHE).then(async cache => {
    const enCache = await cache.match(req, { ignoreSearch: true });
    if (enCache && moteur) return enCache;          // le moteur Firebase est versionné : inutile de le revérifier
    const maj = fetch(req, moteur ? undefined : { cache: "no-cache" }).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (enCache) { e.waitUntil(maj); return enCache; }
    return (await maj) || Response.error();
  }));
});
