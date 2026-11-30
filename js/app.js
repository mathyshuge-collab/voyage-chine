// Démarrage de l'app : données, stockage local, onglets, écran de démarrage.
import { loadVoyage, TZ_CN } from './data.js';
import { store } from './store.js';
import { $, h, setSons, chime, toast, play, typeText } from './ui.js';
import { initAlertes } from './alertes.js';
import { getMeteo } from './meteo.js';
import { getAir } from './air.js';
import { initTheme } from './theme.js';
import { initDecouverte } from './decouverte.js';
import aujourdhui from './views/aujourdhui.js';
import carte from './views/carte.js';
import agenda from './views/agenda.js';
import pratique from './views/pratique.js';
import souvenirs from './views/souvenirs.js';

export const VERSION = '1.0';
const VIEWS = { aujourdhui, carte, agenda, pratique, souvenirs };
const listeners = {};
const emit = (evt, ...a) => (listeners[evt] || []).forEach((f) => f(...a));

const app = {
  voyage: null,
  store,
  etat: new Map(),     // id → { fait, plan }
  reglages: {},
  current: null,
  /** Heure actuelle. Pour tester : ajouter ?now=2026-12-28T10:00:00%2B08:00 à l'adresse. */
  now() { return app._now ? new Date(app._now.getTime() + (performance.now() - app._t0)) : new Date(); },
  async patchEtat(id, patch) {
    const v = { ...(app.etat.get(id) || {}), ...patch };
    app.etat.set(id, v);
    await store.set('etat', id, v);
    emit('etat', id);
  },
  async setReglage(k, v) {
    app.reglages[k] = v;
    await store.set('reglages', k, v);
    emit('reglages', k);
  },
  on(evt, fn) { (listeners[evt] ||= []).push(fn); },
  emit,
  meteo: null, // dernières prévisions (voir js/meteo.js)
  go: (tab) => show(tab),
  /** Vérifie s'il y a un nouveau programme (voyage.json) ou une nouvelle version du code. */
  async verifierMaj({ manuel = false } = {}) {
    if (!navigator.onLine) { if (manuel) toast('Pas de réseau pour l’instant'); return; }
    navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
    try {
      const r = await fetch('data/voyage.json', { cache: 'no-store' });
      const j = await r.json();
      if (JSON.stringify(j) !== JSON.stringify(app.voyage.raw)) {
        toast('Programme mis à jour');
        setTimeout(() => location.reload(), 700);
      } else if (manuel) toast('Tout est à jour ✓');
    } catch { if (manuel) toast('Impossible de vérifier'); }
  },
};
window.app = app; // pratique pour déboguer

const mounted = new Set();
function show(tab) {
  if (!VIEWS[tab]) return;
  const el = $('#view-' + tab);
  if (!mounted.has(tab)) { VIEWS[tab].mount(el, app); mounted.add(tab); }
  if (app.current === tab) { el.querySelector('.scroll')?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  for (const v of document.querySelectorAll('.view')) v.classList.toggle('active', v === el);
  const boutons = [...document.querySelectorAll('#tabbar button')];
  boutons.forEach((b, i) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on);
    if (on) $('.tab-ind')?.style.setProperty('transform', `translateX(${i * 100}%)`); // pastille lumineuse qui glisse
  });
  if (app.current) VIEWS[app.current].onHide?.();
  app.current = tab;
  VIEWS[tab].onShow?.();
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Une nouvelle version du code vient d'être installée : on recharge une fois.
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}

async function splashMessage() {
  const v = app.voyage, now = app.now(), ph = v.phase(now);
  if (ph.type === 'avant') {
    const villes = v.villesEtapes().map((c) => c.nom).join(' · ');
    return ph.jours <= 1 ? `Départ demain · ${villes}` : `J-${ph.jours} · ${villes}`;
  }
  if (ph.type === 'apres') return 'Voyage terminé · Souvenirs';
  const ville = v.villeForDate(ph.date);
  let msg = `Jour ${ph.jour}${ville ? ' · ' + ville.nom : ''}`;
  try {
    const meteo = await store.get('cache', 'meteo');
    const t = meteo?.villes?.[ville?.id]?.jours?.[ph.date]?.tmax;
    if (t != null) msg += ` · ${Math.round(t)}°C`;
  } catch { /* pas de météo en cache */ }
  return msg;
}

async function boot() {
  const q = new URLSearchParams(location.search);
  if (q.get('now')) { app._now = new Date(q.get('now')); app._t0 = performance.now(); }
  registerSW();
  const minSplash = new Promise((r) => setTimeout(r, 2600)); // le temps que le titre néon s'allume
  $('#tabbar').prepend(h('span', { class: 'tab-ind', 'aria-hidden': 'true' }));
  // Le fond animé s'arrête quand l'app n'est pas à l'écran (batterie)
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('en-pause', document.hidden));

  try {
    const [voyage] = await Promise.all([loadVoyage(), store.open()]);
    app.voyage = voyage;
    for (const { key, value } of await store.all('etat')) app.etat.set(key, value);
    for (const { key, value } of await store.all('reglages')) app.reglages[key] = value;
  } catch (e) {
    console.error(e);
    $('#splash-msg').textContent = 'Impossible de charger le voyage. Vérifiez la connexion et rouvrez l’app.';
    return;
  }
  setSons(!!app.reglages.sons);
  await initDecouverte(app);
  initTheme(app);
  typeText($('#splash-msg'), await splashMessage());

  for (const b of document.querySelectorAll('#tabbar button')) b.addEventListener('click', () => show(b.dataset.tab));
  show('aujourdhui');
  app.alerteSon = chime;
  initAlertes(app);

  await minSplash;
  document.body.classList.add('ready');
  play($('.view.active .stack'));
  setTimeout(() => $('#splash')?.remove(), 700);
  store.persist();

  // Météo : cache d'abord, puis mise à jour réseau si besoin (toutes les 3 h au plus)
  const majMeteo = async (force) => {
    const m = await getMeteo([...app.voyage.villes.values()], { force }).catch(() => null);
    if (m) { app.meteo = m; emit('meteo'); }
    const a = await getAir([...app.voyage.villes.values()], { force }).catch(() => null);
    if (a) { app.air = a; emit('meteo'); }
  };
  majMeteo(false);
  window.addEventListener('online', () => majMeteo(false));
  // Au retour dans l'app (elle reste souvent en mémoire sur iPhone) : météo + programme à jour.
  let derniereVerif = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    majMeteo(false);
    if (Date.now() - derniereVerif > 60000) { derniereVerif = Date.now(); app.verifierMaj(); }
  });
}

boot();
