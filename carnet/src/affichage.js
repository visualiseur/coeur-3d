// Petits outils d'affichage communs au carnet et à la page soignant.

// À changer avec VERSION dans sw.js à chaque mise en ligne : c'est ce qui dit quelle version on a sous les yeux.
export const VERSION_APPLI = 53;

// Version 35 : deux copies du carnet à la même adresse de base, donc avec la même mémoire du téléphone :
// …/carnet/ (stable, pour les testeurs et le vrai carnet) et …/essai-carnet/ (zone d'essai, chaque changement y passe
// d'abord). La copie d'essai range tout sous des noms à part : elle ne lit ni n'écrit jamais le vrai carnet.
export const ESPACE = typeof location !== 'undefined' && location.pathname.includes('/essai-carnet/') ? 'essai-' : '';
export const COPIE_ESSAI = ESPACE !== '';
export const ADRESSE_STABLE = 'https://visualiseur.github.io/coeur-3d/carnet/';

// Version 35 : le questionnaire d'avis de l'appel à l'essai (Google Forms).
// Tant qu'il est vide, seul le groupe Facebook est proposé.
export const LIEN_AVIS = 'https://docs.google.com/forms/d/e/1FAIpQLSdr2qDtKfw6W8Zqo58SULKakqa5csh2XpyNkqLUJEqNUeleDA/viewform';
// Version 37 : le groupe Facebook des testeurs (privé, adhésion acceptée par l'administrateur).
export const LIEN_GROUPE = 'https://www.facebook.com/groups/1701930438391575';

/** Version 39 : la carte « Votre avis » en bas de l'accueil, courte : les deux boutons côte à côte. */
export function carteAvisAccueil() {
  return `<section class="carte">
    <div class="carte-tete"><span class="pastille primaire">${ic('avis')}</span><h2>Votre avis sur le carnet</h2></div>
    <p class="discret">C’est une version d’essai : dites ce qui est pratique, ce qui gêne, ce qui manque. Sans y écrire d’informations sur votre santé.</p>
    <div class="rangee" style="margin-top:12px">
      <a class="bouton" href="${ech(LIEN_GROUPE)}" target="_blank" rel="noopener">Groupe Facebook</a>
      ${LIEN_AVIS ? `<a class="bouton secondaire" href="${ech(LIEN_AVIS)}" target="_blank" rel="noopener">Questionnaire</a>` : ''}
    </div>
    <p class="discret" style="margin-top:6px">Le groupe est privé (compte Facebook nécessaire).${LIEN_AVIS ? ' Le questionnaire est anonyme, sans compte.' : ''}</p>
  </section>`;
}

/** Le bloc « Donner mon avis » (Réglages et questions fréquentes) : le groupe, et le questionnaire s'il existe. */
export function blocAvis() {
  return `<p class="discret">Ce qui est pratique, ce qui gêne, ce qui manque : votre avis aide à améliorer le carnet. Merci de ne pas y écrire d’informations sur votre santé.</p>
    <a class="bouton large" style="margin-top:10px" href="${ech(LIEN_GROUPE)}" target="_blank" rel="noopener">Le groupe Facebook des testeurs</a>
    <p class="discret" style="margin-top:6px">Groupe privé : il faut un compte Facebook, et votre demande pour le rejoindre est acceptée à la main.</p>
    ${LIEN_AVIS ? `<a class="bouton secondaire large" style="margin-top:12px" href="${ech(LIEN_AVIS)}" target="_blank" rel="noopener">Le questionnaire</a>
    <p class="discret" style="margin-top:6px">Sans compte et anonyme, 5 minutes environ. Aucune question sur votre santé.</p>` : ''}`;
}

export const ech = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const TRACES = {
  demarches: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.500 12.500l2.200 2.200 4.800-4.800"/>',
  personne: '<circle cx="12" cy="8" r="3.600"/><path d="M5 20c.800-3.800 3.600-5.800 7-5.800s6.200 2 7 5.800"/>',
  aide: '<circle cx="12" cy="12" r="9"/><path d="M9.600 9.400a2.500 2.500 0 0 1 4.800.900c0 1.700-2.400 2.200-2.400 3.700M12 17.200h.010"/>',
  avis: '<path d="M5 4.500h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-7l-4.500 3.500V17H5a2 2 0 0 1-2-2V6.500a2 2 0 0 1 2-2Z"/>',
  coeur: '<path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.9a4.3 4.3 0 0 1 7.5 2.6c0 5.400-7.500 10-7.500 10Z"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700"/>',
  fiche: '<rect x="5" y="4" width="14" height="17" rx="2.500"/><path d="M9 4.500V3h6v1.500M8.500 10h7M8.500 14h7M8.500 18h4"/>',
  balance: '<rect x="3.500" y="4" width="17" height="16" rx="4"/><path d="M8 9.500a5.700 5.700 0 0 1 8 0M12 9.500l1.500-2"/>',
  medicaments: '<rect x="3" y="8.500" width="18" height="7" rx="3.500" transform="rotate(-35 12 12)"/><path d="m9.300 8.100 5.400 7.800"/>',
  activite: '<circle cx="14.500" cy="5" r="2"/><path d="m6 21 3.500-6.500L8 11l3.500-3 3 3.500 3.500 1M11.500 8l-1 6 3.500 2.500V21"/>',
  alimentation: '<path d="M12 7.500c-3-2-7-.5-7 4 0 4.500 3 8.500 5 8.500 1 0 1.300-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.500 0-4.500-4-6-7-4ZM12 7.500c0-2 1-3.500 3-4"/>',
  dispositif: '<rect x="4" y="6" width="13" height="11" rx="4"/><path d="M17 11.500h1.500a2 2 0 0 1 2 2V19M7.500 11.500h2l1-2 1.500 4 1-2h1"/>',
  voyages: '<path d="m3 13 18-7-6 15-3-6.500L3 13Z"/>',
  maison: '<path d="M4 11.500 12 4l8 7.500V20h-5.500v-5h-5v5H4v-8.500Z"/>',
  telephone: '<path d="M6.500 3.500h3l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2 2C10.500 19.500 4.500 13.500 4.500 5.500a2 2 0 0 1 2-2Z"/>',
  calendrier: '<rect x="4" y="5.500" width="16" height="15" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  reglages: '<path d="M12 4v10.500M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  coche: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  chevron: '<path d="m9 5.500 6.500 6.500L9 18.500"/>',
  horloge: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  retour: '<path d="m14.500 5.500-6.500 6.500 6.500 6.500"/>',
  croix: '<path d="m6 6 12 12M18 6 6 18"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
  photo: '<rect x="3.500" y="7" width="17" height="12.500" rx="3"/><path d="M8.500 7l1.500-2.500h4L15.500 7"/><circle cx="12" cy="13.200" r="3.200"/>',
  goutte: '<path d="M12 3.500s6 6.200 6 10.500a6 6 0 0 1-12 0c0-4.300 6-10.500 6-10.500Z"/>',
  tabac: '<rect x="2.500" y="13" width="15" height="4" rx="1"/><path d="M13.500 13v4M20.500 13v4M19 4.500c0 2-1.500 2-1.500 4s1.500 2 1.500 4"/>',
  dossier: '<path d="M3.500 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.500Z"/>',
  points: '<circle cx="5" cy="12" r="1.300" fill="currentColor"/><circle cx="12" cy="12" r="1.300" fill="currentColor"/><circle cx="19" cy="12" r="1.300" fill="currentColor"/>',
  partager: '<path d="M8.500 9.500h-2a1.500 1.500 0 0 0-1.500 1.500v8a1.500 1.500 0 0 0 1.500 1.500h11a1.500 1.500 0 0 0 1.500-1.500v-8a1.500 1.500 0 0 0-1.500-1.500h-2M12 14.500V3.500M8.500 7 12 3.500 15.500 7"/>',
  ajouterEcran: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>',
  alerte: '<path d="M12 4 2.500 20h19L12 4ZM12 10v4.500M12 17.300v.2"/>',
};

export function ic(nom, taille = 20) {
  return `<svg width="${taille}" height="${taille}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRACES[nom] ?? ''}</svg>`;
}
