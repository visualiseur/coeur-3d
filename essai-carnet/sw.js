// Mode hors ligne : les fichiers de l'application sont gardés sur l'appareil.
// Changer VERSION à chaque mise en ligne, sinon les appareils gardent l'ancienne version.
// Version 35 : la copie d'essai (…/essai-carnet/) a ses propres caches, la copie stable (…/carnet/) les siens.
const ESPACE = self.location.pathname.includes('/essai-carnet/') ? 'essai-' : '';
const VERSION = `${ESPACE}carnet-coeur-46`;
const FICHIERS = [
  './', './index.html', './soignant.html', './installer.html', './faq.html', './styles.css', './icone.svg', './icone-192.png', './icone-512.png', './apple-touch-icon.png', './manifest.webmanifest',
  './src/app.js', './src/store.js', './src/modele.js', './src/courbe.js', './src/dates.js', './src/photos.js', './src/documents.js', './src/alimentation.js', './src/sel-aliments.js', './src/sel-eaux.js', './src/annuaire-demarches.js',
  './src/fiches-demarches.js', './src/transmission.js', './src/qr.js', './src/affichage.js', './src/soignant.js', './src/installation.js', './src/page-installation.js', './src/page-faq.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Seulement les anciens caches du carnet : le visualiseur 3D, sur la même adresse, a les siens (version 15).
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith(`${ESPACE}carnet-coeur-`) && n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((garde) => garde ?? fetch(e.request)));
});
