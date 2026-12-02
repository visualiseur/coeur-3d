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
      ${estAndroid() ? `<a class="bouton" href="${ech(lienVersChrome())}">Ouvrir dans Chrome</a>` : ''}
      <button class="bouton secondaire" type="button" data-action="copier-adresse-carnet">Copier le lien</button>
    </div>
    <p class="discret">Si rien ne marche : copiez le lien, ouvrez ${iphone ? 'Safari' : 'Chrome'} vous-même, et collez-le dans la barre d’adresse en haut.</p>
  </div>`;
}

/**
 * Le navigateur d'un téléphone Android (version 34) : 'samsung', 'firefox', 'chrome' ou 'autre'.
 * Un Samsung ouvre souvent les liens dans Samsung Internet, qui n'a pas les trois points de Chrome : un soignant n'y a
 * pas trouvé comment installer le carnet. Chaque navigateur a donc ses propres gestes.
 */
export function navigateurAndroid(texte = ua()) {
  if (/SamsungBrowser/i.test(texte)) return 'samsung';
  if (/Firefox/i.test(texte)) return 'firefox';
  if (/EdgA|OPR\/|Opera|MiuiBrowser|XiaoMi|HuaweiBrowser|HeyTapBrowser|YaBrowser|UCBrowser|DuckDuckGo|; wv\)/i.test(texte)) return 'autre';
  if (/Chrome\//.test(texte)) return 'chrome';
  return 'autre';
}
const NOM_NAVIGATEUR = { samsung: 'Samsung Internet', firefox: 'Firefox', chrome: 'Chrome', autre: '' };

const gestesChrome = () => `<h4>Avec Chrome</h4>${etapes([
  'Touchez les <b>trois points</b> (⋮), en haut à droite.',
  'Touchez <b>« Installer l’application »</b> ou <b>« Ajouter à l’écran d’accueil »</b>, puis <b>« Installer »</b>.',
])}`;

const gestesSamsung = () => `<h4>Avec Samsung Internet</h4>
  <p class="discret">Le navigateur des téléphones Samsung (en général une icône violette avec une planète). Il n’a pas de trois points : son menu, ce sont <b>trois traits</b>.</p>
  ${etapes([
    'Si une petite icône de <b>téléchargement</b> (flèche vers le bas) apparaît dans la barre d’adresse, touchez-la, puis <b>« Installer »</b>. C’est fini.',
    'Sinon, touchez le menu : les <b>trois traits</b> (≡), <b>en bas à droite</b> de l’écran (en haut si la barre d’adresse a été mise en haut). Si la barre a disparu, faites glisser la page un peu vers le bas pour la faire revenir.',
    'Touchez <b>« Ajouter la page à »</b> (ou « Ajouter à »), puis <b>« Écran d’accueil »</b>, puis <b>« Ajouter »</b>.',
  ])}`;

const gestesFirefox = () => `<h4>Avec Firefox</h4>${etapes([
  'Touchez les <b>trois points</b> (⋮), en haut ou en bas à droite.',
  'Touchez <b>« Installer »</b> ou <b>« Ajouter à l’écran d’accueil »</b>.',
])}`;

/** Le plus sûr si les menus ne correspondent pas : passer par Chrome. */
// Version 50 : le bouton « Ouvrir dans Chrome » (adresse intent://) n'existe que sur Android. Touché sur un iPhone,
// Safari répond « l'adresse n'est pas valide » (signalé par un testeur le 2 décembre).
const versChrome = () => `<h4>Si vous ne trouvez pas : passez par Chrome</h4>
  <p class="discret">Chrome est installé sur presque tous les téléphones Android. ${estAndroid() ? 'Ce bouton y ouvre le carnet' : 'Copiez le lien et collez-le dans la barre d’adresse de Chrome'} ; suivez ensuite les gestes « Avec Chrome ».</p>
  <div class="rangee">${estAndroid() ? `<a class="bouton secondaire" href="${ech(lienVersChrome())}">Ouvrir dans Chrome</a>` : ''}<button class="bouton neutre" type="button" data-action="copier-adresse-carnet">Copier le lien</button></div>
  <textarea class="lien-a-copier" readonly rows="2" aria-label="Lien du carnet">${ech(adresseCarnet())}</textarea>`;

function blocAndroid({ bouton, surAndroid }) {
  const nav = surAndroid ? navigateurAndroid() : '';
  // Les gestes du navigateur de la personne d'abord ; sans le savoir (page lue ailleurs), Chrome puis Samsung Internet.
  const gestes = nav === 'samsung' ? [gestesSamsung(), gestesChrome()]
    : nav === 'firefox' ? [gestesFirefox(), gestesChrome()]
    : nav === 'chrome' ? [gestesChrome(), gestesSamsung()]
    : [gestesChrome(), gestesSamsung()];
  return `<div class="bloc-installation" data-cas="android">
    <h3>Android (Samsung, Xiaomi, Pixel…)</h3>
    ${NOM_NAVIGATEUR[nav] ? `<p>Vous utilisez <b>${NOM_NAVIGATEUR[nav]}</b>.</p>` : surAndroid ? '<p>Votre navigateur n’est pas l’un des plus courants : le plus simple est d’ouvrir le carnet dans Chrome (bouton plus bas).</p>' : ''}
    ${bouton ? '<button class="bouton large" type="button" data-action="installer-carnet">Installer le carnet</button><p class="discret">Le téléphone demande de confirmer : touchez « Installer ». Si le bouton ne fait rien, suivez les gestes ci-dessous.</p>' : ''}
    ${gestes.join('')}
    ${nav === 'chrome' ? '' : versChrome()}
  </div>`;
}

// Version 51 : un iPhone a ouvert la page sans pouvoir l'installer (2 décembre). Un lien touché dans une appli peut
// s'ouvrir dans une fenêtre intégrée à l'appli, dont le menu Partager n'a pas « Sur l'écran d'accueil ».
// Version 53 : la testeuse iPhone, peu à l'aise avec le téléphone, n'a toujours pas réussi : trop de texte, des
// liens à copier, et des blocs Android et Facebook en dessous. Sur iPhone, la page ne montre plus que ce bloc :
// trois gestes, chacun avec le dessin du bouton à toucher, et une adresse courte à taper si rien ne marche.
// Apple ne permet à aucune page de s'installer elle-même : ces gestes sont le seul chemin, hors App Store.
const geste = (icone, texte) => `<li><span class="geste-icone" aria-hidden="true">${ic(icone, 26)}</span><span>${texte}</span></li>`;

function blocIphone() {
  const adresse = adresseCarnet().replace(/^https:\/\//, '').replace(/\/$/, '');
  return `<div class="bloc-installation" data-cas="iphone">
    <h3>Sur iPhone : 3 gestes</h3>
    <ol class="gestes-iphone">
      ${geste('partager', 'Touchez le bouton <b>Partager</b> : un carré avec une flèche vers le haut, en bas de l’écran. <span class="discret">Vous ne le voyez pas ? Touchez d’abord les trois points <b>•••</b> en bas à droite.</span>')}
      ${geste('ajouterEcran', 'Faites glisser la liste vers le haut et touchez <b>« Sur l’écran d’accueil »</b>.')}
      ${geste('coche', 'Touchez <b>« Ajouter »</b>. L’icône du carnet apparaît avec vos applis.')}
    </ol>
    <div class="si-bloque">
      <p><b>« Sur l’écran d’accueil » n’apparaît pas ?</b> La page est ouverte dans une autre appli (WhatsApp, Messenger, Facebook, mails…). Cherchez la <b>boussole</b> ou <b>« Ouvrir dans Safari »</b> et touchez-la, puis recommencez.</p>
      <p>Sinon, ouvrez l’appli <b>Safari</b> (la boussole bleue), touchez la barre en haut ou en bas, et tapez :</p>
      <p class="adresse-a-taper">${ech(adresse)}</p>
      <p class="discret">Le plus simple, si quelqu’un vous montre le code QR du carnet : visez-le avec l’appareil photo de l’iPhone et touchez le lien jaune ; la page s’ouvre directement dans Safari.</p>
    </div>
    <p class="discret">Une fois ajouté, ouvrez toujours le carnet par son icône : sinon Safari peut l’effacer après quelques jours sans l’ouvrir.</p>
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
  const android = blocAndroid({ bouton: cas === 'android' && peutProposer(), surAndroid: estAndroid() && cas !== 'integre' });
  // Version 53 : sur iPhone, rien d'autre que les gestes de l'iPhone (les blocs Android et Facebook embrouillaient).
  if (iphone) blocs.push(blocIphone());
  else if (estAndroid()) blocs.push(android, ...(tout ? [blocIphone()] : []));
  else blocs.push(android, blocIphone());
  if (tout && cas !== 'integre' && !iphone) blocs.push(blocIntegre({ appli: 'Facebook ou Messenger', iphone }));
  if (cas !== 'installe') blocs.push(blocApres);
  // Les guillemets français ne restent jamais seuls en bout de ligne.
  return blocs.join('').replace(/ \?/g, ' ?').replace(/« /g, '« ').replace(/ »/g, ' »');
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
