// « Carte à découvrir » : trace GPS (uniquement sur le téléphone) + brouillard qui se dissipe là où je suis passé.
// Limite iPhone : une app web ne peut pas suivre la position en arrière-plan. La trace ne s'enregistre
// que lorsque l'app est ouverte à l'écran (indicateur « ● Trace » visible).
import { h } from './ui.js';
import { distanceKm } from './trajet.js';

const CELL = 50;          // taille d'une case du brouillard (m)
const RAYON = 50;         // rayon découvert autour d'un point (m)
const MARGE = 400;        // marge autour du périmètre des activités (m)
const ZONE = 500;         // pour le %, zone = 500 m autour de chaque lieu prévu
const INTERVALLE = 20000; // 20 s entre deux points
const BOUGE = 15;         // en dessous de 15 m : immobile, on n'enregistre rien

let APP = null, watchId = null, points = [], dernier = null, pill = null, derEmit = 0;

export async function initDecouverte(app) {
  APP = app;
  points = (await app.store.all('trace').catch(() => [])).map(({ key, value }) => ({ t: +key, ...value })).sort((a, b) => a.t - b.t);
  dernier = points.at(-1) || null;
  if (dernier) app.dernierePosition = { lat: dernier.lat, lng: dernier.lng, t: dernier.t };
  pill = h('div', { class: 'rec-pill', role: 'status' }, h('span', { class: 'rec-dot' }), 'Trace');
  document.body.append(pill);
  majSuivi();
  document.addEventListener('visibilitychange', majSuivi);
  app.on('reglages', (k) => { if (k === 'decouverte') majSuivi(); });
}

export const actif = () => !!APP?.reglages.decouverte;
export const tracePoints = () => points;

function majSuivi() {
  const doit = actif() && !document.hidden && 'geolocation' in navigator;
  if (doit && watchId == null) {
    watchId = navigator.geolocation.watchPosition(surPosition, () => {}, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  } else if (!doit && watchId != null) {
    navigator.geolocation.clearWatch(watchId); watchId = null;
  }
  pill?.classList.toggle('show', watchId != null);
}

async function surPosition(p) {
  const pt = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), t: Date.now() };
  APP.dernierePosition = pt;
  if (Date.now() - derEmit > 60000) { derEmit = Date.now(); APP.emit('position'); }
  if (pt.acc > 60) return;                                   // trop imprécis
  if (dernier && pt.t - dernier.t < INTERVALLE) return;      // trop tôt
  if (dernier && distanceKm(dernier, pt) * 1000 < BOUGE) return; // immobile : rien (batterie, stockage)
  dernier = pt;
  points.push(pt);
  await APP.store.set('trace', pt.t, { lat: pt.lat, lng: pt.lng, acc: pt.acc });
  APP.emit('trace');
}

// ---------------------------------------------------------------- calculs
/** Kilomètres à pied : segments à vitesse de marche (≤ 7 km/h), pauses de moins de 10 min. */
export function kmPied(pts = points) {
  let km = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dt = (b.t - a.t) / 3600e3;
    if (dt <= 0 || dt > 1 / 6) continue;
    const d = distanceKm(a, b);
    if (d / dt <= 7 && d < 2) km += d;
  }
  return km;
}

/** Grille de découverte d'une ville : périmètre des activités prévues (+ marge), cases de 50 m. */
function grille(v, ville) {
  const lieux = [...v.activites, ...v.idees, ...v.hotels].filter((a) => a.ville === ville.id && a.lat != null);
  if (!lieux.length) return null;
  const lat0 = lieux.reduce((s, a) => s + a.lat, 0) / lieux.length;
  const dLat = CELL / 111320, dLng = CELL / (111320 * Math.cos(lat0 * Math.PI / 180));
  const mLat = MARGE / 111320, mLng = MARGE / (111320 * Math.cos(lat0 * Math.PI / 180));
  const s = Math.min(...lieux.map((a) => a.lat)) - mLat, n = Math.max(...lieux.map((a) => a.lat)) + mLat;
  const w = Math.min(...lieux.map((a) => a.lng)) - mLng, e = Math.max(...lieux.map((a) => a.lng)) + mLng;
  const nx = Math.ceil((e - w) / dLng), ny = Math.ceil((n - s) / dLat);
  return { s, w, n: s + ny * dLat, e: w + nx * dLng, dLat, dLng, nx, ny, lieux };
}

function decouvertes(g, pts, rayon = RAYON) {
  const set = new Set();
  const rx = Math.ceil(rayon / CELL);
  for (const p of pts) {
    if (p.lat < g.s || p.lat > g.n || p.lng < g.w || p.lng > g.e) continue;
    const cx = Math.floor((p.lng - g.w) / g.dLng), cy = Math.floor((p.lat - g.s) / g.dLat);
    for (let dx = -rx; dx <= rx; dx++) for (let dy = -rx; dy <= rx; dy++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= g.nx || y >= g.ny) continue;
      const clat = g.s + (y + 0.5) * g.dLat, clng = g.w + (x + 0.5) * g.dLng;
      if (distanceKm(p, { lat: clat, lng: clng }) * 1000 <= rayon + CELL / 2) set.add(y * g.nx + x);
    }
  }
  return set;
}

/** Pourcentage découvert par ville : part des cases situées à moins de 500 m d'un lieu prévu. */
export function pourcentages(v, pts = points) {
  const out = [];
  for (const c of v.villes.values()) {
    const g = grille(v, c);
    if (!g) continue;
    const zone = decouvertes(g, g.lieux, ZONE), vu = decouvertes(g, pts);
    let n = 0;
    for (const k of vu) if (zone.has(k)) n++;
    out.push({ ville: c, pct: zone.size ? (n / zone.size) * 100 : 0 });
  }
  return out;
}

/** Brouillard pour la carte : partout, sauf les zones des villes où seules les cases non découvertes restent. */
export function brouillardGeoJSON(v, pts = points) {
  const trous = [], bandes = [];
  for (const c of v.villes.values()) {
    const g = grille(v, c);
    if (!g) continue;
    trous.push([[g.w, g.s], [g.w, g.n], [g.e, g.n], [g.e, g.s], [g.w, g.s]]);
    const vu = decouvertes(g, pts);
    for (let y = 0; y < g.ny; y++) {
      let x = 0;
      while (x < g.nx) {
        if (vu.has(y * g.nx + x)) { x++; continue; }
        const x0 = x;
        while (x < g.nx && !vu.has(y * g.nx + x)) x++;
        const a = g.w + x0 * g.dLng, b = g.w + x * g.dLng, s = g.s + y * g.dLat, n = s + g.dLat;
        bandes.push([[[a, s], [b, s], [b, n], [a, n], [a, s]]]);
      }
    }
  }
  const monde = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [monde, ...trous] } },
      { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: bandes } },
    ],
  };
}
