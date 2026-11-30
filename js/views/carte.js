// Onglet « Carte » : MapLibre (inclus dans le projet), fonds de carte locaux, style néon.
import { h, icon, sheet, toast } from '../ui.js';
import { fmtJour, fmtDuree } from '../data.js';
import { programme } from '../planning.js';
import { openFiche, CITY_COLORS } from '../fiche.js';
import { mapStyle } from '../map-style.js';
import * as hl from '../horsligne.js';
import { brouillardGeoJSON } from '../decouverte.js';

// Couleurs des catégories, des idées et des hôtels : définies dans data/voyage.json.
const COUL_FAIT = '#5B6676';
const COUL_ROUTE = '#BFD9FF'; // trajets : neutre, pour ne pas se confondre avec une catégorie

let S = null;

export default {
  mount(root, app) {
    S = { app, root, jour: null, cats: new Set(app.voyage.categories.map((c) => c.id)), idees: true, hotels: true, q: '' };
    root.classList.add('map-view');
    S.mapEl = h('div', { class: 'map' });
    root.append(S.mapEl, overlay());
    loadMap();
    app.on('etat', () => S.map?.loaded() && refresh());
  app.on('trace', () => S.map?.loaded() && majBrouillard());
  app.on('reglages', (k) => { if ((k === 'decouverte' || k === 'brouillard') && S.map?.loaded()) majBrouillard(); });
  },
  onShow() {
    S.visible = true;
    requestAnimationFrame(() => S.map?.resize());
    startAnim();
  },
  onHide() { S.visible = false; stopAnim(); },
};

// ---------------------------------------------------------------- chargement
function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.maplibregl) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.append(s);
  });
}

async function loadMap() {
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = 'vendor/maplibre/maplibre-gl.css';
  document.head.append(css);
  try { await loadScript('vendor/maplibre/maplibre-gl.js'); } catch { S.mapEl.append(h('div', { class: 'map-error' }, 'Carte indisponible')); return; }
  const base = new URL('./', location.href).href;
  const map = new maplibregl.Map({
    container: S.mapEl,
    style: mapStyle(base),
    center: [113, 31], zoom: 3.2,
    maxZoom: 18, minZoom: 1.5,
    attributionControl: false,
    pixelRatio: Math.min(2, window.devicePixelRatio || 1), // économie de batterie
    localIdeographFontFamily: '"PingFang SC", "Hiragino Sans GB", sans-serif',
    fadeDuration: 150,
  });
  S.map = map;
  S.app.map = map; // pratique pour déboguer
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '© OpenStreetMap · Protomaps' }), 'top-right');
  map.on('load', () => {
    addAppLayers();
    refresh();
    majBrouillard();
    vueInitiale();
    startAnim();
  });
  map.on('error', (e) => { if (!/404|Failed to fetch|NetworkError/.test(String(e?.error?.message))) console.warn(e?.error); });
}

// ---------------------------------------------------------------- calques de l'app
function addAppLayers() {
  const m = S.map, empty = { type: 'FeatureCollection', features: [] };
  for (const id of ['routes', 'route-labels', 'vols', 'aeroports', 'villes', 'lieux', 'moi', 'brouillard']) m.addSource(id, { type: 'geojson', data: empty });
  // Carte à découvrir : voile sombre, visible à partir du zoom ville, sous les repères
  m.addLayer({ id: 'brouillard', type: 'fill', source: 'brouillard', layout: { visibility: 'none' },
    paint: { 'fill-color': '#03050c', 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 11.5, 0.62, 15, 0.7] } });
  const FONT = ['Noto Sans Medium'];

  m.addLayer({ id: 'villes-ring', type: 'circle', source: 'villes', maxzoom: 10,
    paint: { 'circle-radius': 7, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#3DF5FF', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.8 } });
  m.addLayer({ id: 'villes-label', type: 'symbol', source: 'villes', maxzoom: 9,
    layout: { 'text-field': ['format', ['get', 'nom'], {}, '\n', {}, ['get', 'zh'], { 'font-scale': 0.8 }], 'text-font': FONT, 'text-size': 13, 'text-offset': [0, 1.4], 'text-anchor': 'top' },
    paint: { 'text-color': '#bfefff', 'text-halo-color': 'rgba(61,245,255,.25)', 'text-halo-width': 2, 'text-halo-blur': 2 } });

  m.addLayer({ id: 'routes-glow', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'couleur'], 'line-width': ['case', ['get', 'actif'], 10, 6], 'line-blur': 6, 'line-opacity': ['case', ['get', 'actif'], 0.45, 0.15] } });
  m.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'couleur'], 'line-width': ['case', ['get', 'actif'], 2.5, 1.4], 'line-opacity': ['case', ['get', 'actif'], 1, 0.5], 'line-dasharray': [2, 1.2] } });

  m.addLayer({ id: 'vols-glow', type: 'line', source: 'vols', layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#3DF5FF', 'line-width': 7, 'line-blur': 6, 'line-opacity': 0.35 } });
  m.addLayer({ id: 'vols-base', type: 'line', source: 'vols', paint: { 'line-color': '#3DF5FF', 'line-width': 1, 'line-opacity': 0.35 } });
  m.addLayer({ id: 'vols-dash', type: 'line', source: 'vols', paint: { 'line-color': '#c8fbff', 'line-width': 2.2, 'line-dasharray': [0, 4, 3] } });
  m.addLayer({ id: 'aeroports', type: 'circle', source: 'aeroports',
    paint: { 'circle-radius': 4, 'circle-color': '#02050c', 'circle-stroke-color': '#3DF5FF', 'circle-stroke-width': 2 } });
  m.addLayer({ id: 'aeroports-label', type: 'symbol', source: 'aeroports', maxzoom: 11,
    layout: { 'text-field': ['get', 'iata'], 'text-font': FONT, 'text-size': 11, 'text-offset': [0, -1.1], 'text-letter-spacing': 0.15 },
    paint: { 'text-color': '#3DF5FF', 'text-halo-color': '#02050c', 'text-halo-width': 1.5 } });

  // Halo lumineux (glow) puis point : catégorie = remplissage ; idée = blanc lumineux cerclé de la couleur de sa catégorie
  m.addLayer({ id: 'lieux-glow', type: 'circle', source: 'lieux', filter: ['!', ['get', 'fait']],
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 10, 15, 20], 'circle-color': ['get', 'glow'], 'circle-blur': 1, 'circle-opacity': 0.6 } });
  m.addLayer({ id: 'lieux', type: 'circle', source: 'lieux',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['case', ['get', 'hotel'], 5, 4.5], 15, ['case', ['get', 'hotel'], 9, 8]],
      'circle-color': ['case', ['get', 'fait'], COUL_FAIT, ['get', 'fill']],
      'circle-stroke-color': ['case', ['get', 'fait'], '#8b95a5', ['get', 'stroke']],
      'circle-stroke-width': ['case', ['get', 'creux'], 3, ['get', 'hotel'], 3, 1.5],
      'circle-opacity': ['case', ['get', 'fait'], 0.7, 1],
    } });
  m.addLayer({ id: 'lieux-label', type: 'symbol', source: 'lieux', minzoom: 12,
    layout: { 'text-field': ['get', 'nom'], 'text-font': FONT, 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true },
    paint: { 'text-color': ['case', ['get', 'fait'], '#8b95a5', '#e8fbff'], 'text-halo-color': '#02050c', 'text-halo-width': 1.6 } });
  m.addLayer({ id: 'route-labels', type: 'symbol', source: 'route-labels', minzoom: 12,
    layout: { 'text-field': ['get', 'label'], 'text-font': FONT, 'text-size': 11, 'text-allow-overlap': false },
    paint: { 'text-color': ['get', 'couleur'], 'text-halo-color': '#02050c', 'text-halo-width': 2 } });
  m.addLayer({ id: 'moi-halo', type: 'circle', source: 'moi', paint: { 'circle-radius': 18, 'circle-color': '#0A84FF', 'circle-opacity': 0.2 } });
  m.addLayer({ id: 'moi', type: 'circle', source: 'moi', paint: { 'circle-radius': 7, 'circle-color': '#0A84FF', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
  // zone de toucher plus large que le repère
  m.addLayer({ id: 'lieux-hit', type: 'circle', source: 'lieux', paint: { 'circle-radius': 20, 'circle-color': '#000', 'circle-opacity': 0 } });

  m.on('click', 'lieux-hit', (e) => {
    const f = e.features?.[0];
    if (f) openFiche(S.app, f.properties.id);
  });
}

// ---------------------------------------------------------------- données
const pt = (o) => [o.lng, o.lat];
const FC = (features) => ({ type: 'FeatureCollection', features });
const F = (geometry, properties) => ({ type: 'Feature', geometry, properties });

function lieuxVisibles() {
  const { app } = S, v = app.voyage, out = [];
  const jourItems = S.jour ? new Set(v.itemsForDate(S.jour, app.etat).map((a) => a.id)) : null;
  const q = S.q.trim().toLowerCase();
  const match = (a) => !q || [a.nom, a.nomZh, a.adresseZh, a.notes, v.cat(a.categorie).nom].some((x) => x && x.toLowerCase().includes(q));
  for (const a of [...v.activites, ...v.idees]) {
    if (a.lat == null) continue;
    const plan = v.planOf(a, app.etat);
    const idee = a._type === 'idee' && !plan.date;
    if (jourItems && !jourItems.has(a.id)) continue;
    if (idee ? !S.idees : !S.cats.has(a.categorie)) continue;
    if (!match(a)) continue;
    out.push({ a, idee, fait: !!app.etat.get(a.id)?.fait });
  }
  if (S.hotels) for (const x of v.hotels) {
    if (S.jour && !(x.arrivee <= S.jour && S.jour <= x.depart)) continue;
    if (!match(x)) continue;
    out.push({ a: x, hotel: true });
  }
  return out;
}

function refresh() {
  const m = S.map, { app } = S, v = app.voyage;
  if (!m?.getSource('lieux')) return;
  const lieux = lieuxVisibles();
  m.getSource('lieux').setData(FC(lieux.map(({ a, idee, fait, hotel }) => {
    const c = hotel ? v.couleurHotels : v.cat(a.categorie).couleur;
    return F({ type: 'Point', coordinates: pt(a) }, {
      id: a.id, nom: a.nom, hotel: !!hotel, creux: !!idee, fait: !!fait,
      fill: idee ? v.couleurIdees : c,
      stroke: idee ? c : hotel ? '#3DF5FF' : '#02050c',
      glow: idee ? v.couleurIdees : c,
    });
  })));

  // Trajets de chaque journée, dans l'ordre des étapes, avec le temps estimé
  const routes = [], labels = [];
  v.days.forEach((d, i) => {
    if (S.jour && S.jour !== d) return;
    const couleur = COUL_ROUTE;
    const actif = !!S.jour;
    let prev = null;
    const hotelVeille = v.hotelForNight(v.days[i - 1] || '');
    if (hotelVeille) prev = pt(hotelVeille);
    for (const it of programme(v, app.etat, d).timed) {
      if (it.in && prev && it.kind !== 'vol') {
        const to = [it.in.lng, it.in.lat];
        routes.push(F({ type: 'LineString', coordinates: [prev, to] }, { couleur, actif, jour: d }));
        if (it.trajet) labels.push(F({ type: 'Point', coordinates: [(prev[0] + to[0]) / 2, (prev[1] + to[1]) / 2] }, { couleur, label: `${it.trajet.mode === 'pied' ? 'à pied' : 'taxi'} ${fmtDuree(it.trajet.min)}` }));
      }
      if (it.out) prev = [it.out.lng, it.out.lat];
    }
  });
  m.getSource('routes').setData(FC(routes));
  m.getSource('route-labels').setData(FC(labels));

  // Vols : arcs (grands cercles) entre les aéroports
  const vols = S.jour ? v.volsForDate(S.jour) : v.vols;
  m.getSource('vols').setData(FC(vols.map((f) => F({ type: 'LineString', coordinates: arc(pt(f.de), pt(f.vers)) }, { id: f.id }))));
  const aer = new Map();
  for (const f of vols) for (const a of [f.de, f.vers]) aer.set(a.iata, F({ type: 'Point', coordinates: pt(a) }, { iata: a.iata }));
  m.getSource('aeroports').setData(FC([...aer.values()]));
  m.getSource('villes').setData(FC([...v.villes.values()].map((c) => F({ type: 'Point', coordinates: pt(c) }, { nom: c.nom, zh: c.nomZh || '' }))));

  S.dayBtn.textContent = S.jour ? `📅 J${v.dayNumber(S.jour)} · ${fmtJour(S.jour)}` : '📅 Tous les jours';
  renderResults(lieux);
  drawLegend();
}

/** Arc de grand cercle entre deux points [lng, lat]. */
function arc(a, b, n = 64) {
  const r = Math.PI / 180;
  const [l1, p1, l2, p2] = [a[0] * r, a[1] * r, b[0] * r, b[1] * r];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-6) return [a, b];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const zz = A * Math.sin(p1) + B * Math.sin(p2);
    out.push([Math.atan2(y, x) / r, Math.atan2(zz, Math.sqrt(x * x + y * y)) / r]);
  }
  return out;
}

// ---------------------------------------------------------------- vues
function boundsOf(points) {
  const b = new maplibregl.LngLatBounds();
  for (const p of points) b.extend(p);
  return b;
}
function fit(points, maxZoom = 14) {
  if (!points.length) return;
  const pad = { top: 150, bottom: 140, left: 40, right: 40 };
  if (points.length === 1) S.map.flyTo({ center: points[0], zoom: Math.min(maxZoom, 14) });
  else S.map.fitBounds(boundsOf(points), { padding: pad, maxZoom, duration: 900 });
}
function vueInitiale() {
  const v = S.app.voyage, ph = v.phase(S.app.now());
  if (ph.type === 'pendant') {
    const ville = v.villeForDate(ph.date);
    if (ville) { S.map.jumpTo({ center: pt(ville), zoom: 12 }); return; }
  }
  if (v.vols.length) { fit(v.vols.flatMap((f) => [pt(f.de), pt(f.vers)]), 4); return; }
  fit([...v.villes.values()].map(pt), 5);
}
function allerVille(c) { S.map.flyTo({ center: pt(c), zoom: 11.5, duration: 1400, essential: true }); }

// ---------------------------------------------------------------- animation des vols (seulement onglet visible)
const DASH = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
function startAnim() {
  stopAnim();
  if (!S?.visible || !S.map?.getLayer('vols-dash') || !S.app.voyage.vols.length) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let i = 0;
  S.anim = setInterval(() => { if (!document.hidden) S.map.setPaintProperty('vols-dash', 'line-dasharray', DASH[i = (i + 1) % DASH.length]); }, 90);
}
function stopAnim() { clearInterval(S?.anim); }

// ---------------------------------------------------------------- interface par-dessus la carte
function overlay() {
  const { app } = S, v = app.voyage;
  const input = h('input', { type: 'search', class: 'map-search-input', placeholder: 'Rechercher un lieu', enterkeyhint: 'search', autocomplete: 'off' });
  input.addEventListener('input', () => { S.q = input.value; refresh(); });
  input.addEventListener('focus', () => S.root.classList.add('searching'));
  input.addEventListener('blur', () => setTimeout(() => S.root.classList.remove('searching'), 150));
  S.results = h('div', { class: 'map-results' });

  S.dayBtn = h('button', { class: 'chip-btn press', onclick: choisirJour }, '📅 Tous les jours');
  const chips = h('div', { class: 'chip-row' }, S.dayBtn);
  S.legend = h('div', { class: 'legend' });

  const top = h('div', { class: 'map-top' },
    h('div', { class: 'map-search' },
      h('span', { class: 'map-search-ic', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>' }),
      input,
      h('button', { class: 'map-dl press', 'aria-label': 'Préparer le hors-ligne', onclick: () => ouvrirHorsLigne(app) },
        h('span', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>' }))),
    chips, S.results);

  const villes = h('div', { class: 'map-bottom-left' }, S.legend,
    h('div', { class: 'map-cities' }, [...v.villes.values()].map((c) => h('button', { class: 'glass-pill press', onclick: () => allerVille(c) }, c.nom))));
  drawLegend();
  S.fogBtn = h('button', { class: 'glass-round press fog-btn', 'aria-label': 'Afficher ou masquer le brouillard', onclick: () => { app.setReglage('brouillard', app.reglages.brouillard === false); toast(app.reglages.brouillard === false ? 'Brouillard masqué' : 'Brouillard affiché'); } }, '🌫️');
  const side = h('div', { class: 'map-side' }, S.fogBtn,
    h('button', { class: 'glass-round press', 'aria-label': 'Ma position', onclick: localiser, html: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5 3.8 10.4c-.8.3-.7 1.4.1 1.6l6.6 1.5 1.5 6.6c.2.8 1.3.9 1.6.1L20.5 3.5z"/></svg>' }),
    h('button', { class: 'glass-round press', 'aria-label': 'Vue d’ensemble', onclick: () => { S.map?.easeTo({ bearing: 0, pitch: 0 }); vueEnsemble(); }, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.3 3.8 5.2 3.8 8.5s-1.3 6.2-3.8 8.5c-2.5-2.3-3.8-5.2-3.8-8.5s1.3-6.2 3.8-8.5z"/></svg>' }));
  return h('div', { class: 'map-ui' }, top, side, villes);
}

/** Brouillard : affiché si la carte à découvrir est activée et que le voile n'est pas masqué. */
function majBrouillard() {
  const m = S.map, app = S.app;
  if (!m?.getSource('brouillard')) return;
  const on = !!app.reglages.decouverte && app.reglages.brouillard !== false;
  m.setLayoutProperty('brouillard', 'visibility', on ? 'visible' : 'none');
  if (on) m.getSource('brouillard').setData(brouillardGeoJSON(app.voyage));
  S.fogBtn?.classList.toggle('on', on);
  if (S.fogBtn) S.fogBtn.style.display = app.reglages.decouverte ? '' : 'none';
}

/** Légende repliable = filtre : toucher une couleur affiche ou masque ses points. */
function drawLegend() {
  if (!S.legend) return;
  const v = S.app.voyage;
  const n = new Map();
  for (const a of [...v.activites, ...v.idees]) {
    if (a.lat == null) continue;
    const idee = a._type === 'idee' && !v.planOf(a, S.app.etat).date;
    const k = idee ? 'idees' : a.categorie;
    n.set(k, (n.get(k) || 0) + 1);
  }
  n.set('hotels', v.hotels.length);
  const rows = [
    ...v.categories.map((c) => ({ k: c.id, nom: `${c.emoji} ${c.nom}`, fill: c.couleur, on: S.cats.has(c.id), set: (x) => (x ? S.cats.add(c.id) : S.cats.delete(c.id)) })),
    { k: 'idees', nom: '💡 Idées en vrac', fill: v.couleurIdees, ring: '#8b95a5', on: S.idees, set: (x) => { S.idees = x; } },
    { k: 'hotels', nom: '🛏️ Hôtels', fill: v.couleurHotels, ring: '#3DF5FF', on: S.hotels, set: (x) => { S.hotels = x; } },
  ];
  const dot = (r) => h('span', { class: 'lg-dot', style: { '--c': r.fill, '--r': r.ring || r.fill } });
  const head = h('button', { class: 'legend-head press', onclick: () => { S.legendOpen = !S.legendOpen; drawLegend(); } },
    h('span', { class: 'lg-dots' }, rows.slice(0, v.categories.length).map(dot)),
    h('span', null, 'Légende'),
    h('span', { class: 'lg-chev' + (S.legendOpen ? ' open' : '') }, '▾'));
  const off = rows.filter((r) => !r.on).length;
  S.legend.classList.toggle('open', !!S.legendOpen);
  S.legend.replaceChildren(head, S.legendOpen ? h('div', { class: 'legend-list' },
    rows.map((r) => h('button', { class: 'legend-row press' + (r.on ? '' : ' off'), onclick: () => { r.set(!r.on); refresh(); } },
      dot(r), h('span', { class: 'grow' }, r.nom), h('span', { class: 'lg-n' }, n.get(r.k) || 0))),
    off ? h('button', { class: 'legend-row press lg-all', onclick: () => { for (const r of rows) r.set(true); refresh(); } }, 'Tout afficher') : null) : '');
}

function vueEnsemble() {
  const v = S.app.voyage;
  const pts = [...v.villes.values()].map(pt).concat(v.vols.flatMap((f) => [pt(f.de), pt(f.vers)]));
  fit(pts, 5);
}

function renderResults(lieux) {
  if (!S.q.trim()) { S.results.replaceChildren(); return; }
  const v = S.app.voyage;
  S.results.replaceChildren(...(lieux.length ? lieux.slice(0, 8).map(({ a, hotel, idee }) => h('button', {
    class: 'row press', onmousedown: (e) => e.preventDefault(),
    onclick: () => { document.activeElement?.blur(); S.map.flyTo({ center: pt(a), zoom: 15, duration: 1000 }); openFiche(S.app, a.id); },
  }, h('div', { class: 'emoji' }, hotel ? '🛏️' : idee ? '💡' : v.cat(a.categorie).emoji),
  h('div', { class: 'grow' }, h('div', { class: 'title' }, a.nom), h('div', { class: 'sub zh' }, a.nomZh || '')))) : [h('div', { class: 'row muted' }, 'Aucun lieu trouvé')]));
}

function choisirJour() {
  const v = S.app.voyage;
  let s;
  const pick = (d) => {
    S.jour = d; refresh(); s.close();
    if (!d) return vueEnsemble();
    const items = v.itemsForDate(d, S.app.etat).filter((a) => a.lat != null).map(pt);
    const hot = v.hotelForNight(d);
    if (hot) items.push(pt(hot));
    if (items.length) fit(items, 15); else { const c = v.villeForDate(d); if (c) allerVille(c); }
  };
  const villeIdx = [...v.villes.keys()];
  s = sheet({
    title: 'Afficher un jour',
    content: h('div', { class: 'stack' },
      h('button', { class: 'btn secondary block press', onclick: () => pick(null) }, 'Tous les jours'),
      h('div', { class: 'daygrid' }, v.days.map((d) => {
        const c = v.villeForDate(d);
        return h('button', {
          class: 'daychip press' + (d === S.jour ? ' on' : ''),
          style: { '--c': c ? CITY_COLORS[villeIdx.indexOf(c.id) % CITY_COLORS.length] : 'var(--label-3)' },
          onclick: () => pick(d),
        }, h('span', { class: 'dc-j' }, `J${v.dayNumber(d)}`), h('span', { class: 'dc-n' }, d.slice(8).replace(/^0/, '')), h('span', { class: 'dc-m' }, fmtJour(d).split(' ').at(-1)));
      }))),
  });
}

function localiser() {
  if (!navigator.geolocation) return toast('Localisation indisponible');
  toast('Recherche de ta position…');
  navigator.geolocation.getCurrentPosition((p) => {
    const c = [p.coords.longitude, p.coords.latitude];
    S.map.getSource('moi').setData(FC([F({ type: 'Point', coordinates: c }, {})]));
    S.map.flyTo({ center: c, zoom: Math.max(S.map.getZoom(), 14), duration: 1000 });
  }, () => toast('Position refusée ou introuvable'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

// ---------------------------------------------------------------- hors-ligne
export async function ouvrirHorsLigne(app) {
  const status = h('div', { class: 'muted' }, 'Calcul…');
  const bar = h('div', { class: 'progress' }, h('span'));
  const btn = h('button', { class: 'btn block press' }, 'Préparer le hors-ligne');
  const maj = async () => {
    try {
      const e = await hl.etat();
      const pct = Math.round((e.n / e.total) * 100);
      bar.firstChild.style.width = pct + '%';
      status.textContent = e.n >= e.total
        ? `✓ Cartes prêtes hors ligne (${e.total} tuiles, ${Math.round(e.octets / 1e6)} Mo).`
        : `${e.n} / ${e.total} tuiles sur le téléphone · environ ${Math.round(e.octets / 1e6)} Mo à télécharger en tout.`;
      btn.textContent = e.n >= e.total ? 'Vérifier / compléter' : 'Préparer le hors-ligne';
    } catch { status.textContent = 'Impossible de lire la liste des cartes (pas de réseau ?).'; }
  };
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Téléchargement…';
    try {
      const r = await hl.preparer((d, t) => { bar.firstChild.style.width = Math.round((d / t) * 100) + '%'; status.textContent = `Téléchargement : ${d} / ${t}`; });
      await app.setReglage('horsligne', { le: new Date().toISOString(), total: r.total, erreurs: r.errors });
      toast(r.errors ? `Terminé avec ${r.errors} erreur(s) : relance pour compléter` : 'Tout est prêt hors ligne ✓');
    } catch { toast('Échec : vérifie la connexion'); }
    btn.disabled = false; maj();
  });
  sheet({
    title: 'Hors ligne',
    content: h('div', { class: 'stack' },
      h('div', { class: 'card' },
        h('div', { class: 'card-label' }, 'Fonds de carte'),
        h('div', null, 'Chongqing, Shanghai et Chengdu (pandas) en détail, jusqu’au niveau des rues ; la Chine de l’Est et le monde à petite échelle.'),
        h('div', { style: { marginTop: '14px' } }, bar), h('div', { class: 'small', style: { marginTop: '8px' } }, status)),
      btn,
      h('div', { class: 'muted small', style: { padding: '0 4px' } }, 'À faire en Wi-Fi avant le départ. L’app elle-même fonctionne déjà hors ligne après la première ouverture. Données © OpenStreetMap, tuiles Protomaps.')),
  });
  maj();
}
