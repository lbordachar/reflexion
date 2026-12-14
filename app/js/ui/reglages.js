// Réglages : compte, catalogue des actions, domicile, rappels, export et restauration JSON.

import {
  html, Barre, Section, Ligne, LigneChamp, LigneMenu, LigneBouton, LigneInterrupteur, Interrupteur, Feuille,
  ouvrirMenu, choisirFichier, partagerFichier, useState,
} from './commun.js';
import { depot, modifier, nav, confirmer, alerter, remplacerBase } from '../etat.js';
import { CategorieAction } from '../domaine/enumerations.js';
import { maintenant } from '../domaine/temps.js';
import { TypeAction, categorie, reglagesCourants, avecReglages, remplacerType, supprimerType } from '../domaine/modeles.js';
import * as S from '../domaine/sauvegarde.js';
import { completerCatalogue } from '../domaine/catalogue.js';
import { nomsFichiers } from '../stockage.js';
import { compte } from '../compte.js';
import { geocoder } from './carte.js';

function Compteur({ libelle, valeur, min, max, pas = 1, surChange }) {
  const bouton = 'width:44px;height:32px;font-size:20px;color:var(--texte)';
  return html`<div class="ligne"><div class="libelle">${libelle}</div>
    <div style="display:flex;background:var(--champ);border-radius:8px;overflow:hidden">
      <button style=${bouton} disabled=${valeur <= min} onClick=${() => surChange(Math.max(min, valeur - pas))}>−</button>
      <span style="width:1px;background:var(--separateur);margin:6px 0"></span>
      <button style=${bouton} disabled=${valeur >= max} onClick=${() => surChange(Math.min(max, valeur + pas))}>+</button>
    </div></div>`;
}

export function EcranReglages() {
  const r = reglagesCourants(depot.base);
  const majR = (p) => modifier((b) => avecReglages(b, (x) => ({ ...x, ...p })));
  const nomFichier = `RefLexion-${new Date().toISOString().slice(0, 10)}.json`;
  const exporter = () => partagerFichier(new Blob([S.exporter(depot.base)], { type: 'application/json' }), nomFichier);
  const restaurer = async () => {
    const f = await choisirFichier('application/json,.json,text/plain');
    if (!f) return;
    let texte;
    try { texte = await f.text(); } catch { alerter('Impossible de lire ce fichier.'); return; }
    confirmer({
      titre: 'Remplacer toutes les données de ce compte par celles du fichier ?', bouton: 'Remplacer',
      surConfirmer: async () => {
        try {
          const fichiers = new Set(await nomsFichiers().catch(() => []));
          const nouvelle = S.importer(texte, depot.base, (n) => fichiers.has(n));
          await remplacerBase(nouvelle);
          depot.apresModification?.();
          alerter('Données restaurées.');
        } catch (e) {
          alerter(`La restauration a échoué : ${e.message}`);
        }
      },
    });
  };
  return html`<div class="ecran">
    <${Barre} retour titre="Réglages" texteRetour="Saison" />
    <div class="grand-titre">Réglages</div>
    <${Section} titre="Compte">
      <${Ligne} libelle="Mon compte et synchronisation" sous=${compte.utilisateur?.email ?? null} chevron surClic=${() => nav.ouvrir({ type: 'compte' })} />
    <//>
    <${Section} titre="Analyse vidéo">
      <${Ligne} libelle="Catalogue des types d'action" chevron surClic=${() => nav.ouvrir({ type: 'catalogue' })} />
    <//>
    <${Section} titre="Déplacements">
      <${Ligne} libelle="Domicile" valeur=${r.adresseDomicile || null} chevron surClic=${() => nav.ouvrir({ type: 'domicile' })} />
    <//>
    <${Section} titre="Horaires" pied="Sert au départ conseillé. Les rappels (veille, analyse) sont envoyés par l'app iPhone ou Android ; le web ne peut pas envoyer de notification programmée.">
      <${Compteur} libelle=${`Rappel la veille à ${r.heureRappelVeille} h`} valeur=${r.heureRappelVeille} min=${6} max=${23} surChange=${(v) => majR({ heureRappelVeille: v })} />
      <${Compteur} libelle=${`Arrivée ${r.margeAvantCoupEnvoiMinutes >= 60 ? Math.floor(r.margeAvantCoupEnvoiMinutes / 60) + ' h' + (r.margeAvantCoupEnvoiMinutes % 60 ? ' ' + String(r.margeAvantCoupEnvoiMinutes % 60).padStart(2, '0') : '') : r.margeAvantCoupEnvoiMinutes + ' min'} avant le coup d'envoi`} valeur=${r.margeAvantCoupEnvoiMinutes} min=${15} max=${180} pas=${15} surChange=${(v) => majR({ margeAvantCoupEnvoiMinutes: v })} />
      <${Compteur} libelle=${`Rappel d'analyse ${r.delaiRappelAnalyseHeures} h après le match`} valeur=${r.delaiRappelAnalyseHeures} min=${0} max=${48} surChange=${(v) => majR({ delaiRappelAnalyseHeures: v })} />
    <//>
    <${Section} titre="À propos" pied="Liste des patinoires : Recensement des équipements sportifs (ministère des Sports), Licence Ouverte 2.0, données retravaillées. Cartes : © les contributeurs d'OpenStreetMap.">
      <${LigneBouton} texte="Confidentialité, mentions légales et sources" surClic=${() => window.open('../confidentialite.html', '_blank', 'noopener')} />
    <//>
    <${Section} titre="Mes données" pied="L'export contient tous tes matchs, annotations et rapports. Les fichiers vidéo restent sur l'appareil.">
      <${LigneBouton} texte="Exporter en JSON" surClic=${exporter} />
      <${LigneBouton} texte="Restaurer depuis un fichier JSON" surClic=${restaurer} />
    <//>
    <div class="pied-section" style="text-align:center;margin:0 16px 20px">RefLexion web · données de ce compte enregistrées dans ce navigateur${compte.utilisateur?.estLocal ? '' : ' et synchronisées avec ton compte'}.</div>
  </div>`;
}

// ---------- Domicile ----------

export function EcranDomicile() {
  const r = reglagesCourants(depot.base);
  const [adresse, setAdresse] = useState(r.adresseDomicile);
  const [en, setEn] = useState(false);
  const [erreur, setErreur] = useState(null);
  const localiser = async () => {
    setEn(true); setErreur(null);
    try {
      const c = await geocoder(adresse);
      modifier((b) => avecReglages(b, (x) => ({ ...x, adresseDomicile: adresse.trim(), latitudeDomicile: c.latitude, longitudeDomicile: c.longitude })));
    } catch { setErreur('Adresse introuvable. Vérifie-la et la connexion.'); }
    setEn(false);
  };
  const localise = r.latitudeDomicile !== 0 || r.longitudeDomicile !== 0;
  return html`<div class="ecran">
    <${Barre} retour titre="Domicile" texteRetour="Réglages" />
    <div style="height:12px"></div>
    <${Section} titre="Domicile" pied="Point de départ des trajets calculés vers les patinoires. Recherche d'adresse : Nominatim (© OpenStreetMap).">
      <${LigneChamp} valeur=${adresse} surChange=${(v) => { setAdresse(v); modifier((b) => avecReglages(b, (x) => ({ ...x, adresseDomicile: v }))); }} placeholder="Adresse du domicile" auto="street-address" />
      ${en ? html`<div class="ligne secondaire">Localisation…</div>` : html`<${LigneBouton} texte="Localiser l'adresse" actif=${adresse.trim() !== ''} surClic=${localiser} />`}
      ${localise ? html`<${Ligne} libelle="Coordonnées" valeur=${`${r.latitudeDomicile.toFixed(4).replace('.', ',')}, ${r.longitudeDomicile.toFixed(4).replace('.', ',')}`} />`
        : html`<div class="ligne secondaire">Adresse pas encore localisée</div>`}
      ${erreur && html`<div class="ligne rouge petit">${erreur}</div>`}
    <//>
  </div>`;
}

// ---------- Catalogue des types d'action ----------

export const typesTries = (base) => [...base.typesAction].sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom, 'fr'));

export function EcranCatalogue({ fermer = null }) {
  const types = typesTries(depot.base);
  const [edition, setEdition] = useState(undefined);
  const deplacer = (lignes, t, sens) => {
    const j = lignes.indexOf(t) + sens;
    if (j < 0 || j >= lignes.length) return;
    const autre = lignes[j];
    modifier((b) => remplacerType(remplacerType(b, { ...t, ordre: autre.ordre }), { ...autre, ordre: t.ordre }));
  };
  return html`<div class="ecran">
    <${Barre} retour=${!fermer} gauche=${fermer ? html`<button class="bouton-barre" onClick=${fermer}>Fermer</button>` : null}
      titre="Catalogue des actions" droite=${html`<button class="capsule-verre rond" aria-label="Ajouter" onClick=${() => ouvrirMenu({ actions: [
        { texte: 'Nouvelle action', action: () => setEdition(null) },
        { texte: 'Compléter avec le catalogue IIHF', action: () => modifier(completerCatalogue) },
      ] })}>+</button>`} />
    <div style="height:12px"></div>
    ${CategorieAction.entries.map((c) => {
      const lignes = types.filter((t) => categorie(t) === c);
      if (!lignes.length) return null;
      return html`<${Section} titre=${c.libelle} key=${c.brut}>
        ${lignes.map((t) => html`<div class="ligne" key=${t.identifiant}>
          <button class="libelle" style="text-align:left" onClick=${() => setEdition(t)}>
            <div style=${t.actif ? '' : 'color:var(--secondaire)'}>${t.nom}</div>
            ${t.numeroRegle && html`<div class="sous">Règle ${t.numeroRegle}</div>`}
          </button>
          ${t.lienRegle && html`<a class="petit" href=${t.lienRegle} target="_blank" rel="noopener">Règle</a>`}
          <button class="bleu gras" style="padding:4px 8px" onClick=${() => ouvrirMenu({ titre: t.nom, actions: [
            ...(t !== lignes[0] ? [{ texte: 'Monter', action: () => deplacer(lignes, t, -1) }] : []),
            ...(t !== lignes[lignes.length - 1] ? [{ texte: 'Descendre', action: () => deplacer(lignes, t, 1) }] : []),
            { texte: 'Supprimer', destructif: true, action: () => confirmer({
              titre: 'Supprimer cette action ?', message: "Les marquages qui l'utilisent n'auront plus de type. Tu peux aussi la désactiver.",
              surConfirmer: () => modifier((b) => supprimerType(b, t.identifiant)),
            }) },
          ] })}>…</button>
          <${Interrupteur} actif=${t.actif} surChange=${(a) => modifier((b) => remplacerType(b, { ...t, actif: a }))} />
        </div>`)}
      <//>`;
    })}
    ${edition !== undefined && html`<${EditionType} type=${edition} surFermer=${() => setEdition(undefined)} />`}
  </div>`;
}

function EditionType({ type, surFermer }) {
  const [nom, setNom] = useState(type?.nom ?? '');
  const [cat, setCat] = useState(type ? categorie(type) : CategorieAction.PENALITE);
  const [numero, setNumero] = useState(type?.numeroRegle ?? '');
  const [lien, setLien] = useState(type?.lienRegle ?? '');
  const [actif, setActif] = useState(type?.actif ?? true);
  const enregistrer = () => {
    const ordre = type?.ordre ?? (Math.max(-1, ...depot.base.typesAction.map((t) => t.ordre)) + 1);
    const t = { ...(type ?? TypeAction()), nom: nom.trim(), categorieBrute: cat.brut, numeroRegle: numero.trim(), lienRegle: lien.trim(), actif, ordre };
    modifier((b) => remplacerType(b, t));
    surFermer();
  };
  return html`<${Feuille} titre=${type ? "Modifier l'action" : 'Nouvelle action'} gauche=${html`<button class="bouton-barre" onClick=${surFermer}>Annuler</button>`}
    droite=${html`<button class="capsule-bleue" disabled=${nom.trim() === ''} onClick=${enregistrer}>Enregistrer</button>`} surFermer=${surFermer}>
    <div style="height:12px"></div>
    <${Section}>
      <${LigneChamp} valeur=${nom} surChange=${setNom} placeholder="Nom" />
      <${LigneMenu} libelle="Catégorie" valeur=${cat} options=${CategorieAction.entries.map((c) => ({ valeur: c, texte: c.libelle }))} surChange=${setCat} />
      <${LigneChamp} valeur=${numero} surChange=${setNumero} placeholder="Numéro de règle" />
      <${LigneChamp} valeur=${lien} surChange=${setLien} placeholder="Lien vers la règle" type="url" />
      ${lien.trim() && html`<${LigneBouton} texte="Ouvrir dans le navigateur" surClic=${() => window.open(lien.trim(), '_blank')} />`}
      <${LigneInterrupteur} libelle="Actif" actif=${actif} surChange=${setActif} />
    <//>
  <//>`;
}

export { maintenant };
