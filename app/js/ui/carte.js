// Onglet Carte : patinoires sur fond OpenStreetMap (ou en liste), fiche et édition d'une patinoire.

import {
  html, Barre, Section, Ligne, LigneChamp, LigneMenu, LigneBouton, Segments, Recherche, PuceCompetition, PhotoPatinoire,
  ouvrirMenu, toast, couleurBilan, couleurCompetition, HEX, TUILES, xMonde, yMonde, latitudeDe, longitudeDe, D, pluriel,
  useState, useEffect, useRef, useMemo,
} from './commun.js';
import { depot, modifier, nav, confirmer, alerter, patinoiresParDefaut } from '../etat.js';
import { Competition, StatutMatch } from '../domaine/enumerations.js';
import { Coordonnees, normalise, pourcentage } from '../domaine/temps.js';
import {
  Patinoire, niveauClub, aDesCoordonnees, coordonnees, competition, statut, titre, matchsDe, reglagesCourants, domicile,
  remplacerPatinoire,
} from '../domaine/modeles.js';
import { BilanPatinoire, HoraireDepart, CategorieBilan } from '../domaine/calculs.js';
import { mettreAJourPatinoires } from '../domaine/catalogue.js';

const FILTRES = [
  { valeur: 'TOUS', texte: 'Tous', accepte: () => true },
  { valeur: 'MAGNUS', texte: 'Magnus', accepte: (n) => n === Competition.MAGNUS },
  { valeur: 'D1', texte: 'D1', accepte: (n) => n === Competition.D1 },
  { valeur: 'D2', texte: 'D2', accepte: (n) => n === Competition.D2 },
  { valeur: 'D3', texte: 'D3', accepte: (n) => n === Competition.D3 },
  { valeur: 'AUTRES', texte: 'Autres', accepte: (n) => ![Competition.MAGNUS, Competition.D1, Competition.D2, Competition.D3].includes(n) },
];
const correspond = (p, recherche) => {
  const t = normalise(recherche.trim());
  return t === '' || [p.nom, p.ville, p.clubResident].some((x) => normalise(x).includes(t));
};

// Vue de la carte gardée d'un passage à l'autre (centre au zoom 0 et niveau de zoom).
const vue = { u: xMonde(2.5, 0), v: yMonde(46.6, 0), zoom: 5.4, liste: 0, filtre: 'TOUS', recherche: '' };

export function EcranCarte() {
  const base = depot.base;
  const [, rafraichir] = useState(0);
  const maj = (p) => { Object.assign(vue, p); rafraichir((n) => n + 1); };
  const [position, setPosition] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const bilans = useMemo(() => new Map(base.patinoires.map((p) => [p.identifiant, BilanPatinoire.de(p, base)])), [base]);
  const filtre = FILTRES.find((f) => f.valeur === vue.filtre);
  const visibles = base.patinoires.filter((p) => filtre.accepte(niveauClub(p)) && correspond(p, vue.recherche))
    .sort((a, b) => normalise(a.nom).localeCompare(normalise(b.nom)));

  const plusProche = () => {
    if (!navigator.geolocation) { alerter('La localisation est indisponible.'); return; }
    setEnCours(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      setEnCours(false);
      const ici = new Coordonnees(pos.coords.latitude, pos.coords.longitude);
      setPosition(ici);
      const proche = base.patinoires.filter(aDesCoordonnees).sort((a, b) => ici.distanceVolOiseau(coordonnees(a)) - ici.distanceVolOiseau(coordonnees(b)))[0];
      if (proche) maj({ u: xMonde(proche.longitude, 0), v: yMonde(proche.latitude, 0), zoom: 12, liste: 0 });
    }, (e) => {
      setEnCours(false);
      alerter(e.code === 1 ? "La localisation n'est pas autorisée. Activez-la dans les réglages de Safari." : 'Position introuvable pour le moment.');
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  };
  const menu = () => ouvrirMenu({
    actions: [
      { texte: 'Nouvelle patinoire', action: () => nav.ouvrir({ type: 'editionPatinoire' }) },
      { texte: 'Mettre à jour la base', action: () => confirmer({
        titre: 'Mettre à jour la base des patinoires ?', message: 'Les patinoires que vous avez modifiées ne seront pas touchées.',
        bouton: 'Mettre à jour', destructif: false,
        surConfirmer: async () => {
          const liste = await patinoiresParDefaut();
          let r = null;
          modifier((b) => { const x = mettreAJourPatinoires(b, liste); r = x.resultat; return x.base; });
          if (r) alerter(`${r.ajoutees} ajoutée(s), ${r.misesAJour} mise(s) à jour, ${r.conservees} modifiée(s) par vous conservée(s).`, 'Patinoires');
        },
      }) },
    ],
  });

  const enTete = html`
    <div class="rang">
      <${Segments} style="flex:none" options=${[{ valeur: 0, texte: 'Carte' }, { valeur: 1, texte: 'Liste' }]} valeur=${vue.liste} surChange=${(v) => maj({ liste: v })} />
      <div style="flex:1"></div>
      <button class="capsule-verre" disabled=${enCours} onClick=${plusProche}>${enCours ? '…' : 'Plus proche'}</button>
      <button class="capsule-verre rond" aria-label="Plus d'actions" onClick=${menu}>⋯</button>
    </div>
    <div class="rang"><${Recherche} valeur=${vue.recherche} surChange=${(v) => maj({ recherche: v })} placeholder="Patinoire, ville ou club" /></div>`;

  if (vue.liste === 1) {
    return html`<div class="ecran">
      <div style="padding:0 12px 8px;display:flex;flex-direction:column;gap:8px" class="carte-haut-liste">${enTete}</div>
      <div style="padding:8px 16px 16px"><${Segments} options=${FILTRES} valeur=${vue.filtre} surChange=${(v) => maj({ filtre: v })} /></div>
      <${Section} titre=${`${visibles.length} patinoires`}>
        ${visibles.map((p) => {
          const b = bilans.get(p.identifiant);
          return html`<button class="ligne cliquable" key=${p.identifiant} onClick=${() => nav.ouvrir({ type: 'patinoire', id: p.identifiant })}>
            <span style=${`flex:none;width:12px;height:12px;border-radius:50%;background:${couleurBilan(b.categorie)}`}></span>
            <div class="libelle"><div class="gras">${p.nom}</div><div class="sous petit">${[p.ville, p.clubResident].filter(Boolean).join(' · ')}</div>
              ${b.matchsJoues > 0 && html`<div class="sous">${b.resume}</div>`}</div>
            <${PuceCompetition} competition=${niveauClub(p)} />
          </button>`;
        })}
      <//>
      ${visibles.length === 0 && html`<div class="vide"><h3>Aucun résultat pour « ${vue.recherche} »</h3><p>Vérifie l'orthographe ou essaie une autre recherche.</p></div>`}
    </div>`;
  }
  return html`<div>
    <${CarteTuiles} patinoires=${visibles.filter(aDesCoordonnees)} bilans=${bilans} position=${position} vue=${vue} surDeplacement=${maj}
      surChoix=${(p) => nav.ouvrir({ type: 'patinoire', id: p.identifiant })}
      surAppuiLong=${(c) => nav.ouvrir({ type: 'editionPatinoire', coordonnees: c })} />
    <div class="carte-haut">${enTete}</div>
    <div style="position:fixed;z-index:10;left:16px;right:16px;bottom:calc(var(--bas) + 86px)">
      <${Segments} options=${FILTRES} valeur=${vue.filtre} surChange=${(v) => maj({ filtre: v })} style="background:var(--verre);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);box-shadow:0 2px 12px rgba(0,0,0,.12)" />
    </div>
    <div class="carte-attribution" style="bottom:calc(var(--bas) + 126px)">© contributeurs OpenStreetMap</div>
  </div>`;
}

const rayon = (b) => (!b || b.matchsJoues === 0 ? 5 : (16 + Math.min(b.matchsJoues, 10) * 3) / 2);

/**
 * Carte à tuiles : glisser, pincer, molette ou double-toucher pour zoomer, toucher un rond pour ouvrir la patinoire,
 * appui long pour en créer une à cet endroit. Le centre (u, v) est exprimé au zoom 0.
 */
function CarteTuiles({ patinoires, bilans, position, vue: etat, surDeplacement, surChoix, surAppuiLong }) {
  const ref = useRef(null);
  const [taille, setTaille] = useState({ l: window.innerWidth, h: window.innerHeight });
  const pointeurs = useRef(new Map());
  const geste = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const o = new ResizeObserver(() => setTaille({ l: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    const molette = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomerAutour(e.clientX - r.left, e.clientY - r.top, etat.zoom - e.deltaY * 0.004);
    };
    el.addEventListener('wheel', molette, { passive: false });
    return () => { o.disconnect(); el.removeEventListener('wheel', molette); };
  }, []);
  const { l, h } = taille;
  const f = 2 ** etat.zoom;
  const ecran = (lat, lon) => ({ x: (xMonde(lon, 0) - etat.u) * f + l / 2, y: (yMonde(lat, 0) - etat.v) * f + h / 2 });
  const versMonde = (x, y) => new Coordonnees(latitudeDe(etat.v + (y - h / 2) / f, 0), longitudeDe(etat.u + (x - l / 2) / f, 0));
  function zoomerAutour(x, y, nz) {
    nz = Math.min(18, Math.max(3, nz));
    const fa = 2 ** etat.zoom; const fn = 2 ** nz;
    const wx = etat.u + (x - l / 2) / fa; const wy = etat.v + (y - h / 2) / fa;
    surDeplacement({ u: wx - (x - l / 2) / fn, v: Math.min(256, Math.max(0, wy - (y - h / 2) / fn)), zoom: nz });
  }

  const z = Math.min(19, Math.max(0, Math.floor(etat.zoom)));
  const echelle = 2 ** (etat.zoom - z);
  const cx = etat.u * 2 ** z; const cy = etat.v * 2 ** z;
  const n = 2 ** z;
  const tuiles = [];
  const t = 256 * echelle;
  const x0 = Math.floor((cx - l / 2 / echelle) / 256); const x1 = Math.floor((cx + l / 2 / echelle) / 256);
  const y0 = Math.max(0, Math.floor((cy - h / 2 / echelle) / 256)); const y1 = Math.min(n - 1, Math.floor((cy + h / 2 / echelle) / 256));
  for (let tx = x0; tx <= x1; tx++) {
    for (let ty = y0; ty <= y1; ty++) {
      const xr = ((tx % n) + n) % n;
      tuiles.push(html`<img key=${`${z}/${tx}/${ty}`} src=${TUILES.plan(z, xr, ty)} alt="" draggable="false"
        style=${`left:${(tx * 256 - cx) * echelle + l / 2}px;top:${(ty * 256 - cy) * echelle + h / 2}px;width:${t + 0.5}px;height:${t + 0.5}px`} />`);
    }
  }

  const bas = (e) => {
    ref.current.setPointerCapture?.(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = ref.current.getBoundingClientRect();
    if (pointeurs.current.size === 1) {
      const maintenant = Date.now();
      const double = geste.current?.dernierClic && maintenant - geste.current.dernierClic < 300;
      geste.current = {
        depart: { x: e.clientX, y: e.clientY }, u: etat.u, v: etat.v, bouge: false, dernierClic: geste.current?.dernierClic,
        long: setTimeout(() => { if (!geste.current.bouge) { geste.current.longFait = true; navigator.vibrate?.(10); surAppuiLong(versMonde(e.clientX - r.left, e.clientY - r.top)); } }, 600),
      };
      if (double) { clearTimeout(geste.current.long); geste.current.double = true; zoomerAutour(e.clientX - r.left, e.clientY - r.top, etat.zoom + 1); }
    } else if (pointeurs.current.size === 2) {
      clearTimeout(geste.current?.long);
      const [a, b] = [...pointeurs.current.values()];
      geste.current = { ...geste.current, bouge: true, pince: { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: etat.zoom, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, u: etat.u, v: etat.v } };
    }
  };
  const deplace = (e) => {
    if (!pointeurs.current.has(e.pointerId)) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = geste.current;
    if (!g) return;
    if (g.pince && pointeurs.current.size >= 2) {
      const [a, b] = [...pointeurs.current.values()];
      const nz = Math.min(18, Math.max(3, g.pince.zoom + Math.log2(Math.hypot(a.x - b.x, a.y - b.y) / g.pince.d)));
      const fa = 2 ** g.pince.zoom; const fn = 2 ** nz;
      const r = ref.current.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left; const my = (a.y + b.y) / 2 - r.top;
      const wx = g.pince.u + (g.pince.mx - l / 2) / fa; const wy = g.pince.v + (g.pince.my - h / 2) / fa;
      surDeplacement({ u: wx - (mx - l / 2) / fn, v: Math.min(256, Math.max(0, wy - (my - h / 2) / fn)), zoom: nz });
      return;
    }
    const dx = e.clientX - g.depart.x; const dy = e.clientY - g.depart.y;
    if (!g.bouge && Math.hypot(dx, dy) > 6) { g.bouge = true; clearTimeout(g.long); }
    if (g.bouge) surDeplacement({ u: g.u - dx / f, v: Math.min(256, Math.max(0, g.v - dy / f)) });
  };
  const haut = (e) => {
    pointeurs.current.delete(e.pointerId);
    const g = geste.current;
    if (!g) return;
    clearTimeout(g.long);
    if (pointeurs.current.size > 0) { if (g.pince) { const [p] = [...pointeurs.current.values()]; geste.current = { ...g, pince: null, depart: p, u: etat.u, v: etat.v }; } return; }
    if (!g.bouge && !g.longFait && !g.double) {
      const r = ref.current.getBoundingClientRect();
      const px = e.clientX - r.left; const py = e.clientY - r.top;
      const touche = patinoires.map((p) => [p, ecran(p.latitude, p.longitude)])
        .map(([p, o]) => [p, Math.hypot(o.x - px, o.y - py)])
        .filter(([p, d]) => d < Math.max(rayon(bilans.get(p.identifiant)), 16))
        .sort((a, b) => a[1] - b[1])[0];
      if (touche) surChoix(touche[0]);
    }
    geste.current = { dernierClic: g.bouge || g.double ? null : Date.now() };
  };

  const tries = [...patinoires].sort((a, b) => (bilans.get(a.identifiant)?.matchsJoues ?? 0) - (bilans.get(b.identifiant)?.matchsJoues ?? 0));
  return html`<div class="carte-geo" ref=${ref} onPointerDown=${bas} onPointerMove=${deplace} onPointerUp=${haut} onPointerCancel=${haut}>
    <div class="tuiles-geo">${tuiles}</div>
    <div class="marqueurs">
      ${tries.map((p) => {
        const o = ecran(p.latitude, p.longitude);
        if (o.x < -40 || o.y < -40 || o.x > l + 40 || o.y > h + 40) return null;
        const b = bilans.get(p.identifiant);
        const joue = (b?.matchsJoues ?? 0) > 0;
        const r = rayon(b);
        const c = couleurBilan(b?.categorie ?? CategorieBilan.AUCUN_MATCH);
        return html`<div key=${p.identifiant}>
          <div class="marqueur" style=${`left:${o.x}px;top:${o.y}px;width:${2 * r}px;height:${2 * r}px;background:${c};opacity:${joue ? 0.92 : 0.5};border-width:${joue ? 2 : 1}px;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;pointer-events:none`}>${joue ? b.matchsJoues : ''}</div>
          ${joue && etat.zoom >= 4.5 && html`<div class="marqueur-nom" style=${`left:${o.x}px;top:${o.y + r + 3}px`}>${p.nom}</div>`}
        </div>`;
      })}
      ${position && (() => { const o = ecran(position.latitude, position.longitude); return html`<div class="ma-position" style=${`left:${o.x}px;top:${o.y}px`}></div>`; })()}
    </div>
  </div>`;
}

// ---------- Fiche patinoire ----------

export const dureeTrajet = (s) => { const t = Math.round(s / 60); const hh = Math.floor(t / 60); const m = t % 60; return hh > 0 ? `${hh} h ${m} min` : `${m} min`; };
export const kilometres = (m) => `${Math.round(m / 1000)} km`;

export function FichePatinoire({ id }) {
  const base = depot.base;
  const p = base.patinoires.find((x) => x.identifiant === id);
  const [origine, setOrigine] = useState('domicile');
  const [trajet, setTrajet] = useState({ etat: 'calcul' });
  useEffect(() => {
    if (!p) return;
    if (!aDesCoordonnees(p)) { setTrajet({ etat: 'indisponible', message: 'Coordonnées de la patinoire manquantes.' }); return; }
    if (origine === 'domicile') {
      const dom = domicile(reglagesCourants(depot.base));
      if (!dom) { setTrajet({ etat: 'indisponible', message: 'Domicile non renseigné dans les Réglages.' }); return; }
      setTrajet({ etat: 'ok', ...HoraireDepart.trajetEstime(dom, coordonnees(p)) });
      return;
    }
    setTrajet({ etat: 'calcul' });
    navigator.geolocation?.getCurrentPosition(
      (pos) => setTrajet({ etat: 'ok', ...HoraireDepart.trajetEstime(new Coordonnees(pos.coords.latitude, pos.coords.longitude), coordonnees(p)) }),
      (e) => setTrajet({ etat: 'indisponible', message: e.code === 1 ? 'Localisation non autorisée.' : 'Position introuvable.' }),
      { timeout: 15000, maximumAge: 60000 },
    );
  }, [id, origine, p?.latitude, p?.longitude]);
  if (!p) return html`<div class="ecran"><${Barre} retour titre="Patinoire" /><div class="vide"><h3>Patinoire introuvable</h3><p>Elle a peut-être été supprimée.</p></div></div>`;
  const bilan = BilanPatinoire.de(p, base);
  const matchs = matchsDe(base, id).sort((a, b) => b.date - a.date);
  const niveau = niveauClub(p);
  return html`<div class="ecran">
    <${Barre} retour titre=${p.nom} droite=${html`<button class="capsule-verre" onClick=${() => nav.ouvrir({ type: 'editionPatinoire', id })}>Modifier</button>`} />
    <div style="margin:8px 16px 18px">
      <${PhotoPatinoire} patinoire=${p} couleur=${couleurCompetition(niveau)} hauteur=${200} rayon=${22}>
        <div style="font-size:24px;font-weight:700">${p.nom}</div><div class="petit">${p.ville}</div>
      <//>
    </div>
    <${Section}>
      <${Ligne} libelle="Adresse" valeur=${p.adresse || 'Non renseignée'} />
      <${Ligne} libelle="Ville" valeur=${p.ville} />
      ${p.clubResident && html`<${Ligne} libelle="Club résident" valeur=${p.clubResident} />`}
      <${Ligne} libelle="Niveau du club" valeur=${html`<${PuceCompetition} competition=${niveau} />`} />
    <//>
    <${Section} titre="Mon bilan">
      <${Ligne} libelle="Matchs joués" valeur=${bilan.matchsJoues} />
      <${Ligne} libelle="Décisions annotées" valeur=${bilan.decisionsAnnotees} />
      <${Ligne} libelle="Taux d'erreurs" valeur=${bilan.tauxErreurs != null ? pourcentage(bilan.tauxErreurs) : 'Non évalué'} couleurValeur=${bilan.tauxErreurs != null ? couleurBilan(bilan.categorie) : null} />
      <${Ligne} libelle="Catégorie" valeur=${html`<span style="display:inline-flex;align-items:center;gap:6px"><span style=${`width:10px;height:10px;border-radius:50%;background:${couleurBilan(bilan.categorie)}`}></span>${bilan.categorie.libelle}</span>`} />
    <//>
    <${Section} titre="Mes matchs ici">
      ${matchs.length === 0 ? html`<div class="ligne secondaire">Aucun match dans cette patinoire.</div>`
        : matchs.map((m) => html`<${Ligne} key=${m.identifiant} chevron surClic=${() => nav.ouvrir({ type: 'fiche', id: m.identifiant })}
            libelle=${titre(m)} sous=${`${D.court(m.date)} · ${competition(m).libelleCourt} · ${statut(m).libelle}`} />`)}
    <//>
    <${Section} titre="Trajet en voiture" pied="Durée estimée depuis la distance (sans service d'itinéraire).">
      <div class="ligne"><${Segments} style="flex:1" options=${[{ valeur: 'domicile', texte: 'Domicile' }, { valeur: 'position', texte: 'Ma position' }]} valeur=${origine} surChange=${setOrigine} /></div>
      ${trajet.etat === 'calcul' ? html`<div class="ligne secondaire">Calcul…</div>`
        : trajet.etat === 'indisponible' ? html`<div class="ligne secondaire">${trajet.message}</div>`
        : html`<${Ligne} libelle="Durée" valeur=${dureeTrajet(trajet.dureeSecondes)} /><${Ligne} libelle="Distance" valeur=${kilometres(trajet.distanceMetres)} />`}
      <${LigneBouton} texte="Ouvrir dans Plans" actif=${aDesCoordonnees(p)} surClic=${() => window.open(`https://maps.apple.com/?ll=${p.latitude},${p.longitude}&q=${encodeURIComponent(p.nom)}`, '_blank')} />
    <//>
    <${Section} pied=${matchs.length ? 'Impossible : des matchs sont liés à cette patinoire.' : null}>
      <${LigneBouton} texte="Supprimer la patinoire" destructif actif=${matchs.length === 0} surClic=${() => confirmer({
        titre: 'Supprimer cette patinoire ?', surConfirmer: () => { nav.retour(); modifier((b) => ({ ...b, patinoires: b.patinoires.filter((x) => x.identifiant !== id) })); },
      })} />
    <//>
  </div>`;
}

// ---------- Édition ----------

const nombre = (d) => (d === 0 ? '0' : d.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''));

/** Géocodage par Nominatim (OpenStreetMap). */
async function geocoder(adresse) {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=fr&accept-language=fr&q=${encodeURIComponent(adresse)}`);
  const l = await r.json();
  if (!l.length) throw new Error('introuvable');
  return new Coordonnees(Number(l[0].lat), Number(l[0].lon));
}

export function EditionPatinoire({ ecran }) {
  const existante = ecran.id ? depot.base.patinoires.find((p) => p.identifiant === ecran.id) : null;
  const [nom, setNom] = useState(existante?.nom ?? '');
  const [ville, setVille] = useState(existante?.ville ?? '');
  const [adresse, setAdresse] = useState(existante?.adresse ?? '');
  const [lat, setLat] = useState(nombre(existante?.latitude ?? ecran.coordonnees?.latitude ?? 0));
  const [lon, setLon] = useState(nombre(existante?.longitude ?? ecran.coordonnees?.longitude ?? 0));
  const [club, setClub] = useState(existante?.clubResident ?? '');
  const [niveau, setNiveau] = useState(existante ? niveauClub(existante) : Competition.LOISIRS);
  const [geo, setGeo] = useState(false);
  const [erreur, setErreur] = useState(null);
  const enregistrer = () => {
    const p = {
      ...(existante ?? Patinoire()), nom: nom.trim(), ville: ville.trim(), adresse,
      latitude: Number(lat.replace(',', '.')) || 0, longitude: Number(lon.replace(',', '.')) || 0,
      clubResident: club, niveauClubBrut: niveau.brut, modifieeParMoi: true,
    };
    modifier((b) => remplacerPatinoire(b, p));
    nav.retour();
  };
  const trouver = async () => {
    setGeo(true); setErreur(null);
    try {
      const c = await geocoder([adresse, ville].filter(Boolean).join(', '));
      setLat(nombre(c.latitude)); setLon(nombre(c.longitude));
    } catch { setErreur('Adresse introuvable.'); }
    setGeo(false);
  };
  return html`<div class="ecran formulaire">
    <${Barre} titre=${existante ? 'Modifier la patinoire' : 'Nouvelle patinoire'}
      gauche=${html`<button class="capsule-verre rond" aria-label="Annuler" onClick=${() => nav.retour()}>✕</button>`}
      droite=${html`<button class="capsule-bleue" disabled=${nom.trim() === ''} onClick=${enregistrer}>Enregistrer</button>`} />
    <div style="height:12px"></div>
    <${Section}>
      <${LigneChamp} valeur=${nom} surChange=${setNom} placeholder="Nom" />
      <${LigneChamp} valeur=${ville} surChange=${setVille} placeholder="Ville" />
      <${LigneChamp} valeur=${adresse} surChange=${setAdresse} placeholder="Adresse" />
      ${geo ? html`<div class="ligne secondaire">Recherche…</div>` : html`<${LigneBouton} texte="Trouver les coordonnées" actif=${adresse !== '' || ville !== ''} surClic=${trouver} />`}
      ${erreur && html`<div class="ligne rouge petit">${erreur}</div>`}
    <//>
    <${Section} titre="Coordonnées" pied="Recherche d'adresse : Nominatim (© OpenStreetMap).">
      <${LigneChamp} libelle="Latitude" valeur=${lat} surChange=${setLat} droite mode="decimal" />
      <${LigneChamp} libelle="Longitude" valeur=${lon} surChange=${setLon} droite mode="decimal" />
    <//>
    <${Section} titre="Club">
      <${LigneChamp} valeur=${club} surChange=${setClub} placeholder="Club résident" />
      <${LigneMenu} libelle="Niveau du club" valeur=${niveau} options=${Competition.entries.map((c) => ({ valeur: c, texte: c.libelle }))} surChange=${setNiveau} />
    <//>
  </div>`;
}

export { geocoder, StatutMatch, HEX, toast, pluriel };
