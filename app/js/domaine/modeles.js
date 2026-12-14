// Modèles de l'app, calqués sur les modèles SwiftData de RefLexionKit et la version Android.
// Objets simples et immuables par convention (on copie avec { ...objet, champ }).
// Les relations sont des identifiants ; les valeurs énumérées restent en texte brut.

import {
  Competition, RoleArbitre, SystemeArbitrage, StatutMatch, Periode, ZoneGlace, Verdict,
  CategorieAction, OrigineTrajet, OrigineAnnotation, EtatAnalyseIA,
} from './enumerations.js';
import { nouvelIdentifiant, maintenant, Coordonnees, Saison } from './temps.js';

export const Reglages = (o = {}) => ({
  identifiant: nouvelIdentifiant(), adresseDomicile: '', latitudeDomicile: 0, longitudeDomicile: 0,
  tauxKilometrique: 0.35, heureRappelVeille: 19, margeAvantCoupEnvoiMinutes: 90, delaiRappelAnalyseHeures: 2,
  catalogueInitialise: false, patinoiresInitialisees: false, ...o,
});
export const domicile = (r) => (r.latitudeDomicile !== 0 || r.longitudeDomicile !== 0 ? new Coordonnees(r.latitudeDomicile, r.longitudeDomicile) : null);

export const BaremeIndemnite = (o = {}) => ({
  identifiant: nouvelIdentifiant(), anneeDebutSaison: 2026, competition: Competition.D1.brut,
  role: RoleArbitre.PRINCIPAL.brut, montant: 0, ...o,
});

export const Patinoire = (o = {}) => ({
  identifiant: nouvelIdentifiant(), nom: '', ville: '', adresse: '', latitude: 0, longitude: 0,
  clubResident: '', niveauClubBrut: Competition.LOISIRS.brut, modifieeParMoi: false, ...o,
});
export const niveauClub = (p) => Competition.depuis(p.niveauClubBrut) ?? Competition.LOISIRS;
export const coordonnees = (p) => new Coordonnees(p.latitude, p.longitude);
export const aDesCoordonnees = (p) => p.latitude !== 0 || p.longitude !== 0;
export const nomEtVille = (p) => (p.ville === '' ? p.nom : `${p.nom}, ${p.ville}`);

export const Officiel = (o = {}) => ({
  identifiant: nouvelIdentifiant(), prenom: '', nom: '', licence: '', estSuperviseur: false, ...o,
});
export const nomComplet = (o) => [o.prenom, o.nom].filter((x) => x !== '').join(' ');

export const TypeAction = (o = {}) => ({
  identifiant: nouvelIdentifiant(), nom: '', categorieBrute: CategorieAction.AUTRE.brut,
  numeroRegle: '', lienRegle: '', ordre: 0, actif: true, ...o,
});
export const categorie = (t) => CategorieAction.depuis(t.categorieBrute) ?? CategorieAction.AUTRE;

export const Match = (o = {}) => ({
  identifiant: nouvelIdentifiant(), date: maintenant(), competitionBrute: Competition.D1.brut,
  equipeDomicile: '', equipeExterieur: '', roleBrut: RoleArbitre.PRINCIPAL.brut,
  systemeBrut: SystemeArbitrage.QUATRE.brut, statutBrut: StatutMatch.DESIGNE.brut,
  scoreDomicile: null, scoreExterieur: null, noteGlobale: null, commentaire: '', identifiantEvenement: null,
  couleurMaillotDomicile: '', couleurMaillotExterieur: '', patinoire: null, collegues: [], superviseur: null, ...o,
});
export const competition = (m) => Competition.depuis(m.competitionBrute) ?? Competition.D1;
export const role = (m) => RoleArbitre.depuis(m.roleBrut) ?? RoleArbitre.PRINCIPAL;
export const systeme = (m) => SystemeArbitrage.depuis(m.systemeBrut) ?? SystemeArbitrage.QUATRE;
export const statut = (m) => StatutMatch.depuis(m.statutBrut) ?? StatutMatch.DESIGNE;
export const titre = (m) => `${m.equipeDomicile || '?'} – ${m.equipeExterieur || '?'}`;
export const scoreAffiche = (m) => (m.scoreDomicile != null && m.scoreExterieur != null ? `${m.scoreDomicile} – ${m.scoreExterieur}` : null);
export const saisonDe = (m) => Saison.de(m.date);

export const VideoMatch = (o = {}) => ({
  identifiant: nouvelIdentifiant(), titre: '', urlWeb: null, fichierLocal: null, ordre: 0, decalageChrono: 0,
  dureeConnue: null, dateAjout: maintenant(), etatAnalyseIA: EtatAnalyseIA.AUCUNE.brut, messageAnalyseIA: '',
  resumeAnalyseIA: '', dateAnalyseIA: null, match: null, ...o,
});
export const estLocale = (v) => v.fichierLocal != null;

export const AnnotationVideo = (o = {}) => ({
  identifiant: nouvelIdentifiant(), timecode: 0, periodeBrute: Periode.PREMIERE.brut, zoneBrute: ZoneGlace.ZONE_NEUTRE.brut,
  verdictBrut: Verdict.BONNE.brut, estErreurMajeure: false, estQualifiee: false, noteTexte: '', noteVocaleBase64: null,
  dureeNoteVocale: null, dateCreation: maintenant(), origineBrute: OrigineAnnotation.MANUELLE.brut, aValider: false,
  confianceIA: null, explicationIA: '', horlogeMatch: null, match: null, video: null, typeAction: null, ...o,
});
export const periode = (a) => Periode.depuis(a.periodeBrute) ?? Periode.PREMIERE;
export const zone = (a) => ZoneGlace.depuis(a.zoneBrute) ?? ZoneGlace.ZONE_NEUTRE;
export const verdict = (a) => Verdict.depuis(a.verdictBrut) ?? Verdict.BONNE;
export const origine = (a) => OrigineAnnotation.depuis(a.origineBrute) ?? OrigineAnnotation.MANUELLE;
export const estPropositionIA = (a) => origine(a) === OrigineAnnotation.IA && a.aValider;

export const RapportSuperviseur = (o = {}) => ({
  identifiant: nouvelIdentifiant(), date: maintenant(), noteGlobale: null, commentaire: '', pointsForts: '',
  axesTravail: '', match: null, ...o,
});

export const PointRapport = (o = {}) => ({
  identifiant: nouvelIdentifiant(), verdictBrut: Verdict.BONNE.brut, commentaire: '', timecode: null,
  rapport: null, typeAction: null, ...o,
});

/** Conservé uniquement pour relire et réécrire les sauvegardes iOS (les frais ne sont plus gérés). */
export const Deplacement = (o = {}) => ({
  identifiant: nouvelIdentifiant(), origine: OrigineTrajet.DOMICILE.brut, kmAllerRetour: 0, dureeAllerSecondes: 0,
  peages: 0, repas: 0, hebergement: 0, autresFrais: 0, estConducteur: true, indemniteArbitrage: 0,
  tauxKilometrique: 0, fraisRembourses: 0, match: null, covoitureurs: [], ...o,
});

/** Conservé uniquement pour relire et réécrire les sauvegardes iOS. */
export const SeanceSante = (o = {}) => ({
  identifiant: nouvelIdentifiant(), identifiantWorkout: null, debut: maintenant(), fin: maintenant(),
  distanceMetres: null, frequenceCardiaqueMoyenne: null, frequenceCardiaqueMax: null, calories: null, match: null, ...o,
});

export const TABLES = [
  'reglages', 'baremes', 'patinoires', 'officiels', 'typesAction', 'matchs', 'videos',
  'annotations', 'rapports', 'pointsRapport', 'deplacements', 'seancesSante',
];

/** Toutes les données d'un utilisateur. */
export const Base = (o = {}) => {
  const b = {};
  for (const t of TABLES) b[t] = o[t] ?? [];
  return b;
};

const trouver = (liste, id) => (id == null ? null : liste.find((x) => x.identifiant === id) ?? null);

export const reglagesCourants = (b) => b.reglages[0] ?? Reglages();
export const matchDe = (b, id) => trouver(b.matchs, id);
export const patinoireDe = (b, id) => trouver(b.patinoires, id);
export const officielDe = (b, id) => trouver(b.officiels, id);
export const typeDe = (b, id) => trouver(b.typesAction, id);
export const videoDe = (b, id) => trouver(b.videos, id);
export const annotationDe = (b, id) => trouver(b.annotations, id);
export const annotationsDe = (b, match) => b.annotations.filter((a) => a.match === match);
export const videosDe = (b, match) => b.videos.filter((v) => v.match === match).sort((x, y) => x.ordre - y.ordre);
export const matchsDe = (b, patinoire) => b.matchs.filter((m) => m.patinoire === patinoire);
export const rapportDe = (b, match) => b.rapports.find((r) => r.match === match) ?? null;
export const pointsDe = (b, rapport) => b.pointsRapport.filter((p) => p.rapport === rapport);

export function avecReglages(b, transformation) {
  const actuels = reglagesCourants(b);
  const nouveaux = transformation(actuels);
  if (b.reglages.length === 0) return { ...b, reglages: [nouveaux] };
  return { ...b, reglages: b.reglages.map((r) => (r.identifiant === actuels.identifiant ? nouveaux : r)) };
}

function remplacer(b, table, objet) {
  const liste = b[table];
  const existe = liste.some((x) => x.identifiant === objet.identifiant);
  return { ...b, [table]: existe ? liste.map((x) => (x.identifiant === objet.identifiant ? objet : x)) : [...liste, objet] };
}

export const remplacerMatch = (b, m) => remplacer(b, 'matchs', m);
export const remplacerPatinoire = (b, p) => remplacer(b, 'patinoires', p);
export const remplacerAnnotation = (b, a) => remplacer(b, 'annotations', a);
export const remplacerVideo = (b, v) => remplacer(b, 'videos', v);
export const remplacerType = (b, t) => remplacer(b, 'typesAction', t);
export const remplacerRapport = (b, r) => remplacer(b, 'rapports', r);
export const remplacerPoint = (b, p) => remplacer(b, 'pointsRapport', p);
export const remplacerOfficiel = (b, o) => remplacer(b, 'officiels', o);

/** Suppression en cascade, comme les règles SwiftData. */
export function supprimerMatch(b, id) {
  const rapportsSupprimes = new Set(b.rapports.filter((r) => r.match === id).map((r) => r.identifiant));
  return {
    ...b,
    matchs: b.matchs.filter((m) => m.identifiant !== id),
    videos: b.videos.filter((v) => v.match !== id),
    annotations: b.annotations.filter((a) => a.match !== id),
    rapports: b.rapports.filter((r) => r.match !== id),
    pointsRapport: b.pointsRapport.filter((p) => !rapportsSupprimes.has(p.rapport)),
    deplacements: b.deplacements.filter((d) => d.match !== id),
    seancesSante: b.seancesSante.filter((s) => s.match !== id),
  };
}

export const supprimerVideo = (b, id) => ({
  ...b, videos: b.videos.filter((v) => v.identifiant !== id), annotations: b.annotations.filter((a) => a.video !== id),
});

export const supprimerType = (b, id) => ({
  ...b,
  typesAction: b.typesAction.filter((t) => t.identifiant !== id),
  annotations: b.annotations.map((a) => (a.typeAction === id ? { ...a, typeAction: null } : a)),
  pointsRapport: b.pointsRapport.map((p) => (p.typeAction === id ? { ...p, typeAction: null } : p)),
});

export const supprimerAnnotation = (b, id) => ({ ...b, annotations: b.annotations.filter((a) => a.identifiant !== id) });
