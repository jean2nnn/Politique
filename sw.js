// Service worker : permet d'ouvrir l'appli hors ligne.
const PREFIXE = "politique-";
const CACHE = PREFIXE + "v5";
const FICHIERS = ["./", "index.html", "config.js", "app.js", "qr.js", "partage.js", "mode-emploi.js", "synchro.js", "manifest.json", "icone-192.png", "icone-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(FICHIERS.map(f => c.add(f).catch(() => {}))))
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

  const reseau = () => fetch(req, moteur ? undefined : { cache: "no-cache" }).then(res => {
    if (res.ok) { const copie = res.clone(); caches.open(CACHE).then(c => c.put(req, copie)); }
    return res;
  });
  // moteur Firebase : cache d'abord ; fichiers de l'appli : réseau d'abord
  e.respondWith(moteur
    ? caches.match(req).then(r => r || reseau())
    : reseau().catch(() => caches.match(req, { ignoreSearch: true })));
});
