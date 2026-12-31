// La page fonctionne sans internet. Avec internet, c'est toujours la dernière version qui s'ouvre.
// Seuls les fichiers de la page passent ici, jamais une vidéo.
const NOM = 'joysymbols', FICHIERS = ['./', 'style.css', 'donnees.js', 'moteur.js', 'prise.js', 'mediabunny.min.js', 'aac.min.js', 'page.js', 'FiraSansCondensed-Medium.ttf', 'FiraSansCondensed-SemiBold.ttf', 'JetBrainsMono.woff2', 'icone.svg', 'icone.png', 'page.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NOM).then(c => c.addAll(FICHIERS))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NOM);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; } catch { return await c.match(e.request, { ignoreSearch: true }) ?? Response.error(); }
  })());
});
