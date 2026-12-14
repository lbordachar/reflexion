// Onglet Stats : tableau de bord, filtres et bilan PDF (même contenu que l'app iPhone).

import {
  html, Barre, Section, LigneMenu, LigneInterrupteur, LigneBouton, SchemaPatinoire, partagerFichier, toast,
  HEX, alpha, D, versChampJour, useState, useMemo,
} from './commun.js';
import { depot, nav, ui, majUi } from '../etat.js';
import { Competition, RoleArbitre, ZoneGlace, Verdict } from '../domaine/enumerations.js';
import { pourcentage, dateParis, plusJoursParis, maintenant, composantes } from '../domaine/temps.js';
import { Statistiques, FiltreStatistiques, filtreEstVide, tousLesMatchs } from '../domaine/statistiques.js';
import { LigneDateHeure } from './saison.js';

export function resumeFiltre(f) {
  const l = [f.saison ? `Saison ${f.saison.libelle}` : 'Toutes les saisons'];
  if (f.competitions.length) l.push(Competition.entries.filter((c) => f.competitions.includes(c)).map((c) => c.libelleCourt).join(', '));
  if (f.role) l.push(f.role.libelle);
  if (!f.inclurePropositionsIA) l.push('sans propositions IA');
  if (f.intervalle) l.push(`du ${D.court(f.intervalle[0])} au ${D.court(f.intervalle[1])}`);
  return l.join(' · ');
}

const FILTRES_SVG = (plein) => html`<svg width="20" height="20" viewBox="0 0 24 24" fill=${plein ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>`;

export function EcranStats() {
  const base = depot.base;
  const filtre = ui.filtreStatistiques;
  const tous = useMemo(() => tousLesMatchs(base), [base]);
  const stats = useMemo(() => new Statistiques(tous, filtre), [tous, filtre]);
  const aDesDonnees = tous.some((m) => m.annotations.some((a) => a.estQualifiee));
  const exporter = async () => {
    try {
      const blob = await bilanPDF(stats);
      await partagerFichier(blob, `Bilan-RefLexion-${filtre.saison?.libelle ?? 'toutes-saisons'}.pdf`);
    } catch (e) {
      console.error(e);
      toast('Impossible de créer le PDF.');
    }
  };
  return html`<div class="ecran">
    <${Barre} droite=${html`
      <button class="capsule-verre" disabled=${stats.estVide} onClick=${exporter}>PDF</button>
      <button class="capsule-verre rond" aria-label="Filtres" disabled=${!aDesDonnees} onClick=${() => nav.ouvrir({ type: 'filtres' })}>${FILTRES_SVG(!filtreEstVide(filtre))}</button>`} />
    <div class="grand-titre">Statistiques</div>
    ${!aDesDonnees ? html`<div class="vide"><h3>Pas encore de statistiques</h3><p>Ouvrez un match, analysez son replay et qualifiez vos annotations : vos statistiques apparaîtront ici.</p></div>`
      : stats.estVide ? html`<div class="vide"><h3>Aucun résultat</h3><p>Aucun match analysé ne correspond aux filtres.</p>
          <button class="capsule-bleue" onClick=${() => majUi({ filtreStatistiques: FiltreStatistiques() })}>Réinitialiser les filtres</button></div>`
      : html`<${TableauDeBord} stats=${stats} />`}
  </div>`;
}

function TableauDeBord({ stats }) {
  const tuile = (titre, valeur, detail, c) => html`<div class="tuile" style=${`background:linear-gradient(135deg,${c},${alpha(c, 0.75)});box-shadow:0 6px 16px ${alpha(c, 0.35)}`}>
    <span>${titre}</span><b>${valeur}</b><span style="font-weight:500">${detail}</span></div>`;
  const carte = (titre, contenu, pied = null) => html`<div class="carte-blanche"><h3>${titre}</h3>${contenu}${pied && html`<div class="sous" style="margin-top:8px">${pied}</div>`}</div>`;
  return html`
    ${!filtreEstVide(stats.filtre) && html`<div class="sous-titre-ecran" style="margin-top:0">${resumeFiltre(stats.filtre)}</div>`}
    ${stats.nonQualifiees > 0 && html`<div style="margin:0 16px 16px;border-radius:16px;overflow:hidden;display:flex;background:${alpha(HEX.orange, 0.12)}">
      <div style="width:5px;background:var(--orange)"></div>
      <div style="padding:12px"><div class="gras petit">${stats.nonQualifiees === 1 ? "1 marquage n'est pas encore qualifié et ne compte pas dans les statistiques" : `${stats.nonQualifiees} marquages ne sont pas encore qualifiés et ne comptent pas dans les statistiques`}</div>
      <div class="sous">Ouvre le match, touche un marquage puis Qualifier.</div></div></div>`}
    <div class="tuiles">
      ${tuile('Bonnes décisions', pourcentage(stats.tauxBonnesDecisions ?? 0), `${stats.bonnes} sur ${stats.nombreDecisions}`, HEX.vert)}
      ${tuile('Matchs analysés', stats.nombreMatchsAnalyses, `${stats.nombreDecisions} décisions`, HEX.bleu)}
      ${tuile('Série en cours', stats.serieActuelle, `Record : ${stats.meilleureSerie}`, HEX.orange)}
    </div>
    ${carte('Taux de bonnes décisions', html`<${GraphiqueEvolution} points=${stats.evolution} />`, `Courbe : moyenne glissante sur ${Statistiques.FENETRE_MOYENNE} matchs`)}
    ${stats.pointsATravailler.length > 0 && carte('À travailler en priorité', stats.pointsATravailler.map((p, i) => html`
      <div style="display:flex;gap:10px;padding:6px 0">
        <span class="rouge gras">${i + 1}</span>
        <div><div class="gras">${p.typeAction}</div>
        <div class="sous">${[`${p.occurrences} fois`, `${p.mauvaises} mauvaise(s)`, `${p.discutables} discutable(s)`, ...(p.erreursMajeures > 0 ? [`${p.erreursMajeures} majeure(s)`] : [])].join(' · ')}</div></div>
      </div>`))}
    ${stats.penalites.length > 0 && carte('Pénalités les plus sifflées', html`<${BarresErreurs} lignes=${stats.penalites.slice(0, 8).map((p) => [p.nom, p.mauvaises, p.discutables, p.occurrences])} total />`)}
    ${carte('Erreurs par zone', html`<${GlaceZones} zones=${stats.parZone} />`, "Plus la zone est rouge, plus elle concentre d'erreurs")}
    ${carte('Erreurs par période', html`<${BarresVerticales} lignes=${stats.parPeriode.map((r) => [r.cle.libelleCourt, r.mauvaises, r.discutables])} />`)}
    ${carte('Erreurs par compétition', html`<${BarresErreurs} lignes=${stats.parCompetition.map((r) => [r.cle.libelleCourt, r.mauvaises, r.discutables])} />`)}
    ${carte('Erreurs par patinoire', html`<${BarresErreurs} lignes=${stats.parPatinoire.slice(0, 8).map((r) => [r.cle, r.mauvaises, r.discutables])} />`)}
    ${carte('Arbitre principal et juge de ligne', stats.comparaisonRoles.map((r) => html`
      <div style="padding:6px 0">
        <div style="display:flex;justify-content:space-between"><span class="gras">${r.role.libelle}</span><span class="gras">${pourcentage(r.taux)}</span></div>
        <div class="barre-prog" style="margin:6px 0"><i style=${`width:${(r.taux ?? 0) * 100}%;background:var(--vert)`}></i></div>
        <div class="sous">${r.matchs} match(s), ${r.decisions} décisions, ${r.mauvaises} mauvaises, ${r.discutables} discutables</div>
      </div>`))}
  `;
}

const Legende = ({ elements }) => html`<div class="legende">${elements.map(([n, c]) => html`<span><i style=${`background:${c}`}></i>${n}</span>`)}</div>`;

function GraphiqueEvolution({ points }) {
  const L = 340; const H = 170; const g = 34; const b = 8;
  if (points.length === 0) return html`<div class="sous">Aucun match analysé.</div>`;
  const t0 = points[0].date; const t1 = points[points.length - 1].date;
  const x = (d) => (t1 === t0 ? g + (L - g) / 2 : g + ((d - t0) / (t1 - t0)) * (L - g - 6));
  const y = (v) => H - b - v * (H - 2 * b);
  const chemin = (cle) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p[cle]).toFixed(1)}`).join('');
  return html`<svg viewBox=${`0 0 ${L} ${H}`} style="width:100%;display:block">
    ${[1, 0.75, 0.5, 0.25, 0].map((v) => html`<line x1=${g} x2=${L} y1=${y(v)} y2=${y(v)} stroke="var(--separateur)" stroke-width=".8" />
      <text x="0" y=${y(v) + 3} font-size="10" fill="var(--secondaire)">${Math.round(v * 100)} %</text>`)}
    <path d=${chemin('taux')} fill="none" stroke="#8E8E93" stroke-width="1.4" stroke-dasharray="4 3" />
    ${points.map((p) => html`<circle cx=${x(p.date)} cy=${y(p.taux)} r="3" fill="#8E8E93" />`)}
    <path d=${chemin('moyenneGlissante')} fill="none" stroke=${HEX.bleu} stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
  <${Legende} elements=${[['Par match', '#8E8E93'], ['Moyenne glissante', HEX.bleu]]} />`;
}

function BarresErreurs({ lignes, total = false }) {
  if (lignes.length === 0) return html`<div class="sous">Aucune donnée.</div>`;
  const max = Math.max(1, ...lignes.map((l) => (total ? l[3] : l[1] + l[2])));
  return html`${lignes.map(([nom, m, d, n]) => html`<div style="padding:5px 0">
      <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:4px"><span>${nom}</span><span class="secondaire">${total ? n : m + d}</span></div>
      <div class="barre-prog">
        <i style=${`width:${(m / max) * 100}%;background:var(--rouge)`}></i>
        <i style=${`width:${(d / max) * 100}%;background:var(--orange)`}></i>
        ${total && html`<i style=${`width:${((n - m - d) / max) * 100}%;background:var(--vert)`}></i>`}
      </div></div>`)}
    <${Legende} elements=${[['Mauvaises', HEX.rouge], ['Discutables', HEX.orange], ...(total ? [['Bonnes', HEX.vert]] : [])]} />`;
}

function BarresVerticales({ lignes }) {
  const max = Math.max(1, ...lignes.map((l) => l[1] + l[2]));
  const L = 340; const H = 140; const haut = H - 22; const pas = L / lignes.length;
  return html`<svg viewBox=${`0 0 ${L} ${H}`} style="width:100%;display:block">
    ${lignes.map(([nom, m, d], i) => {
      const cx = pas * i + pas / 2; const hm = (haut * m) / max; const hd = (haut * d) / max;
      return html`<g><rect x=${cx - 14} y=${haut - hm} width="28" height=${hm} rx="3" fill=${HEX.rouge} />
        <rect x=${cx - 14} y=${haut - hm - hd} width="28" height=${hd} rx="3" fill=${HEX.orange} />
        <text x=${cx} y=${haut - hm - hd - 4} font-size="11" text-anchor="middle" fill="var(--secondaire)">${m + d || ''}</text>
        <text x=${cx} y=${H - 4} font-size="12" text-anchor="middle" fill="var(--texte)">${nom}</text></g>`;
    })}
  </svg><${Legende} elements=${[['Mauvaises', HEX.rouge], ['Discutables', HEX.orange]]} />`;
}

function GlaceZones({ zones }) {
  const max = Math.max(1, ...zones.map((z) => z.erreurs));
  const intensites = new Map(zones.map((z) => [z.cle, z.decisions === 0 ? 0 : 0.1 + (0.9 * z.erreurs) / max]));
  return html`<${SchemaPatinoire} intensites=${intensites} />
    <div style="margin-top:10px">${ZoneGlace.entries.map((cle) => {
      const z = zones.find((x) => x.cle === cle) ?? { mauvaises: 0, discutables: 0, erreurs: 0, decisions: 0 };
      const c = z.decisions === 0 ? 'rgba(142,142,147,.25)' : z.erreurs === 0 ? alpha(HEX.vert, 0.4) : alpha(HEX.rouge, 0.25 + (0.65 * z.erreurs) / max);
      return html`<div style="display:flex;align-items:center;gap:8px;padding:3px 0">
        <span style=${`width:14px;height:14px;border-radius:50%;background:${c};border:1px solid rgba(108,108,112,.4)`}></span>
        <span style="flex:1" class="petit">${cle.libelle}</span><span class="sous">${z.mauvaises} mauv. · ${z.discutables} disc.</span></div>`;
    })}</div>`;
}

// ---------- Filtres ----------

export function EcranFiltres() {
  const actuel = ui.filtreStatistiques;
  const [b, setB] = useState(actuel);
  const [dates, setDates] = useState(actuel.intervalle != null);
  const [debut, setDebut] = useState(actuel.intervalle?.[0] ?? plusJoursParis(maintenant(), -91));
  const [fin, setFin] = useState(actuel.intervalle?.[1] ?? maintenant());
  const saisons = useMemo(() => Statistiques.saisons(tousLesMatchs(depot.base)), []);
  const appliquer = () => {
    let intervalle = null;
    if (dates) {
      const cd = composantes(debut); const cf = composantes(fin);
      const d = dateParis(cd.annee, cd.mois, cd.jour);
      const f = plusJoursParis(dateParis(cf.annee, cf.mois, cf.jour), 1) - 1000;
      intervalle = [d, Math.max(d, f)];
    }
    majUi({ filtreStatistiques: { ...b, intervalle } });
    nav.retour();
  };
  const basculer = (c) => setB({ ...b, competitions: b.competitions.includes(c) ? b.competitions.filter((x) => x !== c) : [...b.competitions, c] });
  return html`<div class="ecran formulaire">
    <${Barre} titre="Filtres" gauche=${html`<button class="bouton-barre" onClick=${() => nav.retour()}>Annuler</button>`}
      droite=${html`<button class="capsule-bleue" onClick=${appliquer}>Appliquer</button>`} />
    <div style="height:12px"></div>
    <${Section} titre="Saison">
      <${LigneMenu} libelle="Saison" valeur=${b.saison?.anneeDebut ?? null} options=${[{ valeur: null, texte: 'Toutes' }, ...saisons.map((s) => ({ valeur: s.anneeDebut, texte: s.libelle }))]}
        surChange=${(v) => setB({ ...b, saison: v == null ? null : saisons.find((s) => s.anneeDebut === v) })} />
    <//>
    <${Section} titre="Rôle">
      <${LigneMenu} libelle="Rôle" valeur=${b.role} options=${[{ valeur: null, texte: 'Tous' }, ...RoleArbitre.entries.map((r) => ({ valeur: r, texte: r.libelle }))]} surChange=${(v) => setB({ ...b, role: v })} />
    <//>
    <${Section} titre="Compétitions">
      ${Competition.entries.map((c) => html`<${LigneInterrupteur} libelle=${c.libelle} actif=${b.competitions.includes(c)} surChange=${() => basculer(c)} />`)}
    <//>
    <${Section} titre="Période">
      <${LigneInterrupteur} libelle="Limiter à des dates" actif=${dates} surChange=${setDates} />
      ${dates && html`<${LigneDateHeure} libelle="Du" date=${debut} surChange=${setDebut} heure=${false} />
        <${LigneDateHeure} libelle="Au" date=${fin} surChange=${setFin} heure=${false} />`}
    <//>
    <${Section}><${LigneBouton} texte="Réinitialiser" destructif surClic=${() => { setB(FiltreStatistiques()); setDates(false); }} /><//>
  </div>`;
}

// ---------- Bilan PDF (A4, comme BilanPDF de l'app Android et le rendu iOS) ----------

let chargementJsPDF = null;
function jsPDF() {
  if (!chargementJsPDF) {
    chargementJsPDF = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/jspdf.umd.min.js';
      s.onload = () => resolve(window.jspdf.jsPDF);
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return chargementJsPDF;
}

const propre = (t) => String(t).replace(/[  ]/g, ' ').replace(/[–—]/g, '-').replace(/’/g, "'");

export async function bilanPDF(s) {
  const JsPDF = await jsPDF();
  const doc = new JsPDF({ unit: 'pt', format: 'a4' });
  const LARG = 595; const HAUT = 842; const M = 40;
  const lignes = [...s.matchs].reverse();
  const paquets = [];
  for (let i = 0; i < Math.max(1, lignes.length); i += 32) paquets.push(lignes.slice(i, i + 32));
  const total = 2 + paquets.length;
  const txt = (t, x, y, taille, gras = false, gris = false, opts = {}) => {
    doc.setFont('helvetica', gras ? 'bold' : 'normal');
    doc.setFontSize(taille);
    doc.setTextColor(gris ? 142 : 0, gris ? 142 : 0, gris ? 147 : 0);
    doc.text(propre(t), x, y, opts);
  };
  const couleur = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const page = (numero, contenu) => {
    if (numero > 1) doc.addPage();
    let y = M + 22;
    txt("Bilan d'arbitrage", M, y, 22, true);
    y += 16; txt(resumeFiltre(s.filtre), M, y, 11, false, true);
    y += 13; txt(`Généré le ${D.court(Date.now())}`, M, y, 9, false, true);
    y += 10; doc.setDrawColor(200); doc.setLineWidth(0.5); doc.line(M, y, LARG - M, y);
    contenu(y + 18);
    txt('RefLexion', M, HAUT - M + 10, 9, false, true);
    txt(`Page ${numero} / ${total}`, LARG - M, HAUT - M + 10, 9, false, true, { align: 'right' });
  };
  const titre = (y, t) => { txt(t, M, y + 10, 13, true); return y + 22; };
  const chiffres = (y, elements) => {
    const l = (LARG - 2 * M - 16) / 3;
    elements.forEach(([t, v], i) => {
      const x = M + i * (l + 8);
      doc.setFillColor(238, 238, 240); doc.roundedRect(x, y, l, 44, 6, 6, 'F');
      txt(v, x + 8, y + 24, 18, true); txt(t, x + 8, y + 37, 9, false, true);
    });
    return y + 52;
  };
  const tableau = (y0, entetes, rangs, largeurs = null) => {
    const prop = largeurs ?? entetes.map((_, i) => (i === 0 ? 0.3 : 0.7 / (entetes.length - 1)));
    const utile = LARG - 2 * M;
    let y = y0;
    const ligne = (cellules, gras) => {
      let x = M;
      cellules.forEach((c, i) => {
        const w = utile * prop[i];
        doc.setFont('helvetica', gras ? 'bold' : 'normal'); doc.setFontSize(9);
        let t = propre(c);
        while (t.length > 1 && doc.getTextWidth(t) > w - 4) t = `${t.slice(0, -2)}…`;
        txt(t, x, y + 11, 9, gras);
        x += w;
      });
      y += 15;
    };
    ligne(entetes, true);
    doc.setDrawColor(200); doc.line(M, y, LARG - M, y); y += 1;
    rangs.forEach((r, i) => {
      if (i % 2 === 1) { doc.setFillColor(246, 246, 248); doc.rect(M, y, LARG - 2 * M, 15, 'F'); }
      ligne(r, false);
    });
    return y;
  };
  const max = Math.max(1, ...s.parZone.map((z) => z.erreurs));
  const teinteZone = (cle) => {
    const z = s.parZone.find((x) => x.cle === cle);
    if (!z || z.decisions === 0) return [232, 232, 234];
    if (z.erreurs === 0) return [190, 235, 200];
    const a = 0.25 + (0.65 * z.erreurs) / max;
    return [255, Math.round(255 - a * (255 - 59)), Math.round(255 - a * (255 - 48))];
  };

  page(1, (y0) => {
    let y = chiffres(y0, [['Bonnes décisions', pourcentage(s.tauxBonnesDecisions ?? 0)], ['Matchs analysés', `${s.nombreMatchsAnalyses}`], ['Décisions annotées', `${s.nombreDecisions}`]]);
    y = chiffres(y, [['Mauvaises / discutables', `${s.mauvaises} / ${s.discutables}`], ['Erreurs majeures', `${s.erreursMajeures}`], ['Série sans erreur majeure', `${s.serieActuelle} (record ${s.meilleureSerie})`]]);
    y = titre(y + 6, 'Taux de bonnes décisions dans le temps');
    const r = { l: M + 30, t: y, w: LARG - M - (M + 30), h: 170 };
    doc.setDrawColor(220); doc.setLineWidth(0.5);
    [1, 0.75, 0.5, 0.25, 0].forEach((v, i) => {
      const yy = r.t + (r.h * i) / 4;
      doc.line(r.l, yy, r.l + r.w, yy);
      txt(pourcentage(v), r.l - 30, yy + 3, 8, false, true);
    });
    const pts = s.evolution;
    if (pts.length) {
      const t0 = pts[0].date; const t1 = pts[pts.length - 1].date;
      const x = (d) => (t1 === t0 ? r.l + r.w / 2 : r.l + ((d - t0) / (t1 - t0)) * r.w);
      const yv = (v) => r.t + r.h - v * r.h;
      doc.setDrawColor(142, 142, 147); doc.setLineWidth(1.2); doc.setLineDashPattern([4, 3], 0);
      for (let i = 1; i < pts.length; i++) doc.line(x(pts[i - 1].date), yv(pts[i - 1].taux), x(pts[i].date), yv(pts[i].taux));
      doc.setLineDashPattern([], 0);
      doc.setFillColor(142, 142, 147);
      pts.forEach((p) => doc.circle(x(p.date), yv(p.taux), 2.5, 'F'));
      doc.setDrawColor(...couleur(HEX.bleu)); doc.setLineWidth(2.5);
      for (let i = 1; i < pts.length; i++) doc.line(x(pts[i - 1].date), yv(pts[i - 1].moyenneGlissante), x(pts[i].date), yv(pts[i].moyenneGlissante));
    }
    y += 190;
    y = titre(y, 'Erreurs par zone');
    const g = { l: M, t: y, w: 260, h: 110 };
    doc.setFillColor(...teinteZone(ZoneGlace.ZONE_EXTREMITE)); doc.rect(g.l, g.t, g.w * 0.32, g.h, 'F'); doc.rect(g.l + g.w * 0.68, g.t, g.w * 0.32, g.h, 'F');
    doc.setFillColor(...teinteZone(ZoneGlace.ZONE_NEUTRE)); doc.rect(g.l + g.w * 0.34, g.t, g.w * 0.32, g.h, 'F');
    doc.setFillColor(...teinteZone(ZoneGlace.LIGNE_BLEUE)); doc.rect(g.l + g.w * 0.31, g.t, g.w * 0.025, g.h, 'F'); doc.rect(g.l + g.w * 0.665, g.t, g.w * 0.025, g.h, 'F');
    doc.setFillColor(...teinteZone(ZoneGlace.DEVANT_LE_BUT)); doc.roundedRect(g.l + g.w * 0.06, g.t + g.h * 0.32, g.w * 0.1, g.h * 0.36, 5, 5, 'F'); doc.roundedRect(g.l + g.w * 0.84, g.t + g.h * 0.32, g.w * 0.1, g.h * 0.36, 5, 5, 'F');
    doc.setDrawColor(...teinteZone(ZoneGlace.BANDES)); doc.setLineWidth(8); doc.roundedRect(g.l + 4, g.t + 4, g.w - 8, g.h - 8, g.h * 0.3 - 4, g.h * 0.3 - 4, 'S');
    doc.setDrawColor(255, 59, 48); doc.setLineWidth(2); doc.line(g.l + g.w / 2, g.t, g.l + g.w / 2, g.t + g.h);
    doc.setDrawColor(142, 142, 147); doc.setLineWidth(1.2); doc.roundedRect(g.l, g.t, g.w, g.h, g.h * 0.3, g.h * 0.3, 'S');
    let yl = y + 8;
    ZoneGlace.entries.forEach((z) => {
      const rz = s.parZone.find((x) => x.cle === z);
      doc.setFillColor(...teinteZone(z)); doc.circle(M + 280, yl + 4, 5, 'F');
      txt(z.libelle, M + 292, yl + 8, 9);
      txt(`${rz?.mauvaises ?? 0} mauv. · ${rz?.discutables ?? 0} disc.`, M + 410, yl + 8, 9, false, true);
      yl += 18;
    });
    y += 128;
    y = titre(y, 'Erreurs par période');
    const lp = s.parPeriode.map((p) => [p.cle.libelleCourt, p.mauvaises, p.discutables]);
    const mx = Math.max(1, ...lp.map((l) => l[1] + l[2]));
    const pas = (LARG - 2 * M) / lp.length; const haut = 110;
    lp.forEach(([nom, m, d], i) => {
      const cx = M + pas * i + pas / 2; const hm = (haut * m) / mx; const hd = (haut * d) / mx;
      doc.setFillColor(...couleur(HEX.rouge)); if (hm > 0) doc.rect(cx - 12, y + haut - hm, 24, hm, 'F');
      doc.setFillColor(...couleur(HEX.orange)); if (hd > 0) doc.rect(cx - 12, y + haut - hm - hd, 24, hd, 'F');
      txt(nom, cx, y + haut + 14, 8, false, false, { align: 'center' });
    });
  });

  page(2, (y0) => {
    let y = titre(y0, 'Points à travailler');
    if (s.pointsATravailler.length === 0) { txt("Pas assez d'occurrences pour dégager des points à travailler.", M, y + 8, 10, false, true); y += 20; }
    else s.pointsATravailler.forEach((p, i) => {
      txt(`${i + 1}. ${p.typeAction}`, M, y + 9, 11, true);
      txt(`${p.occurrences} occurrences, ${p.mauvaises} mauvaises, ${p.discutables} discutables, ${p.erreursMajeures} majeures`, M, y + 21, 9, false, true);
      y += 28;
    });
    y = titre(y + 6, 'Arbitre principal et juge de ligne');
    y = tableau(y, ['Rôle', 'Matchs', 'Décisions', 'Mauvaises', 'Discutables', 'Taux'], s.comparaisonRoles.map((r) => [r.role.libelle, `${r.matchs}`, `${r.decisions}`, `${r.mauvaises}`, `${r.discutables}`, pourcentage(r.taux)]));
    y = titre(y + 10, 'Par compétition');
    y = tableau(y, ['Compétition', 'Matchs', 'Décisions', 'Mauvaises', 'Discutables', 'Taux'], s.parCompetition.map((l) => [l.cle.libelle, `${s.matchs.filter((m) => m.competition === l.cle).length}`, `${l.decisions}`, `${l.mauvaises}`, `${l.discutables}`, pourcentage(l.taux)]));
    if (s.penalites.length) {
      y = titre(y + 10, 'Pénalités les plus sifflées');
      y = tableau(y, ['Pénalité', 'Sifflées', 'Mauvaises', 'Discutables'], s.penalites.slice(0, 8).map((p) => [p.nom, `${p.occurrences}`, `${p.mauvaises}`, `${p.discutables}`]));
    }
    y = titre(y + 10, 'Par patinoire');
    tableau(y, ['Patinoire', 'Décisions', 'Mauvaises', 'Discutables'], s.parPatinoire.slice(0, 8).map((p) => [p.cle, `${p.decisions}`, `${p.mauvaises}`, `${p.discutables}`]));
  });

  paquets.forEach((paquet, i) => page(3 + i, (y0) => {
    const y = titre(y0, i === 0 ? 'Matchs analysés' : 'Matchs analysés (suite)');
    tableau(y, ['Date', 'Match', 'Compétition', 'Rôle', 'Taux'],
      paquet.map((m) => [D.numerique(m.date), m.titre, m.competition.libelleCourt, m.role.libelle, pourcentage(Statistiques.tauxMatch(m))]),
      [0.15, 0.37, 0.14, 0.22, 0.12]);
  }));
  return doc.output('blob');
}

export { Verdict };
