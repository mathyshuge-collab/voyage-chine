// « Préparer le hors-ligne » : télécharge à l'avance les fonds de carte (et les autres ressources
// utiles hors ligne) dans le cache « tiles » du téléphone, que le service worker sert ensuite sans réseau.
export const CACHE = 'tiles';

let indexP = null;
export function tileIndex() {
  return (indexP ||= fetch('tiles/index.json', { cache: 'no-store' }).then((r) => r.json()).catch((e) => { indexP = null; throw e; }));
}

/** Liste de toutes les adresses à mettre en cache. Les autres onglets peuvent en ajouter. */
const extras = new Set();
export function ajouterHorsLigne(urls) { for (const u of urls) extras.add(u); }

async function toutesLesUrls() {
  const idx = await tileIndex();
  const tiles = idx.zones.flatMap((zn) => zn.tuiles.map((t) => `tiles/${t}.pbf`));
  return [...new Set([...tiles, ...extras])].map((u) => new URL(u, location.href).href);
}

/** Combien de tuiles sont déjà sur le téléphone ? */
export async function etat() {
  const idx = await tileIndex();
  const total = idx.zones.reduce((n, zn) => n + zn.tuiles.length, 0);
  const octets = idx.zones.reduce((n, zn) => n + zn.octets, 0);
  let n = 0;
  if ('caches' in window) {
    const keys = await (await caches.open(CACHE)).keys();
    n = keys.filter((k) => k.url.includes('/tiles/') && k.url.endsWith('.pbf')).length;
  }
  return { total, octets, n, zones: idx.zones.map((zn) => zn.nom) };
}

/** Télécharge ce qui manque. onProgress(fait, total). */
export async function preparer(onProgress, { signal } = {}) {
  const c = await caches.open(CACHE);
  const have = new Set((await c.keys()).map((k) => k.url));
  const urls = await toutesLesUrls();
  const todo = urls.filter((u) => !have.has(u));
  let done = urls.length - todo.length, errors = 0, i = 0;
  onProgress(done, urls.length);
  async function worker() {
    while (i < todo.length) {
      if (signal?.aborted) return;
      const u = todo[i++];
      try {
        const r = await fetch(u, { cache: 'no-store' });
        if (r.ok) await c.put(u, r); else if (r.status !== 404) errors++;
      } catch { errors++; }
      onProgress(++done, urls.length);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { total: urls.length, errors };
}
