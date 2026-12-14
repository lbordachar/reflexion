// Écrans du compte : connexion, inscription, nouveau mot de passe, conflit, « Compte » dans les réglages.

import { html, Barre, Section, Ligne, LigneChamp, LigneBouton, useState, D } from './commun.js';
import { confirmer, nav } from '../etat.js';
import {
  compte, connecter, inscrire, motDePasseOublie, connecterAvecGoogle, continuerEnLocal, VERSION_TEST,
  effacerMessages, definirNouveauMotDePasse, fermerRecuperation, resoudre, synchroniser, terminer, supprimerCompte,
} from '../compte.js';

const Messages = () => html`
  ${compte.erreur && html`<div class="message erreur">${compte.erreur}</div>`}
  ${compte.information && html`<div class="message info">${compte.information}</div>`}`;

const LogoGoogle = () => html`<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

export function AccueilCompte() {
  const [vue, setVue] = useState('connexion');
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [nom, setNom] = useState('');
  const [mdp2, setMdp2] = useState('');
  const occupe = compte.occupe || compte.etat === 'chargement';

  if (vue === 'inscription') {
    const differents = mdp2 !== '' && mdp !== mdp2;
    const valide = email.includes('@') && mdp.length >= 8 && mdp === mdp2 && !occupe;
    return html`<div class="ecran formulaire">
      <${Barre} titre="Créer un compte" retour texteRetour="Connexion" surRetour=${() => { effacerMessages(); setVue('connexion'); }} />
      <div style="height:16px"></div>
      <${Messages} />
      <form onSubmit=${(e) => { e.preventDefault(); if (valide) inscrire(nom, email, mdp); }}>
        <${Section}>
          <${LigneChamp} valeur=${nom} surChange=${setNom} placeholder="Nom affiché" auto="name" />
          <${LigneChamp} valeur=${email} surChange=${setEmail} type="email" placeholder="Email" auto="email" />
          <${LigneChamp} valeur=${mdp} surChange=${setMdp} type="password" placeholder="Mot de passe (8 caractères minimum)" auto="new-password" />
          <${LigneChamp} valeur=${mdp2} surChange=${setMdp2} type="password" placeholder="Confirmer le mot de passe" auto="new-password" />
        <//>
        ${differents && html`<div class="message erreur">Les mots de passe ne correspondent pas.</div>`}
        <button class="bouton-plein" type="submit" disabled=${!valide}>${compte.occupe ? 'Création…' : 'Créer mon compte'}</button>
        <p class="pied-section" style="margin:0 32px 16px">En créant un compte, tu acceptes que tes données soient sauvegardées en ligne comme le décrit la <a href="../confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>.</p>
      </form>
    </div>`;
  }

  return html`<div class="accueil-compte">
    <svg class="logo-hockeyeur" width="76" height="76" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="41" cy="11" r="5.5" fill="currentColor" stroke="none"/><path d="M37 20 L27 33" stroke-width="9"/><path d="M35 22 L45 29 L49 34" stroke-width="4.5"/><path d="M33 25 L39 33" stroke-width="4.5"/><path d="M27 33 L19 41 L10 42" stroke-width="5.5"/><path d="M27 33 L33 43 L29 53" stroke-width="5.5"/><path d="M42 26 L55 55 L63 55" stroke-width="3"/><path d="M6 46 L14 46" stroke-width="2.5"/><path d="M25 57 L33 57" stroke-width="2.5"/></svg>
    <h1>RefLexion</h1>
    <p class="accroche">Ton suivi d'arbitre, sur tous tes appareils.</p>
    <${Messages} />
    <form onSubmit=${(e) => { e.preventDefault(); if (email && mdp && !occupe) connecter(email, mdp); }}>
      <${Section}>
        <${LigneChamp} valeur=${email} surChange=${setEmail} type="email" placeholder="Email" auto="username" />
        <${LigneChamp} valeur=${mdp} surChange=${setMdp} type="password" placeholder="Mot de passe" auto="current-password" />
      <//>
      <button class="bouton-plein" type="submit" disabled=${!email || !mdp || occupe}>${compte.occupe ? 'Connexion…' : 'Se connecter'}</button>
    </form>
    <button class="lien" onClick=${() => motDePasseOublie(email)} disabled=${occupe}>Mot de passe oublié</button>
    <div class="ou">ou</div>
    <button class="bouton-google" onClick=${connecterAvecGoogle} disabled=${occupe}><${LogoGoogle} />Continuer avec Google</button>
    <button class="bouton-secondaire" onClick=${() => { effacerMessages(); setVue('inscription'); }}>Créer un compte</button>
    ${VERSION_TEST && html`<button class="lien" onClick=${continuerEnLocal}>Continuer en local</button>`}
  </div>`;
}

/** Après un lien « mot de passe oublié » : choix d'un nouveau mot de passe. */
export function NouveauMotDePasse() {
  const [mdp, setMdp] = useState('');
  if (!compte.recuperationMotDePasse) return null;
  return html`<div class="voile dialogue-voile"></div>
    <div class="dialogue">
      <div class="contenu">
        <h4>Nouveau mot de passe</h4>
        <p>Choisis un nouveau mot de passe</p>
        <input type="password" autocomplete="new-password" placeholder="Nouveau mot de passe" value=${mdp} onInput=${(e) => setMdp(e.currentTarget.value)} />
      </div>
      <div class="boutons deux">
        <button onClick=${fermerRecuperation}>Plus tard</button>
        <button class="principal" disabled=${mdp.length < 8} onClick=${() => definirNouveauMotDePasse(mdp)}>Enregistrer</button>
      </div>
    </div>`;
}

export function DialogueConflit() {
  if (!compte.conflit || compte.conflit !== compte.utilisateur?.id) return null;
  return html`<div class="voile dialogue-voile"></div>
    <div class="dialogue">
      <div class="contenu">
        <h4>Conflit de synchronisation</h4>
        <p>Cet appareil et la sauvegarde en ligne ont changé chacun de leur côté. Laquelle veux-tu garder ? L'autre sera remplacée.</p>
      </div>
      <div class="boutons">
        <button onClick=${() => resoudre('local')}>Garder cet appareil</button>
        <button onClick=${() => resoudre('distant')}>Garder la sauvegarde en ligne</button>
      </div>
    </div>`;
}

export function EcranCompte() {
  const u = compte.utilisateur;
  if (!u) return null;
  const quitter = (titre) => confirmer({
    titre: 'Se déconnecter ?',
    message: 'Tes données sont synchronisées avant la déconnexion et restent disponibles à ta prochaine connexion.',
    bouton: titre, surConfirmer: () => terminer(),
  });
  const derniere = compte.derniereSynchronisation;
  return html`<div class="ecran">
    <${Barre} titre="Compte" retour texteRetour="Réglages" />
    <div style="height:12px"></div>
    <${Section} titre="Profil">
      <${Ligne} libelle="Nom" valeur=${u.nomAffiche || 'Non renseigné'} />
      ${!u.estLocal && html`<${Ligne} libelle="Email" valeur=${u.email ?? ''} />`}
    <//>
    ${u.estLocal
      ? html`<div class="pied-section" style="margin:-12px 32px 22px">Compte local : tes données restent sur cet appareil et ne sont pas synchronisées.</div>`
      : html`<${Section} titre="Synchronisation" pied="Les vidéos importées restent sur cet appareil.">
          <${LigneBouton} texte=${compte.synchronisationEnCours ? 'Synchronisation…' : 'Synchroniser'} actif=${!compte.synchronisationEnCours} surClic=${() => synchroniser(false)} />
          <${Ligne} libelle="Dernière synchro" valeur=${derniere ? `${D.courtSansAnnee(derniere)} à ${D.heure(derniere)}` : 'Jamais'} />
          ${compte.erreurSynchronisation && html`<${Ligne} libelle=${html`<span class="rouge petit">${compte.erreurSynchronisation}</span>`} />`}
        <//>`}
    <${Section}>
      <${LigneBouton} texte="Changer de compte" surClic=${() => quitter('Changer de compte')} />
      <${LigneBouton} texte="Se déconnecter" destructif surClic=${() => quitter('Se déconnecter')} />
    <//>
    ${!u.estLocal && html`<${Section} pied=${html`<a href="../confidentialite.html" target="_blank" rel="noopener">Politique de confidentialité</a>`}>
      <${LigneBouton} texte="Supprimer mon compte" destructif surClic=${() => confirmer({
        titre: 'Supprimer ton compte ?',
        message: "Ton compte, ta sauvegarde en ligne et les données de ce compte dans ce navigateur seront effacés. C'est irréversible.",
        bouton: 'Supprimer définitivement', surConfirmer: () => supprimerCompte(),
      })} />
      ${compte.erreur && html`<${Ligne} libelle=${html`<span class="rouge petit">${compte.erreur}</span>`} />`}
    <//>`}
  </div>`;
}

export { nav };
