// La page installer.html (version 33) : ce qu'est le carnet, l'avertissement, et comment l'installer.
// C'est le lien à mettre dans les messages de l'appel à l'essai.

import { ic, VERSION_APPLI } from './affichage.js';
import { situation, explicationsInstallation, proposer, quandInstallationChange, copierAdresseCarnet, TEXTE_COPIE_IMPOSSIBLE, AVERTISSEMENT } from './installation.js';

function rendre() {
  const installe = situation() === 'installe';
  document.getElementById('app').innerHTML = `
    <header class="barre"><div class="marque"><img class="logo" src="./icone.svg" alt="">Mon carnet cœur</div></header>
    <main class="page">
      <h1 class="titre-page">Installer le carnet</h1>
      <p class="sous-titre">Un carnet de suivi sur téléphone, pour le retour à la maison après une hospitalisation ou une rééducation cardiaque : votre poids et sa courbe, vos médicaments à cocher, ce que vous buvez, le sel des aliments, vos séances, vos rendez-vous, votre fiche de sortie, et le suivi de vos démarches (MDPH, arrêt de travail, ALD…) avec les contacts de votre département.</p>
      <section class="carte">
        <p><b>Rien n’est envoyé nulle part :</b> tout reste sur votre téléphone. Pas de compte à créer.</p>
        <p class="avertissement-essai" style="margin-top:12px">${ic('alerte', 18)}<span>${AVERTISSEMENT}</span></p>
      </section>
      <section class="carte">
        <div class="carte-tete"><span class="pastille primaire">${ic('telephone')}</span><h2>${installe ? 'C’est installé' : 'Comment l’installer'}</h2></div>
        <div class="bloc">${explicationsInstallation({ tout: true })}</div>
      </section>
      <a class="bouton large" href="./">Ouvrir le carnet</a>
      <p class="discret" style="margin-top:10px;text-align:center">Au premier lancement, « Visite guidée du carnet » montre chaque écran pas à pas.</p>
      <a class="bouton secondaire large" style="margin-top:12px" href="./faq.html">Questions fréquentes</a>
      <p class="mention">Mon carnet cœur · version d’essai ${VERSION_APPLI}</p>
    </main>`;
}

document.addEventListener('click', async (evenement) => {
  const cible = evenement.target.closest('[data-action]');
  if (!cible) return;
  if (cible.dataset.action === 'installer-carnet') { await proposer(); rendre(); }
  else if (cible.dataset.action === 'copier-adresse-carnet') cible.textContent = (await copierAdresseCarnet()) ? 'Lien copié' : TEXTE_COPIE_IMPOSSIBLE;
});

quandInstallationChange(rendre);
rendre();

// Même mode hors ligne que le carnet : le téléphone peut alors proposer l'installation dès cette page.
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.error('Mode hors ligne indisponible', e));
}
