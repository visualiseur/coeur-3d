// Mode hors ligne : les fichiers de l'application sont gardés sur l'appareil.
// Changer VERSION à chaque mise en ligne, sinon les appareils gardent l'ancienne version.
// Version 35 : la copie d'essai (…/essai-carnet/) a ses propres caches, la copie stable (…/carnet/) les siens.
const ESPACE = self.location.pathname.includes('/essai-carnet/') ? 'essai-' : '';
const VERSION = `${ESPACE}carnet-coeur-52`;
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

// Version 52 : le réseau d'abord, la copie gardée seulement sans internet (ou réseau trop lent).
// Avant, la copie gardée passait d'abord : un téléphone qui avait déjà ouvert une page voyait l'ancienne version
// à l'ouverture suivante (sur iPhone, l'ancien bouton « Ouvrir dans Chrome » donnait « lien non valide »).
const ATTENTE_MAX_MS = 4000;

function copieGardee(requete) {
  return caches.match(requete, { ignoreSearch: true });
}

self.addEventListener('fetch', (e) => {
  const requete = e.request;
  if (requete.method !== 'GET') return;
  const adresse = new URL(requete.url);
  const portee = new URL('./', self.location.href);
  // Seulement les fichiers du carnet : le reste (sites officiels, visualiseur 3D…) passe sans le service worker.
  if (adresse.origin !== portee.origin || !adresse.pathname.startsWith(portee.pathname)) return;

  e.respondWith((async () => {
    const reseau = fetch(requete, { cache: 'no-cache' }).then(async (reponse) => {
      if (reponse.ok && reponse.type === 'basic') {
        const cache = await caches.open(VERSION);
        await cache.put(new Request(adresse.origin + adresse.pathname), reponse.clone());
      }
      return reponse;
    });
    reseau.catch(() => {}); // évite une erreur « non traitée » quand la copie gardée a déjà répondu
    const lent = new Promise((resoudre) => setTimeout(resoudre, ATTENTE_MAX_MS));
    try {
      const premier = await Promise.race([reseau, lent]);
      if (premier) return premier;
      // Réseau trop lent : la copie gardée si elle existe, sinon on continue d'attendre le réseau.
      return (await copieGardee(requete)) ?? (await reseau);
    } catch {
      const garde = await copieGardee(requete);
      if (garde) return garde;
      // Page ouverte sans internet et jamais gardée : l'accueil du carnet plutôt qu'une erreur.
      if (requete.mode === 'navigate') return (await caches.match('./index.html')) ?? Response.error();
      return Response.error();
    }
  })());
});
