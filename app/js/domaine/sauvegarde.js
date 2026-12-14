// Sauvegarde au même format que `SauvegardeJSON.swift` (version 2) et la version Android :
// un fichier exporté sur l'iPhone ou Android se restaure ici, et inversement.
// Les dates sont des secondes depuis le 1er janvier 2001, comme le JSONEncoder d'Apple.

import { EtatAnalyseIA, OrigineAnnotation, etatIAEnCours } from './enumerations.js';
import { maintenant } from './temps.js';
import * as M from './modeles.js';

export const VERSION_FORMAT = 2;
const DECALAGE_2001 = 978307200;
/** `Date.distantPast` d'Apple, en secondes depuis 2001. */
const PASSE_LOINTAIN = -63114076800;

export class ErreurSauvegarde extends Error {
  constructor(message, version = null) {
    super(message);
    this.version = version;
  }
}
export const illisible = () => new ErreurSauvegarde('Le fichier de sauvegarde est illisible.');
export const versionInconnue = (v) => new ErreurSauvegarde(`Format de sauvegarde ${v} non pris en charge par cette version de l'app.`, v);

export const dateVersJson = (ms) => ms / 1000 - DECALAGE_2001;
export const dateDepuisJson = (s) => Math.round((s + DECALAGE_2001) * 1000);

// ---------- JSON (clés triées et « \/ », comme le JSONEncoder d'Apple) ----------

/** Nombre en notation décimale simple, sans exposant. */
export function nombre(d) {
  if (!Number.isFinite(d)) throw new ErreurSauvegarde('Nombre non fini');
  if (Number.isInteger(d) && Math.abs(d) < 1e15) return String(d);
  const s = String(d);
  if (!/e/i.test(s)) return s;
  const [mantisse, exp] = s.toLowerCase().split('e');
  const negatif = mantisse.startsWith('-');
  const [entiere, frac = ''] = mantisse.replace('-', '').split('.');
  const chiffres = entiere + frac;
  let point = entiere.length + Number(exp);
  let r;
  if (point <= 0) r = '0.' + '0'.repeat(-point) + chiffres;
  else if (point >= chiffres.length) r = chiffres + '0'.repeat(point - chiffres.length);
  else r = chiffres.slice(0, point) + '.' + chiffres.slice(point);
  r = r.replace(/^0+(?=\d)/, '');
  if (r.includes('.')) r = r.replace(/0+$/, '').replace(/\.$/, '');
  return (negatif ? '-' : '') + r;
}

function chaine(s) {
  let r = '"';
  for (const c of s) {
    const code = c.codePointAt(0);
    if (c === '"') r += '\\"';
    else if (c === '\\') r += '\\\\';
    else if (c === '/') r += '\\/';
    else if (c === '\n') r += '\\n';
    else if (c === '\r') r += '\\r';
    else if (c === '\t') r += '\\t';
    else if (c === '\b') r += '\\b';
    else if (c === '\f') r += '\\f';
    else if (code < 0x20) r += '\\u' + code.toString(16).padStart(4, '0');
    else r += c;
  }
  return r + '"';
}

export function ecrireJson(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return nombre(v);
  if (typeof v === 'string') return chaine(v);
  if (Array.isArray(v)) return '[' + v.map(ecrireJson).join(',') + ']';
  if (typeof v === 'object') {
    const cles = Object.keys(v).filter((k) => v[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return '{' + cles.map((k) => chaine(k) + ':' + ecrireJson(v[k])).join(',') + '}';
  }
  throw new ErreurSauvegarde(`Type non pris en charge : ${typeof v}`);
}

// ---------- Export ----------

/** Retire les valeurs nulles, comme `encodeIfPresent`. */
function objet(paires) {
  const o = {};
  for (const [k, v] of Object.entries(paires)) if (v !== null && v !== undefined) o[k] = v;
  return o;
}

const dateOpt = (ms) => (ms == null ? null : dateVersJson(ms));

export const encodeurs = {
  reglages: (r) => objet({
    identifiant: r.identifiant, adresseDomicile: r.adresseDomicile, latitudeDomicile: r.latitudeDomicile,
    longitudeDomicile: r.longitudeDomicile, tauxKilometrique: r.tauxKilometrique, heureRappelVeille: r.heureRappelVeille,
    margeAvantCoupEnvoiMinutes: r.margeAvantCoupEnvoiMinutes, delaiRappelAnalyseHeures: r.delaiRappelAnalyseHeures,
    catalogueInitialise: r.catalogueInitialise, patinoiresInitialisees: r.patinoiresInitialisees,
  }),
  baremes: (b) => objet({ identifiant: b.identifiant, anneeDebutSaison: b.anneeDebutSaison, competition: b.competition, role: b.role, montant: b.montant }),
  patinoires: (p) => objet({
    identifiant: p.identifiant, nom: p.nom, ville: p.ville, adresse: p.adresse, latitude: p.latitude, longitude: p.longitude,
    clubResident: p.clubResident, niveauClub: p.niveauClubBrut, modifieeParMoi: p.modifieeParMoi,
  }),
  officiels: (o) => objet({ identifiant: o.identifiant, prenom: o.prenom, nom: o.nom, licence: o.licence, estSuperviseur: o.estSuperviseur }),
  typesAction: (t) => objet({
    identifiant: t.identifiant, nom: t.nom, categorie: t.categorieBrute, numeroRegle: t.numeroRegle,
    lienRegle: t.lienRegle, ordre: t.ordre, actif: t.actif,
  }),
  matchs: (m) => objet({
    identifiant: m.identifiant, date: dateVersJson(m.date), competition: m.competitionBrute, equipeDomicile: m.equipeDomicile,
    equipeExterieur: m.equipeExterieur, role: m.roleBrut, systeme: m.systemeBrut, statut: m.statutBrut,
    scoreDomicile: m.scoreDomicile, scoreExterieur: m.scoreExterieur, noteGlobale: m.noteGlobale, commentaire: m.commentaire,
    identifiantEvenement: m.identifiantEvenement, couleurMaillotDomicile: m.couleurMaillotDomicile,
    couleurMaillotExterieur: m.couleurMaillotExterieur, patinoire: m.patinoire, collegues: m.collegues, superviseur: m.superviseur,
  }),
  videos: (v) => objet({
    identifiant: v.identifiant, titre: v.titre, urlWeb: v.urlWeb, fichierLocal: v.fichierLocal, ordre: v.ordre,
    decalageChrono: v.decalageChrono, dureeConnue: v.dureeConnue, dateAjout: dateVersJson(v.dateAjout),
    etatAnalyseIA: v.etatAnalyseIA, messageAnalyseIA: v.messageAnalyseIA, resumeAnalyseIA: v.resumeAnalyseIA,
    dateAnalyseIA: dateOpt(v.dateAnalyseIA), match: v.match,
  }),
  annotations: (a) => objet({
    identifiant: a.identifiant, timecode: a.timecode, periode: a.periodeBrute, zone: a.zoneBrute, verdict: a.verdictBrut,
    estErreurMajeure: a.estErreurMajeure, estQualifiee: a.estQualifiee, noteTexte: a.noteTexte,
    noteVocaleBase64: a.noteVocaleBase64, dureeNoteVocale: a.dureeNoteVocale, dateCreation: dateVersJson(a.dateCreation),
    origine: a.origineBrute, aValider: a.aValider, confianceIA: a.confianceIA, explicationIA: a.explicationIA,
    horlogeMatch: a.horlogeMatch, match: a.match, video: a.video, typeAction: a.typeAction,
  }),
  rapports: (r) => objet({
    identifiant: r.identifiant, date: dateVersJson(r.date), noteGlobale: r.noteGlobale, commentaire: r.commentaire,
    pointsForts: r.pointsForts, axesTravail: r.axesTravail, match: r.match,
  }),
  pointsRapport: (p) => objet({
    identifiant: p.identifiant, verdict: p.verdictBrut, commentaire: p.commentaire, timecode: p.timecode,
    rapport: p.rapport, typeAction: p.typeAction,
  }),
  deplacements: (d) => objet({
    identifiant: d.identifiant, origine: d.origine, kmAllerRetour: d.kmAllerRetour, dureeAllerSecondes: d.dureeAllerSecondes,
    peages: d.peages, repas: d.repas, hebergement: d.hebergement, autresFrais: d.autresFrais, estConducteur: d.estConducteur,
    indemniteArbitrage: d.indemniteArbitrage, tauxKilometrique: d.tauxKilometrique, fraisRembourses: d.fraisRembourses,
    match: d.match, covoitureurs: d.covoitureurs,
  }),
  seancesSante: (s) => objet({
    identifiant: s.identifiant, identifiantWorkout: s.identifiantWorkout, debut: dateVersJson(s.debut), fin: dateVersJson(s.fin),
    distanceMetres: s.distanceMetres, frequenceCardiaqueMoyenne: s.frequenceCardiaqueMoyenne,
    frequenceCardiaqueMax: s.frequenceCardiaqueMax, calories: s.calories, match: s.match,
  }),
};

export function sauvegarde(base, dateExport) {
  const s = { version: VERSION_FORMAT, dateExport };
  for (const t of M.TABLES) s[t] = base[t].map(encodeurs[t]);
  return s;
}

export const exporter = (base, date = maintenant()) => ecrireJson(sauvegarde(base, dateVersJson(date)));

export const estVide = (base) => base.matchs.length === 0 && base.officiels.length === 0 && !base.patinoires.some((p) => p.modifieeParMoi);

const parId = (a, b) => (a.identifiant < b.identifiant ? -1 : a.identifiant > b.identifiant ? 1 : 0);

/** Empreinte SHA-256 du contenu (indépendante de l'ordre), pour savoir si les données ont changé. */
export async function empreinte(base) {
  const trie = {};
  for (const t of M.TABLES) trie[t] = [...base[t]].sort(parId);
  trie.matchs = trie.matchs.map((m) => ({ ...m, collegues: [...m.collegues].sort() }));
  trie.deplacements = trie.deplacements.map((d) => ({ ...d, covoitureurs: [...d.covoitureurs].sort() }));
  const octets = new TextEncoder().encode(ecrireJson(sauvegarde(trie, PASSE_LOINTAIN)));
  const hache = await crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(hache)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

// ---------- Lecture ----------

const UUID = /^[0-9a-f]{1,8}-[0-9a-f]{1,4}-[0-9a-f]{1,4}-[0-9a-f]{1,4}-[0-9a-f]{1,12}$/i;

function lecteur(o) {
  const present = (c) => o[c] !== undefined && o[c] !== null;
  const texte = (c) => { if (typeof o[c] !== 'string') throw illisible(); return o[c]; };
  const texteOpt = (c) => (present(c) ? texte(c) : null);
  const uuidValide = (s) => { if (!UUID.test(s)) throw illisible(); return s.toUpperCase(); };
  const dbl = (c) => { if (typeof o[c] !== 'number') throw illisible(); return o[c]; };
  const dblOpt = (c) => (present(c) ? dbl(c) : null);
  const entier = (c) => { if (typeof o[c] !== 'number' || !Number.isInteger(o[c])) throw illisible(); return o[c]; };
  const bool = (c) => { if (typeof o[c] !== 'boolean') throw illisible(); return o[c]; };
  return {
    texte, texteOpt, dbl, dblOpt, entier, bool,
    uuid: (c) => uuidValide(texte(c)),
    uuidOpt: (c) => (present(c) ? uuidValide(texte(c)) : null),
    entierOpt: (c) => (present(c) ? entier(c) : null),
    boolOpt: (c) => (present(c) ? bool(c) : null),
    date: (c) => dateDepuisJson(dbl(c)),
    dateOpt: (c) => (present(c) ? dateDepuisJson(dbl(c)) : null),
    uuids: (c) => { if (!Array.isArray(o[c])) throw illisible(); return o[c].map((x) => { if (typeof x !== 'string') throw illisible(); return uuidValide(x); }); },
  };
}

export const decodeurs = {
  reglages: (o) => { const l = lecteur(o); return M.Reglages({
    identifiant: l.uuid('identifiant'), adresseDomicile: l.texte('adresseDomicile'), latitudeDomicile: l.dbl('latitudeDomicile'),
    longitudeDomicile: l.dbl('longitudeDomicile'), tauxKilometrique: l.dbl('tauxKilometrique'), heureRappelVeille: l.entier('heureRappelVeille'),
    margeAvantCoupEnvoiMinutes: l.entier('margeAvantCoupEnvoiMinutes'), delaiRappelAnalyseHeures: l.entier('delaiRappelAnalyseHeures'),
    catalogueInitialise: l.bool('catalogueInitialise'), patinoiresInitialisees: l.bool('patinoiresInitialisees'),
  }); },
  baremes: (o) => { const l = lecteur(o); return M.BaremeIndemnite({
    identifiant: l.uuid('identifiant'), anneeDebutSaison: l.entier('anneeDebutSaison'), competition: l.texte('competition'),
    role: l.texte('role'), montant: l.dbl('montant'),
  }); },
  patinoires: (o) => { const l = lecteur(o); return M.Patinoire({
    identifiant: l.uuid('identifiant'), nom: l.texte('nom'), ville: l.texte('ville'), adresse: l.texte('adresse'),
    latitude: l.dbl('latitude'), longitude: l.dbl('longitude'), clubResident: l.texte('clubResident'),
    niveauClubBrut: l.texte('niveauClub'), modifieeParMoi: l.bool('modifieeParMoi'),
  }); },
  officiels: (o) => { const l = lecteur(o); return M.Officiel({
    identifiant: l.uuid('identifiant'), prenom: l.texte('prenom'), nom: l.texte('nom'), licence: l.texte('licence'),
    estSuperviseur: l.bool('estSuperviseur'),
  }); },
  typesAction: (o) => { const l = lecteur(o); return M.TypeAction({
    identifiant: l.uuid('identifiant'), nom: l.texte('nom'), categorieBrute: l.texte('categorie'), numeroRegle: l.texte('numeroRegle'),
    lienRegle: l.texte('lienRegle'), ordre: l.entier('ordre'), actif: l.bool('actif'),
  }); },
  matchs: (o) => { const l = lecteur(o); return M.Match({
    identifiant: l.uuid('identifiant'), date: l.date('date'), competitionBrute: l.texte('competition'),
    equipeDomicile: l.texte('equipeDomicile'), equipeExterieur: l.texte('equipeExterieur'), roleBrut: l.texte('role'),
    systemeBrut: l.texte('systeme'), statutBrut: l.texte('statut'), scoreDomicile: l.entierOpt('scoreDomicile'),
    scoreExterieur: l.entierOpt('scoreExterieur'), noteGlobale: l.entierOpt('noteGlobale'), commentaire: l.texte('commentaire'),
    identifiantEvenement: l.texteOpt('identifiantEvenement'), couleurMaillotDomicile: l.texteOpt('couleurMaillotDomicile') ?? '',
    couleurMaillotExterieur: l.texteOpt('couleurMaillotExterieur') ?? '', patinoire: l.uuidOpt('patinoire'),
    collegues: l.uuids('collegues'), superviseur: l.uuidOpt('superviseur'),
  }); },
  videos: (o) => { const l = lecteur(o); return M.VideoMatch({
    identifiant: l.uuid('identifiant'), titre: l.texte('titre'), urlWeb: l.texteOpt('urlWeb'), fichierLocal: l.texteOpt('fichierLocal'),
    ordre: l.entier('ordre'), decalageChrono: l.dbl('decalageChrono'), dureeConnue: l.dblOpt('dureeConnue'), dateAjout: l.date('dateAjout'),
    etatAnalyseIA: l.texteOpt('etatAnalyseIA') ?? EtatAnalyseIA.AUCUNE.brut, messageAnalyseIA: l.texteOpt('messageAnalyseIA') ?? '',
    resumeAnalyseIA: l.texteOpt('resumeAnalyseIA') ?? '', dateAnalyseIA: l.dateOpt('dateAnalyseIA'), match: l.uuidOpt('match'),
  }); },
  annotations: (o) => { const l = lecteur(o); return M.AnnotationVideo({
    identifiant: l.uuid('identifiant'), timecode: l.dbl('timecode'), periodeBrute: l.texte('periode'), zoneBrute: l.texte('zone'),
    verdictBrut: l.texte('verdict'), estErreurMajeure: l.bool('estErreurMajeure'), estQualifiee: l.bool('estQualifiee'),
    noteTexte: l.texte('noteTexte'), noteVocaleBase64: l.texteOpt('noteVocaleBase64'), dureeNoteVocale: l.dblOpt('dureeNoteVocale'),
    dateCreation: l.date('dateCreation'), origineBrute: l.texteOpt('origine') ?? OrigineAnnotation.MANUELLE.brut,
    aValider: l.boolOpt('aValider') ?? false, confianceIA: l.dblOpt('confianceIA'), explicationIA: l.texteOpt('explicationIA') ?? '',
    horlogeMatch: l.texteOpt('horlogeMatch'), match: l.uuidOpt('match'), video: l.uuidOpt('video'), typeAction: l.uuidOpt('typeAction'),
  }); },
  rapports: (o) => { const l = lecteur(o); return M.RapportSuperviseur({
    identifiant: l.uuid('identifiant'), date: l.date('date'), noteGlobale: l.entierOpt('noteGlobale'), commentaire: l.texte('commentaire'),
    pointsForts: l.texte('pointsForts'), axesTravail: l.texte('axesTravail'), match: l.uuidOpt('match'),
  }); },
  pointsRapport: (o) => { const l = lecteur(o); return M.PointRapport({
    identifiant: l.uuid('identifiant'), verdictBrut: l.texte('verdict'), commentaire: l.texte('commentaire'),
    timecode: l.dblOpt('timecode'), rapport: l.uuidOpt('rapport'), typeAction: l.uuidOpt('typeAction'),
  }); },
  deplacements: (o) => { const l = lecteur(o); return M.Deplacement({
    identifiant: l.uuid('identifiant'), origine: l.texte('origine'), kmAllerRetour: l.dbl('kmAllerRetour'),
    dureeAllerSecondes: l.dbl('dureeAllerSecondes'), peages: l.dbl('peages'), repas: l.dbl('repas'), hebergement: l.dbl('hebergement'),
    autresFrais: l.dbl('autresFrais'), estConducteur: l.bool('estConducteur'), indemniteArbitrage: l.dbl('indemniteArbitrage'),
    tauxKilometrique: l.dbl('tauxKilometrique'), fraisRembourses: l.dbl('fraisRembourses'), match: l.uuidOpt('match'),
    covoitureurs: l.uuids('covoitureurs'),
  }); },
  seancesSante: (o) => { const l = lecteur(o); return M.SeanceSante({
    identifiant: l.uuid('identifiant'), identifiantWorkout: l.uuidOpt('identifiantWorkout'), debut: l.date('debut'), fin: l.date('fin'),
    distanceMetres: l.dblOpt('distanceMetres'), frequenceCardiaqueMoyenne: l.dblOpt('frequenceCardiaqueMoyenne'),
    frequenceCardiaqueMax: l.dblOpt('frequenceCardiaqueMax'), calories: l.dblOpt('calories'), match: l.uuidOpt('match'),
  }); },
};

/** Lit une sauvegarde (texte JSON ou objet déjà analysé), sans rien restaurer. */
export function lire(source) {
  let racine;
  try { racine = typeof source === 'string' ? JSON.parse(source) : source; } catch { throw illisible(); }
  if (racine == null || typeof racine !== 'object' || Array.isArray(racine)) throw illisible();
  if (typeof racine.version !== 'number') throw illisible();
  if (racine.version > VERSION_FORMAT) throw versionInconnue(racine.version);
  try {
    const b = {};
    for (const t of M.TABLES) {
      const l = racine[t];
      if (l === undefined || l === null) { b[t] = []; continue; }
      if (!Array.isArray(l)) throw illisible();
      b[t] = l.map((o) => {
        if (o == null || typeof o !== 'object' || Array.isArray(o)) throw illisible();
        return decodeurs[t](o);
      });
    }
    return M.Base(b);
  } catch (e) {
    if (e instanceof ErreurSauvegarde) throw e;
    throw illisible();
  }
}

/**
 * Remplace toutes les données par celles du fichier. Les vidéos locales déjà sur cet appareil
 * restent associées ; un fichier cité par la sauvegarde n'est gardé que s'il existe ici.
 */
export function importer(source, actuelle, fichierExiste = () => true) {
  const s = lire(source);
  const fichiersLocaux = new Map(actuelle.videos.filter((v) => v.fichierLocal != null).map((v) => [v.identifiant, v.fichierLocal]));
  const ids = (t) => new Set(s[t].map((x) => x.identifiant));
  const idsMatchs = ids('matchs'); const idsPatinoires = ids('patinoires'); const idsOfficiels = ids('officiels');
  const idsTypes = ids('typesAction'); const idsVideos = ids('videos'); const idsRapports = ids('rapports');
  const lien = (id, ens) => (id != null && ens.has(id) ? id : null);
  return {
    ...s,
    matchs: s.matchs.map((m) => ({
      ...m, patinoire: lien(m.patinoire, idsPatinoires), superviseur: lien(m.superviseur, idsOfficiels),
      collegues: m.collegues.filter((c) => idsOfficiels.has(c)),
    })),
    videos: s.videos.map((v) => {
      const etat = EtatAnalyseIA.depuis(v.etatAnalyseIA) ?? EtatAnalyseIA.AUCUNE;
      const enCours = etatIAEnCours(etat);
      return {
        ...v,
        fichierLocal: fichiersLocaux.get(v.identifiant) ?? (v.fichierLocal != null && fichierExiste(v.fichierLocal) ? v.fichierLocal : null),
        etatAnalyseIA: enCours ? EtatAnalyseIA.AUCUNE.brut : etat.brut,
        messageAnalyseIA: enCours ? '' : v.messageAnalyseIA,
        match: lien(v.match, idsMatchs),
      };
    }),
    annotations: s.annotations.map((a) => ({
      ...a, match: lien(a.match, idsMatchs), video: lien(a.video, idsVideos), typeAction: lien(a.typeAction, idsTypes),
    })),
    rapports: s.rapports.map((r) => ({ ...r, match: lien(r.match, idsMatchs) })),
    pointsRapport: s.pointsRapport.map((p) => ({ ...p, rapport: lien(p.rapport, idsRapports), typeAction: lien(p.typeAction, idsTypes) })),
    deplacements: s.deplacements.map((d) => ({ ...d, match: lien(d.match, idsMatchs), covoitureurs: d.covoitureurs.filter((c) => idsOfficiels.has(c)) })),
    seancesSante: s.seancesSante.map((x) => ({ ...x, match: lien(x.match, idsMatchs) })),
  };
}
