/**
 * Service worker : met l'application en cache pour qu'elle démarre hors ligne.
 *
 * Il ne met en cache que les fichiers de l'application — jamais les données,
 * qui vivent dans localStorage et ne transitent par aucune requête.
 *
 * Après chaque modification des fichiers, incrémenter VERSION : c'est ce qui
 * déclenche le remplacement de l'ancien cache.
 */

const VERSION = "cadra-v5";

const COQUILLE = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./budget.js",
  "./demo.js",
  "./manifest.webmanifest",
  "./icones/icone-192.png",
  "./icones/icone-512.png",
  "./polices/plus-jakarta-sans-latin-400-normal.woff2",
  "./polices/plus-jakarta-sans-latin-500-normal.woff2",
  "./polices/plus-jakarta-sans-latin-600-normal.woff2",
  "./polices/plus-jakarta-sans-latin-700-normal.woff2",
  "./polices/plus-jakarta-sans-latin-800-normal.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION).then((cache) =>
      // Un fichier manquant ne doit pas faire échouer toute l'installation :
      // mieux vaut un cache incomplet qu'aucun service worker.
      Promise.allSettled(COQUILLE.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const requete = e.request;

  if (requete.method !== "GET") return;
  if (new URL(requete.url).origin !== self.location.origin) return;

  // Navigation : on tente le réseau d'abord, pour que la mise à jour arrive
  // dès qu'elle existe, et on retombe sur le cache hors ligne.
  if (requete.mode === "navigate") {
    e.respondWith(
      fetch(requete)
        .then((reponse) => {
          const copie = reponse.clone();
          caches.open(VERSION).then((c) => c.put("./index.html", copie));
          return reponse;
        })
        .catch(() => caches.match("./index.html").then((r) => r ?? caches.match("./")))
    );
    return;
  }

  // Le reste : cache d'abord, rafraîchi en arrière-plan.
  e.respondWith(
    caches.match(requete).then((enCache) => {
      const reseau = fetch(requete)
        .then((reponse) => {
          if (reponse.ok) {
            const copie = reponse.clone();
            caches.open(VERSION).then((c) => c.put(requete, copie));
          }
          return reponse;
        })
        .catch(() => enCache);

      return enCache ?? reseau;
    })
  );
});
