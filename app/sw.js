// Service worker : l'app s'ouvre hors connexion. Les fichiers de l'app sont servis depuis le cache
// puis mis à jour en arrière-plan ; les tuiles de carte et Supabase passent par le réseau.
const VERSION = 'reflexion-v3';
const FICHIERS = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png',
  'donnees/patinoires.json',
  'vendor/preact.mjs', 'vendor/hooks.mjs', 'vendor/htm.mjs', 'vendor/jspdf.umd.min.js',
  'js/app.js', 'js/etat.js', 'js/stockage.js', 'js/compte.js',
  'js/domaine/enumerations.js', 'js/domaine/temps.js', 'js/domaine/modeles.js', 'js/domaine/calculs.js',
  'js/domaine/statistiques.js', 'js/domaine/parseur.js', 'js/domaine/sauvegarde.js', 'js/domaine/catalogue.js',
  'js/ui/commun.js', 'js/ui/compte.js', 'js/ui/saison.js', 'js/ui/stats.js', 'js/ui/carte.js',
  'js/ui/reglages.js', 'js/ui/rapport.js', 'js/ui/video.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Les liens de connexion (#access_token, ?code=) arrivent sur la page : la servir comme les autres.
  const requete = url.pathname.endsWith('/') ? new Request(new URL('./', self.registration.scope)) : e.request;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const enCache = await cache.match(requete, { ignoreSearch: true });
    const reseau = fetch(e.request).then((r) => {
      if (r.ok && r.type === 'basic') cache.put(requete, r.clone());
      return r;
    }).catch(() => enCache);
    return enCache ?? reseau;
  }));
});
