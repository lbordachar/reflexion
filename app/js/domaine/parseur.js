// Lecture d'un texte de désignation (Hockeynet, mail, événement de calendrier).
// Même logique que ParseurDesignation.swift / .kt.

import { Competition, RoleArbitre } from './enumerations.js';
import { maintenant, composantes, dateParis, avecHeureParis, plusJoursParis } from './temps.js';

// Les motifs viennent de Kotlin (option U) : \b y est une frontière de mot Unicode, ce que JavaScript ne fait pas.
const FRONTIERE = '(?:(?<=[\\p{L}\\p{N}_])(?![\\p{L}\\p{N}_])|(?<![\\p{L}\\p{N}_])(?=[\\p{L}\\p{N}_]))';
const regex = (motif, global = false) => new RegExp(motif.replaceAll('\\b', FRONTIERE), global ? 'giu' : 'iu');

const MOIS = [
  ['janvier', 1], ['f[ée]vrier', 2], ['mars', 3], ['avril', 4], ['mai', 5], ['juin', 6],
  ['juillet', 7], ['ao[uû]t', 8], ['septembre', 9], ['octobre', 10], ['novembre', 11], ['d[ée]cembre', 12],
];

const COMPETITIONS = [
  [Competition.MAGNUS, 'ligue\\s+magnus|magnus'],
  [Competition.D1, 'division\\s*1|\\bd\\s?1\\b'],
  [Competition.D2, 'division\\s*2|\\bd\\s?2\\b'],
  [Competition.D3, 'division\\s*3|\\bd\\s?3\\b'],
  [Competition.U20, '\\bu\\s?20\\b'],
  [Competition.U17, '\\bu\\s?17\\b'],
  [Competition.U15, '\\bu\\s?15\\b'],
  [Competition.U13, '\\bu\\s?13\\b'],
  [Competition.U11, '\\bu\\s?11\\b'],
  [Competition.FEMININES, 'f[ée]minines?|\\bfém\\.?'],
  [Competition.LOISIRS, 'loisirs?'],
];

/** Correspondance : début, fin (exclue) et groupes capturés. */
function correspondance(motif, texte) {
  const m = regex(motif).exec(texte);
  if (!m) return null;
  return { debut: m.index, fin: m.index + m[0].length, groupes: m.slice(1).map((g) => g ?? null) };
}

const capture = (motif, texte) => correspondance(motif, texte)?.groupes[0] ?? null;
const retirer = (texte, c) => texte.slice(0, c.debut) + texte.slice(c.fin);
const entier = (s) => (s != null && /^\d+$/.test(s) ? parseInt(s, 10) : null);

const BORDS = '-–—/:,;.|()[]';
const estBord = (c) => /\s/u.test(c) || BORDS.includes(c);

function nettoyer(texte) {
  const t = texte.replace(/\(\s*\)|\[\s*\]/gu, '').replace(/\s+/gu, ' ');
  const cars = [...t];
  let d = 0; let f = cars.length;
  while (d < f && estBord(cars[d])) d++;
  while (f > d && estBord(cars[f - 1])) f--;
  return cars.slice(d, f).join('');
}

function construire(jour, mois, annee, reference) {
  if (jour < 1 || jour > 31 || mois < 1 || mois > 12) return null;
  const creer = (a) => dateParis(a, mois, jour, 12, 0);
  if (annee != null) return creer(annee < 100 ? 2000 + annee : annee);
  const anneeReference = composantes(reference).annee;
  const date = creer(anneeReference);
  if (date == null) return null;
  const hier = plusJoursParis(reference, -1);
  return date < hier ? creer(anneeReference + 1) : date;
}

function chercherDate(texte, reference) {
  const c = correspondance('\\b(\\d{1,2})[/.\\-](\\d{1,2})(?:[/.\\-](\\d{2,4}))?\\b', texte);
  if (c) {
    const jour = entier(c.groupes[0]);
    const mois = entier(c.groupes[1]);
    if (jour != null && mois != null) {
      const d = construire(jour, mois, entier(c.groupes[2]), reference);
      if (d != null) return { date: d, c };
    }
  }
  for (const [motif, numero] of MOIS) {
    const m = correspondance('\\b(\\d{1,2})(?:er)?\\s+' + motif + '(?:\\s+(\\d{4}))?', texte);
    if (!m) continue;
    const jour = entier(m.groupes[0]);
    if (jour == null) continue;
    const d = construire(jour, numero, entier(m.groupes[1]), reference);
    if (d != null) return { date: d, c: m };
  }
  return null;
}

function chercherHeure(texte) {
  const c = correspondance('(?:\\bà\\s*)?\\b(\\d{1,2})\\s*[hH:]\\s*(\\d{2})?\\b', texte);
  if (!c) return null;
  const heure = entier(c.groupes[0]);
  if (heure == null || heure >= 24) return null;
  const minute = entier(c.groupes[1]) ?? 0;
  if (minute >= 60) return null;
  return { heure, minute, c };
}

export const ParseurDesignation = {
  analyser(texte, lieu = null, reference = maintenant()) {
    const r = {
      date: null, heureTrouvee: false, equipeDomicile: '', equipeExterieur: '',
      competition: null, role: null, patinoire: null,
    };
    const lignes = texte.split(/\r\n|[\n\r\u000B\u000C\u0085\u2028\u2029]/u).map((l) => l.trim()).filter((l) => l !== '');
    const restantes = [];
    for (const ligne of lignes) {
      let courante = ligne;
      if (r.patinoire == null) {
        const valeur = capture('^(?:lieu|patinoire|salle|site|adresse)\\s*:\\s*(.+)$', courante);
        if (valeur != null) { r.patinoire = nettoyer(valeur); continue; }
      }
      if (r.competition == null) {
        for (const [comp, motif] of COMPETITIONS) {
          const c = correspondance(motif, courante);
          if (c) { r.competition = comp; courante = retirer(courante, c); break; }
        }
      }
      if (r.role == null) {
        const ligneJuge = correspondance('juge(?:-arbitre)?\\s+de\\s+ligne|arbitre\\s+de\\s+ligne|linesman|\\bjdl\\b', courante);
        if (ligneJuge) { r.role = RoleArbitre.LIGNE; courante = retirer(courante, ligneJuge); } else {
          const principal = correspondance('arbitre\\s+principal|referee|\\bprincipal\\b|\\barbitre\\b', courante);
          if (principal) { r.role = RoleArbitre.PRINCIPAL; courante = retirer(courante, principal); }
        }
      }
      if (r.date == null) {
        const d = chercherDate(courante, reference);
        if (d) { r.date = d.date; courante = retirer(courante, d.c); }
      }
      const h = chercherHeure(courante);
      if (h) {
        if (!r.heureTrouvee && r.date != null) {
          r.date = avecHeureParis(r.date, h.heure, h.minute);
          r.heureTrouvee = true;
        }
        courante = retirer(courante, h.c);
      }
      courante = courante.replace(regex('\\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\b', true), '');
      restantes.push(courante);
    }

    if (!r.heureTrouvee && r.date != null) r.date = avecHeureParis(r.date, 20, 0);

    for (const ligne of restantes) {
      const nettoyee = nettoyer(ligne.replace(regex('(?:match|rencontre)\\s*:', true), ''));
      const sep = correspondance('\\s+(?:-|–|—|vs\\.?|contre|/)\\s+', nettoyee);
      if (!sep) continue;
      const domicile = nettoyer(nettoyee.slice(0, sep.debut));
      let suite = nettoyee.slice(sep.fin);
      const fin = correspondance('\\s+(?:-|–|—|/|\\()\\s*', suite);
      if (fin) suite = suite.slice(0, fin.debut);
      const exterieur = nettoyer(suite);
      if (domicile !== '' && exterieur !== '') {
        r.equipeDomicile = domicile;
        r.equipeExterieur = exterieur;
        break;
      }
    }

    if (lieu != null && lieu.trim() !== '') {
      r.patinoire = nettoyer(lieu);
    } else if (r.patinoire == null) {
      for (const ligne of lignes) {
        const valeur = capture('(patinoire\\s+.+)$', ligne);
        if (valeur != null) { r.patinoire = nettoyer(valeur); break; }
      }
    }
    return r;
  },
};
