// Stockage sur le téléphone uniquement (IndexedDB). Rien de tout ça ne part sur GitHub.
//
// Magasins (clé → valeur) :
//   etat       id d'un élément de voyage.json → { fait, faitLe, plan:{date, heure} }
//   reglages   nom du réglage → valeur (ex. sons → true)
//   depenses   id de dépense → { date, montant, devise, categorie, libelle, partagee }
//   journal    date AAAA-MM-JJ → { texte, photo (Blob) }
//   documents  id → { nom, type, blob, lie (id d'élément), ajouteLe }
//   prive      clé → infos sensibles (codes de réservation, assurance…)
//   cache      clé → données réseau gardées hors ligne (météo, air, taux de change)
//   trace      horodatage → { lat, lng, acc } : positions GPS (carte à découvrir)

const DB_NAME = 'voyage-chine';
const DB_VERSION = 2; // v2 : ajout du magasin « trace » (carte à découvrir)
export const STORES = ['etat', 'reglages', 'depenses', 'journal', 'documents', 'prive', 'cache', 'trace'];

let dbp = null;
function open() {
  return (dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const store = {
  open,
  get: (s, k) => run(s, 'readonly', (o) => o.get(k)),
  set: (s, k, v) => run(s, 'readwrite', (o) => { o.put(v, k); }),
  del: (s, k) => run(s, 'readwrite', (o) => { o.delete(k); }),
  clear: (s) => run(s, 'readwrite', (o) => { o.clear(); }),
  async all(s) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(s);
      const o = t.objectStore(s);
      const ks = o.getAllKeys(), vs = o.getAll();
      t.oncomplete = () => resolve(ks.result.map((key, i) => ({ key, value: vs.result[i] })));
      t.onerror = () => reject(t.error);
    });
  },
  /** Demande à Safari de ne pas effacer les données en cas de manque de place. */
  persist: () => navigator.storage?.persist?.().catch(() => false),
};
