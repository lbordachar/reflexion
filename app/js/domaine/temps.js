// Dates (fuseau Europe/Paris), saisons, timecodes, normalisation de texte.

export const PARIS = 'Europe/Paris';

export function nouvelIdentifiant() {
  return crypto.randomUUID().toUpperCase();
}

export const maintenant = () => Date.now();

const formats = new Map();
function format(zone) {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
    });
    formats.set(zone, f);
  }
  return f;
}

const JOURS = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Composantes d'un instant dans un fuseau (Paris par défaut). */
export function composantes(ms, zone = PARIS) {
  const p = {};
  for (const { type, value } of format(zone).formatToParts(new Date(ms))) p[type] = value;
  return {
    annee: +p.year, mois: +p.month, jour: +p.day,
    heure: +p.hour % 24, minute: +p.minute, seconde: +p.second, jourSemaine: JOURS[p.weekday],
  };
}

/** Instant correspondant à une date et une heure locales du fuseau, ou null si la date n'existe pas. */
export function dateZone(zone, annee, mois, jour, heure = 0, minute = 0, seconde = 0) {
  const verif = new Date(Date.UTC(annee, mois - 1, jour));
  if (verif.getUTCFullYear() !== annee || verif.getUTCMonth() !== mois - 1 || verif.getUTCDate() !== jour) return null;
  const cible = Date.UTC(annee, mois - 1, jour, heure, minute, seconde);
  let essai = cible;
  for (let i = 0; i < 3; i++) {
    const c = composantes(essai, zone);
    const ecart = Date.UTC(c.annee, c.mois - 1, c.jour, c.heure, c.minute, c.seconde) - cible;
    if (ecart === 0) break;
    essai -= ecart;
  }
  return essai;
}

export const dateParis = (a, m, j, h = 0, mi = 0) => dateZone(PARIS, a, m, j, h, mi);

/** Change l'heure d'un instant en gardant son jour à Paris. */
export function avecHeureParis(ms, heure, minute = 0) {
  const c = composantes(ms);
  return dateParis(c.annee, c.mois, c.jour, heure, minute);
}

/** Décale un instant d'un nombre de jours calendaires à Paris (même heure locale). */
export function plusJoursParis(ms, jours) {
  const c = composantes(ms);
  const d = new Date(Date.UTC(c.annee, c.mois - 1, c.jour + jours));
  return dateZone(PARIS, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), c.heure, c.minute, c.seconde);
}

export class Saison {
  constructor(anneeDebut) { this.anneeDebut = anneeDebut; }
  get libelle() { return `${this.anneeDebut}-${this.anneeDebut + 1}`; }
  get debut() { return dateParis(this.anneeDebut, 9, 1); }
  get fin() { return dateParis(this.anneeDebut + 1, 9, 1); }
  contient(date) { return date >= this.debut && date < this.fin; }
  egale(autre) { return autre != null && autre.anneeDebut === this.anneeDebut; }
  static de(date) {
    const c = composantes(date);
    return new Saison(c.mois >= 9 ? c.annee : c.annee - 1);
  }
  static get courante() { return Saison.de(maintenant()); }
}

export class Coordonnees {
  constructor(latitude, longitude) { this.latitude = latitude; this.longitude = longitude; }
  distanceVolOiseau(autre) {
    const rayon = 6371000;
    const rad = (d) => (d * Math.PI) / 180;
    const lat1 = rad(this.latitude);
    const lat2 = rad(autre.latitude);
    const dLat = lat2 - lat1;
    const dLon = rad(autre.longitude - this.longitude);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return rayon * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}

const deux = (n) => String(n).padStart(2, '0');

export const Timecode = {
  /** Format du package : « 1:15 », « 1:02:05 ». */
  format(secondes) {
    if (!Number.isFinite(secondes) || secondes < 0) return '0:00';
    const total = Math.floor(secondes);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${deux(m)}:${deux(s)}` : `${m}:${deux(s)}`;
  },
  /** Format de l'app : « 01:15 », « 1:02:05 ». */
  court(secondes) {
    const total = Number.isFinite(secondes) ? Math.floor(Math.max(0, secondes)) : 0;
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${deux(m)}:${deux(s)}` : `${deux(m)}:${deux(s)}`;
  },
  precis(secondes) {
    const dixiemes = Math.floor(Math.max(0, secondes) * 10) % 10;
    return `${Timecode.court(secondes)}.${dixiemes}`;
  },
  analyser(texte) {
    const parties = texte.split(':').map((p) => {
      const t = p.trim().replace(',', '.');
      return t === '' || !/^[0-9]*\.?[0-9]*$/.test(t) ? null : Number(t);
    });
    if (parties.length === 0 || parties.length > 3 || parties.some((v) => v == null || Number.isNaN(v) || v < 0)) return null;
    return parties.reduce((acc, v) => acc * 60 + v, 0);
  },
};

/** Équivalent de `folding(.diacriticInsensitive, .caseInsensitive)`. */
export const normalise = (s) => s.normalize('NFD').replace(/\p{Mn}+/gu, '').toLocaleLowerCase('fr');

export const pourcentage = (valeur) => (valeur == null ? '–' : `${Math.round(valeur * 100)} %`);
