// Installer le carnet sur le téléphone (version 33), commun au carnet et à la page installer.html.
// Pour l'appel à l'essai : la plupart des personnes arriveront par un lien touché dans Facebook ou Messenger.
// Ce lien s'ouvre dans le navigateur intégré de Facebook, où l'on ne peut pas installer d'appli (et où ce qui est
// noté peut rester à part). Le carnet le reconnaît et dit d'ouvrir le lien dans Chrome ou Safari.
// Les noms des menus des téléphones sont donnés tels qu'on les trouve en général ; ils varient selon les versions.

import { ech, ic } from './affichage.js';

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');

/** Le navigateur intégré d'une appli (Facebook, Messenger, Instagram), ou '' pour un vrai navigateur. */
export function navigateurIntegre(texte = ua()) {
  if (/FBAN\/Messenger|MessengerForiOS|FB_IAB\/MESSENGER|\bOrca-Android\b/i.test(texte)) return 'Messenger';
  if (/Instagram/i.test(texte)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS|\[FB/i.test(texte)) return 'Facebook';
  return '';
}

export const estIphone = () => /iPhone|iPad|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const estAndroid = () => /Android/i.test(ua());
export const estInstalle = () => navigator.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)').matches);

/**
 * Où en est la personne : 'installe' (ouvert par l'icône), 'integre' (navigateur de Facebook…),
 * 'android', 'iphone', ou 'ordinateur'.
 */
export function situation() {
  if (estInstalle()) return 'installe';
  if (navigateurIntegre()) return 'integre';
  if (estIphone()) return 'iphone';
  if (estAndroid()) return 'android';
  return 'ordinateur';
}

// ---------- La fenêtre d'installation d'Android (Chrome, Edge, Samsung Internet) ----------
// Le téléphone prévient quand il peut installer : on garde ce signal pour le bouton « Installer le carnet ».
let invitation = null;
const abonnes = new Set();
const prevenir = () => abonnes.forEach((f) => f());
if (typeof window !== 'undefined') { // absent pendant les tests
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitation = e; prevenir(); });
  window.addEventListener('appinstalled', () => { invitation = null; prevenir(); });
}

/** Appelle f quand le bouton d'installation devient possible, ou quand l'appli vient d'être installée. */
export const quandInstallationChange = (f) => abonnes.add(f);
export const peutProposer = () => Boolean(invitation);

/** Ouvre la vraie fenêtre d'installation du téléphone. Renvoie 'accepted', 'dismissed' ou '' si impossible. */
export async function proposer() {
  if (!invitation) return '';
  const e = invitation;
  invitation = null;
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome;
  } catch { return ''; } finally { prevenir(); }
}

/** L'adresse du carnet (pas celle de la page d'installation). */
export const adresseCarnet = () => new URL('./', location.href).href;

/** Sur Android, un lien qui demande d'ouvrir l'adresse dans Chrome (fonctionne depuis beaucoup d'applis, pas toutes). */
export const lienVersChrome = () => {
  const u = new URL(adresseCarnet());
  return `intent://${u.host}${u.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
};

const etapes = (liste) => `<ol class="etapes-installation">${liste.map((e) => `<li>${e}</li>`).join('')}</ol>`;

/** Sortir du navigateur de Facebook, Messenger ou Instagram. */
function blocIntegre({ appli, iphone }) {
  const nom = ech(appli || 'Facebook');
  return `<div class="bloc-installation" data-cas="integre">
    <h3>${ic('alerte', 20)} Vous êtes dans ${nom}</h3>
    <p>Ici, le carnet ne peut pas s’installer, et ce que vous noteriez pourrait ne pas être gardé. Ouvrez-le d’abord dans ${iphone ? 'Safari' : 'Chrome'}.</p>
    ${etapes(iphone ? [
      'Touchez les <b>trois points</b> (•••), en haut ou en bas à droite de l’écran.',
      'Touchez <b>« Ouvrir dans le navigateur »</b> (ou « Ouvrir dans Safari »).',
      'Dans Safari, suivez les étapes « iPhone » de cette page.',
    ] : [
      'Touchez les <b>trois points</b> (⋮), en haut à droite de l’écran.',
      'Touchez <b>« Ouvrir dans Chrome »</b> (ou « Ouvrir dans le navigateur »).',
      'Dans Chrome, suivez les étapes « Android » de cette page.',
    ])}
    <textarea class="lien-a-copier" readonly rows="2" aria-label="Lien du carnet">${ech(adresseCarnet())}</textarea>
    <div class="rangee">
      ${iphone ? '' : `<a class="bouton" href="${ech(lienVersChrome())}">Ouvrir dans Chrome</a>`}
      <button class="bouton secondaire" type="button" data-action="copier-adresse-carnet">Copier le lien</button>
    </div>
    <p class="discret">Si rien ne marche : copiez le lien, ouvrez ${iphone ? 'Safari' : 'Chrome'} vous-même, et collez-le dans la barre d’adresse en haut.</p>
  </div>`;
}

function blocAndroid({ bouton }) {
  return `<div class="bloc-installation" data-cas="android">
    <h3>Android (Samsung, Xiaomi, Pixel…)</h3>
    ${bouton ? '<button class="bouton large" type="button" data-action="installer-carnet">Installer le carnet</button><p class="discret">Le téléphone demande de confirmer : touchez « Installer ».</p><p class="discret" style="margin-top:8px">Si le bouton ne fait rien :</p>' : ''}
    ${etapes([
      'Ouvrez le lien du carnet dans <b>Chrome</b>.',
      'Touchez les <b>trois points</b> (⋮), en haut à droite.',
      'Touchez <b>« Installer l’application »</b> ou <b>« Ajouter à l’écran d’accueil »</b>, puis <b>« Installer »</b>.',
    ])}
    <p class="discret">Avec Samsung Internet : le menu (≡) en bas, puis « Ajouter la page à », puis « Écran d’accueil ».</p>
  </div>`;
}

function blocIphone() {
  return `<div class="bloc-installation" data-cas="iphone">
    <h3>iPhone et iPad</h3>
    ${etapes([
      'Ouvrez le lien du carnet dans <b>Safari</b>.',
      'Touchez le bouton <b>Partager</b> : un carré avec une flèche vers le haut, en bas de l’écran (en haut sur iPad).',
      'Faites défiler et touchez <b>« Sur l’écran d’accueil »</b>.',
      'Touchez <b>« Ajouter »</b>, en haut à droite.',
    ])}
    <p class="discret">Apple ne permet pas de bouton « Installer » : il faut passer par ce menu. Une fois ajouté, ouvrez toujours le carnet par son icône : sinon Safari peut effacer le carnet après quelques jours sans l’ouvrir.</p>
  </div>`;
}

/** Ce qu'on dit une fois l'icône posée. */
const blocApres = `<div class="bloc-installation" data-cas="apres">
    <h3>Ensuite</h3>
    <p>Une icône <b>« Carnet cœur »</b> apparaît avec vos autres applis. Ouvrez désormais le carnet par cette icône : il marche même sans connexion.</p>
    <p class="discret">Installez-le avant de commencer à le remplir : sur iPhone surtout, l’appli installée repart d’un carnet vide. Si vous avez déjà noté des choses, faites une sauvegarde (trois points, en haut à droite) et reprenez-la dans l’appli installée.</p>
  </div>`;

/**
 * Les explications, la situation de la personne en premier. tout : montrer aussi les autres cas (page d'installation).
 */
export function explicationsInstallation({ tout = false } = {}) {
  const cas = situation();
  const iphone = estIphone();
  const blocs = [];
  if (cas === 'installe') blocs.push(`<div class="bloc-installation"><h3>${ic('coche', 20)} Le carnet est installé</h3><p>Vous l’avez ouvert par son icône : il n’y a rien d’autre à faire.</p></div>`);
  if (cas === 'integre') blocs.push(blocIntegre({ appli: navigateurIntegre(), iphone }));
  const android = blocAndroid({ bouton: cas === 'android' && peutProposer() });
  if (iphone) blocs.push(blocIphone(), ...(tout ? [android] : []));
  else if (estAndroid()) blocs.push(android, ...(tout ? [blocIphone()] : []));
  else blocs.push(android, blocIphone());
  if (tout && cas !== 'integre') blocs.push(blocIntegre({ appli: 'Facebook ou Messenger', iphone }));
  if (cas !== 'installe') blocs.push(blocApres);
  // Les guillemets français ne restent jamais seuls en bout de ligne.
  return blocs.join('').replace(/« /g, '« ').replace(/ »/g, ' »');
}

/** Copie l'adresse du carnet ; renvoie vrai si c'est fait. */
export async function copierAdresseCarnet() {
  try { await navigator.clipboard.writeText(adresseCarnet()); return true; } catch {
    // Copie refusée par le navigateur : le lien est sélectionné, la personne le copie elle-même.
    const champ = document.querySelector('.lien-a-copier');
    champ?.focus(); champ?.select();
    return false;
  }
}

export const TEXTE_COPIE_IMPOSSIBLE = 'Lien sélectionné : appuyez longuement dessus, puis « Copier »';

/** L'avertissement de la version d'essai, commun au carnet et à la page d'installation. */
export const AVERTISSEMENT = 'Version d’essai, gratuite, sans compte ni publicité. Ce carnet n’est pas un dispositif médical : il range ce que vous et vos soignants y écrivez, sans conseil, sans calcul de seuil et sans alerte. Il ne remplace pas l’avis de vos soignants. En cas de doute, appelez votre médecin ou le 15.';
