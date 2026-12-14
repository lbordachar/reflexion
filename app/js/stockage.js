// Stockage de l'appareil : IndexedDB pour les données de chaque compte et les fichiers (vidéos, photos).

const NOM = 'reflexion';
let ouverture = null;

function db() {
  if (!ouverture) {
    ouverture = new Promise((resoudre, rejeter) => {
      const r = indexedDB.open(NOM, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('bases');
        r.result.createObjectStore('fichiers');
      };
      r.onsuccess = () => resoudre(r.result);
      r.onerror = () => rejeter(r.error);
    });
  }
  return ouverture;
}

async function operation(magasin, mode, action) {
  const d = await db();
  return new Promise((resoudre, rejeter) => {
    const t = d.transaction(magasin, mode);
    const r = action(t.objectStore(magasin));
    t.oncomplete = () => resoudre(r?.result);
    t.onerror = () => rejeter(t.error);
    t.onabort = () => rejeter(t.error ?? new Error('Écriture interrompue'));
  });
}

export const lireBase = (compte) => operation('bases', 'readonly', (s) => s.get(compte));
export const ecrireBase = (compte, texte) => operation('bases', 'readwrite', (s) => s.put(texte, compte));

export const lireFichier = (nom) => operation('fichiers', 'readonly', (s) => s.get(nom));
export const ecrireFichier = (nom, blob) => operation('fichiers', 'readwrite', (s) => s.put(blob, nom));
export const supprimerFichier = (nom) => operation('fichiers', 'readwrite', (s) => s.delete(nom));
export const nomsFichiers = () => operation('fichiers', 'readonly', (s) => s.getAllKeys());

/** Demande au navigateur de ne pas effacer les données de l'app (Safari les garde pour les apps de l'écran d'accueil). */
export async function demanderPersistance() {
  try { if (navigator.storage?.persist) await navigator.storage.persist(); } catch { /* sans effet */ }
}

// Petites préférences (session, état de la synchro) : localStorage.
export const prefs = {
  lire: (cle) => localStorage.getItem(cle),
  ecrire: (cle, valeur) => (valeur == null ? localStorage.removeItem(cle) : localStorage.setItem(cle, String(valeur))),
};
