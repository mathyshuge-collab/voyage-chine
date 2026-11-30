// Vérifie data/voyage.json : syntaxe JSON, champs obligatoires, identifiants uniques,
// dates, heures, fuseaux et coordonnées. Usage : node scripts/check-data.mjs
import fs from 'node:fs';

const file = new URL('../data/voyage.json', import.meta.url);
let d;
try {
  d = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
  console.error('✗ JSON invalide : ' + e.message);
  process.exit(1);
}

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where} : ${msg}`);
const warn = (where, msg) => warnings.push(`${where} : ${msg}`);

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const LOCAL = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const str = (x) => typeof x === 'string' && x.trim() !== '';
const validTz = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
const inChina = (lat, lng) => lat > 18 && lat < 54 && lng > 73 && lng < 135;

function zonedMs(local, tz) {
  const [date, time] = local.split('T');
  const [y, m, dd] = date.split('-').map(Number);
  const [hh, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, dd, hh, mi);
  const off = (t) => {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(t));
    const g = (k) => +p.find((x) => x.type === k).value;
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - Math.floor(t / 60000) * 60000;
  };
  let t = guess - off(guess);
  return guess - off(t);
}

// --- voyage
const v = d.voyage || {};
if (!YMD.test(v.debut || '')) err('voyage.debut', 'date AAAA-MM-JJ attendue');
if (!YMD.test(v.fin || '')) err('voyage.fin', 'date AAAA-MM-JJ attendue');
const inTrip = (x) => x >= v.debut && x <= v.fin;

// --- catégories
const cats = new Set();
for (const [i, c] of (d.categories || []).entries()) {
  const w = `categories[${i}]`;
  if (!str(c.id)) err(w, 'id manquant');
  if (!str(c.nom)) err(w, 'nom manquant');
  if (!/^#[0-9A-Fa-f]{6}$/.test(c.couleur || '')) err(w, 'couleur #RRGGBB attendue');
  cats.add(c.id);
}

// --- villes
const villes = new Set();
for (const [i, c] of (d.villes || []).entries()) {
  const w = `villes[${i}] ${c.id || ''}`;
  if (!str(c.id)) err(w, 'id manquant');
  if (!str(c.nom)) err(w, 'nom manquant');
  if (!isNum(c.lat) || !isNum(c.lng)) err(w, 'lat/lng numériques attendus');
  if (!validTz(c.fuseau)) err(w, 'fuseau horaire invalide');
  villes.add(c.id);
}

// --- identifiants
const ids = new Map();
function checkId(item, prefix, w) {
  if (!str(item.id)) return err(w, 'id manquant');
  const prefixes = [].concat(prefix);
  if (!prefixes.some((p) => item.id.startsWith(p))) err(w, `l'id doit commencer par « ${prefixes.join(' » ou « ')} »`);
  if (!/^[a-z0-9-]+$/.test(item.id)) err(w, 'id : minuscules, chiffres et tirets uniquement');
  if (ids.has(item.id)) err(w, `id « ${item.id} » déjà utilisé (${ids.get(item.id)})`);
  ids.set(item.id, w);
}

// --- vols
for (const [i, f] of (d.vols || []).entries()) {
  const w = `vols[${i}] ${f.id || ''}`;
  checkId(f, 'vol-', w);
  if (!str(f.numero)) err(w, 'numero manquant');
  if (!str(f.compagnie)) err(w, 'compagnie manquante');
  for (const k of ['de', 'vers']) {
    const a = f[k] || {};
    if (!/^[A-Z]{3}$/.test(a.iata || '')) err(w, `${k}.iata : code de 3 lettres attendu`);
    if (!str(a.ville)) err(w, `${k}.ville manquante`);
    if (!validTz(a.fuseau)) err(w, `${k}.fuseau invalide`);
    if (!isNum(a.lat) || !isNum(a.lng)) err(w, `${k}.lat/lng numériques attendus`);
  }
  if (!LOCAL.test(f.depart || '')) err(w, 'depart : AAAA-MM-JJTHH:MM (heure locale de départ) attendu');
  if (!LOCAL.test(f.arrivee || '')) err(w, 'arrivee : AAAA-MM-JJTHH:MM (heure locale d’arrivée) attendu');
  if (LOCAL.test(f.depart || '') && LOCAL.test(f.arrivee || '') && validTz(f.de?.fuseau) && validTz(f.vers?.fuseau)) {
    const dur = (zonedMs(f.arrivee, f.vers.fuseau) - zonedMs(f.depart, f.de.fuseau)) / 60000;
    if (dur <= 0) err(w, 'l’arrivée est avant le départ (vérifier les heures locales)');
    else if (dur > 30 * 60) warn(w, `durée de vol étrange : ${Math.round(dur / 60)} h`);
  }
}

// --- hôtels
for (const [i, h] of (d.hotels || []).entries()) {
  const w = `hotels[${i}] ${h.id || ''}`;
  checkId(h, 'hot-', w);
  for (const k of ['nom', 'nomZh', 'adresseZh']) if (!str(h[k])) err(w, `${k} manquant`);
  if (!villes.has(h.ville)) err(w, `ville « ${h.ville} » inconnue (voir villes)`);
  if (!isNum(h.lat) || !isNum(h.lng)) err(w, 'lat/lng numériques attendus');
  else if (!inChina(h.lat, h.lng)) warn(w, 'coordonnées hors de Chine ?');
  if (!YMD.test(h.arrivee || '') || !YMD.test(h.depart || '')) err(w, 'arrivee/depart : AAAA-MM-JJ attendu');
  else if (h.arrivee >= h.depart) err(w, 'depart doit être après arrivee');
}

// --- activités et idées
function checkPlace(a, w, avecDate) {
  for (const k of ['nom', 'nomZh', 'adresseZh']) if (!str(a[k])) (k === 'nom' ? err : warn)(w, `${k} manquant`);
  if (!cats.has(a.categorie)) err(w, `catégorie « ${a.categorie} » inconnue (${[...cats].join(', ')})`);
  if (!villes.has(a.ville)) err(w, `ville « ${a.ville} » inconnue`);
  if (!isNum(a.lat) || !isNum(a.lng)) warn(w, 'pas de coordonnées : n’apparaîtra pas sur la carte');
  else if (!inChina(a.lat, a.lng)) warn(w, 'coordonnées hors de Chine ?');
  if (a.duree != null && !isNum(a.duree)) err(w, 'duree : nombre de minutes attendu');
  if (a.heure != null && a.heure !== '' && !HM.test(a.heure)) err(w, 'heure : HH:MM attendu');
  if (avecDate) {
    if (!YMD.test(a.date || '')) err(w, 'date AAAA-MM-JJ obligatoire pour une activité (sinon la mettre dans idees)');
    else if (!inTrip(a.date)) err(w, `date ${a.date} hors du voyage`);
  } else if (a.date) warn(w, 'une idée ne devrait pas avoir de date (la déplacer dans activites)');
}
for (const [i, a] of (d.activites || []).entries()) {
  const w = `activites[${i}] ${a.id || ''}`;
  checkId(a, ['act-', 'idee-'], w); // une idée planifiée garde son id idee-…
  checkPlace(a, w, true);
}
for (const [i, a] of (d.idees || []).entries()) {
  const w = `idees[${i}] ${a.id || ''}`;
  checkId(a, 'idee-', w);
  checkPlace(a, w, false);
}

// --- rappels (ex. départ pour l'aéroport)
for (const [i, r] of (d.rappels || []).entries()) {
  const w = `rappels[${i}] ${r.id || ''}`;
  checkId(r, 'rap-', w);
  if (!YMD.test(r.date || '') || !inTrip(r.date)) err(w, 'date AAAA-MM-JJ du voyage attendue');
  if (!HM.test(r.heure || '')) err(w, 'heure HH:MM attendue');
  if (!str(r.texte)) err(w, 'texte manquant');
  if (r.lie && !ids.has(r.lie)) err(w, `lie : id « ${r.lie} » inconnu`);
}
// --- notes par jour
for (const k of Object.keys(d.jours || {})) if (!YMD.test(k) || !inTrip(k)) err(`jours.${k}`, 'date du voyage AAAA-MM-JJ attendue');
// --- statut des vols
for (const f of d.vols || []) if (f.statut && f.statut !== 'a-reserver') err(`vols ${f.id}`, 'statut : seule valeur possible « a-reserver »');
// --- chaque élément a une catégorie avec une couleur
for (const a of [...(d.activites || []), ...(d.idees || [])]) if (!(d.categories || []).find((c) => c.id === a.categorie)?.couleur) err(a.id, 'catégorie sans couleur');

for (const w of warnings) console.warn('! ' + w);
if (errors.length) {
  for (const e of errors) console.error('✗ ' + e);
  console.error(`\n${errors.length} erreur(s). Corriger avant de publier.`);
  process.exit(1);
}
const n = (k) => (d[k] || []).length;
const ex = [...ids.keys()].filter((id) => [...(d.vols || []), ...(d.hotels || []), ...(d.activites || []), ...(d.idees || [])].find((x) => x.id === id)?.exemple).length;
console.log(`✓ voyage.json valide : ${n('vols')} vols, ${n('hotels')} hôtels, ${n('activites')} activités, ${n('idees')} idées${ex ? ` (dont ${ex} exemples)` : ''}.`);
