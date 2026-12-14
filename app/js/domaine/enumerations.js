// Énumérations du domaine, calquées sur RefLexionKit (Swift) et la version Android.
// Chaque valeur garde son texte brut, celui des sauvegardes JSON.

function enumeration(liste) {
  const valeurs = liste.map((v, ordinal) => Object.freeze({ ...v, ordinal }));
  const parBrut = new Map(valeurs.map((v) => [v.brut, v]));
  const objet = { entries: valeurs, depuis: (brut) => parBrut.get(brut) ?? null };
  for (const v of valeurs) objet[v.cle] = v;
  return Object.freeze(objet);
}

export const Competition = enumeration([
  { cle: 'MAGNUS', brut: 'magnus', libelle: 'Ligue Magnus', libelleCourt: 'Magnus' },
  { cle: 'D1', brut: 'd1', libelle: 'Division 1', libelleCourt: 'D1' },
  { cle: 'D2', brut: 'd2', libelle: 'Division 2', libelleCourt: 'D2' },
  { cle: 'D3', brut: 'd3', libelle: 'Division 3', libelleCourt: 'D3' },
  { cle: 'U20', brut: 'u20', libelle: 'U20', libelleCourt: 'U20' },
  { cle: 'U17', brut: 'u17', libelle: 'U17', libelleCourt: 'U17' },
  { cle: 'U15', brut: 'u15', libelle: 'U15', libelleCourt: 'U15' },
  { cle: 'U13', brut: 'u13', libelle: 'U13', libelleCourt: 'U13' },
  { cle: 'U11', brut: 'u11', libelle: 'U11', libelleCourt: 'U11' },
  { cle: 'FEMININES', brut: 'feminines', libelle: 'Féminines', libelleCourt: 'Fém.' },
  { cle: 'LOISIRS', brut: 'loisirs', libelle: 'Loisirs', libelleCourt: 'Loisirs' },
]);

export const RoleArbitre = enumeration([
  { cle: 'PRINCIPAL', brut: 'principal', libelle: 'Arbitre principal' },
  { cle: 'LIGNE', brut: 'ligne', libelle: 'Juge de ligne' },
]);

export const SystemeArbitrage = enumeration([
  { cle: 'TROIS', brut: 'trois', libelle: 'Système à 3' },
  { cle: 'QUATRE', brut: 'quatre', libelle: 'Système à 4' },
]);

export const StatutMatch = enumeration([
  { cle: 'DESIGNE', brut: 'designe', libelle: 'Désigné' },
  { cle: 'JOUE', brut: 'joue', libelle: 'Joué' },
  { cle: 'ANNULE', brut: 'annule', libelle: 'Annulé' },
]);

export const Periode = enumeration([
  { cle: 'PREMIERE', brut: 'premiere', libelle: '1re période', libelleCourt: 'P1' },
  { cle: 'DEUXIEME', brut: 'deuxieme', libelle: '2e période', libelleCourt: 'P2' },
  { cle: 'TROISIEME', brut: 'troisieme', libelle: '3e période', libelleCourt: 'P3' },
  { cle: 'PROLONGATION', brut: 'prolongation', libelle: 'Prolongation', libelleCourt: 'Prol.' },
  { cle: 'TIRS_AU_BUT', brut: 'tirsAuBut', libelle: 'Tirs au but', libelleCourt: 'TAB' },
]);

export const ZoneGlace = enumeration([
  { cle: 'ZONE_EXTREMITE', brut: 'zoneExtremite', libelle: "Zone d'extrémité" },
  { cle: 'ZONE_NEUTRE', brut: 'zoneNeutre', libelle: 'Zone neutre' },
  { cle: 'LIGNE_BLEUE', brut: 'ligneBleue', libelle: 'Ligne bleue' },
  { cle: 'DEVANT_LE_BUT', brut: 'devantLeBut', libelle: 'Devant le but' },
  { cle: 'BANDES', brut: 'bandes', libelle: 'Le long des bandes' },
]);

export const Verdict = enumeration([
  { cle: 'BONNE', brut: 'bonne', libelle: 'Bonne', gravite: 0 },
  { cle: 'DISCUTABLE', brut: 'discutable', libelle: 'Discutable', gravite: 1 },
  { cle: 'MAUVAISE', brut: 'mauvaise', libelle: 'Mauvaise', gravite: 2 },
]);

export const CategorieAction = enumeration([
  { cle: 'PENALITE', brut: 'penalite', libelle: 'Pénalités' },
  { cle: 'ARRET_DE_JEU', brut: 'arretDeJeu', libelle: 'Arrêts de jeu' },
  { cle: 'POSITIONNEMENT', brut: 'positionnement', libelle: 'Positionnement' },
  { cle: 'GESTION_MATCH', brut: 'gestionMatch', libelle: 'Gestion du match' },
  { cle: 'COMMUNICATION', brut: 'communication', libelle: 'Communication' },
  { cle: 'AUTRE', brut: 'autre', libelle: 'Autre' },
]);

export const OrigineTrajet = enumeration([
  { cle: 'DOMICILE', brut: 'domicile', libelle: 'Domicile' },
  { cle: 'POSITION', brut: 'position', libelle: 'Ma position' },
]);

export const OrigineAnnotation = enumeration([
  { cle: 'MANUELLE', brut: 'manuelle' },
  { cle: 'IA', brut: 'ia' },
  { cle: 'MONTRE', brut: 'montre' },
]);

/** États de l'ancienne analyse IA, gardés pour relire et réécrire les sauvegardes iOS. */
export const EtatAnalyseIA = enumeration([
  { cle: 'AUCUNE', brut: 'aucune' }, { cle: 'PREPARATION', brut: 'preparation' },
  { cle: 'ENVOI', brut: 'envoi' }, { cle: 'TRAITEMENT', brut: 'traitement' },
  { cle: 'DETECTION', brut: 'detection' }, { cle: 'EXPERTISE', brut: 'expertise' },
  { cle: 'ENREGISTREMENT', brut: 'enregistrement' }, { cle: 'TERMINEE', brut: 'terminee' },
  { cle: 'ECHEC', brut: 'echec' },
]);

export const etatIAEnCours = (e) => e !== EtatAnalyseIA.AUCUNE && e !== EtatAnalyseIA.TERMINEE && e !== EtatAnalyseIA.ECHEC;
