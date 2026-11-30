// Thème par ville : couleurs d'accent définies dans voyage.json (« themes ») et reliées aux villes (« theme »).
// Choix : réglage manuel, sinon ville où je suis (GPS récent), sinon ville prévue ce jour-là, sinon neutre.
// Les couleurs des catégories de la carte ne changent jamais.
import { distanceKm } from './trajet.js';

const clair = () => matchMedia('(prefers-color-scheme: light)').matches;

export function themeChoisi(app) {
  const v = app.voyage, themes = v.raw.themes || {};
  const force = app.reglages.theme;
  if (force && force !== 'auto' && themes[force]) return { id: force, raison: 'choisi à la main' };
  // position GPS récente (moins de 2 h) : ville la plus proche à moins de 80 km
  const pos = app.dernierePosition;
  if (pos && Date.now() - pos.t < 2 * 3600e3) {
    let best = null;
    for (const c of v.villes.values()) {
      const d = distanceKm(pos, c);
      if (d < 80 && (!best || d < best.d)) best = { c, d };
    }
    if (best?.c.theme && themes[best.c.theme]) return { id: best.c.theme, raison: `position : ${best.c.nom}` };
  }
  const ph = v.phase(app.now());
  if (ph.type === 'pendant') {
    const c = v.villeForDate(ph.date);
    if (c?.theme && themes[c.theme]) return { id: c.theme, raison: `programme : ${c.nom}` };
  }
  return { id: 'neutre', raison: ph.type === 'avant' ? 'avant le voyage' : 'par défaut' };
}

export function appliquerTheme(app) {
  const themes = app.voyage.raw.themes || {};
  const { id, raison } = themeChoisi(app);
  const t = themes[id] || themes.neutre;
  if (!t) return;
  const vars = { '--accent': clair() ? (t.accentClair || t.accent) : t.accent, '--accent-2': t.accent2, '--accent-3': t.accent3, '--accent-ink': clair() && id === 'neutre' ? '#FFFFFF' : (t.encre || '#011318') };
  const root = document.documentElement;
  for (const [k, val] of Object.entries(vars)) root.style.setProperty(k, val);
  root.dataset.theme = id;
  app.theme = { id, nom: t.nom, raison };
  // mémorisé pour que l'écran de démarrage suivant prenne directement les bonnes couleurs
  try { localStorage.setItem('theme-vars', JSON.stringify(vars)); } catch { /* navigation privée */ }
}

export function initTheme(app) {
  appliquerTheme(app);
  app.on('reglages', (k) => { if (k === 'theme') appliquerTheme(app); });
  app.on('position', () => appliquerTheme(app));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) appliquerTheme(app); });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => appliquerTheme(app));
  setInterval(() => appliquerTheme(app), 10 * 60e3); // changement de jour / de ville
}
