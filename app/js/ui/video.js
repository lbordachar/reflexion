// Analyse vidéo : vidéos locales (gardées dans ce navigateur) ou lien web avec chrono manuel, marquage,
// qualification (verdict, type, période, zone, note écrite et vocale), mode large avec marquage rapide.

import {
  html, Barre, Section, Ligne, LigneChamp, LigneTexte, LigneMenu, LigneBouton, LigneInterrupteur, Interrupteur, Feuille,
  BoutonsVerdict, SchemaPatinoire, ouvrirMenu, demander, toast, choisirFichier, couleurVerdict, signeVerdict, HEX, alpha,
  useState, useEffect, useRef, notifier,
} from './commun.js';
import { depot, modifier, nav, confirmer, alerter, useApp } from '../etat.js';
import { Periode, ZoneGlace, Verdict } from '../domaine/enumerations.js';
import { Timecode, nouvelIdentifiant, maintenant } from '../domaine/temps.js';
import {
  AnnotationVideo, VideoMatch, annotationsDe, videosDe, videoDe, typeDe, annotationDe, periode, zone, verdict, titre,
  remplacerAnnotation, remplacerVideo, supprimerAnnotation, supprimerVideo, matchDe, estPropositionIA,
} from '../domaine/modeles.js';
import { lireFichier, ecrireFichier, supprimerFichier, demanderPersistance } from '../stockage.js';
import { SelecteurType } from './rapport.js';
import { typesTries } from './reglages.js';

const majAnnotation = (id, f) => modifier((b) => { const a = annotationDe(b, id); return a ? remplacerAnnotation(b, f(a)) : b; });

// ---------- Modèle de l'écran (lecteur local, chrono manuel pour le web) ----------

const urlsVideos = new Map(); // nom de fichier → URL blob (y compris vidéos gardées pour la session seulement)

class Modele {
  constructor(match) {
    this.match = match;
    this.videoCourante = null;
    this.source = 'AUCUNE'; // AUCUNE | LOCALE | LOCALE_ABSENTE | WEB | CHARGEMENT
    this.element = null; // <video>
    this.url = null;
    this.enQualification = null;
    this.modeLarge = false;
    this.vitesse = 1;
    // Chrono manuel (lien web) : temps = accumule + en cours + decalage.
    this.chronoEnMarche = false;
    this.depart = null;
    this.accumule = 0;
    this.decalage = 0;
  }
  get peutMarquer() { return this.source === 'LOCALE' || this.source === 'WEB'; }
  get temps() {
    if (this.source === 'LOCALE') return this.element?.currentTime ?? 0;
    if (this.source === 'WEB') return Math.max(0, this.accumule + (this.depart ? (Date.now() - this.depart) / 1000 : 0) + this.decalage);
    return 0;
  }
  get duree() {
    if (this.source === 'LOCALE' && this.element && Number.isFinite(this.element.duration) && this.element.duration > 0) return this.element.duration;
    return videoDe(depot.base, this.videoCourante)?.dureeConnue ?? 0;
  }
  get enPause() { return this.source === 'LOCALE' ? (this.element?.paused ?? true) : this.source === 'WEB' ? !this.chronoEnMarche : true; }

  async selectionner(video) {
    if (this.videoCourante !== video?.identifiant) { this.element?.pause(); this.arreterChrono(true); }
    this.videoCourante = video?.identifiant ?? null;
    if (!video) { this.source = 'AUCUNE'; notifier(); return; }
    if (video.fichierLocal) {
      this.source = 'CHARGEMENT'; notifier();
      let url = urlsVideos.get(video.fichierLocal);
      if (!url) {
        const blob = await lireFichier(video.fichierLocal).catch(() => null);
        if (blob) { url = URL.createObjectURL(blob); urlsVideos.set(video.fichierLocal, url); }
      }
      if (this.videoCourante !== video.identifiant) return;
      this.url = url ?? null;
      this.source = url ? 'LOCALE' : 'LOCALE_ABSENTE';
    } else if (video.urlWeb) {
      this.source = 'WEB';
      this.decalage = video.decalageChrono;
      this.accumule = 0;
    } else this.source = 'AUCUNE';
    notifier();
  }
  selectionnerParDefaut() {
    const videos = videosDe(depot.base, this.match);
    this.selectionner(videos.find((v) => v.identifiant === this.videoCourante) ?? videos[0] ?? null);
  }
  memoriserDuree() {
    const v = videoDe(depot.base, this.videoCourante);
    const d = this.element?.duration;
    if (v && this.source === 'LOCALE' && Number.isFinite(d) && d > 0 && v.dureeConnue !== d) modifier((b) => remplacerVideo(b, { ...v, dureeConnue: d }));
  }
  // Chrono
  demarrerChrono() { if (this.chronoEnMarche) return; this.depart = Date.now(); this.chronoEnMarche = true; notifier(); }
  pauseChrono() {
    if (this.depart) this.accumule += (Date.now() - this.depart) / 1000;
    this.depart = null; this.chronoEnMarche = false;
    // Garde la position dans le décalage pour la retrouver au prochain passage.
    this.decalage += this.accumule; this.accumule = 0;
    this.memoriserDecalageForce();
    notifier();
  }
  arreterChrono(reinitialiser = false) { if (this.chronoEnMarche) this.pauseChrono(); if (reinitialiser) { this.accumule = 0; } }
  caler(cible) {
    this.accumule = 0;
    this.decalage = cible;
    if (this.chronoEnMarche) this.depart = Date.now();
    this.memoriserDecalageForce();
    notifier();
  }
  memoriserDecalageForce() {
    const v = videoDe(depot.base, this.videoCourante);
    if (v && !v.fichierLocal && v.decalageChrono !== this.decalage) modifier((b) => remplacerVideo(b, { ...v, decalageChrono: this.decalage }));
  }
  // Lecture
  basculer() {
    if (this.source === 'LOCALE') { if (this.element.paused) this.element.play().catch(() => {}); else this.element.pause(); }
    else if (this.source === 'WEB') { if (this.chronoEnMarche) this.pauseChrono(); else this.demarrerChrono(); }
    notifier();
  }
  pause() { if (this.source === 'LOCALE') this.element?.pause(); else if (this.chronoEnMarche) this.pauseChrono(); notifier(); }
  jouer() { if (this.source === 'LOCALE') this.element?.play().catch(() => {}); else if (this.source === 'WEB') this.demarrerChrono(); notifier(); }
  aller(t) {
    t = Math.max(0, t);
    if (this.source === 'LOCALE' && this.element) this.element.currentTime = Math.min(t, this.duree || t);
    else if (this.source === 'WEB') this.caler(t);
    notifier();
  }
  async allerA(a) {
    if (a.video && a.video !== this.videoCourante) {
      await this.selectionner(videoDe(depot.base, a.video));
      if (this.source === 'LOCALE') await new Promise((r) => setTimeout(r, 300));
    }
    this.aller(a.timecode);
  }
  sauter(delta) { this.aller(this.temps + delta); }
  pas(n) { if (this.source === 'LOCALE' && this.element) { this.element.pause(); this.aller(this.element.currentTime + n / 30); } }
  periodePropose(timecode) {
    const toutes = annotationsDe(depot.base, this.match);
    const precedente = toutes.filter((a) => a.video === this.videoCourante && a.timecode <= timecode).sort((a, b) => b.timecode - a.timecode)[0];
    if (precedente) return periode(precedente);
    const derniere = [...toutes].sort((a, b) => b.dateCreation - a.dateCreation)[0];
    if (derniere && derniere.video !== this.videoCourante) return periode(derniere);
    return Periode.PREMIERE;
  }
  marquer() {
    if (!this.peutMarquer) return;
    const timecode = this.temps;
    const a = AnnotationVideo({ timecode, periodeBrute: this.periodePropose(timecode).brut, match: this.match, video: this.videoCourante, estQualifiee: false });
    modifier((b) => remplacerAnnotation(b, a));
    navigator.vibrate?.(15);
    this.enQualification = a.identifiant;
    notifier();
  }
  retirer(video) {
    if (this.videoCourante !== video) return;
    this.element?.pause();
    this.videoCourante = null;
    this.source = 'AUCUNE';
    if (annotationDe(depot.base, this.enQualification)?.video === video) this.enQualification = null;
  }
}

const modeles = new Map();
const modeleDe = (match) => { if (!modeles.has(match)) modeles.set(match, new Modele(match)); return modeles.get(match); };

/** Redessine régulièrement (temps de lecture, chrono). */
function useTic(ms = 250) {
  const [, f] = useState(0);
  useEffect(() => { const t = setInterval(() => f((n) => n + 1), ms); return () => clearInterval(t); }, []);
}

// ---------- Écran ----------

export function EcranVideo({ match: idMatch }) {
  useTic(250);
  const base = depot.base;
  const m = modeleDe(idMatch);
  const [sources, setSources] = useState(false);
  const [filtres, setFiltres] = useState({ verdict: null, periode: null, nonQualifiees: false });
  useEffect(() => { m.selectionnerParDefaut(); return () => { m.element?.pause(); if (m.chronoEnMarche) m.pauseChrono(); m.modeLarge = false; }; }, []);
  const match = matchDe(base, idMatch);
  const videos = videosDe(base, idMatch);
  const toutes = annotationsDe(base, idMatch);
  const annotations = toutes.filter((a) => (filtres.verdict == null || (a.estQualifiee && verdict(a) === filtres.verdict))
    && (filtres.periode == null || periode(a) === filtres.periode) && (!filtres.nonQualifiees || !a.estQualifiee))
    .sort((a, b) => (videos.findIndex((v) => v.identifiant === a.video) - videos.findIndex((v) => v.identifiant === b.video)) || a.timecode - b.timecode);
  const courante = videoDe(base, m.videoCourante);
  const enQualif = annotationDe(base, m.enQualification);

  const menuVideos = () => ouvrirMenu({
    titre: 'Vidéo',
    actions: [
      ...videos.map((v) => ({ texte: `${v.identifiant === m.videoCourante ? '✓ ' : ''}${v.titre || 'Sans titre'} · ${v.fichierLocal ? 'Fichier' : 'Web'}`, action: () => m.selectionner(v) })),
      { texte: 'Gérer les sources', action: () => setSources(true) },
    ],
  });
  const menuOptions = () => ouvrirMenu({
    actions: [
      { texte: 'Sources vidéo', action: () => setSources(true) },
      { texte: 'Rapport du superviseur', action: () => nav.ouvrir({ type: 'rapport', match: idMatch }) },
      { texte: 'Catalogue des actions', action: () => nav.ouvrir({ type: 'catalogue' }) },
    ],
  });
  const marquagesVideo = toutes.filter((a) => a.video === m.videoCourante).sort((a, b) => a.timecode - b.timecode);
  const t = m.temps;
  const precedent = [...marquagesVideo].reverse().find((a) => a.timecode < t - 1.5);
  const suivant = marquagesVideo.find((a) => a.timecode > t + 0.5);

  return html`<div class="ecran formulaire" style=${enQualif && !m.modeLarge ? 'padding-bottom:60vh' : ''}>
    <${Barre} retour titre=${match ? titre(match) : 'Analyse vidéo'} droite=${html`<button class="capsule-verre rond" aria-label="Options" onClick=${menuOptions}>⋯</button>`} />
    <div style="display:flex;gap:8px;align-items:center;padding:6px 16px 10px">
      <button class="capsule-verre" style="flex:1;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" onClick=${videos.length ? menuVideos : () => setSources(true)}>${courante?.titre || (videos.length ? 'Choisir une vidéo' : 'Ajouter une vidéo')} ⌄</button>
      ${m.peutMarquer && html`<button class="capsule-verre" onClick=${() => { m.modeLarge = true; try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} notifier(); }}>Mode large</button>`}
    </div>
    <${ZoneLecteur} m=${m} video=${courante} surSources=${() => setSources(true)} />
    ${m.source === 'LOCALE' && html`<${CommandesLocales} m=${m} />`}
    ${m.source === 'WEB' && html`<${CommandesWeb} m=${m} video=${courante} />`}
    <div style="display:flex;align-items:center;gap:10px;padding:8px 16px 10px">
      <button class="capsule-verre rond" aria-label="Marquage précédent" disabled=${!precedent || !m.peutMarquer} onClick=${() => precedent && m.allerA(precedent)}>⏮</button>
      <button class="bouton-marquer" style="margin:0;flex:1" disabled=${!m.peutMarquer} onClick=${() => m.marquer()}>Marquer</button>
      <button class="capsule-verre rond" aria-label="Marquage suivant" disabled=${!suivant || !m.peutMarquer} onClick=${() => suivant && m.allerA(suivant)}>⏭</button>
    </div>
    ${m.duree > 0 && html`<div class="frise" onClick=${(e) => { const r = e.currentTarget.getBoundingClientRect(); m.aller(((e.clientX - r.left) / r.width) * m.duree); }}>
      ${marquagesVideo.map((a) => html`<i style=${`left:${(a.timecode / m.duree) * 100}%;background:${a.estQualifiee ? couleurVerdict(verdict(a)) : HEX.gris}`}></i>`)}
      <div class="tete" style=${`left:${Math.min(100, (t / m.duree) * 100)}%`}></div>
    </div>`}
    <${ListeAnnotations} annotations=${annotations} total=${toutes.length} filtres=${filtres} surFiltres=${setFiltres} m=${m} afficherVideo=${videos.length > 1} />
    ${enQualif && !m.modeLarge && html`<${PanneauQualification} a=${enQualif} m=${m} />`}
    ${m.modeLarge && html`<${ModeLarge} m=${m} />`}
    ${sources && html`<${Sources} m=${m} surFermer=${() => setSources(false)} />`}
  </div>`;
}

function ZoneLecteur({ m, video, surSources }) {
  const ref = useRef(null);
  useEffect(() => {
    m.element = ref.current;
    const el = ref.current;
    if (!el) return undefined;
    el.playbackRate = m.vitesse;
    const surDuree = () => m.memoriserDuree();
    el.addEventListener('loadedmetadata', surDuree);
    return () => el.removeEventListener('loadedmetadata', surDuree);
  });
  // L'élément <video> reste le même en mode large : il passe en plein écran par CSS.
  const large = m.modeLarge;
  if (m.source === 'LOCALE') {
    return html`<div class=${large ? '' : 'lecteur'} style=${large ? 'position:fixed;inset:0;z-index:80;background:#000' : ''}>
      <video ref=${ref} src=${m.url} playsinline webkit-playsinline preload="metadata" style=${large ? 'width:100%;height:100%;object-fit:contain' : ''}
        onPlay=${notifier} onPause=${notifier}></video>
    </div>`;
  }
  m.element = null;
  let contenu;
  if (m.source === 'CHARGEMENT') contenu = html`<div>Chargement…</div>`;
  else if (m.source === 'LOCALE_ABSENTE') contenu = html`<div class="gras">Fichier absent de ce navigateur</div><div class="petit" style="opacity:.8">La vidéo a été importée sur un autre appareil. Seules les annotations se synchronisent.</div><button class="capsule-bleue" onClick=${surSources}>Réimporter la vidéo</button>`;
  else if (m.source === 'WEB') {
    const url = video?.urlWeb;
    contenu = html`<div class="gras" style="font-size:18px">${video?.titre || 'Vidéo web'}</div>
      <div class="petit" style="opacity:.85">Le lecteur du site (HockeyFrance.TV ou autre) ne peut pas être piloté depuis le web. Ouvre la vidéo dans un autre onglet, lance-la, puis démarre le chrono ci-dessous en même temps et marque avec lui. Les temps notés sont ceux du chrono : cale-le sur le temps de la vidéo si besoin.</div>
      <a class="capsule-bleue" href=${url} target="_blank" rel="noopener" style="color:#fff">Ouvrir la vidéo</a>`;
  } else contenu = html`<div class="gras" style="font-size:18px">Aucune vidéo</div><div class="petit" style="opacity:.8">Importe une vidéo ou ajoute un lien web pour commencer.</div><button class="capsule-bleue" onClick=${surSources}>Ajouter une vidéo</button>`;
  return html`<div class="lecteur" style=${m.source === 'WEB' ? 'aspect-ratio:auto;min-height:200px' : ''}><div class="vide-video" style=${m.source === 'WEB' ? 'position:relative' : ''}>${contenu}</div></div>`;
}

function CommandesLocales({ m }) {
  const d = m.duree;
  const t = m.temps;
  const b = (texte, action, label) => html`<button class="capsule-grise" aria-label=${label ?? texte} onClick=${action}>${texte}</button>`;
  return html`
    <div class="curseur"><span>${Timecode.precis(t)}</span>
      <input type="range" min="0" max=${d || 1} step="0.05" value=${t} onInput=${(e) => m.aller(Number(e.currentTarget.value))} />
      <span>${Timecode.court(d)}</span></div>
    <div class="commandes">
      ${b('−10', () => m.sauter(-10), 'Reculer de 10 secondes')}${b('−5', () => m.sauter(-5), 'Reculer de 5 secondes')}${b('◂|', () => m.pas(-1), 'Image précédente')}
      <button class="lecture" aria-label=${m.enPause ? 'Lecture' : 'Pause'} onClick=${() => m.basculer()}>${m.enPause ? '▶' : '❚❚'}</button>
      ${b('|▸', () => m.pas(1), 'Image suivante')}${b('+5', () => m.sauter(5), 'Avancer de 5 secondes')}${b('+10', () => m.sauter(10), 'Avancer de 10 secondes')}
    </div>
    <div class="puces" style="justify-content:center">${[0.25, 0.5, 1, 1.5, 2].map((v) => html`<button class=${m.vitesse === v ? 'actif' : ''} onClick=${() => { m.vitesse = v; if (m.element) m.element.playbackRate = v; notifier(); }}>${String(v).replace('.', ',')}×</button>`)}</div>`;
}

function CommandesWeb({ m }) {
  const [saisie, setSaisie] = useState('');
  const caler = () => { const v = Timecode.analyser(saisie); if (v != null) { m.caler(v); setSaisie(''); } };
  return html`<div class="chrono">${Timecode.precis(m.temps)}</div>
    <div class="sous" style="text-align:center;margin-bottom:6px">Chrono manuel (pas de synchronisation avec la vidéo)</div>
    <div class="commandes">
      <button class="capsule-bleue" onClick=${() => m.basculer()}>${m.chronoEnMarche ? 'Pause' : 'Démarrer'}</button>
      <button class="capsule-grise" onClick=${() => { m.decalage -= 1; m.memoriserDecalageForce(); notifier(); }}>−1 s</button>
      <button class="capsule-grise" onClick=${() => { m.decalage += 1; m.memoriserDecalageForce(); notifier(); }}>+1 s</button>
    </div>
    <div class="commandes">
      <input inputmode="numeric" placeholder="Caler à mm:ss" value=${saisie} onInput=${(e) => setSaisie(e.currentTarget.value)}
        style="width:140px;background:var(--champ);border:0;border-radius:999px;padding:8px 14px;outline:none" />
      <button class="capsule-grise" onClick=${caler}>Caler</button>
    </div>`;
}

function ListeAnnotations({ annotations, total, filtres, surFiltres, m, afficherVideo }) {
  const base = depot.base;
  const actif = filtres.verdict != null || filtres.periode != null || filtres.nonQualifiees;
  const menu = () => ouvrirMenu({
    titre: 'Filtres',
    actions: [
      { texte: `${filtres.verdict == null ? '✓ ' : ''}Tous les verdicts`, action: () => surFiltres({ ...filtres, verdict: null }) },
      ...Verdict.entries.map((v) => ({ texte: `${filtres.verdict === v ? '✓ ' : ''}${v.libelle}`, action: () => surFiltres({ ...filtres, verdict: v }) })),
      { texte: `${filtres.periode == null ? '✓ ' : ''}Toutes les périodes`, action: () => surFiltres({ ...filtres, periode: null }) },
      ...Periode.entries.map((p) => ({ texte: `${filtres.periode === p ? '✓ ' : ''}${p.libelle}`, action: () => surFiltres({ ...filtres, periode: p }) })),
      { texte: `${filtres.nonQualifiees ? '✓ ' : ''}À qualifier seulement`, action: () => surFiltres({ ...filtres, nonQualifiees: !filtres.nonQualifiees }) },
      ...(actif ? [{ texte: 'Réinitialiser', destructif: true, action: () => surFiltres({ verdict: null, periode: null, nonQualifiees: false }) }] : []),
    ],
  });
  return html`<div class="section">
    <div style="display:flex;align-items:center;margin:0 4px 8px">
      <div class="gras" style="flex:1;font-size:18px">Marquages (${total})</div>
      <button class="bouton-barre" onClick=${menu}>Filtres${actif ? ' •' : ''}</button>
    </div>
    <div class="groupe">
      ${annotations.length === 0 && html`<div class="vide" style="padding:24px"><h3>Aucun marquage</h3><p>Touche Marquer pendant la vidéo.</p></div>`}
      ${annotations.map((a) => {
        const type = typeDe(base, a.typeAction);
        const detail = [periode(a).libelleCourt, a.horlogeMatch ? `chrono ${a.horlogeMatch}` : null, a.estQualifiee ? zone(a).libelle : null,
          afficherVideo ? videoDe(base, a.video)?.titre || null : null, a.noteTexte || null].filter(Boolean).join(' · ');
        return html`<div class="ligne" key=${a.identifiant} style="padding-right:6px">
          <button style="display:flex;align-items:center;gap:12px;flex:1;text-align:left;min-width:0" onClick=${() => m.allerA(a)}>
            ${a.estQualifiee ? html`<span style=${`flex:none;width:26px;height:26px;border-radius:50%;background:${couleurVerdict(verdict(a))};color:#fff;font-weight:700;display:inline-flex;align-items:center;justify-content:center`}>${signeVerdict(verdict(a))}</span>`
              : html`<span style="flex:none;width:26px;height:26px;border-radius:50%;border:1.5px solid rgba(108,108,112,.6)"></span>`}
            <div style="min-width:0">
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="gras">${Timecode.court(a.timecode)}</span>
                ${a.estErreurMajeure && html`<span class="capsule" style="background:var(--rouge)">Erreur majeure</span>`}
                ${a.noteVocaleBase64 && html`<span class="capsule" style=${`background:${alpha(HEX.indigo, 0.15)};color:var(--indigo)`}>Note vocale</span>`}
                ${estPropositionIA(a) && html`<span class="capsule" style="background:var(--violet)">À valider</span>`}</div>
              <div class="petit" style=${type ? '' : 'color:var(--secondaire)'}>${type?.nom ?? (a.estQualifiee ? 'Sans type' : 'À qualifier')}</div>
              ${detail && html`<div class="sous" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${detail}</div>`}
            </div>
          </button>
          <button class="bleu" style="padding:8px 10px;font-size:20px" aria-label="Options du marquage" onClick=${() => ouvrirMenu({
            titre: `Marquage ${Timecode.court(a.timecode)}`,
            actions: [
              { texte: 'Modifier', action: () => { m.enQualification = a.identifiant; notifier(); } },
              { texte: 'Supprimer', destructif: true, action: () => confirmer({ titre: `Supprimer le marquage ${Timecode.court(a.timecode)} ?`, surConfirmer: () => { if (m.enQualification === a.identifiant) m.enQualification = null; modifier((b) => supprimerAnnotation(b, a.identifiant)); } }) },
            ],
          })}>…</button>
        </div>`;
      })}
    </div>
  </div>`;
}

// ---------- Note vocale (MediaRecorder : AAC/m4a sur iPhone, comme l'app) ----------

function versBase64(blob) {
  return new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
}

function useNoteVocale() {
  const [etat, setEtat] = useState('repos'); // repos | enregistrement | lecture
  const [erreur, setErreur] = useState(null);
  const ref = useRef({});
  const demarrer = async () => {
    setErreur(null);
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/mp4', 'audio/aac', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
      const rec = new MediaRecorder(flux, type ? { mimeType: type } : undefined);
      const morceaux = [];
      rec.ondataavailable = (e) => morceaux.push(e.data);
      ref.current = { rec, flux, morceaux, debut: Date.now() };
      rec.start();
      setEtat('enregistrement');
    } catch (e) {
      setErreur(e.name === 'NotAllowedError' ? 'Autorise le micro pour Safari dans les réglages pour enregistrer une note vocale.' : `Enregistrement impossible : ${e.message}`);
    }
  };
  const arreter = () => new Promise((resolve) => {
    const { rec, flux, morceaux, debut } = ref.current;
    if (!rec || rec.state === 'inactive') { resolve(null); return; }
    rec.onstop = async () => {
      flux.getTracks().forEach((t) => t.stop());
      setEtat('repos');
      const blob = new Blob(morceaux, { type: rec.mimeType || 'audio/mp4' });
      resolve({ donnees: await versBase64(blob), duree: (Date.now() - debut) / 1000 });
    };
    rec.stop();
  });
  const ecouter = (base64) => {
    if (ref.current.audio && !ref.current.audio.paused) { ref.current.audio.pause(); setEtat('repos'); return; }
    const audio = new Audio(`data:audio/mp4;base64,${base64}`);
    ref.current.audio = audio;
    audio.onended = () => setEtat('repos');
    audio.play().then(() => setEtat('lecture')).catch((e) => setErreur(`Lecture impossible : ${e.message}`));
  };
  const annuler = () => { ref.current.audio?.pause(); const { rec, flux } = ref.current; if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); flux.getTracks().forEach((t) => t.stop()); } };
  return { etat, erreur, demarrer, arreter, ecouter, annuler };
}

// ---------- Panneau de qualification ----------

function PanneauQualification({ a, m }) {
  const base = depot.base;
  const id = a.identifiant;
  const [haut, setHaut] = useState(false);
  const [choixType, setChoixType] = useState(false);
  const note = useNoteVocale();
  const enregistrerNote = async () => {
    const r = await note.arreter();
    if (r) majAnnotation(id, (x) => ({ ...x, noteVocaleBase64: r.donnees, dureeNoteVocale: r.duree }));
  };
  useEffect(() => () => { if (note.etat === 'enregistrement') enregistrerNote(); else note.annuler(); }, [id]);
  const decaler = (s) => {
    const t = Math.max(0, a.timecode + s);
    majAnnotation(id, (x) => ({ ...x, timecode: t }));
    if (a.video === m.videoCourante) m.aller(t);
  };
  const terminer = async () => {
    if (note.etat === 'enregistrement') await enregistrerNote();
    majAnnotation(id, (x) => ({ ...x, estQualifiee: true, aValider: false }));
    m.enQualification = null; notifier();
  };
  return html`<div style=${`position:fixed;left:0;right:0;bottom:0;z-index:40;height:${haut ? 'calc(100dvh - var(--haut) - 30px)' : '58dvh'};background:var(--fond);border-radius:20px 20px 0 0;box-shadow:0 -6px 30px rgba(0,0,0,.25);display:flex;flex-direction:column;transition:height .25s`}>
    <button style="padding:8px 0 2px;display:flex;justify-content:center" aria-label="Agrandir ou réduire" onClick=${() => setHaut(!haut)}><span style="width:40px;height:5px;border-radius:3px;background:rgba(120,120,128,.4)"></span></button>
    <div style="display:flex;align-items:center;padding:4px 16px 8px 20px">
      <div class="gras" style="flex:1;font-size:18px">Marquage ${Timecode.court(a.timecode)}</div>
      <button class="capsule-bleue" onClick=${terminer}>${estPropositionIA(a) ? 'Valider' : 'Qualifier'}</button>
    </div>
    <div style="overflow-y:auto;flex:1;padding-bottom:calc(var(--bas) + 20px)">
      <div style="padding:6px 16px 14px"><${BoutonsVerdict} verdict=${verdict(a)} surChoix=${(v) => majAnnotation(id, (x) => ({ ...x, verdictBrut: v.brut }))} /></div>
      <${Section}><div class="ligne"><div class="libelle">Erreur majeure</div>
        <label class="interrupteur"><input type="checkbox" checked=${a.estErreurMajeure} onChange=${(e) => majAnnotation(id, (x) => ({ ...x, estErreurMajeure: e.currentTarget.checked }))} /><span style=${a.estErreurMajeure ? 'background:var(--rouge)' : ''}></span></label></div><//>
      <${Section} titre="Moment" pied="Avance ou recule la vidéo, puis cale le marquage sur l'image affichée.">
        <div class="ligne"><button class="capsule-grise" style="background:var(--champ);border-radius:999px;padding:6px 12px" onClick=${() => decaler(-1)}>− 1 s</button>
          <div class="gras" style="flex:1;text-align:center;font-size:20px">${Timecode.court(a.timecode)}</div>
          <button class="capsule-grise" style="background:var(--champ);border-radius:999px;padding:6px 12px" onClick=${() => decaler(1)}>+ 1 s</button></div>
        <${LigneBouton} texte=${m.source === 'WEB' ? 'Caler sur le chrono' : "Caler sur l'image affichée"} actif=${a.video === m.videoCourante && m.peutMarquer} surClic=${() => { const t = m.temps; majAnnotation(id, (x) => ({ ...x, timecode: t })); }} />
      <//>
      <${Section} titre="Action">
        <${Ligne} libelle="Type d'action" valeur=${typeDe(base, a.typeAction)?.nom ?? 'Choisir'} chevron surClic=${() => setChoixType(true)} />
        <${LigneMenu} libelle="Période" valeur=${periode(a)} options=${Periode.entries.map((p) => ({ valeur: p, texte: p.libelle }))} surChange=${(p) => majAnnotation(id, (x) => ({ ...x, periodeBrute: p.brut }))} />
      <//>
      <${Section} titre="Zone de la glace">
        <div style="padding:12px"><${SchemaPatinoire} zone=${zone(a)} surChoix=${(z) => majAnnotation(id, (x) => ({ ...x, zoneBrute: z.brut }))} /></div>
        <${LigneMenu} libelle="Zone" valeur=${zone(a)} options=${ZoneGlace.entries.map((z) => ({ valeur: z, texte: z.libelle }))} surChange=${(z) => majAnnotation(id, (x) => ({ ...x, zoneBrute: z.brut }))} />
      <//>
      <${Section} titre="Note" pied=${note.erreur}>
        <${LigneTexte} valeur=${a.noteTexte} surChange=${(t) => majAnnotation(id, (x) => ({ ...x, noteTexte: t }))} placeholder="Note" lignes=${2} />
        ${note.etat === 'enregistrement'
          ? html`<div class="ligne"><span class="enregistrement"></span><span style="flex:1">Enregistrement…</span><button class="rouge" onClick=${enregistrerNote}>Arrêter l'enregistrement</button></div>`
          : html`<div class="ligne note-vocale">
              <button class="bleu" style="flex:1;text-align:left" onClick=${() => { m.pause(); note.demarrer(); }}>${a.noteVocaleBase64 ? 'Réenregistrer' : 'Note vocale'}</button>
              ${a.noteVocaleBase64 && html`<button class="capsule-verre" aria-label="Écouter la note" onClick=${() => note.ecouter(a.noteVocaleBase64)}>${note.etat === 'lecture' ? '❚❚' : '▶'} ${a.dureeNoteVocale ? `${Math.round(a.dureeNoteVocale)} s` : ''}</button>
                <button class="rouge" onClick=${() => majAnnotation(id, (x) => ({ ...x, noteVocaleBase64: null, dureeNoteVocale: null }))}>Effacer</button>`}
            </div>`}
      <//>
      <${Section}><${LigneBouton} texte="Supprimer le marquage" destructif surClic=${() => { note.annuler(); m.enQualification = null; modifier((b) => supprimerAnnotation(b, id)); }} /><//>
    </div>
    ${choixType && html`<${SelecteurType} selection=${a.typeAction} surFermer=${() => setChoixType(false)} surChoix=${(t) => majAnnotation(id, (x) => ({ ...x, typeAction: t }))} />`}
  </div>`;
}

// ---------- Mode large ----------

function ModeLarge({ m }) {
  // Même disposition que l'iPhone et Android : commandes au centre, gros bouton Marquer à droite,
  // un toucher sur la vidéo affiche ou masque les commandes (masquées après 4 s de lecture).
  const a = annotationDe(depot.base, m.enQualification);
  const [visibles, setVisibles] = useState(true);
  const minuteur = useRef(null);
  const programmer = () => {
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => { if (!m.enPause) setVisibles(false); }, 4000);
  };
  useEffect(() => { programmer(); return () => clearTimeout(minuteur.current); }, []);
  const action = (f) => () => { f(); programmer(); };
  const quitter = () => { m.modeLarge = false; try { screen.orientation?.unlock?.(); } catch {} notifier(); };
  const rond = (texte, f, label) => html`<button class="rond-large" aria-label=${label} onClick=${action(f)}>${texte}</button>`;
  return html`<div class="calque-large">
    ${m.source === 'WEB' && html`<div class="chrono-large">${Timecode.court(m.temps)}</div>`}
    <div class="toucher-large" onClick=${() => { const v = !visibles; setVisibles(v); if (v) programmer(); }}></div>
    ${a ? html`<${MarquageRapide} a=${a} m=${m} />` : visibles && html`<div class="commandes-large">
      <span class="bouton-sombre timecode-large">${Timecode.precis(m.temps)}</span>
      <button class="bouton-sombre quitter-large" aria-label="Quitter le mode large" onClick=${quitter}>Quitter</button>
      <div class="centre-large">
        ${rond('−1 min', () => m.sauter(-60), 'Reculer d\'une minute')}
        ${rond('−30', () => m.sauter(-30), 'Reculer de 30 secondes')}
        ${rond('−10', () => m.sauter(-10), 'Reculer de 10 secondes')}
        <button class="rond-large lecture" aria-label=${m.enPause ? 'Lecture' : 'Pause'} onClick=${action(() => m.basculer())}>${m.enPause ? '▶' : '❚❚'}</button>
        ${rond('+10', () => m.sauter(10), 'Avancer de 10 secondes')}
        ${rond('+30', () => m.sauter(30), 'Avancer de 30 secondes')}
        ${rond('+1 min', () => m.sauter(60), 'Avancer d\'une minute')}
      </div>
      <button class="marquer-large" disabled=${!m.peutMarquer} onClick=${() => { clearTimeout(minuteur.current); m.pause(); m.marquer(); }}>Marquer</button>
    </div>`}
  </div>`;
}

function MarquageRapide({ a, m }) {
  const id = a.identifiant;
  const types = typesTries(depot.base).filter((t) => t.actif);
  const fermer = (qualifie) => {
    if (qualifie) majAnnotation(id, (x) => ({ ...x, estQualifiee: true }));
    m.enQualification = null; m.jouer();
  };
  return html`<div style="position:absolute;left:12px;right:12px;bottom:calc(var(--bas) + 8px);display:flex;justify-content:center;pointer-events:auto">
    <div style="width:100%;max-width:640px;max-height:70dvh;overflow-y:auto;border-radius:24px;background:rgba(28,28,30,.9);padding:14px;color:#fff;display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;align-items:center;gap:8px"><span class="gras" style="flex:1">Marquage ${Timecode.court(a.timecode)}</span><span class="petit">Erreur majeure</span>
        <label class="interrupteur"><input type="checkbox" checked=${a.estErreurMajeure} onChange=${(e) => majAnnotation(id, (x) => ({ ...x, estErreurMajeure: e.currentTarget.checked }))} /><span style=${a.estErreurMajeure ? 'background:var(--rouge)' : ''}></span></label></div>
      <${BoutonsVerdict} sombre verdict=${verdict(a)} surChoix=${(v) => majAnnotation(id, (x) => ({ ...x, verdictBrut: v.brut }))} />
      <div class="puces" style="padding:0">${types.map((t) => {
        const choisi = a.typeAction === t.identifiant;
        return html`<button style=${`background:${choisi ? '#fff' : 'rgba(255,255,255,.15)'};color:${choisi ? '#000' : '#fff'};font-weight:600`} onClick=${() => majAnnotation(id, (x) => ({ ...x, typeAction: choisi ? null : t.identifiant }))}>${t.nom}</button>`;
      })}</div>
      <div style="display:flex;gap:10px;align-items:center">
        <button class="bouton-sombre rouge" style="color:var(--rouge)" onClick=${() => { m.enQualification = null; modifier((b) => supprimerAnnotation(b, id)); }}>Supprimer</button>
        <div style="flex:1"></div>
        <button class="bouton-sombre" style="border:1px solid rgba(255,255,255,.4)" onClick=${() => fermer(false)}>Plus tard</button>
        <button class="bouton-sombre orange" onClick=${() => fermer(true)}>Valider et reprendre</button>
      </div>
    </div>
  </div>`;
}

// ---------- Sources vidéo ----------

function Sources({ m, surFermer }) {
  const base = depot.base;
  const videos = videosDe(base, m.match);
  const [import_, setImport] = useState(false);
  const [lien, setLien] = useState(null);
  const importer = async (cible = null) => {
    const f = await choisirFichier('video/*');
    if (!f) return;
    setImport(true);
    const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().slice(0, 5);
    const nom = `${nouvelIdentifiant()}.${ext}`;
    demanderPersistance();
    let gardee = true;
    try { await ecrireFichier(nom, f); } catch { gardee = false; }
    urlsVideos.set(nom, URL.createObjectURL(f));
    const v = cible ? { ...cible, fichierLocal: nom, urlWeb: null } : VideoMatch({ titre: `Vidéo ${videos.length + 1}`, fichierLocal: nom, ordre: videos.length, match: m.match });
    if (cible?.fichierLocal) { supprimerFichier(cible.fichierLocal).catch(() => {}); }
    modifier((b) => remplacerVideo(b, v));
    setImport(false);
    if (!gardee) alerter("Pas assez de place pour garder cette vidéo dans le navigateur : elle reste disponible jusqu'à la fermeture de l'app.");
    await m.selectionner(v);
  };
  const deplacer = (v, sens) => {
    const i = videos.indexOf(v); const j = i + sens;
    if (j < 0 || j >= videos.length) return;
    const autre = videos[j];
    modifier((b) => remplacerVideo(remplacerVideo(b, { ...v, ordre: autre.ordre }), { ...autre, ordre: v.ordre }));
  };
  return html`<${Feuille} titre="Sources vidéo" gauche=${html`<span></span>`} droite=${html`<button class="bouton-barre gras" onClick=${surFermer}>OK</button>`} surFermer=${surFermer}>
    <div style="height:12px"></div>
    <${Section} titre="Sources" pied="Les vidéos locales restent dans ce navigateur. Seules les annotations se synchronisent.">
      ${videos.length === 0 && html`<div class="ligne secondaire">Aucune vidéo. Ajoute-en une par période ou un lien web.</div>`}
      ${videos.map((v) => {
        const n = depot.base.annotations.filter((a) => a.video === v.identifiant).length;
        return html`<div class="ligne" key=${v.identifiant}>
          <button class="libelle" style="text-align:left" onClick=${() => { m.selectionner(v); surFermer(); }}>
            <div>${v.titre || 'Sans titre'}</div>
            <div class="sous">${v.fichierLocal ? (urlsVideos.has(v.fichierLocal) ? 'Fichier' : 'Fichier (sur cet appareil si importé ici)') : v.urlWeb}</div>
          </button>
          <button class="bleu" style="padding:6px 10px;font-size:20px" aria-label="Options de la vidéo" onClick=${() => ouvrirMenu({ titre: v.titre, actions: [
            { texte: 'Renommer', action: () => demander({ titre: 'Renommer', valeur: v.titre, bouton: 'Enregistrer', surValider: (t) => modifier((b) => remplacerVideo(b, { ...v, titre: t })) }) },
            ...(v !== videos[0] ? [{ texte: 'Monter', action: () => deplacer(v, -1) }] : []),
            ...(v !== videos[videos.length - 1] ? [{ texte: 'Descendre', action: () => deplacer(v, 1) }] : []),
            ...(v.fichierLocal ? [{ texte: 'Réimporter le fichier', action: () => importer(v) }] : []),
            { texte: 'Supprimer', destructif: true, action: () => confirmer({
              titre: 'Supprimer cette vidéo ?',
              message: n > 0 ? `Les ${n} marquage(s) de cette vidéo seront aussi supprimés.` : 'Le fichier local sera effacé de ce navigateur.',
              surConfirmer: () => { m.retirer(v.identifiant); if (v.fichierLocal) supprimerFichier(v.fichierLocal).catch(() => {}); modifier((b) => supprimerVideo(b, v.identifiant)); },
            }) },
          ] })}>…</button>
        </div>`;
      })}
    <//>
    <${Section} titre="Ajouter" pied="Sur iPhone, « Fichier » propose aussi la photothèque. La vidéo est copiée dans le navigateur (rien n'est envoyé en ligne).">
      ${import_ ? html`<div class="ligne secondaire">Import en cours…</div>` : html`<${LigneBouton} texte="Depuis la photothèque ou Fichiers" surClic=${() => importer()} />`}
      <${LigneBouton} texte="Lien web" surClic=${() => setLien({ titre: `Vidéo ${videos.length + 1}`, url: '', erreur: null })} />
    <//>
    ${lien && html`<${Section} titre="Lien web" pied=${lien.erreur}>
      <${LigneChamp} libelle="Titre" valeur=${lien.titre} surChange=${(t) => setLien({ ...lien, titre: t })} />
      <${LigneChamp} valeur=${lien.url} surChange=${(u) => setLien({ ...lien, url: u })} placeholder="https://…" type="url" />
      <${LigneBouton} texte="Ajouter" surClic=${() => {
        let texte = lien.url.trim();
        if (!texte.includes('://')) texte = `https://${texte}`;
        let hote = null;
        try { hote = new URL(texte).hostname; } catch {}
        if (!hote || !hote.includes('.')) { setLien({ ...lien, erreur: "Ce lien n'est pas valide." }); return; }
        const v = VideoMatch({ titre: lien.titre, urlWeb: texte, ordre: videos.length, match: m.match });
        modifier((b) => remplacerVideo(b, v));
        setLien(null);
        m.selectionner(v);
      }} />
    <//>`}
  <//>`;
}

export { maintenant, Interrupteur, LigneInterrupteur, useApp };
