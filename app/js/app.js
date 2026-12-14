// Point d'entrée : compte, onglets en verre, piles d'écrans.

import { render } from '../vendor/preact.mjs';
import { html, MenuAction, Dialogue, Toast } from './ui/commun.js';
import { useApp, nav, ONGLETS, depot } from './etat.js';
import { compte, demarrer } from './compte.js';
import { AccueilCompte, NouveauMotDePasse, DialogueConflit, EcranCompte } from './ui/compte.js';
import { EcranSaison, FicheMatch, EditionMatch, EcranImport } from './ui/saison.js';
import { EcranStats, EcranFiltres } from './ui/stats.js';
import { EcranCarte, FichePatinoire, EditionPatinoire } from './ui/carte.js';
import { EcranReglages, EcranDomicile, EcranCatalogue } from './ui/reglages.js';
import { EcranRapport, EcranComparaison } from './ui/rapport.js';
import { EcranVideo } from './ui/video.js';

const PICTOS = {
  saison: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
  stats: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 20V11M12 20V4M19 20v-7"/></svg>`,
  carte: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>`,
};

// Écrans sans barre d'onglets (formulaires et vidéo), comme sur iOS.
const SANS_ONGLETS = new Set(['edition', 'import', 'filtres', 'editionPatinoire', 'video']);

function Ecran({ e }) {
  switch (e.type) {
    case 'saison': return html`<${EcranSaison} />`;
    case 'stats': return html`<${EcranStats} />`;
    case 'carte': return html`<${EcranCarte} />`;
    case 'fiche': return html`<${FicheMatch} id=${e.id} />`;
    case 'edition': return html`<${EditionMatch} ecran=${e} />`;
    case 'import': return html`<${EcranImport} ecran=${e} />`;
    case 'filtres': return html`<${EcranFiltres} />`;
    case 'patinoire': return html`<${FichePatinoire} id=${e.id} />`;
    case 'editionPatinoire': return html`<${EditionPatinoire} ecran=${e} />`;
    case 'reglages': return html`<${EcranReglages} />`;
    case 'compte': return html`<${EcranCompte} />`;
    case 'domicile': return html`<${EcranDomicile} />`;
    case 'catalogue': return html`<${EcranCatalogue} />`;
    case 'rapport': return html`<${EcranRapport} match=${e.match} />`;
    case 'comparaison': return html`<${EcranComparaison} match=${e.match} />`;
    case 'video': return html`<${EcranVideo} match=${e.match} />`;
    default: return null;
  }
}

function App() {
  useApp();
  if (compte.etat === 'chargement') return html`<div class="accueil-compte"><img class="logo" src="icones/icone-180.png" alt="" /></div>`;
  if (compte.etat !== 'connecte' || !depot.pret) {
    return html`<${AccueilCompte} /><${Dialogue} />`;
  }
  const courant = nav.courant;
  const cle = `${nav.onglet}-${nav.pile.length}-${courant.type}-${courant.id ?? courant.match ?? ''}`;
  return html`
    <div key=${cle}><${Ecran} e=${courant} /></div>
    ${!SANS_ONGLETS.has(courant.type) && html`<nav class="onglets">${ONGLETS.map((o) => html`
      <button class=${nav.onglet === o.cle ? 'actif' : ''} onClick=${() => { if (nav.onglet === o.cle) nav.retour(99); else nav.choisirOnglet(o.cle); window.scrollTo(0, 0); }}>
        ${PICTOS[o.cle]}<span>${o.libelle}</span></button>`)}</nav>`}
    <${MenuAction} /><${Dialogue} /><${DialogueConflit} /><${NouveauMotDePasse} /><${Toast} />`;
}

render(html`<${App} />`, document.getElementById('app'));
demarrer();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker?.register('sw.js').catch(() => {});
}
