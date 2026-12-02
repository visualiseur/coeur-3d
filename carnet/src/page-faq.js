// La page faq.html (version 35) : les questions que poseront les testeurs de l'appel à l'essai.
// Chaque réponse dit ce que fait le carnet, et ce qu'il ne fait pas. Rien n'y est promis qui n'ait été vérifié ;
// ce qui dépend du téléphone est dit comme tel.

import { ic, ech, VERSION_APPLI, blocAvis } from './affichage.js';
import { AVERTISSEMENT } from './installation.js';

const QUESTIONS = [
  { theme: 'Installer', q: 'Comment installer le carnet sur mon téléphone ?',
    r: 'Suivez la <a href="./installer.html">page d’installation</a> : elle montre d’abord les gestes pour votre téléphone. Le carnet n’est pas (encore) dans le Play Store ni l’App Store : on l’installe depuis son lien.' },
  { theme: 'Installer', q: 'Je ne trouve pas les trois points pour installer.',
    r: 'Sur un Samsung, le navigateur est souvent Samsung Internet : son menu, ce sont trois traits (≡), en bas à droite, puis « Ajouter la page à » et « Écran d’accueil ». Sinon, la page d’installation a un bouton « Ouvrir dans Chrome ».' },
  { theme: 'Installer', q: 'J’ai touché le lien dans Facebook ou Messenger et rien ne s’installe.',
    r: 'Le lien s’est ouvert dans le navigateur de Facebook, où l’on ne peut pas installer d’appli. Touchez les trois points, puis « Ouvrir dans Chrome » (ou « Ouvrir dans Safari » sur iPhone), ou copiez le lien et collez-le dans Chrome ou Safari.' },
  { theme: 'Installer', q: 'Sur iPhone, je ne trouve pas « Sur l’écran d’accueil ».',
    r: 'La page n’est sans doute pas ouverte dans l’appli Safari elle-même : un lien touché dans WhatsApp, Messenger ou les mails s’ouvre souvent dans une fenêtre de cette appli, où l’on ne peut pas installer. Touchez la petite boussole en bas à droite, ou les trois points puis « Ouvrir dans Safari ». Sinon, copiez le lien et collez-le dans Safari. Dans Safari : bouton Partager (sur les iPhone récents, dans le menu des trois points en bas à droite), puis « Sur l’écran d’accueil » et « Ajouter ».' },
  { theme: 'Installer', q: 'Faut-il internet ?',
    r: 'Pour la première ouverture, oui. Ensuite, le carnet fonctionne sans connexion. Il se met à jour tout seul quand le téléphone est connecté.' },

  { theme: 'Mes données', q: 'Où vont mes données ? Qui peut les voir ?',
    r: 'Nulle part : tout reste sur votre téléphone. Il n’y a ni compte, ni serveur, ni publicité, ni mesure de ce que vous faites. Personne, pas même la personne qui a fait le carnet, ne voit ce que vous y notez.' },
  { theme: 'Mes données', q: 'Je change de téléphone. Comment garder mon carnet ?',
    r: 'Sur l’ancien téléphone : trois points en haut à droite, puis « Envoyer une sauvegarde » (ou « Enregistrer une sauvegarde »). Gardez ce fichier (dans vos mails, par exemple). Sur le nouveau téléphone : installez le carnet, puis trois points, « Reprendre une sauvegarde », et choisissez le fichier.' },
  { theme: 'Mes données', q: 'J’ai perdu mon téléphone (ou il a été vidé). Mon carnet est-il perdu ?',
    r: 'Oui, sauf si vous avez une sauvegarde : c’est la contrepartie d’un carnet qui n’envoie rien nulle part. Faites une sauvegarde de temps en temps ; le carnet vous le rappelle.' },
  { theme: 'Mes données', q: 'Sur iPhone, mon carnet peut-il s’effacer tout seul ?',
    r: 'Safari peut effacer les données d’un site qui n’est pas sur l’écran d’accueil après quelques jours sans l’ouvrir. Ajoutez le carnet à l’écran d’accueil et ouvrez-le toujours par son icône. Et gardez une sauvegarde.' },
  { theme: 'Mes données', q: 'Comment tout effacer ?',
    r: 'Trois points en haut à droite, puis « Tout effacer », tout en bas. Puis, si vous le souhaitez, supprimez l’icône comme une autre appli.' },
  { theme: 'Mes données', q: 'Plusieurs personnes peuvent-elles utiliser le même téléphone ?',
    r: 'Non : il y a un seul carnet par téléphone.' },

  { theme: 'Ce que fait le carnet', q: 'Le carnet peut-il me dire si mon poids est inquiétant ?',
    r: 'Non, et c’est voulu. Le carnet montre ce que vous notez et ce que vos soignants ont écrit, mot pour mot. Il ne compare rien, ne calcule aucun seuil et ne donne aucune alerte : c’est vous et vos soignants qui jugez. Si une consigne de votre médecin parle de kilos en quelques jours, elle est affichée telle quelle.' },
  { theme: 'Ce que fait le carnet', q: 'Le carnet me rappelle-t-il de prendre mes médicaments ?',
    r: 'Non : il ne sonne pas. Les cases à cocher sont un aide-mémoire. Pour une alarme, utilisez le réveil ou l’agenda de votre téléphone. Un carnet qui sonne demanderait une vraie application à installer depuis le Play Store : dites-nous dans le questionnaire si vous en auriez besoin.' },
  { theme: 'Ce que fait le carnet', q: 'Le carnet peut-il m’aider dans mes démarches (MDPH, arrêt de travail, ALD…) ?',
    r: 'Oui, pour s’y retrouver : dans « Mes démarches », vous notez vos dossiers en cours et une date à surveiller ; vous trouvez les contacts de votre département (MDPH, Assurance Maladie, retraite), des fiches qui résument les pages officielles de Service-Public.gouv.fr, et les liens vers les formulaires officiels. Le carnet ne dit pas à quoi vous avez droit : une assistante sociale peut vous aider.' },
  { theme: 'Ce que fait le carnet', q: 'Mon médecin voit-il mon carnet ?',
    r: 'Seulement si vous lui montrez votre téléphone. Il peut aussi remplir votre fiche sur son ordinateur (page « Espace soignant ») et vous l’envoyer par un QR code : le carnet vous montre tout avant de l’ajouter.' },
  { theme: 'Ce que fait le carnet', q: 'Comment apprendre à m’en servir ?',
    r: 'Sur l’accueil (ou trois points, puis « Visite guidée du carnet ») : la visite montre chaque écran et chaque bouton, sur un carnet d’exemple. Rien n’est enregistré pendant la visite.' },
  { theme: 'Ce que fait le carnet', q: 'Est-ce un dispositif médical ?',
    r: 'Non. C’est une version d’essai, qui remplace un carnet papier. Elle ne donne ni conseil ni alerte et ne remplace pas l’avis de vos soignants. En cas de doute, appelez votre médecin ou le 15.' },
  { theme: 'Ce que fait le carnet', q: 'Est-ce payant ?',
    r: 'Non : gratuit, sans publicité, sans compte.' },
];

function rendre() {
  const themes = [...new Set(QUESTIONS.map((x) => x.theme))];
  document.getElementById('app').innerHTML = `
    <header class="barre"><a class="retour" href="./">${ic('retour', 22)} Carnet</a></header>
    <main class="page">
      <h1 class="titre-page">Questions fréquentes</h1>
      <p class="sous-titre">Touchez une question pour lire la réponse.</p>
      ${themes.map((t) => `<section class="carte">
        <div class="carte-tete"><h2>${ech(t)}</h2></div>
        ${QUESTIONS.filter((x) => x.theme === t).map((x) => `<details class="question-faq"><summary>${ech(x.q)}</summary><p>${x.r}</p></details>`).join('')}
      </section>`).join('')}
      <section class="carte">
        <div class="carte-tete"><h2>Une autre question, un avis ?</h2></div>
        ${blocAvis()}
      </section>
      <p class="avertissement-essai">${ic('alerte', 18)}<span>${ech(AVERTISSEMENT)}</span></p>
      <p class="mention">Mon carnet cœur · version d’essai ${VERSION_APPLI}</p>
    </main>`;
}

rendre();
