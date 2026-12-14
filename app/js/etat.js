// État de l'app : base du compte ouvert (dépôt), état d'affichage partagé, navigation par onglets.

import { useEffect, useReducer } from '../vendor/hooks.mjs';
import { Base } from './domaine/modeles.js';
import { Saison } from './domaine/temps.js';
import { FiltreStatistiques } from './domaine/statistiques.js';
import * as S from './domaine/sauvegarde.js';
import { preparer } from './domaine/catalogue.js';
import { lireBase, ecrireBase } from './stockage.js';

const abonnes = new Set();
let attente = false;
export function notifier() {
  if (attente) return;
  attente = true;
  queueMicrotask(() => { attente = false; for (const f of [...abonnes]) f(); });
}

/** Redessine le composant à chaque changement d'état de l'app. */
export function useApp() {
  const [, forcer] = useReducer((n) => n + 1, 0);
  // Redessine aussi une fois à l'abonnement : un changement survenu avant l'effet n'est pas perdu.
  useEffect(() => { abonnes.add(forcer); forcer(); return () => abonnes.delete(forcer); }, []);
}

// ---------- Dépôt : une base par compte, comme sur l'iPhone ----------

export const COMPTE_LOCAL = 'local';

export const depot = {
  compte: null,
  base: Base(),
  pret: false,
  apresModification: null,
};

let patinoiresJson = null;
export async function patinoiresParDefaut() {
  if (!patinoiresJson) {
    try { patinoiresJson = await (await fetch('donnees/patinoires.json')).json(); } catch { patinoiresJson = []; }
  }
  return patinoiresJson;
}

let ecriture = Promise.resolve();
let minuterie = null;

function enregistrer() {
  clearTimeout(minuterie);
  minuterie = setTimeout(() => {
    const compte = depot.compte;
    const texte = S.exporter(depot.base);
    ecriture = ecriture.then(() => ecrireBase(compte, texte)).catch((e) => console.error('Enregistrement', e));
  }, 250);
}

/** Termine les écritures en attente (avant de changer de compte). */
export async function vider() {
  if (minuterie) {
    clearTimeout(minuterie);
    minuterie = null;
    if (depot.compte) {
      const compte = depot.compte;
      const texte = S.exporter(depot.base);
      ecriture = ecriture.then(() => ecrireBase(compte, texte));
    }
  }
  await ecriture;
}

export async function ouvrirCompte(compte) {
  if (depot.compte === compte && depot.pret) return;
  await vider();
  depot.pret = false;
  depot.compte = compte;
  let base = Base();
  const texte = await lireBase(compte);
  if (texte) {
    try { base = S.lire(texte); } catch (e) { console.error('Base illisible', e); }
  }
  depot.base = preparer(base, await patinoiresParDefaut());
  depot.pret = true;
  if (depot.base !== base) enregistrer();
  notifier();
}

/** Applique une modification et l'enregistre. */
export function modifier(transformation) {
  const avant = depot.base;
  const apres = transformation(avant);
  if (apres === avant) return;
  depot.base = apres;
  enregistrer();
  notifier();
  depot.apresModification?.();
}

/** Remplace la base (restauration, synchro) en relançant l'amorçage. */
export async function remplacerBase(base) {
  depot.base = preparer(base, await patinoiresParDefaut());
  enregistrer();
  notifier();
}

// ---------- État d'affichage partagé ----------

export const ui = {
  saison: Saison.courante,
  filtreStatistiques: FiltreStatistiques(),
  versionPhotos: 0,
  dialogue: null,
};

export function majUi(partiel) {
  Object.assign(ui, partiel);
  notifier();
}

/** Boîte de dialogue façon iOS (alerte ou confirmation). */
export function confirmer({ titre, message = null, bouton = 'Supprimer', destructif = true, surConfirmer }) {
  majUi({ dialogue: { titre, message, boutons: [{ texte: bouton, role: destructif ? 'destructif' : 'principal', action: surConfirmer }, { texte: 'Annuler', role: 'annuler' }] } });
}

export function alerter(message, titre = null) {
  majUi({ dialogue: { titre, message, boutons: [{ texte: 'OK', role: 'principal' }] } });
}

// ---------- Navigation : une pile d'écrans par onglet, comme les NavigationStack ----------

export const ONGLETS = [
  { cle: 'saison', libelle: 'Saison' },
  { cle: 'stats', libelle: 'Stats' },
  { cle: 'carte', libelle: 'Carte' },
];

export const nav = {
  onglet: 'saison',
  piles: { saison: [{ type: 'saison' }], stats: [{ type: 'stats' }], carte: [{ type: 'carte' }] },
  get pile() { return this.piles[this.onglet]; },
  get courant() { const p = this.pile; return p[p.length - 1]; },
  choisirOnglet(o) { this.onglet = o; notifier(); },
  ouvrir(e) { this.pile.push(e); notifier(); window.scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, 0))); },
  retour(n = 1) {
    const p = this.pile;
    for (let i = 0; i < n && p.length > 1; i++) p.pop();
    notifier();
  },
  retirer(predicat) {
    for (const p of Object.values(this.piles)) {
      for (let i = p.length - 1; i > 0; i--) if (predicat(p[i])) p.splice(i, 1);
    }
    notifier();
  },
  reinitialiser() {
    for (const p of Object.values(this.piles)) p.length = 1;
    this.onglet = 'saison';
    notifier();
  },
};
