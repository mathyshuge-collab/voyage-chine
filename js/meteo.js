// Météo : Open-Meteo (gratuit, sans clé), prévisions à 16 jours, gardées sur le téléphone.
// Avant que les prévisions couvrent le voyage, on affiche les moyennes de saison.
import { store } from './store.js';

const MAJ_MIN = 3 * 3600e3; // pas plus d'un appel toutes les 3 h
// Moyennes de saison (°C), arrondies : décembre et janvier
const NORMALES = {
  chongqing: { 12: { tmax: 12, tmin: 7 }, 1: { tmax: 10, tmin: 6 } },
  shanghai: { 12: { tmax: 11, tmin: 4 }, 1: { tmax: 8, tmin: 2 } },
};

export function wmo(code) {
  if (code == null) return { e: '🌡️', t: '' };
  if (code === 0) return { e: '☀️', t: 'Ensoleillé' };
  if (code <= 2) return { e: '🌤️', t: 'Peu nuageux' };
  if (code === 3) return { e: '☁️', t: 'Couvert' };
  if (code <= 48) return { e: '🌫️', t: 'Brouillard' };
  if (code <= 57) return { e: '🌦️', t: 'Bruine' };
  if (code <= 67) return { e: '🌧️', t: 'Pluie' };
  if (code <= 77) return { e: '🌨️', t: 'Neige' };
  if (code <= 82) return { e: '🌧️', t: 'Averses' };
  if (code <= 86) return { e: '🌨️', t: 'Averses de neige' };
  return { e: '⛈️', t: 'Orage' };
}

let memo = null;
export async function getMeteo(villes, { force = false } = {}) {
  memo ||= await store.get('cache', 'meteo').catch(() => null);
  if (!force && memo && Date.now() - memo.maj < MAJ_MIN) return memo;
  if (!navigator.onLine) return memo;
  try {
    const out = { maj: Date.now(), villes: {} };
    await Promise.all(villes.map(async (c) => {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=${encodeURIComponent(c.fuseau || 'Asia/Shanghai')}&forecast_days=16`;
      const r = await fetch(u);
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(), d = j.daily, jours = {};
      d.time.forEach((t, i) => { jours[t] = { tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], code: d.weather_code[i], pluie: d.precipitation_probability_max?.[i] }; });
      // on garde les anciens jours déjà connus (utile hors ligne pendant le voyage)
      out.villes[c.id] = { jours: { ...(memo?.villes?.[c.id]?.jours || {}), ...jours } };
    }));
    memo = out;
    await store.set('cache', 'meteo', out);
  } catch (e) { console.warn('météo', e); }
  return memo;
}

/** Météo d'un jour : prévision si connue, sinon moyenne de saison. */
export function meteoJour(m, villeId, ymd) {
  const p = m?.villes?.[villeId]?.jours?.[ymd];
  if (p) return { ...p, prevision: true };
  const n = NORMALES[villeId]?.[+ymd.slice(5, 7)];
  return n ? { ...n, normale: true } : null;
}

export function meteoTxt(j) {
  if (!j) return '';
  const w = wmo(j.code);
  return `${j.normale ? '≈ ' : w.e + ' '}${Math.round(j.tmin)}° / ${Math.round(j.tmax)}°`;
}
