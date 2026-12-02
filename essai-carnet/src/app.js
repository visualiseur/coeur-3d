// Écrans du carnet. Règle fondatrice : l'application ne décide jamais.
// Elle affiche ce qui a été écrit, par qui et quand ; elle ne juge aucune valeur et ne calcule aucun seuil.

import { THEMES, CHAMPS, MOMENTS, CHAMP_OUBLI, DISPOSITIF } from './modele.js';
import * as store from './store.js';
import { geometrie } from './courbe.js';
import * as depot from './photos.js';
import * as coffre from './documents.js';
import { GROUPES, POUR_LE_GOUT, SOURCES, CHAMPS_DE_LA_FICHE, RELU_LE } from './alimentation.js';
import { FAMILLES_SEL, VERSION_CIQUAL } from './sel-aliments.js';
import { EAUX, VERSION_CIQUAL_EAUX } from './sel-eaux.js';
import { DEPARTEMENTS, ANNUAIRE_LU_LE } from './annuaire-demarches.js';
import { SITUATIONS, FICHES_LUES_LE, FORMULAIRES, ficheParId, fichesDeSituation } from './fiches-demarches.js';
import { deballerTout, contientDesConsignes } from './transmission.js';
import { VERSION_APPLI, ech, ic, ESPACE, COPIE_ESSAI, ADRESSE_STABLE, blocAvis, carteAvisAccueil } from './affichage.js';
import { situation, navigateurIntegre, estIphone, estInstalle, explicationsInstallation, peutProposer, proposer, quandInstallationChange, copierAdresseCarnet, TEXTE_COPIE_IMPOSSIBLE, AVERTISSEMENT } from './installation.js';
import { versIso, dateLongue, dateCourte, dateTresCourte, ajouterJours, numeroJour } from './dates.js';

const CLE = `${ESPACE}carnet-coeur`; // version 35 : « essai-carnet-coeur » dans la copie d'essai
const VUES = [
  { id: 'aujourdhui', libelle: 'Accueil', icone: 'soleil' },
  { id: 'poids', libelle: 'Poids', icone: 'balance' },
  { id: 'alimentation', libelle: 'Alimentation', icone: 'alimentation' },
  { id: 'liquides', libelle: 'Liquides', icone: 'goutte' },
  { id: 'seances', libelle: 'Séances', icone: 'activite' },
  { id: 'medicaments', libelle: 'Médicaments', icone: 'medicaments' },
];
// « Ma fiche » n'est plus dans la barre du bas : on y va depuis l'accueil.
// « soignant » : dans le carnet, les fiches reçues des soignants. Le soignant, lui, remplit soignant.html (versions 13 et 14).
// « remplir » : la fiche de sortie recopiée en une fois (version 17).
// « documents » : le coffre à documents (version 21).
// « demarches » : le suivi des démarches et les contacts du département (version 42).
const ROUTES = [...VUES.map((v) => v.id), 'fiche', 'soignant', 'remplir', 'documents', 'demarches'];

// ---------- État ----------

// ---------- Protection des données (version 28) ----------
// 1. Un carnet illisible au démarrage n'est jamais écrasé : il est d'abord recopié à part, sous une clé
//    « carnet-coeur-illisible-… », que la personne peut enregistrer dans un fichier. Si la copie échoue,
//    le carnet n'enregistre plus rien (l'original reste intact).
// 2. Un enregistrement raté se dit à l'écran, et le changement n'est pas affiché comme fait.
// 3. Chaque enregistrement note la version de l'appli qui l'a fait. Une version plus ancienne (restée un instant
//    en mémoire du téléphone après une mise à jour) n'écrit plus par-dessus : elle effacerait ce qu'elle ne connaît pas.

const PREFIXE_ILLISIBLE = `${CLE}-illisible-`;
const CLE_VERSION_ECRITURE = `${CLE}-ecrit-par-version`;
const alertes = { ecriture: '', brouillon: '', versionRecente: false };
let ecritureBloquee = false;

function charger() {
  let brut;
  try {
    brut = localStorage.getItem(CLE);
  } catch (e) {
    console.error('Stockage de l’appareil inaccessible', e);
    alertes.ecriture = 'Ce navigateur ne laisse pas le carnet enregistrer sur ce téléphone (navigation privée ?). Ce que vous notez sera perdu à la fermeture.';
    return store.etatVide();
  }
  if (!brut) return store.etatVide();
  try {
    return store.valider(JSON.parse(brut));
  } catch (e) {
    console.error('Carnet illisible dans le stockage de l’appareil', e);
    // Écrit par une version plus récente : il n'est pas abîmé, cette version-ci est trop ancienne pour le lire.
    // Rien n'est copié ; l'écriture est bloquée par versionPlusRecenteAEcrit().
    if (versionPlusRecenteAEcrit()) return store.etatVide();
    try {
      // Rouvrir l'appli sans rien noter ne refait pas une copie identique à chaque fois.
      const dejaGardee = Object.keys(localStorage).some((k) => k.startsWith(PREFIXE_ILLISIBLE) && localStorage.getItem(k) === brut);
      if (!dejaGardee) localStorage.setItem(`${PREFIXE_ILLISIBLE}${Date.now()}`, brut);
    } catch (erreurCopie) {
      // Pas de place pour la copie : on n'écrit plus rien, pour ne pas écraser l'original.
      console.error('Copie du carnet illisible impossible', erreurCopie);
      ecritureBloquee = true;
    }
    return store.etatVide();
  }
}

/** Les copies de carnets illisibles gardées sur l'appareil : [{ cle, quand }]. */
function copiesIllisibles() {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(PREFIXE_ILLISIBLE))
      .map((cle) => ({ cle, quand: Number(cle.slice(PREFIXE_ILLISIBLE.length)) || 0 }))
      .sort((a, b) => a.quand - b.quand);
  } catch { return []; }
}

/** Vrai si une version plus récente de l'appli a déjà enregistré le carnet sur ce téléphone. */
function versionPlusRecenteAEcrit() {
  try { return Number(localStorage.getItem(CLE_VERSION_ECRITURE)) > VERSION_APPLI; } catch { return false; }
}

/** Version 35 : dans la copie d'essai, un bandeau sur chaque écran dit où est le vrai carnet. */
function bandeauCopieEssai() {
  if (!COPIE_ESSAI) return '';
  let ancien = false; // un carnet noté ici avant la version 35 est resté sous les noms du vrai carnet
  try { ancien = Boolean(localStorage.getItem('carnet-coeur')) && carnetSansRien(); } catch { /* rien */ }
  return `<div class="bandeau zone-essai">${ic('alerte', 20)}<div class="corps"><b>Zone d’essai.</b> Les nouveautés passent ici avant d’aller dans le vrai carnet. Ce qui est noté ici reste à part.
    ${ancien ? '<br><b>Votre carnet n’a pas disparu :</b> il est dans le vrai carnet.' : ''}<br><a href="${ADRESSE_STABLE}">Ouvrir le vrai carnet</a></div></div>`;
}

function texteAlertes() {
  const blocs = [bandeauCopieEssai()].filter(Boolean);
  if (ecritureBloquee) {
    blocs.push(`<div class="bandeau alerte-donnees">${ic('alerte', 20)}<div class="corps"><b>Votre carnet n’a pas pu être lu, et il n’y a pas de place pour en garder une copie.</b> Pour ne rien écraser, le carnet n’enregistre plus rien. Libérez de la place sur le téléphone, puis rouvrez le carnet.<br><button data-action="telecharger-illisible-direct">Enregistrer le carnet illisible dans un fichier</button></div></div>`);
  }
  const copies = copiesIllisibles();
  if (copies.length) {
    const quand = copies[copies.length - 1].quand;
    blocs.push(`<div class="bandeau alerte-donnees">${ic('alerte', 20)}<div class="corps"><b>Le ${quand ? dateCourte(versIso(new Date(quand))) : ''}, votre carnet n’a pas pu être lu.</b> Il n’a pas été effacé : une copie est gardée sur ce téléphone. Enregistrez-la dans un fichier et gardez-le : il pourra être réparé. Si vous avez une sauvegarde, vous pouvez aussi la reprendre (trois points en haut à droite).<br>
      <button data-action="telecharger-illisible">Enregistrer la copie dans un fichier</button> · <button data-action="oublier-illisible">J’ai gardé le fichier, retirer ce message</button></div></div>`);
  }
  if (alertes.versionRecente) {
    blocs.push(`<div class="bandeau alerte-donnees">${ic('alerte', 20)}<div class="corps"><b>Une version plus récente du carnet a été ouverte sur ce téléphone.</b> Celle-ci est ancienne : pour ne rien effacer, elle n’enregistre plus rien.<br><button data-action="recharger">Ouvrir la version récente</button></div></div>`);
  }
  if (alertes.ecriture) {
    blocs.push(`<div class="bandeau alerte-donnees">${ic('alerte', 20)}<div class="corps"><b>Pas enregistré.</b> ${ech(alertes.ecriture)}<br><button data-action="fermer-alerte:ecriture">Fermer ce message</button></div></div>`);
  }
  if (alertes.brouillon) {
    blocs.push(`<div class="bandeau alerte-donnees">${ic('alerte', 20)}<div class="corps"><b>La fiche commencée n’est plus gardée au fur et à mesure.</b> ${ech(alertes.brouillon)}</div></div>`);
  }
  return blocs.join('');
}

/** Met les messages à jour sans redessiner l'écran (une saisie en cours n'est pas interrompue). */
function majAlertes() {
  const zone = document.getElementById('alertes');
  if (zone) zone.innerHTML = texteAlertes();
}

const MESSAGE_PLACE = 'Le téléphone manque peut-être de place. Faites une sauvegarde (trois points en haut à droite), puis libérez de la place (photos, vidéos, applis) et recommencez.';

// ---------- Couleurs de l'appli (version 25) ----------
// Un goût, pas une donnée de santé : gardé sur l'appareil à part du carnet (ni dans la sauvegarde, ni effacé avec lui).
const CLE_COULEURS = `${CLE}-couleurs`;
const PALETTES = [
  { id: 'lagon', nom: 'Lagon', barre: '#0e6b6f' },
  { id: 'prune', nom: 'Prune et pêche', barre: '#6a3f74' },
  { id: 'indigo', nom: 'Indigo et lilas', barre: '#4a3bc4' },
  { id: 'soleil', nom: 'Coucher de soleil', barre: '#bb5238' },
];
function paletteChoisie() {
  let id = '';
  try { id = localStorage.getItem(CLE_COULEURS) ?? ''; } catch { /* stockage refusé : couleurs d'origine */ }
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
function appliquerPalette(id) {
  const palette = PALETTES.find((p) => p.id === id) ?? PALETTES[0];
  if (palette.id === 'lagon') delete document.documentElement.dataset.palette; else document.documentElement.dataset.palette = palette.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.barre);
  return palette;
}
function choisirPalette(id) {
  const palette = appliquerPalette(id);
  try { localStorage.setItem(CLE_COULEURS, palette.id); } catch (e) { console.error('Couleurs non enregistrées', e); }
}
appliquerPalette(paletteChoisie().id);

let etat = charger();
if (versionPlusRecenteAEcrit()) alertes.versionRecente = true;
let photos = new Map(); // identifiant du médicament → image, chargées au démarrage
const ui = { vue: vueDepuisAdresse(), feuille: null, periode: 30, erreur: '', recherche: '', rechercheEau: '', famillesOuvertes: new Set(), themesOuverts: new Set(['coeur']), momentsOuverts: new Set(), peseesOuvertes: false, messageFiche: '' };

function vueDepuisAdresse() {
  const id = location.hash.slice(1);
  return ROUTES.includes(id) ? id : 'aujourdhui';
}

/**
 * Enregistre le carnet sur l'appareil. Renvoie vrai si c'est fait.
 * Sinon le carnet affiché reste celui d'avant (rien n'est montré comme noté s'il ne l'est pas) et un message le dit.
 */
function enregistrer(nouvelEtat) {
  if (visite) { etat = nouvelEtat; return true; } // visite guidée : le carnet d'exemple reste en mémoire, rien n'est écrit
  if (ecritureBloquee) { majAlertes(); return false; }
  if (versionPlusRecenteAEcrit()) { alertes.versionRecente = true; majAlertes(); return false; }
  try {
    localStorage.setItem(CLE, JSON.stringify(nouvelEtat));
    localStorage.setItem(CLE_VERSION_ECRITURE, String(VERSION_APPLI));
  } catch (e) {
    console.error('Enregistrement impossible', e);
    alertes.ecriture = `Le dernier changement n’a pas pu être enregistré sur ce téléphone. ${MESSAGE_PLACE}`;
    majAlertes();
    return false;
  }
  etat = nouvelEtat;
  if (alertes.ecriture) { alertes.ecriture = ''; majAlertes(); }
  notePremierUsage();
  return true;
}

const ECHEC_ENREGISTREMENT = 'Pas enregistré sur ce téléphone : voyez le message en haut de l’écran.';

const aujourdhui = () => versIso();
const maintenant = () => new Date().toISOString();

// ---------- Brouillon de la fiche (version 17) ----------
// Ce qui est tapé dans « Remplir ma fiche » est gardé sur l'appareil à chaque frappe, à part du carnet :
// un geste « retour » ou une appli fermée par erreur ne fait rien perdre. Effacé quand la fiche est enregistrée.

const CLE_BROUILLON = `${CLE}-brouillon`;

function lireBrouillon() {
  try {
    const b = JSON.parse(localStorage.getItem(CLE_BROUILLON));
    return b && typeof b === 'object' && b.saisie && typeof b.saisie === 'object' ? b : null;
  } catch { return null; }
}

function sauverBrouillon(saisie) {
  const commenceLe = lireBrouillon()?.commenceLe ?? maintenant();
  try {
    localStorage.setItem(CLE_BROUILLON, JSON.stringify({ commenceLe, saisie }));
    if (alertes.brouillon) { alertes.brouillon = ''; majAlertes(); }
  } catch (e) {
    console.error('Brouillon non gardé', e);
    if (!alertes.brouillon) { alertes.brouillon = 'Le téléphone manque peut-être de place. Enregistrez votre fiche dès que possible (bouton en bas de l’écran).'; majAlertes(); }
  }
}

// ---------- Suivi de la sauvegarde (version 28) ----------
// Gardé sur l'appareil à part du carnet : { derniere, depuis, plusTard } (dates AAAA-MM-JJ). Voir store.rappelSauvegarde.

const CLE_SAUVEGARDE = `${CLE}-sauvegarde`;

function lireSuiviSauvegarde() {
  try { const s = JSON.parse(localStorage.getItem(CLE_SAUVEGARDE)); return s && typeof s === 'object' ? s : {}; } catch { return {}; }
}

function ecrireSuiviSauvegarde(changement) {
  try { localStorage.setItem(CLE_SAUVEGARDE, JSON.stringify({ ...lireSuiviSauvegarde(), ...changement })); } catch (e) { console.error('Suivi de la sauvegarde non gardé', e); }
}

/** Vrai si le carnet contient autre chose que l'exemple fictif. */
const vraiesDonnees = () => !etat.exemple && !carnetSansRien();

/** Le premier jour où le carnet contient de vraies données : point de départ du premier rappel. */
function notePremierUsage() {
  if (!vraiesDonnees() || lireSuiviSauvegarde().depuis) return;
  ecrireSuiviSauvegarde({ depuis: versIso() });
  // Première vraie donnée : on demande aussi au navigateur de ne pas effacer seul le carnet (défaut 6 de l'audit).
  coffre.demanderPersistance();
}

const ilYA = (jours) => (jours === 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : `il y a ${jours} jours`);

function texteDerniereSauvegarde() {
  const { derniere } = lireSuiviSauvegarde();
  if (!derniere) return 'Aucune sauvegarde faite depuis ce téléphone.';
  const jours = numeroJour(aujourdhui()) - numeroJour(derniere);
  return `Dernière sauvegarde : ${ilYA(jours)}${jours > 1 ? `, le ${dateCourte(derniere)}` : ''}.`;
}

/** Le téléphone sait-il envoyer un fichier à une autre appli (mail, Drive, messagerie) ? */
function peutEnvoyerUnFichier() {
  try { return Boolean(navigator.canShare?.({ files: [new File(['{}'], 'essai.json', { type: 'application/json' })] })); } catch { return false; }
}

// Safari efface les données d'un site qui n'est pas sur l'écran d'accueil après 7 jours d'utilisation de Safari
// sans l'ouvrir (règle de WebKit, 2020). Un carnet ajouté à l'écran d'accueil n'est pas concerné.
const estIphoneNonInstalle = () => estIphone() && !estInstalle();
const TEXTE_IPHONE = 'Sur iPhone, ajoutez le carnet à l’écran d’accueil (bouton Partager de Safari, puis « Sur l’écran d’accueil ») et ouvrez-le toujours par cette icône : sinon Safari peut effacer le carnet après quelques jours sans l’ouvrir.';
const CLE_AVIS_IPHONE = `${CLE}-avis-iphone`;

/** Dit dans Réglages si le navigateur a promis de ne pas effacer le carnet seul quand la place manque. */
async function afficherProtection() {
  const el = document.getElementById('etat-protection');
  if (!el || !navigator.storage?.persisted) return;
  try {
    el.textContent = (await navigator.storage.persisted())
      ? 'Ce navigateur s’est engagé à ne pas effacer le carnet de lui-même quand la place manque.'
      : 'Ce navigateur ne s’est pas engagé à garder le carnet si la place manque : la sauvegarde est d’autant plus utile.';
  } catch { /* rien à dire */ }
}

/** Le contenu d'une sauvegarde complète (carnet, photos, documents). */
async function contenuSauvegarde() {
  const docs = await documentsPourSauvegarde();
  return store.exporter(etat, maintenant(), Object.fromEntries(photos), docs);
}

function noterSauvegardeFaite() {
  ecrireSuiviSauvegarde({ derniere: aujourdhui(), plusTard: '' });
}

/** Carte de l'accueil : rappel de sauvegarde (un fait, une date), et l'avis iPhone. */
function carteProtection() {
  if (!vraiesDonnees()) return '';
  const rappel = store.rappelSauvegarde(lireSuiviSauvegarde(), aujourdhui());
  let avisIphone = false;
  // La carte d'installation dit déjà de mettre le carnet sur l'écran d'accueil.
  try { avisIphone = estIphoneNonInstalle() && !carteInstallation() && localStorage.getItem(CLE_AVIS_IPHONE) !== 'vu'; } catch { /* rien */ }
  if (!rappel && !avisIphone) return '';
  return `<section class="carte carte-brouillon">
      <div class="carte-tete"><span class="pastille ambre">${ic('dossier')}</span><h2>${rappel ? (rappel.jamais ? 'Aucune sauvegarde de mon carnet' : `Dernière sauvegarde ${ilYA(rappel.jours)}`) : 'Garder mon carnet sur iPhone'}</h2></div>
      ${rappel ? `<p class="discret">${rappel.jamais ? `Vous utilisez le carnet depuis ${rappel.jours} jours sans sauvegarde.` : ''} Si le téléphone est perdu, changé ou vidé, le carnet disparaît. Une sauvegarde est un fichier à garder ailleurs : dans vos mails, sur un ordinateur, une clé.</p>
        <div class="rangee" style="margin-top:12px"><button class="bouton" data-action="${peutEnvoyerUnFichier() ? 'partager-sauvegarde' : 'exporter'}">Faire une sauvegarde</button><button class="bouton neutre" data-action="sauvegarde-plus-tard">Plus tard</button></div>` : ''}
      ${avisIphone ? `<p class="discret" style="margin-top:${rappel ? 12 : 0}px">${TEXTE_IPHONE}</p><button class="lien-discret" data-action="avis-iphone-vu">J’ai compris</button>` : ''}
    </section>`;
}

// ---------- Installer le carnet (version 33) ----------
// Une carte en haut de l'accueil tant que le carnet n'est pas ouvert par son icône. Dans le navigateur de Facebook,
// elle dit d'abord d'en sortir (on ne peut pas la masquer : ce qui y est noté risque de ne pas être gardé).
const CLE_INSTALLATION = `${CLE}-installation-plus-tard`;

function carteInstallation() {
  if (visite) return '';
  const cas = situation();
  if (cas === 'installe' || cas === 'ordinateur') return '';
  const integre = cas === 'integre';
  if (!integre) {
    try { const d = localStorage.getItem(CLE_INSTALLATION); if (d && d > ajouterJours(aujourdhui(), -7)) return ''; } catch { /* rien */ }
  }
  const bouton = cas === 'android' && peutProposer();
  return `<section class="carte carte-installation${integre ? ' integre' : ''}">
      <div class="carte-tete"><span class="pastille ${integre ? 'corail' : 'primaire'}">${ic(integre ? 'alerte' : 'telephone')}</span><h2>${integre ? `Ouvrez le carnet dans ${estIphone() ? 'Safari' : 'Chrome'}` : 'Installer le carnet sur ce téléphone'}</h2></div>
      <p class="discret">${integre
        ? `Vous êtes dans le navigateur de ${ech(navigateurIntegre())} : ici, le carnet ne peut pas s’installer, et ce que vous noteriez pourrait ne pas être gardé.`
        : 'Une icône avec vos autres applis : le carnet s’ouvre d’un toucher, même sans connexion.'}</p>
      <div class="rangee" style="margin-top:12px">
        ${bouton ? '<button class="bouton" data-action="installer-carnet">Installer</button>' : ''}
        <button class="bouton${bouton ? ' secondaire' : ''}" data-action="ouvrir:installation">${integre ? 'Comment faire' : 'Comment installer'}</button>
        ${integre ? '' : '<button class="bouton neutre" data-action="installation-plus-tard">Plus tard</button>'}
      </div>
    </section>`;
}

function feuilleInstallation() {
  return `<div class="feuille-tete"><h2>Installer le carnet</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <div class="bloc">${explicationsInstallation()}</div>`;
}

function effacerBrouillon() {
  try { localStorage.removeItem(CLE_BROUILLON); } catch { /* rien à faire */ }
}

// ---------- Petits outils d'affichage ----------

const nombre = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** « Écrit par … le … » : toujours affiché, même incomplet, pour que le manque se voie. */
function origine(version) {
  const qui = version.auteur ? `Écrit par ${ech(version.auteur)}` : 'Auteur non renseigné';
  const quand = version.date ? `le ${dateCourte(version.date)}` : 'date non renseignée';
  return `${qui} · ${quand}`;
}

function etiquetteReevaluation(version) {
  if (!version.reevaluerLe) return '';
  return store.estAReevaluer(version, aujourdhui())
    ? `<span class="etiquette ambre">${ic('horloge', 14)} À réévaluer depuis le ${dateCourte(version.reevaluerLe)}</span>`
    : `<span class="etiquette neutre">À réévaluer le ${dateCourte(version.reevaluerLe)}</span>`;
}

function parole(idChamp) {
  const v = store.consigneCourante(etat, idChamp);
  if (!v) return '';
  return `<div class="parole"><div class="texte">${avecTelephones(v.valeur)}</div><div class="origine">${origine(v)}</div>${etiquetteReevaluation(v)}</div>`;
}

// Version 30 : un numéro de téléphone écrit dans un texte devient un lien d'appel (Urgence, contacts de la fiche).
// Numéros français : 03 87 00 00 00, 03.87.00.00.00, 0387000000, +33 3 87 00 00 00. Rien d'autre n'est deviné.
const MOTIF_TELEPHONE = /(?<![\d+])(?:\+33[\s.-]?(?:\(0\)[\s.-]?)?|0)[1-9](?:[\s.-]?\d{2}){4}(?!\d)/g;
/** Les numéros trouvés dans un texte : [{ texte tel qu'écrit, numero à composer }]. */
const telephonesDans = (t) => [...String(t ?? '').matchAll(MOTIF_TELEPHONE)].map((m) => ({ texte: m[0], numero: m[0].replace(/\(0\)/, '').replace(/[^\d+]/g, '') }));
/** Le texte échappé, chaque numéro devenu un lien d'appel. */
function avecTelephones(t) {
  const brut = String(t ?? '');
  let html = '', depuis = 0;
  for (const m of brut.matchAll(MOTIF_TELEPHONE)) {
    html += ech(brut.slice(depuis, m.index)) + `<a class="lien-appel" href="tel:${m[0].replace(/\(0\)/, '').replace(/[^\d+]/g, '')}">${ech(m[0])}</a>`;
    depuis = m.index + m[0].length;
  }
  return html + ech(brut.slice(depuis));
}

const avecUnite = (champ, valeur) => (champ.unite ? `${ech(valeur)} ${champ.unite}` : ech(valeur));

// ---------- Écran : Aujourd'hui ----------

function carnetVide() {
  return !Object.keys(etat.consignes).length && !etat.poids.length && !etat.medicaments.length && !etat.rendezVous.length;
}

/** Rien du tout dans le carnet (version 28) : sert à ne jamais remplacer sans demander, ni oublier le rappel de sauvegarde. */
function carnetSansRien(e = etat) {
  return !Object.keys(e.consignes).length && !e.poids.length && !e.medicaments.length && !e.rendezVous.length
    && !Object.keys(e.prises).length && !Object.keys(e.boissons ?? {}).length && !(e.seances ?? []).length && !(e.medecins ?? []).length
    && !(e.documents ?? []).length && !(e.fichesRecues ?? []).length && !(e.mesEaux ?? []).length && !Object.keys(e.tabac?.jours ?? {}).length;
}

function vueAujourdhui() {
  const jour = aujourdhui();
  const meds = store.medicamentsEnCours(etat);
  const pesee = etat.poids.find((p) => p.date === jour);
  const aVenir = store.rendezVousAVenir(etat, jour);
  const passes = store.rendezVousPasses(etat, jour); // version 30 : un rendez-vous passé ne disparaît plus

  const bandeau = `
    <section class="accueil">
      ${boutonAide('Accueil')}
      <div class="sur-titre">Aujourd’hui</div>
      <h1>${ech(dateLongue(jour))}</h1>
      <div class="trace-coeur" aria-hidden="true"></div>
    </section>`;

  const lienFiche = `<button class="carte lien-carte" data-action="nav:fiche">
      <span class="pastille primaire">${ic('fiche')}</span>
      <span class="corps"><b>Ma fiche de sortie</b><br><span class="discret">Toutes les consignes écrites par mes soignants</span></span>
      <span class="chevron">${ic('chevron', 18)}</span>
    </button>`;

  const nbDocs = (etat.documents ?? []).length;
  const lienDocuments = `<button class="carte lien-carte" data-action="nav:documents">
      <span class="pastille bleu">${ic('dossier')}</span>
      <span class="corps"><b>Mes documents</b><br><span class="discret">${nbDocs ? `${nbDocs} document${nbDocs > 1 ? 's' : ''} rangé${nbDocs > 1 ? 's' : ''} sur ce téléphone` : 'Ordonnances, prises de sang, comptes rendus'}</span></span>
      <span class="chevron">${ic('chevron', 18)}</span>
    </button>`;
  const enCoursDemarches = store.demarchesRangees(etat).enCours.length;
  const atteintes = store.demarchesASurveiller(etat, aujourdhui()).filter((d) => d.passee).length;
  const lienDemarches = `<button class="carte lien-carte" data-action="nav:demarches">
      <span class="pastille primaire">${ic('demarches')}</span>
      <span class="corps"><b>Mes démarches</b><br><span class="discret">${enCoursDemarches ? `${enCoursDemarches} en cours${atteintes ? ` · ${atteintes} date${atteintes > 1 ? 's' : ''} à surveiller atteinte${atteintes > 1 ? 's' : ''}` : ''}` : 'Suivi de mes dossiers, contacts de mon département'}</span></span>
      <span class="chevron">${ic('chevron', 18)}</span>
    </button>`;
  const lienTabac = etat.tabac?.actif ? '' : `<button class="carte lien-carte discrete" data-action="tabac-activer">
      <span class="pastille ambre">${ic('tabac')}</span>
      <span class="corps"><b>Suivre mon tabac</b><br><span class="discret">Pour qui fume : un compteur par jour, sur l’accueil</span></span>
      <span class="chevron">${ic('plus', 18)}</span>
    </button>`;

  const nbFiches = (etat.fichesRecues ?? []).length;
  const lienSoignant = `<button class="carte lien-carte" data-action="nav:soignant">
      <span class="pastille vert">${ic('fiche')}</span>
      <span class="corps"><b>Espace soignant</b><br><span class="discret">${nbFiches ? `${nbFiches} fiche${nbFiches > 1 ? 's' : ''} reçue${nbFiches > 1 ? 's' : ''} de mes soignants` : 'Les fiches envoyées par mes soignants'}</span></span>
      <span class="chevron">${ic('chevron', 18)}</span>
    </button>`;

  if (carnetVide()) {
    return `${bandeau}${carteInstallation()}${carteBrouillon()}${carteProtection()}${tuilesAccueil()}
      <section class="carte">
        <div class="carte-tete"><span class="pastille primaire">${ic('coeur')}</span><h2>Bienvenue dans votre carnet</h2></div>
        <p class="discret">Il range au même endroit ce que vos soignants ont écrit pour vous, votre poids jour après jour et vos médicaments. Tout reste sur cet appareil.</p>
        <p class="avertissement-essai">${ic('alerte', 18)}<span>${ech(AVERTISSEMENT)}</span></p>
        <button class="bouton large" style="margin-top:16px" data-action="visite">${ic('chevron', 18)} Visite guidée du carnet</button>
        <p class="discret" style="margin-top:6px">Chaque écran et chaque bouton expliqués pas à pas, sur un exemple. Rien n’est enregistré.</p>
        <div class="rangee" style="margin-top:12px">
          <button class="bouton secondaire" data-action="nav:remplir">Remplir ma fiche</button>
          ${carnetSansRien() ? '<button class="bouton secondaire" data-action="exemple">Voir un exemple</button>' : ''}
        </div>
      </section>
      ${lienDocuments}${lienDemarches}${lienSoignant}${carteAvisAccueil()}
      ${mention()}`;
  }

  // Version 24 : la carte ne sert qu'à noter le poids du jour. Une fois noté, elle disparaît (le bouton « Poids »
  // du haut l'affiche) et revient le lendemain. Pour corriger une pesée : bouton « Poids », puis l'écran Poids.
  const cartePoids = pesee ? '' : `
    <section class="carte">
      <div class="carte-tete"><span class="pastille primaire">${ic('balance')}</span><h2>Mon poids</h2><button class="lien" data-action="nav:poids">Courbe</button></div>
      <form class="saisie-rapide" data-form="poids-rapide">
             <div class="champ-unite"><input type="text" name="kg" inputmode="decimal" placeholder="Poids du jour" aria-label="Poids du jour en kilos" autocomplete="off" required><span>kg</span></div>
             ${boutonDicter()}
             <button class="bouton" type="submit">Noter</button>
           </form>${ui.erreur ? `<p class="erreur" style="margin-top:10px">${ech(ui.erreur)}</p>` : ''}
    </section>`;

  const blocsMoments = MOMENTS.map((mo) => {
    const duMoment = meds.filter((m) => m.moments[mo.id]);
    if (!duMoment.length) return '';
    const resteACocher = duMoment.some((m) => !store.estPris(etat, jour, m.id, mo.id));
    // Version 22 : un moment dont tout est pris se replie en une seule case, pour laisser de la place sur l'accueil.
    // La toucher la rouvre (pour décocher un médicament coché par erreur) ; « Replier » la referme.
    const ouvert = ui.momentsOuverts.has(`${jour}|${mo.id}`);
    if (duMoment.length > 1 && !resteACocher && !ouvert) {
      return `<button class="prise fait moment-pris" data-action="ouvrir-moment:${mo.id}" aria-label="Médicaments ${mo.du} : tous pris. Toucher pour revoir la liste.">
        <span class="case">${ic('coche', 18)}</span>
        <span class="corps"><span class="nom">Médicaments ${mo.du}</span><br><span class="dose">${duMoment.length} pris : ${ech(duMoment.map((m) => m.nom).join(', '))}</span></span>
        <span class="chevron">${ic('chevron', 16)}</span>
      </button>`;
    }
    const toutCoche = duMoment.length > 1 && resteACocher
      ? (mo.tout ? `<button class="tout-pris" data-action="tout-pris:${mo.id}">${ic('coche', 15)} ${mo.tout}</button>` : '')
      : duMoment.length > 1 ? `<button class="lien-discret replier" data-action="replier-moment:${mo.id}">Replier</button>` : '';
    // Version 30 : « Si besoin » a ses cases comme les autres moments ; le carnet ne dit pas quand en prendre.
    const aide = mo.id === 'besoin' ? '<p class="discret aide-moment">Cochez si vous en avez pris aujourd’hui.</p>' : '';
    return `<div class="moment-tete"><div class="moment">${mo.libelle}</div>${toutCoche}</div>${aide}${duMoment.map((m) => {
      const fait = store.estPris(etat, jour, m.id, mo.id);
      return `<button class="prise${fait ? ' fait' : ''}" data-action="prise:${m.id}:${mo.id}" aria-pressed="${fait}">
        <span class="case">${ic('coche', 18)}</span>
        <span><span class="nom">${ech(m.nom)}</span>${m.dose ? `<br><span class="dose">${ech(m.dose)}</span>` : ''}</span>
      </button>`;
    }).join('')}`;
  }).join('');

  const carteMeds = `
    <section class="carte">
      <div class="carte-tete"><span class="pastille bleu">${ic('medicaments')}</span><h2>Mes médicaments du jour</h2><button class="lien" data-action="nav:medicaments">Liste</button></div>
      ${blocsMoments || `<p class="vide">Aucun médicament saisi.</p><button class="bouton secondaire large" style="margin-top:12px" data-action="ouvrir:medicament">${ic('plus', 18)} Ajouter un médicament</button>`}
    </section>`;

  const carteRdv = `
    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('calendrier')}</span><h2>Mes rendez-vous</h2><button class="lien" data-action="ouvrir:rdv">Ajouter</button></div>
      ${aVenir.length ? `<ul class="liste">${aVenir.map(ligneRdv).join('')}</ul>` : '<p class="vide">Aucun rendez-vous à venir.</p>'}
      ${passes.length ? `<details class="rdv-passes"><summary>Rendez-vous passés (${passes.length})</summary><ul class="liste">${passes.map(ligneRdv).join('')}</ul></details>` : ''}
    </section>`;

  const aRevoir = store.consignesAReevaluer(etat, jour);
  const carteRevoir = aRevoir.length ? `
    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('horloge')}</span><h2>Consignes à faire réévaluer</h2></div>
      <p class="discret">La date de réévaluation écrite sur la fiche est atteinte. La consigne reste affichée telle quelle : seul le médecin peut la changer.</p>
      <ul class="liste" style="margin-top:6px">${aRevoir.map(({ id, version }) => `
        <li><button class="ligne" data-action="ouvrir:consigne:${id}"><span class="corps">
          <span class="libelle">${ech(CHAMPS.get(id).libelle)}</span><br>
          <span class="valeur">${avecUnite(CHAMPS.get(id), version.valeur)}</span><br>
          <span class="meta">À réévaluer depuis le ${dateCourte(version.reevaluerLe)}</span>
        </span><span class="chevron">${ic('chevron', 18)}</span></button></li>`).join('')}</ul>
    </section>` : '';

  return `${bandeau}${carteInstallation()}${carteBrouillon()}${carteProtection()}${bandeauReception()}${bandeauExemple()}${tuilesAccueil()}${cartePoids}${carteMeds}${carteRdv}${carteTabac()}${carteRevoir}${lienFiche}${lienDocuments}${lienDemarches}${lienSoignant}${lienTabac}${carteAvisAccueil()}${mention()}`;
}

// ---------- Tabac : suivi quotidien (version 21) ----------
// Sur l'accueil seulement si la personne l'a demandé. Aucun objectif, aucune couleur qui juge : on compte, c'est tout.

function carteTabac() {
  if (!etat.tabac?.actif) return '';
  const jour = aujourdhui();
  const note = store.tabacDuJour(etat, jour);
  const semaine = store.semaineDeTabac(etat, jour);
  const notes = semaine.filter((j) => j.note);
  const total = notes.reduce((n, j) => n + j.note.cigarettes, 0);
  const ronds = semaine.map((j, i) => {
    const dit = j.note ? `${j.note.cigarettes} cigarette${j.note.cigarettes > 1 ? 's' : ''}${j.note.substitut ? ', substitut' : ''}` : 'rien de noté';
    return `<div class="jour-semaine${j.date === jour ? ' aujourdhui' : ''}${j.date > jour ? ' futur' : ''}"><span class="lettre">${JOURS_COURTS[i]}</span>
      <span class="rond ${j.note ? 'tabac' : 'vide'}" title="${dateCourte(j.date)} : ${dit}" aria-label="${ech(dateLongue(j.date))} : ${dit}">${j.note ? j.note.cigarettes : ''}${j.note?.substitut ? '<i>S</i>' : ''}</span></div>`;
  }).join('');
  return `<section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('tabac')}</span><h2>Mon tabac aujourd’hui</h2></div>
      <div class="compteur-tabac">
        <button class="bouton-rond grand" data-action="tabac:-1" aria-label="Retirer une cigarette" ${note && note.cigarettes > 0 ? '' : 'disabled'}>–</button>
        <div class="compte-tabac">${note ? `<b>${note.cigarettes}</b><span>cigarette${note.cigarettes > 1 ? 's' : ''}</span>` : '<span class="vide">Rien de noté</span>'}</div>
        <button class="bouton-rond grand plein" data-action="tabac:1" aria-label="Ajouter une cigarette">+</button>
      </div>
      ${note ? '' : '<button class="bouton secondaire large" data-action="tabac:0">Aucune aujourd’hui</button>'}
      <button class="prise${note?.substitut ? ' fait' : ''}" data-action="tabac-substitut" aria-pressed="${Boolean(note?.substitut)}">
        <span class="case">${ic('coche', 18)}</span><span><span class="nom">Substitut aujourd’hui</span><br><span class="dose">patch, gomme, pastille, vapoteuse…</span></span>
      </button>
      <div class="semaine-bloc" style="margin-top:14px"><div class="semaine-titre"><span>Cette semaine</span><b>${notes.length ? `${total} cigarette${total > 1 ? "s" : ""} · ${notes.length} jour${notes.length > 1 ? 's' : ''} noté${notes.length > 1 ? 's' : ''}` : 'rien de noté'}</b></div><div class="semaine">${ronds}</div></div>
      <p class="discret" style="margin-top:10px">Un jour vide veut dire « rien de noté », pas « zéro ». S = substitut. Le carnet ne fixe aucun objectif : parlez-en à votre médecin ou à un tabacologue (Tabac info service : 39 89).</p>
      <button class="lien-discret" data-action="tabac-masquer">Ne plus afficher sur l’accueil</button>
    </section>`;
}

/** Les priorités, toujours en haut de l'accueil : poids, alimentation, liquides, et les séances (version 16). */
function tuilesAccueil() {
  const jour = aujourdhui();
  const pesee = etat.poids.find((p) => p.date === jour);
  const derniere = etat.poids[etat.poids.length - 1];
  const sel = store.limiteSelG(etat);
  const selNote = store.selNoteTotalDuJour(etat, jour);
  const limite = store.limiteBoissonsMl(etat);
  const reste = limite === null ? null : limite - store.totalBuMl(etat, jour);
  const tuile = (vue, couleur, icone, titre, valeur, detail) => `<button class="tuile-accueil ${couleur}" data-action="nav:${vue}">
      <span class="pastille ${couleur}">${ic(icone, 24)}</span><b>${titre}</b><span class="val">${valeur}</span><small>${detail}</small>
    </button>`;
  return `<div class="tuiles-accueil">
    ${tuile('poids', 'primaire', 'balance', 'Poids', pesee ? `${nombre(pesee.kg)} kg` : 'À noter', pesee ? 'noté aujourd’hui' : derniere ? `dernier : ${nombre(derniere.kg)} kg` : 'aucune pesée')}
    ${tuile('alimentation', 'ambre', 'alimentation', 'Alimentation', sel === null ? 'À régler' : `${sel.toLocaleString('fr-FR')} g de sel`, sel === null ? 'ma limite de sel' : selNote > 0 ? `${enGrammesCourts(selNote)} notés sur ${sel.toLocaleString('fr-FR')} g` : 'ma limite par jour')}
    ${tuile('liquides', 'bleu', 'goutte', 'Liquides', reste === null ? 'À régler' : reste >= 0 ? enMl(reste) : `+ ${enMl(-reste)}`, reste === null ? 'ma limite de liquide' : reste >= 0 ? 'restent aujourd’hui' : 'au-delà de la limite')}
    ${tuile('seances', 'vert', 'activite', 'Séances', valeurTuileSeances(), 'faites cette semaine')}
  </div>`;
}

function valeurTuileSeances() {
  const faites = store.seancesFaitesLaSemaine(etat, aujourdhui());
  const ecrites = store.seancesParSemaineEcrites(etat);
  return ecrites === null ? String(faites) : `${faites} sur ${ecrites}`;
}

/** Saisie d'une limite sur place, sans passer par la fiche. La valeur est rangée dans la fiche quand même. */
function formulaireLimite(id, { unite, exemple, question }) {
  return `<form data-form="limite" data-id="${id}" style="display:grid;gap:10px">
    <label class="champ">${question}<span class="champ-unite"><input type="text" name="valeur" inputmode="decimal" placeholder="${exemple}" autocomplete="off" required><span>${unite}</span></span></label>
    ${ui.erreurLimite ? `<p class="erreur">${ech(ui.erreurLimite)}</p>` : ''}
    <button class="bouton large" type="submit">Valider</button>
    <p class="discret">Donnez la limite fixée par votre médecin. Le carnet n’en choisit pas à sa place.</p>
  </form>`;
}

/** Ouvre le clavier complet, celui qui a un micro : la dictée est celle du téléphone, pas de l'application. */
function boutonDicter() {
  return `<button class="bouton-rond dicter" type="button" data-action="dicter" aria-label="Dicter le poids avec le micro du clavier" title="Dicter avec le micro du clavier">${ic('micro')}</button>`;
}

// ---------- Consignes transmises par un soignant, sans serveur ----------

/** Si l'adresse d'ouverture contient des consignes, on les présente au patient, puis on les retire de l'adresse. */
async function traiterReception() {
  if (!contientDesConsignes(location.hash)) return;
  const fragment = location.hash;
  history.replaceState(null, '', '#aujourdhui');
  ui.vue = 'aujourdhui';
  try { ui.feuille = { type: 'reception', colis: await deballerTout(fragment) }; } catch (e) { ui.feuille = { type: 'reception', erreur: e.message }; }
}

function feuilleReception({ colis, erreur }) {
  const tete = (titre) => `<div class="feuille-tete"><h2>${titre}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>`;
  if (erreur) return `${tete('Consignes illisibles')}<div class="bloc"><p class="erreur">${ech(erreur)}</p><p class="discret">Rien n’a été changé dans votre carnet. Demandez à votre soignant de refaire le code.</p><button class="bouton large" data-action="fermer">Fermer</button></div>`;
  return `${tete('Consignes de votre soignant')}
    <div class="bloc">
      <section class="carte">
        <p class="discret">Écrites par</p>
        <p class="valeur" style="font-weight:700;font-size:1.1rem">${ech(colis.auteur)}</p>
        <p class="discret">le ${dateCourte(colis.date)}${colis.reevaluerLe ? ` · à réévaluer le ${dateCourte(colis.reevaluerLe)}` : ''}</p>
      </section>
      ${colis.consignes.length ? `<section class="carte"><ul class="liste">${colis.consignes.map(({ id, valeur }) => `<li class="ligne"><span class="corps"><span class="libelle">${ech(CHAMPS.get(id).libelle)}</span><br><span class="valeur">${avecUnite(CHAMPS.get(id), valeur)}</span></span></li>`).join('')}</ul></section>` : ''}
      ${receptionMedicaments(colis)}
      <p class="discret">Le carnet ne peut pas vérifier qui a écrit ces consignes : ajoutez-les seulement si elles viennent bien de votre soignant. Vos consignes précédentes restent dans l’historique.</p>
      <button class="bouton large" data-action="accepter-reception">Ajouter à mon carnet</button>
      <button class="bouton neutre large" data-action="fermer">Ne pas ajouter</button>
    </div>`;
}

const descriptionPrise = (m) => [m.dose, MOMENTS.filter((mo) => m.moments[mo.id]).map((mo) => mo.libelle.toLowerCase()).join(', ')].filter(Boolean).join(' · ') || 'dose et moment non renseignés';

const ETIQUETTES_MEDICAMENT = {
  nouveau: ['vert', 'Nouveau'],
  change: ['ambre', 'Modifié'],
  inchange: ['neutre', 'Sans changement'],
  arret: ['corail', 'Arrêté'],
  'arret-introuvable': ['neutre', 'Absent de votre carnet'],
};

/** Ce que les médicaments transmis changeraient, ligne par ligne, AVANT que le patient accepte. */
function receptionMedicaments(colis) {
  if (!colis.medicaments?.length) return '';
  const { lignes, restent } = store.comparerMedicaments(etat, colis.medicaments);
  const ligne = ({ type, recu, actuel }) => {
    const [couleur, mot] = ETIQUETTES_MEDICAMENT[type];
    const detail = type === 'change' ? `Avant : ${ech(descriptionPrise(actuel))}<br>Maintenant : <b>${ech(descriptionPrise(recu))}</b>`
      : type === 'arret' ? 'Retiré de la liste du jour. Les prises déjà cochées restent.'
      : type === 'arret-introuvable' ? 'Rien à arrêter : aucun médicament de ce nom dans votre carnet.'
      : `<b>${ech(descriptionPrise(recu))}</b>`;
    const aQuoi = recu.aQuoiCaSert && !type.startsWith('arret') ? `<br><span class="discret">À quoi ça sert : ${ech(recu.aQuoiCaSert)}</span>` : '';
    return `<li class="ligne"><span class="corps"><span class="libelle">${ech(actuel?.nom ?? recu.nom)}</span> <span class="etiquette ${couleur}">${mot}</span><br><span class="detail-med">${detail}</span>${aQuoi}</span></li>`;
  };
  const autres = restent.length
    ? `<p class="discret" style="margin-top:10px">Restent dans votre carnet sans changement : ${restent.map((m) => ech(m.nom)).join(', ')}. Si l’un d’eux figure aussi plus haut sous un autre nom (marque et générique), demandez à votre soignant ou à votre pharmacien.</p>`
    : '';
  return `<section class="carte">
      <div class="carte-tete"><span class="pastille bleu">${ic('medicaments')}</span><h2>Médicaments</h2></div>
      <ul class="liste">${lignes.map(ligne).join('')}</ul>
      ${autres}
    </section>`;
}

const adressePageSoignant = () => new URL('./soignant.html', location.href).href;

/** Côté patient, l'espace soignant garde les fiches reçues : on les relit, on ne les remplit pas ici. */
function vueSoignant() {
  const fiches = store.fichesRecues(etat);
  const ligne = (f) => {
    const n = f.consignes.length, m = f.medicaments.length;
    const quoi = [n ? `${n} consigne${n > 1 ? 's' : ''}` : '', m ? `${m} médicament${m > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
    return `<li><button class="ligne" data-action="ouvrir:fiche-recue:${f.id}">
        <span class="corps"><span class="libelle">${ech(f.auteur)}</span><br><span class="valeur">Écrite le ${f.date ? dateCourte(f.date) : '?'}</span><br><span class="meta">${quoi}</span></span>
        <span class="chevron">${ic('chevron', 18)}</span>
      </button></li>`;
  };
  return `<div class="tete-page"><h1 class="titre-page">Espace soignant</h1>${boutonAide('Espace soignant')}</div>
    <p class="sous-titre">Les fiches que vos soignants vous ont transmises, telles qu’ils les ont écrites. Touchez une fiche pour la relire en détail.</p>
    <section class="carte">
      <div class="carte-tete"><span class="pastille vert">${ic('fiche')}</span><h2>Fiches reçues</h2><span class="compte">${fiches.length || ''}</span></div>
      ${fiches.length ? `<ul class="liste">${fiches.map(ligne).join('')}</ul>` : '<p class="vide">Aucune fiche reçue pour l’instant. Quand un soignant vous en transmet une, par un QR code ou un lien, elle reste rangée ici.</p>'}
    </section>
    <section class="carte">
      <div class="carte-tete"><span class="pastille primaire">${ic('telephone')}</span><h2>Pour votre soignant</h2></div>
      <p class="discret">Votre soignant remplit votre fiche sur son ordinateur, à cette adresse. Il n’a pas besoin du carnet.</p>
      <textarea class="lien-a-copier" readonly rows="2" aria-label="Adresse de la page soignant">${ech(adressePageSoignant())}</textarea>
      <div class="rangee">
        <button class="bouton secondaire" data-action="copier-adresse-soignant">Copier l’adresse</button>
        ${navigator.share ? '<button class="bouton secondaire" data-action="partager-adresse-soignant">Partager</button>' : ''}
      </div>
    </section>
    ${mention()}`;
}

/** Une fiche reçue, en détail : ce qui a été écrit, thème par thème, et ce qu'elle a changé dans les médicaments. */
function feuilleFicheRecue(id) {
  const f = (etat.fichesRecues ?? []).find((x) => x.id === id);
  const tete = `<div class="feuille-tete"><h2>Fiche reçue</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>`;
  if (!f) return `${tete}<p class="vide">Cette fiche n’existe plus dans le carnet.</p>`;
  const parTheme = [...THEMES, DISPOSITIF, { id: 'medicaments', titre: 'Prise des médicaments', icone: 'medicaments', couleur: 'bleu' }].map((th) => ({ th, lignes: f.consignes.filter((c) => CHAMPS.get(c.id)?.theme === th.id) })).filter((x) => x.lignes.length);
  const themes = parTheme.map(({ th, lignes }) => `<section class="carte">
      <div class="carte-tete"><span class="pastille ${th.couleur}">${ic(th.icone)}</span><h2>${ech(th.titre)}</h2></div>
      <ul class="liste">${lignes.map(({ id: c, valeur }) => `<li class="ligne"><span class="corps"><span class="libelle">${ech(CHAMPS.get(c).libelle)}</span><br><span class="valeur">${avecUnite(CHAMPS.get(c), valeur)}</span></span></li>`).join('')}</ul>
    </section>`).join('');
  const meds = f.medicaments.length ? `<section class="carte">
      <div class="carte-tete"><span class="pastille bleu">${ic('medicaments')}</span><h2>Médicaments</h2></div>
      <ul class="liste">${f.medicaments.map((m) => {
        const [couleur, mot] = ETIQUETTES_MEDICAMENT[m.type] ?? ['neutre', ''];
        const detail = m.type === 'change' && m.avant ? `Avant : ${ech(descriptionPrise(m.avant))}<br>Maintenant : <b>${ech(descriptionPrise(m))}</b>`
          : m.arreter ? (m.type === 'arret' ? 'Arrêté' : 'À arrêter, mais absent du carnet à la réception')
          : `<b>${ech(descriptionPrise(m))}</b>`;
        return `<li class="ligne"><span class="corps"><span class="libelle">${ech(m.nom)}</span> ${mot ? `<span class="etiquette ${couleur}">${mot}</span>` : ''}<br><span class="detail-med">${detail}</span>${m.aQuoiCaSert && !m.arreter ? `<br><span class="discret">À quoi ça sert : ${ech(m.aQuoiCaSert)}</span>` : ''}</span></li>`;
      }).join('')}</ul>
    </section>` : '';
  return `${tete}
    <div class="bloc">
      <section class="carte">
        <p class="discret">Écrite par</p>
        <p class="valeur" style="font-weight:700;font-size:1.1rem">${ech(f.auteur)}</p>
        <p class="discret">le ${f.date ? dateCourte(f.date) : '?'}${f.reevaluerLe ? ` · à réévaluer le ${dateCourte(f.reevaluerLe)}` : ''}<br>Reçue le ${f.recuLe ? dateCourte(f.recuLe.slice(0, 10)) : '?'}</p>
      </section>
      ${themes}${meds}
      <p class="discret">C’est la fiche telle qu’elle a été reçue. Si une valeur a été changée depuis, la valeur actuelle est dans « Ma fiche ».</p>
    </div>`;
}

function bandeauReception() {
  const r = etat.reception;
  if (!r || r.vu) return '';
  const quoi = [...r.ids.map((id) => CHAMPS.get(id)?.libelle), ...(r.medicaments ?? []).map((m) => `${m.nom} (${(ETIQUETTES_MEDICAMENT[m.type]?.[1] ?? '').toLowerCase()})`)].filter(Boolean).join(', ');
  return `<div class="bandeau reception">${ic('coche', 20)}<div class="corps"><b>Consignes mises à jour</b> le ${r.date ? dateCourte(r.date) : ''} par ${ech(r.auteur)}.<br><span class="discret">${ech(quoi)}</span><br><button data-action="vu-reception">J’ai vu</button></div></div>`;
}

// ---------- La bouteille du jour ----------

const RECIPIENTS = [
  { libelle: 'Tasse', ml: 150 },
  { libelle: 'Verre', ml: 200 },
  { libelle: 'Mug', ml: 250 },
  { libelle: 'Bol', ml: 350 },
  { libelle: 'Petite bouteille', ml: 500 },
];

const enMl = (n) => `${n.toLocaleString('fr-FR')} mL`;

/** Les eaux que l'on peut choisir : celles recopiées par la personne, puis la liste Ciqual. */
const toutesLesEaux = () => [...(etat.mesEaux ?? []).map((e) => ({ ...e, perso: true })), ...EAUX];
const eauDuCode = (code) => (code ? toutesLesEaux().find((e) => String(e.code) === String(code)) ?? null : null);
const eauChoisie = () => eauDuCode(etat.eauChoisie);
/** Ce qui est recopié dans la boisson notée. */
const eauPourBoire = () => { const e = eauChoisie(); return e ? { code: String(e.code), nom: e.nom, sodiumMgL: e.sodiumMgL } : null; };

/** « 0,43 g », « moins de 0,01 g ». */
function enGrammesDeSel(g) {
  if (g === null) return '…';
  if (g > 0 && g < 0.01) return 'moins de 0,01 g';
  return `${g.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} g`;
}

/** Le menu « Ce que je bois » : une autre boisson (sel non compté), mes eaux, les eaux courantes, puis les marques de A à Z. */
function choixEau() {
  const choisie = eauChoisie();
  const option = (e) => `<option value="${ech(String(e.code))}" ${String(e.code) === etat.eauChoisie ? 'selected' : ''}>${ech(e.nom)} · ${enGrammesDeSel(store.selDeLEau(1000, e.sodiumMgL))} de sel par litre</option>`;
  const perso = toutesLesEaux().filter((e) => e.perso);
  const marques = EAUX.filter((e) => !e.courante).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return `<div class="choix-eau">
      <label class="champ">Ce que je bois
        <select data-choix-eau aria-label="Ce que je bois">
          <option value="" ${choisie ? '' : 'selected'}>Une autre boisson (sel non compté)</option>
          ${perso.length ? `<optgroup label="Mes eaux">${perso.map(option).join('')}</optgroup>` : ''}
          <optgroup label="Eaux courantes">${EAUX.filter((e) => e.courante).map(option).join('')}</optgroup>
          <optgroup label="Eaux de marque, de A à Z">${marques.map(option).join('')}</optgroup>
        </select>
      </label>
      ${choisie ? `<p class="discret">Un verre de 200 mL de cette eau : <b>${enGrammesDeSel(store.selDeLEau(200, choisie.sodiumMgL))} de sel</b>. Les verres notés à partir de maintenant comptent ce sel.</p>` : '<p class="discret">Choisissez votre eau pour voir le sel qu’elle apporte. Le carnet ne compte pas le sel des autres boissons (café, soupe…).</p>'}
      <button class="lien" data-action="ouvrir:mon-eau">Mon eau n’est pas dans la liste</button>
    </div>`;
}

/** Le sel apporté par les eaux notées aujourd'hui, et ce qu'il représente de la limite de sel écrite. */
/**
 * Version 22 : le sel de l'eau bue aujourd'hui, tout de suite sous les millilitres qui restent.
 * Affiché dès qu'une eau est choisie ou qu'une eau a été notée. Ce n'est pas « le sel qui reste » :
 * la limite de sel compte aussi les aliments, que le carnet n'additionne pas.
 */
function selACoteDesMl(jour) {
  const eauxNotees = store.boissonsDuJour(etat, jour).some((b) => b.eau);
  if (!eauxNotees && !eauChoisie()) return '';
  const g = store.selDesEauxDuJour(etat, jour);
  const limite = store.limiteSelG(etat);
  const part = store.partDeLaLimite(g, limite);
  return `<div class="sel-bouteille"><span class="discret">Sel de l’eau bue</span><b>${g ? enGrammesDeSel(g) : '0 g'}</b>${part === null || !g ? '' : `<small>soit ${part} % de ma limite de sel</small>`}</div>`;
}

function ligneSelDesEaux(jour) {
  const boissons = store.boissonsDuJour(etat, jour);
  if (!boissons.some((b) => b.eau)) return '';
  const g = store.selDesEauxDuJour(etat, jour);
  const limite = store.limiteSelG(etat);
  const part = store.partDeLaLimite(g, limite);
  return `<div class="sel-eaux">
      <div>Sel apporté par les eaux notées aujourd’hui : <b>${enGrammesDeSel(g)}</b></div>
      ${part === null ? '' : `<div class="discret">soit ${part} % de votre limite de sel écrite (${limite.toLocaleString('fr-FR')} g par jour, aliments compris)</div>`}
    </div>`;
}
const enLitres = (ml) => `${(ml / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L`;

/** La bouteille : pleine de la limite écrite sur la fiche, elle se vide de ce qui a été bu. */
function svgBouteille(limite, bu) {
  const reste = Math.max(0, limite - bu);
  const haut = 62, bas = 246; // le corps de la bouteille, du haut de l'eau au fond
  const niveau = bas - (reste / limite) * (bas - haut);
  const forme = 'M48 20V46C48 60 20 66 20 96V228A14 14 0 0 0 34 242H86A14 14 0 0 0 100 228V96C100 66 72 60 72 46V20Z';
  const traits = [0.25, 0.5, 0.75].map((f) => { const y = bas - f * (bas - haut); return `<line x1="88" x2="99" y1="${y}" y2="${y}"/>`; }).join('');
  return `<svg class="bouteille" viewBox="0 0 120 250" role="img" aria-label="Bouteille du jour : il reste ${enMl(reste)} sur ${enMl(limite)}">
    <defs>
      <clipPath id="dans-bouteille"><path d="${forme}"/></clipPath>
      <linearGradient id="eau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb3e8"/><stop offset="1" stop-color="#2f62a3"/></linearGradient>
    </defs>
    <rect x="43" y="5" width="34" height="15" rx="4" class="bouchon"/>
    <path d="${forme}" class="verre"/>
    <g clip-path="url(#dans-bouteille)">
      <rect x="0" y="${niveau.toFixed(1)}" width="120" height="${(250 - niveau).toFixed(1)}" fill="url(#eau)"/>
      ${reste > 0 ? `<path d="M0 ${niveau.toFixed(1)} q15 -5 30 0 t30 0 t30 0 t30 0 V${(niveau + 6).toFixed(1)} H0Z" class="vague"/>` : ''}
    </g>
    <g class="traits">${traits}</g>
    <path d="${forme}" class="contour"/>
  </svg>`;
}

function carteBoissons() {
  const jour = aujourdhui();
  const limite = store.limiteBoissonsMl(etat);
  const bu = store.totalBuMl(etat, jour);
  const boissons = store.boissonsDuJour(etat, jour);
  const ecrit = store.consigneCourante(etat, 'boissons_limite');

  const verres = `${choixEau()}<div class="recipients">${RECIPIENTS.map((r) => `<button class="recipient" data-action="boire:${r.ml}"><b>${r.libelle}</b><span>${r.ml} mL</span></button>`).join('')}</div>
    <form class="saisie-rapide" data-form="boisson" style="margin-top:10px">
      <div class="champ-unite"><input type="text" name="ml" inputmode="numeric" placeholder="Autre quantité" aria-label="Autre quantité en millilitres" autocomplete="off" required><span>mL</span></div>
      <button class="bouton secondaire" type="submit">Ajouter</button>
    </form>
    ${ui.erreurBoisson ? `<p class="erreur" style="margin-top:10px">${ech(ui.erreurBoisson)}</p>` : ''}`;

  const journal = boissons.length ? `<div class="journal-boissons">${boissons.map((b, i) => {
      const sel = store.selDeLaBoisson(b);
      return `<button data-action="retirer-boisson:${i}" aria-label="Retirer ${b.ml} mL${b.eau ? ` de ${ech(b.eau.nom)}` : ''}"><span>${b.ml} mL${sel ? ` · ${enGrammesDeSel(sel)} de sel` : ''}</span>${ic('croix', 14)}</button>`;
    }).join('')}</div>
    ${ligneSelDesEaux(jour)}
    <p class="discret" style="margin-top:6px">Touchez une boisson pour la retirer si elle a été notée par erreur.</p>
    <button class="bouton neutre large" style="margin-top:12px" data-action="vider-boissons">Remettre la bouteille à plein</button>` : '';

  let corps;
  if (limite === null) {
    corps = `${ecrit ? `<p class="vide" style="margin-bottom:10px">La limite notée (« ${ech(ecrit.valeur)} ») n’est pas lisible en litres.</p>` : ''}
      ${formulaireLimite('boissons_limite', { unite: 'L', exemple: '1,5', question: 'Ma limite de liquide par jour' })}
      <p class="discret" style="margin-top:6px">Dès qu’elle est validée, la bouteille apparaît, pleine de cette quantité.</p>`;
  } else {
    const reste = limite - bu;
    const enVerres = (ml) => `${(Math.floor(Math.max(0, ml) / 100) / 2).toLocaleString('fr-FR')} verre${ml >= 300 ? 's' : ''} de 200 mL`;
    corps = `<div class="bloc-bouteille">
        ${svgBouteille(limite, bu)}
        <div class="chiffres">
          <div class="discret">${reste >= 0 ? 'Il reste' : 'Au-delà de la limite écrite'}</div>
          <div class="grand-nombre">${Math.abs(reste).toLocaleString('fr-FR')}<small>mL</small></div>
          ${reste > 0 ? `<div class="en-verres">soit ${enVerres(reste)}</div>` : ''}
          ${selACoteDesMl(jour)}
          <div class="discret" style="margin-top:8px">Bu aujourd’hui : <b>${enMl(bu)}</b></div>
          <div class="discret">Ma limite : <b>${enLitres(limite)}</b>, soit ${enVerres(limite)}</div>
          ${ecrit.auteur ? `<div class="meta" style="font-size:0.8rem;color:var(--encre-pale);margin-top:4px">${origine(ecrit)}</div>` : ''}
        </div>
      </div>
      ${verres}${journal}`;
  }

  return `<section class="carte">
    <div class="carte-tete"><span class="pastille bleu">${ic('goutte')}</span><h2>Ma bouteille du jour</h2>${limite !== null ? '<button class="lien" data-action="ouvrir:consigne:boissons_limite">Modifier</button>' : ''}</div>
    ${corps}
    ${limite === null ? '' : '<p class="discret" style="margin-top:8px">Les tailles de verre sont des tailles courantes : utilisez « Autre quantité » pour les vôtres. La bouteille repart pleine toute seule chaque nuit, à minuit.</p>'}
  </section>`;
}

function vueLiquides() {
  return `<div class="tete-page"><h1 class="titre-page">Liquides</h1>${boutonAide('Liquides et bouteille')}</div>
    <p class="sous-titre">Ma limite de liquide du jour : la bouteille se vide à chaque boisson notée.</p>
    ${bandeauExemple()}${carteBoissons()}
    ${mention()}`;
}

function carteLimiteSel() {
  const limite = store.limiteSelG(etat);
  const ecrit = store.consigneCourante(etat, 'sel_limite');
  if (limite === null) {
    return `<section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('alimentation')}</span><h2>Ma limite de sel</h2></div>
      ${ecrit ? `<p class="vide" style="margin-bottom:10px">La limite notée (« ${ech(ecrit.valeur)} ») n’est pas lisible en grammes.</p>` : ''}
      ${formulaireLimite('sel_limite', { unite: 'g', exemple: '6', question: 'Ma limite de sel par jour' })}
      <p class="discret" style="margin-top:6px">Dès qu’elle est validée, chaque portion d’aliment affiche la part de cette limite qu’elle représente.</p>
    </section>`;
  }
  return `<section class="carte">
    <div class="carte-tete" style="margin-bottom:0">
      <span class="pastille ambre">${ic('alimentation')}</span>
      <div style="flex:1"><div class="discret">Ma limite de sel</div><div class="grand-nombre">${limite.toLocaleString('fr-FR')}<small>g par jour</small></div></div>
      <button class="lien" data-action="ouvrir:consigne:sel_limite">Modifier</button>
    </div>
  </section>`;
}

// ---------- La salière du jour (version 40) ----------

/** « 3,7 g » : une décimale, pour les grands nombres et la tuile de l'accueil. */
const enGrammesCourts = (g) => `${(Math.round(g * 10) / 10).toLocaleString('fr-FR')} g`;

/**
 * La salière : pleine de la limite de sel écrite sur la fiche, elle se vide de ce qui a été noté.
 * Version 41 : redessinée (verre épais, couvercle métal percé, sel en cristaux bien visibles sur un verre teinté).
 */
function svgSaliere(limite, note) {
  const reste = Math.max(0, limite - note);
  const haut = 94, bas = 230; // le sel, du haut au fond intérieur du verre
  const niveau = bas - (reste / limite) * (bas - haut);
  const verre = 'M30 80H90C95 80 98 84 98 89L103 224C103 234 96 242 86 242H34C24 242 17 234 17 224L22 89C22 84 25 80 30 80Z';
  const dedans = 'M33 88H87L92 222C92 228 88 232 82 232H38C32 232 28 228 28 222Z';
  // Cristaux de sel placés toujours au même endroit (suite pseudo-aléatoire fixe) : l'image ne « bouge » pas d'un écran à l'autre.
  let graine = 7;
  const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  const cristaux = [];
  for (let i = 0; i < 520; i += 1) {
    const x = 26 + hasard() * 68, y = haut - 4 + hasard() * (bas - haut + 6), t = 1.2 + hasard() * 1.5, r = Math.round(hasard() * 90);
    const teinte = ['#9eabb6', '#b9c3cc', '#d3dae0', '#e6eaee', '#ffffff'][Math.floor(hasard() * 5)];
    if (y > niveau + 2) cristaux.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${t.toFixed(1)}" height="${t.toFixed(1)}" rx="0.4" fill="${teinte}" transform="rotate(${r} ${(x + t / 2).toFixed(1)} ${(y + t / 2).toFixed(1)})"/>`);
  }
  const n = niveau.toFixed(1);
  const traits = [0.25, 0.5, 0.75].map((f) => { const y = (bas - f * (bas - haut)).toFixed(1); return `<line x1="84" x2="92" y1="${y}" y2="${y}"/>`; }).join('');
  const trous = [[60, 30], [47, 38], [73, 38], [53, 50], [67, 50], [40, 52], [80, 52], [60, 42]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('');
  return `<svg class="saliere" viewBox="0 0 120 250" role="img" aria-label="Salière du jour : il reste ${enGrammesCourts(reste)} sur ${enGrammesCourts(limite)}">
    <defs>
      <linearGradient id="sal-metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7f8a94"/><stop offset="0.32" stop-color="#f4f7f9"/><stop offset="0.55" stop-color="#c3ccd3"/><stop offset="1" stop-color="#6f7a84"/></linearGradient>
      <linearGradient id="sal-bague" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b7680"/><stop offset="0.35" stop-color="#dfe5ea"/><stop offset="1" stop-color="#5f6a74"/></linearGradient>
      <linearGradient id="sal-verre" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d3dee6"/><stop offset="0.5" stop-color="#edf2f5"/><stop offset="1" stop-color="#cbd7e0"/></linearGradient>
      <linearGradient id="sal-sel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9edf0"/><stop offset="0.45" stop-color="#ffffff"/><stop offset="1" stop-color="#e2e7eb"/></linearGradient>
      <clipPath id="sal-dedans"><path d="${dedans}"/></clipPath>
    </defs>
    <ellipse cx="60" cy="244" rx="40" ry="4" class="ombre"/>
    <path d="${verre}" fill="url(#sal-verre)" class="verre"/>
    <g clip-path="url(#sal-dedans)">
      <rect x="0" y="80" width="120" height="160" class="vide"/>
      ${reste > 0 ? `<path d="M0 ${n}Q30 ${(niveau - 5).toFixed(1)} 60 ${(niveau - 5).toFixed(1)}T120 ${n}V240H0Z" fill="url(#sal-sel)"/>
      <path d="M0 ${n}Q30 ${(niveau - 5).toFixed(1)} 60 ${(niveau - 5).toFixed(1)}T120 ${n}" class="surface"/>
      <g>${cristaux.join('')}</g>` : ''}
    </g>
    <path d="${dedans}" class="paroi"/>
    <path d="M27 96L24 220" class="reflet"/>
    <path d="M93 100L95 150" class="reflet fin"/>
    <g class="traits">${traits}</g>
    <path d="${verre}" class="contour"/>
    <rect x="23" y="68" width="74" height="14" rx="4" fill="url(#sal-bague)" class="bague"/>
    <line x1="25" x2="95" y1="73" y2="73" class="filet"/><line x1="25" x2="95" y1="78" y2="78" class="filet"/>
    <path d="M25 68V60C25 36 41 20 60 20S95 36 95 60V68Z" fill="url(#sal-metal)" class="couvercle"/>
    <path d="M36 58C36 42 45 30 56 26" class="reflet-metal"/>
    <g class="trous">${trous}</g>
  </svg>`;
}

function carteSaliere() {
  const limite = store.limiteSelG(etat);
  if (limite === null) return carteLimiteSel();
  const jour = aujourdhui();
  const aliments = store.selNoteDuJour(etat, jour);
  const deLEau = store.selDesEauxDuJour(etat, jour);
  const note = store.selNoteTotalDuJour(etat, jour);
  const reste = Math.round((limite - note) * 1000) / 1000;
  const ecrit = store.consigneCourante(etat, 'sel_limite');
  const journal = aliments.length ? `<div class="journal-boissons journal-sel">${aliments.map((a, i) => `<button data-action="retirer-sel:${i}" aria-label="Retirer ${ech(a.nom)}${a.portionG ? `, ${a.portionG} g` : ''}"><span>${ech(a.nom)}${a.portionG ? ` · ${a.portionG} g` : ''} · ${enGrammesDeSel(a.g)} de sel</span>${ic('croix', 14)}</button>`).join('')}</div>
    <p class="discret" style="margin-top:6px">Touchez un aliment pour le retirer s’il a été noté par erreur.</p>` : '';
  return `<section class="carte carte-saliere">
    <div class="carte-tete"><span class="pastille ambre">${ic('alimentation')}</span><h2>Ma salière du jour</h2><button class="lien" data-action="ouvrir:consigne:sel_limite">Modifier</button></div>
    <div class="bloc-bouteille">
      ${svgSaliere(limite, note)}
      <div class="chiffres">
        <div class="discret">${reste >= 0 ? 'Il reste' : 'Au-delà de la limite écrite'}</div>
        <div class="grand-nombre">${(Math.round(Math.abs(reste) * 10) / 10).toLocaleString('fr-FR')}<small>g de sel</small></div>
        <div class="discret" style="margin-top:8px">Noté aujourd’hui : <b>${note > 0 ? enGrammesDeSel(note) : '0 g'}</b></div>
        ${note > 0 ? `<div class="discret">aliments ${enGrammesDeSel(store.selDesAlimentsDuJour(etat, jour))}${deLEau > 0 ? ` · eau bue ${enGrammesDeSel(deLEau)}` : ''}</div>` : ''}
        <div class="discret">Ma limite : <b>${limite.toLocaleString('fr-FR')} g par jour</b></div>
        ${ecrit?.auteur ? `<div class="meta" style="font-size:0.8rem;color:var(--encre-pale);margin-top:4px">${origine(ecrit)}</div>` : ''}
      </div>
    </div>
    ${journal}
    <p class="discret" style="margin-top:10px"><b>Pour noter un aliment</b> : cherchez-le dans la liste plus bas, écrivez votre portion, puis touchez « Je l’ai mangé ».</p>
    <details class="sel-autre" ${ui.erreurSel ? 'open' : ''}>
      <summary>Noter un autre produit (sel lu sur l’étiquette)</summary>
      <form data-form="sel-note" style="margin-top:10px">
        <div class="deux">
          <label class="champ">Ce que j’ai mangé<input type="text" name="nom" placeholder="Plat préparé" autocomplete="off"></label>
          <label class="champ">Sel<span class="champ-unite"><input type="text" name="g" inputmode="decimal" placeholder="1,2" autocomplete="off" required><span>g</span></span></label>
        </div>
        <button class="bouton secondaire large" type="submit">Je l’ai mangé</button>
      </form>
      ${ui.erreurSel ? `<p class="erreur" style="margin-top:10px">${ech(ui.erreurSel)}</p>` : ''}
    </details>
    <p class="discret" style="margin-top:10px">Seulement ce que vous avez noté, et le sel des eaux choisies dans la bouteille. Le pain, les plats préparés et les repas pris dehors en apportent souvent beaucoup. La salière repart pleine chaque nuit, à minuit.</p>
  </section>`;
}

function bandeauExemple() {
  if (!etat.exemple) return '';
  return `<div class="bandeau exemple">${ic('alerte', 20)}<div class="corps"><b>Exemple fictif.</b> Ces données sont inventées : ce ne sont pas des consignes.<br><button data-action="effacer-exemple">Effacer l’exemple et commencer mon carnet</button><br><button data-action="visite">Faire la visite guidée</button></div></div>`;
}

function mention() {
  return '<p class="mention"><b>Version d’essai. Pas un dispositif médical.</b> Ce carnet affiche ce que vous et vos soignants y avez écrit. Il ne remplace aucun avis médical. En cas de doute, appelez : ne décidez pas seul.<br>Version ' + VERSION_APPLI + '</p>';
}

/** Une consigne de la fiche, affichée telle qu'écrite et modifiable d'un toucher, sur n'importe quel écran. */
function ligneConsigne(id) {
  const c = CHAMPS.get(id);
  const v = store.consigneCourante(etat, id);
  return `<li><button class="ligne" data-action="ouvrir:consigne:${id}"><span class="corps">
    <span class="libelle">${ech(c.libelle)}</span><br>
    ${v ? `<span class="valeur">${avecUnite(c, v.valeur)}</span>${v.auteur || v.date ? `<br><span class="meta">${origine(v)}</span>` : ''}` : '<span class="vide">Non renseigné</span>'}
  </span><span class="chevron">${ic('chevron', 18)}</span></button></li>`;
}

// ---------- Écran : Mes séances (version 16) ----------

const JOURS_COURTS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Une semaine en 7 ronds : vert = séance faite, gris = pas pu, vide = rien de noté. */
function rangeeSemaine(date, { titre }) {
  const semaine = store.semaineDeSeances(etat, date);
  const jour = aujourdhui();
  const faites = semaine.reduce((n, j) => n + j.seances.filter((s) => s.fait).length, 0);
  const ronds = semaine.map((j, i) => {
    const nbFaites = j.seances.filter((s) => s.fait).length;
    const etatRond = nbFaites ? 'fait' : j.seances.length ? 'pas' : 'vide';
    const dit = nbFaites ? `${nbFaites} séance${nbFaites > 1 ? 's' : ''} faite${nbFaites > 1 ? 's' : ''}` : j.seances.length ? 'pas pu' : 'rien de noté';
    return `<div class="jour-semaine${j.date === jour ? ' aujourdhui' : ''}${j.date > jour ? ' futur' : ''}"><span class="lettre">${JOURS_COURTS[i]}</span>
      <span class="rond ${etatRond}" title="${dateCourte(j.date)} : ${dit}" aria-label="${ech(dateLongue(j.date))} : ${dit}">${nbFaites ? ic('coche', 16) : j.seances.length ? '–' : ''}${nbFaites > 1 ? `<i>${nbFaites}</i>` : ''}</span></div>`;
  }).join('');
  return `<div class="semaine-bloc"><div class="semaine-titre"><span>${titre}</span><b>${faites} faite${faites > 1 ? 's' : ''}</b></div><div class="semaine">${ronds}</div></div>`;
}

function descriptionSeance(s) {
  if (s.fait) return [s.type || 'Séance', s.duree ? `${s.duree} min` : '', s.ressenti ? `ressenti : ${s.ressenti}` : ''].filter(Boolean).join(' · ');
  return `Pas pu${s.raison ? ` · ${s.raison.toLowerCase()}` : ''}`;
}

function vueSeances() {
  const jour = aujourdhui();
  const ecrites = store.seancesParSemaineEcrites(etat);
  const faites = store.seancesFaitesLaSemaine(etat, jour);
  const lundi = (n) => ajouterJours(jour, -7 * n);
  const passees = [1, 2, 3].map((n) => rangeeSemaine(lundi(n), { titre: `Semaine du ${dateTresCourte(store.semaineDeSeances(etat, lundi(n))[0].date)}` })).join('');
  const recentes = [...(etat.seances ?? [])].reverse().slice(0, 20);
  const autresChamps = ['fc_cible_min', 'fc_cible_max', 'fc_ne_pas_depasser', 'ressenti_effort', 'activites_autorisees', 'activites_deconseillees']
    .filter((id) => store.consigneCourante(etat, id)).map(ligneConsigne).join('');

  return `<div class="tete-page"><h1 class="titre-page">Mes séances</h1>${boutonAide('Séances')}</div>
    <p class="sous-titre">Noter les séances faites, et celles qu’on n’a pas pu faire. C’est un relevé pour vous et votre médecin : le carnet ne le juge pas.</p>
    ${bandeauExemple()}
    <div class="deux-gros">
      <button class="gros-choix vert" data-action="ouvrir-seance:fait">${ic('coche', 26)}<b>J’ai fait une séance</b></button>
      <button class="gros-choix neutre" data-action="ouvrir-seance:pas">${ic('croix', 26)}<b>Je n’ai pas pu</b></button>
    </div>

    <section class="carte">
      <div class="carte-tete"><span class="pastille vert">${ic('calendrier')}</span><h2>Cette semaine</h2></div>
      ${rangeeSemaine(jour, { titre: 'Du lundi au dimanche' })}
      <p class="fait-semaine">${faites} séance${faites > 1 ? 's' : ''} faite${faites > 1 ? 's' : ''}${ecrites === null ? '' : ` · votre fiche dit : ${ecrites} par semaine`}</p>
      <div class="legende-semaine"><span><i class="rond fait"></i>faite</span><span><i class="rond pas"></i>pas pu</span><span><i class="rond vide"></i>rien de noté</span></div>
    </section>

    <section class="carte">
      <div class="carte-tete"><span class="pastille vert">${ic('activite')}</span><h2>Ce que dit ma fiche</h2></div>
      <ul class="liste">${ligneConsigne('duree_seance')}${ligneConsigne('frequence_semaine')}${autresChamps}</ul>
      <p class="discret" style="margin-top:8px">Ce sont les consignes écrites par vos soignants. Le carnet n’en fixe aucune.</p>
    </section>

    <section class="carte">
      <div class="carte-tete"><span class="pastille primaire">${ic('horloge')}</span><h2>Les semaines d’avant</h2></div>
      ${passees}
    </section>

    ${recentes.length ? `<section class="carte">
      <div class="carte-tete"><span class="pastille neutre">${ic('fiche')}</span><h2>Mes dernières notes</h2></div>
      <ul class="liste">${recentes.map((s) => `<li><div class="ligne">
        <div class="corps"><span class="valeur">${ech(descriptionSeance(s))}</span><br><span class="libelle">${ech(dateLongue(s.date))}</span>${s.note ? `<br><span class="meta">${ech(s.note)}</span>` : ''}</div>
        <button class="bouton-rond" data-action="retirer-seance:${s.id}" aria-label="Retirer la note du ${dateCourte(s.date)}">${ic('croix', 18)}</button>
      </div></li>`).join('')}</ul>
    </section>` : ''}
    ${mention()}`;
}

// ---------- Écran : Mes documents (version 21) ----------
// Les fichiers restent sur ce téléphone (documents.js). Le carnet ne lit pas leur contenu : la personne les nomme et les range.

const enTaille = (o) => (o >= 1024 * 1024 ? `${(o / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(o / 1024))} ko`);
const estPdf = (d) => d.type === 'application/pdf';

// ---------- Écran : Mes démarches (version 42) ----------

const couleurEtat = (d) => (d.etat === 'accordee' ? 'vert' : d.etat === 'refusee' ? 'neutre' : d.etat === 'a_faire' ? 'ambre' : 'bleu');
const telLien = (numero) => `<a class="tel" href="tel:${ech(numero.replace(/[^\d+]/g, ''))}">${ech(numero)}</a>`;

function ligneDemarche(d, aujourdhui) {
  const details = [d.organisme, d.envoyeLe ? `envoyée le ${dateCourte(d.envoyeLe)}` : '', d.numero].filter(Boolean).map(ech).join(' · ');
  const surveiller = d.surveillerLe && store.demarcheEnCours(d)
    ? `<br><span class="meta${d.surveillerLe <= aujourdhui ? ' a-surveiller' : ''}">${d.surveillerLe <= aujourdhui ? 'Date à surveiller atteinte' : 'À surveiller'} : ${ech(dateCourte(d.surveillerLe))}</span>` : '';
  return `<li><button class="ligne" data-action="ouvrir:demarche:${d.id}"><span class="corps">
      <span class="valeur">${ech(d.quoi)}</span><br>
      <span class="etiquette ${couleurEtat(d)}">${ech(store.libelleEtatDemarche(d.etat))}</span>
      ${details ? `<br><span class="meta">${details}</span>` : ''}${surveiller}
    </span><span class="chevron">${ic('chevron', 18)}</span></button></li>`;
}

function carteContactsOfficiels() {
  const dep = DEPARTEMENTS.find((d) => d.code === etat.departement) ?? null;
  const options = DEPARTEMENTS.map((d) => `<option value="${d.code}" ${d.code === etat.departement ? 'selected' : ''}>${d.code} · ${ech(d.nom)}</option>`).join('');
  const recherche = (quoi) => `https://lannuaire.service-public.gouv.fr/recherche?${new URLSearchParams({ whoWhat: quoi, where: dep?.nom ?? '' })}`;
  const lien = (href, texte) => `<a class="lien-externe" href="${ech(href)}" target="_blank" rel="noopener">${ech(texte)}</a>`;
  const m = dep?.mdph;
  const blocs = !dep ? '<p class="discret" style="margin-top:10px">Choisissez votre département : le carnet affiche les contacts de votre MDPH, de votre Assurance Maladie et de votre caisse de retraite.</p>' : `
    <div class="organisme">
      <b>MDPH</b> <span class="discret">(handicap : AAH, carte mobilité inclusion, RQTH…)</span>
      ${m ? `<div>${ech(m.nom.replace(/^Maison départementale des personnes handicapées \(MDPH\) - /, 'MDPH de '))}</div>
        ${m.telephone ? `<div>Téléphone : ${telLien(m.telephone)}</div>` : ''}
        ${m.adresse ? `<div class="discret">${ech(m.adresse)}</div>` : ''}
        <div class="liens">${m.page ? lien(m.page, 'Fiche officielle (horaires, contact)') : ''}${m.site ? lien(m.site, 'Site de la MDPH') : ''}</div>
        <div class="meta">Fiche de l’annuaire officiel mise à jour le ${ech(m.maj)}</div>`
      : `<div class="liens">${lien(recherche('MDPH'), 'Chercher la MDPH dans l’annuaire officiel')}</div>`}
    </div>
    <div class="organisme">
      <b>Assurance Maladie</b> <span class="discret">(arrêt de travail, accident du travail, ALD, invalidité…)</span>
      <div>Téléphone : ${telLien('36 46')}</div>
      <div class="liens">${dep.ameli ? lien(dep.ameli, `Adresses et contacts, ${dep.nom}`) : `${lien('https://www.ameli.fr/assure/adresses-et-contacts', 'Adresses et contacts (ameli.fr)')}${lien(recherche('CPAM'), 'Les accueils du département')}`}</div>
      ${dep.ameli ? '' : '<div class="meta">Ce département a plusieurs caisses : la page ameli demande votre code postal.</div>'}
    </div>
    <div class="organisme">
      <b>Assurance retraite (Carsat)</b> <span class="discret">(retraite, et service social de la Carsat)</span>
      <div>Téléphone : ${telLien('39 60')}</div>
      <div class="liens">${lien('https://www.lassuranceretraite.fr', 'lassuranceretraite.fr')}</div>
    </div>
    <div class="organisme">
      <b>Un autre organisme</b> <span class="discret">(CAF, France Travail, CCAS de la mairie…)</span>
      <div class="liens">${lien(recherche(''), `L’annuaire officiel, ${dep.nom}`)}</div>
    </div>`;
  return `<section class="carte carte-contacts">
    <div class="carte-tete"><span class="pastille primaire">${ic('telephone')}</span><h2>Les contacts de mon département</h2></div>
    <label class="champ">Mon département
      <select data-choix-departement aria-label="Mon département"><option value="" ${dep ? '' : 'selected'}>Choisir…</option>${options}</select>
    </label>
    ${blocs}
    <p class="meta" style="margin-top:10px">Numéros : service gratuit + prix d’un appel. MDPH : Annuaire de l’administration, Service-Public.gouv.fr / DILA, licence ouverte 2.0, lu le ${ech(dateCourte(ANNUAIRE_LU_LE))}. Les coordonnées peuvent changer : la fiche officielle fait foi.</p>
  </section>`;
}

function carteMesContacts() {
  const contacts = etat.contactsDemarches ?? [];
  const liste = contacts.length ? `<ul class="liste">${contacts.map((c) => `<li class="contact-perso">
      <div class="corps"><span class="valeur">${ech(c.nom)}</span>${c.role ? `<br><span class="meta">${ech(c.role)}</span>` : ''}${c.telephone ? `<br>${telLien(c.telephone)}` : ''}${c.notes ? `<br><span class="meta">${ech(c.notes)}</span>` : ''}</div>
      <button class="bouton-rond" data-action="retirer-contact:${c.id}" aria-label="Retirer ${ech(c.nom)}">${ic('croix', 16)}</button>
    </li>`).join('')}</ul>` : '<p class="vide">Aucun contact noté pour l’instant.</p>';
  return `<section class="carte">
    <div class="carte-tete"><span class="pastille primaire">${ic('personne')}</span><h2>Mes contacts à moi</h2></div>
    <p class="discret">Votre assistante sociale, votre conseiller, la personne qui suit votre dossier.</p>
    ${liste}
    <details class="sel-autre" ${ui.erreurContact ? 'open' : ''}>
      <summary>Ajouter un contact</summary>
      <form data-form="contact-demarche" style="margin-top:10px">
        <label class="champ">Nom<input type="text" name="nom" placeholder="Mme Dupont" autocomplete="off" required></label>
        <div class="deux">
          <label class="champ">Rôle<input type="text" name="role" placeholder="Assistante sociale" autocomplete="off"></label>
          <label class="champ">Téléphone<input type="tel" name="telephone" autocomplete="off"></label>
        </div>
        <button class="bouton secondaire large" type="submit">Ajouter</button>
      </form>
      ${ui.erreurContact ? `<p class="erreur" style="margin-top:10px">${ech(ui.erreurContact)}</p>` : ''}
    </details>
  </section>`;
}

function vueDemarches() {
  const jour = aujourdhui();
  const aSurveiller = store.demarchesASurveiller(etat, jour);
  const { enCours, terminees } = store.demarchesRangees(etat);
  const autres = enCours.filter((d) => !d.surveillerLe); // celles qui ont une date sont déjà dans « À surveiller »
  const surveiller = aSurveiller.length ? `<section class="carte carte-surveiller">
      <div class="carte-tete"><span class="pastille ambre">${ic('calendrier')}</span><h2>À surveiller</h2><span class="compte">${aSurveiller.length}</span></div>
      <ul class="liste">${aSurveiller.map((d) => ligneDemarche(d, jour)).join('')}</ul>
      <p class="discret">Une date de relance ou de réponse attendue, notée par vous. Le carnet n’envoie aucune alerte.</p>
    </section>` : '';
  const liste = (titre, demarches, icone) => `<section class="carte">
      <div class="carte-tete"><span class="pastille primaire">${ic(icone)}</span><h2>${titre}</h2><span class="compte">${demarches.length}</span></div>
      <ul class="liste">${demarches.map((d) => ligneDemarche(d, jour)).join('')}</ul>
    </section>`;
  return `<div class="tete-page"><h1 class="titre-page">Mes démarches</h1>${boutonAide('Démarches')}</div>
    <p class="sous-titre">Le suivi de mes dossiers, et les contacts utiles de mon département.</p>
    ${bandeauExemple()}
    <button class="bouton large" data-action="ouvrir:demarche:">${ic('plus', 18)} Noter une démarche</button>
    ${surveiller}
    ${autres.length ? liste(aSurveiller.length ? 'Les autres, en cours' : 'En cours', autres, 'demarches') : enCours.length ? '' : '<section class="carte"><p class="vide">Aucune démarche notée. Touchez « Noter une démarche » : une demande à la MDPH, un arrêt de travail à envoyer, un recours…</p></section>'}
    ${terminees.length ? `<details class="carte replie"><summary><b>Terminées</b> <span class="compte">${terminees.length}</span></summary><ul class="liste">${terminees.map((d) => ligneDemarche(d, jour)).join('')}</ul></details>` : ''}
    ${cartePistes()}
    ${carteFormulaires()}
    ${carteContactsOfficiels()}
    ${carteMesContacts()}
    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('alerte')}</span><h2>Bon à savoir</h2></div>
      <ul class="liste-simple">
        <li><b>Le carnet range ce que vous notez.</b> Il ne dit pas à quoi vous avez droit : chaque situation est différente.</li>
        <li><b>Une assistante sociale peut vous aider</b> à savoir quelles démarches faire et à remplir les dossiers : à l’hôpital, à l’Assurance Maladie, à la Carsat ou à la mairie (CCAS).</li>
        <li><b>Gardez une copie</b> de chaque dossier envoyé et de chaque réponse : photographiez-les et rangez-les dans « Mes documents ».</li>
      </ul>
    </section>
    ${mention()}`;
}

// Version 43 : des pistes selon la situation choisie, résumées d'après Service-Public.gouv.fr.
const demarcheDejaNotee = (f) => (etat.demarches ?? []).find((d) => d.quoi === f.titre && store.demarcheEnCours(d)) ?? null;

function cartePistes() {
  const choisies = etat.situations ?? [];
  const blocs = SITUATIONS.filter((s) => choisies.includes(s.id)).map((s) => `<h3 class="titre-situation">${ech(s.titre)}</h3>
      <ul class="liste">${fichesDeSituation(s.id).map((f) => `<li><button class="ligne" data-action="ouvrir:fiche-demarche:${f.id}"><span class="corps">
        <span class="valeur">${ech(f.titre)}</span>${demarcheDejaNotee(f) ? ' <span class="etiquette vert">Dans mes démarches</span>' : ''}<br>
        <span class="meta">${ech(f.organisme)}</span>
      </span><span class="chevron">${ic('chevron', 18)}</span></button></li>`).join('')}</ul>`).join('');
  return `<section class="carte carte-pistes">
      <div class="carte-tete"><span class="pastille bleu">${ic('fiche')}</span><h2>Pistes selon ma situation</h2></div>
      <p class="discret">Touchez une ou plusieurs situations : le carnet montre des démarches souvent liées, résumées d’après Service-Public.gouv.fr. Il ne dit pas à quoi vous avez droit.</p>
      <div class="puces-situation">${SITUATIONS.map((s) => `<button class="puce-situation${choisies.includes(s.id) ? ' choisie' : ''}" data-action="situation:${s.id}" aria-pressed="${choisies.includes(s.id)}"><b>${ech(s.titre)}</b><small>${ech(s.detail)}</small></button>`).join('')}</div>
      ${blocs}
    </section>`;
}

// Version 45 : les formulaires officiels, vers la page Service-Public de chacun (toujours la dernière version).
function carteFormulaires() {
  const titreSituation = (id) => SITUATIONS.find((s) => s.id === id)?.titre ?? '';
  const ligne = (f) => `<li class="formulaire"><a class="ligne" href="${ech(f.url)}" target="_blank" rel="noopener"><span class="corps">
      <span class="valeur">${ech(f.titre)}</span><br>
      <span class="meta">${ech(f.cerfa)} · ${ech(titreSituation(f.situation))}</span><br>
      <span class="discret">${ech(f.note)}</span>
    </span><span class="chevron">${ic('chevron', 18)}</span></a></li>`;
  const aRemplir = FORMULAIRES.filter((f) => f.qui === 'vous');
  const autres = FORMULAIRES.filter((f) => f.qui !== 'vous');
  return `<details class="carte replie carte-formulaires">
      <summary><span class="pastille bleu">${ic('fiche')}</span><b>Les formulaires officiels</b> <span class="compte">${FORMULAIRES.length}</span></summary>
      <p class="discret">Chaque lien ouvre la page officielle du formulaire sur Service-Public.gouv.fr, toujours dans sa dernière version : on peut le remplir, le télécharger ou l’imprimer. Un formulaire rempli peut ensuite être rangé dans « Mes documents ».</p>
      <h3 class="titre-situation">À remplir par vous</h3>
      <ul class="liste">${aRemplir.map(ligne).join('')}</ul>
      <h3 class="titre-situation">Remplis par le médecin ou l’employeur</h3>
      <p class="discret">Pour savoir à quoi ils ressemblent et ce qu’ils contiennent.</p>
      <ul class="liste">${autres.map(ligne).join('')}</ul>
      <p class="source-fiche">Pages lues sur Service-Public.gouv.fr (DILA) le ${dateCourte(FICHES_LUES_LE)} ; la date de vérification de chaque page est indiquée sur celle-ci.</p>
      <button class="bouton neutre large" data-action="nav:documents">${ic('dossier', 18)} Ouvrir Mes documents</button>
    </details>`;
}

function feuilleFicheDemarche(id) {
  const f = ficheParId(id);
  if (!f) return `<div class="feuille-tete"><h2>Fiche introuvable</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>`;
  const deja = demarcheDejaNotee(f);
  const liste = (titre, items) => (items.length ? `<h3 class="titre-situation">${titre}</h3><ul class="liste-simple">${items.map((x) => `<li>${ech(x)}</li>`).join('')}</ul>` : '');
  return `<div class="feuille-tete"><h2>${ech(f.titre)}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <div class="fiche-demarche">
      <p>${ech(f.resume)}</p>
      <p class="meta">Auprès de : <b>${ech(f.organisme)}</b></p>
      ${liste('Comment ça se passe', f.points)}
      ${liste('Délais', f.delais)}
      ${f.formulaires.length ? `<h3 class="titre-situation">Liens officiels</h3><div class="liens">${f.formulaires.map((l) => `<a class="lien-externe" href="${ech(l.url)}" target="_blank" rel="noopener">${ech(l.titre)}</a>`).join('')}</div>` : ''}
      ${f.aide ? `<p class="discret">Pour se faire aider : ${ech(f.aide)}</p>` : ''}
      <p class="source-fiche">Résumé de la fiche officielle « <a class="lien-externe" href="${ech(f.source.url)}" target="_blank" rel="noopener">${ech(f.source.titre)}</a> », Service-Public.gouv.fr (DILA), vérifiée le ${ech(f.source.verifie)}, lue par le carnet le ${dateCourte(FICHES_LUES_LE)}. La fiche officielle fait foi ; une assistante sociale peut vous dire si cette démarche vous concerne.</p>
    </div>
    ${deja ? `<button class="bouton neutre large" data-action="ouvrir:demarche:${deja.id}">Déjà dans mes démarches : la voir</button>`
      : `<button class="bouton large" data-action="commencer-fiche:${f.id}">${ic('plus', 18)} Je commence cette démarche</button>`}`;
}

function feuilleDemarche(id) {
  const d = id ? store.demarcheParId(etat, id) : null;
  const sf = ui.feuille?.saisie ?? {};
  const v = (champ) => sf[champ] ?? d?.[champ] ?? '';
  const docs = store.documentsRanges(etat);
  return `<div class="feuille-tete"><h2>${d ? 'Ma démarche' : 'Noter une démarche'}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="demarche" data-id="${ech(d?.id ?? '')}">
      <label class="champ">La démarche<input type="text" name="quoi" value="${ech(v('quoi'))}" placeholder="Demande de carte mobilité inclusion" autocomplete="off" required></label>
      <label class="champ">Auprès de<input type="text" name="organisme" value="${ech(v('organisme'))}" list="liste-organismes" placeholder="MDPH" autocomplete="off"></label>
      <datalist id="liste-organismes">${store.ORGANISMES.map((o) => `<option value="${ech(o)}">`).join('')}</datalist>
      <label class="champ">Où elle en est
        <select name="etat">${store.ETATS_DEMARCHE.map((e) => `<option value="${e.id}" ${(v('etat') || 'a_faire') === e.id ? 'selected' : ''}>${e.libelle}</option>`).join('')}</select>
      </label>
      <div class="deux">
        <label class="champ">Envoyée le<input type="date" name="envoyeLe" value="${ech(v('envoyeLe'))}" max="${aujourdhui()}"></label>
        <label class="champ">À surveiller le<small>relance, réponse attendue</small><input type="date" name="surveillerLe" value="${ech(v('surveillerLe'))}"></label>
      </div>
      <label class="champ">N° de dossier<input type="text" name="numero" value="${ech(v('numero'))}" autocomplete="off"></label>
      ${docs.length ? `<label class="champ">Document lié<select name="documentId"><option value="">Aucun</option>${docs.map((x) => `<option value="${x.id}" ${v('documentId') === x.id ? 'selected' : ''}>${ech(x.titre)}</option>`).join('')}</select></label>` : ''}
      <label class="champ">Notes<textarea name="notes" placeholder="Pièces envoyées, personne jointe, réponse…">${ech(v('notes'))}</textarea></label>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer</button>
    </form>
    ${d?.documentId && store.documentsRanges(etat).some((x) => x.id === d.documentId) ? `<button class="bouton neutre large" style="margin-top:10px" data-action="ouvrir:document:${d.documentId}">Voir le document lié</button>` : ''}
    ${d ? `<button class="lien-discret" style="margin-top:14px" data-action="retirer-demarche:${d.id}">Retirer cette démarche</button>` : ''}`;
}

function vueDocuments() {
  const docs = store.documentsRanges(etat);
  const groupes = store.CATEGORIES_DOCUMENTS.map((cat) => ({ cat, liste: docs.filter((d) => d.categorie === cat) })).filter((g) => g.liste.length);
  const listes = groupes.map(({ cat, liste }) => `<section class="carte">
      <div class="carte-tete"><span class="pastille bleu">${ic('dossier')}</span><h2>${ech(cat)}</h2><span class="compte">${liste.length}</span></div>
      <ul class="liste">${liste.map((d) => `<li><button class="ligne" data-action="ouvrir:document:${d.id}"><span class="icone-doc">${ic(estPdf(d) ? 'fiche' : 'photo', 22)}</span><span class="corps">
        <span class="valeur">${ech(d.titre)}</span><br>
        <span class="meta">${[d.date ? dateCourte(d.date) : '', estPdf(d) ? 'PDF' : 'image', d.taille ? enTaille(d.taille) : ''].filter(Boolean).join(' · ')}</span>
      </span><span class="chevron">${ic('chevron', 18)}</span></button></li>`).join('')}</ul>
    </section>`).join('');
  return `<div class="tete-page"><h1 class="titre-page">Mes documents</h1>${boutonAide('Documents')}</div>
    <p class="sous-titre">Ordonnances, prises de sang, comptes rendus : rangés sur ce téléphone, lisibles même sans connexion.</p>
    ${ui.erreurDocument ? `<p class="erreur">${ech(ui.erreurDocument)}</p>` : ''}
    <button class="bouton large" data-action="choisir-document">${ic('plus', 18)} Ajouter un document</button>
    <input type="file" id="fichier-document" accept="application/pdf,image/*" hidden>
    ${listes || '<section class="carte"><p class="vide">Aucun document rangé pour l’instant.</p></section>'}
    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('alerte')}</span><h2>Bon à savoir</h2></div>
      <ul class="liste-simple">
        <li><b>Un document reçu par mail</b> (résultats du laboratoire, ordonnance) : ouvrez la pièce jointe, enregistrez-la sur le téléphone, puis touchez « Ajouter un document » et choisissez-la. Le carnet ne peut pas lire vos mails lui-même.</li>
        <li><b>Rien n’est envoyé.</b> Le carnet ne lit pas le contenu des documents : c’est vous qui les nommez et les rangez.</li>
        <li><b>Si le téléphone est perdu ou vidé, les documents disparaissent avec le carnet.</b> La sauvegarde (bouton en haut à droite) les contient : gardez le fichier ailleurs. Gardez aussi les originaux.</li>
      </ul>
      <p class="discret" id="place-occupee" style="margin-top:10px"></p>
    </section>
    ${mention()}`;
}

async function afficherPlace() {
  const el = document.getElementById('place-occupee');
  if (!el) return;
  const place = await coffre.placeOccupee();
  if (place && place.quota) el.textContent = `Place prise par le carnet sur ce téléphone : ${enTaille(place.utilise)}, sur ${enTaille(place.quota)} que le navigateur lui laisse.`;
}

let urlDocument = null; // adresse temporaire du fichier ouvert, libérée à la fermeture

function feuilleAjoutDocument() {
  const f = ui.feuille.fichier;
  const titre = (f?.name ?? '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return formulaireDocument({ titre, categorie: '', date: aujourdhui() }, `Ajouter : ${f?.name ?? ''}`, 'document');
}

function formulaireDocument(d, titreFeuille, formulaire, id = '') {
  return `<div class="feuille-tete"><h2>${ech(titreFeuille)}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="${formulaire}" data-id="${ech(id)}">
      <label class="champ">Nom du document<input type="text" name="titre" value="${ech(d.titre)}" autocomplete="off" required></label>
      <div class="champ"><span class="titre-champ">Rangé dans</span>
        <div class="coches choix-unique">${store.CATEGORIES_DOCUMENTS.map((c) => `<label><input type="radio" name="categorie" value="${ech(c)}" ${c === (d.categorie || 'Autre') ? 'checked' : ''}>${ech(c)}</label>`).join('')}</div></div>
      <label class="champ">Date du document<small>Celle écrite sur le document (date de l’ordonnance, du prélèvement…).</small><input type="date" name="date" value="${ech(d.date)}" max="${aujourdhui()}"></label>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer</button>
    </form>`;
}

function feuilleDocument(id) {
  const d = (etat.documents ?? []).find((x) => x.id === id);
  const tete = `<div class="feuille-tete"><h2>${ech(d?.titre ?? 'Document')}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>`;
  if (!d) return `${tete}<p class="vide">Ce document n’existe plus dans le carnet.</p>`;
  return `${tete}
    <p class="discret">${ech([d.categorie, d.date ? `daté du ${dateCourte(d.date)}` : '', d.taille ? enTaille(d.taille) : ''].filter(Boolean).join(' · '))}</p>
    <div class="apercu-document" id="apercu-document" data-id="${ech(d.id)}"><p class="discret">Ouverture…</p></div>
    <div class="rangee" style="margin-top:12px" id="actions-document"></div>
    <div class="rangee" style="margin-top:8px">
      <button class="bouton neutre" data-action="ouvrir:modif-document:${d.id}">Renommer, classer</button>
      <button class="bouton danger" data-action="retirer-document:${d.id}">Retirer</button>
    </div>`;
}

/** Remplit l'aperçu une fois la feuille affichée : le fichier est lu sur l'appareil, sans réseau. */
async function remplirApercu() {
  const bloc = document.getElementById('apercu-document');
  if (urlDocument && !bloc) { URL.revokeObjectURL(urlDocument); urlDocument = null; }
  if (!bloc || bloc.dataset.rempli) return;
  bloc.dataset.rempli = '1';
  const d = (etat.documents ?? []).find((x) => x.id === bloc.dataset.id);
  let fichier;
  try { fichier = await coffre.lire(d.id); } catch (e) { console.error(e); }
  if (!fichier) { bloc.innerHTML = '<p class="vide">Le fichier n’est pas sur cet appareil (sauvegarde reprise sans lui ?).</p>'; return; }
  if (urlDocument) URL.revokeObjectURL(urlDocument);
  urlDocument = URL.createObjectURL(fichier);
  const nom = d.nomFichier || `${d.titre}${estPdf(d) ? '.pdf' : ''}`;
  if (!estPdf(d)) bloc.innerHTML = `<img class="photo-entiere" src="${urlDocument}" alt="${ech(d.titre)}">`;
  else if (navigator.pdfViewerEnabled) bloc.innerHTML = `<iframe class="lecteur-pdf" src="${urlDocument}" title="${ech(d.titre)}"></iframe>`;
  else bloc.innerHTML = '<p class="discret">Ce navigateur n’affiche pas les PDF à l’intérieur d’une page. Touchez « Ouvrir » : le PDF s’ouvre dans le lecteur du téléphone, puis revenez au carnet par le geste « retour ».</p>';
  document.getElementById('actions-document').innerHTML = `<a class="bouton" href="${urlDocument}" target="_blank" rel="noopener">Ouvrir en grand</a>
    <a class="bouton neutre" href="${urlDocument}" download="${ech(nom)}">Enregistrer une copie</a>`;
}

/** Fichiers du coffre pour la sauvegarde : { identifiant: data URL }. */
async function documentsPourSauvegarde() {
  const fichiers = await coffre.tous();
  const sortie = {};
  for (const [id, blob] of fichiers) if ((etat.documents ?? []).some((d) => d.id === id)) sortie[id] = await coffre.versDataUrl(blob);
  return sortie;
}

async function remplacerDocuments(objet) {
  const blobs = {};
  for (const [id, url] of Object.entries(objet)) blobs[id] = await coffre.depuisDataUrl(url);
  await coffre.remplacer(blobs);
}

// ---------- Écran : Ma fiche ----------

function vueFiche() {
  // « Alimentation et poids » se règle depuis l'accueil (Poids, Alimentation, Liquides) : pas de doublon ici.
  const themes = THEMES.filter((t) => t.id !== 'alimentation').map((t) => carteTheme(t)).join('');
  const dispositif = carteTheme(DISPOSITIF, 'À part de la fiche de sortie : ce n’est pas le service de réadaptation qui le suit, mais le centre de suivi du dispositif. Laissez vide si vous n’en avez pas.');

  const message = ui.messageFiche ? `<div class="bandeau reception">${ic('coche', 20)}<div class="corps"><b>Fiche enregistrée.</b> ${ech(ui.messageFiche)}</div></div>` : '';
  const remplir = lireBrouillon() ? carteBrouillon() : `<button class="bouton large" data-action="nav:remplir">${ic('fiche', 18)} Remplir toute ma fiche d’un coup</button>`;

  return `<div class="tete-page"><h1 class="titre-page">Ma fiche</h1>${boutonAide('Ma fiche')}</div>
    <p class="sous-titre">Ce que vos soignants ont écrit pour vous. Un champ vide reste vide : rien n’est complété à leur place.</p>
    ${message}${bandeauExemple()}${remplir}
    <p class="discret" style="padding:0 2px">Ou touchez une ligne pour changer un seul renseignement. Le poids, le sel et les liquides se règlent aussi depuis l’accueil.</p>
    ${carteMedecins()}${themes}${dispositif}${mention()}`;
}

/** Un thème de la fiche (ou le dispositif, version 21) : chaque ligne s'ouvre d'un toucher. */
function carteTheme(t, explication = '') {
    const renseignes = t.champs.filter((c) => store.consigneCourante(etat, c.id)).length;
    const lignes = t.champs.map((c) => {
      const v = store.consigneCourante(etat, c.id);
      // Un numéro de téléphone dans la ligne : un bouton « Appeler » à côté (un lien ne peut pas aller dans le bouton de la ligne).
      const tel = v ? telephonesDans(v.valeur)[0] : null;
      const appeler = tel ? `<a class="bouton-appel" href="tel:${tel.numero}" aria-label="Appeler le ${ech(tel.texte)} (${ech(c.libelle)})">${ic('telephone', 18)} Appeler</a>` : '';
      return `<li${tel ? ' class="avec-appel"' : ''}>${appeler}<button class="ligne" data-action="ouvrir:consigne:${c.id}">
        <span class="corps">
          <span class="libelle">${ech(c.libelle)}</span><br>
          ${v
            ? `<span class="valeur">${avecUnite(c, v.valeur)}</span>${c.simple ? '' : `<br><span class="meta">${origine(v)}</span><br>${etiquetteReevaluation(v)}`}`
            : '<span class="vide">Non renseigné</span>'}
        </span>
        <span class="chevron">${ic('chevron', 18)}</span>
      </button></li>`;
    }).join('');
    return `<section class="carte">
      <div class="carte-tete"><span class="pastille ${t.couleur}">${ic(t.icone)}</span><h2>${ech(t.titre)}</h2><span class="compte">${renseignes} / ${t.champs.length}</span></div>
      ${explication ? `<p class="discret">${ech(explication)}</p>` : ''}
      <ul class="liste">${lignes}</ul>
    </section>`;
}

/** Les médecins enregistrés une fois, pour les choisir ensuite d'une touche. */
function carteMedecins() {
  const liste = etat.medecins ?? [];
  return `<section class="carte">
      <div class="carte-tete"><span class="pastille bleu">${ic('fiche')}</span><h2>Mes médecins</h2><span class="compte">${liste.length || ''}</span></div>
      <p class="discret">Enregistrés une fois ici, ils se choisissent d’une touche quand vous recopiez une consigne.</p>
      ${liste.length ? `<ul class="liste">${liste.map((m) => `<li><div class="ligne"><div class="corps"><span class="valeur">${ech(m.nom)}</span>${m.fonction ? `<br><span class="meta">${ech(m.fonction)}</span>` : ''}</div>
        <button class="bouton-rond" data-action="retirer-medecin:${m.id}" aria-label="Retirer ${ech(m.nom)}">${ic('croix', 18)}</button></div></li>`).join('')}</ul>` : ''}
      <form data-form="medecin" style="display:grid;gap:10px;margin-top:12px">
        <div class="deux">
          <label class="champ">Nom<input type="text" name="nom" placeholder="Dr Martin" autocomplete="off" required></label>
          <label class="champ">Fonction<input type="text" name="fonction" placeholder="cardiologue" autocomplete="off"></label>
        </div>
        ${ui.erreurMedecin ? `<p class="erreur">${ech(ui.erreurMedecin)}</p>` : ''}
        <button class="bouton secondaire large" type="submit">${ic('plus', 18)} Ajouter ce médecin</button>
      </form>
    </section>`;
}

/** « Continuer ma fiche » : affiché tant qu'une fiche commencée n'est pas enregistrée. */
function carteBrouillon() {
  const b = lireBrouillon();
  if (!b) return '';
  const quand = b.commenceLe ? ` le ${dateCourte(versIso(new Date(b.commenceLe)))}` : '';
  return `<section class="carte carte-brouillon">
      <div class="carte-tete"><span class="pastille ambre">${ic('fiche')}</span><h2>Fiche commencée, pas encore enregistrée</h2></div>
      <p class="discret">Commencée${quand}. Tout ce que vous avez tapé est gardé.</p>
      <button class="bouton large" style="margin-top:12px" data-action="nav:remplir">Continuer ma fiche</button>
    </section>`;
}

/** Les médecins à toucher, et de quoi en ajouter un sans quitter l'écran. */
function choixMedecin(choisi, titre) {
  const liste = etat.medecins ?? [];
  return `<div class="champ"><span class="titre-champ">${titre}</span>
      ${liste.length
        ? `<div class="coches choix-unique choix-medecin">${liste.map((m) => `<label><input type="radio" name="medecin" value="${ech(m.id)}" ${m.id === choisi ? 'checked' : ''}><span><b>${ech(m.nom)}</b>${m.fonction ? `<br><small>${ech(m.fonction)}</small>` : ''}</span></label>`).join('')}</div>`
        : '<small>Aucun médecin enregistré. Ajoutez-le une fois ci-dessous : ensuite, il suffira de le toucher.</small>'}
      <details class="ajout-medecin" ${liste.length ? '' : 'open'}><summary>${ic('plus', 16)} Ajouter un médecin</summary>
        <div class="deux">
          <label class="champ">Nom<input type="text" name="nouveauNom" placeholder="Dr Martin" autocomplete="off"></label>
          <label class="champ">Fonction<input type="text" name="nouvelleFonction" placeholder="cardiologue" autocomplete="off"></label>
        </div>
        <button class="bouton secondaire" type="button" data-action="ajouter-medecin">Ajouter et choisir</button>
      </details>
    </div>`;
}

/** Le nom écrit dans « Écrit par » : le médecin touché, ou celui tapé dans « Ajouter un médecin » sans avoir appuyé. */
function auteurDepuis(s) {
  if (!s.medecin && String(s.nouveauNom ?? '').trim()) {
    if (!enregistrer(store.ajouterMedecin(etat, { nom: s.nouveauNom, fonction: s.nouvelleFonction }, maintenant()))) throw new Error(ECHEC_ENREGISTREMENT);
    return store.signatureMedecin(etat.medecins[etat.medecins.length - 1]);
  }
  return store.signatureMedecin(store.medecinParId(etat, s.medecin));
}

// ---------- Écran : Remplir ma fiche (version 17) ----------

function champRemplir(c, v) {
  const saisie = c.long
    ? `<textarea name="c-${c.id}" rows="2">${ech(v)}</textarea>`
    : `<span class="${c.unite ? 'champ-unite' : ''}"><input type="text" name="c-${c.id}" value="${ech(v)}" ${c.unite ? 'inputmode="decimal"' : ''} autocomplete="off">${c.unite ? `<span>${c.unite}</span>` : ''}</span>`;
  return `<label class="champ">${ech(c.libelle)}${c.aide ? `<small>${ech(c.aide)}</small>` : ''}${saisie}</label>`;
}

// Les médicaments de la fiche : une ligne par médicament, numérotée m0-, m1-… dans le formulaire.
// Sans brouillon, les lignes sont celles des médicaments en cours du carnet.
const momentsDeLaLigne = (s, i) => Object.fromEntries(MOMENTS.map((mo) => [mo.id, s[`m${i}-${mo.id}`] === 'on']));

function lignesMedsDepuis(s) {
  if (s.nbMeds === undefined) {
    return store.medicamentsEnCours(etat).map((m) => ({ id: m.id, nom: m.nom, dose: m.dose, moments: { ...m.moments }, aQuoiCaSert: m.aQuoiCaSert, arreter: false }));
  }
  return Array.from({ length: Number(s.nbMeds) || 0 }, (_, i) => ({
    id: s[`m${i}-id`] ?? '', nom: s[`m${i}-nom`] ?? '', dose: s[`m${i}-dose`] ?? '', moments: momentsDeLaLigne(s, i),
    aQuoiCaSert: s[`m${i}-aQuoiCaSert`] ?? '', arreter: s[`m${i}-arreter`] === 'on',
  }));
}

function saisieAvecLignes(s, lignes) {
  const reste = Object.fromEntries(Object.entries(s).filter(([nom]) => !/^m\d+-/.test(nom)));
  lignes.forEach((l, i) => {
    if (l.id) reste[`m${i}-id`] = l.id;
    Object.assign(reste, { [`m${i}-nom`]: l.nom, [`m${i}-dose`]: l.dose, [`m${i}-aQuoiCaSert`]: l.aQuoiCaSert });
    for (const mo of MOMENTS) if (l.moments[mo.id]) reste[`m${i}-${mo.id}`] = 'on';
    if (l.arreter) reste[`m${i}-arreter`] = 'on';
  });
  return { ...reste, nbMeds: String(lignes.length) };
}

function ligneMedRemplir(m, i) {
  return `<div class="med-soignant${m.arreter ? ' a-arreter' : ''}">
      ${m.id ? `<input type="hidden" name="m${i}-id" value="${ech(m.id)}">` : ''}
      <div class="deux">
        <label class="champ">Nom<input type="text" name="m${i}-nom" value="${ech(m.nom)}" placeholder="Tel qu’écrit sur l’ordonnance" autocomplete="off"></label>
        <label class="champ">Dose<input type="text" name="m${i}-dose" value="${ech(m.dose)}" placeholder="5 mg" autocomplete="off"></label>
      </div>
      <div class="coches">${MOMENTS.map((mo) => `<label><input type="checkbox" name="m${i}-${mo.id}" ${m.moments[mo.id] ? 'checked' : ''}>${mo.libelle}</label>`).join('')}</div>
      <label class="champ">À quoi ça sert<small>Facultatif. La ligne écrite par le soignant.</small><input type="text" name="m${i}-aQuoiCaSert" value="${ech(m.aQuoiCaSert)}" autocomplete="off"></label>
      <div class="rangee med-actions">
        ${m.id
          ? `<label class="arreter"><input type="checkbox" name="m${i}-arreter" ${m.arreter ? 'checked' : ''}> La fiche arrête ce médicament</label>`
          : `<span class="etiquette neutre">Nouveau</span><button class="lien" type="button" data-action="retirer-ligne-med:${i}">Retirer la ligne</button>`}
      </div>
    </div>`;
}

function vueRemplir() {
  const b = lireBrouillon();
  const s = b?.saisie ?? {};
  const valeurDe = (id) => s[`c-${id}`] ?? store.consigneCourante(etat, id)?.valeur ?? '';
  const themes = THEMES.map((t) => {
    const remplis = t.champs.filter((c) => String(valeurDe(c.id)).trim()).length;
    return `<details class="carte theme-soignant" data-theme-remplir="${t.id}" ${ui.themesOuverts.has(t.id) ? 'open' : ''}>
        <summary class="carte-tete"><span class="pastille ${t.couleur}">${ic(t.icone)}</span><h2>${ech(t.titre)}</h2><span class="compte">${remplis} / ${t.champs.length}</span><span class="chevron">${ic('chevron', 18)}</span></summary>
        <div class="bloc">${t.champs.map((c) => champRemplir(c, valeurDe(c.id))).join('')}</div>
      </details>`;
  }).join('');
  const lignes = lignesMedsDepuis(s);
  const meds = `<details class="carte theme-soignant" data-theme-remplir="medicaments" ${ui.themesOuverts.has('medicaments') ? 'open' : ''}>
      <summary class="carte-tete"><span class="pastille bleu">${ic('medicaments')}</span><h2>Médicaments</h2><span class="compte">${lignes.length || ''}</span><span class="chevron">${ic('chevron', 18)}</span></summary>
      <p class="discret">Vos médicaments en cours sont déjà là. Changez la dose ou les moments si la fiche le dit ; cochez « La fiche arrête ce médicament » s’il est arrêté ; ajoutez ceux qui manquent. La photo de la boîte s’ajoute dans l’écran Médicaments.</p>
      <input type="hidden" name="nbMeds" value="${lignes.length}">
      <div class="bloc">${lignes.map(ligneMedRemplir).join('')}</div>
      <button class="bouton secondaire large" type="button" data-action="ajouter-ligne-med" style="margin-top:12px">${ic('plus', 18)} Ajouter un médicament</button>
      <div class="bloc" style="margin-top:16px">${champRemplir(CHAMP_OUBLI, valeurDe(CHAMP_OUBLI.id))}</div>
    </details>`;

  return `<div class="tete-page"><h1 class="titre-page">Remplir ma fiche</h1>${boutonAide('Ma fiche')}</div>
    <p class="sous-titre">Recopiez votre fiche de sortie en une fois. Ce que vous tapez est gardé au fur et à mesure : si vous quittez cet écran sans le vouloir, le bouton « Continuer ma fiche » vous ramène ici.</p>
    ${bandeauExemple()}
    <form data-form="remplir" class="formulaire-soignant">
      <section class="carte">
        <div class="carte-tete"><span class="pastille primaire">${ic('fiche')}</span><h2>Qui a rempli la fiche</h2></div>
        <div class="bloc">
          ${choixMedecin(s.medecin ?? '', 'Fiche remplie par')}
          <label class="champ">Date de la fiche<small>La date du jour est mise d’office. Changez-la si la fiche a été écrite un autre jour.</small><input type="date" name="date" value="${ech(s.date ?? aujourdhui())}" max="${aujourdhui()}"></label>
        </div>
      </section>
      ${themes}
      ${meds}
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer ma fiche</button>
      <p class="discret" style="text-align:center">Seuls les champs et médicaments nouveaux ou modifiés sont enregistrés, chacun avec le médecin et la date choisis en haut. Ce qui était déjà écrit reste dans l’historique ; vider un champ ne l’efface pas du carnet.</p>
      ${b ? '<button class="bouton neutre large" type="button" data-action="abandonner-brouillon">Abandonner cette fiche commencée</button>' : ''}
    </form>
    ${mention()}`;
}

// ---------- Écran : Poids ----------

function svgCourbe() {
  const ref = store.consigneCourante(etat, 'poids_reference');
  const reference = ref ? store.lireKg(ref.valeur) : null;
  const g = geometrie(etat.poids, { aujourdhui: aujourdhui(), jours: ui.periode || null, reference });
  if (!g) return '<p class="vide" style="padding:24px 0;text-align:center">Aucune pesée sur cette période.</p>';
  const droite = g.largeur - g.marge.droite;
  return `<svg class="courbe" viewBox="0 0 ${g.largeur} ${g.hauteur}" role="img" aria-label="Courbe des pesées">
    <defs><linearGradient id="fondu" x1="0" y1="0" x2="0" y2="1"><stop class="fondu-haut" offset="0"/><stop class="fondu-bas" offset="1"/></linearGradient></defs>
    ${g.graduations.map((t) => `<line class="grille" x1="${g.marge.gauche}" x2="${droite}" y1="${t.y}" y2="${t.y}"/><text class="axe" x="${g.marge.gauche - 8}" y="${t.y + 4}" text-anchor="end">${t.kg.toLocaleString('fr-FR')}</text>`).join('')}
    ${g.yReference !== null ? `<line class="reference" x1="${g.marge.gauche}" x2="${droite}" y1="${g.yReference}" y2="${g.yReference}"/>` : ''}
    ${g.points.length > 1 ? `<path d="${g.aire}" fill="url(#fondu)"/><path class="trace" d="${g.trace}"/>` : ''}
    ${g.points.map((p) => `<circle class="point" cx="${p.x}" cy="${p.y}" r="${g.points.length > 45 ? 2 : 3.5}" data-lecture="${ech(`${dateCourte(p.date)} : ${nombre(p.kg)} kg`)}"><title>${dateCourte(p.date)} : ${nombre(p.kg)} kg</title></circle>`).join('')}
    <text class="axe" x="${g.marge.gauche}" y="${g.hauteur - 6}">${dateTresCourte(g.debut)}</text>
    <text class="axe" x="${droite}" y="${g.hauteur - 6}" text-anchor="end">${dateTresCourte(g.fin)}</text>
  </svg>
  <p class="lecture-courbe" id="lecture-courbe" aria-live="polite">Touchez la courbe pour lire une pesée.</p>
  <div class="legende"><span><i></i>Mes pesées</span>${g.yReference !== null ? '<span><i class="ref"></i>Poids de référence écrit sur la fiche</span>' : ''}</div>`;
}

function vuePoids() {
  const derniere = etat.poids[etat.poids.length - 1];
  const periodes = [[30, '1 mois'], [90, '3 mois'], [0, 'Tout']];
  const consigne = parole('consigne_poids');
  const pesees = [...etat.poids].reverse(); // version 37 : toutes, repliées derrière un bouton

  return `<div class="tete-page"><h1 class="titre-page">Mon poids</h1>${boutonAide('Poids')}</div>
    ${bandeauExemple()}
    <section class="carte">
      ${derniere
        ? `<div class="grand-nombre">${nombre(derniere.kg)}<small>kg</small></div><p class="discret" style="margin-top:6px">Dernière pesée : ${ech(dateLongue(derniere.date))}</p>`
        : '<p class="vide">Aucune pesée notée.</p>'}
      <div style="display:flex;justify-content:flex-end;margin:14px 0 8px">
        <div class="periodes" role="group" aria-label="Période affichée">${periodes.map(([n, l]) => `<button class="${ui.periode === n ? 'actif' : ''}" data-action="periode:${n}">${l}</button>`).join('')}</div>
      </div>
      ${svgCourbe()}
      <p class="discret" style="margin-top:12px">Cette courbe montre vos pesées. Elle ne les interprète pas.</p>
    </section>

    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('fiche')}</span><h2>Ce que le médecin a écrit</h2></div>
      <ul class="liste">${ligneConsigne('poids_reference')}${ligneConsigne('automesure_poids')}${ligneConsigne('consigne_poids')}</ul>
      <p class="discret" style="margin-top:8px">Recopiez la phrase du médecin mot pour mot. Le carnet l’affiche, il ne l’interprète pas.</p>
    </section>

    <section class="carte">
      <div class="carte-tete"><span class="pastille primaire">${ic('plus')}</span><h2>Noter une pesée</h2></div>
      <form data-form="poids" style="display:grid;gap:12px">
        <div class="deux">
          <label class="champ">Date<input type="date" name="date" value="${aujourdhui()}" max="${aujourdhui()}" required></label>
          <label class="champ">Poids<span class="champ-unite"><input type="text" name="kg" inputmode="decimal" placeholder="78,4" autocomplete="off" required><span>kg</span></span></label>
        </div>
        <div class="dictee">${boutonDicter()}<span class="discret">Pour dicter : touchez ce micro, puis celui de votre clavier, et dites le poids.</span></div>
        ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
        <button class="bouton large" type="submit">Enregistrer</button>
      </form>
    </section>

    ${pesees.length ? `<section class="carte">
      <div class="carte-tete"><span class="pastille vert">${ic('calendrier')}</span><h2>Mes pesées</h2></div>
      <details class="liste-pesees"${ui.peseesOuvertes ? ' open' : ''}><summary class="bouton secondaire large"><span class="ouvrir">Voir la liste des pesées (${pesees.length})</span><span class="fermer">Masquer la liste</span></summary>
      <ul class="liste">${pesees.map((p) => `<li><div class="ligne">
        <div class="corps"><span class="valeur">${nombre(p.kg)} kg</span><br><span class="libelle">${ech(dateLongue(p.date))}</span></div>
        <button class="bouton-rond" data-action="suppr-poids:${p.date}" aria-label="Retirer la pesée du ${dateCourte(p.date)}">${ic('croix', 18)}</button>
      </div></li>`).join('')}</ul></details>
    </section>` : ''}
    ${mention()}`;
}

// ---------- Écran : Médicaments ----------

function vueMedicaments() {
  const meds = store.medicamentsEnCours(etat);
  const oubli = parole('en_cas_d_oubli');
  const cartes = meds.map((m) => {
    const moments = MOMENTS.filter((mo) => m.moments[mo.id]);
    return `<section class="carte">
      <div class="carte-tete" style="margin-bottom:0;align-items:flex-start">
        <span class="pastille bleu">${ic('medicaments')}</span>
        <div style="flex:1;min-width:0">
          <h2>${ech(m.nom)}</h2>
          ${m.dose ? `<div class="discret">${ech(m.dose)}</div>` : ''}
          <div class="moments">${moments.length ? moments.map((mo) => `<span>${mo.libelle}</span>`).join('') : '<span>Moment non renseigné</span>'}</div>
        </div>
        <button class="lien" data-action="ouvrir:medicament:${m.id}">Modifier</button>
      </div>
      ${photos.has(m.id) ? `<button class="vignette" data-action="ouvrir:photo:${m.id}" aria-label="Voir la photo de ${ech(m.nom)}"><img src="${photos.get(m.id)}" alt=""><span>${ic('photo', 16)} Voir la photo</span></button>` : ''}
      <div class="a-quoi"><b>À quoi ça sert</b>${m.aQuoiCaSert ? ech(m.aQuoiCaSert) : '<span class="vide">Non renseigné. Demandez à votre médecin ou à votre pharmacien de vous l’écrire en une ligne.</span>'}</div>
      ${m.ecritPar ? `<p class="ligne" style="padding:8px 0 0"><span class="meta">Écrit par ${ech(m.ecritPar)}</span></p>` : ''}
      ${store.versionPrecedente(m) ? `<p class="ligne" style="padding:4px 0 0"><span class="meta">Modifié le ${dateCourte(m.saisiLe.slice(0, 10))}. Avant : ${ech(descriptionPrise(store.versionPrecedente(m)))}</span></p>` : ''}
    </section>`;
  }).join('');

  return `<div class="tete-page"><h1 class="titre-page">Mes médicaments</h1>${boutonAide('Médicaments')}</div>
    <p class="sous-titre">La liste de votre ordonnance, avec ce à quoi sert chaque médicament.</p>
    ${bandeauExemple()}
    ${cartes || '<section class="carte"><p class="vide">Aucun médicament saisi.</p></section>'}
    <button class="bouton large" data-action="ouvrir:medicament">${ic('plus', 18)} Ajouter un médicament</button>
    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('horloge')}</span><h2>En cas d’oubli d’une prise</h2></div>
      ${oubli || `<p class="vide">Rien n’est noté sur votre fiche.</p>
        <p class="discret" style="margin-top:6px">Le carnet ne propose aucune conduite à tenir. Demandez à votre médecin ou à votre pharmacien, puis recopiez sa réponse.</p>
        <button class="bouton secondaire large" style="margin-top:12px" data-action="ouvrir:consigne:en_cas_d_oubli">Recopier la réponse</button>`}
    </section>
    <p class="mention">Les cases cochées sont un aide-mémoire. Le carnet ne rappelle rien et ne remplace pas votre ordonnance.</p>`;
}

// ---------- Le sel dans les aliments ----------

const ALIMENTS = new Map(FAMILLES_SEL.flatMap((f) => f.aliments.map((a) => [String(a.code), a])));
const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** « 53 g », « 1,8 g », ou « plus de 1 kg » pour les aliments presque sans sel. */
function quantitePourUnGramme(sel) {
  const g = store.grammesPourUnGrammeDeSel(sel);
  if (g === null || g > 1000) return 'plus de 1 kg';
  return g < 10 ? `${g.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} g` : `${Math.round(g)} g`;
}

const selPour100 = (sel) => (sel < 0.1 ? 'moins de 0,1 g' : `${sel.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} g`);

function carteSel() {
  const limite = store.limiteSelG(etat);
  const familles = FAMILLES_SEL.map((f) => `<details class="famille" data-famille="${f.id}" ${ui.famillesOuvertes.has(f.id) ? 'open' : ''}>
      <summary><span>${ech(f.titre)}</span><span class="compte">${f.aliments.length}</span></summary>
      <ul class="liste">${f.aliments.map((a) => `<li class="aliment" data-nom="${ech(sansAccent(a.nom))}"><button class="ligne" data-action="ouvrir:aliment:${a.code}">
        <span class="corps"><span class="valeur">${ech(a.nom)}</span><br><span class="meta">1 g de sel = ${quantitePourUnGramme(a.sel)}</span></span>
        <span class="teneur"><b>${selPour100(a.sel)}</b><small>pour 100 g</small></span>
      </button></li>`).join('')}</ul>
    </details>`).join('');

  return `<section class="carte" data-liste="aliments">
    <div class="carte-tete"><span class="pastille ambre">${ic('balance')}</span><h2>Le sel dans les aliments</h2></div>
    <p class="discret">${limite === null
      ? 'Ce que chaque aliment apporte en sel. Notez dans la fiche la limite écrite par votre médecin pour voir ce qu’une portion en représente.'
      : `Ce que chaque aliment apporte en sel. Votre limite écrite : <b>${limite.toLocaleString('fr-FR')} g par jour</b>.`} Touchez un aliment pour calculer votre portion.</p>
    <input type="text" class="recherche" data-recherche placeholder="Chercher un aliment" aria-label="Chercher un aliment" autocomplete="off" value="${ech(ui.recherche)}">
    <p class="vide" data-aucun hidden style="margin-top:12px">Aucun aliment de la liste ne correspond. Regardez l’étiquette du produit : le calcul est plus bas.</p>
    <div class="familles">${familles}</div>
    <p class="discret" style="margin-top:12px">Teneurs moyennes de la table Ciqual de l’Anses. D’une marque à l’autre, un produit peut être plus ou moins salé : son étiquette fait foi.</p>
  </section>`;
}

/** Le sel dans les eaux, de la plus salée à la moins salée : pour un litre et pour un verre. */
function carteEaux() {
  const ligne = (e) => `<li class="aliment" data-nom="${ech(sansAccent(e.nom))}"><div class="ligne">
      <span class="corps"><span class="valeur">${ech(e.nom)}</span>${e.origine ? ` <span class="meta">(${ech(e.origine)})</span>` : ''}<br>
        <span class="meta">1 litre : ${enGrammesDeSel(store.selDeLEau(1000, e.sodiumMgL))} de sel · un verre de 200 mL : ${enGrammesDeSel(store.selDeLEau(200, e.sodiumMgL))}</span></span>
      <span class="teneur"><b>${e.sodiumMgL.toLocaleString('fr-FR')}</b><small>mg de sodium par litre</small></span>
    </div></li>`;
  const famille = (id, titre, eaux) => `<details class="famille" data-famille="${id}" ${ui.famillesOuvertes.has(id) ? 'open' : ''}>
      <summary><span>${titre}</span><span class="compte">${eaux.length}</span></summary>
      <ul class="liste">${eaux.map(ligne).join('')}</ul>
    </details>`;
  const marques = EAUX.filter((e) => !e.courante);
  return `<section class="carte" data-liste="eaux">
    <div class="carte-tete"><span class="pastille bleu">${ic('goutte')}</span><h2>Le sel dans les eaux</h2></div>
    <p class="discret">L’étiquette d’une eau donne le sodium, pas le sel. Le carnet a fait le calcul : sel = sodium × 2,5. Certaines eaux gazeuses en apportent beaucoup.</p>
    <input type="text" class="recherche" data-recherche-eau placeholder="Chercher une eau" aria-label="Chercher une eau" autocomplete="off" value="${ech(ui.rechercheEau)}">
    <p class="vide" data-aucun hidden style="margin-top:12px">Aucune eau de la liste ne correspond. Sur l’écran Liquides, « Mon eau n’est pas dans la liste » permet de recopier son étiquette.</p>
    <div class="familles">${famille('eaux-courantes', 'Eaux courantes (moyennes)', EAUX.filter((e) => e.courante))}${famille('eaux-marques', 'Eaux de marque, de la plus salée à la moins salée', marques)}</div>
    <p class="discret" style="margin-top:12px">Teneurs de la table ${ech(VERSION_CIQUAL_EAUX)} de l’Anses. La composition d’une eau peut avoir changé depuis : l’étiquette de votre bouteille fait foi. L’eau du robinet varie selon la commune.</p>
  </section>`;
}

/** Applique une recherche à une liste affichée, sans la redessiner (la saisie garderait mal le curseur). */
function filtrerAliments() {
  filtrerListe(document.querySelector('[data-liste="aliments"]'), ui.recherche);
  filtrerListe(document.querySelector('[data-liste="eaux"]'), ui.rechercheEau);
}

function filtrerListe(racine, recherche) {
  if (!racine) return;
  const q = sansAccent(recherche.trim());
  let total = 0;
  for (const famille of racine.querySelectorAll('.famille')) {
    let visibles = 0;
    for (const li of famille.querySelectorAll('.aliment')) {
      const montre = !q || li.dataset.nom.includes(q);
      li.hidden = !montre;
      if (montre) visibles += 1;
    }
    famille.hidden = visibles === 0;
    if (q) famille.open = visibles > 0; else famille.open = ui.famillesOuvertes.has(famille.dataset.famille);
    total += visibles;
  }
  const aucun = racine.querySelector('[data-aucun]');
  if (aucun) aucun.hidden = total > 0;
}

function feuilleAliment(code) {
  const a = ALIMENTS.get(String(code));
  if (!a) return '';
  return `<div class="feuille-tete"><h2>${ech(a.nom)}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <div class="bloc">
      <div class="deux">
        <div class="tuile"><small>Pour 100 g</small><b>${selPour100(a.sel)}</b><small>de sel</small></div>
        <div class="tuile"><small>1 g de sel, c’est</small><b>${quantitePourUnGramme(a.sel)}</b><small>de cet aliment</small></div>
      </div>
      <section class="carte calcul" data-calcul="aliment" data-sel="${a.sel}">
        <label class="champ">Ma portion<span class="champ-unite"><input type="text" inputmode="decimal" data-entree="portion" placeholder="50" autocomplete="off"><span>g</span></span></label>
        <div class="portions">${[10, 20, 30, 50, 100, 150, 250].map((g) => `<button type="button" data-action="portion:${g}">${g} g</button>`).join('')}</div>
        <p class="resultat" data-resultat>= <b>…</b> g de sel<span data-part></span></p>
        ${store.limiteSelG(etat) === null ? '' : `<button class="bouton large" style="margin-top:12px" data-action="manger-aliment:${a.code}" data-manger disabled>Je l’ai mangé</button>`}
        ${ui.erreur ? `<p class="erreur" style="margin-top:10px">${ech(ui.erreur)}</p>` : ''}
      </section>
      <p class="discret">Dans la table ${ech(VERSION_CIQUAL)} : « ${ech(a.nomCiqual)} ». C’est une teneur moyenne : l’étiquette de votre produit fait foi.</p>
      ${store.limiteSelG(etat) === null ? '' : '<p class="discret">Le pourcentage compare la portion à la limite de sel écrite sur votre fiche. « Je l’ai mangé » l’ajoute à la salière du jour.</p>'}
    </div>`;
}

// ---------- Écran : Alimentation ----------

function vueAlimentation() {
  // Les deux limites chiffrées ont leur propre place (ici en tête, et sur l'écran Liquides).
  const maFiche = CHAMPS_DE_LA_FICHE.filter((id) => !['sel_limite', 'boissons_limite'].includes(id)).map((id) => {
    const c = CHAMPS.get(id);
    const v = store.consigneCourante(etat, id);
    return `<li><button class="ligne" data-action="ouvrir:consigne:${id}"><span class="corps">
      <span class="libelle">${ech(c.libelle)}</span><br>
      ${v ? `<span class="valeur">${avecUnite(c, v.valeur)}</span><br><span class="meta">${origine(v)}</span>` : '<span class="vide">Non renseigné</span>'}
    </span><span class="chevron">${ic('chevron', 18)}</span></button></li>`;
  }).join('');

  const groupes = GROUPES.map((g) => `<section class="carte groupe ${g.couleur}">
      <div class="carte-tete"><span class="pastille ${g.couleur}">${ic(g.icone)}</span><h2>${ech(g.titre)}</h2></div>
      <ul class="liste">${g.reperes.map((r) => `<li class="repere">
        <div class="repere-tete"><span class="valeur">${ech(r.titre)}</span><span class="etiquette ${g.couleur}">${ech(r.repere)}</span></div>
        ${r.detail ? `<p class="discret">${ech(r.detail)}</p>` : ''}
      </li>`).join('')}</ul>
      ${g.note ? `<p class="note-groupe">${ech(g.note)}</p>` : ''}
    </section>`).join('');

  return `<div class="tete-page"><h1 class="titre-page">Alimentation</h1>${boutonAide('Alimentation')}</div>
    <p class="sous-titre">Ma salière du jour, et le sel de chaque aliment.</p>
    ${bandeauExemple()}

    ${carteSaliere()}

    ${carteSel()}

    ${carteEaux()}

    <section class="carte">
      <div class="carte-tete"><span class="pastille primaire">${ic('fiche')}</span><h2>Ce que mes soignants ont ajouté</h2></div>
      <ul class="liste">${maFiche}</ul>
    </section>

    <div class="bandeau priorite">${ic('alerte', 20)}<div class="corps"><b>Vos consignes passent avant.</b> Les repères ci-dessous valent pour les adultes en général. Si votre médecin ou votre diététicien a dit autre chose pour vous, c’est sa consigne qui compte.</div></div>

    ${groupes}

    <section class="carte">
      <div class="carte-tete"><span class="pastille ambre">${ic('balance')}</span><h2>Lire le sel sur une étiquette</h2></div>
      <p class="discret">Certaines étiquettes indiquent le sodium, pas le sel. Le sel vaut le sodium multiplié par 2,5.</p>
      <div class="calcul" data-calcul="sodium">
        <label class="champ">Sodium sur l’étiquette<span class="champ-unite"><input type="text" inputmode="decimal" data-entree="sodium" placeholder="400" autocomplete="off"><span>mg</span></span></label>
        <p class="resultat" data-resultat>= <b>…</b> g de sel<span data-part></span></p>
      </div>
      <div class="calcul" data-calcul="portion" style="margin-top:16px">
        <div class="deux">
          <label class="champ">Sel pour 100 g<span class="champ-unite"><input type="text" inputmode="decimal" data-entree="sel" placeholder="1,2" autocomplete="off"><span>g</span></span></label>
          <label class="champ">Ma portion<span class="champ-unite"><input type="text" inputmode="decimal" data-entree="portion" placeholder="150" autocomplete="off"><span>g</span></span></label>
        </div>
        <p class="resultat" data-resultat>= <b>…</b> g de sel dans la portion<span data-part></span></p>
        ${store.limiteSelG(etat) === null ? '' : '<button class="bouton secondaire large" style="margin-top:10px" data-action="manger-etiquette" data-manger disabled>Je l’ai mangé</button>'}
      </div>
      <p class="discret" style="margin-top:12px">${store.limiteSelG(etat) === null ? 'Ce calcul donne une quantité. Notez dans la fiche la limite de sel écrite par votre médecin : le carnet dira ce que cette quantité en représente.' : 'Le pourcentage compare cette quantité à la limite de sel écrite sur votre fiche. « Je l’ai mangé » ajoute la portion à la salière du jour.'}</p>
    </section>

    <section class="carte">
      <div class="carte-tete"><span class="pastille vert">${ic('alimentation')}</span><h2>Donner du goût en salant moins</h2></div>
      <div class="puces-gout">${POUR_LE_GOUT.map((p) => `<span>${ech(p)}</span>`).join('')}</div>
      <p class="discret" style="margin-top:12px">Des idées de cuisine, pas des conseils médicaux.</p>
    </section>

    <section class="carte sources">
      <div class="carte-tete"><span class="pastille bleu">${ic('fiche')}</span><h2>Sources</h2></div>
      <ul class="liste">${Object.values(SOURCES).map((src) => `<li><p class="valeur" style="font-size:0.95rem">${ech(src.titre)}</p><p class="meta">${ech(src.date)} · <a href="${src.adresse}" target="_blank" rel="noopener">ouvrir le texte</a></p></li>`).join('')}</ul>
      <p class="discret" style="margin-top:10px">Repères relus sur ces textes le ${dateCourte(RELU_LE)}. Rédaction propre au carnet.</p>
    </section>
    ${mention()}`;
}

/** Met à jour le résultat d'un calcul d'étiquette sans redessiner l'écran (la saisie resterait interrompue). */
function calculerEtiquette(bloc) {
  const valeur = (nom) => bloc.querySelector(`[data-entree="${nom}"]`)?.value;
  const g = bloc.dataset.calcul === 'sodium' ? store.selDepuisSodium(valeur('sodium'))
    : bloc.dataset.calcul === 'aliment' ? store.selDeLaPortion(bloc.dataset.sel, valeur('portion'))
    : store.selDeLaPortion(valeur('sel'), valeur('portion'));
  bloc.querySelector('[data-resultat] b').textContent = g === null ? '…' : g.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const limite = store.limiteSelG(etat);
  const part = store.partDeLaLimite(g, limite);
  bloc.querySelector('[data-part]').textContent = part === null ? '' : `, soit ${part} % de la limite écrite (${limite.toLocaleString('fr-FR')} g par jour)`;
  const manger = bloc.querySelector('[data-manger]');
  if (manger) manger.disabled = !(g > 0);
  return g;
}

/** Version 40 : après « Je l'ai mangé », on remonte voir la salière. */
function montrerSaliere() {
  requestAnimationFrame(() => document.querySelector('.carte-saliere')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

// ---------- Feuilles de saisie ----------

function feuilleConsigne(id) {
  const c = CHAMPS.get(id);
  const v = store.consigneCourante(etat, id);
  const historique = store.historiqueConsigne(etat, id);
  const sf = ui.feuille?.saisie ?? {}; // ce qui était tapé avant d'ajouter un médecin
  const texteValeur = sf.valeur ?? v?.valeur;
  const valeur = c.long
    ? `<textarea name="valeur" required>${ech(texteValeur)}</textarea>`
    : `<span class="${c.unite ? 'champ-unite' : ''}"><input type="text" name="valeur" value="${ech(texteValeur)}" ${c.unite ? 'inputmode="decimal"' : ''} autocomplete="off" required>${c.unite ? `<span>${c.unite}</span>` : ''}</span>`;
  return `<div class="feuille-tete"><h2>${ech(c.libelle)}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="consigne" data-id="${id}">
      <label class="champ">${c.simple ? 'Renseignement' : 'Ce qui est écrit'}${c.aide ? `<small>${ech(c.aide)}</small>` : ''}${valeur}</label>
      ${c.simple ? '' : `
        ${choixMedecin(sf.medecin ?? '', 'Écrit par')}
        <div class="deux">
          <label class="champ">Écrit le<input type="date" name="date" value="${ech(sf.date ?? aujourdhui())}" max="${aujourdhui()}"></label>
          <label class="champ">À réévaluer le<input type="date" name="reevaluerLe" value="${ech(sf.reevaluerLe ?? v?.reevaluerLe)}"></label>
        </div>`}
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer</button>
      ${v && !c.simple ? '<p class="discret">Enregistrer ajoute une nouvelle version. L’ancienne est conservée dans l’historique.</p>' : ''}
    </form>
    ${historique.length ? `<div class="bloc" style="margin-top:18px"><h3 style="font-size:1rem">Versions précédentes</h3>
      <ul class="liste historique">${historique.map((h) => `<li><b>${avecUnite(c, h.valeur)}</b><br>${origine(h)}</li>`).join('')}</ul></div>` : ''}`;
}

function feuilleMedicament(id) {
  const m = id ? etat.medicaments.find((x) => x.id === id) : null;
  // Version 30 : « Écrit par » se choisit dans « Mes médecins », comme partout ailleurs depuis la version 17.
  // Un nom tapé avant (sans médecin correspondant) est gardé tant qu'aucun médecin n'est touché.
  const sf = ui.feuille?.saisie ?? {};
  const medecinActuel = m?.ecritPar ? (etat.medecins ?? []).find((md) => store.signatureMedecin(md) === m.ecritPar) : null;
  const ancienNom = m?.ecritPar && !medecinActuel ? m.ecritPar : '';
  return `<div class="feuille-tete"><h2>${m ? 'Modifier le médicament' : 'Ajouter un médicament'}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="medicament" data-id="${m?.id ?? ''}">
      <div class="deux">
        <label class="champ">Nom<input type="text" name="nom" value="${ech(m?.nom)}" autocomplete="off" required></label>
        <label class="champ">Dose<input type="text" name="dose" value="${ech(m?.dose)}" placeholder="5 mg" autocomplete="off"></label>
      </div>
      <div class="champ"><span style="font-size:0.9rem;font-weight:650;color:var(--encre-douce)">Moments de prise</span>
        <div class="coches" style="margin-top:6px">${MOMENTS.map((mo) => `<label><input type="checkbox" name="moment-${mo.id}" ${m?.moments[mo.id] ? 'checked' : ''}>${mo.libelle}</label>`).join('')}</div>
      </div>
      <label class="champ">À quoi ça sert<small>La ligne écrite par le soignant, en français courant.</small><textarea name="aQuoiCaSert">${ech(m?.aQuoiCaSert)}</textarea></label>
      ${choixMedecin(sf.medecin ?? medecinActuel?.id ?? '', 'Écrit par')}
      ${ancienNom ? `<p class="discret">Écrit par, noté avant : ${ech(ancienNom)}. Gardé si vous ne touchez aucun médecin.</p>` : ''}
      <div class="champ"><span style="font-size:0.9rem;font-weight:650;color:var(--encre-douce)">Photo de la boîte ou de l’ordonnance</span>
        <small style="font-weight:400;color:var(--encre-pale)">Rangée telle quelle sur cet appareil. Le carnet ne la lit pas.</small>
        <div class="bloc-photo" id="bloc-photo">${blocPhoto(ui.feuille?.photo !== undefined ? ui.feuille.photo : (m ? photos.get(m.id) : null))}</div>
        <input type="file" id="fichier-photo" accept="image/*" hidden>
      </div>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer</button>
      ${m ? `<button class="bouton danger large" type="button" data-action="arreter-med:${m.id}">Ce médicament est arrêté</button>` : ''}
    </form>`;
}

function blocPhoto(image) {
  return image
    ? `<img src="${image}" alt="Photo du médicament"><div class="rangee"><button class="bouton neutre" type="button" data-action="choisir-photo">Changer</button><button class="bouton danger" type="button" data-action="retirer-photo">Retirer</button></div>`
    : `<button class="bouton secondaire large" type="button" data-action="choisir-photo">${ic('photo', 18)} Ajouter une photo</button>`;
}

function feuillePhoto(id) {
  const m = etat.medicaments.find((x) => x.id === id);
  return `<div class="feuille-tete"><h2>${ech(m?.nom ?? 'Photo')}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <img class="photo-entiere" src="${photos.get(id) ?? ''}" alt="Photo du médicament">`;
}

/** Une ligne de rendez-vous : la toucher l'ouvre pour la corriger (version 30) ; la croix la retire. */
function ligneRdv(r) {
  return `<li><div class="ligne"><button class="corps ligne-touchable" data-action="ouvrir:rdv:${r.id}" aria-label="Modifier le rendez-vous du ${dateCourte(r.date)}">
      <span class="valeur">${ech(dateLongue(r.date))}${r.heure ? ` à ${ech(r.heure.replace(':', ' h '))}` : ''}</span><br>
      <span class="libelle">${ech([r.avec, r.lieu].filter(Boolean).join(' · ')) || 'Sans précision'}</span>
    </button><button class="bouton-rond" data-action="suppr-rdv:${r.id}" aria-label="Retirer le rendez-vous du ${dateCourte(r.date)}">${ic('croix', 18)}</button></div></li>`;
}

function feuilleRdv(id) {
  // Version 30 : un rendez-vous se corrige ; une date passée est acceptée (noter après coup un rendez-vous déjà eu).
  const r = id ? etat.rendezVous.find((x) => x.id === id) : null;
  const [h, mn] = (r?.heure ?? '').split(':');
  const choisi = (valeur, attendu) => (valeur === attendu ? ' selected' : '');
  return `<div class="feuille-tete"><h2>${r ? 'Modifier le rendez-vous' : 'Ajouter un rendez-vous'}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="rdv" data-id="${ech(r?.id ?? '')}">
      <div class="deux">
        <label class="champ">Date<input type="date" name="date" value="${ech(r?.date)}" required></label>
        <div class="champ"><span>Heure</span>
          <!-- Deux listes plutôt que l'horloge du téléphone : sur certains écrans son cadran est petit et son bouton sort du cadre. -->
          <span class="heure-minutes">
            <select name="heureH" aria-label="Heure"><option value="">—</option>${Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((v) => `<option value="${v}"${choisi(h, v)}>${Number(v)} h</option>`).join('')}</select>
            <select name="heureM" aria-label="Minutes">${[...new Set(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', ...(mn ? [mn] : [])])].sort().map((v) => `<option value="${v}"${choisi(mn, v)}>${v}</option>`).join('')}</select>
          </span>
        </div>
      </div>
      <label class="champ">Avec<input type="text" name="avec" value="${ech(r?.avec)}" placeholder="Cardiologue" autocomplete="off"></label>
      <label class="champ">Lieu<input type="text" name="lieu" value="${ech(r?.lieu)}" autocomplete="off"></label>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer</button>
    </form>`;
}

function feuilleUrgence() {
  const service = store.consigneCourante(etat, 'numero_service');
  const choc = parole('un_choc_sans_malaise');
  const chocs = parole('chocs_repetes');
  const centre = store.consigneCourante(etat, 'dispositif_centre');
  return `<div class="feuille-tete"><h2>En cas d’urgence</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <div class="bloc">
      <a class="urgence-numero" href="tel:15">${ic('telephone', 28)}<div><strong>15</strong><br><span>SAMU, urgence médicale</span></div></a>
      <a class="urgence-numero" href="tel:112" style="background:var(--primaire-fonce)">${ic('telephone', 28)}<div><strong>112</strong><br><span>Numéro d’urgence européen</span></div></a>
      <section class="carte">
        <div class="carte-tete"><span class="pastille ambre">${ic('telephone')}</span><h2>Mon service</h2></div>
        ${service ? `<div class="valeur" style="font-weight:700;font-size:1.2rem">${avecTelephones(service.valeur)}</div>` : '<p class="vide">Numéro du service non renseigné sur la fiche.</p>'}
      </section>
      ${choc || chocs ? `<section class="carte"><div class="carte-tete"><span class="pastille corail">${ic('dispositif')}</span><h2>Défibrillateur : ce que le centre de suivi a écrit</h2></div>
        <div class="bloc">${choc ? `<div><p class="libelle discret">Un choc, sans malaise</p>${choc}</div>` : ''}${chocs ? `<div><p class="libelle discret">Plusieurs chocs</p>${chocs}</div>` : ''}</div>
        ${centre ? `<p class="discret" style="margin-top:10px">Centre de suivi : ${avecTelephones(centre.valeur)}</p>` : ''}</section>` : ''}
      <p class="mention">Le carnet ne juge pas de l’urgence. Dans le doute, appelez.</p>
    </div>`;
}

function feuilleMonEau() {
  const perso = etat.mesEaux ?? [];
  return `<div class="feuille-tete"><h2>Mon eau</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="mon-eau">
      <p class="discret">Recopiez l’étiquette de la bouteille. Le sodium est dans le tableau de composition, en mg par litre (mg/L).</p>
      <label class="champ">Nom de l’eau<input type="text" name="nom" placeholder="Nom écrit sur la bouteille" autocomplete="off" required></label>
      <label class="champ">Sodium<small>Écrit « Sodium » ou « Na+ » sur l’étiquette.</small><span class="champ-unite"><input type="text" name="sodium" inputmode="decimal" placeholder="11,6" autocomplete="off" required><span>mg/L</span></span></label>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer et boire cette eau</button>
      <p class="discret">Le sel vaut le sodium multiplié par 2,5 : c’est la règle de l’étiquetage.</p>
    </form>
    ${perso.length ? `<div class="bloc" style="margin-top:18px"><h3 style="font-size:1rem">Mes eaux enregistrées</h3>
      <ul class="liste">${perso.map((e) => `<li><div class="ligne"><div class="corps"><span class="valeur">${ech(e.nom)}</span><br><span class="meta">Sodium ${e.sodiumMgL.toLocaleString('fr-FR')} mg/L · ${enGrammesDeSel(store.selDeLEau(1000, e.sodiumMgL))} de sel par litre</span></div>
        <button class="bouton-rond" data-action="retirer-mon-eau:${e.code}" aria-label="Retirer ${ech(e.nom)}">${ic('croix', 18)}</button></div></li>`).join('')}</ul></div>` : ''}`;
}

function feuilleSeance(arg) {
  const fait = arg === 'fait';
  const ressenti = store.consigneCourante(etat, 'ressenti_effort');
  const puces = (nom, valeurs) => `<div class="coches choix-unique">${valeurs.map((v, i) => `<label><input type="radio" name="${nom}" value="${ech(v)}" ${i === 0 && fait ? 'checked' : ''}>${ech(v)}</label>`).join('')}</div>`;
  return `<div class="feuille-tete"><h2>${fait ? 'J’ai fait une séance' : 'Je n’ai pas pu faire ma séance'}</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <form data-form="seance" data-fait="${fait ? 'oui' : 'non'}">
      <label class="champ">Date<input type="date" name="date" value="${aujourdhui()}" max="${aujourdhui()}" required></label>
      ${fait ? `
        <div class="champ"><span class="titre-champ">Quoi</span>${puces('type', store.TYPES_SEANCE)}</div>
        <label class="champ">Durée<small>Facultatif.</small><span class="champ-unite"><input type="text" name="duree" inputmode="numeric" placeholder="30" autocomplete="off"><span>min</span></span></label>
        <label class="champ">Comment je l’ai ressentie<small>${ressenti ? `Votre fiche dit : ${ech(ressenti.valeur)}` : 'Facultatif. Avec les mots de l’échelle utilisée par votre service, si vous en avez une.'}</small><input type="text" name="ressenti" autocomplete="off"></label>`
      : `
        <div class="champ"><span class="titre-champ">Pourquoi</span><small>Facultatif.</small>${puces('raison', store.RAISONS_PAS_PU)}</div>
        <div class="bandeau priorite">${ic('alerte', 20)}<div class="corps">Une douleur dans la poitrine, un malaise, un essoufflement inhabituel : ne restez pas seul avec. <button type="button" data-action="ouvrir:urgence">Voir les numéros d’urgence</button></div></div>`}
      <label class="champ">Une remarque<small>Facultatif. Par exemple pour en parler au médecin.</small><textarea name="note"></textarea></label>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton large" type="submit">Enregistrer</button>
    </form>`;
}

function feuilleReglages() {
  const actuelle = paletteChoisie().id;
  return `<div class="feuille-tete"><h2>Réglages</h2><button class="bouton-rond" data-action="fermer" aria-label="Fermer">${ic('croix', 18)}</button></div>
    <div class="bloc">
      <section class="carte">
        <div class="carte-tete"><h2>Couleurs</h2></div>
        <div class="palettes">${PALETTES.map((p) => `<button class="palette${p.id === actuelle ? ' choisie' : ''}" data-action="palette:${p.id}" aria-pressed="${p.id === actuelle}">
          <span class="echantillon" data-p="${p.id}">${p.id === actuelle ? ic('coche', 20) : ''}</span><b>${ech(p.nom)}</b></button>`).join('')}</div>
        <p class="discret" style="margin-top:10px">Le choix reste sur ce téléphone. Il ne change rien à ce qui est écrit dans le carnet.</p>
      </section>
      ${situation() === 'installe' ? '' : `<section class="carte">
        <div class="carte-tete"><h2>Installer sur ce téléphone</h2></div>
        <p class="discret">Le carnet n’est pas ouvert par son icône. Installé, il s’ouvre d’un toucher, même sans connexion.</p>
        <button class="bouton secondaire large" style="margin-top:10px" data-action="ouvrir:installation">Comment installer</button>
      </section>`}
      <section class="carte">
        <div class="carte-tete"><h2>Aide</h2></div>
        <p class="discret">Chaque écran et chaque bouton expliqués pas à pas, sur un carnet d’exemple. Votre carnet n’est pas touché.</p>
        <button class="bouton secondaire large" style="margin-top:10px" data-action="visite">Visite guidée du carnet</button>
        <a class="bouton secondaire large" style="margin-top:10px" href="./faq.html">Questions fréquentes</a>
      </section>
      <section class="carte">
        <div class="carte-tete"><h2>Donner mon avis</h2></div>
        ${blocAvis()}
      </section>
      <section class="carte">
        <div class="carte-tete"><h2>Sauvegarde</h2></div>
        <p><b>Vos données ne quittent pas cet appareil.</b></p>
        <p class="discret" style="margin-top:6px">Aucun compte, aucun serveur. En contrepartie, si le téléphone est perdu, changé ou vidé, le carnet disparaît : faites une sauvegarde de temps en temps et gardez le fichier ailleurs (dans vos mails, sur un ordinateur, une clé).</p>
        <p class="etat-sauvegarde">${texteDerniereSauvegarde()}</p>
        <p class="discret" id="etat-protection" style="margin-top:6px"></p>
        ${estIphoneNonInstalle() ? `<p class="discret" style="margin-top:6px">${TEXTE_IPHONE}</p>` : ''}
      </section>
      ${peutEnvoyerUnFichier() ? '<button class="bouton large" data-action="partager-sauvegarde">Envoyer une sauvegarde (mail, Drive…)</button>' : ''}
      <button class="bouton ${peutEnvoyerUnFichier() ? 'secondaire ' : ''}large" data-action="exporter">Enregistrer une sauvegarde sur ce téléphone</button>
      <button class="bouton secondaire large" data-action="importer">Reprendre une sauvegarde</button>
      <input type="file" id="fichier-import" accept="application/json,.json" hidden>
      ${ui.erreur ? `<p class="erreur">${ech(ui.erreur)}</p>` : ''}
      <button class="bouton danger large" data-action="tout-effacer">Tout effacer</button>
      <section class="carte">
        <div class="carte-tete"><h2>À propos</h2></div>
        <p class="discret">${ech(AVERTISSEMENT)}</p>
      </section>
      <p class="mention">Mon carnet cœur · version d’essai ${VERSION_APPLI}</p>
    </div>`;
}

function feuille() {
  if (!ui.feuille) return '';
  const { type, arg } = ui.feuille;
  const contenu = type === 'consigne' ? feuilleConsigne(arg)
    : type === 'medicament' ? feuilleMedicament(arg)
    : type === 'fiche-recue' ? feuilleFicheRecue(arg)
    : type === 'rdv' ? feuilleRdv(arg)
    : type === 'photo' ? feuillePhoto(arg)
    : type === 'aliment' ? feuilleAliment(arg)
    : type === 'reception' ? feuilleReception(ui.feuille)
    : type === 'urgence' ? feuilleUrgence()
    : type === 'installation' ? feuilleInstallation()
    : type === 'mon-eau' ? feuilleMonEau()
    : type === 'seance' ? feuilleSeance(arg)
    : type === 'document' ? feuilleDocument(arg)
    : type === 'demarche' ? feuilleDemarche(arg)
    : type === 'fiche-demarche' ? feuilleFicheDemarche(arg)
    : type === 'ajout-document' ? feuilleAjoutDocument()
    : type === 'modif-document' ? (() => { const d = etat.documents.find((x) => x.id === arg); return d ? formulaireDocument(d, 'Renommer, classer', 'modif-document', d.id) : ''; })()
    : feuilleReglages();
  return `<div class="voile" data-voile><div class="feuille" role="dialog" aria-modal="true">${contenu}</div></div>`;
}

// ---------- Saisie gardée (version 29) ----------
// Avant la version 29, une erreur (« Durée illisible ») redessinait la fenêtre et vidait le formulaire, et le geste
// « retour » du téléphone fermait la fenêtre (ou l'appli, sur l'accueil) en perdant ce qui était tapé.

/** Ce qui est tapé dans les formulaires sous racine, rangé par formulaire et par champ. « Remplir ma fiche » a son brouillon. */
function lireSaisie(racine) {
  const valeurs = {};
  if (!racine) return valeurs;
  for (const form of racine.querySelectorAll('form[data-form]')) {
    if (form.dataset.form === 'remplir') continue;
    const tete = `${form.dataset.form}|${form.dataset.id ?? ''}|${form.dataset.fait ?? ''}|`;
    const rang = {};
    for (const el of form.elements) {
      if (!el.name || ['file', 'hidden', 'submit', 'button'].includes(el.type)) continue;
      if (el.type === 'checkbox' || el.type === 'radio') valeurs[`${tete}${el.name}|${el.value}`] = el.checked;
      else { rang[el.name] = (rang[el.name] ?? -1) + 1; valeurs[`${tete}${el.name}|${rang[el.name]}`] = el.value; }
    }
  }
  return valeurs;
}

/** Remet dans les formulaires redessinés ce que lireSaisie a relevé. */
function remettreSaisie(racine, valeurs) {
  if (!racine) return;
  for (const form of racine.querySelectorAll('form[data-form]')) {
    if (form.dataset.form === 'remplir') continue;
    const tete = `${form.dataset.form}|${form.dataset.id ?? ''}|${form.dataset.fait ?? ''}|`;
    const rang = {};
    for (const el of form.elements) {
      if (!el.name || ['file', 'hidden', 'submit', 'button'].includes(el.type)) continue;
      if (el.type === 'checkbox' || el.type === 'radio') { const cle = `${tete}${el.name}|${el.value}`; if (cle in valeurs) el.checked = valeurs[cle]; }
      else { rang[el.name] = (rang[el.name] ?? -1) + 1; const cle = `${tete}${el.name}|${rang[el.name]}`; if (cle in valeurs) el.value = valeurs[cle]; }
    }
  }
}

const QUESTION_ABANDON = 'Fermer sans enregistrer ? Ce qui a été tapé dans cette fenêtre sera perdu.';
let feuilleDansHistorique = false; // une étape « fenêtre ouverte » a été ajoutée à l'historique du téléphone
let retraitEnCours = false; // le carnet retire lui-même cette étape : le « retour » qui suit n'est pas un geste

/** Vrai si quelque chose a été tapé ou choisi dans la fenêtre ouverte depuis son ouverture. */
function feuilleModifiee() {
  if (!ui.feuille) return false;
  if (ui.feuille.photo !== undefined || ui.feuille.saisie) return true;
  if (ui.feuille.depart === undefined) return false;
  return JSON.stringify(lireSaisie(document.querySelector('.feuille'))) !== ui.feuille.depart;
}

/** Ferme la fenêtre ouverte. Si une fenêtre a été ouverte par-dessus une autre (Urgence depuis une séance), on revient à celle-ci, saisie comprise. */
function fermerSansDemander() {
  const precedente = ui.feuille?.precedente;
  ui.feuille = precedente ?? null;
  ui.erreur = '';
  rendre();
  if (precedente?.saisieGardee) remettreSaisie(document.querySelector('.feuille'), precedente.saisieGardee);
}

/** Croix, toucher à côté, touche Échap, geste « retour » : on demande avant de jeter une saisie. Renvoie vrai si c'est fermé. */
function fermerFeuille() {
  if (!ui.feuille) return true;
  if (!ui.feuille.precedente && feuilleModifiee() && !confirm(QUESTION_ABANDON)) return false;
  fermerSansDemander();
  return true;
}

/**
 * Une fenêtre ouverte ajoute une étape à l'historique du téléphone : le geste « retour » ferme alors la fenêtre
 * au lieu de quitter l'écran (ou l'appli). Une fenêtre fermée autrement retire cette étape.
 */
function suivreFeuilleDansHistorique() {
  if (visite) return; // la visite a sa propre étape dans l'historique
  if (ui.feuille && !feuilleDansHistorique) { history.pushState({ feuille: true }, '', location.href); feuilleDansHistorique = true; }
  else if (!ui.feuille && feuilleDansHistorique) { feuilleDansHistorique = false; retraitEnCours = true; history.back(); }
  if (ui.feuille && ui.feuille.depart === undefined) ui.feuille.depart = JSON.stringify(lireSaisie(document.querySelector('.feuille')));
}

window.addEventListener('popstate', () => {
  if (retraitEnCours) { retraitEnCours = false; return; }
  if (visite) { visiteDansHistorique = false; finirVisite(); return; } // geste « retour » pendant la visite : on l'arrête
  if (!feuilleDansHistorique) return; // changement d'écran : traité par « hashchange »
  feuilleDansHistorique = false;
  if (!ui.feuille) return;
  if (!fermerFeuille()) { history.pushState({ feuille: true }, '', location.href); feuilleDansHistorique = true; }
});

// ---------- Visite guidée (version 31) ----------
// Une visite pas à pas de tout le carnet, pour une personne qui l'installe sans aide (appel à l'essai).
// Elle se fait sur le carnet d'exemple, en mémoire seulement : rien n'est enregistré, le vrai carnet n'est pas touché
// et revient tel quel à la fin. Pendant la visite, l'écran dessous ne réagit pas (inert) : on ne peut que lire.
// Le geste « retour » du téléphone, la touche Échap et « Quitter » arrêtent la visite.

let visite = null; // { etape, etat, photos, vue, defilement, ui } pendant la visite
let visiteDansHistorique = false;

/** La carte de l'écran (ou de la fenêtre) dont le titre commence par ce texte. */
/** Version 39 : le rond « ? » de chaque écran ouvre la partie de la visite qui le concerne. */
function boutonAide(chapitre) {
  return `<button class="bouton-rond bouton-aide" data-action="aide:${ech(chapitre)}" aria-label="Aide : ${ech(chapitre)}, la partie de la visite guidée">${ic('aide', 22)}</button>`;
}

const carteDe = (titre) => [...document.querySelectorAll('.page .carte, .feuille .carte')].find((c) => c.querySelector('h2')?.textContent.trim().startsWith(titre));
const premierAliment = () => FAMILLES_SEL[0].aliments[0].code;

/**
 * Le carnet montré pendant la visite : l'exemple fictif, avec plus de choses dedans (version 31)
 * pour que chaque écran ait de quoi se voir : séances faites et pas faites, tabac de la semaine, rendez-vous passés,
 * documents rangés, une fiche reçue d'un soignant avec un médicament « si besoin ». Il n'existe qu'en mémoire.
 */
function etatDeVisite() {
  const j = aujourdhui();
  const quand = `${j}T08:00:00`;
  const jour = (n) => ajouterJours(j, n);
  let e = store.etatExemple(j);
  e = store.noterSeance(e, { date: j, fait: true, type: 'Gymnastique douce', duree: '20' }, quand);
  e = store.noterSeance(e, { date: jour(-2), fait: true, type: 'Vélo', duree: '20', ressenti: 'Un peu difficile' }, quand);
  e = store.noterSeance(e, { date: jour(-5), fait: true, type: 'Marche', duree: '40' }, quand);
  e = store.noterSeance(e, { date: jour(-8), fait: true, type: 'Séance au centre', duree: '45' }, quand);
  e = store.noterSeance(e, { date: jour(-10), fait: false, raison: 'Météo' }, quand);
  e = store.noterSeance(e, { date: jour(-12), fait: true, type: 'Marche', duree: '30' }, quand);
  e = store.boire(e, j, 150, quand);
  e = store.ajouterRendezVous(e, { date: jour(25), heure: '09:00', avec: 'Prise de sang (exemple)', lieu: 'Laboratoire' }, quand);
  e = store.ajouterRendezVous(e, { date: jour(-6), heure: '14:00', avec: 'Kinésithérapeute (exemple)', lieu: 'Cabinet' }, quand);
  e = store.ajouterRendezVous(e, { date: jour(-15), heure: '11:15', avec: 'Médecin traitant (exemple)', lieu: 'Cabinet' }, quand);
  [9, 8, 8, 7, 6, 6, 4].forEach((n, i) => { e = store.noterCigarettes(e, jour(i - 6), n, quand); });
  [-2, -1, 0].forEach((n) => { e = store.basculerSubstitut(e, jour(n), quand); });
  e = store.activerSuiviTabac(e, false);
  e = store.ajouterDocument(e, { id: 'doc-visite-1', titre: 'Ordonnance du cardiologue (exemple)', categorie: 'Ordonnance', date: jour(-20), type: 'application/pdf', nomFichier: 'ordonnance.pdf', taille: 184000 }, quand);
  e = store.ajouterDocument(e, { id: 'doc-visite-2', titre: 'Prise de sang (exemple)', categorie: 'Prise de sang', date: jour(-9), type: 'image/jpeg', nomFichier: 'prise-de-sang.jpg', taille: 950000 }, quand);
  e = store.recevoirConsignes(e, {
    auteur: 'Dr Essai 1 (exemple)', date: jour(-4), reevaluerLe: '',
    consignes: [{ id: 'activites_autorisees', valeur: 'Marche, vélo d’appartement, gymnastique douce' }],
    medicaments: [{ nom: 'Médicament D (exemple)', dose: '1 bouffée', moments: { besoin: true }, aQuoiCaSert: 'Ici, la ligne écrite par le soignant.' }],
  }, quand);
  return store.marquerReceptionVue(e);
}

// Chaque chapitre part de l'accueil : on montre d'abord le bouton qui y mène, puis ce qu'il ouvre.
// tabac : vrai si le suivi du tabac est affiché sur l'accueil à cette étape.
const ETAPES_VISITE = [
  { chapitre: 'Bienvenue', vue: 'aujourdhui', titre: 'Visite guidée du carnet',
    texte: 'Cette visite montre chaque partie du carnet, sur un carnet d’exemple inventé. Rien n’est enregistré pendant la visite, et votre carnet n’est pas touché. « Suivant » pour avancer, « Précédent » pour revenir, ou choisissez un chapitre en haut. « Quitter la visite » l’arrête à tout moment.' },

  { chapitre: 'Accueil', vue: 'aujourdhui', cible: '.accueil', titre: 'L’accueil et la date du jour',
    texte: 'L’accueil s’ouvre en premier. Tout ce que vous cochez et notez ici compte pour aujourd’hui. Le carnet passe au jour suivant à minuit : la bouteille se remplit, les cases se décochent.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: '.tuiles-accueil', titre: 'Les quatre grands boutons',
    texte: 'Poids, Alimentation, Liquides et Séances. Chacun montre l’essentiel du jour et ouvre son écran. Chacun a son chapitre dans cette visite.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: () => carteDe('Mon poids'), titre: 'Noter son poids',
    texte: 'Écrivez votre poids du jour et touchez « Noter ». Une fois noté, ce cadre disparaît jusqu’au lendemain.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: () => carteDe('Mes médicaments du jour'), titre: 'Les médicaments du jour',
    texte: 'Vos médicaments, rangés par moment : matin, midi, soir, coucher, si besoin. Touchez un médicament quand vous l’avez pris : la case se coche. Touchez-le encore pour la décocher.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: '.tout-pris', titre: 'Tout cocher d’un coup',
    texte: 'Ce bouton coche tous les médicaments du moment en une fois. Quand tout est pris, le moment se replie en une seule ligne ; la toucher rouvre la liste.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: () => document.querySelector('.aide-moment')?.previousElementSibling, titre: 'Si besoin',
    texte: 'Un médicament à prendre seulement si besoin (ici, un exemple) a sa case à part. Cochez-la les jours où vous en avez pris. Le carnet ne dit jamais quand en prendre : c’est l’ordonnance qui le dit.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: '.bouton-urgence', titre: 'Urgence, toujours en haut',
    texte: 'Sur tous les écrans, en haut : le bouton Urgence, et à côté les trois points des réglages. Chacun a son chapitre.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: '.accueil .bouton-aide', titre: 'Le rond « ? »',
    texte: 'Chaque écran a ce rond, à côté de son titre. Il montre la partie de cette visite qui concerne l’écran, sans refaire toute la visite. Ici, sur l’accueil, il montre l’accueil.' },
  { chapitre: 'Accueil', vue: 'aujourdhui', cible: () => carteDe('Votre avis'), titre: 'Votre avis, tout en bas',
    texte: 'Tout en bas de l’accueil : le groupe Facebook des testeurs et un questionnaire anonyme, pour dire ce qui est pratique, ce qui gêne, ce qui manque. N’y écrivez pas d’informations sur votre santé.' },

  { chapitre: 'Poids', vue: 'aujourdhui', cible: '.tuiles-accueil [data-action="nav:poids"]', titre: 'Le bouton Poids',
    texte: 'Sur l’accueil, ce bouton ouvre l’écran du poids. Il montre déjà votre poids du jour, ou la dernière pesée s’il n’est pas encore noté.' },
  { chapitre: 'Poids', vue: 'poids', cible: '.retour', titre: 'Revenir à l’accueil',
    texte: 'Voici l’écran du poids. Sur chaque écran, ce bouton ramène à l’accueil. Le geste « retour » du téléphone fait pareil.' },
  { chapitre: 'Poids', vue: 'poids', cible: () => document.querySelector('svg.courbe')?.closest('.carte'), titre: 'La courbe',
    preparer: () => { const p = [...document.querySelectorAll('svg.courbe .point')].pop(); const l = document.getElementById('lecture-courbe'); if (p && l) { p.classList.add('choisi'); l.textContent = p.dataset.lecture; l.classList.add('lue'); } },
    texte: 'Vos pesées, jour après jour. Touchez la courbe : la pesée la plus proche du doigt s’écrit en dessous. Les boutons du haut choisissent la période montrée. La ligne de référence est le poids écrit par votre médecin.' },
  { chapitre: 'Poids', vue: 'poids', cible: () => carteDe('Ce que le médecin a écrit'), titre: 'Ce que le médecin a écrit',
    texte: 'Votre poids de référence et la consigne de votre médecin, mot pour mot. Le carnet ne compare rien et ne donne aucune alerte : c’est vous et vos soignants qui jugez.' },
  { chapitre: 'Poids', vue: 'poids', cible: () => carteDe('Noter une pesée'), titre: 'Noter un autre jour',
    texte: 'Pour une pesée oubliée : choisissez la date, écrivez le poids. Une nouvelle pesée le même jour remplace l’ancienne.' },
  { chapitre: 'Poids', vue: 'poids', cible: () => carteDe('Mes pesées'), titre: 'La liste des pesées',
    preparer: () => { const d = document.querySelector('.liste-pesees'); if (d) d.open = true; },
    texte: 'Toutes vos pesées, jour après jour, rangées derrière le bouton « Voir la liste des pesées ». La croix retire une pesée notée par erreur.' },

  { chapitre: 'Liquides et bouteille', vue: 'aujourdhui', cible: '.tuiles-accueil [data-action="nav:liquides"]', titre: 'Le bouton Liquides',
    texte: 'Sur l’accueil, ce bouton ouvre la bouteille du jour. Il montre déjà ce qu’il vous reste à boire aujourd’hui.' },
  { chapitre: 'Liquides et bouteille', vue: 'liquides', cible: 'svg.bouteille', titre: 'La bouteille du jour',
    texte: 'Elle contient votre limite de liquide du jour, écrite par votre médecin (ici 1,5 litre). Elle se vide un peu à chaque boisson notée, et repart pleine chaque nuit, à minuit.' },
  { chapitre: 'Liquides et bouteille', vue: 'liquides', cible: '.chiffres', titre: 'Ce qu’il reste',
    texte: 'Ce qu’il reste à boire, en millilitres et en verres, ce que vous avez déjà bu, et votre limite. « Modifier », en haut de la carte, change la limite.' },
  { chapitre: 'Liquides et bouteille', vue: 'liquides', cible: '.choix-eau', titre: 'Ce que je bois',
    texte: 'Si vous buvez une eau en bouteille, choisissez-la ici : le carnet compte aussi le sel qu’elle contient. Une eau absente de la liste peut être ajoutée avec son étiquette.' },
  { chapitre: 'Liquides et bouteille', vue: 'liquides', cible: '.recipients', titre: 'Noter une boisson',
    texte: 'Touchez ce que vous venez de boire : tasse, verre, mug, bol, petite bouteille. Pour une autre quantité, écrivez-la juste en dessous.' },
  { chapitre: 'Liquides et bouteille', vue: 'liquides', cible: '.journal-boissons', titre: 'Les boissons du jour',
    texte: 'Ici, trois boissons notées aujourd’hui. Touchez-en une pour la retirer si elle a été notée par erreur : le carnet demande d’abord confirmation.' },

  { chapitre: 'Alimentation', vue: 'aujourdhui', cible: '.tuiles-accueil [data-action="nav:alimentation"]', titre: 'Le bouton Alimentation',
    texte: 'Sur l’accueil, ce bouton ouvre l’écran du sel. Il rappelle votre limite de sel par jour et, dessous, le sel déjà noté aujourd’hui.' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: 'svg.saliere', titre: 'La salière du jour',
    texte: 'Elle est pleine de la limite de sel écrite par votre médecin, et se vide de ce que vous notez : les aliments, et le sel de l’eau choisie dans la bouteille. Elle repart pleine chaque nuit, à minuit.' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: '.carte-saliere .chiffres', titre: 'Ce qu’il reste',
    texte: 'Le sel qui reste, ce qui est noté aujourd’hui, et votre limite. Le carnet compte seulement ce que vous notez : le pain, les plats préparés et les repas pris dehors en apportent souvent beaucoup.' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: '.journal-sel', titre: 'Les aliments notés',
    texte: 'Ici, deux aliments notés aujourd’hui. Touchez-en un pour le retirer s’il a été noté par erreur : le carnet demande d’abord confirmation.' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: '.sel-autre', titre: 'Un produit absent de la liste',
    texte: 'Pour un plat préparé ou un produit de marque : recopiez le sel écrit sur l’étiquette pour votre portion, et touchez « Je l’ai mangé ».' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: '.recherche', titre: 'Chercher un aliment',
    texte: 'Écrivez le nom d’un aliment, ou ouvrez une famille juste en dessous. Chaque aliment montre le sel qu’il contient pour 100 grammes.' },
  { chapitre: 'Alimentation', vue: 'alimentation', feuille: () => ({ type: 'aliment', arg: premierAliment() }), cible: '.feuille .calcul', titre: 'Le sel de ma portion',
    preparer: () => { const b = document.querySelector('.feuille [data-calcul]'); const champ = b?.querySelector('[data-entree="portion"]'); if (champ) { champ.value = '50'; calculerEtiquette(b); } },
    texte: 'Toucher un aliment ouvre ce calcul. Écrivez votre portion ou touchez un poids : le carnet donne le sel qu’elle contient. « Je l’ai mangé » l’ajoute à la salière. Les chiffres viennent de la table Ciqual de l’Anses ; l’étiquette de votre produit fait foi.' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: () => carteDe('Le sel dans les eaux'), titre: 'Le sel dans les eaux',
    texte: 'Les eaux en bouteille, de la plus salée à la moins salée, pour un litre et pour un verre.' },
  { chapitre: 'Alimentation', vue: 'alimentation', cible: '.bandeau.priorite', titre: 'Les repères',
    texte: 'Plus bas : des repères généraux, comment lire le sel sur une étiquette, et des idées pour donner du goût. Vos consignes passent toujours avant ces repères.' },

  { chapitre: 'Séances', vue: 'aujourdhui', cible: '.tuiles-accueil [data-action="nav:seances"]', titre: 'Le bouton Séances',
    texte: 'Sur l’accueil, ce bouton ouvre vos séances d’activité. Il montre combien vous en avez faites cette semaine, à côté du nombre écrit sur votre fiche.' },
  { chapitre: 'Séances', vue: 'seances', cible: '.deux-gros', titre: 'Noter une séance',
    texte: 'Deux boutons : « J’ai fait une séance », ou l’autre si vous n’avez pas pu la faire.' },
  { chapitre: 'Séances', vue: 'seances', feuille: { type: 'seance', arg: 'fait' }, cible: '.feuille form', titre: 'J’ai fait une séance',
    texte: 'La date (aujourd’hui d’office), ce que vous avez fait, la durée, comment vous l’avez ressentie, une remarque. Tout est facultatif sauf la date. « Enregistrer » en bas.' },
  { chapitre: 'Séances', vue: 'seances', cible: () => carteDe('Cette semaine'), titre: 'Cette semaine',
    texte: 'Vos séances de la semaine, jour par jour : les séances faites et celles que vous n’avez pas pu faire.' },
  { chapitre: 'Séances', vue: 'seances', cible: () => carteDe('Ce que dit ma fiche'), titre: 'Ce que dit ma fiche',
    texte: 'Ce que votre fiche dit de l’activité : durée, nombre de séances par semaine, fréquence cardiaque, activités permises.' },
  { chapitre: 'Séances', vue: 'seances', cible: () => carteDe('Les semaines d’avant'), titre: 'Les semaines d’avant',
    texte: 'Les semaines passées, pour voir le chemin parcouru ou en parler au médecin.' },
  { chapitre: 'Séances', vue: 'seances', cible: () => carteDe('Mes dernières notes'), titre: 'Mes dernières notes',
    texte: 'Vos dernières séances notées, faites ou non, avec la raison. La croix en retire une.' },

  { chapitre: 'Médicaments', vue: 'aujourdhui', cible: '.page [data-action="nav:medicaments"]', titre: 'Aller à la liste',
    texte: 'Sur l’accueil, « Liste », en haut de la carte des médicaments du jour, ouvre la liste complète de vos médicaments.' },
  { chapitre: 'Médicaments', vue: 'medicaments', cible: () => document.querySelector('.page [data-action^="ouvrir:medicament:"]')?.closest('.carte'), titre: 'Mes médicaments',
    texte: 'La liste de votre ordonnance : le nom, la dose, les moments, et à quoi sert le médicament, tel que le soignant l’a écrit. Touchez un médicament pour le modifier.' },
  { chapitre: 'Médicaments', vue: 'medicaments', feuille: () => ({ type: 'medicament', arg: etat.medicaments[0]?.id }), cible: '.feuille form', titre: 'La fenêtre d’un médicament',
    texte: 'Le nom, la dose, les moments de prise (dont Coucher et Si besoin), à quoi il sert, le médecin qui l’a prescrit, et une photo de la boîte pour la reconnaître. « Enregistrer » en bas de la fenêtre.' },
  { chapitre: 'Médicaments', vue: 'medicaments', cible: '.page > .bouton.large[data-action="ouvrir:medicament"]', titre: 'Ajouter un médicament',
    texte: 'Pour ajouter un médicament de votre ordonnance. Les médicaments s’ajoutent aussi en remplissant votre fiche, ou arrivent avec une fiche envoyée par un soignant.' },
  { chapitre: 'Médicaments', vue: 'medicaments', cible: () => carteDe('En cas d’oubli'), titre: 'En cas d’oubli',
    texte: 'Ce que votre médecin a écrit pour une prise oubliée. Le carnet ne donne pas de conseil à sa place.' },

  { chapitre: 'Rendez-vous', vue: 'aujourdhui', cible: () => carteDe('Mes rendez-vous'), titre: 'Mes rendez-vous',
    texte: 'Sur l’accueil, vos rendez-vous à venir, du plus proche au plus lointain. Touchez un rendez-vous pour le corriger ; la croix le retire.' },
  { chapitre: 'Rendez-vous', vue: 'aujourdhui', feuille: { type: 'rdv' }, cible: '.feuille form', titre: 'Ajouter un rendez-vous',
    texte: '« Ajouter », en haut de la carte, ouvre cette fenêtre : la date, l’heure, avec qui, où. Un rendez-vous déjà passé peut aussi être noté.' },
  { chapitre: 'Rendez-vous', vue: 'aujourdhui', cible: '.rdv-passes', titre: 'Les rendez-vous passés',
    preparer: () => { const d = document.querySelector('.rdv-passes'); if (d) d.open = true; },
    texte: 'Un rendez-vous passé ne disparaît pas : il rejoint cette liste, repliée d’habitude. Touchez son titre pour l’ouvrir.' },

  { chapitre: 'Tabac', vue: 'aujourdhui', cible: '[data-action="tabac-activer"]', titre: 'Suivre mon tabac',
    texte: 'Pour qui fume, en bas de l’accueil. Le toucher ajoute sur l’accueil un compteur de cigarettes par jour. Qui ne fume pas n’y touche pas.' },
  { chapitre: 'Tabac', vue: 'aujourdhui', tabac: true, cible: '.compteur-tabac', titre: 'Le compteur du jour',
    texte: 'Voici la carte qui apparaît alors sur l’accueil. « + » à chaque cigarette, « – » pour en retirer une notée par erreur. « Aucune aujourd’hui » se note aussi.' },
  { chapitre: 'Tabac', vue: 'aujourdhui', tabac: true, cible: '[data-action="tabac-substitut"]', titre: 'Le substitut',
    texte: 'Cochez si vous avez utilisé un substitut aujourd’hui : patch, gomme, pastille, vapoteuse.' },
  { chapitre: 'Tabac', vue: 'aujourdhui', tabac: true, cible: () => carteDe('Mon tabac')?.querySelector('.semaine-bloc'), titre: 'La semaine',
    texte: 'Chaque jour de la semaine, avec le nombre noté. S veut dire substitut. Un jour vide veut dire « rien de noté », pas « zéro ». Le carnet ne fixe aucun objectif.' },
  { chapitre: 'Tabac', vue: 'aujourdhui', tabac: true, cible: '[data-action="tabac-masquer"]', titre: 'Retirer de l’accueil',
    texte: 'Pour ne plus afficher la carte. Ce qui est noté est gardé.' },

  { chapitre: 'Ma fiche', vue: 'aujourdhui', cible: '[data-action="nav:fiche"]', titre: 'Ouvrir ma fiche',
    texte: 'Sur l’accueil, plus bas, ce bouton ouvre votre fiche de sortie : tout ce que vos soignants ont écrit pour vous.' },
  { chapitre: 'Ma fiche', vue: 'fiche', cible: '[data-action="nav:remplir"]', titre: 'Remplir toute ma fiche',
    texte: 'Le plus simple pour commencer : recopier votre fiche de sortie en une fois. Ce que vous tapez est gardé au fur et à mesure : vous pouvez arrêter et reprendre plus tard avec « Continuer ma fiche ».' },
  { chapitre: 'Ma fiche', vue: 'fiche', cible: () => carteDe('Mes médecins'), titre: 'Mes médecins',
    texte: 'Écrivez vos médecins une fois. Ensuite, pour dire qui a écrit une consigne ou prescrit un médicament, il suffit de toucher son nom.' },
  { chapitre: 'Ma fiche', vue: 'fiche', cible: () => carteDe('Mon cœur'), titre: 'Les consignes, par thème',
    texte: 'Votre fiche est rangée par thème. Touchez une ligne pour l’écrire ou la changer.' },
  { chapitre: 'Ma fiche', vue: 'fiche', feuille: { type: 'consigne', arg: 'fc_repos' }, cible: '.feuille', titre: 'Une consigne',
    texte: 'Toucher une ligne ouvre cette fenêtre : la valeur écrite, qui l’a écrite (touchez un de vos médecins), quand, et la date à laquelle la revoir. Le carnet garde qui l’a écrite et quand ; il ne change jamais une consigne lui-même.' },
  { chapitre: 'Ma fiche', vue: 'fiche', cible: () => carteDe('Mes contacts'), titre: 'Mes contacts',
    texte: 'Le numéro de votre service, vos médecins. Un numéro de téléphone écrit ici se touche pour appeler.' },

  { chapitre: 'Documents', vue: 'aujourdhui', cible: '[data-action="nav:documents"]', titre: 'Ouvrir mes documents',
    texte: 'Sur l’accueil, ce bouton ouvre le coffre à documents. Il dit combien de documents y sont rangés.' },
  { chapitre: 'Documents', vue: 'documents', cible: '[data-action="choisir-document"]', titre: 'Ajouter un document',
    texte: 'Choisissez la photo ou le fichier (PDF) d’une ordonnance, d’une prise de sang, d’un compte rendu. Vous lui donnez un nom, une date et un classement.' },
  { chapitre: 'Documents', vue: 'documents', cible: () => carteDe('Ordonnance'), titre: 'Les documents rangés',
    texte: 'Rangés par sorte de document (ici deux exemples). Touchez un document pour le voir en grand, l’enregistrer ailleurs, le renommer ou le retirer. Ils restent sur ce téléphone, lisibles même sans connexion.' },
  { chapitre: 'Documents', vue: 'documents', cible: () => carteDe('Bon à savoir'), titre: 'Bon à savoir',
    texte: 'Comment ranger un document reçu par mail, et pourquoi garder les originaux : si le téléphone est perdu, les documents partent avec lui, sauf sauvegarde.' },

  { chapitre: 'Démarches', vue: 'aujourdhui', cible: '[data-action="nav:demarches"]', titre: 'Ouvrir mes démarches',
    texte: 'Sur l’accueil, ce bouton ouvre le suivi de vos démarches : une demande à la MDPH, un arrêt de travail à envoyer, un recours. Il dit combien sont en cours.' },
  { chapitre: 'Démarches', vue: 'demarches', cible: '[data-action="ouvrir:demarche:"]', titre: 'Noter une démarche',
    texte: 'Ce que vous avez entamé, auprès de qui, où elle en est, son numéro de dossier, et une date à surveiller : une relance, une réponse attendue.' },
  { chapitre: 'Démarches', vue: 'demarches', cible: '.carte-surveiller', titre: 'À surveiller',
    texte: 'Les démarches en cours qui ont une date à surveiller, la plus proche d’abord. Touchez-en une pour la mettre à jour. Le carnet n’envoie aucune alerte.' },
  { chapitre: 'Démarches', vue: 'demarches', cible: '.carte-pistes', titre: 'Pistes selon ma situation',
    texte: 'Arrêt maladie, accident du travail, ALD, invalidité, MDPH, recherche d’emploi, retraite : touchez votre situation pour voir des démarches souvent liées, résumées d’après Service-Public.gouv.fr avec la date de lecture. « Je commence cette démarche » l’ajoute à votre suivi.' },
  { chapitre: 'Démarches', vue: 'demarches', cible: '.carte-formulaires', titre: 'Les formulaires officiels',
    texte: 'Les formulaires des démarches (MDPH, invalidité, retraite…) : chaque ligne ouvre la page officielle, à jour, pour le remplir, le télécharger ou l’imprimer. Ceux que remplit le médecin sont là pour information.' },
  { chapitre: 'Démarches', vue: 'demarches', cible: '.carte-contacts', titre: 'Les contacts de mon département',
    texte: 'Choisissez votre département : votre MDPH (téléphone, adresse, fiche officielle), l’Assurance Maladie, la caisse de retraite, et l’annuaire officiel pour les autres organismes.' },
  { chapitre: 'Démarches', vue: 'demarches', cible: () => carteDe('Mes contacts à moi'), titre: 'Mes contacts à moi',
    texte: 'Votre assistante sociale, votre conseiller : notez-les ici, avec leur téléphone, pour les appeler d’une touche.' },

  { chapitre: 'Espace soignant', vue: 'aujourdhui', cible: '[data-action="nav:soignant"]', titre: 'Ouvrir l’espace soignant',
    texte: 'Sur l’accueil, tout en bas, ce bouton ouvre l’espace soignant.' },
  { chapitre: 'Espace soignant', vue: 'soignant', cible: () => carteDe('Fiches reçues'), titre: 'Les fiches reçues',
    texte: 'Un soignant peut remplir votre fiche sur son ordinateur et vous la transmettre par un QR code ou un lien. Le carnet vous montre tout avant de l’ajouter, et la fiche reste rangée ici.' },
  { chapitre: 'Espace soignant', vue: 'soignant', feuille: () => ({ type: 'fiche-recue', arg: etat.fichesRecues?.[0]?.id }), cible: '.feuille', titre: 'Une fiche reçue',
    texte: 'Toucher une fiche la rouvre telle que le soignant l’a écrite : ses consignes, et ce qu’elle a changé dans vos médicaments (ici, un médicament « si besoin » ajouté).' },
  { chapitre: 'Espace soignant', vue: 'soignant', cible: () => carteDe('Pour votre soignant'), titre: 'Pour votre soignant',
    texte: 'L’adresse de la page soignant, à lui donner. Il n’a pas besoin du carnet, ni de compte.' },

  { chapitre: 'Urgence', vue: 'aujourdhui', cible: '.bouton-urgence', titre: 'Le bouton Urgence',
    texte: 'En haut de tous les écrans. Le toucher ouvre la page des numéros d’urgence.' },
  { chapitre: 'Urgence', vue: 'aujourdhui', feuille: { type: 'urgence' }, cible: '.feuille .bloc', titre: 'En cas d’urgence',
    texte: 'Le 15, le 112, et le numéro de votre service écrit sur votre fiche. Touchez un numéro pour appeler. Le carnet ne juge pas de l’urgence : dans le doute, appelez.' },

  { chapitre: 'Réglages', vue: 'aujourdhui', cible: '[data-action="ouvrir:reglages"]', titre: 'Les trois points',
    texte: 'En haut à droite de tous les écrans. Les toucher ouvre les réglages.' },
  { chapitre: 'Réglages', vue: 'aujourdhui', feuille: { type: 'reglages' }, cible: () => carteDe('Couleurs'), titre: 'Les couleurs',
    texte: 'Quatre jeux de couleurs, au choix. Cela ne change rien à ce qui est écrit.' },
  { chapitre: 'Réglages', vue: 'aujourdhui', feuille: { type: 'reglages' }, cible: '.feuille [data-action="visite"]', titre: 'Refaire la visite',
    texte: 'Cette visite se relance d’ici, en entier, quand vous voulez. Pour un seul écran : son rond « ? ».' },
  { chapitre: 'Réglages', vue: 'aujourdhui', feuille: { type: 'reglages' }, cible: '.feuille a[href="./faq.html"]', titre: 'Questions fréquentes',
    texte: 'Les questions les plus courantes : installer le carnet, faire une sauvegarde, changer de téléphone, ce que le carnet fait et ne fait pas.' },
  { chapitre: 'Réglages', vue: 'aujourdhui', feuille: { type: 'reglages' }, cible: () => carteDe('Donner mon avis'), titre: 'Donner mon avis',
    texte: 'Les mêmes boutons qu’en bas de l’accueil : le groupe Facebook des testeurs et le questionnaire anonyme.' },
  { chapitre: 'Réglages', vue: 'aujourdhui', feuille: { type: 'reglages' }, cible: () => carteDe('Sauvegarde'), titre: 'La sauvegarde',
    texte: 'Tout reste sur ce téléphone : aucun compte, aucun serveur. Si le téléphone est perdu, changé ou vidé, le carnet disparaît. Faites une sauvegarde de temps en temps et gardez le fichier ailleurs (mail, ordinateur). « Reprendre une sauvegarde » la remet sur un nouveau téléphone.' },

  { chapitre: 'Fin', vue: 'aujourdhui', titre: 'Fin de la visite',
    texte: 'Pour commencer votre carnet : « Remplir ma fiche » sur l’accueil. Pour essayer d’abord : « Voir un exemple ». La visite se refait depuis les trois points, en haut à droite ; le rond « ? » de chaque écran en montre la partie qui le concerne.' },
];

const CHAPITRES_VISITE = [...new Set(ETAPES_VISITE.map((e) => e.chapitre))];

/** Les guillemets français ne restent jamais seuls en bout de ligne. */
const insecable = (t) => t.replace(/« /g, '« ').replace(/ »/g, ' »');

/** chapitre : lancée par le rond « ? » d'un écran, la visite ne montre que ce chapitre, à partir de cet écran. */
function demarrerVisite(chapitre) {
  if (visite) return;
  let bornes = null;
  const indices = chapitre ? ETAPES_VISITE.map((e, i) => (e.chapitre === chapitre ? i : -1)).filter((i) => i >= 0) : [];
  if (indices.length) {
    const ici = indices.find((i) => ETAPES_VISITE[i].vue === ui.vue)
      ?? (ui.vue === 'aujourdhui' ? undefined : indices.find((i) => ETAPES_VISITE[i].vue !== 'aujourdhui'));
    bornes = { debut: ici ?? indices[0], fin: indices[indices.length - 1] };
  }
  visite = {
    etape: 0, bornes, etat, photos, vue: ui.vue, defilement: window.scrollY,
    ui: { periode: ui.periode, recherche: ui.recherche, rechercheEau: ui.rechercheEau, famillesOuvertes: ui.famillesOuvertes, themesOuverts: ui.themesOuverts, momentsOuverts: ui.momentsOuverts, peseesOuvertes: ui.peseesOuvertes },
  };
  etat = etatDeVisite();
  photos = new Map();
  Object.assign(ui, { periode: 30, recherche: '', rechercheEau: '', famillesOuvertes: new Set(), themesOuverts: new Set(['coeur']), momentsOuverts: new Set(), peseesOuvertes: false });
  // Lancée depuis Réglages : l'étape « fenêtre » de l'historique devient celle de la visite.
  if (feuilleDansHistorique) { feuilleDansHistorique = false; history.replaceState({ visite: true }, '', location.href); }
  else history.pushState({ visite: true }, '', location.href);
  visiteDansHistorique = true;
  allerEtape(bornes ? bornes.debut : 0);
}

function allerEtape(i) {
  const e = ETAPES_VISITE[i];
  const autreEcran = ui.vue !== e.vue;
  visite.etape = i;
  ui.vue = e.vue;
  if (Boolean(etat.tabac?.actif) !== Boolean(e.tabac)) etat = store.activerSuiviTabac(etat, Boolean(e.tabac));
  const f = typeof e.feuille === 'function' ? e.feuille() : e.feuille;
  // La même fenêtre d'une étape à l'autre (Réglages) n'est pas rouverte : elle garde son défilement.
  ui.feuille = !f ? null : ui.feuille && ui.feuille.type === f.type && ui.feuille.arg === f.arg ? ui.feuille : { ...f };
  ui.erreur = '';
  if (autreEcran) window.scrollTo(0, 0);
  rendre(); // rendre() pose la bulle de l'étape
}

/** Arrête la visite et remet le vrai carnet, l'écran et les réglages d'affichage d'avant. */
function finirVisite() {
  if (!visite) return;
  const avant = visite;
  visite = null;
  etat = avant.etat;
  photos = avant.photos;
  Object.assign(ui, avant.ui, { vue: avant.vue, feuille: null, erreur: '' });
  document.getElementById('visite')?.remove();
  document.getElementById('app').inert = false;
  if (visiteDansHistorique) { visiteDansHistorique = false; retraitEnCours = true; history.back(); }
  rendre();
  window.scrollTo(0, avant.defilement);
}

function cibleDeLEtape(e) {
  if (!e.cible) return null;
  return (typeof e.cible === 'function' ? e.cible() : document.querySelector(e.cible)) ?? null;
}

/** Dessine la bulle et l'éclairage de l'étape en cours, par-dessus l'écran. */
function poserVisite() {
  if (!visite) return;
  const i = visite.etape;
  const e = ETAPES_VISITE[i];
  const app = document.getElementById('app');
  app.inert = true;
  e.preparer?.();
  let calque = document.getElementById('visite');
  if (!calque) { calque = document.createElement('div'); calque.id = 'visite'; calque.className = 'visite'; document.body.append(calque); }
  const cible = cibleDeLEtape(e);
  const b = visite.bornes;
  const derniere = i === (b ? b.fin : ETAPES_VISITE.length - 1);
  const premiere = i === (b ? b.debut : 0);
  calque.innerHTML = `<div class="visite-ombre"></div><div class="visite-ombre"></div><div class="visite-ombre"></div><div class="visite-ombre"></div><div class="visite-trou"></div>
    <div class="visite-bulle" role="dialog" aria-modal="true" aria-labelledby="visite-titre">
      <div class="visite-tete">
        <select data-visite-chapitre aria-label="Aller à un chapitre de la visite">${CHAPITRES_VISITE.map((c) => `<option ${c === e.chapitre ? 'selected' : ''}>${ech(c)}</option>`).join('')}</select>
        <span class="visite-compte">${b ? `${i - b.debut + 1} / ${b.fin - b.debut + 1}` : `${i + 1} / ${ETAPES_VISITE.length}`}</span>
      </div>
      ${b ? '<p class="visite-note">Sur un carnet d’exemple : rien n’est enregistré.</p>' : ''}
      <h2 id="visite-titre" tabindex="-1">${ech(e.titre)}</h2>
      <p>${insecable(ech(e.texte))}</p>
      <div class="visite-boutons">
        <button class="bouton secondaire" data-visite="precedent" ${premiere ? 'disabled' : ''}>Précédent</button>
        <button class="bouton" data-visite="suivant">${derniere ? 'Terminer' : 'Suivant'}</button>
      </div>
      ${derniere ? '' : '<button class="lien-discret" data-visite="quitter">Quitter la visite</button>'}
    </div>`;
  visite.cible = cible;
  // La bulle va en bas de l'écran : l'élément montré est amené au-dessus d'elle, en entier s'il tient.
  if (cible) {
    const bulle = calque.querySelector('.visite-bulle');
    bulle.classList.add('en-bas');
    const place = window.innerHeight - bulle.offsetHeight - 36;
    cible.style.scrollMarginTop = '12px';
    cible.style.scrollMarginBottom = `${bulle.offsetHeight + 24}px`;
    cible.scrollIntoView({ block: cible.offsetHeight > place ? 'start' : 'nearest' });
  }
  placerVisite();
  // L'écran peut encore bouger un peu (polices, défilement doux) : on recale l'éclairage.
  requestAnimationFrame(placerVisite);
  setTimeout(placerVisite, 300);
  calque.querySelector('#visite-titre').focus({ preventScroll: true });
}

/** Place l'éclairage sur l'élément montré, et la bulle du côté où il y a de la place. */
function placerVisite() {
  const calque = document.getElementById('visite');
  if (!visite || !calque) return;
  const trou = calque.querySelector('.visite-trou');
  const bulle = calque.querySelector('.visite-bulle');
  const cible = visite.cible && visite.cible.isConnected ? visite.cible : null;
  calque.classList.toggle('sans-cible', !cible);
  if (!cible) { bulle.classList.remove('en-haut', 'en-bas'); return; }
  const r = cible.getBoundingClientRect();
  const marge = 6;
  let haut = Math.max(4, r.top - marge);
  let bas = Math.min(window.innerHeight - 4, r.bottom + marge);
  // En bas de page (ou dans une fenêtre posée en bas), l'élément ne peut pas toujours remonter au-dessus de la bulle :
  // elle va alors du côté où l'élément reste le plus visible.
  const hauteurBulle = bulle.offsetHeight + 12;
  const vuSiBulleEnBas = Math.min(bas, window.innerHeight - hauteurBulle - 8) - haut;
  const vuSiBulleEnHaut = bas - Math.max(haut, hauteurBulle + 8);
  // Un élément plus haut que la place libre est montré par son début : la bulle reste en bas.
  const tropHaut = r.height > window.innerHeight - hauteurBulle - 20 && r.top < window.innerHeight - hauteurBulle - 60;
  const enBas = tropHaut || vuSiBulleEnBas >= vuSiBulleEnHaut;
  bulle.classList.toggle('en-bas', enBas);
  bulle.classList.toggle('en-haut', !enBas);
  // L'éclairage s'arrête au bord de la bulle : un élément très haut n'est montré qu'en partie, jamais sous la bulle.
  if (enBas) bas = Math.min(bas, window.innerHeight - hauteurBulle - 8);
  else haut = Math.max(haut, hauteurBulle + 8);
  const gauche = Math.max(4, r.left - marge);
  const droite = Math.min(window.innerWidth - 4, r.right + marge);
  bas = Math.max(haut, bas);
  Object.assign(trou.style, { top: `${haut}px`, left: `${gauche}px`, width: `${droite - gauche}px`, height: `${bas - haut}px` });
  // Quatre bandes sombres autour de l'élément (une ombre géante ne s'affiche pas partout).
  const [o1, o2, o3, o4] = calque.querySelectorAll('.visite-ombre');
  Object.assign(o1.style, { top: '0', left: '0', right: '0', height: `${haut}px`, bottom: 'auto', width: 'auto' });
  Object.assign(o2.style, { top: `${bas}px`, left: '0', right: '0', bottom: '0', height: 'auto', width: 'auto' });
  Object.assign(o3.style, { top: `${haut}px`, left: '0', width: `${gauche}px`, height: `${bas - haut}px`, right: 'auto', bottom: 'auto' });
  Object.assign(o4.style, { top: `${haut}px`, left: `${droite}px`, right: '0', height: `${bas - haut}px`, width: 'auto', bottom: 'auto' });
}

function actionVisite(quoi) {
  if (!visite) return;
  if (quoi === 'quitter') { finirVisite(); return; }
  const b = visite.bornes;
  if (quoi === 'precedent' && visite.etape > (b ? b.debut : 0)) allerEtape(visite.etape - 1);
  else if (quoi === 'suivant') { if (visite.etape < (b ? b.fin : ETAPES_VISITE.length - 1)) allerEtape(visite.etape + 1); else finirVisite(); }
}

document.addEventListener('change', (evenement) => {
  if (!visite || !evenement.target.matches('[data-visite-chapitre]')) return;
  visite.bornes = null; // un autre chapitre choisi : la visite entière reprend à partir de lui
  allerEtape(ETAPES_VISITE.findIndex((e) => e.chapitre === evenement.target.value));
});
window.addEventListener('resize', placerVisite);

// ---------- Assemblage ----------

/** Redessine l'écran. garderSaisie : après une erreur, ce qui était tapé est remis en place. */
function rendre({ garderSaisie = false } = {}) {
  const app = document.getElementById('app');
  const avant = garderSaisie ? lireSaisie(app) : null;
  const defilement = document.querySelector('.feuille')?.scrollTop ?? 0;
  const memeFeuille = ui.feuille && ui.feuille === rendre.derniereFeuille;
  rendre.derniereFeuille = ui.feuille;
  ui.jourAffiche = aujourdhui();
  const contenu = ui.vue === 'fiche' ? vueFiche() : ui.vue === 'poids' ? vuePoids() : ui.vue === 'medicaments' ? vueMedicaments() : ui.vue === 'alimentation' ? vueAlimentation() : ui.vue === 'liquides' ? vueLiquides() : ui.vue === 'seances' ? vueSeances() : ui.vue === 'soignant' ? vueSoignant() : ui.vue === 'remplir' ? vueRemplir() : ui.vue === 'documents' ? vueDocuments() : ui.vue === 'demarches' ? vueDemarches() : vueAujourdhui();
  document.getElementById('app').innerHTML = `
    <header class="barre">
      ${ui.vue === 'aujourdhui'
        ? `<div class="marque"><img class="logo" src="./icone.svg" alt="">Mon carnet cœur</div>`
        : `<button class="retour" data-action="retour" aria-label="Revenir à l’accueil">${ic('retour', 22)} Accueil</button>`}
      <div class="barre-actions">
        <button class="bouton-urgence" data-action="ouvrir:urgence">${ic('telephone', 17)} Urgence</button>
        <button class="bouton-rond" data-action="ouvrir:reglages" aria-label="Réglages : couleurs et sauvegarde">${ic('points')}</button>
      </div>
    </header>
    <div id="alertes" class="alertes" role="alert">${texteAlertes()}</div>
    <main class="page">${contenu}</main>
    ${feuille()}`;
  document.body.style.overflow = ui.feuille ? 'hidden' : '';
  if (ui.vue === 'alimentation') filtrerAliments();
  if (ui.vue === 'documents') afficherPlace();
  if (ui.feuille?.type === 'reglages') afficherProtection();
  remplirApercu();
  // La même fenêtre redessinée (une palette choisie, une erreur) reste là où on l'avait fait défiler.
  if (memeFeuille && defilement) { const f = document.querySelector('.feuille'); if (f) f.scrollTop = defilement; }
  if (avant) {
    remettreSaisie(app, avant);
    (document.querySelector('.feuille .erreur') ?? document.querySelector('.page .erreur'))?.scrollIntoView({ block: 'nearest' });
  }
  suivreFeuilleDansHistorique();
  if (visite) poserVisite();
}

function aller(vue) {
  ui.vue = vue; ui.feuille = null; ui.erreur = ''; ui.erreurLimite = ''; ui.erreurBoisson = ''; ui.erreurSel = ''; ui.erreurContact = ''; ui.erreurMedecin = ''; ui.erreurDocument = ''; ui.messageFiche = '';
  // Une fenêtre était ouverte : son étape dans l'historique devient celle du nouvel écran (rien à retirer).
  const etapeFeuille = feuilleDansHistorique;
  feuilleDansHistorique = false;
  if (location.hash.slice(1) !== vue) {
    // Quitter l'accueil ajoute une étape à l'historique : le geste « retour » du téléphone ramène alors à l'accueil
    // au lieu de fermer l'appli.
    if (vue === 'aujourdhui') history.replaceState(null, '', '#aujourdhui');
    else if (etapeFeuille) { history.replaceState(null, '', `#${vue}`); ui.retourPossible = true; }
    else { history.pushState(null, '', `#${vue}`); ui.retourPossible = true; }
  } else if (etapeFeuille) history.replaceState(null, '', location.href);
  rendre();
  window.scrollTo(0, 0);
}

/** La flèche en haut à gauche : même effet que le geste « retour » du téléphone. */
function revenir() {
  if (ui.retourPossible) { ui.retourPossible = false; history.back(); } else aller('aujourdhui');
}

/**
 * Applique une modification ; affiche l'erreur à l'endroit de la saisie si elle est refusée.
 * Si le téléphone n'a pas pu l'enregistrer, la feuille reste ouverte avec sa saisie. Renvoie vrai si c'est enregistré.
 */
function tenter(modification, { fermer = true } = {}) {
  let fait = false;
  try {
    if (!enregistrer(modification())) throw new Error(ECHEC_ENREGISTREMENT);
    fait = true;
    ui.erreur = '';
    if (fermer) ui.feuille = null;
  } catch (e) {
    ui.erreur = e.message;
  }
  rendre({ garderSaisie: !fait });
  return fait;
}

function telecharger(nom, contenu) {
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}

// ---------- Gestes ----------

/** Version 30 : toucher la courbe montre la pesée la plus proche du doigt (avant, seulement au survol de la souris). */
function lireCourbe(svg, evenement) {
  const points = [...svg.querySelectorAll('.point')];
  if (!points.length) return;
  const cadre = svg.getBoundingClientRect();
  const x = ((evenement.clientX - cadre.left) / cadre.width) * svg.viewBox.baseVal.width;
  const proche = points.reduce((a, b) => (Math.abs(b.cx.baseVal.value - x) < Math.abs(a.cx.baseVal.value - x) ? b : a));
  points.forEach((p) => p.classList.toggle('choisi', p === proche));
  const lecture = document.getElementById('lecture-courbe');
  if (lecture) { lecture.textContent = proche.dataset.lecture; lecture.classList.add('lue'); }
}

document.addEventListener('click', (evenement) => {
  if (visite) { const b = evenement.target.closest('[data-visite]'); if (b) actionVisite(b.dataset.visite); return; }
  const courbe = evenement.target.closest('svg.courbe');
  if (courbe) { lireCourbe(courbe, evenement); return; }
  const voile = evenement.target.closest('[data-voile]');
  if (voile && evenement.target === voile) { fermerFeuille(); return; }

  const cible = evenement.target.closest('[data-action]');
  if (!cible) return;
  const [action, a, b] = cible.dataset.action.split(':');
  const jour = aujourdhui();

  if (action === 'nav') aller(a);
  else if (action === 'retour') revenir();
  else if (action === 'ouvrir') {
    // Ouverte depuis une fenêtre qui a un formulaire (Urgence depuis une séance) : la fermer ramène à ce formulaire, rempli.
    const dessous = ui.feuille && document.querySelector('.feuille form[data-form]') ? { ...ui.feuille, saisieGardee: lireSaisie(document.querySelector('.feuille')) } : undefined;
    ui.feuille = { type: a, arg: b, precedente: dessous }; ui.erreur = ''; rendre();
  }
  else if (action === 'fermer') fermerFeuille();
  else if (action === 'accepter-reception') { const colis = ui.feuille?.colis; if (colis) tenter(() => store.recevoirConsignes(etat, colis, maintenant())); }
  else if (action === 'vu-reception') tenter(() => store.marquerReceptionVue(etat), { fermer: false });
  else if (action === 'copier-adresse-soignant') {
    navigator.clipboard.writeText(adressePageSoignant()).then(() => { cible.textContent = 'Adresse copiée'; }).catch(() => { document.querySelector('.lien-a-copier')?.select(); });
  }
  else if (action === 'partager-adresse-soignant') navigator.share({ title: 'Page soignant du carnet', url: adressePageSoignant() }).catch(() => {});
  else if (action === 'boire') { ui.erreurBoisson = ''; tenter(() => store.boire(etat, jour, a, maintenant(), eauPourBoire()), { fermer: false }); }
  else if (action === 'retirer-mon-eau') { if (confirm('Retirer cette eau de votre liste ? Les boissons déjà notées gardent leur sel.')) tenter(() => store.retirerMonEau(etat, a), { fermer: false }); }
  else if (action === 'ouvrir-seance') { ui.feuille = { type: 'seance', arg: a }; ui.erreur = ''; rendre(); }
  else if (action === 'ajouter-medecin') {
    const formulaire = cible.closest('form');
    const s = Object.fromEntries(new FormData(formulaire));
    try {
      if (!enregistrer(store.ajouterMedecin(etat, { nom: s.nouveauNom, fonction: s.nouvelleFonction }, maintenant()))) throw new Error(ECHEC_ENREGISTREMENT);
      const saisie = { ...s, medecin: etat.medecins[etat.medecins.length - 1].id, nouveauNom: '', nouvelleFonction: '' };
      if (formulaire.dataset.form === 'remplir') sauverBrouillon(saisie); else if (ui.feuille) ui.feuille.saisie = saisie;
      ui.erreur = '';
    } catch (e) { ui.erreur = e.message; }
    // Version 30 : tout ce qui était tapé reste (nom du médicament, dose…), puis le nouveau médecin est choisi.
    rendre({ garderSaisie: true });
    if (!ui.erreur) {
      const nouveau = etat.medecins[etat.medecins.length - 1].id;
      const cible = document.querySelector(`form[data-form="${formulaire.dataset.form}"] input[name="medecin"][value="${CSS.escape(nouveau)}"]`);
      if (cible) cible.checked = true;
      document.querySelectorAll(`form[data-form="${formulaire.dataset.form}"] [name="nouveauNom"], form[data-form="${formulaire.dataset.form}"] [name="nouvelleFonction"]`).forEach((c) => { c.value = ''; });
    }
  }
  else if (action === 'ajouter-ligne-med' || action === 'retirer-ligne-med') {
    const formulaire = cible.closest('form');
    const s = Object.fromEntries(new FormData(formulaire));
    const lignes = lignesMedsDepuis(s);
    if (action === 'ajouter-ligne-med') lignes.push({ id: '', nom: '', dose: '', moments: {}, aQuoiCaSert: '', arreter: false });
    else lignes.splice(Number(a), 1);
    sauverBrouillon(saisieAvecLignes(s, lignes));
    ui.themesOuverts.add('medicaments');
    rendre();
    if (action === 'ajouter-ligne-med') document.querySelector(`[name="m${lignes.length - 1}-nom"]`)?.focus();
  }
  else if (action === 'retirer-medecin') { if (confirm('Retirer ce médecin de votre liste ? Les consignes déjà écrites gardent son nom.')) tenter(() => store.retirerMedecin(etat, a), { fermer: false }); }
  else if (action === 'abandonner-brouillon') { if (confirm('Abandonner cette fiche commencée ? Ce qui a été tapé et pas enregistré sera perdu.')) { effacerBrouillon(); aller('fiche'); } }
  else if (action === 'retirer-seance') { if (confirm('Retirer cette note ?')) tenter(() => store.retirerSeance(etat, a), { fermer: false }); }
  else if (action === 'vider-boissons') { if (confirm('Remettre la bouteille à plein ? Les boissons notées aujourd’hui seront effacées.')) tenter(() => store.viderBoissons(etat, jour), { fermer: false }); }
  else if (action === 'retirer-boisson') {
    // Version 30 : un doigt qui glisse ne retire plus une boisson sans le dire.
    if (confirm(`${cible.getAttribute('aria-label') ?? 'Retirer cette boisson'} ?`)) tenter(() => store.retirerBoisson(etat, jour, a), { fermer: false });
  }
  else if (action === 'manger-aliment') {
    const al = ALIMENTS.get(String(a));
    const bloc = cible.closest('[data-calcul]');
    const g = calculerEtiquette(bloc);
    const portionG = bloc.querySelector('[data-entree="portion"]').value.replace(',', '.');
    if (al && tenter(() => store.noterSel(etat, jour, { nom: al.nom, g, portionG, code: al.code }, maintenant()))) montrerSaliere();
  }
  else if (action === 'manger-etiquette') {
    const bloc = cible.closest('[data-calcul]');
    const g = calculerEtiquette(bloc);
    const portionG = bloc.querySelector('[data-entree="portion"]').value.replace(',', '.');
    if (tenter(() => store.noterSel(etat, jour, { nom: 'Produit (étiquette)', g, portionG }, maintenant()), { fermer: false })) montrerSaliere();
  }
  else if (action === 'situation') tenter(() => store.basculerSituation(etat, a), { fermer: false });
  else if (action === 'commencer-fiche') {
    const f = ficheParId(a);
    if (f) tenter(() => store.ajouterDemarche(etat, { quoi: f.titre, organisme: f.organisme, etat: 'a_faire', notes: `D’après la fiche « ${f.source.titre} » (Service-Public.gouv.fr).` }, maintenant()));
  }
  else if (action === 'retirer-demarche') { if (confirm('Retirer cette démarche du carnet ?')) tenter(() => store.retirerDemarche(etat, a)); }
  else if (action === 'retirer-contact') { if (confirm(`${cible.getAttribute('aria-label') ?? 'Retirer ce contact'} ?`)) tenter(() => store.retirerContactDemarche(etat, a), { fermer: false }); }
  else if (action === 'retirer-sel') {
    if (confirm(`${cible.getAttribute('aria-label') ?? 'Retirer cet aliment'} ?`)) tenter(() => store.retirerSel(etat, jour, a), { fermer: false });
  }
  else if (action === 'portion') {
    const bloc = cible.closest('[data-calcul]');
    bloc.querySelector('[data-entree="portion"]').value = a;
    calculerEtiquette(bloc);
  }
  else if (action === 'dicter') {
    const champ = cible.closest('form').querySelector('[name="kg"]');
    champ.inputMode = 'text';
    champ.focus();
  }
  else if (action === 'choisir-photo') document.getElementById('fichier-photo').click();
  else if (action === 'retirer-photo') { ui.feuille.photo = null; document.getElementById('bloc-photo').innerHTML = blocPhoto(null); }
  else if (action === 'periode') { ui.periode = Number(a); rendre(); }
  else if (action === 'tabac') tenter(() => store.noterCigarettes(etat, jour, Number(a), maintenant()), { fermer: false });
  else if (action === 'tabac-substitut') tenter(() => store.basculerSubstitut(etat, jour, maintenant()), { fermer: false });
  else if (action === 'tabac-activer') tenter(() => store.activerSuiviTabac(etat, true), { fermer: false });
  else if (action === 'tabac-masquer') { if (confirm('Ne plus afficher le suivi du tabac sur l’accueil ? Ce qui est noté est gardé ; vous pourrez le réafficher en bas de l’accueil.')) tenter(() => store.activerSuiviTabac(etat, false), { fermer: false }); }
  else if (action === 'choisir-document') document.getElementById('fichier-document').click();
  else if (action === 'retirer-document') {
    if (confirm('Retirer ce document du carnet ? Le fichier sera effacé de ce téléphone (l’original, dans vos mails ou vos fichiers, n’est pas touché).')) {
      coffre.retirer(a).catch((e) => console.error('Document non effacé', e));
      tenter(() => store.retirerDocument(etat, a));
    }
  }
  else if (action === 'ouvrir-moment') { ui.momentsOuverts.add(`${jour}|${a}`); rendre(); }
  else if (action === 'replier-moment') { ui.momentsOuverts.delete(`${jour}|${a}`); rendre(); }
  else if (action === 'palette') { choisirPalette(a); rendre(); }
  else if (action === 'tout-pris') tenter(() => store.cocherMoment(etat, jour, a, maintenant()), { fermer: false });
  else if (action === 'prise') { ui.momentsOuverts.delete(`${jour}|${b}`); tenter(() => store.basculerPrise(etat, jour, a, b, maintenant()), { fermer: false }); }
  else if (action === 'suppr-poids') { if (confirm(`Retirer la pesée du ${dateCourte(a)} ?`)) tenter(() => store.retirerPoids(etat, a)); }
  else if (action === 'suppr-rdv') { if (confirm('Retirer ce rendez-vous ?')) tenter(() => store.retirerRendezVous(etat, a)); }
  else if (action === 'arreter-med') { if (confirm('Retirer ce médicament de la liste du jour ? Les prises déjà cochées sont conservées.')) tenter(() => store.arreterMedicament(etat, a, jour)); }
  else if (action === 'visite') demarrerVisite();
  else if (action === 'aide') demarrerVisite(a);
  else if (action === 'installer-carnet') proposer().then(() => rendre());
  else if (action === 'installation-plus-tard') { try { localStorage.setItem(CLE_INSTALLATION, aujourdhui()); } catch { /* rien */ } rendre(); }
  else if (action === 'copier-adresse-carnet') copierAdresseCarnet().then((ok) => { cible.textContent = ok ? 'Lien copié' : TEXTE_COPIE_IMPOSSIBLE; });
  else if (action === 'exemple') { if (carnetSansRien()) tenter(() => store.etatExemple(jour)); }
  else if (action === 'effacer-exemple') {
    // Version 28 : seul ce qui vient de l'exemple est retiré ; ce que la personne a noté elle-même reste (documents compris).
    const ajouts = store.ajoutsSurExemple(etat);
    const question = ajouts.length ? `Effacer l’exemple fictif ?

Ce que vous avez noté vous-même est gardé : ${ajouts.join(', ')}.` : 'Effacer l’exemple fictif ?';
    if (confirm(question)) {
      const { etat: reste, medicamentsRetires } = store.retirerExemple(etat);
      if (tenter(() => reste, { fermer: false })) { // aller() ferme la fenêtre et range l'historique
        for (const idMed of medicamentsRetires) if (photos.has(idMed)) rangerPhoto(idMed, null);
        aller('aujourdhui');
      }
    }
  }
  else if (action === 'tout-effacer') {
    if (confirm('Effacer tout le carnet de cet appareil ? Sans sauvegarde, rien ne pourra être récupéré.') && tenter(() => store.etatVide(), { fermer: false })) { // aller() ferme la fenêtre et range l'historique
      // Photos et documents seulement une fois le carnet vide bien enregistré.
      remplacerPhotos({}); coffre.remplacer({}).catch(console.error);
      try { localStorage.removeItem(CLE_SAUVEGARDE); } catch { /* rien */ }
      aller('aujourdhui');
    }
  }
  else if (action === 'exporter') {
    contenuSauvegarde()
      .then((contenu) => { telecharger(`carnet-coeur_${jour}.json`, contenu); noterSauvegardeFaite(); rendre(); })
      .catch((e) => { console.error(e); alert('Les documents n’ont pas pu être lus : la sauvegarde n’a pas été faite.'); });
  }
  else if (action === 'partager-sauvegarde') {
    contenuSauvegarde()
      .then((contenu) => navigator.share({ files: [new File([contenu], `carnet-coeur_${jour}.json`, { type: 'application/json' })], title: 'Sauvegarde de mon carnet cœur' }))
      .then(() => { noterSauvegardeFaite(); rendre(); })
      .catch((e) => {
        if (e?.name === 'AbortError') return; // la personne a renoncé
        console.error(e);
        alert('La sauvegarde n’a pas pu être envoyée. Essayez « Enregistrer une sauvegarde sur ce téléphone », dans les réglages (trois points en haut à droite).');
      });
  }
  else if (action === 'sauvegarde-plus-tard') { ecrireSuiviSauvegarde({ plusTard: ajouterJours(jour, 7) }); rendre(); }
  else if (action === 'avis-iphone-vu') { try { localStorage.setItem(CLE_AVIS_IPHONE, 'vu'); } catch { /* rien */ } rendre(); }
  else if (action === 'telecharger-illisible') {
    const copies = copiesIllisibles();
    copies.forEach(({ cle, quand }, i) => {
      let brut = null;
      try { brut = localStorage.getItem(cle); } catch { /* rien */ }
      if (brut) telecharger(`carnet-coeur-illisible_${quand ? versIso(new Date(quand)) : jour}${copies.length > 1 ? `_${i + 1}` : ''}.json`, brut);
    });
  }
  else if (action === 'telecharger-illisible-direct') {
    let brut = null;
    try { brut = localStorage.getItem(CLE); } catch { /* rien */ }
    if (brut) telecharger(`carnet-coeur-illisible_${jour}.json`, brut);
  }
  else if (action === 'oublier-illisible') {
    if (confirm('Retirer la copie du carnet illisible de ce téléphone ? Gardez bien le fichier enregistré : c’est lui qui permettra de le réparer.')) {
      for (const { cle } of copiesIllisibles()) { try { localStorage.removeItem(cle); } catch { /* rien */ } }
      majAlertes();
    }
  }
  else if (action === 'recharger') location.reload();
  else if (action === 'fermer-alerte') { alertes[a] = ''; majAlertes(); }
  else if (action === 'importer') document.getElementById('fichier-import').click();
});

document.addEventListener('submit', (evenement) => {
  const formulaire = evenement.target.closest('[data-form]');
  if (!formulaire) return;
  evenement.preventDefault();
  const s = Object.fromEntries(new FormData(formulaire));
  const type = formulaire.dataset.form;
  const id = formulaire.dataset.id;

  if (type === 'limite') {
    // La limite saisie sur place doit être un nombre lisible, sinon rien n'est enregistré.
    try {
      const essai = store.ecrireConsigne(etat, id, { valeur: s.valeur }, maintenant());
      const lue = id === 'sel_limite' ? store.limiteSelG(essai) : store.limiteBoissonsMl(essai);
      if (lue === null) throw new Error(id === 'sel_limite' ? 'Écrivez un nombre de grammes, par exemple 6.' : 'Écrivez un nombre de litres, par exemple 1,5.');
      if (!enregistrer(essai)) throw new Error(ECHEC_ENREGISTREMENT);
      ui.erreurLimite = '';
    } catch (e) {
      ui.erreurLimite = e.message;
    }
    rendre({ garderSaisie: Boolean(ui.erreurLimite) });
  }
  else if (type === 'boisson') {
    // Erreur affichée dans la carte de la bouteille, pas à côté du poids.
    try { if (!enregistrer(store.boire(etat, aujourdhui(), s.ml, maintenant(), eauPourBoire()))) throw new Error(ECHEC_ENREGISTREMENT); ui.erreurBoisson = ''; } catch (e) { ui.erreurBoisson = e.message; }
    rendre({ garderSaisie: Boolean(ui.erreurBoisson) });
  }
  else if (type === 'demarche') tenter(() => (id ? store.modifierDemarche(etat, id, s, maintenant()) : store.ajouterDemarche(etat, s, maintenant())));
  else if (type === 'contact-demarche') {
    try { if (!enregistrer(store.ajouterContactDemarche(etat, s, maintenant()))) throw new Error(ECHEC_ENREGISTREMENT); ui.erreurContact = ''; } catch (e) { ui.erreurContact = e.message; }
    rendre({ garderSaisie: Boolean(ui.erreurContact) });
  }
  else if (type === 'sel-note') {
    try { if (!enregistrer(store.noterSel(etat, aujourdhui(), { nom: s.nom || 'Produit (étiquette)', g: s.g }, maintenant()))) throw new Error(ECHEC_ENREGISTREMENT); ui.erreurSel = ''; } catch (e) { ui.erreurSel = e.message; }
    rendre({ garderSaisie: Boolean(ui.erreurSel) });
  }
  else if (type === 'document') {
    const f = ui.feuille?.fichier;
    if (!f) return;
    const id = store.nouvelIdDocument(maintenant());
    const saisie = { ...s, id, type: f.type, nomFichier: f.name, taille: f.size };
    let essai;
    try { essai = store.ajouterDocument(etat, saisie, maintenant()); } catch (e) { ui.erreur = e.message; rendre({ garderSaisie: true }); return; }
    // Le fichier d'abord : si le téléphone manque de place, rien n'est inscrit dans le carnet.
    coffre.poser(id, f)
      .then(() => {
        if (!enregistrer(essai)) { coffre.retirer(id).catch(console.error); ui.erreur = ECHEC_ENREGISTREMENT; rendre({ garderSaisie: true }); return; }
        ui.feuille = null; ui.erreur = ''; rendre(); coffre.demanderPersistance();
      })
      .catch((e) => { console.error(e); ui.erreur = 'Le document n’a pas pu être rangé sur ce téléphone (place insuffisante ?).'; rendre({ garderSaisie: true }); });
  }
  else if (type === 'modif-document') tenter(() => store.modifierDocument(etat, id, s));
  else if (type === 'mon-eau') tenter(() => store.ajouterMonEau(etat, s, maintenant()));
  else if (type === 'seance') {
    const fait = formulaire.dataset.fait === 'oui';
    tenter(() => store.noterSeance(etat, { ...s, fait }, maintenant()));
  }
  else if (type === 'poids-rapide') tenter(() => store.noterPoids(etat, { date: aujourdhui(), kg: s.kg }, maintenant()));
  else if (type === 'poids') tenter(() => store.noterPoids(etat, s, maintenant()));
  else if (type === 'consigne') tenter(() => { const auteur = auteurDepuis(s); return store.ecrireConsigne(etat, id, { ...s, auteur }, maintenant()); });
  else if (type === 'medecin') {
    try { if (!enregistrer(store.ajouterMedecin(etat, s, maintenant()))) throw new Error(ECHEC_ENREGISTREMENT); ui.erreurMedecin = ''; } catch (e) { ui.erreurMedecin = e.message; }
    rendre({ garderSaisie: Boolean(ui.erreurMedecin) });
  }
  else if (type === 'remplir') {
    try {
      const auteur = auteurDepuis(s);
      const consignes = Object.fromEntries(Object.entries(s).filter(([nom]) => nom.startsWith('c-')).map(([nom, v]) => [nom.slice(2), v]));
      const { etat: rempli, ecrits, medicaments } = store.remplirFiche(etat, { auteur, date: s.date, consignes, medicaments: lignesMedsDepuis(s) }, maintenant());
      if (!enregistrer(rempli)) throw new Error(ECHEC_ENREGISTREMENT);
      effacerBrouillon();
      // L'écran du formulaire est remplacé dans l'historique : « retour » n'y ramène pas.
      history.replaceState(null, '', '#fiche');
      aller('fiche');
      const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
      const compte = (type) => medicaments.filter((m) => m.type === type).length;
      const parties = [
        ecrits.length ? `${pluriel(ecrits.length, 'renseignement')} rangé${ecrits.length > 1 ? 's' : ''}` : '',
        compte('nouveau') ? `${pluriel(compte('nouveau'), 'médicament')} ajouté${compte('nouveau') > 1 ? 's' : ''}` : '',
        compte('change') ? `${pluriel(compte('change'), 'médicament')} modifié${compte('change') > 1 ? 's' : ''}` : '',
        compte('arret') ? `${pluriel(compte('arret'), 'médicament')} arrêté${compte('arret') > 1 ? 's' : ''}` : '',
      ].filter(Boolean);
      ui.messageFiche = `${parties.join(', ')}${auteur ? ` · écrit par ${auteur}` : ''}${s.date ? ` le ${dateCourte(s.date)}` : ''}.`;
      rendre();
    } catch (e) {
      ui.erreur = e.message;
      rendre();
    }
  }
  else if (type === 'rdv') {
    const saisie = { ...s, heure: s.heureH ? `${s.heureH}:${s.heureM || '00'}` : '' };
    tenter(() => (id ? store.modifierRendezVous(etat, id, saisie, maintenant()) : store.ajouterRendezVous(etat, saisie, maintenant())));
  }
  else if (type === 'medicament') {
    const photo = ui.feuille?.photo; // undefined : inchangée ; null : retirée ; texte : nouvelle image
    const actuel = id ? etat.medicaments.find((x) => x.id === id) : null;
    tenter(() => {
      const ecritPar = auteurDepuis(s) || (s.medecin ? '' : actuel?.ecritPar ?? '');
      const saisie = { ...s, ecritPar, moments: Object.fromEntries(MOMENTS.map((m) => [m.id, s[`moment-${m.id}`] === 'on'])) };
      return id ? store.modifierMedicament(etat, id, saisie, maintenant()) : store.ajouterMedicament(etat, saisie, maintenant());
    });
    if (!ui.erreur && photo !== undefined) rangerPhoto(id || etat.medicaments[etat.medicaments.length - 1].id, photo);
  }
});

// ---------- Photos ----------

function signalerPhoto(e) {
  console.error('Photo non enregistrée', e);
  alert('La photo n’a pas pu être enregistrée sur cet appareil.');
}

/** Range (ou retire, si image est null) la photo d'un médicament, à l'écran tout de suite puis sur l'appareil. */
function rangerPhoto(id, image) {
  if (image) photos.set(id, image); else photos.delete(id);
  rendre();
  (image ? depot.poser(id, image) : depot.retirer(id)).catch(signalerPhoto);
}

function remplacerPhotos(objet) {
  photos = new Map(Object.entries(objet));
  depot.remplacer(objet).catch(signalerPhoto);
}

document.addEventListener('change', async (evenement) => {
  const fiche = evenement.target.closest('[data-form="remplir"]');
  if (fiche) {
    // La ligne d'un médicament à arrêter se voit tout de suite.
    if (evenement.target.name?.endsWith('-arreter')) evenement.target.closest('.med-soignant')?.classList.toggle('a-arreter', evenement.target.checked);
    sauverBrouillon(Object.fromEntries(new FormData(fiche)));
    return;
  }
  if (evenement.target.matches('[data-choix-departement]')) { tenter(() => store.choisirDepartement(etat, evenement.target.value), { fermer: false }); return; }
  if (evenement.target.matches('[data-choix-eau]')) { tenter(() => store.choisirEau(etat, evenement.target.value), { fermer: false }); return; }
  if (evenement.target.id === 'fichier-photo') {
    const fichier = evenement.target.files[0];
    if (!fichier || !ui.feuille) return;
    try {
      // Pas de nouvel affichage complet ici : il effacerait ce qui est en cours de saisie dans la feuille.
      ui.feuille.photo = await depot.reduire(fichier);
      document.getElementById('bloc-photo').innerHTML = blocPhoto(ui.feuille.photo);
    } catch (e) {
      console.error('Photo illisible', e);
      alert('Cette image n’a pas pu être lue.');
    }
    return;
  }
  if (evenement.target.id === 'fichier-document') {
    const fichier = evenement.target.files[0];
    evenement.target.value = '';
    if (!fichier) return;
    ui.erreurDocument = '';
    ui.feuille = { type: 'ajout-document', fichier };
    ui.erreur = '';
    rendre();
    return;
  }
  if (evenement.target.id !== 'fichier-import') return;
  const fichier = evenement.target.files[0];
  if (!fichier) return;
  try {
    const contenu = await fichier.text();
    const lu = store.importer(contenu);
    const photosLues = store.photosDeLaSauvegarde(contenu);
    const documentsLus = store.documentsDeLaSauvegarde(contenu);
    if (carnetSansRien() || confirm(`Remplacer le carnet de cet appareil par cette sauvegarde ?${etat.exemple ? "" : " Ce qui est noté sur ce téléphone et absent de la sauvegarde sera perdu."}`)) {
      if (!enregistrer(lu)) throw new Error(ECHEC_ENREGISTREMENT);
      remplacerPhotos(photosLues);
      remplacerDocuments(documentsLus).catch((e) => { console.error(e); alert('Les documents de la sauvegarde n’ont pas pu être rangés sur ce téléphone.'); });
      aller('aujourdhui');
      return;
    }
  } catch (e) {
    ui.erreur = e.message;
  }
  rendre();
});

// Une famille d'aliments ouverte le reste quand l'écran est redessiné.
// Version 19 : sur le téléphone, toucher une case (Matin, Midi, Soir…) juste après avoir tapé un nom ferme le clavier ;
// la page change de hauteur et la case touchée partait hors de l'écran. On la remet là où le doigt l'a touchée,
// pendant une seconde seulement, pour ne jamais gêner le défilement fait à la main.
let caseTenue = null;
function tenirLaCase() {
  if (!caseTenue || Date.now() > caseTenue.jusqua) { caseTenue = null; return; }
  const el = caseTenue.el.isConnected ? caseTenue.el
    : document.querySelector(`[name="${CSS.escape(caseTenue.nom)}"][value="${CSS.escape(caseTenue.valeur)}"]`)?.closest('label');
  if (!el) return;
  const ecart = el.getBoundingClientRect().top - caseTenue.haut;
  if (Math.abs(ecart) > 2) window.scrollBy(0, ecart);
}
document.addEventListener('pointerdown', (evenement) => {
  const coche = evenement.target.closest?.('form label');
  const caseACocher = coche?.querySelector('input[type="checkbox"], input[type="radio"]');
  if (!caseACocher?.name) return;
  caseTenue = { el: coche, nom: caseACocher.name, valeur: caseACocher.value, haut: coche.getBoundingClientRect().top, jusqua: Date.now() + 1000 };
}, true);
window.visualViewport?.addEventListener('resize', tenirLaCase);
window.addEventListener('resize', tenirLaCase);
document.addEventListener('change', () => { if (caseTenue) { requestAnimationFrame(tenirLaCase); setTimeout(tenirLaCase, 350); setTimeout(tenirLaCase, 700); } }, true);

document.addEventListener('toggle', (evenement) => {
  if (evenement.target.matches?.('.liste-pesees')) { ui.peseesOuvertes = evenement.target.open; return; }
  const theme = evenement.target.closest?.('[data-theme-remplir]');
  if (theme && evenement.target === theme) { if (theme.open) ui.themesOuverts.add(theme.dataset.themeRemplir); else ui.themesOuverts.delete(theme.dataset.themeRemplir); return; }
  const famille = evenement.target.closest?.('.famille');
  if (!famille || (famille.closest('[data-liste="eaux"]') ? ui.rechercheEau : ui.recherche).trim()) return;
  if (famille.open) ui.famillesOuvertes.add(famille.dataset.famille); else ui.famillesOuvertes.delete(famille.dataset.famille);
}, true);

document.addEventListener('input', (evenement) => {
  const fiche = evenement.target.closest('[data-form="remplir"]');
  if (fiche) { sauverBrouillon(Object.fromEntries(new FormData(fiche))); return; }
  if (evenement.target.matches('[data-recherche]')) { ui.recherche = evenement.target.value; filtrerAliments(); return; }
  if (evenement.target.matches('[data-recherche-eau]')) { ui.rechercheEau = evenement.target.value; filtrerAliments(); return; }
  const bloc = evenement.target.closest('[data-calcul]');
  if (bloc) calculerEtiquette(bloc);
});

document.addEventListener('keydown', (evenement) => {
  if (visite) { if (evenement.key === 'Escape') finirVisite(); return; }
  if (evenement.key === 'Escape' && ui.feuille) fermerFeuille();
});

window.addEventListener('hashchange', async () => { ui.retourPossible = false; feuilleDansHistorique = false; ui.vue = vueDepuisAdresse(); ui.feuille = null; ui.messageFiche = ''; ui.erreur = ''; await traiterReception(); rendre(); window.scrollTo(0, 0); });

// Hors ligne : seulement une fois en ligne, jamais pendant le développement sur l'ordinateur.
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  // Quand une nouvelle version prend la main sur un appareil qui avait déjà l'appli, on recharge une fois :
  // sinon l'ancienne version reste à l'écran jusqu'à la prochaine ouverture, et « rien n'a changé ».
  const avaitDejaUneVersion = Boolean(navigator.serviceWorker.controller);
  let recharge = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!avaitDejaUneVersion || recharge) return;
    recharge = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((r) => r.update()).catch((e) => console.error('Mode hors ligne indisponible', e));
}

// Le téléphone vient de proposer l'installation (ou l'appli vient d'être installée) : la carte se met à jour.
// Jamais par-dessus une fenêtre où quelque chose se tape.
quandInstallationChange(() => { if (!visite && (!ui.feuille || ui.feuille.type === 'installation')) rendre(); });

// Carnet rechargé alors qu'une fenêtre était ouverte : l'étape « fenêtre » restée dans l'historique est retirée.
if (history.state?.feuille || history.state?.visite) { retraitEnCours = true; history.back(); }
rendre();
notePremierUsage(); // carnets remplis avant la version 28 : le premier rappel de sauvegarde part de leur première ouverture
traiterReception().then(() => { if (ui.feuille) rendre(); });
depot.toutes().then((lues) => { photos = lues; if (lues.size) rendre(); }).catch((e) => console.error('Photos illisibles sur cet appareil', e));

// Version 24 : un nouveau jour remet l'accueil à neuf (poids à noter, bouteille pleine, cases décochées), même si
// l'appli est restée ouverte toute la nuit. On ne redessine que si la date a changé et qu'aucune feuille n'est ouverte,
// pour ne jamais effacer une saisie en cours. « Remplir ma fiche » garde de toute façon son brouillon.
function siNouveauJour() {
  if (document.hidden || visite || ui.feuille || ui.vue === 'remplir') return;
  if (ui.jourAffiche && ui.jourAffiche !== aujourdhui()) rendre();
}
document.addEventListener('visibilitychange', siNouveauJour);
window.addEventListener('focus', siNouveauJour);
setInterval(siNouveauJour, 60000);
