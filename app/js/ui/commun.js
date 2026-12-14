// Composants communs au style iOS : barres, listes groupées, menus, feuilles, photos, schéma de la glace.

import { h } from '../../vendor/preact.mjs';
import { useState, useEffect, useRef, useMemo } from '../../vendor/hooks.mjs';
import htm from '../../vendor/htm.mjs';
import { Competition, Verdict, ZoneGlace, StatutMatch } from '../domaine/enumerations.js';
import { PARIS } from '../domaine/temps.js';
import { CategorieBilan } from '../domaine/calculs.js';
import { nav, ui, majUi, notifier } from '../etat.js';
import { lireFichier } from '../stockage.js';

export const html = htm.bind(h);

// ---------- Couleurs ----------

export const C = {
  accent: 'var(--accent)', bleu: 'var(--bleu)', vert: 'var(--vert)', orange: 'var(--orange)', rouge: 'var(--rouge)',
  indigo: 'var(--indigo)', sarcelle: 'var(--sarcelle)', cyan: 'var(--cyan)', violet: 'var(--violet)', rose: 'var(--rose)',
  menthe: 'var(--menthe)', gris: 'var(--gris)', brun: 'var(--brun)', jaune: 'var(--jaune)',
};
export const HEX = {
  bleu: '#007AFF', vert: '#34C759', orange: '#FF9500', rouge: '#FF3B30', indigo: '#5856D6', sarcelle: '#30B0C7',
  cyan: '#32ADE6', violet: '#AF52DE', rose: '#FF2D55', menthe: '#00C7BE', gris: '#8E8E93', brun: '#A2845E', jaune: '#FFCC00',
};

export function couleurCompetition(c) {
  switch (c) {
    case Competition.MAGNUS: return HEX.indigo;
    case Competition.D1: return HEX.bleu;
    case Competition.D2: return HEX.sarcelle;
    case Competition.D3: return HEX.cyan;
    case Competition.U20: case Competition.U17: return HEX.violet;
    case Competition.U15: case Competition.U13: case Competition.U11: return HEX.rose;
    case Competition.FEMININES: return HEX.menthe;
    default: return HEX.gris;
  }
}
export const couleurVerdict = (v) => (v === Verdict.BONNE ? HEX.vert : v === Verdict.DISCUTABLE ? HEX.orange : HEX.rouge);
export const signeVerdict = (v) => (v === Verdict.BONNE ? '✓' : v === Verdict.DISCUTABLE ? '?' : '✕');
export function couleurBilan(c) {
  switch (c) {
    case CategorieBilan.NON_EVALUE: return HEX.bleu;
    case CategorieBilan.BON: return HEX.vert;
    case CategorieBilan.MOYEN: return HEX.orange;
    case CategorieBilan.A_TRAVAILLER: return HEX.rouge;
    default: return HEX.gris;
  }
}
export const couleurZone = (z) => ({
  zoneExtremite: HEX.gris, zoneNeutre: HEX.menthe, ligneBleue: HEX.bleu, devantLeBut: HEX.rouge, bandes: HEX.brun,
}[z.brut]);
export const couleurStatut = (s) => (s === StatutMatch.JOUE ? HEX.vert : s === StatutMatch.ANNULE ? HEX.rouge : HEX.bleu);
export const alpha = (hex, a) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

// ---------- Dates en français, heure de Paris ----------

const formats = new Map();
function fmt(options) {
  const cle = JSON.stringify(options);
  if (!formats.has(cle)) formats.set(cle, new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS, ...options }));
  return formats.get(cle);
}
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const D = {
  heure: (ms) => fmt({ hour: '2-digit', minute: '2-digit' }).format(ms).replace(':', 'h'),
  jour: (ms) => fmt({ day: 'numeric' }).format(ms),
  jourSemaineCourt: (ms) => fmt({ weekday: 'short' }).format(ms).replace('.', ''),
  moisAnnee: (ms) => majuscule(fmt({ month: 'long', year: 'numeric' }).format(ms)),
  complet: (ms) => majuscule(fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(ms)),
  completHeure: (ms) => `${D.complet(ms)} à ${D.heure(ms)}`,
  court: (ms) => fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(ms),
  courtSansAnnee: (ms) => fmt({ day: 'numeric', month: 'short' }).format(ms),
  numerique: (ms) => fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(ms),
  /** « Aujourd'hui », « Demain », « Dans 5 jours »… */
  relative(ms, instant = Date.now()) {
    const cle = (t) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).split('/').reverse().join('');
    const jours = Math.round((Date.UTC(...decoupe(cle(ms))) - Date.UTC(...decoupe(cle(instant)))) / 86400000);
    if (jours === 0) return "Aujourd'hui";
    if (jours === 1) return 'Demain';
    if (jours === -1) return 'Hier';
    if (jours > 1 && jours < 7) return `Dans ${jours} jours`;
    if (jours < 0 && jours > -7) return `Il y a ${-jours} jours`;
    return D.complet(ms);
  },
};
const decoupe = (s) => [Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))];

/** Valeur pour un champ `datetime-local`, en heure de Paris. */
export function versChampDate(ms) {
  const p = Object.fromEntries(fmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export const versChampJour = (ms) => versChampDate(ms).slice(0, 10);

export const pluriel = (n, mot, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

// ---------- Structure ----------

export function Barre({ titre = '', gauche = null, droite = null, retour = false, texteRetour = 'Retour', surRetour = null }) {
  const g = gauche ?? (retour ? html`<button class="bouton-barre" onClick=${surRetour ?? (() => nav.retour())}><span class="chevron-retour">‹</span>${texteRetour}</button>` : null);
  return html`<div class="barre"><div class="gauche">${g}</div><div class="titre-barre">${titre}</div><div class="droite">${droite}</div></div>`;
}

export function Section({ titre = null, pied = null, gros = false, children, style = '' }) {
  return html`<div class="section" style=${style}>
    ${titre && html`<div class=${`entete-section${gros ? ' gros' : ''}`}>${titre}</div>`}
    <div class="groupe">${children}</div>
    ${pied && html`<div class="pied-section">${pied}</div>`}
  </div>`;
}

export function Ligne({ libelle, valeur = null, sous = null, chevron = false, surClic = null, couleurValeur = null, children = null, classe = '' }) {
  const contenu = html`
    <div class="libelle">${libelle}${sous && html`<div class="sous">${sous}</div>`}</div>
    ${valeur != null && html`<div class="valeur" style=${couleurValeur ? `color:${couleurValeur}` : ''}>${valeur}</div>`}
    ${children}
    ${chevron && html`<span class="chevron">›</span>`}`;
  return surClic ? html`<button class=${`ligne cliquable ${classe}`} onClick=${surClic}>${contenu}</button>` : html`<div class=${`ligne ${classe}`}>${contenu}</div>`;
}

export const LigneBouton = ({ texte, surClic, destructif = false, actif = true, centre = false }) => html`
  <button class=${`ligne bouton-ligne${destructif ? ' destructif' : ''}${centre ? ' centre' : ''}`} disabled=${!actif}
    style=${actif ? '' : 'color:var(--gris)'} onClick=${surClic}>${texte}</button>`;

export function LigneChamp({ libelle = null, valeur, surChange, type = 'text', placeholder = '', droite = false, auto = null, mode = null, autoFocus = false }) {
  return html`<label class="ligne">
    ${libelle && html`<span style="flex:none;min-width:90px">${libelle}</span>`}
    <input type=${type} class=${droite ? 'droite' : ''} value=${valeur ?? ''} placeholder=${placeholder}
      autocomplete=${auto ?? 'off'} inputmode=${mode ?? undefined} autocapitalize=${type === 'email' ? 'off' : 'sentences'} autoFocus=${autoFocus}
      onInput=${(e) => surChange(e.currentTarget.value)} />
  </label>`;
}

export const LigneTexte = ({ valeur, surChange, placeholder = '', lignes = 4 }) => html`
  <label class="ligne"><textarea rows=${lignes} placeholder=${placeholder} value=${valeur ?? ''} onInput=${(e) => surChange(e.currentTarget.value)}></textarea></label>`;

/** Menu déroulant natif (comme un Picker iOS en style menu). */
export function LigneMenu({ libelle, valeur, options, surChange, sous = null }) {
  // options : [{ valeur, texte }]. Le texte choisi est affiché en gris ; un <select> invisible couvre la ligne.
  const index = Math.max(0, options.findIndex((o) => o.valeur === valeur));
  return html`<label class="ligne" style="position:relative">
    <div class="libelle">${libelle}${sous && html`<div class="sous">${sous}</div>`}</div>
    <span class="valeur-menu">${options[index]?.texte}</span><span class="double-chevron">⌃<br />⌄</span>
    <select class="select-cache" value=${String(index)} onChange=${(e) => surChange(options[Number(e.currentTarget.value)].valeur)}>
      ${options.map((o, i) => html`<option value=${String(i)}>${o.texte}</option>`)}
    </select>
  </label>`;
}

export const Interrupteur = ({ actif, surChange }) => html`
  <label class="interrupteur"><input type="checkbox" checked=${actif} onChange=${(e) => surChange(e.currentTarget.checked)} /><span></span></label>`;

export const LigneInterrupteur = ({ libelle, actif, surChange, sous = null }) => html`
  <div class="ligne"><div class="libelle">${libelle}${sous && html`<div class="sous">${sous}</div>`}</div><${Interrupteur} actif=${actif} surChange=${surChange} /></div>`;

export const Segments = ({ options, valeur, surChange, style = '' }) => html`
  <div class="segments" style=${style}>${options.map((o) => html`
    <button class=${o.valeur === valeur ? 'actif' : ''} onClick=${() => surChange(o.valeur)}>${o.texte}</button>`)}</div>`;

export const Recherche = ({ valeur, surChange, placeholder = 'Rechercher', style = '' }) => html`
  <label class="recherche" style=${style}><span class="loupe">⌕</span>
    <input type="search" value=${valeur} placeholder=${placeholder} onInput=${(e) => surChange(e.currentTarget.value)} />
    ${valeur && html`<button class="secondaire" onClick=${() => surChange('')}>✕</button>`}
  </label>`;

export const PuceCompetition = ({ competition }) => {
  const c = couleurCompetition(competition);
  return html`<span class="puce" style=${`color:${c};background:${alpha(c, 0.15)}`}>${competition.libelleCourt}</span>`;
};

export const Pastille = ({ couleur, taille = 12 }) => html`<span style=${`display:inline-block;flex:none;width:${taille}px;height:${taille}px;border-radius:50%;background:${couleur}`}></span>`;

// ---------- Feuilles, menus, messages ----------

export function Feuille({ titre = '', gauche = null, droite = null, surFermer, children }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  return html`<div class="voile" onClick=${surFermer}></div>
    <div class="feuille"><div class="poignee"></div>
      <${Barre} titre=${titre} gauche=${gauche ?? html`<button class="bouton-barre" onClick=${surFermer}>Fermer</button>`} droite=${droite} />
      ${children}
    </div>`;
}

/** Feuille d'actions iOS : ouvrirMenu({ titre, actions: [{ texte, action, destructif }] }). */
export function ouvrirMenu(menu) { majUi({ menu }); }

export function MenuAction() {
  const m = ui.menu;
  if (!m) return null;
  const fermer = () => majUi({ menu: null });
  return html`<div class="voile dialogue-voile" onClick=${fermer}></div>
    <div class="menu-action">
      <div class="groupe">
        ${m.titre && html`<div class="titre-menu">${m.titre}</div>`}
        ${m.actions.map((a) => html`<button class=${`ligne${a.destructif ? ' destructif' : ''}`} onClick=${() => { fermer(); a.action(); }}>${a.texte}</button>`)}
      </div>
      <div class="groupe"><button class="ligne annuler" onClick=${fermer}>Annuler</button></div>
    </div>`;
}

export function Dialogue() {
  const d = ui.dialogue;
  const [texte, setTexte] = useState('');
  useEffect(() => { setTexte(d?.champ?.valeur ?? ''); }, [d]);
  if (!d) return null;
  const fermer = () => majUi({ dialogue: null });
  const deux = d.boutons.length === 2;
  const boutons = deux ? [...d.boutons].sort((a, b) => (a.role === 'annuler' ? -1 : b.role === 'annuler' ? 1 : 0)) : d.boutons;
  return html`<div class="voile dialogue-voile"></div>
    <div class="dialogue" role="alertdialog">
      <div class="contenu">
        ${d.titre && html`<h4>${d.titre}</h4>`}
        ${d.message && html`<p>${d.message}</p>`}
        ${d.champ && html`<input type=${d.champ.type ?? 'text'} value=${texte} placeholder=${d.champ.placeholder ?? ''} autoFocus onInput=${(e) => setTexte(e.currentTarget.value)} />`}
      </div>
      <div class=${`boutons${deux ? ' deux' : ''}`}>
        ${boutons.map((b) => html`<button class=${b.role} onClick=${() => { fermer(); b.action?.(texte); }}>${b.texte}</button>`)}
      </div>
    </div>`;
}

/** Saisie d'un texte dans une alerte : demander({ titre, message, valeur, bouton, surValider }). */
export function demander({ titre, message = null, valeur = '', placeholder = '', type = 'text', bouton = 'OK', surValider }) {
  majUi({ dialogue: { titre, message, champ: { valeur, placeholder, type }, boutons: [{ texte: 'Annuler', role: 'annuler' }, { texte: bouton, role: 'principal', action: surValider }] } });
}

let minuterieToast = null;
export function toast(texte) {
  majUi({ toast: texte });
  clearTimeout(minuterieToast);
  minuterieToast = setTimeout(() => majUi({ toast: null }), 2600);
}
export const Toast = () => (ui.toast ? html`<div class="toast">${ui.toast}</div>` : null);

/** Appui long (menu contextuel) sur un élément tactile. */
export function useAppuiLong(action, delai = 500) {
  const minuterie = useRef(null);
  const declenche = useRef(false);
  const annuler = () => clearTimeout(minuterie.current);
  return {
    onTouchStart: () => { declenche.current = false; minuterie.current = setTimeout(() => { declenche.current = true; navigator.vibrate?.(10); action(); }, delai); },
    onTouchEnd: annuler, onTouchMove: annuler, onTouchCancel: annuler,
    onContextMenu: (e) => { e.preventDefault(); if (!declenche.current) action(); declenche.current = true; },
    onClickCapture: (e) => { if (declenche.current) { e.stopPropagation(); e.preventDefault(); declenche.current = false; } },
  };
}

/** Choix d'un fichier par le sélecteur du système. */
export function choisirFichier(accept, multiple = false) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    input.onchange = () => { resolve(multiple ? [...input.files] : input.files[0] ?? null); input.remove(); };
    document.body.appendChild(input);
    input.click();
  });
}

/** Partage (feuille de partage iOS) ou téléchargement d'un fichier. */
export async function partagerFichier(blob, nom) {
  const fichier = new File([blob], nom, { type: blob.type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------- Tuiles de carte et photos ----------

export const TUILES = {
  plan: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  satellite: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
};
export const xMonde = (lon, z) => ((lon + 180) / 360) * 2 ** z * 256;
export function yMonde(lat, z) {
  const r = (Math.min(85, Math.max(-85, lat)) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z * 256;
}
export const longitudeDe = (x, z) => (x / (2 ** z * 256)) * 360 - 180;
export const latitudeDe = (y, z) => (Math.atan(Math.sinh(Math.PI - (2 * Math.PI * y) / (2 ** z * 256))) * 180) / Math.PI;

/** Vue satellite d'environ 350 m autour d'un point, en tuiles assemblées. */
export function VueSatellite({ latitude, longitude, hauteur }) {
  const ref = useRef(null);
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    const el = ref.current;
    const o = new ResizeObserver(() => setLargeur(el.clientWidth));
    o.observe(el);
    setLargeur(el.clientWidth);
    return () => o.disconnect();
  }, []);
  const z = 17;
  const cx = xMonde(longitude, z);
  const cy = yMonde(latitude, z);
  const g = cx - largeur / 2;
  const hh = cy - hauteur / 2;
  const tuiles = [];
  if (largeur > 0) {
    for (let tx = Math.floor(g / 256); tx <= Math.floor((g + largeur) / 256); tx++) {
      for (let ty = Math.floor(hh / 256); ty <= Math.floor((hh + hauteur) / 256); ty++) {
        tuiles.push(html`<img key=${`${tx}-${ty}`} src=${TUILES.satellite(z, tx, ty)} alt="" loading="lazy"
          style=${`position:absolute;width:256px;height:256px;left:${tx * 256 - g}px;top:${ty * 256 - hh}px`} />`);
      }
    }
  }
  return html`<div ref=${ref} style=${`position:absolute;inset:0;overflow:hidden`}>${tuiles}</div>`;
}

/** Glace de hockey vue de dessus, dessinée en couleur (illustration sans photo). */
export function IllustrationGlace({ couleur = HEX.bleu, style = '' }) {
  const id = `g${couleur.replace('#', '')}`;
  return html`<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" style=${`position:absolute;inset:0;width:100%;height:100%;${style}`}>
    <defs><linearGradient id=${id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color=${couleur} /><stop offset="1" stop-color=${couleur} stop-opacity=".65" /></linearGradient></defs>
    <rect width="400" height="200" fill=${`url(#${id})`} />
    <rect x="20" y="20" width="360" height="160" rx="50" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" />
    <line x1="200" y1="20" x2="200" y2="180" stroke="#FF3B30" stroke-opacity=".7" stroke-width="4" />
    <line x1="140" y1="20" x2="140" y2="180" stroke="#fff" stroke-opacity=".6" stroke-width="5" />
    <line x1="260" y1="20" x2="260" y2="180" stroke="#fff" stroke-opacity=".6" stroke-width="5" />
    <line x1="45" y1="20" x2="45" y2="180" stroke="#FF3B30" stroke-opacity=".5" stroke-width="2" />
    <line x1="355" y1="20" x2="355" y2="180" stroke="#FF3B30" stroke-opacity=".5" stroke-width="2" />
    <circle cx="200" cy="100" r="28" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" />
    <circle cx="90" cy="60" r="18" fill="none" stroke="#FF3B30" stroke-opacity=".5" stroke-width="2" />
    <circle cx="90" cy="140" r="18" fill="none" stroke="#FF3B30" stroke-opacity=".5" stroke-width="2" />
    <circle cx="310" cy="60" r="18" fill="none" stroke="#FF3B30" stroke-opacity=".5" stroke-width="2" />
    <circle cx="310" cy="140" r="18" fill="none" stroke="#FF3B30" stroke-opacity=".5" stroke-width="2" />
  </svg>`;
}

const urlsPhotos = new Map();
/** URL de la photo choisie pour un match (stockée sur l'appareil), ou null. */
export function usePhotoMatch(id) {
  const [url, setUrl] = useState(urlsPhotos.get(id) ?? null);
  const version = ui.versionPhotos;
  useEffect(() => {
    let vivant = true;
    lireFichier(`photo:${id}`).then((blob) => {
      if (!vivant) return;
      const ancienne = urlsPhotos.get(id);
      if (ancienne) URL.revokeObjectURL(ancienne);
      const nouvelle = blob ? URL.createObjectURL(blob) : null;
      if (nouvelle) urlsPhotos.set(id, nouvelle); else urlsPhotos.delete(id);
      setUrl(nouvelle);
    }).catch(() => {});
    return () => { vivant = false; };
  }, [id, version]);
  return url;
}

/** Photo d'en-tête : photo choisie, sinon vue satellite de la patinoire, sinon illustration. */
export function PhotoPatinoire({ patinoire, idPhoto = null, couleur = HEX.bleu, hauteur = 180, children = null, rayon = 0 }) {
  const photo = usePhotoMatch(idPhoto ?? 'aucune');
  const sat = !photo && patinoire && (patinoire.latitude !== 0 || patinoire.longitude !== 0);
  return html`<div class="photo" style=${`height:${hauteur}px;border-radius:${rayon}px;background:${couleur}`}>
    ${photo ? html`<img src=${photo} alt="" />` : sat ? html`<${VueSatellite} latitude=${patinoire.latitude} longitude=${patinoire.longitude} hauteur=${hauteur} />` : html`<${IllustrationGlace} couleur=${couleur} />`}
    ${sat && html`<span class="attribution">Imagerie © Esri</span>`}
    ${children && html`<div class="degrade"></div><div class="calque">${children}</div>`}
  </div>`;
}

// ---------- Schéma de la glace (zones) ----------

const RECTS = {
  devantLeBut: [[0.03, 0.32, 0.12, 0.36], [0.85, 0.32, 0.12, 0.36]],
  bandes: [[0, 0, 1, 0.07], [0, 0.93, 1, 0.07], [0, 0, 0.03, 1], [0.97, 0, 0.03, 1]],
  ligneBleue: [[0.30, 0, 0.08, 1], [0.62, 0, 0.08, 1]],
  zoneNeutre: [[0.38, 0, 0.24, 1]],
  zoneExtremite: [[0, 0, 0.30, 1], [0.70, 0, 0.30, 1]],
};
const PRIORITE = ['devantLeBut', 'bandes', 'ligneBleue', 'zoneNeutre', 'zoneExtremite'];
export function zoneEn(x, y) {
  const brut = PRIORITE.find((z) => RECTS[z].some(([rx, ry, rl, rh]) => x >= rx && x <= rx + rl && y >= ry && y <= ry + rh));
  return brut ? ZoneGlace.depuis(brut) : null;
}

/** Schéma : avec `zone`, la zone choisie est mise en avant ; avec `intensites`, carte de chaleur. */
export function SchemaPatinoire({ zone = null, intensites = null, chaleur = HEX.rouge, surChoix = null }) {
  const L = 440; const H = 200;
  const clic = surChoix ? (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const z = zoneEn((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (z) surChoix(z);
  } : null;
  const rects = [];
  for (const z of [...PRIORITE].reverse()) {
    const zg = ZoneGlace.depuis(z);
    const couleur = intensites ? chaleur : couleurZone(zg);
    const op = intensites ? 0.08 + 0.8 * (intensites.get(zg) ?? 0) : zg === zone ? 0.75 : 0.22;
    for (const [x, y, l, h] of RECTS[z]) rects.push(html`<rect x=${x * L} y=${y * H} width=${l * L} height=${h * H} fill=${couleur} fill-opacity=${op} />`);
  }
  return html`<svg class="schema" viewBox=${`0 0 ${L} ${H}`} onClick=${clic} style=${surChoix ? 'cursor:pointer' : ''}>
    <defs><clipPath id="glace"><rect width=${L} height=${H} rx=${H * 0.28} /></clipPath></defs>
    <g clip-path="url(#glace)"><rect width=${L} height=${H} fill="#8E8E93" fill-opacity=".15" />${rects}
      <line x1=${L / 2} y1="0" x2=${L / 2} y2=${H} stroke="#FF3B30" stroke-opacity=".6" stroke-width="2" /></g>
    <rect x="1" y="1" width=${L - 2} height=${H - 2} rx=${H * 0.28} fill="none" stroke="var(--secondaire)" stroke-width="2" />
  </svg>`;
}

export function BoutonsVerdict({ verdict, surChoix, sombre = false }) {
  return html`<div class="verdicts">${Verdict.entries.map((v) => {
    const c = couleurVerdict(v);
    const choisi = v === verdict;
    return html`<button onClick=${() => surChoix(v)} style=${`background:${choisi ? c : alpha(c, sombre ? 0.25 : 0.15)};color:${choisi ? '#fff' : sombre ? '#fff' : c}`}>
      <i style=${`background:${choisi ? '#fff' : c};color:${choisi ? c : '#fff'}`}>${signeVerdict(v)}</i>${v.libelle}</button>`;
  })}</div>`;
}

export { useState, useEffect, useRef, useMemo, notifier };
