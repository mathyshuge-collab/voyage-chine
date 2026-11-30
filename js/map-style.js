// Style de carte « écran de contrôle » : fond nuit, côtes et grands axes cyan lumineux.
// Deux sources locales : « monde » (z0-4, partout) dessous, « osm » (z5-14, zones du voyage) dessus.
// Schéma des tuiles : Protomaps basemap v4 (couches earth, water, landuse, roads, buildings, places…).

const C = {
  bg: '#02050c', earth: '#050b16', water: '#010309', waterEdge: 'rgba(61,245,255,.28)',
  park: '#061814', building: '#0a1424', buildingEdge: 'rgba(61,245,255,.16)',
  path: '#0d1d30', minor: '#0f2238', major: '#174068', highway: '#22b8d8', rail: 'rgba(190,120,255,.6)',
  label: '#9fd4ec', label2: '#5f8fab', halo: '#02050c',
};
const NAME = ['coalesce', ['get', 'name:fr'], ['get', 'name:en'], ['get', 'name']];
// Nom latin + nom chinois en dessous quand ils diffèrent
const NAME2 = ['case',
  ['all', ['has', 'name'], ['has', 'name:en'], ['!=', ['get', 'name:en'], ['get', 'name']]],
  ['format', ['coalesce', ['get', 'name:fr'], ['get', 'name:en']], {}, '\n', {}, ['get', 'name'], { 'font-scale': 0.78 }],
  ['coalesce', ['get', 'name'], ['get', 'name:en'], '']];
const FONT = ['Noto Sans Regular'];
const FONT_B = ['Noto Sans Medium'];
const z = (...stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
const kind = (...k) => ['in', ['get', 'kind'], ['literal', k]];
const poly = ['==', ['geometry-type'], 'Polygon'];

export function mapStyle(base) {
  const tiles = [base + 'tiles/{z}/{x}/{y}.pbf'];
  return {
    version: 8,
    projection: { type: 'globe' },
    glyphs: base + 'vendor/fonts/{fontstack}/{range}.pbf',
    sources: {
      monde: { type: 'vector', tiles, minzoom: 0, maxzoom: 4, attribution: '© OpenStreetMap · Protomaps' },
      osm: { type: 'vector', tiles, minzoom: 5, maxzoom: 14, bounds: [100, 20, 125, 42] },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': C.bg } },
      // ----- Monde (petites échelles)
      { id: 'm-earth', type: 'fill', source: 'monde', 'source-layer': 'earth', paint: { 'fill-color': C.earth } },
      { id: 'm-water', type: 'fill', source: 'monde', 'source-layer': 'water', filter: poly, paint: { 'fill-color': C.water } },
      { id: 'm-coast', type: 'line', source: 'monde', 'source-layer': 'earth', paint: { 'line-color': 'rgba(61,245,255,.45)', 'line-width': 0.7, 'line-blur': 0.4 } },
      { id: 'm-border', type: 'line', source: 'monde', 'source-layer': 'boundaries', filter: kind('country'), paint: { 'line-color': 'rgba(61,245,255,.22)', 'line-width': 0.6, 'line-dasharray': [3, 2] } },
      { id: 'm-country', type: 'symbol', source: 'monde', 'source-layer': 'places', filter: kind('country'), maxzoom: 5,
        layout: { 'text-field': NAME, 'text-font': FONT_B, 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': 0.25 },
        paint: { 'text-color': 'rgba(159,212,236,.55)', 'text-halo-color': C.halo, 'text-halo-width': 1 } },

      // ----- Détail (zones du voyage)
      { id: 'earth', type: 'fill', source: 'osm', 'source-layer': 'earth', paint: { 'fill-color': C.earth } },
      { id: 'landcover', type: 'fill', source: 'osm', 'source-layer': 'landcover', maxzoom: 10, paint: { 'fill-color': C.park, 'fill-opacity': 0.6 } },
      { id: 'park', type: 'fill', source: 'osm', 'source-layer': 'landuse',
        filter: kind('park', 'forest', 'wood', 'nature_reserve', 'garden', 'grass', 'meadow', 'recreation_ground', 'golf_course', 'cemetery', 'protected_area', 'national_park'),
        paint: { 'fill-color': C.park } },
      { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', filter: poly, paint: { 'fill-color': C.water } },
      { id: 'water-edge', type: 'line', source: 'osm', 'source-layer': 'water', filter: poly, paint: { 'line-color': C.waterEdge, 'line-width': z(8, 0.4, 15, 1.2) } },
      { id: 'coast', type: 'line', source: 'osm', 'source-layer': 'earth', paint: { 'line-color': 'rgba(61,245,255,.4)', 'line-width': 0.8 } },
      { id: 'waterway', type: 'line', source: 'osm', 'source-layer': 'water', filter: ['==', ['geometry-type'], 'LineString'],
        paint: { 'line-color': '#0b2a40', 'line-width': z(9, 0.4, 16, 3) } },
      { id: 'buildings', type: 'fill', source: 'osm', 'source-layer': 'buildings', minzoom: 13,
        paint: { 'fill-color': C.building, 'fill-outline-color': C.buildingEdge, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 1] } },

      { id: 'road-path', type: 'line', source: 'osm', 'source-layer': 'roads', minzoom: 14, filter: kind('path'),
        paint: { 'line-color': C.path, 'line-width': 1, 'line-dasharray': [2, 1.5] } },
      { id: 'road-minor', type: 'line', source: 'osm', 'source-layer': 'roads', minzoom: 11, filter: kind('minor_road', 'other'),
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.minor, 'line-width': z(11, 0.4, 16, 5) } },
      { id: 'road-major', type: 'line', source: 'osm', 'source-layer': 'roads', minzoom: 7, filter: kind('major_road'),
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.major, 'line-width': z(7, 0.4, 16, 8) } },
      { id: 'road-hw-glow', type: 'line', source: 'osm', 'source-layer': 'roads', filter: kind('highway'),
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': 'rgba(34,184,216,.22)', 'line-width': z(5, 1, 16, 18), 'line-blur': z(5, 1, 16, 8) } },
      { id: 'road-hw', type: 'line', source: 'osm', 'source-layer': 'roads', filter: kind('highway'),
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.highway, 'line-width': z(5, 0.4, 16, 4) } },
      { id: 'rail', type: 'line', source: 'osm', 'source-layer': 'roads', minzoom: 10, filter: kind('rail'),
        paint: { 'line-color': C.rail, 'line-width': z(10, 0.6, 16, 2.4), 'line-dasharray': [4, 2] } },
      { id: 'border', type: 'line', source: 'osm', 'source-layer': 'boundaries', filter: kind('country', 'region'),
        paint: { 'line-color': 'rgba(61,245,255,.2)', 'line-width': 0.8, 'line-dasharray': [3, 2] } },

      // ----- Étiquettes
      { id: 'water-label', type: 'symbol', source: 'osm', 'source-layer': 'water', minzoom: 11, filter: ['all', ['has', 'name'], ['==', ['geometry-type'], 'LineString']],
        layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'symbol-placement': 'line' },
        paint: { 'text-color': '#2f7393', 'text-halo-color': C.halo, 'text-halo-width': 1 } },
      { id: 'road-label', type: 'symbol', source: 'osm', 'source-layer': 'roads', minzoom: 13, filter: ['all', ['has', 'name'], kind('highway', 'major_road', 'minor_road')],
        layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'symbol-placement': 'line', 'text-max-angle': 30 },
        paint: { 'text-color': C.label2, 'text-halo-color': C.halo, 'text-halo-width': 1.2 } },
      { id: 'place-small', type: 'symbol', source: 'osm', 'source-layer': 'places', minzoom: 12, filter: kind('neighbourhood', 'macrohood', 'microhood'),
        layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': 0.12, 'text-max-width': 8 },
        paint: { 'text-color': C.label2, 'text-halo-color': C.halo, 'text-halo-width': 1.2 } },
      { id: 'place', type: 'symbol', source: 'osm', 'source-layer': 'places', filter: kind('locality'),
        layout: { 'text-field': NAME2, 'text-font': FONT_B, 'text-size': z(6, 11, 12, 16), 'symbol-sort-key': ['get', 'sort_key'], 'text-max-width': 8 },
        paint: { 'text-color': C.label, 'text-halo-color': 'rgba(61,245,255,.18)', 'text-halo-width': 2, 'text-halo-blur': 2 } },
    ],
  };
}
