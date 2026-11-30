// Qualité de l'air : Open-Meteo Air Quality (gratuit, sans clé). US AQI + PM2.5, gardés hors ligne.
// Prévisions disponibles environ 5 jours à l'avance ; avant, on affiche la valeur actuelle si elle existe.
import { store } from './store.js';

const MAJ_MIN = 2 * 3600e3;
let memo = null;

export async function getAir(villes, { force = false } = {}) {
  memo ||= await store.get('cache', 'air').catch(() => null);
  if (!force && memo && Date.now() - memo.maj < MAJ_MIN) return memo;
  if (!navigator.onLine) return memo;
  try {
    const out = { maj: Date.now(), villes: {} };
    await Promise.all(villes.map(async (c) => {
      const u = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${c.lat}&longitude=${c.lng}&current=us_aqi,pm2_5&hourly=us_aqi,pm2_5&timezone=${encodeURIComponent(c.fuseau || 'Asia/Shanghai')}&forecast_days=5`;
      const r = await fetch(u);
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      const jours = { ...(memo?.villes?.[c.id]?.jours || {}) };
      const parJour = {};
      j.hourly.time.forEach((t, i) => {
        const d = t.slice(0, 10), hh = +t.slice(11, 13);
        if (hh < 8 || hh > 22) return; // journée de visite
        (parJour[d] ||= { aqi: [], pm: [] });
        if (j.hourly.us_aqi[i] != null) parJour[d].aqi.push(j.hourly.us_aqi[i]);
        if (j.hourly.pm2_5[i] != null) parJour[d].pm.push(j.hourly.pm2_5[i]);
      });
      for (const [d, v] of Object.entries(parJour)) {
        if (!v.aqi.length) continue;
        jours[d] = { aqi: Math.round(Math.max(...v.aqi)), pm25: Math.round(v.pm.reduce((s, x) => s + x, 0) / (v.pm.length || 1)) };
      }
      out.villes[c.id] = { actuel: j.current ? { aqi: j.current.us_aqi, pm25: Math.round(j.current.pm2_5), heure: j.current.time } : null, jours };
    }));
    memo = out;
    await store.set('cache', 'air', out);
  } catch (e) { console.warn('air', e); }
  return memo;
}

/** Valeur pour un jour (prévision du jour, sinon mesure actuelle si c'est aujourd'hui). */
export function airJour(m, villeId, ymd, aujourdhui) {
  const v = m?.villes?.[villeId];
  if (!v) return null;
  if (v.jours?.[ymd]) return { ...v.jours[ymd], prevision: true };
  if (ymd === aujourdhui && v.actuel?.aqi != null) return { ...v.actuel, actuel: true };
  return null;
}

/** Niveau US AQI → couleur, mot et conseil. */
export function niveauAir(aqi) {
  if (aqi == null) return null;
  if (aqi <= 50) return { c: '#30D158', mot: 'Bon', conseil: 'Air bon, profitez-en.' };
  if (aqi <= 100) return { c: '#FFD60A', mot: 'Moyen', conseil: 'Correct pour sortir.' };
  if (aqi <= 150) return { c: '#FF9F0A', mot: 'Médiocre', conseil: 'Mieux vaut un masque pour une longue balade.' };
  if (aqi <= 200) return { c: '#FF453A', mot: 'Mauvais', conseil: 'Masque conseillé dehors, limiter l’effort.' };
  if (aqi <= 300) return { c: '#BF5AF2', mot: 'Très mauvais', conseil: 'Masque FFP2 et activités à l’intérieur.' };
  return { c: '#9E1C3C', mot: 'Dangereux', conseil: 'Rester à l’intérieur si possible.' };
}

import { h } from './ui.js';
/** Pastille : chiffre, couleur du niveau, PM2.5 et conseil. */
export function airBadge(a, { conseil = true, petit = false } = {}) {
  const n = a && niveauAir(a.aqi);
  if (!n) return null;
  return h('div', { class: 'air' + (petit ? ' petit' : ''), style: { '--c': n.c } },
    h('span', { class: 'air-dot' }),
    h('span', { class: 'air-n' }, `AQI ${a.aqi}`),
    h('span', { class: 'air-mot' }, n.mot),
    a.pm25 != null ? h('span', { class: 'air-pm' }, `PM2.5 ${a.pm25}`) : null,
    conseil ? h('span', { class: 'air-conseil' }, (a.actuel ? 'En ce moment · ' : '') + n.conseil) : null);
}
