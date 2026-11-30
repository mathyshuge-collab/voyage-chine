// Télécharge les fonds de carte (tuiles vectorielles OpenStreetMap, build Protomaps)
// pour les zones du voyage, et les range dans tiles/{z}/{x}/{y}.pbf + tiles/index.json.
// Usage : npm i  puis  node scripts/fetch-tiles.mjs [AAAAMMJJ]
// Données © OpenStreetMap contributors (ODbL), schéma Protomaps basemap (build.protomaps.com).
import fs from 'node:fs';
import path from 'node:path';
import { PMTiles } from 'pmtiles';

// La carte utilise deux sources : « monde » (z0-4, partout) et « osm » (z5-14, zones ci-dessous).
// Au-delà du zoom 14, MapLibre agrandit les tuiles z14 : pas de trou dans une zone.
const ZONES = [
  { id: 'monde', nom: 'Monde (vols)', bbox: [-180, -85, 180, 85], z: [0, 4] },
  { id: 'chine', nom: 'Chine de l’Est', bbox: [100, 20, 125, 42], z: [5, 7] },
  { id: 'chongqing', nom: 'Chongqing', bbox: [106.3, 29.4, 106.8, 29.8], z: [8, 14] },
  { id: 'shanghai', nom: 'Shanghai', bbox: [121.2, 31.0, 121.85, 31.42], z: [8, 14] },
  { id: 'chengdu', nom: 'Chengdu (pandas)', bbox: [104.0, 30.6, 104.18, 30.77], z: [8, 14] },
];

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z); };
function tilesOf({ bbox: [w, s, e, n], z: [z0, z1] }) {
  const out = [];
  for (let z = z0; z <= z1; z++) {
    const max = 2 ** z - 1;
    for (let x = Math.max(0, lon2x(w, z)); x <= Math.min(max, lon2x(e, z)); x++)
      for (let y = Math.max(0, lat2y(n, z)); y <= Math.min(max, lat2y(s, z)); y++) out.push([z, x, y]);
  }
  return out;
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const outDir = path.join(root, 'tiles');
let build = process.argv[2];
if (!build) {
  const list = await (await fetch('https://build-metadata.protomaps.dev/builds.json')).json();
  build = list.at(-2).key.replace('.pmtiles', ''); // avant-dernier : build complet et stable
}
const url = `https://build.protomaps.com/${build}.pmtiles`;
console.log('Source :', url);
const pm = new PMTiles(url);
const header = await pm.getHeader();
console.log('Zoom source :', header.minZoom, '→', header.maxZoom);

const index = { source: url, attribution: '© OpenStreetMap contributors · Protomaps', genere: new Date().toISOString(), zones: [] };
const seen = new Set();
let total = 0, bytes = 0;
for (const zone of ZONES) {
  const tiles = tilesOf(zone).filter(([z, x, y]) => !seen.has(`${z}/${x}/${y}`));
  const present = [];
  let i = 0, zb = 0;
  async function worker() {
    while (i < tiles.length) {
      const [z, x, y] = tiles[i++];
      const key = `${z}/${x}/${y}`;
      seen.add(key);
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const r = await pm.getZxy(z, x, y);
          if (r?.data?.byteLength) {
            const f = path.join(outDir, String(z), String(x), `${y}.pbf`);
            fs.mkdirSync(path.dirname(f), { recursive: true });
            fs.writeFileSync(f, Buffer.from(r.data));
            present.push(key); zb += r.data.byteLength;
          }
          break;
        } catch (e) {
          if (attempt === 3) throw e;
          await new Promise((res) => setTimeout(res, 1000 * (attempt + 1)));
        }
      }
    }
  }
  await Promise.all(Array.from({ length: 24 }, worker));
  present.sort();
  index.zones.push({ id: zone.id, nom: zone.nom, bbox: zone.bbox, z: zone.z, octets: zb, tuiles: present });
  total += present.length; bytes += zb;
  console.log(`${zone.nom.padEnd(18)} ${String(present.length).padStart(5)} tuiles  ${(zb / 1e6).toFixed(1)} Mo`);
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index));
console.log(`Total : ${total} tuiles, ${(bytes / 1e6).toFixed(1)} Mo`);
