// Bilans, horaires, comparaison avec le superviseur, recherche de patinoire.

import { StatutMatch, Verdict, CategorieAction, Competition } from './enumerations.js';
import { Saison, composantes, maintenant, normalise, pourcentage, plusJoursParis, avecHeureParis } from './temps.js';
import { statut, verdict, annotationsDe, matchsDe, niveauClub } from './modeles.js';

// ---------- Bilan de saison (sans les finances) ----------

export const MatchPourResume = (date, statutMatch, verdictsQualifies) => ({ date, statut: statutMatch, verdictsQualifies });

const zoneLocale = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const ResumeWidget = {
  /** Bilan d'un mois (même mois civil que `mois`, dans le fuseau `zone`). */
  calculerMois(matchs, mois, zone = zoneLocale(), instant = maintenant()) {
    const cible = composantes(mois, zone);
    return resumer(matchs.filter((m) => {
      const d = composantes(m.date, zone);
      return d.annee === cible.annee && d.mois === cible.mois;
    }), instant);
  },
  /** Bilan d'une saison entière (matchs joués ou passés, hors annulés). */
  calculerSaison(matchs, saison, instant = maintenant()) {
    return resumer(matchs.filter((m) => Saison.de(m.date).anneeDebut === saison.anneeDebut), instant);
  },
  /** Joué s'il est marqué « Joué », ou resté « Désigné » alors qu'il a commencé il y a plus de 3 h. */
  estJoue(m, instant = maintenant()) {
    return m.statut === StatutMatch.JOUE || (m.statut === StatutMatch.DESIGNE && m.date < instant - 3 * 3600000);
  },
  depuis(match, base) {
    return MatchPourResume(match.date, statut(match), annotationsDe(base, match.identifiant).filter((a) => a.estQualifiee).map(verdict));
  },
};

function resumer(matchs, instant) {
  const joues = matchs.filter((m) => ResumeWidget.estJoue(m, instant));
  const verdicts = joues.flatMap((m) => m.verdictsQualifies);
  const taux = verdicts.length === 0 ? null : verdicts.filter((v) => v === Verdict.BONNE).length / verdicts.length;
  return { matchsJoues: joues.length, tauxBonnesDecisions: taux };
}

// ---------- Bilan par patinoire ----------

export const CategorieBilan = Object.freeze({
  AUCUN_MATCH: { cle: 'AUCUN_MATCH', libelle: 'Aucun match' },
  NON_EVALUE: { cle: 'NON_EVALUE', libelle: 'Non évalué' },
  BON: { cle: 'BON', libelle: 'Bon' },
  MOYEN: { cle: 'MOYEN', libelle: 'Moyen' },
  A_TRAVAILLER: { cle: 'A_TRAVAILLER', libelle: 'À travailler' },
});

export class BilanPatinoire {
  static SEUIL_BON = 0.10;
  static SEUIL_MOYEN = 0.25;

  constructor(matchsJoues, decisionsAnnotees, erreurs) {
    this.matchsJoues = matchsJoues;
    this.decisionsAnnotees = decisionsAnnotees;
    this.erreurs = erreurs;
  }

  get tauxErreurs() { return this.decisionsAnnotees > 0 ? this.erreurs / this.decisionsAnnotees : null; }

  get categorie() {
    if (this.matchsJoues <= 0) return CategorieBilan.AUCUN_MATCH;
    const taux = this.tauxErreurs;
    if (taux == null) return CategorieBilan.NON_EVALUE;
    if (taux <= BilanPatinoire.SEUIL_BON) return CategorieBilan.BON;
    if (taux <= BilanPatinoire.SEUIL_MOYEN) return CategorieBilan.MOYEN;
    return CategorieBilan.A_TRAVAILLER;
  }

  get resume() {
    let texte = this.matchsJoues === 0 ? 'Aucun match' : `${this.matchsJoues} ${this.matchsJoues > 1 ? 'matchs' : 'match'}`;
    const t = this.tauxErreurs;
    if (t != null) texte += `, ${pourcentage(t)} d'erreurs`;
    return texte;
  }

  static calculer(matchs, annotations) {
    let joues = 0; let annotees = 0; let erreurs = 0;
    for (const m of matchs) {
      if (statut(m) !== StatutMatch.JOUE) continue;
      joues += 1;
      for (const a of annotations(m)) {
        if (!a.estQualifiee) continue;
        annotees += 1;
        if (verdict(a) === Verdict.MAUVAISE) erreurs += 1;
      }
    }
    return new BilanPatinoire(joues, annotees, erreurs);
  }

  static de(patinoire, base) {
    return BilanPatinoire.calculer(matchsDe(base, patinoire.identifiant), (m) => annotationsDe(base, m.identifiant));
  }
}

// ---------- Horaires ----------

export class HoraireDepart {
  static DUREE_MATCH_MINUTES = 150;

  constructor(coupEnvoi, dureeTrajetSecondes, margeMinutes) {
    this.coupEnvoi = coupEnvoi;
    this.dureeTrajetSecondes = dureeTrajetSecondes;
    this.margeMinutes = margeMinutes;
  }

  get depart() {
    if (this.dureeTrajetSecondes == null) return null;
    return this.coupEnvoi - Math.trunc(this.dureeTrajetSecondes * 1000) - this.margeMinutes * 60000;
  }

  static rappelVeille(coupEnvoi, heure) {
    return avecHeureParis(plusJoursParis(coupEnvoi, -1), Math.min(23, Math.max(0, heure)), 0);
  }

  static rappelAnalyse(coupEnvoi, delaiHeures) {
    return coupEnvoi + (HoraireDepart.DUREE_MATCH_MINUTES + delaiHeures * 60) * 60000;
  }

  /** Estimation sans service d'itinéraire : distance à vol d'oiseau × 1,3, à 90 km/h. */
  static trajetEstime(depuis, vers) {
    const distance = depuis.distanceVolOiseau(vers) * 1.3;
    return { distanceMetres: distance, dureeSecondes: distance / 25 };
  }
}

// ---------- Comparaison avec le superviseur ----------

export const ElementVerdict = (cleType, nomType, categorieAction, v) => ({ cleType, nomType, categorie: categorieAction, verdict: v });

export const IssueComparaison = Object.freeze({
  ACCORD: 'ACCORD', DESACCORD_LEGER: 'DESACCORD_LEGER', DESACCORD_FORT: 'DESACCORD_FORT',
  SEULEMENT_MOI: 'SEULEMENT_MOI', SEULEMENT_SUPERVISEUR: 'SEULEMENT_SUPERVISEUR',
});
export const estComparable = (i) => i === 'ACCORD' || i === 'DESACCORD_LEGER' || i === 'DESACCORD_FORT';
export const estDesaccord = (i) => i === 'DESACCORD_LEGER' || i === 'DESACCORD_FORT';

function grouper(liste, cle) {
  const m = new Map();
  for (const x of liste) {
    const k = cle(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

const comparerTextes = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const ComparateurSuperviseur = {
  comparer(moi, superviseur) {
    const groupesMoi = grouper(moi, (e) => e.cleType);
    const groupesSup = grouper(superviseur, (e) => e.cleType);
    const cles = [...new Set([...groupesMoi.keys(), ...groupesSup.keys()])];
    const lignesType = cles.map((cle) => {
      const a = groupesMoi.get(cle) ?? [];
      const b = groupesSup.get(cle) ?? [];
      const ref = a[0] ?? b[0];
      return ligne(cle, ref.nomType, ref.categorie, a.map((e) => e.verdict), b.map((e) => e.verdict), null);
    }).sort((x, y) => x.categorie.ordinal - y.categorie.ordinal || comparerTextes(x.libelle, y.libelle));

    const accords = lignesType.filter((l) => l.issue === IssueComparaison.ACCORD).length;
    const desaccords = lignesType.filter((l) => estDesaccord(l.issue)).length;

    const lignesCategorie = [];
    for (const c of CategorieAction.entries) {
      const a = moi.filter((e) => e.categorie === c).map((e) => e.verdict);
      const b = superviseur.filter((e) => e.categorie === c).map((e) => e.verdict);
      if (a.length === 0 && b.length === 0) continue;
      const types = lignesType.filter((l) => l.categorie === c && estComparable(l.issue));
      const taux = types.length === 0 ? null : types.filter((l) => l.issue === IssueComparaison.ACCORD).length / types.length;
      lignesCategorie.push(ligne(c.brut, c.libelle, c, a, b, taux));
    }
    const comparables = accords + desaccords;
    return {
      parType: lignesType, parCategorie: lignesCategorie, accords, desaccords, comparables,
      tauxAccord: comparables === 0 ? null : accords / comparables,
    };
  },

  verdictDominant(verdicts) {
    if (verdicts.length === 0) return null;
    const comptes = new Map();
    for (const v of verdicts) comptes.set(v, (comptes.get(v) ?? 0) + 1);
    let meilleur = null;
    for (const [v, n] of comptes) {
      if (meilleur == null || n > meilleur[1] || (n === meilleur[1] && v.gravite > meilleur[0].gravite)) meilleur = [v, n];
    }
    return meilleur[0];
  },
};

function ligne(id, libelle, categorieAction, moi, sup, taux) {
  const vm = ComparateurSuperviseur.verdictDominant(moi);
  const vs = ComparateurSuperviseur.verdictDominant(sup);
  let issue;
  if (vm != null && vs != null) {
    const ecart = Math.abs(vm.gravite - vs.gravite);
    issue = ecart === 0 ? IssueComparaison.ACCORD : ecart === 1 ? IssueComparaison.DESACCORD_LEGER : IssueComparaison.DESACCORD_FORT;
  } else issue = vm != null ? IssueComparaison.SEULEMENT_MOI : IssueComparaison.SEULEMENT_SUPERVISEUR;
  return {
    id, libelle, categorie: categorieAction, nombreMoi: moi.length, nombreSuperviseur: sup.length,
    verdictMoi: vm, verdictSuperviseur: vs, issue, tauxAccord: taux,
  };
}

// ---------- Recherche de patinoire ----------

export const RecherchePatinoire = {
  trouver(texte, parmi) {
    const cible = normalise(texte);
    if (cible === '') return null;
    const parNom = parmi.find((p) => p.nom !== '' && cible.includes(normalise(p.nom)));
    if (parNom) return parNom;
    const parVille = parmi.filter((p) => p.ville.length >= 3 && cible.includes(normalise(p.ville)));
    if (parVille.length === 1) return parVille[0];
    return parVille.find((p) => cible.includes(normalise(p.nom))) ?? null;
  },
  resident(equipe, parmi) {
    const cible = normalise(equipe);
    if (cible.length < 3) return null;
    return parmi.find((p) => p.clubResident !== '' && (normalise(p.clubResident).includes(cible) || cible.includes(normalise(p.clubResident)))) ?? null;
  },
};

export { niveauClub, Competition };
