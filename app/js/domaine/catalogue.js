// Catalogue des types d'action par défaut et base des patinoires, comme sur iOS et Android.

import { CategorieAction, Competition } from './enumerations.js';
import { normalise } from './temps.js';
import { TypeAction, Patinoire, avecReglages, reglagesCourants } from './modeles.js';

export const LIEN_LIVRE_REGLES = 'https://www.iihf.com/en/statichub/4719/rules-and-regulations';

const P = CategorieAction.PENALITE; const A = CategorieAction.ARRET_DE_JEU; const Po = CategorieAction.POSITIONNEMENT;
const G = CategorieAction.GESTION_MATCH; const C = CategorieAction.COMMUNICATION;

export const TYPES_PAR_DEFAUT = [
  ['Mise en échec contre la bande', P, '41'], ['Charge', P, '42'], ['Mise en échec par derrière', P, '43'],
  ['Mise en échec aux jambes', P, '44'], ['Coup de coude', P, '45'], ['Bagarre', P, '46'],
  ['Mise en échec illégale à la tête ou au cou', P, '48'], ['Coup de genou', P, '50'], ['Rudesse', P, '51'],
  ['Retenue', P, '54'], ['Crochetage', P, '55'], ['Obstruction', P, '56'], ['Croc-en-jambe', P, '57'],
  ['Cross-check', P, '59'], ['Bâton élevé', P, '60'], ['Cinglage', P, '61'], ['Harponnage', P, '62'],
  ['Retard de jeu', P, '63'], ['Simulation', P, '64'], ['Obstruction sur le gardien', P, '69'],
  ['Trop de joueurs sur la glace', P, '74'], ['Conduite antisportive', P, '75'], ['Pénalité de méconduite', P, '22'],
  ['Tir de pénalité', P, '24'], ['Pénalité différée', P, '26'],
  ['Dégagement refusé', A, '81'], ['Hors-jeu', A, '83'], ['Passe de la main', A, '79'],
  ['Rondelle frappée avec le bâton au-dessus des épaules', A, '80'], ['Rondelle hors du jeu', A, '85'],
  ['Mise au jeu', A, '76'], ['But accordé ou refusé', A, '78'], ['Revue vidéo', A, '37'],
  ['Placement en zone', Po, ''], ['Placement sur les lignes de but et de but', Po, ''], ['Placement en transition', Po, ''],
  ['Placement à la mise au jeu', Po, ''],
  ['Changements de joueurs', G, '82'], ['Remplacement illégal', G, '68'], ['Début de match et de période', G, '86'],
  ['Temps mort', G, '87'], ["Défi de l'entraîneur", G, '38'], ['Gestion des bancs', G, ''],
  ['Signaux officiels', C, '29'], ['Communication avec les juges de ligne', C, ''],
  ['Dialogue avec les capitaines et les entraîneurs', C, ''], ['Explication aux joueurs', C, ''],
];

export const entreeCatalogue = ([nom, cat, regle], ordre) => TypeAction({
  nom, categorieBrute: cat.brut, numeroRegle: regle, lienRegle: LIEN_LIVRE_REGLES, ordre,
});

export function completerCatalogue(base) {
  const noms = new Set(base.typesAction.map((t) => t.nom));
  let ordre = Math.max(-1, ...base.typesAction.map((t) => t.ordre)) + 1;
  const ajouts = TYPES_PAR_DEFAUT.filter((e) => !noms.has(e[0])).map((e) => entreeCatalogue(e, ordre++));
  return { ...base, typesAction: [...base.typesAction, ...ajouts] };
}

export const creerPatinoire = (e) => Patinoire({
  nom: e.nom, ville: e.ville, adresse: e.adresse, latitude: e.latitude, longitude: e.longitude,
  clubResident: e.clubResident, niveauClubBrut: (Competition.depuis(e.niveauClub) ?? Competition.LOISIRS).brut,
});

/** Premier lancement d'un compte : patinoires et catalogue ; retire les propositions IA jamais validées. */
export function preparer(base, patinoires) {
  let b = avecReglages(base, (r) => r);
  if (!reglagesCourants(b).patinoiresInitialisees) {
    b = avecReglages({ ...b, patinoires: [...b.patinoires, ...patinoires.map(creerPatinoire)] }, (r) => ({ ...r, patinoiresInitialisees: true }));
  }
  if (!reglagesCourants(b).catalogueInitialise) {
    b = avecReglages({ ...b, typesAction: [...b.typesAction, ...TYPES_PAR_DEFAUT.map(entreeCatalogue)] }, (r) => ({ ...r, catalogueInitialise: true }));
  }
  if (b.annotations.some((a) => a.aValider)) b = { ...b, annotations: b.annotations.filter((a) => !a.aValider) };
  return b;
}

const cle = (nom, ville) => normalise(nom) + '|' + normalise(ville);

/** Met à jour la base des patinoires sans toucher à celles modifiées par l'utilisateur. */
export function mettreAJourPatinoires(base, liste) {
  const r = { ajoutees: 0, misesAJour: 0, conservees: 0 };
  const parCle = new Map();
  for (const p of base.patinoires) if (!parCle.has(cle(p.nom, p.ville))) parCle.set(cle(p.nom, p.ville), p);
  const remplacees = new Map();
  const ajouts = [];
  for (const e of liste) {
    const c = cle(e.nom, e.ville);
    const p = parCle.get(c);
    if (!p) {
      const n = creerPatinoire(e);
      ajouts.push(n); parCle.set(c, n); r.ajoutees++;
      continue;
    }
    if (p.modifieeParMoi) { r.conservees++; continue; }
    const niveau = (Competition.depuis(e.niveauClub) ?? Competition.LOISIRS).brut;
    if (p.adresse !== e.adresse || p.latitude !== e.latitude || p.longitude !== e.longitude || p.clubResident !== e.clubResident || p.niveauClubBrut !== niveau) {
      remplacees.set(p.identifiant, { ...p, adresse: e.adresse, latitude: e.latitude, longitude: e.longitude, clubResident: e.clubResident, niveauClubBrut: niveau });
      r.misesAJour++;
    }
  }
  return { base: { ...base, patinoires: [...base.patinoires.map((p) => remplacees.get(p.identifiant) ?? p), ...ajouts] }, resultat: r };
}
