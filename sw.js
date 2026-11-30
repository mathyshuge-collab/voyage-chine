// Service worker : fait fonctionner l'app hors ligne.
// ⚠️ Changer VERSION à chaque modification du CODE (html, css, js, icônes).
//    Inutile pour data/voyage.json : il est toujours pris sur le réseau en priorité.
const VERSION = 'v13';
const SHELL_CACHE = 'shell-' + VERSION;
const DATA_CACHE = 'data';
const TILES_CACHE = 'tiles'; // fonds de carte et ressources lourdes : conservé d'une version à l'autre

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/hud.css',
  'js/app.js',
  'js/data.js',
  'js/store.js',
  'js/ui.js',
  'js/trajet.js',
  'js/planning.js',
  'js/fiche.js',
  'js/alertes.js',
  'js/horsligne.js',
  'js/map-style.js',
  'js/meteo.js',
  'js/taux.js',
  'js/viewer.js',
  'js/sauvegarde.js',
  'js/air.js',
  'js/theme.js',
  'js/decouverte.js',
  'js/menus.js',
  'js/voix.js',
  'plats/img/neutre.svg',
  'js/views/aujourdhui.js',
  'js/views/carte.js',
  'js/views/agenda.js',
  'js/views/pratique.js',
  'js/views/souvenirs.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'vendor/maplibre/maplibre-gl.js',
  'vendor/maplibre/maplibre-gl.css',
  'vendor/fonts/Noto Sans Regular/0-255.pbf',
  'vendor/fonts/Noto Sans Regular/256-511.pbf',
  'vendor/fonts/Noto Sans Regular/8192-8447.pbf',
  'vendor/fonts/Noto Sans Medium/0-255.pbf',
  'vendor/fonts/Noto Sans Medium/256-511.pbf',
  'vendor/fonts/Noto Sans Medium/8192-8447.pbf',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL_CACHE);
    // cache: 'reload' évite de reprendre une vieille copie du cache HTTP de GitHub Pages
    await c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    const d = await caches.open(DATA_CACHE);
    for (const f of ['data/voyage.json', 'data/plats.json', 'tiles/index.json']) {
      try { const r = await fetch(f, { cache: 'no-store' }); if (r.ok) await d.put(f, r); } catch {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL_CACHE) await caches.delete(k);
    // ancienne copie de la liste des cartes (sinon les nouvelles zones, comme Chengdu, ne se téléchargent pas)
    await (await caches.open(TILES_CACHE)).delete(new Request('tiles/index.json'));
    await self.clients.claim();
  })());
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // météo, taux de change… gérés par l'app

  // Données du voyage : réseau d'abord (pour voir mes mises à jour), sinon dernière copie.
  const dataFile = ['/data/voyage.json', '/data/plats.json', '/tiles/index.json'].find((f) => url.pathname.endsWith(f));
  if (dataFile) {
    const key = dataFile.slice(1);
    e.respondWith((async () => {
      const c = await caches.open(DATA_CACHE);
      try {
        const r = await Promise.race([fetch(req, { cache: 'no-store' }), timeout(5000)]);
        if (r.ok) { await c.put(key, r.clone()); return r; }
        throw new Error(r.status);
      } catch {
        return (await c.match(key)) || new Response('{}', { status: 503 });
      }
    })());
    return;
  }

  // Pages : toujours l'app (hors ligne compris).
  if (req.mode === 'navigate') {
    e.respondWith((async () => (await caches.match('index.html')) || fetch(req))());
    return;
  }

  // Tuiles de carte : cache d'abord ; une tuile absente devient une tuile vide (pas d'erreur).
  if (url.pathname.includes('/tiles/') && url.pathname.endsWith('.pbf')) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok) { (await caches.open(TILES_CACHE)).put(req, r.clone()); return r; }
      } catch {}
      return new Response(null, { status: 204 });
    })());
    return;
  }

  // Le reste (code, icônes, plans…) : cache d'abord, sinon réseau puis mise en cache.
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok && r.type === 'basic' && !req.headers.has('range')) {
      const c = await caches.open(url.pathname.includes('/vendor/') || url.pathname.includes('/metro/') || url.pathname.includes('/plats/') ? TILES_CACHE : SHELL_CACHE);
      c.put(req, r.clone());
    }
    return r;
  })());
});
