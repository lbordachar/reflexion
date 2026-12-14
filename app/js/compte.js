// Comptes Supabase et synchronisation, comme GestionnaireCompte.swift et la version Android :
// même projet, même table `sauvegardes` (une ligne par compte, au format de la sauvegarde JSON),
// même gestion des conflits. Un compte retrouve ses données sur l'iPhone, Android et le web.

import * as S from './domaine/sauvegarde.js';
import { prefs, nomsFichiers } from './stockage.js';
import { depot, ouvrirCompte, remplacerBase, notifier, nav, vider, COMPTE_LOCAL } from './etat.js';

// Clé publique « anon » du projet (comme dans l'app iPhone) : l'accès aux données est protégé par RLS.
const URL_SUPABASE = 'https://jwncfbmjeenzsqewdctq.supabase.co';
const CLE_ANONYME = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp3bmNmYm1qZWVuenNxZXdkY3RxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTI1NjIsImV4cCI6MjExMTcyODU2Mn0.sOB3SNQGsiSwtyj8mp_lS7TovNsapCEy1K20Ago5qsQ';

/** Adresse de retour des liens (Google, confirmation, mot de passe oublié) : la page de l'app. */
export const URL_RETOUR = new URL('./', location.href).href;

/** Version de test : servie depuis l'ordinateur (jamais sur le site publié). */
export const VERSION_TEST = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.local');

export class ErreurSupabase extends Error {
  constructor(statut, code, message) {
    super(message);
    this.statut = statut;
    this.code = code;
  }
}

class ErreurReseau extends Error {}

export const LOCAL = { id: COMPTE_LOCAL, email: null, nomAffiche: 'Compte local', estLocal: true };

export const compte = {
  etat: 'chargement', // chargement | deconnecte | connecte
  utilisateur: null,
  occupe: false,
  synchronisationEnCours: false,
  derniereSynchronisation: null,
  erreurSynchronisation: null,
  erreur: null,
  information: null,
  conflit: null,
  recuperationMotDePasse: false,
};

let session = null;

function maj(partiel) {
  Object.assign(compte, partiel);
  notifier();
}

// ---------- Messages d'erreur (MessagesErreur.swift) ----------

export function messageFrancais(e) {
  if (e instanceof ErreurSupabase) {
    switch (e.code) {
      case 'invalid_credentials': case 'invalid_grant':
        return /confirm/i.test(e.message) ? 'Adresse email non confirmée : clique sur le lien reçu par mail.' : 'Email ou mot de passe incorrect.';
      case 'email_not_confirmed': return 'Adresse email non confirmée : clique sur le lien reçu par mail.';
      case 'user_already_exists': case 'email_exists': return 'Un compte existe déjà avec cet email.';
      case 'weak_password': return 'Mot de passe trop faible : utilise au moins 8 caractères.';
      case 'over_request_rate_limit': case 'over_email_send_rate_limit': return 'Trop de tentatives, réessaie dans quelques minutes.';
      case 'signup_disabled': return 'Les inscriptions sont désactivées.';
      case 'validation_failed': case 'email_address_invalid': return 'Adresse email invalide.';
      case 'session_not_found': case 'refresh_token_not_found': case 'bad_jwt': return 'Session expirée, reconnecte-toi.';
      default: return `Une erreur est survenue : ${e.message}`;
    }
  }
  if (e instanceof S.ErreurSauvegarde) return e.message;
  if (e instanceof ErreurReseau) return 'Pas de connexion à internet.';
  return `Une erreur est survenue : ${e?.message ?? e}`;
}

// ---------- Accès REST (Auth et PostgREST) ----------

async function requete(methode, chemin, { corps = null, jeton = null, entetes = {} } = {}) {
  let reponse;
  try {
    reponse = await fetch(URL_SUPABASE + chemin, {
      method: methode,
      headers: {
        apikey: CLE_ANONYME,
        Authorization: `Bearer ${jeton ?? CLE_ANONYME}`,
        Accept: 'application/json',
        'X-Client-Info': 'reflexion-web/1.0',
        ...(corps != null ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
        ...entetes,
      },
      body: corps,
    });
  } catch {
    throw new ErreurReseau();
  }
  const texte = await reponse.text();
  let valeur = null;
  if (texte.trim() !== '') { try { valeur = JSON.parse(texte); } catch { valeur = null; } }
  if (!reponse.ok) {
    const code = valeur?.error_code ?? valeur?.code ?? valeur?.error ?? null;
    const message = valeur?.msg ?? valeur?.message ?? valeur?.error_description ?? texte;
    throw new ErreurSupabase(reponse.status, code == null ? null : String(code), String(message));
  }
  return valeur;
}

function utilisateurDepuis(u) {
  if (!u?.id) return null;
  const meta = u.user_metadata ?? {};
  return { id: u.id, email: u.email ?? null, nomAffiche: meta.nom_affiche ?? meta.full_name ?? meta.name ?? null, estLocal: false };
}

function sessionDepuis(c) {
  if (!c?.access_token || !c?.refresh_token) return null;
  const utilisateur = utilisateurDepuis(c.user);
  if (!utilisateur) return null;
  const expiration = c.expires_at ?? Math.floor(Date.now() / 1000) + Number(c.expires_in ?? 3600);
  return { acces: c.access_token, rafraichissement: c.refresh_token, expiration: Number(expiration), utilisateur };
}

const expiree = (s) => Date.now() / 1000 > s.expiration - 60;

function lireSession() {
  try { return JSON.parse(prefs.lire('session') ?? 'null'); } catch { return null; }
}

function ecrireSession(s) {
  prefs.ecrire('session', s == null ? null : JSON.stringify(s));
}

async function jeton() {
  if (!session) throw new ErreurSupabase(401, 'session_not_found', 'Session absente');
  if (!expiree(session)) return session.acces;
  let nouvelle;
  try {
    nouvelle = sessionDepuis(await requete('POST', '/auth/v1/token?grant_type=refresh_token', { corps: JSON.stringify({ refresh_token: session.rafraichissement }) }));
  } catch (e) {
    if (e instanceof ErreurSupabase && e.statut >= 400 && e.statut < 500) sessionPerdue();
    throw e;
  }
  if (!nouvelle) throw new Error('Réponse inattendue');
  session = nouvelle;
  ecrireSession(session);
  return session.acces;
}

function sessionPerdue() {
  session = null;
  ecrireSession(null);
  if (!compte.utilisateur?.estLocal) {
    maj({ etat: 'deconnecte', utilisateur: null, derniereSynchronisation: null, conflit: null, erreur: 'Session expirée, reconnecte-toi.' });
  }
}

// ---------- Démarrage ----------

const cle = (nom, id) => `synchro.${id}.${nom}`;

async function ouvrir(u) {
  await ouvrirCompte(u.id);
  const date = u.estLocal ? null : Number(prefs.lire(cle('date', u.id)) ?? 0) || null;
  maj({ derniereSynchronisation: date, erreurSynchronisation: null, conflit: compte.conflit === u.id ? u.id : null });
}

async function connecte(s) {
  session = s;
  ecrireSession(s);
  prefs.ecrire('local', null);
  if (compte.utilisateur?.id !== s.utilisateur.id) {
    await ouvrir(s.utilisateur);
    nav.reinitialiser();
    maj({ etat: 'connecte', utilisateur: s.utilisateur });
    synchroniser(true);
  } else {
    maj({ utilisateur: s.utilisateur });
  }
}

export async function demarrer() {
  depot.apresModification = programmerSynchro;
  const lien = await gererLien();
  if (lien) return;
  session = lireSession();
  if (session?.utilisateur?.id) {
    await ouvrir(session.utilisateur);
    maj({ etat: 'connecte', utilisateur: session.utilisateur });
    synchroniser(true);
  } else if (VERSION_TEST && prefs.lire('local') === '1') {
    await ouvrir(LOCAL);
    maj({ etat: 'connecte', utilisateur: LOCAL });
  } else {
    maj({ etat: 'deconnecte' });
  }
  document.addEventListener('visibilitychange', () => {
    if (compte.etat === 'connecte') synchroniser(true);
  });
}

export async function continuerEnLocal() {
  if (!VERSION_TEST) return;
  prefs.ecrire('local', '1');
  await ouvrir(LOCAL);
  nav.reinitialiser();
  maj({ etat: 'connecte', utilisateur: LOCAL });
}

/** Retour dans l'app par l'adresse de la page (Google, confirmation d'adresse, mot de passe oublié). */
async function gererLien() {
  const p = new URLSearchParams(location.search);
  for (const [k, v] of new URLSearchParams(location.hash.replace(/^#/, ''))) p.set(k, v);
  const effacer = () => history.replaceState(null, '', location.pathname);
  if (p.get('error_description')) {
    effacer();
    maj({ etat: 'deconnecte', erreur: p.get('error_description').replace(/\+/g, ' ') });
    return true;
  }
  const code = p.get('code');
  const acces = p.get('access_token');
  if (!code && !acces) return false;
  effacer();
  maj({ etat: 'deconnecte', occupe: true });
  try {
    let s;
    if (code) {
      const verificateur = prefs.lire('verificateur');
      if (!verificateur) throw new Error('Lien expiré : recommence depuis l\'app.');
      s = sessionDepuis(await requete('POST', '/auth/v1/token?grant_type=pkce', { corps: JSON.stringify({ auth_code: code, code_verifier: verificateur }) }));
    } else {
      const user = await requete('GET', '/auth/v1/user', { jeton: acces });
      s = sessionDepuis({ access_token: acces, refresh_token: p.get('refresh_token'), expires_at: p.get('expires_at'), expires_in: p.get('expires_in'), user });
    }
    if (!s) throw new Error('Lien invalide');
    const recuperation = prefs.lire('recuperation') === '1' || p.get('type') === 'recovery';
    prefs.ecrire('verificateur', null);
    prefs.ecrire('recuperation', null);
    await connecte(s);
    if (recuperation) maj({ recuperationMotDePasse: true });
  } catch (e) {
    maj({ etat: 'deconnecte', erreur: messageFrancais(e) });
  } finally {
    maj({ occupe: false });
  }
  return true;
}

// ---------- Actions ----------

async function executer(action) {
  maj({ occupe: true, erreur: null, information: null });
  try {
    await action();
  } catch (e) {
    maj({ erreur: messageFrancais(e) || null });
  } finally {
    maj({ occupe: false });
  }
}

export const effacerMessages = () => maj({ erreur: null, information: null });

export function connecter(email, motDePasse) {
  return executer(async () => {
    const s = sessionDepuis(await requete('POST', '/auth/v1/token?grant_type=password', {
      corps: JSON.stringify({ email: email.trim(), password: motDePasse }),
    }));
    if (!s) throw new Error('Réponse inattendue');
    await connecte(s);
  });
}

/** Inscription : connecté tout de suite si la confirmation par mail n'est pas exigée. */
export function inscrire(nom, email, motDePasse) {
  return executer(async () => {
    const corps = { email: email.trim(), password: motDePasse };
    if (nom.trim() !== '') corps.data = { nom_affiche: nom.trim() };
    // Sans PKCE : le lien de confirmation s'ouvre souvent dans Safari, hors de l'app de l'écran d'accueil.
    const r = await requete('POST', `/auth/v1/signup?redirect_to=${encodeURIComponent(URL_RETOUR)}`, { corps: JSON.stringify(corps) });
    const s = sessionDepuis(r);
    if (s) await connecte(s);
    else maj({ information: 'Compte créé. Clique sur le lien reçu par mail pour confirmer ton adresse, puis connecte-toi.' });
  });
}

export function motDePasseOublie(email) {
  const adresse = email.trim();
  if (adresse === '') { maj({ erreur: 'Saisis ton adresse email.' }); return null; }
  prefs.ecrire('recuperation', '1');
  return executer(async () => {
    await requete('POST', `/auth/v1/recover?redirect_to=${encodeURIComponent(URL_RETOUR)}`, { corps: JSON.stringify({ email: adresse }) });
    maj({ information: "Si un compte existe pour cette adresse, un mail de réinitialisation vient d'être envoyé." });
  });
}

export function definirNouveauMotDePasse(motDePasse) {
  return executer(async () => {
    await requete('PUT', '/auth/v1/user', { corps: JSON.stringify({ password: motDePasse }), jeton: await jeton() });
    maj({ recuperationMotDePasse: false, information: 'Mot de passe modifié.' });
  });
}

export const fermerRecuperation = () => maj({ recuperationMotDePasse: false });

export function connecterAvecGoogle() {
  effacerMessages();
  location.href = `${URL_SUPABASE}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(URL_RETOUR)}`;
}

export async function deconnecter() {
  const u = compte.utilisateur;
  if (!u || u.estLocal) {
    prefs.ecrire('local', null);
    await vider();
    maj({ etat: 'deconnecte', utilisateur: null });
    return;
  }
  await executer(async () => {
    try { await requete('POST', '/auth/v1/logout?scope=local', { jeton: await jeton() }); } catch { /* session déjà fermée */ }
    session = null;
    ecrireSession(null);
    await vider();
    maj({ etat: 'deconnecte', utilisateur: null, derniereSynchronisation: null, conflit: null });
  });
}

/** Supprime définitivement le compte, sa sauvegarde en ligne et ses données dans ce navigateur. */
export async function supprimerCompte() {
  const u = compte.utilisateur;
  if (!u || u.estLocal) return;
  await executer(async () => {
    await requete('POST', '/rest/v1/rpc/supprimer_mon_compte', { corps: '{}', jeton: await jeton() });
    session = null;
    ecrireSession(null);
    await vider();
    maj({ etat: 'deconnecte', utilisateur: null, derniereSynchronisation: null, conflit: null, information: 'Ton compte et ses données ont été supprimés.' });
  });
}

/** Synchronise puis se déconnecte, comme « Se déconnecter » et « Changer de compte » sur l'iPhone. */
export async function terminer() {
  await synchroniserMaintenant(false);
  await deconnecter();
}

// ---------- Synchronisation ----------

let minuterieSynchro = null;
function programmerSynchro() {
  clearTimeout(minuterieSynchro);
  minuterieSynchro = setTimeout(() => synchroniser(true), 4000);
}

export function synchroniser(automatique = false) {
  synchroniserMaintenant(automatique);
}

const filtre = (u) => `user_id=eq.${u.id.toLowerCase()}`;

async function meta(u) {
  const lignes = await requete('GET', `/rest/v1/sauvegardes?select=mis_a_jour,revision&${filtre(u)}`, { jeton: await jeton() });
  const m = Array.isArray(lignes) ? lignes[0] : null;
  return m ? { misAJour: String(m.mis_a_jour), revision: Number(m.revision ?? 0) } : null;
}

async function marquer(id) {
  const t = Date.now();
  prefs.ecrire(cle('date', id), t);
  maj({ derniereSynchronisation: t });
}

async function envoyer(u, attendu) {
  if (attendu != null && S.estVide(depot.base)) { await recuperer(u); return; }
  const base = depot.base;
  const donnees = S.exporter(base);
  let retour;
  if (attendu != null) {
    retour = await requete('PATCH', `/rest/v1/sauvegardes?${filtre(u)}&revision=eq.${attendu.revision}&select=mis_a_jour`, {
      corps: `{"donnees":${donnees},"version":${S.VERSION_FORMAT}}`, jeton: await jeton(), entetes: { Prefer: 'return=representation' },
    });
  } else {
    try {
      retour = await requete('POST', '/rest/v1/sauvegardes?select=mis_a_jour', {
        corps: `{"user_id":"${u.id.toLowerCase()}","donnees":${donnees},"version":${S.VERSION_FORMAT}}`,
        jeton: await jeton(), entetes: { Prefer: 'return=representation' },
      });
    } catch (e) {
      if (e instanceof ErreurSupabase && e.code === '23505') retour = [];
      else throw e;
    }
  }
  const ligne = Array.isArray(retour) ? retour[0] : null;
  if (!ligne) { maj({ conflit: u.id }); return; }
  prefs.ecrire(cle('distant', u.id), String(ligne.mis_a_jour));
  prefs.ecrire(cle('empreinte', u.id), await S.empreinte(base));
  await marquer(u.id);
}

async function recuperer(u) {
  const lignes = await requete('GET', `/rest/v1/sauvegardes?select=donnees,mis_a_jour&${filtre(u)}`, { jeton: await jeton() });
  const ligne = Array.isArray(lignes) ? lignes[0] : null;
  if (!ligne) return;
  const fichiers = new Set(await nomsFichiers().catch(() => []));
  const nouvelle = S.importer(ligne.donnees, depot.base, (nom) => fichiers.has(nom));
  await remplacerBase(nouvelle);
  prefs.ecrire(cle('distant', u.id), String(ligne.mis_a_jour));
  prefs.ecrire(cle('empreinte', u.id), await S.empreinte(depot.base));
  await marquer(u.id);
}

async function synchroniserMaintenant(automatique) {
  const u = compte.utilisateur;
  if (!u || u.estLocal || compte.synchronisationEnCours || compte.conflit === u.id || depot.compte !== u.id || !depot.pret) return;
  clearTimeout(minuterieSynchro);
  maj({ synchronisationEnCours: true, erreurSynchronisation: null });
  try {
    const m = await meta(u);
    const distant = m?.misAJour ?? null;
    const dernierDistant = prefs.lire(cle('distant', u.id));
    const modifie = (await S.empreinte(depot.base)) !== prefs.lire(cle('empreinte', u.id));
    if (distant == null) {
      if (modifie || dernierDistant != null) await envoyer(u, null);
    } else if (distant !== dernierDistant) {
      const localVide = S.estVide(depot.base);
      if (localVide || (dernierDistant != null && !modifie)) await recuperer(u);
      else maj({ conflit: u.id });
    } else if (modifie) {
      await envoyer(u, m);
    } else if (!automatique) {
      await marquer(u.id);
    }
  } catch (e) {
    maj({ erreurSynchronisation: messageFrancais(e) || null });
  } finally {
    maj({ synchronisationEnCours: false });
  }
}

export async function resoudre(choix) {
  const u = compte.utilisateur;
  if (!u || compte.conflit !== u.id) return;
  maj({ conflit: null });
  if (compte.synchronisationEnCours) return;
  maj({ synchronisationEnCours: true, erreurSynchronisation: null });
  try {
    if (choix === 'local') await envoyer(u, await meta(u));
    else await recuperer(u);
  } catch (e) {
    maj({ erreurSynchronisation: messageFrancais(e) || null });
  } finally {
    maj({ synchronisationEnCours: false });
  }
}
