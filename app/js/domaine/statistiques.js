// Statistiques d'arbitrage, même logique que Statistiques.swift / Statistiques.kt.

import { Verdict, ZoneGlace, Periode, Competition, RoleArbitre, StatutMatch, CategorieAction } from './enumerations.js';
import { Saison, nouvelIdentifiant } from './temps.js';
import {
  verdict, zone, periode, estPropositionIA, categorie, titre, competition, role, statut,
  patinoireDe, annotationsDe, typeDe,
} from './modeles.js';

export const AnnotationStatistique = (v, o = {}) => ({
  verdict: v, zone: ZoneGlace.ZONE_NEUTRE, periode: Periode.PREMIERE, estErreurMajeure: false,
  estQualifiee: true, estPropositionIA: false, typeAction: null, categorie: null, ...o,
});

export const poids = (a) => (a.estErreurMajeure ? 2 : a.verdict === Verdict.MAUVAISE ? 1 : a.verdict === Verdict.DISCUTABLE ? 0.5 : 0);

export function annotationStatistiqueDepuis(a, type) {
  return AnnotationStatistique(verdict(a), {
    zone: zone(a), periode: periode(a), estErreurMajeure: a.estErreurMajeure, estQualifiee: a.estQualifiee,
    estPropositionIA: estPropositionIA(a), typeAction: type?.nom ?? null, categorie: type ? categorie(type) : null,
  });
}

export const MatchStatistiques = (o) => ({
  id: nouvelIdentifiant(), titre: '', competition: Competition.D1, role: RoleArbitre.PRINCIPAL,
  statut: StatutMatch.JOUE, patinoire: null, annotations: [], ...o,
});

const qualifiees = (m) => m.annotations.filter((a) => a.estQualifiee);
const sansPropositionsIA = (m) => ({ ...m, annotations: m.annotations.filter((a) => !a.estPropositionIA) });

export function matchStatistiquesDepuis(m, base) {
  return MatchStatistiques({
    id: m.identifiant, date: m.date, titre: titre(m), competition: competition(m), role: role(m), statut: statut(m),
    patinoire: patinoireDe(base, m.patinoire)?.nom ?? null,
    annotations: annotationsDe(base, m.identifiant).map((a) => annotationStatistiqueDepuis(a, typeDe(base, a.typeAction))),
  });
}

export const tousLesMatchs = (base) => [...base.matchs].sort((a, b) => a.date - b.date).map((m) => matchStatistiquesDepuis(m, base));

export const FiltreStatistiques = (o = {}) => ({
  saison: null, competitions: [], role: null, intervalle: null, inclurePropositionsIA: true, ...o,
});

export const filtreEstVide = (f) => f.saison == null && f.competitions.length === 0 && f.role == null && f.intervalle == null && f.inclurePropositionsIA;

export function filtreAccepte(f, match, ignorerRole = false) {
  if (f.saison != null && !f.saison.contient(match.date)) return false;
  if (f.competitions.length > 0 && !f.competitions.includes(match.competition)) return false;
  if (!ignorerRole && f.role != null && match.role !== f.role) return false;
  if (f.intervalle != null && (match.date < f.intervalle[0] || match.date > f.intervalle[1])) return false;
  return true;
}

const tauxDe = (annotations) => (annotations.length === 0 ? null : annotations.filter((a) => a.verdict === Verdict.BONNE).length / annotations.length);
const compte = (l, p) => l.reduce((n, x) => n + (p(x) ? 1 : 0), 0);
const comparerTextes = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function repartition(cle, liste) {
  const mauvaises = compte(liste, (a) => a.verdict === Verdict.MAUVAISE);
  const discutables = compte(liste, (a) => a.verdict === Verdict.DISCUTABLE);
  const decisions = liste.length;
  return {
    cle, decisions, mauvaises, discutables, erreurs: mauvaises + discutables,
    taux: decisions === 0 ? null : (decisions - mauvaises - discutables) / decisions,
  };
}

export class Statistiques {
  static FENETRE_MOYENNE = 3;
  static NOMBRE_POINTS_A_TRAVAILLER = 3;
  static PATINOIRE_INCONNUE = 'Patinoire inconnue';

  static taux(annotations) { return tauxDe(annotations); }

  static saisons(matchs) {
    const annees = [...new Set(matchs.map((m) => Saison.de(m.date).anneeDebut))].sort((a, b) => b - a);
    return annees.map((a) => new Saison(a));
  }

  static tauxMatch(m) { return tauxDe(qualifiees(m)); }

  constructor(tous, filtre = FiltreStatistiques(), minimumOccurrences = 3) {
    this.filtre = filtre;
    const analyses = (liste) => liste
      .map((m) => (filtre.inclurePropositionsIA ? m : sansPropositionsIA(m)))
      .filter((m) => m.statut !== StatutMatch.ANNULE && qualifiees(m).length > 0)
      .sort((a, b) => a.date - b.date);

    const concernes = tous.filter((m) => filtreAccepte(filtre, m) && m.statut !== StatutMatch.ANNULE).flatMap((m) => m.annotations);
    this.nonQualifiees = compte(concernes, (a) => !a.estQualifiee);
    this.propositionsIAAValider = compte(concernes, (a) => a.estPropositionIA);
    const retenus = analyses(tous.filter((m) => filtreAccepte(filtre, m)));
    this.matchs = retenus;
    const annotations = retenus.flatMap(qualifiees);

    this.nombreDecisions = annotations.length;
    this.bonnes = compte(annotations, (a) => a.verdict === Verdict.BONNE);
    this.mauvaises = compte(annotations, (a) => a.verdict === Verdict.MAUVAISE);
    this.discutables = compte(annotations, (a) => a.verdict === Verdict.DISCUTABLE);
    this.erreursMajeures = compte(annotations, (a) => a.estErreurMajeure);

    const points = [];
    const precedents = [];
    for (const m of retenus) {
      const taux = tauxDe(qualifiees(m));
      if (taux == null) continue;
      precedents.push(taux);
      const fenetre = precedents.slice(-Statistiques.FENETRE_MOYENNE);
      points.push({ id: m.id, date: m.date, titre: m.titre, taux, moyenneGlissante: fenetre.reduce((s, v) => s + v, 0) / fenetre.length });
    }
    this.evolution = points;

    const penalites = new Map();
    for (const a of annotations) {
      if (a.categorie !== CategorieAction.PENALITE || a.typeAction == null) continue;
      const l = penalites.get(a.typeAction) ?? { nom: a.typeAction, occurrences: 0, mauvaises: 0, discutables: 0 };
      penalites.set(a.typeAction, {
        ...l, occurrences: l.occurrences + 1,
        mauvaises: l.mauvaises + (a.verdict === Verdict.MAUVAISE ? 1 : 0),
        discutables: l.discutables + (a.verdict === Verdict.DISCUTABLE ? 1 : 0),
      });
    }
    this.penalites = [...penalites.values()].sort((x, y) => y.occurrences - x.occurrences || comparerTextes(x.nom, y.nom));

    this.parZone = ZoneGlace.entries.map((z) => repartition(z, annotations.filter((a) => a.zone === z)));
    this.parPeriode = Periode.entries.map((p) => repartition(p, annotations.filter((a) => a.periode === p)));

    const competitions = Competition.entries.filter((c) => retenus.some((m) => m.competition === c));
    this.parCompetition = competitions.map((c) => repartition(c, retenus.filter((m) => m.competition === c).flatMap(qualifiees)));
    const nomPatinoire = (m) => m.patinoire ?? Statistiques.PATINOIRE_INCONNUE;
    const noms = [...new Set(retenus.map(nomPatinoire))].sort(comparerTextes);
    this.parPatinoire = noms.map((n) => repartition(n, retenus.filter((m) => nomPatinoire(m) === n).flatMap(qualifiees)))
      .sort((x, y) => y.erreurs - x.erreurs || comparerTextes(x.cle, y.cle));

    const pourComparaison = analyses(tous.filter((m) => filtreAccepte(filtre, m, true)));
    this.comparaisonRoles = RoleArbitre.entries.map((r) => {
      const duRole = pourComparaison.filter((m) => m.role === r);
      const liste = duRole.flatMap(qualifiees);
      const rep = repartition(r, liste);
      return { role: r, matchs: duRole.length, decisions: rep.decisions, mauvaises: rep.mauvaises, discutables: rep.discutables, taux: rep.taux };
    });

    const parType = new Map();
    for (const a of annotations) {
      if (a.typeAction == null) continue;
      const l = parType.get(a.typeAction) ?? { typeAction: a.typeAction, occurrences: 0, mauvaises: 0, discutables: 0, erreursMajeures: 0, score: 0 };
      parType.set(a.typeAction, {
        ...l, occurrences: l.occurrences + 1,
        mauvaises: l.mauvaises + (a.verdict === Verdict.MAUVAISE ? 1 : 0),
        discutables: l.discutables + (a.verdict === Verdict.DISCUTABLE ? 1 : 0),
        erreursMajeures: l.erreursMajeures + (a.estErreurMajeure ? 1 : 0),
        score: l.score + poids(a),
      });
    }
    this.pointsATravailler = [...parType.values()]
      .filter((p) => p.occurrences >= minimumOccurrences && p.score > 0)
      .sort((x, y) => y.score - x.score || y.occurrences - x.occurrences || comparerTextes(x.typeAction, y.typeAction))
      .slice(0, Statistiques.NOMBRE_POINTS_A_TRAVAILLER);

    let actuelle = 0; let meilleure = 0;
    for (const m of retenus) {
      if (qualifiees(m).some((a) => a.estErreurMajeure)) actuelle = 0;
      else { actuelle += 1; meilleure = Math.max(meilleure, actuelle); }
    }
    this.serieActuelle = actuelle;
    this.meilleureSerie = meilleure;
  }

  get estVide() { return this.nombreDecisions === 0; }
  get nombreMatchsAnalyses() { return this.matchs.length; }
  get tauxBonnesDecisions() { return this.nombreDecisions === 0 ? null : this.bonnes / this.nombreDecisions; }
}
