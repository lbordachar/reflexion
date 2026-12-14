// Onglet Saison : bilan, prochain match, liste par mois ; fiche match, édition, import de désignations.

import {
  html, Barre, Section, Ligne, LigneChamp, LigneTexte, LigneMenu, LigneBouton, Recherche, Segments, PuceCompetition,
  PhotoPatinoire, IllustrationGlace, Feuille, ouvrirMenu, demander, toast, useAppuiLong, choisirFichier,
  couleurCompetition, alpha, HEX, D, versChampDate, pluriel, useState, useMemo,
} from './commun.js';
import { depot, modifier, nav, ui, majUi, confirmer, alerter } from '../etat.js';
import { Competition, RoleArbitre, SystemeArbitrage, StatutMatch } from '../domaine/enumerations.js';
import { Saison, maintenant, normalise, pourcentage, dateParis, plusJoursParis, avecHeureParis, composantes } from '../domaine/temps.js';
import {
  Match, Officiel, competition, role, systeme, statut, titre, scoreAffiche, saisonDe, patinoireDe, officielDe, nomComplet,
  nomEtVille, niveauClub, remplacerMatch, remplacerOfficiel, supprimerMatch, videosDe, reglagesCourants, domicile,
  aDesCoordonnees, coordonnees,
} from '../domaine/modeles.js';
import { ResumeWidget, HoraireDepart, RecherchePatinoire } from '../domaine/calculs.js';
import { ParseurDesignation } from '../domaine/parseur.js';
import { ecrireFichier, supprimerFichier } from '../stockage.js';

// ---------- Actions ----------

export function departConseille(match, base) {
  const r = reglagesCourants(base);
  const dom = domicile(r);
  const p = patinoireDe(base, match.patinoire);
  if (!dom || !p || !aDesCoordonnees(p)) return null;
  const { dureeSecondes } = HoraireDepart.trajetEstime(dom, coordonnees(p));
  return new HoraireDepart(match.date, dureeSecondes, r.margeAvantCoupEnvoiMinutes).depart;
}

export function supprimerMatchAvecFichiers(id) {
  const fichiers = videosDe(depot.base, id).map((v) => v.fichierLocal).filter(Boolean);
  modifier((b) => supprimerMatch(b, id));
  for (const f of fichiers) supprimerFichier(f).catch(() => {});
  supprimerFichier(`photo:${id}`).catch(() => {});
}

const confirmerSuppression = (id, apres = null) => confirmer({
  titre: 'Supprimer ce match ?', message: 'Les annotations et le rapport associés seront aussi supprimés.',
  surConfirmer: () => { apres?.(); supprimerMatchAvecFichiers(id); },
});

const estAVenir = (m) => statut(m) === StatutMatch.DESIGNE && m.date > maintenant() - 3 * 3600000;

// ---------- Écran Saison ----------

export function EcranSaison() {
  const base = depot.base;
  const [recherche, setRecherche] = useState('');
  const saison = ui.saison;
  const tous = [...base.matchs].sort((a, b) => a.date - b.date);
  const termes = normalise(recherche).split(' ').filter(Boolean);
  const filtres = tous.filter((m) => {
    if (!saison.contient(m.date)) return false;
    if (termes.length === 0) return true;
    const p = patinoireDe(base, m.patinoire);
    const champs = normalise([m.equipeDomicile, m.equipeExterieur, p?.nom ?? '', p?.ville ?? ''].join(' '));
    return termes.every((t) => champs.includes(t));
  });
  const passesNonJoues = filtres.filter((m) => statut(m) === StatutMatch.DESIGNE && !estAVenir(m));
  const prochain = tous.find(estAVenir);
  const sections = useMemo(() => {
    const grouper = (liste, suffixe, croissant) => {
      const groupes = new Map();
      for (const m of liste) {
        const c = composantes(m.date);
        const cle = c.annee * 100 + c.mois;
        if (!groupes.has(cle)) groupes.set(cle, []);
        groupes.get(cle).push(m);
      }
      const cles = [...groupes.keys()].sort((a, b) => (croissant ? a - b : b - a));
      return cles.map((k) => {
        const l = groupes.get(k).sort((a, b) => (croissant ? a.date - b.date : b.date - a.date));
        return { id: `${suffixe}${k}`, titre: D.moisAnnee(l[0].date) + suffixe, matchs: l };
      });
    };
    return [...grouper(filtres.filter(estAVenir), ' · à venir', true), ...grouper(filtres.filter((m) => !estAVenir(m)), '', false)];
  }, [base, saison, recherche]);
  const saisons = [...new Set([...tous.map((m) => saisonDe(m).anneeDebut), Saison.courante.anneeDebut])].sort((a, b) => b - a).map((a) => new Saison(a));
  const resume = ResumeWidget.calculerSaison(filtres.map((m) => ResumeWidget.depuis(m, base)), saison);

  const menu = () => ouvrirMenu({
    titre: 'Saison',
    actions: [
      ...saisons.map((s) => ({ texte: `${s.egale(saison) ? '✓ ' : ''}${s.libelle}`, action: () => majUi({ saison: s }) })),
      { texte: 'Importer un calendrier (.ics)', action: () => nav.ouvrir({ type: 'import', texte: false }) },
      { texte: 'Coller une désignation', action: () => nav.ouvrir({ type: 'import', texte: true }) },
    ],
  });

  return html`<div class="ecran">
    <${Barre}
      gauche=${html`<button class="capsule-verre rond" aria-label="Réglages" onClick=${() => nav.ouvrir({ type: 'reglages' })}>${ENGRENAGE}</button>`}
      droite=${html`<button class="capsule-verre rond" aria-label="Options" onClick=${menu}>⋯</button>
        <button class="capsule-verre rond" aria-label="Ajouter un match" onClick=${() => nav.ouvrir({ type: 'edition' })}>+</button>`} />
    <div class="grand-titre">Saison</div>
    <div class="sous-titre-ecran">${saison.libelle}</div>
    <${Recherche} valeur=${recherche} surChange=${setRecherche} placeholder="Équipe ou patinoire" />
    ${recherche === '' && filtres.length > 0 && html`<div class="carte-bilan">
      <${IllustrationGlace} couleur=${HEX.bleu} style="opacity:.35" />
      <div style="position:absolute;inset:0;background:linear-gradient(135deg,rgba(52,120,246,.8),rgba(8,72,180,.65))"></div>
      <div style="position:relative">
        <div class="surtitre">TA SAISON</div>
        <div class="chiffres">
          <div class="chiffre"><b>${resume.matchsJoues}</b><span>${resume.matchsJoues > 1 ? 'matchs joués' : 'match joué'}</span></div>
          <div class="chiffre"><b>${pourcentage(resume.tauxBonnesDecisions)}</b><span>bonnes décisions</span></div>
          <div class="chiffre"><b>${filtres.filter(estAVenir).length}</b><span>à venir</span></div>
        </div>
      </div>
    </div>`}
    ${recherche === '' && passesNonJoues.length > 0 && html`<div class="banniere">
      <div class="texte">${passesNonJoues.length > 1 ? `${passesNonJoues.length} matchs passés sont encore « Désigné »` : '1 match passé est encore « Désigné »'}</div>
      <button onClick=${() => {
        const ids = new Set(passesNonJoues.map((m) => m.identifiant));
        modifier((b) => ({ ...b, matchs: b.matchs.map((m) => (ids.has(m.identifiant) ? { ...m, statutBrut: StatutMatch.JOUE.brut } : m)) }));
      }}>Joué</button>
    </div>
    <div class="pied-section" style="margin:-10px 32px 18px">Ils comptent déjà dans le bilan ; « Joué » met simplement leur statut à jour.</div>`}
    ${recherche === '' && prochain && html`<${CarteProchain} match=${prochain} base=${base} />`}
    ${sections.map((s) => html`<div class="section" key=${s.id}>
      <div class="entete-section">${s.titre}</div>
      <div class="groupe">${s.matchs.map((m) => html`<${LigneMatch} key=${m.identifiant} match=${m} base=${base} />`)}</div>
    </div>`)}
    ${sections.length === 0 && (recherche === ''
      ? html`<div class="vide"><h3>Aucun match</h3><p>Ajoute un match de la saison ${saison.libelle}.</p>
          <button class="capsule-bleue" onClick=${() => nav.ouvrir({ type: 'edition' })}>Ajouter un match</button></div>`
      : html`<div class="vide"><h3>Aucun résultat pour « ${recherche} »</h3><p>Vérifie l'orthographe ou essaie une autre recherche.</p></div>`)}
  </div>`;
}

export const ENGRENAGE = html`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;

function CarteProchain({ match, base }) {
  const p = patinoireDe(base, match.patinoire);
  const depart = departConseille(match, base);
  return html`<button class="prochain" onClick=${() => nav.ouvrir({ type: 'fiche', id: match.identifiant })}>
    <div style="padding:14px 14px 0"><${PhotoPatinoire} patinoire=${p} idPhoto=${match.identifiant} couleur=${couleurCompetition(competition(match))} hauteur=${130} rayon=${14} /></div>
    <div class="corps">
      <div style="display:flex;justify-content:space-between" class="sous gras"><span>PROCHAIN MATCH</span><span class="chevron">›</span></div>
      <div style="font-size:24px;font-weight:700;margin-top:4px">${D.relative(match.date)}</div>
      <div class="gras" style="font-size:18px">${titre(match)}</div>
      <div class="secondaire petit">${D.completHeure(match.date)}</div>
      ${p && html`<div class="petit">${nomEtVille(p)}</div>`}
      ${depart && html`<div class="petit gras bleu">Départ conseillé à ${D.heure(depart)}</div>`}
    </div>
  </button>`;
}

export function LigneMatch({ match, base, actions = true }) {
  const p = patinoireDe(base, match.patinoire);
  const nombre = base.annotations.filter((a) => a.match === match.identifiant).length;
  const c = couleurCompetition(competition(match));
  const lieu = p ? (p.ville || p.nom) : null;
  const appui = useAppuiLong(() => ouvrirMenu({
    titre: titre(match),
    actions: [
      { texte: 'Dupliquer', action: () => nav.ouvrir({ type: 'edition', duplicande: match.identifiant }) },
      { texte: 'Supprimer', destructif: true, action: () => confirmerSuppression(match.identifiant) },
    ],
  }));
  return html`<button class="ligne-match" ...${actions ? appui : {}} onClick=${() => nav.ouvrir({ type: 'fiche', id: match.identifiant })}>
    <div class="barre-couleur" style=${`background:linear-gradient(${alpha(c, 0.75)},${c});margin-left:0`}></div>
    <div class="jour"><b>${D.jour(match.date)}</b><span>${D.jourSemaineCourt(match.date)}</span></div>
    <div class="milieu">
      <div class="titre-match">${titre(match)}</div>
      <div class="sous petit">${[D.heure(match.date), lieu].filter(Boolean).join(' · ')}</div>
    </div>
    <div class="droite">
      ${scoreAffiche(match) && html`<span class="gras petit">${scoreAffiche(match)}</span>`}
      <${PuceCompetition} competition=${competition(match)} />
      ${statut(match) === StatutMatch.ANNULE ? html`<span class="sous rouge">Annulé</span>` : nombre > 0 && html`<span class="sous">${pluriel(nombre, 'marquage')}</span>`}
    </div>
    <span class="chevron" style="align-self:center;color:#C4C4C7;font-size:20px">›</span>
  </button>`;
}

// ---------- Fiche match ----------

export function FicheMatch({ id }) {
  const base = depot.base;
  const match = base.matchs.find((m) => m.identifiant === id);
  if (!match) return html`<div class="ecran"><${Barre} retour /><div class="vide"><h3>Match supprimé</h3></div></div>`;
  const p = patinoireDe(base, match.patinoire);
  const depart = departConseille(match, base);
  const nombre = base.annotations.filter((a) => a.match === id).length;
  const comp = competition(match);
  const noms = match.collegues.map((c) => officielDe(base, c)).filter(Boolean).map(nomComplet).sort();
  const menuPhoto = () => ouvrirMenu({
    actions: [
      { texte: 'Choisir une photo', action: async () => {
        const f = await choisirFichier('image/*');
        if (!f) return;
        const blob = await reduirePhoto(f);
        await ecrireFichier(`photo:${id}`, blob);
        majUi({ versionPhotos: ui.versionPhotos + 1 });
      } },
      { texte: 'Revenir à la patinoire', destructif: true, action: async () => { await supprimerFichier(`photo:${id}`); majUi({ versionPhotos: ui.versionPhotos + 1 }); } },
    ],
  });
  return html`<div class="ecran">
    <${Barre} retour titre=${titre(match)} droite=${html`
      <button class="capsule-verre" onClick=${() => nav.ouvrir({ type: 'edition', id })}>Modifier</button>
      <button class="capsule-verre rond" aria-label="Options" onClick=${() => ouvrirMenu({ actions: [
        { texte: 'Dupliquer', action: () => nav.ouvrir({ type: 'edition', duplicande: id }) },
        { texte: 'Supprimer', destructif: true, action: () => confirmerSuppression(id, () => nav.retour()) },
      ] })}>⋯</button>`} />
    <div style="margin:8px 16px 16px;position:relative">
      <${PhotoPatinoire} patinoire=${p} idPhoto=${id} couleur=${couleurCompetition(comp)} hauteur=${230} rayon=${22}>
        <span class="capsule" style=${`background:${couleurCompetition(comp)}`}>${comp.libelle.toUpperCase()}</span>
        <div style="font-size:24px;font-weight:700;margin-top:4px">${titre(match)}</div>
        <div class="petit">${[D.completHeure(match.date), scoreAffiche(match)].filter(Boolean).join(' · ')}</div>
      <//>
      <button onClick=${menuPhoto} style="position:absolute;top:12px;right:12px;background:rgba(255,255,255,.72);color:rgba(0,0,0,.85);border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600">Photo</button>
    </div>
    <button class="bouton-plein" style="background:linear-gradient(90deg,var(--accent),var(--indigo));justify-content:space-between;border-radius:22px;padding:16px"
      onClick=${() => nav.ouvrir({ type: 'video', match: id })}>
      <span>Analyser le replay</span><span style="font-weight:400" class="petit">${nombre === 0 ? 'Aucune annotation' : pluriel(nombre, 'annotation')}</span>
    </button>
    <${Section} titre="Match">
      <${Ligne} libelle="Équipes" valeur=${titre(match)} />
      ${match.couleurMaillotDomicile && html`<${Ligne} libelle="Maillot domicile" valeur=${html`<${Maillot} nom=${match.couleurMaillotDomicile} />`} />`}
      ${match.couleurMaillotExterieur && html`<${Ligne} libelle="Maillot extérieur" valeur=${html`<${Maillot} nom=${match.couleurMaillotExterieur} />`} />`}
      <${Ligne} libelle="Date" valeur=${D.completHeure(match.date)} />
      ${depart && statut(match) === StatutMatch.DESIGNE && html`<${Ligne} libelle="Départ conseillé" valeur=${D.heure(depart)} />`}
      <${Ligne} libelle="Compétition" valeur=${comp.libelle} />
      <${Ligne} libelle="Statut" valeur=${statut(match).libelle} />
      ${p && html`<${Ligne} libelle="Patinoire" valeur=${html`${p.nom}${p.ville && html`<div class="sous">${p.ville}</div>`}`} chevron surClic=${() => nav.ouvrir({ type: 'patinoire', id: p.identifiant })} />`}
    <//>
    <${Section} titre="Arbitrage">
      <${Ligne} libelle="Rôle" valeur=${role(match).libelle} />
      <${Ligne} libelle="Système" valeur=${systeme(match).libelle} />
      <${Ligne} libelle="Collègues" valeur=${noms.length ? noms.join(', ') : 'Aucun'} />
      <${Ligne} libelle="Superviseur" valeur=${officielDe(base, match.superviseur) ? nomComplet(officielDe(base, match.superviseur)) : 'Aucun'} />
    <//>
    ${(scoreAffiche(match) || match.noteGlobale != null || match.commentaire) && html`<${Section} titre="Résultat">
      ${scoreAffiche(match) && html`<${Ligne} libelle="Score" valeur=${scoreAffiche(match)} />`}
      ${match.noteGlobale != null && html`<${Ligne} libelle="Note globale" valeur=${`${match.noteGlobale} / 10`} />`}
      ${match.commentaire && html`<div class="ligne" style="white-space:pre-wrap">${match.commentaire}</div>`}
    <//>`}
    <${Section} titre="Suivi">
      <${Ligne} libelle="Rapport du superviseur" chevron surClic=${() => nav.ouvrir({ type: 'rapport', match: id })} />
    <//>
  </div>`;
}

/** Ramène la photo à 1600 px de large en JPEG pour ne pas alourdir le stockage. */
async function reduirePhoto(fichier) {
  try {
    const image = await createImageBitmap(fichier);
    const echelle = Math.min(1, 1600 / image.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * echelle);
    canvas.height = Math.round(image.height * echelle);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((r) => canvas.toBlob((b) => r(b ?? fichier), 'image/jpeg', 0.8));
  } catch {
    return fichier;
  }
}

// ---------- Maillots ----------

const MAILLOTS = ['blanc', 'noir', 'rouge', 'bleu', 'bleu clair', 'vert', 'jaune', 'orange', 'violet', 'gris', 'bordeaux'];
const COULEURS_MAILLOT = { blanc: '#FFFFFF', noir: '#000000', rouge: HEX.rouge, bleu: HEX.bleu, 'bleu clair': HEX.cyan, vert: HEX.vert, jaune: HEX.jaune, orange: HEX.orange, violet: HEX.violet, gris: HEX.gris, bordeaux: '#730D26' };
const capitalise = (s) => s.split(' ').map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join(' ');
const Maillot = ({ nom }) => {
  const c = COULEURS_MAILLOT[nom.toLowerCase().trim()];
  return html`<span style="display:inline-flex;align-items:center;gap:6px"><span style=${`width:16px;height:16px;border-radius:50%;border:1px solid rgba(108,108,112,.6);background:${c ?? 'transparent'};display:inline-flex;align-items:center;justify-content:center;font-size:10px`}>${c ? '' : '?'}</span>${capitalise(nom)}</span>`;
};

function SelecteurMaillot({ titre: libelle, valeur, surChange }) {
  const estAutre = valeur !== '' && !MAILLOTS.includes(valeur);
  const [autre, setAutre] = useState(estAutre);
  const options = [{ valeur: '', texte: 'Non précisée' }, ...MAILLOTS.map((m) => ({ valeur: m, texte: capitalise(m) })), { valeur: '__autre', texte: 'Autre…' }];
  return html`
    <${LigneMenu} libelle=${libelle} valeur=${autre || estAutre ? '__autre' : valeur} options=${options}
      surChange=${(v) => { if (v === '__autre') setAutre(true); else { setAutre(false); surChange(v); } }} />
    ${(autre || estAutre) && html`<${LigneChamp} valeur=${valeur} surChange=${surChange} placeholder="Couleur du maillot" />`}`;
}

// ---------- Édition d'un match ----------

const brouillonVide = () => ({
  date: avecHeureParis(plusJoursParis(maintenant(), 1), 20, 0), competition: Competition.D1, equipeDomicile: '', equipeExterieur: '',
  couleurDomicile: '', couleurExterieur: '', role: RoleArbitre.PRINCIPAL, systeme: SystemeArbitrage.QUATRE, statut: StatutMatch.DESIGNE,
  patinoire: null, collegues: [], superviseur: null, scoreDomicile: null, scoreExterieur: null, noteGlobale: null, commentaire: '',
});
const brouillonDepuis = (m) => ({
  date: m.date, competition: competition(m), equipeDomicile: m.equipeDomicile, equipeExterieur: m.equipeExterieur,
  couleurDomicile: m.couleurMaillotDomicile, couleurExterieur: m.couleurMaillotExterieur, role: role(m), systeme: systeme(m),
  statut: statut(m), patinoire: m.patinoire, collegues: m.collegues, superviseur: m.superviseur, scoreDomicile: m.scoreDomicile,
  scoreExterieur: m.scoreExterieur, noteGlobale: m.noteGlobale, commentaire: m.commentaire,
});
const appliquer = (b, m) => ({
  ...m, date: b.date, competitionBrute: b.competition.brut, equipeDomicile: b.equipeDomicile.trim(), equipeExterieur: b.equipeExterieur.trim(),
  couleurMaillotDomicile: b.couleurDomicile, couleurMaillotExterieur: b.couleurExterieur, roleBrut: b.role.brut, systemeBrut: b.systeme.brut,
  statutBrut: b.statut.brut, patinoire: b.patinoire, collegues: b.collegues, superviseur: b.superviseur, scoreDomicile: b.scoreDomicile,
  scoreExterieur: b.scoreExterieur, noteGlobale: b.noteGlobale, commentaire: b.commentaire,
});
export function brouillonDesignation(d, patinoires) {
  const b = brouillonVide();
  if (d.date != null) b.date = d.date;
  if (d.competition) b.competition = d.competition;
  if (d.role) b.role = d.role;
  b.equipeDomicile = d.equipeDomicile;
  b.equipeExterieur = d.equipeExterieur;
  let p = d.patinoire ? RecherchePatinoire.trouver(d.patinoire, patinoires) : null;
  if (!p) p = RecherchePatinoire.resident(d.equipeDomicile, patinoires);
  b.patinoire = p?.identifiant ?? null;
  if (!d.competition && p && niveauClub(p) !== Competition.LOISIRS) b.competition = niveauClub(p);
  return b;
}

/** Champ date et heure en heure de Paris (pastilles grises comme le DatePicker compact d'iOS). */
export function LigneDateHeure({ libelle, date, surChange, heure = true }) {
  const valeur = versChampDate(date);
  const changer = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
    if (!m) return;
    const c = composantes(date);
    surChange(dateParis(+m[1], +m[2], +m[3], m[4] != null ? +m[4] : c.heure, m[5] != null ? +m[5] : c.minute));
  };
  const pastille = 'background:var(--champ);border-radius:999px;padding:6px 10px;border:0;font-size:16px;color:var(--texte);-webkit-appearance:none;appearance:none;min-height:34px';
  return html`<div class="ligne"><div class="libelle" style="white-space:nowrap">${libelle}</div>
    <div style="display:flex;gap:6px;flex:none">
      <input type="date" style=${pastille} value=${valeur.slice(0, 10)} onChange=${(e) => changer(e.currentTarget.value)} />
      ${heure && html`<input type="time" style=${pastille} value=${valeur.slice(11)} onChange=${(e) => changer(`${valeur.slice(0, 10)}T${e.currentTarget.value}`)} />`}
    </div></div>`;
}

export function EditionMatch({ ecran }) {
  const base = depot.base;
  const existant = ecran.id ? base.matchs.find((m) => m.identifiant === ecran.id) : null;
  const [b, setB] = useState(() => ecran.brouillon ?? (existant ? brouillonDepuis(existant)
    : ecran.duplicande ? (() => {
      const m = base.matchs.find((x) => x.identifiant === ecran.duplicande);
      return m ? { ...brouillonDepuis(m), date: plusJoursParis(m.date, 7), statut: StatutMatch.DESIGNE, scoreDomicile: null, scoreExterieur: null, noteGlobale: null, commentaire: '' } : brouillonVide();
    })() : brouillonVide()));
  const [dernierClubAuto, setDernierClubAuto] = useState('');
  const [selecteur, setSelecteur] = useState(null);
  const maj = (p) => setB((x) => ({ ...x, ...p }));
  const peutEnregistrer = b.equipeDomicile.trim() !== '' && b.equipeExterieur.trim() !== '';

  const choisirPatinoire = (id) => {
    const p = patinoireDe(depot.base, id);
    const n = { patinoire: id };
    if (p) {
      const dom = b.equipeDomicile.trim();
      if (p.clubResident && (dom === '' || dom === dernierClubAuto)) { n.equipeDomicile = p.clubResident; setDernierClubAuto(p.clubResident); }
      if (!existant && niveauClub(p) !== Competition.LOISIRS) n.competition = niveauClub(p);
    }
    maj(n);
  };
  const enregistrer = () => {
    modifier((x) => remplacerMatch(x, appliquer(b, existant ?? Match())));
    nav.retour(ecran.fermerDeux ? 2 : 1);
  };
  const p = patinoireDe(base, b.patinoire);
  const noms = b.collegues.map((c) => officielDe(base, c)).filter(Boolean).map(nomComplet).sort();
  const entiers = (v) => { const t = v.replace(/\D/g, '').slice(0, 3); return t === '' ? null : Number(t); };

  return html`<div class="ecran formulaire">
    <${Barre} titre=${existant ? 'Modifier le match' : 'Nouveau match'}
      gauche=${html`<button class="capsule-verre rond" aria-label="Annuler" onClick=${() => nav.retour()}>✕</button>`}
      droite=${html`<button class="capsule-bleue" disabled=${!peutEnregistrer} onClick=${enregistrer}>Enregistrer</button>`} />
    <div style="height:12px"></div>
    <${Section}>
      <${Ligne} libelle="Patinoire" valeur=${p ? html`<span style="color:var(--texte)">${nomEtVille(p)}</span>` : 'Choisir'} chevron surClic=${() => setSelecteur('patinoire')} />
      <${LigneChamp} valeur=${b.equipeDomicile} surChange=${(v) => maj({ equipeDomicile: v })} placeholder="Équipe à domicile" />
      <${SelecteurMaillot} titre="Maillot à domicile" valeur=${b.couleurDomicile} surChange=${(v) => maj({ couleurDomicile: v })} />
      <${LigneChamp} valeur=${b.equipeExterieur} surChange=${(v) => maj({ equipeExterieur: v })} placeholder="Équipe à l'extérieur" />
      <${SelecteurMaillot} titre="Maillot à l'extérieur" valeur=${b.couleurExterieur} surChange=${(v) => maj({ couleurExterieur: v })} />
      <${LigneDateHeure} libelle="Coup d'envoi" date=${b.date} surChange=${(d) => maj({ date: d })} />
      <${LigneMenu} libelle="Compétition" valeur=${b.competition} options=${Competition.entries.map((c) => ({ valeur: c, texte: c.libelle }))} surChange=${(v) => maj({ competition: v })} />
    <//>
    <${Section} titre="Arbitrage">
      <${LigneMenu} libelle="Rôle" valeur=${b.role} options=${RoleArbitre.entries.map((c) => ({ valeur: c, texte: c.libelle }))} surChange=${(v) => maj({ role: v })} />
      <${LigneMenu} libelle="Système" valeur=${b.systeme} options=${SystemeArbitrage.entries.map((c) => ({ valeur: c, texte: c.libelle }))} surChange=${(v) => maj({ systeme: v })} />
      <${Ligne} libelle="Collègues" valeur=${noms.length ? noms.join(', ') : 'Aucun'} chevron surClic=${() => setSelecteur('collegues')} />
      <${Ligne} libelle="Superviseur" valeur=${officielDe(base, b.superviseur) ? nomComplet(officielDe(base, b.superviseur)) : 'Aucun'} chevron surClic=${() => setSelecteur('superviseur')} />
    <//>
    <${Section} titre="Statut et résultat">
      <${LigneMenu} libelle="Statut" valeur=${b.statut} options=${StatutMatch.entries.map((c) => ({ valeur: c, texte: c.libelle }))} surChange=${(v) => maj({ statut: v })} />
      <div class="ligne"><div class="libelle">Score</div>
        <input inputmode="numeric" placeholder="Dom." value=${b.scoreDomicile ?? ''} style="width:56px;text-align:center;border:0;background:transparent;outline:none" onInput=${(e) => maj({ scoreDomicile: entiers(e.currentTarget.value) })} />
        <span>–</span>
        <input inputmode="numeric" placeholder="Ext." value=${b.scoreExterieur ?? ''} style="width:56px;text-align:center;border:0;background:transparent;outline:none" onInput=${(e) => maj({ scoreExterieur: entiers(e.currentTarget.value) })} />
      </div>
      <${LigneMenu} libelle="Note globale" valeur=${b.noteGlobale} options=${[{ valeur: null, texte: 'Aucune' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ valeur: n, texte: `${n} / 10` }))]} surChange=${(v) => maj({ noteGlobale: v })} />
      <${LigneTexte} valeur=${b.commentaire} surChange=${(v) => maj({ commentaire: v })} placeholder="Commentaire" lignes=${2} />
    <//>
    ${selecteur === 'patinoire' && html`<${SelecteurPatinoire} selection=${b.patinoire} surFermer=${() => setSelecteur(null)} surChoix=${choisirPatinoire} />`}
    ${selecteur === 'collegues' && html`<${SelecteurOfficiels} titre="Collègues" superviseur=${false} selection=${b.collegues} unique=${false} surFermer=${() => setSelecteur(null)} surChoix=${(l) => maj({ collegues: l })} />`}
    ${selecteur === 'superviseur' && html`<${SelecteurOfficiels} titre="Superviseur" superviseur=${true} selection=${b.superviseur ? [b.superviseur] : []} unique=${true} surFermer=${() => setSelecteur(null)} surChoix=${(l) => maj({ superviseur: l[0] ?? null })} />`}
  </div>`;
}

function SelecteurPatinoire({ selection, surFermer, surChoix }) {
  const [recherche, setRecherche] = useState('');
  const termes = normalise(recherche).split(' ').filter(Boolean);
  const resultats = [...depot.base.patinoires].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
    .filter((p) => termes.length === 0 || termes.every((t) => normalise([p.nom, p.ville, p.clubResident].join(' ')).includes(t)));
  return html`<${Feuille} titre="Patinoire" surFermer=${surFermer}>
    <${Recherche} valeur=${recherche} surChange=${setRecherche} placeholder="Nom, ville ou club" />
    <${Section}>
      ${selection && html`<button class="ligne destructif" onClick=${() => { surChoix(null); surFermer(); }}>Aucune patinoire</button>`}
      ${resultats.slice(0, 200).map((p) => html`<button class="ligne cliquable" key=${p.identifiant} onClick=${() => { surChoix(p.identifiant); surFermer(); }}>
        <div class="libelle"><span class="bleu">${p.nom}</span><div class="sous">${[p.ville, p.clubResident].filter(Boolean).join(' · ')}</div></div>
        ${p.identifiant === selection && html`<span class="bleu">✓</span>`}
      </button>`)}
    <//>
    ${resultats.length === 0 && html`<div class="vide"><h3>Aucun résultat pour « ${recherche} »</h3><p>Vérifie l'orthographe ou essaie une autre recherche.</p></div>`}
  <//>`;
}

function SelecteurOfficiels({ titre: t, superviseur, selection, unique, surFermer, surChoix }) {
  const base = depot.base;
  const [choix, setChoix] = useState(selection);
  const officiels = base.officiels.filter((o) => o.estSuperviseur === superviseur || choix.includes(o.identifiant))
    .sort((a, b) => nomComplet(a).localeCompare(nomComplet(b), 'fr'));
  const basculer = (id) => {
    if (unique) { const l = choix.includes(id) ? [] : [id]; setChoix(l); surChoix(l); surFermer(); return; }
    const l = choix.includes(id) ? choix.filter((x) => x !== id) : [...choix, id];
    setChoix(l); surChoix(l);
  };
  const creer = () => demander({
    titre: 'Nouvel officiel', message: 'Prénom et nom', placeholder: 'Prénom Nom', bouton: 'Créer',
    surValider: (texte) => {
      const morceaux = texte.trim().split(/\s+/);
      if (morceaux[0] === '') return;
      const o = Officiel({ prenom: morceaux[0], nom: morceaux.slice(1).join(' '), estSuperviseur: superviseur });
      modifier((b) => remplacerOfficiel(b, o));
      basculer(o.identifiant);
    },
  });
  return html`<${Feuille} titre=${t} surFermer=${surFermer} droite=${unique ? null : html`<button class="bouton-barre gras" onClick=${surFermer}>OK</button>`}>
    <div style="height:12px"></div>
    <${Section}>
      ${officiels.map((o) => html`<button class="ligne cliquable" key=${o.identifiant} onClick=${() => basculer(o.identifiant)}>
        <div class="libelle bleu">${nomComplet(o)}</div>${choix.includes(o.identifiant) && html`<span class="bleu">✓</span>`}
      </button>`)}
      <${LigneBouton} texte="Nouvel officiel" surClic=${creer} />
    <//>
  <//>`;
}

// ---------- Import ----------

/** Lecture minimale d'un fichier iCalendar (.ics) : événements avec titre, début et lieu. */
export function lireIcs(texte) {
  const lignes = texte.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const evenements = [];
  let e = null;
  const valeur = (l) => l.slice(l.indexOf(':') + 1).replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  for (const l of lignes) {
    if (l === 'BEGIN:VEVENT') e = {};
    else if (l === 'END:VEVENT') { if (e?.debut) evenements.push({ id: e.uid ?? `${e.debut}-${e.titre}`, titre: e.titre ?? '', debut: e.debut, lieu: e.lieu ?? null }); e = null; }
    else if (e) {
      const nom = l.split(/[;:]/)[0].toUpperCase();
      if (nom === 'SUMMARY') e.titre = valeur(l);
      else if (nom === 'LOCATION') e.lieu = valeur(l);
      else if (nom === 'UID') e.uid = valeur(l);
      else if (nom === 'DTSTART') {
        const v = valeur(l);
        const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(v);
        if (m) {
          e.debut = m[7] ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0))
            : dateParis(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
        }
      }
    }
  }
  return evenements;
}

export function EcranImport({ ecran }) {
  const [mode, setMode] = useState(ecran.texte ? 1 : 0);
  return html`<div class="ecran formulaire">
    <${Barre} titre="Importer" gauche=${html`<button class="bouton-barre" onClick=${() => nav.retour()}>Fermer</button>`} />
    <div style="padding:8px 16px 16px"><${Segments} options=${[{ valeur: 0, texte: 'Calendrier' }, { valeur: 1, texte: 'Texte collé' }]} valeur=${mode} surChange=${setMode} /></div>
    ${mode === 0 ? html`<${ImportCalendrier} />` : html`<${ImportTexte} />`}
  </div>`;
}

function ImportCalendrier() {
  const base = depot.base;
  const [evenements, setEvenements] = useState(null);
  const [coches, setCoches] = useState(new Set());
  const importes = new Set(base.matchs.map((m) => m.identifiantEvenement).filter(Boolean));
  const charger = async () => {
    const f = await choisirFichier('.ics,text/calendar');
    if (!f) return;
    const debut = maintenant() - 86400000;
    const liste = lireIcs(await f.text()).filter((e) => e.debut >= debut && e.debut <= debut + 61 * 86400000).sort((a, b) => a.debut - b.debut);
    setEvenements(liste);
    setCoches(new Set(liste.filter((e) => !importes.has(e.id) && ParseurDesignation.analyser(e.titre, e.lieu, e.debut).equipeExterieur !== '').map((e) => e.id)));
  };
  if (evenements == null) {
    return html`<div class="vide"><h3>Calendrier</h3>
      <p>Sur le web, l'app ne lit pas directement ton calendrier. Exporte-le en fichier .ics (ou ouvre l'invitation reçue par mail) puis choisis le fichier : les matchs des 60 prochains jours sont proposés.</p>
      <button class="capsule-bleue" onClick=${charger}>Choisir un fichier .ics</button></div>`;
  }
  if (evenements.length === 0) return html`<div class="vide"><h3>Aucun événement</h3><p>Rien dans les 60 prochains jours.</p><button class="capsule-bleue" onClick=${charger}>Choisir un autre fichier</button></div>`;
  const importer = () => {
    const nouveaux = evenements.filter((e) => coches.has(e.id)).map((e) => {
      const d = { ...ParseurDesignation.analyser(e.titre, e.lieu, e.debut), date: e.debut };
      return { ...appliquer(brouillonDesignation(d, depot.base.patinoires), Match()), identifiantEvenement: e.id };
    });
    modifier((b) => nouveaux.reduce((acc, m) => remplacerMatch(acc, m), b));
    toast(`${pluriel(nouveaux.length, 'match importé', 'matchs importés')}`);
    nav.retour();
  };
  return html`
    <${Section}>${evenements.map((e) => {
      const deja = importes.has(e.id);
      const coche = deja || coches.has(e.id);
      const teinte = deja ? 'var(--secondaire)' : 'var(--bleu)';
      return html`<button class="ligne cliquable" key=${e.id} disabled=${deja} onClick=${() => { const s = new Set(coches); if (s.has(e.id)) s.delete(e.id); else s.add(e.id); setCoches(s); }}>
        <span style=${`flex:none;width:22px;height:22px;border-radius:50%;border:1.5px solid ${teinte};background:${coche ? teinte : 'transparent'};color:#fff;font-size:12px;display:inline-flex;align-items:center;justify-content:center`}>${coche ? '✓' : ''}</span>
        <div class="libelle">${e.titre}<div class="sous">${D.completHeure(e.debut)}</div>${e.lieu && html`<div class="sous">${e.lieu}</div>`}${deja && html`<div class="sous">Déjà importé</div>`}</div>
      </button>`;
    })}<//>
    <button class="bouton-plein" disabled=${coches.size === 0} onClick=${importer}>Importer ${pluriel(coches.size, 'match')}</button>`;
}

function ImportTexte() {
  const [texte, setTexte] = useState('');
  const coller = async () => { try { setTexte(await navigator.clipboard.readText()); } catch { alerter('Colle le texte dans le champ (appui long, puis Coller).'); } };
  return html`<div style="padding:0 16px">
    <p class="secondaire petit" style="margin-top:0">Colle ici le texte copié depuis Hockeynet ou un mail. Tu pourras corriger avant d'enregistrer.</p>
    <textarea value=${texte} onInput=${(e) => setTexte(e.currentTarget.value)} style="width:100%;min-height:180px;border-radius:12px;border:.5px solid var(--separateur);background:var(--carte);padding:12px;outline:none"></textarea>
    <div style="display:flex;justify-content:space-between;margin-top:12px">
      <button class="capsule-verre" onClick=${coller}>Coller</button>
      <button class="capsule-bleue" disabled=${texte.trim() === ''} onClick=${() => nav.ouvrir({ type: 'edition', brouillon: brouillonDesignation(ParseurDesignation.analyser(texte), depot.base.patinoires), fermerDeux: true })}>Analyser</button>
    </div>
  </div>`;
}
