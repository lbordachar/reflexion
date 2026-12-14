// Rapport du superviseur et comparaison avec l'auto-analyse.

import {
  html, Barre, Section, Ligne, LigneChamp, LigneTexte, LigneMenu, LigneBouton, LigneInterrupteur, Feuille, Recherche,
  BoutonsVerdict, couleurVerdict, signeVerdict, HEX, alpha, useState,
} from './commun.js';
import { depot, modifier, nav, confirmer } from '../etat.js';
import { Verdict, CategorieAction } from '../domaine/enumerations.js';
import { Timecode, normalise, pourcentage } from '../domaine/temps.js';
import {
  RapportSuperviseur, PointRapport, rapportDe, pointsDe, typeDe, verdict, categorie, annotationsDe,
  remplacerRapport, remplacerPoint,
} from '../domaine/modeles.js';
import { ComparateurSuperviseur, ElementVerdict, IssueComparaison, estDesaccord } from '../domaine/calculs.js';
import { LigneDateHeure } from './saison.js';
import { typesTries } from './reglages.js';

const SigneVerdict = ({ v }) => html`<span style=${`flex:none;width:24px;height:24px;border-radius:50%;background:${couleurVerdict(v)};color:#fff;font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center`}>${signeVerdict(v)}</span>`;

export function EcranRapport({ match: idMatch }) {
  const base = depot.base;
  const rapport = rapportDe(base, idMatch);
  const [point, setPoint] = useState(undefined);
  const maj = (r) => modifier((b) => remplacerRapport(b, r));
  if (!rapport) {
    return html`<div class="ecran"><${Barre} retour titre="Rapport du superviseur" />
      <div class="vide"><h3>Pas de rapport</h3><p>Saisis la note et les remarques du superviseur pour ce match.</p>
        <button class="capsule-bleue" onClick=${() => maj(RapportSuperviseur({ match: idMatch }))}>Créer le rapport</button></div></div>`;
  }
  const points = pointsDe(base, rapport.identifiant);
  return html`<div class="ecran">
    <${Barre} retour titre="Rapport du superviseur" />
    <div style="height:12px"></div>
    <${Section}>
      <${LigneDateHeure} libelle="Date" date=${rapport.date} heure=${false} surChange=${(d) => maj({ ...rapport, date: d })} />
      <${LigneMenu} libelle="Note globale" valeur=${rapport.noteGlobale} options=${[{ valeur: null, texte: 'Non renseignée' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ valeur: n, texte: `${n} / 10` }))]} surChange=${(v) => maj({ ...rapport, noteGlobale: v })} />
    <//>
    <${Section} titre="Commentaire"><${LigneTexte} valeur=${rapport.commentaire} surChange=${(v) => maj({ ...rapport, commentaire: v })} placeholder="Commentaire général" lignes=${3} /><//>
    <${Section} titre="Points forts"><${LigneTexte} valeur=${rapport.pointsForts} surChange=${(v) => maj({ ...rapport, pointsForts: v })} placeholder="Points forts" lignes=${2} /><//>
    <${Section} titre="Axes de travail"><${LigneTexte} valeur=${rapport.axesTravail} surChange=${(v) => maj({ ...rapport, axesTravail: v })} placeholder="Axes de travail" lignes=${2} /><//>
    <${Section} titre="Points relevés">
      ${points.map((p) => html`<button class="ligne cliquable" key=${p.identifiant} onClick=${() => setPoint(p)}>
        <${SigneVerdict} v=${verdict(p)} />
        <div class="libelle">${typeDe(base, p.typeAction)?.nom ?? 'Sans type'}${p.commentaire && html`<div class="sous">${p.commentaire}</div>`}</div>
        ${p.timecode != null && html`<span class="sous">${Timecode.court(p.timecode)}</span>`}
      </button>`)}
      <${LigneBouton} texte="Ajouter un point" surClic=${() => setPoint(null)} />
    <//>
    <${Section}><${Ligne} libelle="Comparer avec mon auto-analyse" chevron surClic=${() => nav.ouvrir({ type: 'comparaison', match: idMatch })} /><//>
    ${point !== undefined && html`<${EditionPoint} point=${point} rapport=${rapport} surFermer=${() => setPoint(undefined)} />`}
  </div>`;
}

function EditionPoint({ point, rapport, surFermer }) {
  const base = depot.base;
  const [v, setV] = useState(point ? verdict(point) : Verdict.MAUVAISE);
  const [type, setType] = useState(point?.typeAction ?? null);
  const [commentaire, setCommentaire] = useState(point?.commentaire ?? '');
  const [avecTc, setAvecTc] = useState(point?.timecode != null);
  const [tc, setTc] = useState(point?.timecode != null ? Timecode.court(point.timecode) : '');
  const [choix, setChoix] = useState(false);
  const enregistrer = () => {
    const cible = { ...(point ?? PointRapport({ rapport: rapport.identifiant })), typeAction: type, verdictBrut: v.brut, commentaire, timecode: avecTc ? Timecode.analyser(tc) : null };
    modifier((b) => remplacerPoint(b, cible));
    surFermer();
  };
  return html`<${Feuille} titre=${point ? 'Modifier le point' : 'Nouveau point'} gauche=${html`<button class="bouton-barre" onClick=${surFermer}>Annuler</button>`}
    droite=${html`<button class="capsule-bleue" onClick=${enregistrer}>Enregistrer</button>`} surFermer=${surFermer}>
    <div style="padding:12px 16px"><${BoutonsVerdict} verdict=${v} surChoix=${setV} /></div>
    <${Section}>
      <${Ligne} libelle="Type d'action" valeur=${typeDe(base, type)?.nom ?? 'Choisir'} chevron surClic=${() => setChoix(true)} />
      <${LigneTexte} valeur=${commentaire} surChange=${setCommentaire} placeholder="Commentaire" lignes=${2} />
    <//>
    <${Section}>
      <${LigneInterrupteur} libelle="Timecode dans la vidéo" actif=${avecTc} surChange=${setAvecTc} />
      ${avecTc && html`<${LigneChamp} valeur=${tc} surChange=${setTc} placeholder="mm:ss" mode="numeric" />`}
    <//>
    ${point && html`<${Section}><${LigneBouton} texte="Supprimer le point" destructif surClic=${() => { modifier((b) => ({ ...b, pointsRapport: b.pointsRapport.filter((p) => p.identifiant !== point.identifiant) })); surFermer(); }} /><//>`}
    ${choix && html`<${SelecteurType} selection=${type} surFermer=${() => setChoix(false)} surChoix=${setType} />`}
  <//>`;
}

/** Choix d'un type d'action actif, groupé par catégorie, avec recherche. */
export function SelecteurType({ selection, surFermer, surChoix }) {
  const [recherche, setRecherche] = useState('');
  const t = normalise(recherche.trim());
  const types = typesTries(depot.base).filter((x) => (x.actif || x.identifiant === selection) && (t === '' || normalise(`${x.nom} ${x.numeroRegle}`).includes(t)));
  return html`<${Feuille} titre="Type d'action" surFermer=${surFermer}>
    <${Recherche} valeur=${recherche} surChange=${setRecherche} placeholder="Rechercher une action ou une règle" />
    ${selection && html`<${Section}><button class="ligne destructif" onClick=${() => { surChoix(null); surFermer(); }}>Aucun type</button><//>`}
    ${CategorieAction.entries.map((c) => {
      const l = types.filter((x) => categorie(x) === c);
      return l.length > 0 && html`<${Section} titre=${c.libelle} key=${c.brut}>
        ${l.map((x) => html`<button class="ligne cliquable" key=${x.identifiant} onClick=${() => { surChoix(x.identifiant); surFermer(); }}>
          <div class="libelle bleu">${x.nom}</div>${x.numeroRegle && html`<span class="sous">Règle ${x.numeroRegle}</span>`}
          ${x.identifiant === selection && html`<span class="bleu">✓</span>`}
        </button>`)}
      <//>`;
    })}
  <//>`;
}

// ---------- Comparaison ----------

const couleurIssue = (i) => (i === IssueComparaison.ACCORD ? HEX.vert : i === IssueComparaison.DESACCORD_LEGER ? HEX.orange : i === IssueComparaison.DESACCORD_FORT ? HEX.rouge : null);
const signeIssue = (i) => (i === IssueComparaison.ACCORD ? '✓' : i === IssueComparaison.DESACCORD_LEGER ? '!' : i === IssueComparaison.DESACCORD_FORT ? '✕' : '–');

export function EcranComparaison({ match: idMatch }) {
  const base = depot.base;
  const element = (t, v) => ElementVerdict(t.identifiant, t.nom, categorie(t), v);
  const moi = annotationsDe(base, idMatch).filter((a) => a.estQualifiee).map((a) => { const t = typeDe(base, a.typeAction); return t ? element(t, verdict(a)) : null; }).filter(Boolean);
  const rapport = rapportDe(base, idMatch);
  const sup = (rapport ? pointsDe(base, rapport.identifiant) : []).map((p) => { const t = typeDe(base, p.typeAction); return t ? element(t, verdict(p)) : null; }).filter(Boolean);
  const r = ComparateurSuperviseur.comparer(moi, sup);
  const ligne = (l) => {
    const c = couleurIssue(l.issue);
    const fond = estDesaccord(l.issue) ? alpha(c, 0.12) : l.issue === IssueComparaison.ACCORD ? alpha(HEX.vert, 0.08) : 'transparent';
    const puce = (nom, v, n) => html`<span class="sous">${nom} ${v ? html`<b style=${`color:${couleurVerdict(v)}`}>${v.libelle} ×${n}</b>` : '–'}</span>`;
    return html`<div class="ligne" style=${`background:${fond}`} key=${l.id}>
      <span style=${`flex:none;width:24px;height:24px;border-radius:50%;background:${c ?? 'rgba(108,108,112,.3)'};color:#fff;font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center`}>${signeIssue(l.issue)}</span>
      <div class="libelle">${l.libelle}<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:3px">${puce('Moi', l.verdictMoi, l.nombreMoi)}${puce('Sup.', l.verdictSuperviseur, l.nombreSuperviseur)}
        ${l.tauxAccord != null && html`<span class="sous">Accord ${pourcentage(l.tauxAccord)}</span>`}</div></div>
    </div>`;
  };
  return html`<div class="ecran">
    <${Barre} retour titre="Comparaison" />
    <div class="carte-blanche" style="text-align:center;margin-top:12px">
      <div class="secondaire petit">Taux d'accord</div>
      <div style="font-size:44px;font-weight:700;color:var(--bleu)">${pourcentage(r.tauxAccord)}</div>
      <div class="sous">${r.comparables > 0 ? `${r.accords} accord(s), ${r.desaccords} désaccord(s) sur ${r.comparables} type(s) évalués des deux côtés`
        : "Aucun type d'action évalué à la fois par toi et par le superviseur. Qualifie tes marquages avec un type et ajoute des points au rapport."}</div>
    </div>
    ${r.parCategorie.length > 0 && html`<${Section} titre="Par catégorie">${r.parCategorie.map(ligne)}<//>`}
    ${r.parType.length > 0 && html`<${Section} titre="Par type d'action">${r.parType.map(ligne)}<//>`}
  </div>`;
}

export { confirmer };
