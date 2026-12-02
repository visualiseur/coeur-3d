// Données du carnet : fonctions pures, sans écran ni stockage, pour pouvoir les tester.
// Règles tenues ici (2_Projet-outil/03 et 06) :
//  - une consigne ne s'écrase jamais : chaque écriture ajoute une version, l'ancienne reste ;
//  - chaque enregistrement porte sa date de saisie, distincte de la date de la mesure ;
//  - le schéma porte un numéro de version ;
//  - rien n'est calculé ni jugé : on range ce qui a été écrit.

import { CHAMPS, MOMENTS } from './modele.js';
import { estDateIso, ajouterJours, lundiDe, numeroJour } from './dates.js';

export const SCHEMA = 1;
export const FORMAT = 'carnet-coeur';

export function etatVide() {
  return { schema: SCHEMA, exemple: false, consignes: {}, medicaments: [], prises: {}, poids: [], rendezVous: [], suivi: {}, boissons: {}, reception: null, fichesRecues: [], mesEaux: [], eauChoisie: '', seances: [], medecins: [], tabac: { actif: false, jours: {} }, documents: [], selNote: {}, demarches: [], contactsDemarches: [], departement: '', situations: [] };
}

const texte = (v) => (typeof v === 'string' ? v.trim() : '');
const dateOuVide = (v) => (estDateIso(v) ? v : '');
let compteur = 0;
const nouvelId = (prefixe, maintenant) => `${prefixe}-${Date.parse(maintenant) || 0}-${(compteur += 1)}`;

// ---------- Consignes de la fiche ----------

/** Ajoute une version à une consigne. L'ancienne version est conservée. */
export function ecrireConsigne(etat, id, saisie, maintenant) {
  if (!CHAMPS.has(id)) throw new Error(`Champ inconnu de la fiche : ${id}`);
  if (CHAMPS.get(id).retire) throw new Error(`Ce champ a été retiré de la fiche : ${CHAMPS.get(id).libelle}`);
  const valeur = texte(saisie.valeur);
  if (!valeur) throw new Error('La valeur est vide.');
  const version = {
    valeur,
    auteur: texte(saisie.auteur),
    date: dateOuVide(saisie.date),
    reevaluerLe: dateOuVide(saisie.reevaluerLe),
    saisiLe: maintenant,
  };
  const versions = [...(etat.consignes[id] ?? []), version];
  return { ...etat, consignes: { ...etat.consignes, [id]: versions } };
}

// ---------- Mes médecins (version 17) ----------

/** Un soignant que la personne enregistre une fois, pour le choisir ensuite au lieu de retaper son nom. */
export function ajouterMedecin(etat, { nom, fonction }, maintenant) {
  const n = texte(nom);
  if (!n) throw new Error('Donnez le nom du médecin.');
  const medecin = { id: nouvelId('medecin', maintenant), nom: n.slice(0, 80), fonction: texte(fonction).slice(0, 80), saisiLe: maintenant };
  return { ...etat, medecins: [...(etat.medecins ?? []), medecin] };
}

export const retirerMedecin = (etat, id) => ({ ...etat, medecins: (etat.medecins ?? []).filter((m) => m.id !== id) });

/** « Dr Martin, cardiologue » : ce qui est écrit dans « Écrit par ». */
export const signatureMedecin = (m) => (m ? [m.nom, m.fonction].filter(Boolean).join(', ') : '');

export const medecinParId = (etat, id) => (etat.medecins ?? []).find((m) => m.id === id) ?? null;

/**
 * Range d'un coup une fiche remplie en entier : chaque champ nouveau ou modifié devient une nouvelle version,
 * signée et datée ; un champ identique à ce qui est déjà écrit, ou laissé vide, ne change rien.
 * consignes : { idDuChamp: valeur }.
 * medicaments (version 17) : [{ id, nom, dose, moments, aQuoiCaSert, arreter }] ; avec id, un médicament du carnet
 * (modifié s'il a changé, arrêté si arreter) ; sans id, un médicament à ajouter ; une ligne vide est ignorée.
 * Renvoie { etat, ecrits, medicaments } : les champs écrits, et [{ nom, type: 'nouveau' | 'change' | 'arret' }].
 */
export function remplirFiche(etat, { auteur, date, consignes, medicaments = [] }, maintenant) {
  if (date && !estDateIso(date)) throw new Error('La date de la fiche est invalide.');
  let e = etat;
  const ecrits = [];
  for (const [id, brut] of Object.entries(consignes ?? {})) {
    if (!CHAMPS.has(id) || CHAMPS.get(id).retire) continue;
    const valeur = texte(brut);
    if (!valeur || valeur === consigneCourante(e, id)?.valeur) continue;
    const simple = CHAMPS.get(id).simple;
    e = ecrireConsigne(e, id, simple ? { valeur } : { valeur, auteur, date }, maintenant);
    ecrits.push(id);
  }
  const meds = [];
  const enCours = medicamentsEnCours(e);
  for (const ligne of medicaments) {
    const nom = texte(ligne.nom);
    const actuel = ligne.id ? enCours.find((m) => m.id === ligne.id) : null;
    if (ligne.id) {
      if (!actuel) continue; // arrêté ou retiré ailleurs entre-temps
      if (ligne.arreter) { e = arreterMedicament(e, actuel.id, date || maintenant.slice(0, 10)); meds.push({ nom: actuel.nom, type: 'arret' }); continue; }
      const nouveau = { nom: nom || actuel.nom, dose: texte(ligne.dose), moments: lireMedicament({ nom: 'x', moments: ligne.moments }).moments, aQuoiCaSert: texte(ligne.aQuoiCaSert) };
      const avant = { nom: actuel.nom, dose: actuel.dose, moments: actuel.moments, aQuoiCaSert: actuel.aQuoiCaSert };
      if (JSON.stringify(nouveau) === JSON.stringify(avant)) continue;
      e = modifierMedicament(e, actuel.id, { ...nouveau, ecritPar: auteur }, maintenant);
      meds.push({ nom: nouveau.nom, type: 'change' });
    } else {
      const remplie = nom || texte(ligne.dose) || texte(ligne.aQuoiCaSert) || MOMENTS.some((m) => ligne.moments?.[m.id]);
      if (!remplie) continue;
      if (!nom) throw new Error('Une ligne de médicament n’a pas de nom.');
      // Version 19 : un même médicament peut avoir deux lignes à deux dosages (Bisoprolol 1,25 mg le matin, 2,5 mg le soir).
      // Seule une ligne au même nom ET au même dosage est un doublon.
      if (medicamentsEnCours(e).some((m) => nomCompare(m.nom) === nomCompare(nom) && doseComparee(m.dose) === doseComparee(ligne.dose))) {
        throw new Error(`${nom}${texte(ligne.dose) ? ` ${texte(ligne.dose)}` : ''} est déjà dans votre liste de médicaments, au même dosage : changez plutôt sa ligne.`);
      }
      e = ajouterMedicament(e, { nom, dose: ligne.dose, moments: ligne.moments, aQuoiCaSert: ligne.aQuoiCaSert, ecritPar: auteur }, maintenant);
      meds.push({ nom, type: 'nouveau' });
    }
  }
  if (!ecrits.length && !meds.length) throw new Error('Rien de nouveau à enregistrer : tout ce qui est rempli est déjà dans le carnet.');
  return { etat: e, ecrits, medicaments: meds };
}

/** La dernière version écrite, ou null si le champ n'a jamais été renseigné. */
export function consigneCourante(etat, id) {
  const versions = etat.consignes[id];
  return versions && versions.length ? versions[versions.length - 1] : null;
}

/** Les versions précédentes, de la plus récente à la plus ancienne. */
export function historiqueConsigne(etat, id) {
  return (etat.consignes[id] ?? []).slice(0, -1).reverse();
}

/** Un fait, pas un jugement : la date de réévaluation écrite est-elle atteinte ? */
export function estAReevaluer(version, aujourdhui) {
  return Boolean(version && version.reevaluerLe && version.reevaluerLe <= aujourdhui);
}

/** Les consignes dont la date de réévaluation est atteinte : [{ id, version }]. */
export function consignesAReevaluer(etat, aujourdhui) {
  return Object.keys(etat.consignes)
    .map((id) => ({ id, version: consigneCourante(etat, id) }))
    .filter((c) => CHAMPS.has(c.id) && !CHAMPS.get(c.id).retire && estAReevaluer(c.version, aujourdhui));
}

// ---------- Poids ----------

/**
 * « 78,4 », « 78.4 », et ce que donne une dictée : « 78,4 kg », « 78 virgule 4 kilos » → 78.4.
 * null si ce n'est pas un nombre plausible pour une balance. Dans le doute, on refuse : on ne devine pas.
 */
export function lireKg(saisie) {
  const propre = String(saisie ?? '').toLowerCase()
    .replace(/kilogrammes?|kilos?|kgs?/g, ' ')
    .replace(/virgule|point|,/g, '.')
    .replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  const n = Number(propre);
  if (!Number.isFinite(n) || n < 20 || n > 400) return null;
  return Math.round(n * 10) / 10;
}

/** Note une pesée. Une seule pesée par jour : en noter une autre le même jour la corrige. */
export function noterPoids(etat, { date, kg }, maintenant) {
  if (!estDateIso(date)) throw new Error('La date de la pesée est invalide.');
  const valeur = lireKg(kg);
  if (valeur === null) throw new Error('Le poids n’est pas un nombre lisible (exemple : 78,4).');
  const poids = [...etat.poids.filter((p) => p.date !== date), { date, kg: valeur, saisiLe: maintenant }]
    .sort((a, b) => a.date.localeCompare(b.date));
  return { ...etat, poids };
}

export function retirerPoids(etat, date) {
  return { ...etat, poids: etat.poids.filter((p) => p.date !== date) };
}

// ---------- Médicaments ----------

export const medicamentsEnCours = (etat) => etat.medicaments.filter((m) => !m.arreteLe);

function lireMedicament(saisie) {
  const nom = texte(saisie.nom);
  if (!nom) throw new Error('Le nom du médicament est vide.');
  const moments = {};
  for (const m of MOMENTS) moments[m.id] = Boolean(saisie.moments && saisie.moments[m.id]);
  return { nom, dose: texte(saisie.dose), moments, aQuoiCaSert: texte(saisie.aQuoiCaSert), ecritPar: texte(saisie.ecritPar) };
}

export function ajouterMedicament(etat, saisie, maintenant) {
  const medicament = { id: nouvelId('med', maintenant), ...lireMedicament(saisie), saisiLe: maintenant, arreteLe: '', historique: [] };
  return { ...etat, medicaments: [...etat.medicaments, medicament] };
}

const versionDuMedicament = (m) => ({ nom: m.nom, dose: m.dose, moments: { ...m.moments }, aQuoiCaSert: m.aQuoiCaSert, ecritPar: m.ecritPar, saisiLe: m.saisiLe });
const memeContenu = (a, b) => JSON.stringify([a.nom, a.dose, a.moments, a.aQuoiCaSert, a.ecritPar]) === JSON.stringify([b.nom, b.dose, b.moments, b.aQuoiCaSert, b.ecritPar]);

/** Modifie un médicament. Comme pour les consignes, l'ancienne version est gardée dans son historique. */
export function modifierMedicament(etat, id, saisie, maintenant) {
  const nouveau = lireMedicament(saisie);
  return {
    ...etat,
    medicaments: etat.medicaments.map((m) => {
      if (m.id !== id || memeContenu(m, nouveau)) return m;
      return { ...m, ...nouveau, saisiLe: maintenant, historique: [...(m.historique ?? []), versionDuMedicament(m)] };
    }),
  };
}

/** La version d'avant la dernière modification, ou null. */
export const versionPrecedente = (m) => (m.historique?.length ? m.historique[m.historique.length - 1] : null);

/** Pour comparer deux noms écrits différemment : « Furosémide  40 » et « furosemide 40 » sont le même. */
export const nomCompare = (nom) => texte(nom).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ');
/** Mêmes moments de prise, quel que soit le nombre de moments connus de chaque côté (version 30 : cinq au lieu de trois). */
const memesMoments = (a, b) => MOMENTS.every((m) => Boolean(a?.[m.id]) === Boolean(b?.[m.id]));
const doseComparee = (dose) => texte(dose).toLowerCase().replace(/\s+/g, '').replace(',', '.');

/**
 * La ligne du carnet qui correspond à un médicament transmis. Version 19 : un même médicament peut avoir
 * plusieurs lignes (deux dosages). Parmi les lignes au même nom pas encore citées : celle au même dosage,
 * sinon celle aux mêmes moments, sinon la seule s'il n'y en a qu'une. S'il en reste plusieurs, aucune n'est
 * choisie au hasard : le médicament transmis apparaît comme nouveau.
 */
function ligneDuCarnet(enCours, recu, cites) {
  const memeNom = enCours.filter((m) => !cites.has(m.id) && nomCompare(m.nom) === nomCompare(recu.nom));
  return memeNom.find((m) => doseComparee(m.dose) === doseComparee(recu.dose))
    ?? memeNom.find((m) => memesMoments(m.moments, recu.moments))
    ?? (memeNom.length === 1 ? memeNom[0] : null);
}

/**
 * Ce que des médicaments transmis par un soignant changeraient dans le carnet, sans rien changer.
 * Un médicament est reconnu par son nom, écrit pareil (majuscules, accents et espaces ignorés) ; rien n'est deviné :
 * un même produit sous un autre nom (marque et générique) apparaît comme nouveau.
 * Renvoie { lignes: [{ type, recu, actuel }], restent: [médicaments du carnet non cités] }.
 * type : 'nouveau', 'change', 'inchange', 'arret', 'arret-introuvable'.
 */
export function comparerMedicaments(etat, recus) {
  const enCours = medicamentsEnCours(etat);
  const cites = new Set();
  const lignes = recus.map((recu) => {
    const actuel = ligneDuCarnet(enCours, recu, cites);
    if (actuel) cites.add(actuel.id);
    if (recu.arreter) return { type: actuel ? 'arret' : 'arret-introuvable', recu, actuel };
    if (!actuel) return { type: 'nouveau', recu, actuel };
    const change = doseComparee(recu.dose) !== doseComparee(actuel.dose)
      || !memesMoments(recu.moments, actuel.moments)
      || (recu.aQuoiCaSert && recu.aQuoiCaSert !== actuel.aQuoiCaSert);
    return { type: change ? 'change' : 'inchange', recu, actuel };
  });
  return { lignes, restent: enCours.filter((m) => !cites.has(m.id)) };
}

/** Un médicament arrêté sort de la liste du jour, mais ses prises passées restent. */
export function arreterMedicament(etat, id, date) {
  return { ...etat, medicaments: etat.medicaments.map((m) => (m.id === id ? { ...m, arreteLe: date } : m)) };
}


/** Coche ou décoche une prise. */
export function basculerPrise(etat, date, idMedicament, moment, maintenant) {
  const cle = `${idMedicament}|${moment}`;
  const duJour = { ...(etat.prises[date] ?? {}) };
  if (duJour[cle]) delete duJour[cle];
  else duJour[cle] = maintenant;
  return { ...etat, prises: { ...etat.prises, [date]: duJour } };
}

/**
 * Coche d'un coup les médicaments en cours prévus à ce moment (« Tout le matin est pris »).
 * Une prise déjà cochée garde son heure ; rien n'est décoché ; chaque case reste décochable ensuite.
 */
export function cocherMoment(etat, date, moment, maintenant) {
  const duJour = { ...(etat.prises[date] ?? {}) };
  for (const m of medicamentsEnCours(etat)) {
    const cle = `${m.id}|${moment}`;
    if (m.moments?.[moment] && !duJour[cle]) duJour[cle] = maintenant;
  }
  return { ...etat, prises: { ...etat.prises, [date]: duJour } };
}

export const estPris = (etat, date, idMedicament, moment) => Boolean(etat.prises[date]?.[`${idMedicament}|${moment}`]);

// ---------- Alimentation : aide-mémoire à cocher ----------

/**
 * Note combien de cases sont cochées pour un repère, un jour (« 2026-11-25 ») ou une semaine (« S2026-11-23 », son lundi).
 * C'est un simple compte tenu par la personne : l'application n'en tire aucun jugement.
 */
export function reglerSuivi(etat, periode, id, nombre) {
  const n = Math.max(0, Math.min(20, Math.round(Number(nombre) || 0)));
  const dePeriode = { ...(etat.suivi[periode] ?? {}) };
  if (n) dePeriode[id] = n; else delete dePeriode[id];
  return { ...etat, suivi: { ...etat.suivi, [periode]: dePeriode } };
}

export const suiviDe = (etat, periode, id) => etat.suivi[periode]?.[id] ?? 0;

/**
 * La limite de sel écrite sur la fiche, en grammes par jour.
 * null si rien n'est écrit ou si la valeur n'est pas lisible : le carnet ne choisit pas de limite.
 */
export function limiteSelG(etat) {
  const v = consigneCourante(etat, 'sel_limite');
  if (!v) return null;
  const propre = v.valeur.toLowerCase().replace(/grammes?|g\b/g, ' ').replace(',', '.').replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  const g = Number(propre);
  return g < 0.5 || g > 15 ? null : g;
}

/** Ce qu'une quantité de sel représente par rapport à la limite écrite, en pourcentage arrondi. */
export function partDeLaLimite(selG, limiteG) {
  if (selG === null || limiteG === null || !(limiteG > 0)) return null;
  return Math.round((selG / limiteG) * 100);
}

/** Combien de grammes d'un aliment apportent 1 g de sel, d'après sa teneur pour 100 g. null si elle est nulle. */
export function grammesPourUnGrammeDeSel(selPour100g) {
  return selPour100g > 0 ? 100 / selPour100g : null;
}

/** Étiquette : le sodium (en mg) converti en sel (en g). Sel = sodium × 2,5. */
export function selDepuisSodium(sodiumMg) {
  const mg = Number(String(sodiumMg ?? '').replace(',', '.').replace(/\s+/g, ''));
  if (!Number.isFinite(mg) || mg < 0 || String(sodiumMg ?? '').trim() === '') return null;
  return Math.round(mg * 2.5) / 1000;
}

/** Étiquette : le sel d'une portion, à partir du sel pour 100 g et du poids de la portion. */
export function selDeLaPortion(selPour100g, portionG) {
  const lire = (v) => (String(v ?? '').trim() === '' ? NaN : Number(String(v).replace(',', '.').replace(/\s+/g, '')));
  const sel = lire(selPour100g), portion = lire(portionG);
  if (!Number.isFinite(sel) || !Number.isFinite(portion) || sel < 0 || portion < 0) return null;
  return Math.round(sel * portion * 10) / 1000;
}

// ---------- Boissons : la bouteille du jour ----------

/**
 * La limite de liquide par jour, en millilitres. Le champ est en litres (« 1,5 »).
 * Un nombre entre 200 et 6000 est lu comme des millilitres (« 1500 ») : personne n'est limité à 1500 litres.
 * null si rien n'est écrit ou si la valeur n'est pas lisible : le carnet ne choisit pas de limite.
 */
export function limiteBoissonsMl(etat) {
  const v = consigneCourante(etat, 'boissons_limite');
  if (!v) return null;
  const propre = v.valeur.toLowerCase().replace(/millilitres?|litres?|ml\b|l\b/g, ' ').replace(',', '.').replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  const n = Number(propre);
  if (n >= 0.2 && n <= 6) return Math.round(n * 1000);
  if (n >= 200 && n <= 6000) return Math.round(n);
  return null;
}

/**
 * Note une boisson (en mL) pour un jour.
 * eau (facultatif) : { code, nom, sodiumMgL } de l'eau bue, recopiée dans la boisson au moment où elle est notée :
 * si la liste des eaux change plus tard, le sel des jours passés ne bouge pas.
 */
export function boire(etat, date, ml, maintenant, eau = null) {
  if (!estDateIso(date)) throw new Error('La date est invalide.');
  const quantite = Math.round(Number(String(ml ?? '').replace(',', '.').replace(/\s+/g, '')));
  if (!Number.isFinite(quantite) || quantite < 10 || quantite > 2000) throw new Error('Quantité illisible : entre 10 et 2000 mL (exemple : 200).');
  const boisson = { ml: quantite, saisiLe: maintenant };
  const lue = eau ? lireEau(eau) : null;
  if (lue) boisson.eau = lue;
  const duJour = [...(etat.boissons[date] ?? []), boisson];
  return { ...etat, boissons: { ...etat.boissons, [date]: duJour } };
}

/** Retire une boisson notée par erreur (par sa position dans la journée). */
export function retirerBoisson(etat, date, position) {
  const duJour = (etat.boissons[date] ?? []).filter((_, i) => i !== Number(position));
  return { ...etat, boissons: { ...etat.boissons, [date]: duJour } };
}

/** Remet la bouteille d'un jour à plein : toutes les boissons notées ce jour-là sont retirées. */
export function viderBoissons(etat, date) {
  const boissons = { ...etat.boissons };
  delete boissons[date];
  return { ...etat, boissons };
}

export const boissonsDuJour = (etat, date) => etat.boissons[date] ?? [];
export const totalBuMl = (etat, date) => boissonsDuJour(etat, date).reduce((somme, b) => somme + b.ml, 0);

// ---------- Le sel des eaux ----------

/** Sodium d'une étiquette d'eau, en mg par litre (« 1708 », « 11,6 »). null si ce n'est pas un nombre plausible. */
export function lireSodiumMgL(saisie) {
  const propre = String(saisie ?? '').toLowerCase().replace(/mg\s*\/\s*l|mg|par litre/g, ' ').replace(',', '.').replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  const n = Number(propre);
  return n > 5000 ? null : Math.round(n * 10) / 10;
}

function lireEau(eau) {
  const sodiumMgL = lireSodiumMgL(eau?.sodiumMgL);
  const nom = texte(eau?.nom);
  if (sodiumMgL === null || !nom) return null;
  return { code: texte(String(eau.code ?? '')), nom, sodiumMgL };
}

/** Sel (en g) apporté par un volume d'eau : sodium × 2,5, la règle de l'étiquetage. */
export function selDeLEau(ml, sodiumMgL) {
  if (!(ml > 0) || !(sodiumMgL >= 0)) return null;
  return Math.round(ml * sodiumMgL * 2.5 / 1000) / 1000;
}

/** Le sel d'une boisson notée, ou null si on n'a pas dit quelle eau c'était. */
export const selDeLaBoisson = (b) => (b.eau ? selDeLEau(b.ml, b.eau.sodiumMgL) : null);

/** Le sel apporté par les eaux notées un jour. Les autres boissons ne comptent pas : le carnet n'en sait rien. */
export function selDesEauxDuJour(etat, date) {
  const g = boissonsDuJour(etat, date).reduce((somme, b) => somme + (selDeLaBoisson(b) ?? 0), 0);
  return Math.round(g * 1000) / 1000;
}

// ---------- La salière du jour (version 40) ----------
// Ce que la personne note avoir mangé : un nom, le sel en grammes, la portion si elle vient de la liste.
// Le sel est recopié au moment où il est noté : si la table Ciqual change plus tard, les jours passés ne bougent pas.
// Le carnet additionne ce qui est noté, il ne juge rien : pas d'alerte, pas de couleur au-delà de la limite.

export const SEL_MAX_PAR_ALIMENT = 30; // g : au-delà, c'est une faute de frappe (100 g de sel pur = 100 g)

/** Le sel d'un aliment noté, en grammes (« 2,85 »). null si ce n'est pas un nombre plausible. */
export function lireSelG(saisie) {
  const propre = String(saisie ?? '').toLowerCase().replace(/grammes?|g\b/g, ' ').replace(',', '.').replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  const n = Number(propre);
  return n > 0 && n <= SEL_MAX_PAR_ALIMENT ? Math.round(n * 1000) / 1000 : null;
}

/** Note un aliment mangé dans la salière d'un jour. aliment : { nom, g, portionG?, code? }. */
export function noterSel(etat, date, aliment, maintenant) {
  if (!estDateIso(date)) throw new Error('La date est invalide.');
  const g = lireSelG(aliment?.g);
  if (g === null) throw new Error(`Quantité de sel illisible : entre 0,01 et ${SEL_MAX_PAR_ALIMENT} g (exemple : 0,8).`);
  const nom = texte(aliment?.nom).slice(0, 80) || 'Aliment';
  const note = { nom, g, saisiLe: maintenant };
  const portion = Math.round(Number(aliment?.portionG));
  if (Number.isFinite(portion) && portion > 0 && portion <= 5000) note.portionG = portion;
  if (texte(String(aliment?.code ?? ''))) note.code = texte(String(aliment.code));
  const duJour = [...((etat.selNote ?? {})[date] ?? []), note];
  return { ...etat, selNote: { ...(etat.selNote ?? {}), [date]: duJour } };
}

/** Retire un aliment noté par erreur (par sa position dans la journée). */
export function retirerSel(etat, date, position) {
  const selNote = { ...(etat.selNote ?? {}) };
  const duJour = (selNote[date] ?? []).filter((_, i) => i !== Number(position));
  if (duJour.length) selNote[date] = duJour; else delete selNote[date];
  return { ...etat, selNote };
}

export const selNoteDuJour = (etat, date) => (etat.selNote ?? {})[date] ?? [];
const arrondiSel = (g) => Math.round(g * 1000) / 1000;
/** Le sel des aliments notés un jour, en grammes. */
export const selDesAlimentsDuJour = (etat, date) => arrondiSel(selNoteDuJour(etat, date).reduce((somme, a) => somme + a.g, 0));
/** Tout le sel noté un jour : les aliments notés et les eaux bues dont on a dit le nom. */
export const selNoteTotalDuJour = (etat, date) => arrondiSel(selDesAlimentsDuJour(etat, date) + selDesEauxDuJour(etat, date));

/** Une eau recopiée de l'étiquette par la personne (une marque absente de la liste Ciqual). */
export function ajouterMonEau(etat, { nom, sodium }, maintenant) {
  const n = texte(nom);
  if (!n) throw new Error('Donnez le nom de l’eau.');
  const sodiumMgL = lireSodiumMgL(sodium);
  if (sodiumMgL === null) throw new Error('Sodium illisible : recopiez le nombre de l’étiquette, en mg par litre (exemple : 11,6).');
  const eau = { code: nouvelId('eau', maintenant), nom: n, sodiumMgL, saisiLe: maintenant };
  return { ...etat, mesEaux: [...(etat.mesEaux ?? []), eau], eauChoisie: eau.code };
}

export function retirerMonEau(etat, code) {
  return { ...etat, mesEaux: (etat.mesEaux ?? []).filter((e) => e.code !== code), eauChoisie: etat.eauChoisie === code ? '' : etat.eauChoisie };
}

/** L'eau que l'on boit d'habitude : les verres notés ensuite sont comptés avec elle. '' : boisson sans sel compté. */
export const choisirEau = (etat, code) => ({ ...etat, eauChoisie: texte(String(code ?? '')) });

// ---------- Activité physique : mes séances ----------

export const TYPES_SEANCE = ['Marche', 'Vélo', 'Séance au centre', 'Gymnastique douce', 'Autre'];
export const RAISONS_PAS_PU = ['Fatigue', 'Essoufflement', 'Douleur', 'Météo', 'Pas le temps', 'Pas envie', 'Autre'];

/**
 * Note une séance faite, ou une séance qu'on n'a pas pu faire. Plusieurs par jour sont possibles.
 * Rien n'est jugé : c'est un relevé, à montrer au médecin s'il le demande.
 */
export function noterSeance(etat, saisie, maintenant) {
  if (!estDateIso(saisie.date)) throw new Error('La date est invalide.');
  const fait = Boolean(saisie.fait);
  const seance = { id: nouvelId('seance', maintenant), date: saisie.date, fait, saisiLe: maintenant, note: texte(saisie.note) };
  if (fait) {
    seance.type = texte(saisie.type);
    const duree = texte(String(saisie.duree ?? ''));
    if (duree) {
      const n = Number(duree.replace(',', '.'));
      if (!Number.isFinite(n) || n < 1 || n > 600) throw new Error('Durée illisible : un nombre de minutes, par exemple 30.');
      seance.duree = Math.round(n);
    }
    seance.ressenti = texte(saisie.ressenti);
  } else {
    seance.raison = texte(saisie.raison);
  }
  const seances = [...(etat.seances ?? []), seance].sort((a, b) => a.date.localeCompare(b.date) || a.saisiLe.localeCompare(b.saisiLe));
  return { ...etat, seances };
}

export function retirerSeance(etat, id) {
  return { ...etat, seances: (etat.seances ?? []).filter((s) => s.id !== id) };
}

// ---------- Mes démarches (version 42) ----------
// Un carnet de suivi des dossiers administratifs : la personne note ce qu'elle a entamé, le carnet range et trie.
// Il ne dit jamais à quoi la personne a droit.

export const ETATS_DEMARCHE = [
  { id: 'a_faire', libelle: 'À faire', enCours: true },
  { id: 'envoyee', libelle: 'Envoyée', enCours: true },
  { id: 'attente', libelle: 'En attente de réponse', enCours: true },
  { id: 'recours', libelle: 'Recours en cours', enCours: true },
  { id: 'accordee', libelle: 'Accordée', enCours: false },
  { id: 'refusee', libelle: 'Refusée', enCours: false },
];
const ETAT_DEMARCHE = new Map(ETATS_DEMARCHE.map((e) => [e.id, e]));
export const libelleEtatDemarche = (id) => ETAT_DEMARCHE.get(id)?.libelle ?? id;
export const demarcheEnCours = (d) => ETAT_DEMARCHE.get(d.etat)?.enCours ?? true;

/** Les organismes proposés à la saisie (on peut en écrire un autre). */
export const ORGANISMES = ['MDPH', 'Assurance Maladie (CPAM)', 'Assurance retraite (Carsat)', 'CAF', 'France Travail', 'Employeur', 'Mutuelle', 'Mairie, CCAS', 'Assistante sociale'];

function lireDemarche(saisie) {
  const quoi = texte(saisie?.quoi).slice(0, 120);
  if (!quoi) throw new Error('Écrivez la démarche (exemple : Demande de carte mobilité inclusion).');
  const etat = ETAT_DEMARCHE.has(saisie?.etat) ? saisie.etat : 'a_faire';
  return {
    quoi, etat,
    organisme: texte(saisie?.organisme).slice(0, 80),
    envoyeLe: dateOuVide(saisie?.envoyeLe),
    numero: texte(saisie?.numero).slice(0, 60),
    surveillerLe: dateOuVide(saisie?.surveillerLe),
    notes: texte(saisie?.notes).slice(0, 1500),
    documentId: texte(saisie?.documentId).slice(0, 80),
  };
}

export function ajouterDemarche(etat, saisie, maintenant) {
  const d = { id: nouvelId('demarche', maintenant), ...lireDemarche(saisie), saisiLe: maintenant };
  return { ...etat, demarches: [...(etat.demarches ?? []), d] };
}

export function modifierDemarche(etat, id, saisie, maintenant) {
  if (!(etat.demarches ?? []).some((d) => d.id === id)) throw new Error('Cette démarche n’existe plus.');
  return { ...etat, demarches: etat.demarches.map((d) => (d.id === id ? { id, ...lireDemarche(saisie), saisiLe: d.saisiLe, modifieLe: maintenant } : d)) };
}

export const retirerDemarche = (etat, id) => ({ ...etat, demarches: (etat.demarches ?? []).filter((d) => d.id !== id) });
export const demarcheParId = (etat, id) => (etat.demarches ?? []).find((d) => d.id === id) ?? null;

/** Les démarches en cours qui ont une date à surveiller, la plus proche d'abord ; « passee » si la date est atteinte. */
export function demarchesASurveiller(etat, aujourdhui) {
  return (etat.demarches ?? []).filter((d) => demarcheEnCours(d) && d.surveillerLe)
    .sort((a, b) => a.surveillerLe.localeCompare(b.surveillerLe))
    .map((d) => ({ ...d, passee: d.surveillerLe <= aujourdhui }));
}

/** Toutes les démarches : en cours d'abord (date à surveiller, puis envoi, puis saisie), terminées ensuite. */
export function demarchesRangees(etat) {
  const cle = (d) => d.surveillerLe || d.envoyeLe || d.saisiLe;
  const tri = (a, b) => cle(a).localeCompare(cle(b));
  const toutes = etat.demarches ?? [];
  return { enCours: toutes.filter(demarcheEnCours).sort(tri), terminees: toutes.filter((d) => !demarcheEnCours(d)).sort((a, b) => tri(b, a)) };
}

/** Le département choisi pour les contacts : « 01 » à « 95 », « 2A », « 2B », « 971 » à « 976 ». '' pour aucun. */
export function choisirDepartement(etat, code) {
  const c = texte(code).toUpperCase();
  if (c && !/^(0[1-9]|[1-8]\d|9[0-5]|2A|2B|97[1-6])$/.test(c)) throw new Error('Département inconnu.');
  return { ...etat, departement: c };
}

/** Les situations choisies dans « Pistes selon ma situation » (version 43) : elles n'affichent que des fiches. */
export const SITUATIONS_DEMARCHES = ['arret', 'at', 'ald', 'invalidite', 'mdph', 'chomage', 'retraite'];
export function basculerSituation(etat, id) {
  if (!SITUATIONS_DEMARCHES.includes(id)) throw new Error('Situation inconnue.');
  const avant = etat.situations ?? [];
  return { ...etat, situations: avant.includes(id) ? avant.filter((s) => s !== id) : SITUATIONS_DEMARCHES.filter((s) => s === id || avant.includes(s)) };
}

/** Un contact noté par la personne : son assistante sociale, son conseiller… */
export function ajouterContactDemarche(etat, { nom, role, telephone, notes }, maintenant) {
  const n = texte(nom).slice(0, 80);
  if (!n) throw new Error('Donnez au moins un nom (exemple : Mme Dupont, assistante sociale).');
  const c = { id: nouvelId('contact', maintenant), nom: n, role: texte(role).slice(0, 80), telephone: texte(telephone).slice(0, 40), notes: texte(notes).slice(0, 500), saisiLe: maintenant };
  return { ...etat, contactsDemarches: [...(etat.contactsDemarches ?? []), c] };
}

export const retirerContactDemarche = (etat, id) => ({ ...etat, contactsDemarches: (etat.contactsDemarches ?? []).filter((c) => c.id !== id) });

// ---------- Coffre à documents (version 21) ----------
// Ici, la fiche de chaque document (nom, catégorie, date du document) ; le fichier lui-même est rangé à part sur
// l'appareil (documents.js). Le carnet ne lit pas le contenu : c'est la personne qui nomme et classe.

export const CATEGORIES_DOCUMENTS = ['Ordonnance', 'Prise de sang', 'Compte rendu', 'Imagerie', 'Courrier', 'Autre'];
export const TAILLE_MAX_DOCUMENT = 25 * 1024 * 1024;
const TYPES_DOCUMENT = /^(application\/pdf|image\/(jpeg|png|webp|gif|heic|heif))$/;

export const nouvelIdDocument = (maintenant) => nouvelId('doc', maintenant);

function lireDocument(d) {
  if (!estObjet(d) || !texte(d.id) || !texte(d.titre)) throw new Error('Un document est illisible.');
  const taille = Number(d.taille);
  return {
    id: d.id, titre: texte(d.titre).slice(0, 120),
    categorie: CATEGORIES_DOCUMENTS.includes(d.categorie) ? d.categorie : 'Autre',
    date: dateOuVide(d.date), type: texte(d.type), nomFichier: texte(d.nomFichier).slice(0, 200),
    taille: Number.isFinite(taille) && taille >= 0 ? Math.round(taille) : 0, ajouteLe: texte(d.ajouteLe),
  };
}

/** saisie : { id, titre, categorie, date, type, nomFichier, taille }. Le fichier se range à part (documents.js). */
export function ajouterDocument(etat, saisie, maintenant) {
  if (!texte(saisie.id)) throw new Error('Document sans identifiant.');
  if (!texte(saisie.titre)) throw new Error('Donnez un nom au document.');
  if (!TYPES_DOCUMENT.test(texte(saisie.type))) throw new Error('Seuls les PDF et les images (photo, capture d’écran) sont acceptés.');
  if (!(Number(saisie.taille) > 0)) throw new Error('Ce fichier est vide.');
  if (Number(saisie.taille) > TAILLE_MAX_DOCUMENT) throw new Error('Ce fichier dépasse 25 Mo : il prendrait trop de place sur le téléphone.');
  if (texte(saisie.date) && !estDateIso(saisie.date)) throw new Error('La date du document est invalide.');
  if ((etat.documents ?? []).some((d) => d.id === saisie.id)) throw new Error('Ce document est déjà rangé.');
  return { ...etat, documents: [...(etat.documents ?? []), lireDocument({ ...saisie, ajouteLe: maintenant })] };
}

export function modifierDocument(etat, id, { titre, categorie, date }) {
  if (!texte(titre)) throw new Error('Donnez un nom au document.');
  if (texte(date) && !estDateIso(date)) throw new Error('La date du document est invalide.');
  return { ...etat, documents: (etat.documents ?? []).map((d) => (d.id === id ? lireDocument({ ...d, titre, categorie, date }) : d)) };
}

export const retirerDocument = (etat, id) => ({ ...etat, documents: (etat.documents ?? []).filter((d) => d.id !== id) });

/** Les documents, le plus récent d'abord (date du document, sinon date d'ajout). */
export const documentsRanges = (etat) => [...(etat.documents ?? [])].sort((a, b) => (b.date || b.ajouteLe).localeCompare(a.date || a.ajouteLe));

// ---------- Tabac : suivi quotidien (version 21) ----------
// Affiché seulement si la personne l'a demandé. Un compteur par jour et une case « substitut » : rien n'est jugé,
// aucun objectif n'est fixé par le carnet. Un jour où rien n'est noté reste vide (différent de « 0 »).

const TABAC_MAX = 200;
const tabacDe = (etat) => etat.tabac ?? { actif: false, jours: {} };

export function activerSuiviTabac(etat, actif) {
  return { ...etat, tabac: { ...tabacDe(etat), actif: Boolean(actif) } };
}

function jourDeTabac(etat, date, changer, maintenant) {
  if (!estDateIso(date)) throw new Error('Date invalide.');
  const t = tabacDe(etat);
  const avant = t.jours[date] ?? { cigarettes: 0, substitut: false };
  const apres = { ...changer(avant), saisiLe: maintenant };
  return { ...etat, tabac: { ...t, jours: { ...t.jours, [date]: apres } } };
}

/** Ajoute (delta = 1) ou retire (delta = -1) une cigarette ; delta = 0 note « aucune » pour ce jour. */
export function noterCigarettes(etat, date, delta, maintenant) {
  return jourDeTabac(etat, date, (j) => ({ ...j, cigarettes: Math.min(TABAC_MAX, Math.max(0, j.cigarettes + Math.trunc(Number(delta) || 0))) }), maintenant);
}

export function basculerSubstitut(etat, date, maintenant) {
  return jourDeTabac(etat, date, (j) => ({ ...j, substitut: !j.substitut }), maintenant);
}

/** Ce qui est noté un jour, ou null si rien ne l'est. */
export const tabacDuJour = (etat, date) => tabacDe(etat).jours[date] ?? null;

/** La semaine du lundi au dimanche : [{ date, note }] (note = null si rien n'est noté). */
export function semaineDeTabac(etat, date) {
  const lundi = lundiDe(date);
  return Array.from({ length: 7 }, (_, i) => { const jour = ajouterJours(lundi, i); return { date: jour, note: tabacDuJour(etat, jour) }; });
}

/** La semaine qui contient une date, du lundi au dimanche : [{ date, seances }]. */
export function semaineDeSeances(etat, date) {
  const lundi = lundiDe(date);
  return Array.from({ length: 7 }, (_, i) => {
    const jour = ajouterJours(lundi, i);
    return { date: jour, seances: (etat.seances ?? []).filter((s) => s.date === jour) };
  });
}

/** Nombre de séances faites dans la semaine d'une date. */
export const seancesFaitesLaSemaine = (etat, date) => semaineDeSeances(etat, date).reduce((n, j) => n + j.seances.filter((s) => s.fait).length, 0);

/** Le nombre de séances par semaine écrit sur la fiche, s'il est lisible (« 3 », « 3 fois »). Sinon null. */
export function seancesParSemaineEcrites(etat) {
  const v = consigneCourante(etat, 'frequence_semaine');
  const m = v && /^\s*(\d{1,2})\s*(fois|séances?|seances?|x|par semaine|\/\s*semaine)?\s*$/i.exec(v.valeur);
  return m ? Number(m[1]) : null;
}

// ---------- Consignes reçues d'un soignant ----------

/**
 * Range dans le carnet des consignes transmises par un soignant (colis vérifié par transmission.js).
 * Chaque consigne devient une nouvelle version signée et datée ; l'ancienne reste dans l'historique.
 */
export function recevoirConsignes(etat, colis, maintenant) {
  let e = etat;
  for (const { id, valeur } of colis.consignes) {
    e = ecrireConsigne(e, id, { valeur, auteur: colis.auteur, date: colis.date, reevaluerLe: colis.reevaluerLe }, maintenant);
  }
  // Médicaments : la comparaison est faite sur le carnet tel qu'il est au moment où le patient accepte.
  const { lignes } = comparerMedicaments(e, colis.medicaments ?? []);
  for (const { type, recu, actuel } of lignes) {
    const saisie = { ...recu, ecritPar: colis.auteur };
    if (type === 'nouveau') e = ajouterMedicament(e, saisie, maintenant);
    else if (type === 'change') e = modifierMedicament(e, actuel.id, { ...saisie, nom: actuel.nom, aQuoiCaSert: recu.aQuoiCaSert || actuel.aQuoiCaSert }, maintenant);
    else if (type === 'arret') e = arreterMedicament(e, actuel.id, colis.date);
  }
  const medicaments = lignes.filter((l) => l.type !== 'inchange' && l.type !== 'arret-introuvable').map((l) => ({ nom: l.actuel?.nom ?? l.recu.nom, type: l.type }));
  // La fiche reçue est gardée telle quelle, avec ce qu'elle a changé, pour pouvoir la relire plus tard (version 14).
  const fiche = {
    id: nouvelId('fiche', maintenant), auteur: colis.auteur, date: colis.date, reevaluerLe: colis.reevaluerLe, recuLe: maintenant,
    consignes: colis.consignes.map(({ id, valeur }) => ({ id, valeur })),
    medicaments: lignes.map(({ type, recu, actuel }) => ({ ...recu, moments: { ...recu.moments }, type, avant: type === 'change' ? { dose: actuel.dose, moments: { ...actuel.moments } } : null })),
  };
  e = { ...e, fichesRecues: [...(e.fichesRecues ?? []), fiche] };
  return { ...e, reception: { auteur: colis.auteur, date: colis.date, recuLe: maintenant, ids: colis.consignes.map((c) => c.id), medicaments, vu: false } };
}

/** Les fiches reçues, de la plus récente à la plus ancienne. */
export const fichesRecues = (etat) => [...(etat.fichesRecues ?? [])].reverse();

/** Le patient a vu le message « consignes mises à jour ». */
export const marquerReceptionVue = (etat) => (etat.reception ? { ...etat, reception: { ...etat.reception, vu: true } } : etat);

// ---------- Rendez-vous ----------

export function ajouterRendezVous(etat, saisie, maintenant) {
  if (!estDateIso(saisie.date)) throw new Error('La date du rendez-vous est invalide.');
  const rdv = { id: nouvelId('rdv', maintenant), date: saisie.date, heure: texte(saisie.heure), avec: texte(saisie.avec), lieu: texte(saisie.lieu), saisiLe: texte(maintenant) };
  const rendezVous = [...etat.rendezVous, rdv].sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  return { ...etat, rendezVous };
}

/** Version 30 : un rendez-vous se corrige sans être retiré puis recréé. Il garde son identifiant et sa date de saisie. */
export function modifierRendezVous(etat, id, saisie, maintenant) {
  const actuel = etat.rendezVous.find((r) => r.id === id);
  if (!actuel) throw new Error('Ce rendez-vous n’est plus dans le carnet.');
  if (!estDateIso(saisie.date)) throw new Error('La date du rendez-vous est invalide.');
  const rdv = { ...actuel, date: saisie.date, heure: texte(saisie.heure), avec: texte(saisie.avec), lieu: texte(saisie.lieu), modifieLe: texte(maintenant) };
  const rendezVous = etat.rendezVous.map((r) => (r.id === id ? rdv : r)).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  return { ...etat, rendezVous };
}

export function retirerRendezVous(etat, id) {
  return { ...etat, rendezVous: etat.rendezVous.filter((r) => r.id !== id) };
}

export const rendezVousAVenir = (etat, aujourdhui) => etat.rendezVous.filter((r) => r.date >= aujourdhui);
/** Version 30 : les rendez-vous passés restent dans le carnet, le plus récent d'abord. */
export const rendezVousPasses = (etat, aujourdhui) => etat.rendezVous.filter((r) => r.date < aujourdhui).reverse();

// ---------- Sauvegarde : export et réimport ----------

export function exporter(etat, maintenant, photos = {}, documents = {}) {
  const contenu = { format: FORMAT, schema: SCHEMA, exporteLe: maintenant, donnees: etat, photos };
  if (Object.keys(documents).length) contenu.documents = documents; // version 21 : { identifiant: data URL }
  return JSON.stringify(contenu, null, 2);
}

/** Les fichiers du coffre contenus dans une sauvegarde : { identifiant: data URL } (vide avant la version 21). */
export function documentsDeLaSauvegarde(contenu) {
  const lu = JSON.parse(contenu);
  if (lu.documents === undefined) return {};
  if (!estObjet(lu.documents)) throw new Error('Les documents de la sauvegarde sont illisibles.');
  for (const url of Object.values(lu.documents)) {
    if (typeof url !== 'string' || !url.startsWith('data:')) throw new Error('Un document de la sauvegarde est illisible.');
  }
  return lu.documents;
}

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Vérifie et remet en forme des données lues (fichier ou stockage). Lève une erreur lisible sinon. */
export function valider(donnees) {
  if (!estObjet(donnees)) throw new Error('Le fichier ne contient pas de carnet.');
  if (donnees.schema !== SCHEMA) throw new Error(`Version de carnet inconnue (${donnees.schema}). Cette application lit la version ${SCHEMA}.`);
  let etat = etatVide();
  etat.exemple = Boolean(donnees.exemple);

  if (!estObjet(donnees.consignes)) throw new Error('Consignes illisibles.');
  for (const [id, versions] of Object.entries(donnees.consignes)) {
    if (!Array.isArray(versions)) throw new Error(`Consigne illisible : ${id}`);
    etat.consignes[id] = versions.map((v) => {
      if (!estObjet(v) || !texte(v.valeur)) throw new Error(`Consigne illisible : ${id}`);
      return { valeur: texte(v.valeur), auteur: texte(v.auteur), date: dateOuVide(v.date), reevaluerLe: dateOuVide(v.reevaluerLe), saisiLe: texte(v.saisiLe) };
    });
  }

  if (!Array.isArray(donnees.poids)) throw new Error('Pesées illisibles.');
  etat.poids = donnees.poids.map((p) => {
    const kg = lireKg(p?.kg);
    if (!estDateIso(p?.date) || kg === null) throw new Error('Une pesée est illisible.');
    return { date: p.date, kg, saisiLe: texte(p.saisiLe) };
  }).sort((a, b) => a.date.localeCompare(b.date));

  if (!Array.isArray(donnees.medicaments)) throw new Error('Médicaments illisibles.');
  etat.medicaments = donnees.medicaments.map((m) => {
    if (!estObjet(m) || !texte(m.id)) throw new Error('Un médicament est illisible.');
    const historique = Array.isArray(m.historique) ? m.historique.filter(estObjet).map((v) => ({ ...lireMedicament(v), saisiLe: texte(v.saisiLe) })) : [];
    return { id: m.id, ...lireMedicament(m), saisiLe: texte(m.saisiLe), arreteLe: dateOuVide(m.arreteLe), historique };
  });

  if (!estObjet(donnees.prises)) throw new Error('Prises illisibles.');
  for (const [date, duJour] of Object.entries(donnees.prises)) {
    if (!estDateIso(date) || !estObjet(duJour)) throw new Error('Une journée de prises est illisible.');
    etat.prises[date] = Object.fromEntries(Object.entries(duJour).map(([cle, quand]) => [cle, texte(quand) || 'oui']));
  }

  if (!Array.isArray(donnees.rendezVous)) throw new Error('Rendez-vous illisibles.');
  etat.rendezVous = donnees.rendezVous.map((r) => {
    if (!estObjet(r) || !texte(r.id) || !estDateIso(r.date)) throw new Error('Un rendez-vous est illisible.');
    const lu = { id: r.id, date: r.date, heure: texte(r.heure), avec: texte(r.avec), lieu: texte(r.lieu) };
    if (texte(r.saisiLe)) lu.saisiLe = texte(r.saisiLe); // version 28 ; absent des rendez-vous plus anciens
    if (texte(r.modifieLe)) lu.modifieLe = texte(r.modifieLe); // version 30
    return lu;
  });

  if (estObjet(donnees.reception)) {
    const r = donnees.reception;
    etat.reception = {
      auteur: texte(r.auteur), date: dateOuVide(r.date), recuLe: texte(r.recuLe),
      ids: Array.isArray(r.ids) ? r.ids.filter((id) => CHAMPS.has(id)) : [],
      medicaments: Array.isArray(r.medicaments) ? r.medicaments.filter(estObjet).map((x) => ({ nom: texte(x.nom), type: texte(x.type) })) : [],
      vu: Boolean(r.vu),
    };
  }

  // Absent des carnets enregistrés avant la version 14 : vide dans ce cas.
  if (donnees.fichesRecues !== undefined) {
    if (!Array.isArray(donnees.fichesRecues)) throw new Error('Fiches reçues illisibles.');
    etat.fichesRecues = donnees.fichesRecues.map((f) => {
      if (!estObjet(f) || !texte(f.id) || !Array.isArray(f.consignes) || !Array.isArray(f.medicaments)) throw new Error('Une fiche reçue est illisible.');
      const moments = (m) => Object.fromEntries(MOMENTS.map((mo) => [mo.id, Boolean(m?.[mo.id])]));
      return {
        id: f.id, auteur: texte(f.auteur), date: dateOuVide(f.date), reevaluerLe: dateOuVide(f.reevaluerLe), recuLe: texte(f.recuLe),
        consignes: f.consignes.filter((c) => estObjet(c) && CHAMPS.has(c.id) && texte(c.valeur)).map((c) => ({ id: c.id, valeur: texte(c.valeur) })),
        medicaments: f.medicaments.filter(estObjet).map((m) => ({
          nom: texte(m.nom), dose: texte(m.dose), moments: moments(m.moments), aQuoiCaSert: texte(m.aQuoiCaSert), arreter: Boolean(m.arreter), type: texte(m.type),
          avant: estObjet(m.avant) ? { dose: texte(m.avant.dose), moments: moments(m.avant.moments) } : null,
        })),
      };
    });
  }

  if (donnees.boissons !== undefined) {
    if (!estObjet(donnees.boissons)) throw new Error('Boissons illisibles.');
    for (const [date, duJour] of Object.entries(donnees.boissons)) {
      if (!Array.isArray(duJour)) throw new Error('Une journée de boissons est illisible.');
      for (const b of duJour) etat = boire(etat, date, b?.ml, texte(b?.saisiLe), b?.eau ?? null);
    }
  }

  // Absents des carnets enregistrés avant la version 42 : vides dans ce cas.
  if (donnees.demarches !== undefined) {
    if (!Array.isArray(donnees.demarches)) throw new Error('Démarches illisibles.');
    etat.demarches = donnees.demarches.map((d) => {
      if (!estObjet(d) || !texte(d.id)) throw new Error('Une démarche est illisible.');
      const lue = { id: d.id, ...lireDemarche(d), saisiLe: texte(d.saisiLe) };
      if (texte(d.modifieLe)) lue.modifieLe = texte(d.modifieLe);
      return lue;
    });
  }
  if (donnees.contactsDemarches !== undefined) {
    if (!Array.isArray(donnees.contactsDemarches)) throw new Error('Contacts illisibles.');
    etat.contactsDemarches = donnees.contactsDemarches.map((c) => {
      if (!estObjet(c) || !texte(c.id) || !texte(c.nom)) throw new Error('Un contact est illisible.');
      return { id: c.id, nom: texte(c.nom).slice(0, 80), role: texte(c.role).slice(0, 80), telephone: texte(c.telephone).slice(0, 40), notes: texte(c.notes).slice(0, 500), saisiLe: texte(c.saisiLe) };
    });
  }
  if (donnees.departement !== undefined) etat = choisirDepartement(etat, donnees.departement);
  if (donnees.situations !== undefined) {
    if (!Array.isArray(donnees.situations)) throw new Error('Situations illisibles.');
    etat.situations = SITUATIONS_DEMARCHES.filter((s) => donnees.situations.includes(s));
  }

  // Absent des carnets enregistrés avant la version 40 : vide dans ce cas.
  if (donnees.selNote !== undefined) {
    if (!estObjet(donnees.selNote)) throw new Error('Salière illisible.');
    for (const [date, duJour] of Object.entries(donnees.selNote)) {
      if (!Array.isArray(duJour)) throw new Error('Une journée de la salière est illisible.');
      for (const a of duJour) etat = noterSel(etat, date, a, texte(a?.saisiLe));
    }
  }

  // Absents des carnets enregistrés avant la version 16 : vides dans ce cas.
  if (donnees.mesEaux !== undefined) {
    if (!Array.isArray(donnees.mesEaux)) throw new Error('Eaux illisibles.');
    etat.mesEaux = donnees.mesEaux.map((e) => {
      const lue = lireEau(e);
      if (!lue || !lue.code) throw new Error('Une eau est illisible.');
      return { ...lue, saisiLe: texte(e.saisiLe) };
    });
  }
  etat.eauChoisie = texte(String(donnees.eauChoisie ?? ''));
  // Absents des carnets enregistrés avant la version 17.
  if (donnees.medecins !== undefined) {
    if (!Array.isArray(donnees.medecins)) throw new Error('Médecins illisibles.');
    etat.medecins = donnees.medecins.map((m) => {
      if (!estObjet(m) || !texte(m.id) || !texte(m.nom)) throw new Error('Un médecin est illisible.');
      return { id: m.id, nom: texte(m.nom), fonction: texte(m.fonction), saisiLe: texte(m.saisiLe) };
    });
  }
  if (donnees.seances !== undefined) {
    if (!Array.isArray(donnees.seances)) throw new Error('Séances illisibles.');
    etat.seances = donnees.seances.map((s) => {
      if (!estObjet(s) || !texte(s.id) || !estDateIso(s.date)) throw new Error('Une séance est illisible.');
      const lue = { id: s.id, date: s.date, fait: Boolean(s.fait), saisiLe: texte(s.saisiLe), note: texte(s.note) };
      if (lue.fait) {
        lue.type = texte(s.type);
        if (Number.isInteger(s.duree) && s.duree >= 1 && s.duree <= 600) lue.duree = s.duree;
        lue.ressenti = texte(s.ressenti);
      } else lue.raison = texte(s.raison);
      return lue;
    }).sort((a, b) => a.date.localeCompare(b.date) || a.saisiLe.localeCompare(b.saisiLe));
  }

  // Absents des carnets enregistrés avant la version 21.
  if (donnees.tabac !== undefined) {
    if (!estObjet(donnees.tabac) || !estObjet(donnees.tabac.jours ?? {})) throw new Error('Suivi du tabac illisible.');
    etat.tabac = { actif: Boolean(donnees.tabac.actif), jours: {} };
    for (const [date, j] of Object.entries(donnees.tabac.jours ?? {})) {
      if (!estDateIso(date) || !estObjet(j)) throw new Error('Un jour du suivi du tabac est illisible.');
      const n = Number(j.cigarettes);
      etat.tabac.jours[date] = { cigarettes: Number.isInteger(n) && n >= 0 && n <= TABAC_MAX ? n : 0, substitut: Boolean(j.substitut), saisiLe: texte(j.saisiLe) };
    }
  }
  if (donnees.documents !== undefined) {
    if (!Array.isArray(donnees.documents)) throw new Error('Documents illisibles.');
    etat.documents = donnees.documents.map(lireDocument);
  }

  // Absent des carnets enregistrés avant l'ajout du volet Alimentation : vide dans ce cas.
  if (donnees.suivi !== undefined) {
    if (!estObjet(donnees.suivi)) throw new Error('Aide-mémoire alimentation illisible.');
    for (const [periode, comptes] of Object.entries(donnees.suivi)) {
      if (!estObjet(comptes)) throw new Error('Aide-mémoire alimentation illisible.');
      for (const [id, n] of Object.entries(comptes)) etat = reglerSuivi(etat, periode, id, n);
    }
  }

  return etat;
}

/** Lit un fichier d'export. Lève une erreur lisible si ce n'en est pas un. */
export function importer(contenu) {
  let lu;
  try { lu = JSON.parse(contenu); } catch { throw new Error('Ce fichier n’est pas une sauvegarde du carnet.'); }
  if (!estObjet(lu) || lu.format !== FORMAT) throw new Error('Ce fichier n’est pas une sauvegarde du carnet.');
  return valider(lu.donnees);
}

/** Les photos contenues dans un fichier d'export : { identifiant du médicament: image }. */
export function photosDeLaSauvegarde(contenu) {
  const lu = JSON.parse(contenu);
  if (lu.photos === undefined) return {};
  if (!estObjet(lu.photos)) throw new Error('Les photos de la sauvegarde sont illisibles.');
  for (const image of Object.values(lu.photos)) {
    if (typeof image !== 'string' || !image.startsWith('data:image/')) throw new Error('Une photo de la sauvegarde est illisible.');
  }
  return lu.photos;
}

// ---------- Exemple fictif ----------

/** Un carnet d'exemple, entièrement inventé, pour voir l'application remplie. */
export function etatExemple(aujourdhui) {
  const quand = `${aujourdhui}T08:00:00`;
  const ecrit = ajouterJours(aujourdhui, -20);
  const auteur = 'Dr Exemple (fictif)';
  let e = { ...etatVide(), exemple: true };
  const consigne = (id, valeur, reevaluerLe = '', qui = auteur) => { e = ecrireConsigne(e, id, { valeur, auteur: qui, date: ecrit, reevaluerLe }, quand); };

  consigne('fc_repos', '62');
  consigne('fc_cible_min', '95', ajouterJours(aujourdhui, 70));
  consigne('fc_cible_max', '110', ajouterJours(aujourdhui, 70));
  consigne('ressenti_effort', '« Un peu difficile », sur l’échelle utilisée par le service');
  consigne('duree_seance', '30');
  consigne('frequence_semaine', '3');
  consigne('activites_autorisees', 'Marche, vélo d’appartement', ajouterJours(aujourdhui, -2));
  consigne('port_charges', '5', ajouterJours(aujourdhui, 40));
  consigne('sel_limite', '6');
  consigne('poids_reference', '78');
  consigne('boissons_limite', '1,5');
  consigne('consigne_poids', 'Exemple de phrase écrite par le médecin : « Prévenir le service en cas de prise de 2 kg en 3 jours. »');
  consigne('en_cas_d_oubli', 'Exemple de phrase écrite par le médecin : « Ne pas doubler la prise suivante. En cas de doute, appeler la pharmacie. »');
  e = ecrireConsigne(e, 'numero_service', { valeur: '00 00 00 00 00 (exemple)' }, quand);
  e = ecrireConsigne(e, 'cardiologue', { valeur: 'Dr Exemple (fictif)' }, quand);

  const medicament = (nom, dose, moments, aQuoiCaSert) => { e = ajouterMedicament(e, { nom, dose, moments, aQuoiCaSert, ecritPar: auteur }, quand); };
  medicament('Médicament A (exemple)', '5 mg', { matin: true }, 'Ici, la ligne écrite par le soignant : à quoi sert ce médicament.');
  medicament('Médicament B (exemple)', '2,5 mg', { matin: true, soir: true }, 'Ici, la ligne écrite par le soignant.');
  medicament('Médicament C (exemple)', '40 mg', { matin: true }, '');

  // Pesées inventées, sans tendance voulue : une petite variation régulière autour de 78 kg.
  const ecarts = [0.2, -0.1, 0.3, 0, -0.3, 0.1, 0.4, 0.2, -0.2, 0, 0.3, 0.5, 0.1, -0.1, 0.2, 0.4, 0, -0.2, 0.1, 0.3, 0.6, 0.2, 0, 0.3, 0.1, -0.1, 0.2, 0.4];
  ecarts.forEach((ecart, i) => {
    if (i % 9 === 5) return; // quelques jours sans pesée, comme dans la vraie vie
    e = noterPoids(e, { date: ajouterJours(aujourdhui, i - ecarts.length), kg: 78 + ecart }, quand);
  });

  e = basculerPrise(e, aujourdhui, e.medicaments[0].id, 'matin', quand);
  e = boire(e, aujourdhui, 250, quand);
  e = boire(e, aujourdhui, 200, quand, { code: '76049', nom: 'St-Yorre, gazeuse', sodiumMgL: 1710 });
  // Version 40 : deux aliments notés dans la salière (teneurs Ciqual : baguette 1,25 g, camembert 1,45 g pour 100 g).
  e = noterSel(e, aujourdhui, { nom: 'Pain blanc, baguette', g: 1, portionG: 80, code: '7001' }, quand);
  e = noterSel(e, aujourdhui, { nom: 'Camembert', g: 0.435, portionG: 30, code: '12001' }, quand);
  // Version 42 : deux démarches et un contact, inventés.
  e = ajouterDemarche(e, { quoi: 'Demande de carte mobilité inclusion (exemple)', organisme: 'MDPH', etat: 'attente', envoyeLe: ajouterJours(aujourdhui, -40), numero: 'Dossier n° 000000 (exemple)', surveillerLe: ajouterJours(aujourdhui, 5), notes: 'Exemple : dossier déposé avec le certificat médical.' }, quand);
  e = ajouterDemarche(e, { quoi: 'Envoyer l’arrêt de travail (exemple)', organisme: 'Assurance Maladie (CPAM)', etat: 'a_faire', surveillerLe: ajouterJours(aujourdhui, 1) }, quand);
  e = ajouterContactDemarche(e, { nom: 'Assistante sociale (exemple)', role: 'Service social', telephone: '00 00 00 00 00' }, quand);
  e = choisirDepartement(e, '69');
  e = basculerSituation(basculerSituation(e, 'ald'), 'mdph');
  e = noterSeance(e, { date: ajouterJours(aujourdhui, -3), fait: true, type: 'Marche', duree: '30' }, quand);
  e = noterSeance(e, { date: ajouterJours(aujourdhui, -1), fait: false, raison: 'Fatigue' }, quand);
  e = ajouterMedecin(e, { nom: 'Dr Essai 1', fonction: 'cardiologue' }, quand);
  e = ajouterMedecin(e, { nom: 'Dr Essai 2', fonction: 'médecin traitant' }, quand);
  e = ajouterMedecin(e, { nom: 'Dr Essai 3', fonction: 'médecin de réadaptation' }, quand);
  e = ajouterRendezVous(e, { date: ajouterJours(aujourdhui, 12), heure: '10:30', avec: 'Cardiologue (exemple)', lieu: 'Consultation' }, quand);
  return e;
}

// ---------- Effacer l'exemple sans effacer ce que la personne a ajouté (version 28) ----------
// Tout ce que crée etatExemple porte la même heure de saisie, « AAAA-MM-JJT08:00:00 », sans secondes décimales
// ni « Z ». Une saisie de la personne porte toujours l'heure complète de l'appareil (« …T09:14:27.512Z ») :
// on reconnaît donc ce qui vient de l'exemple sans rien deviner.

const MARQUE_EXEMPLE = /^\d{4}-\d{2}-\d{2}T08:00:00$/;
const deLExemple = (saisiLe) => MARQUE_EXEMPLE.test(texte(saisiLe));

/** L'heure de saisie de l'exemple chargé, ou '' : elle sert à reconnaître ses rendez-vous d'avant la version 28. */
function heureDeLExemple(etat) {
  for (const versions of Object.values(etat.consignes)) for (const v of versions) if (deLExemple(v.saisiLe)) return v.saisiLe;
  return '';
}

/**
 * Retire du carnet ce qui vient de l'exemple fictif et garde ce que la personne a noté elle-même.
 * Renvoie { etat, medicamentsRetires } (identifiants, pour retirer aussi leurs photos).
 */
export function retirerExemple(etat) {
  const heure = heureDeLExemple(etat);
  const debutIdRdv = heure ? `rdv-${Date.parse(heure) || 0}-` : null;
  // Un médicament de l'exemple reste de l'exemple même si la personne l'a modifié ensuite.
  const medExemple = (m) => deLExemple(m.saisiLe) || deLExemple(m.historique?.[0]?.saisiLe);
  const medicamentsRetires = etat.medicaments.filter(medExemple).map((m) => m.id);
  const retire = new Set(medicamentsRetires);

  const consignes = {};
  for (const [id, versions] of Object.entries(etat.consignes)) {
    const gardees = versions.filter((v) => !deLExemple(v.saisiLe));
    if (gardees.length) consignes[id] = gardees;
  }
  const prises = {};
  for (const [date, duJour] of Object.entries(etat.prises)) {
    const gardees = Object.fromEntries(Object.entries(duJour).filter(([cle, quand]) => !retire.has(cle.split('|')[0]) && !deLExemple(quand)));
    if (Object.keys(gardees).length) prises[date] = gardees;
  }
  const boissons = {};
  for (const [date, duJour] of Object.entries(etat.boissons ?? {})) {
    const gardees = duJour.filter((b) => !deLExemple(b.saisiLe));
    if (gardees.length) boissons[date] = gardees;
  }
  const selNote = {};
  for (const [date, duJour] of Object.entries(etat.selNote ?? {})) {
    const gardes = duJour.filter((a) => !deLExemple(a.saisiLe));
    if (gardes.length) selNote[date] = gardes;
  }
  const rdvExemple = (r) => deLExemple(r.saisiLe) || (!r.saisiLe && debutIdRdv && r.id.startsWith(debutIdRdv));

  return {
    medicamentsRetires,
    etat: {
      ...etat,
      exemple: false,
      consignes,
      prises,
      boissons,
      selNote,
      demarches: (etat.demarches ?? []).filter((d) => !deLExemple(d.saisiLe)),
      contactsDemarches: (etat.contactsDemarches ?? []).filter((c) => !deLExemple(c.saisiLe)),
      departement: etat.exemple ? '' : etat.departement,
      situations: etat.exemple ? [] : (etat.situations ?? []),
      medicaments: etat.medicaments.filter((m) => !retire.has(m.id)),
      poids: etat.poids.filter((p) => !deLExemple(p.saisiLe)),
      rendezVous: etat.rendezVous.filter((r) => !rdvExemple(r)),
      seances: (etat.seances ?? []).filter((s) => !deLExemple(s.saisiLe)),
      medecins: (etat.medecins ?? []).filter((m) => !deLExemple(m.saisiLe)),
    },
  };
}

/** Ce que la personne a ajouté elle-même par-dessus l'exemple, en mots : ['2 médicaments', '1 document', …]. */
export function ajoutsSurExemple(etat) {
  const { etat: reste } = retirerExemple(etat);
  const nbConsignes = Object.values(reste.consignes).reduce((n, v) => n + v.length, 0);
  const nbBoissons = Object.values(reste.boissons ?? {}).reduce((n, v) => n + v.length, 0);
  const nbSel = Object.values(reste.selNote ?? {}).reduce((n, v) => n + v.length, 0);
  const nbPrises = Object.values(reste.prises).reduce((n, v) => n + Object.keys(v).length, 0);
  const nbTabac = Object.keys(reste.tabac?.jours ?? {}).length;
  const mots = [
    [nbConsignes, 'consigne', 'consignes'], [reste.medicaments.length, 'médicament', 'médicaments'], [reste.poids.length, 'pesée', 'pesées'],
    [reste.rendezVous.length, 'rendez-vous', 'rendez-vous'], [(reste.seances ?? []).length, 'séance', 'séances'],
    [(reste.medecins ?? []).length, 'médecin', 'médecins'], [(reste.documents ?? []).length, 'document', 'documents'],
    [(reste.fichesRecues ?? []).length, 'fiche reçue', 'fiches reçues'], [(reste.mesEaux ?? []).length, 'eau recopiée', 'eaux recopiées'],
    [(reste.demarches ?? []).length, 'démarche', 'démarches'], [(reste.contactsDemarches ?? []).length, 'contact', 'contacts'],
    [nbBoissons, 'boisson', 'boissons'], [nbSel, 'aliment noté', 'aliments notés'], [nbPrises, 'prise cochée', 'prises cochées'], [nbTabac, 'jour de tabac', 'jours de tabac'],
  ];
  return mots.filter(([n]) => n > 0).map(([n, un, plusieurs]) => `${n} ${n > 1 ? plusieurs : un}`);
}

// ---------- Rappel de sauvegarde (version 28) ----------

export const JOURS_AVANT_RAPPEL = 30; // après la dernière sauvegarde
export const JOURS_AVANT_PREMIER_RAPPEL = 7; // si aucune sauvegarde n'a jamais été faite

/**
 * Faut-il rappeler de faire une sauvegarde ? Un fait (une date), jamais une alerte.
 * suivi : { derniere, depuis, plusTard } en dates AAAA-MM-JJ (gardé sur l'appareil à part du carnet).
 *   derniere : dernière sauvegarde demandée ; depuis : premier jour où le carnet contenait de vraies données ;
 *   plusTard : pas de rappel avant cette date (« Plus tard »).
 * Renvoie null, ou { jours, jamais } : jours depuis la dernière sauvegarde (ou depuis le début si jamais).
 */
export function rappelSauvegarde(suivi, aujourdhui) {
  const s = suivi ?? {};
  if (estDateIso(s.plusTard) && s.plusTard > aujourdhui) return null;
  if (estDateIso(s.derniere)) {
    const jours = numeroJour(aujourdhui) - numeroJour(s.derniere);
    return jours >= JOURS_AVANT_RAPPEL ? { jours, jamais: false } : null;
  }
  if (!estDateIso(s.depuis)) return null;
  const jours = numeroJour(aujourdhui) - numeroJour(s.depuis);
  return jours >= JOURS_AVANT_PREMIER_RAPPEL ? { jours, jamais: true } : null;
}
