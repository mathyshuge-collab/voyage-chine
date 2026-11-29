// Taux de change CHF ↔ CNY : mis à jour quand il y a du réseau, dernier taux gardé hors ligne.
// Sources gratuites sans clé : Frankfurter (taux BCE), puis open.er-api.com en secours.
import { store } from './store.js';

const DEFAUT = { cnyParChf: 8.9, date: null, source: 'valeur approximative', defaut: true };
const MAJ_MIN = 6 * 3600e3;
let memo = null;

export async function getTaux({ force = false } = {}) {
  memo ||= (await store.get('cache', 'taux').catch(() => null)) || DEFAUT;
  if (!force && memo.maj && Date.now() - memo.maj < MAJ_MIN) return memo;
  if (!navigator.onLine) return memo;
  const essais = [
    async () => { const j = await (await fetch('https://api.frankfurter.app/latest?from=CHF&to=CNY')).json(); return { cnyParChf: j.rates.CNY, date: j.date, source: 'BCE (Frankfurter)' }; },
    async () => { const j = await (await fetch('https://open.er-api.com/v6/latest/CHF')).json(); return { cnyParChf: j.rates.CNY, date: j.time_last_update_utc?.slice(5, 16), source: 'ExchangeRate-API' }; },
  ];
  for (const f of essais) {
    try {
      const t = await f();
      if (t.cnyParChf > 1) { memo = { ...t, maj: Date.now() }; await store.set('cache', 'taux', memo); break; }
    } catch { /* source suivante */ }
  }
  return memo;
}

export const fmtCHF = (x) => `${(Math.round(x * 100) / 100).toLocaleString('fr-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CHF`;
export const fmtCNY = (x) => `${Math.round(x).toLocaleString('fr-CH')} ¥`;
