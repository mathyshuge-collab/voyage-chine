// Bandeau « il est temps de partir », visible sur tous les onglets quand l'app est ouverte.
// Il apparaît 15 min avant l'heure de départ conseillée (heure de début − trajet estimé − 5 min de marge).
// Limite iOS : une PWA sans serveur ne peut pas envoyer de notification quand elle est fermée.
import { h, icon } from './ui.js';
import { fmtHeure, TZ_CN } from './data.js';
import { prochains } from './planning.js';
import { trajetTxt } from './trajet.js';
import { openFiche } from './fiche.js';

const AVANCE = 15 * 60000;
const ignorees = new Set();
const sonnees = new Set();

export function initAlertes(app) {
  const el = h('div', { class: 'alerte', role: 'status', 'aria-live': 'polite' });
  document.body.append(el);
  const tick = () => {
    const now = app.now();
    const a = prochains(app.voyage, app.etat, now)
      .find((x) => x.leaveAt && !ignorees.has(x.id) && now >= x.leaveAt - AVANCE && now < x.at);
    if (!a) { el.classList.remove('show'); return; }
    const mins = Math.ceil((a.leaveAt - now) / 60000);
    const nom = a.kind === 'vol' ? `Vol ${a.ref.numero}` : a.ref.nom;
    el.classList.toggle('urgent', mins <= 0);
    el.replaceChildren(
      h('div', { class: 'alerte-ic' }, mins <= 0 ? '🏃' : '⏰'),
      h('button', { class: 'grow alerte-txt', onclick: () => openFiche(app, a.ref.id) },
        h('b', null, mins <= 0 ? 'Il est temps de partir' : `Départ dans ${mins} min`),
        h('span', null, `${nom} à ${fmtHeure(a.at, a.kind === 'vol' ? a.ref.de.fuseau : TZ_CN)}${a.trajet ? ' · ' + trajetTxt(a.trajet) : ''}`)),
      h('button', { class: 'alerte-x', 'aria-label': 'Masquer', onclick: () => { ignorees.add(a.id); tick(); } }, icon('xmark')));
    el.classList.add('show');
    if (mins <= 0 && !sonnees.has(a.id)) { sonnees.add(a.id); app.alerteSon?.(); }
  };
  tick();
  setInterval(() => { if (!document.hidden) tick(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  app.on('etat', tick);
}
