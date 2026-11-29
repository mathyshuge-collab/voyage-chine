// Estimation simple du temps de trajet entre deux points (sans réseau, sans calcul d'itinéraire).
// Distance à vol d'oiseau × 1,35 (détours), puis vitesse moyenne selon la distance :
//   ≤ 1,2 km : à pied, 4,5 km/h
//   ≤ 40 km  : taxi ou métro en ville, 22 km/h + 8 min d'attente
//   au-delà  : route, 55 km/h + 10 min
import { fmtDuree } from './data.js';

export function distanceKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function estimate(a, b) {
  if (!a || !b) return null;
  const km = distanceKm(a, b);
  if (km < 0.08) return null;
  const road = km * 1.35;
  if (km <= 1.2) return { km, mode: 'pied', min: Math.max(3, Math.round((road / 4.5) * 60)) };
  if (km <= 40) return { km, mode: 'taxi', min: Math.ceil((8 + (road / 22) * 60) / 5) * 5 };
  return { km, mode: 'route', min: Math.ceil((10 + (road / 55) * 60) / 5) * 5 };
}

export function fmtKm(km) {
  return km < 1 ? `${Math.round(km * 100) * 10} m` : `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`;
}

export function trajetTxt(t) {
  if (!t) return '';
  return `${t.mode === 'pied' ? '🚶' : '🚕'} ${fmtDuree(t.min)} · ${fmtKm(t.km)}`;
}
