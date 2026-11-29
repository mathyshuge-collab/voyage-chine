// Onglet « Aujourd'hui » : ce qui compte maintenant, en un coup d'œil.
import { h, shell, icon, sheet, toggleRow, setSons } from '../ui.js';
import { TZ_CN, TZ_CH, fmtHeure, fmtJourLong, fmtJour, fmtJourCourt, fmtUtc, offsetMin, ymdIn } from '../data.js';

let S = null;

export default {
  mount(root, app) {
    const gear = h('button', { class: 'icon-btn press', 'aria-label': 'Réglages', onclick: () => reglages(app) }, icon('gear'));
    S = { app, root, ...shell(root, { title: "Aujourd'hui", action: gear }) };
    render();
    setInterval(() => { if (!document.hidden && root.classList.contains('active')) render(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
    app.on('etat', render);
  },
  onShow() { render(); },
};

function render() {
  const { app } = S, v = app.voyage, now = app.now(), ph = v.phase(now);
  S.sub.textContent = fmtJourLong(now, ph.type === 'pendant' ? TZ_CN : TZ_CH);
  const cards = [];
  if (ph.type === 'avant') cards.push(countdownCard(v, now));
  if (ph.type === 'pendant') cards.push(dayCard(v, ph), ...volsCards(v, ph.date), hotelCard(v, ph.date), programmeCard(v, ph.date, app));
  if (ph.type === 'apres') cards.push(finCard());
  cards.push(clocksCard(now));
  if (ph.type === 'avant') cards.push(etapesCard(v), statsCard(v, app));
  S.body.replaceChildren(...cards.filter(Boolean));
}

function countdownCard(v, now) {
  const f = v.vols[0];
  const ms = Math.max(0, v.start - now);
  const j = Math.floor(ms / 864e5), hh = Math.floor((ms % 864e5) / 36e5), mm = Math.floor((ms % 36e5) / 6e4);
  const num = (n, u) => h('span', null, h('span', { class: 'n' }, n), h('span', { class: 'u' }, u));
  return h('div', { class: 'card hero' },
    h('div', { class: 'card-label' }, 'Départ dans'),
    h('div', { class: 'countdown' }, num(j, 'j'), num(hh, 'h'), num(mm, 'min')),
    f ? h('div', { class: 'card-sub' },
      `${f.numero} · ${f.de.ville} → ${f.vers.ville}`, h('br'),
      `${fmtJour(f.depart.slice(0, 10))} à ${f.depart.slice(11)}, heure de ${f.de.ville}`) : null);
}

function clocksCard(now) {
  const diff = (offsetMin(now, TZ_CN) - offsetMin(now, TZ_CH)) / 60;
  const clock = (nom, tz) => h('div', { class: 'clock' },
    h('div', { class: 'card-label' }, nom),
    h('div', { class: 't' }, fmtHeure(now, tz)),
    h('div', { class: 'card-sub small' }, `${fmtJourCourt(ymdIn(now, tz))} · ${fmtUtc(tz, now)}`));
  return h('div', { class: 'card' },
    h('div', { class: 'grid-2' }, clock('Chine', TZ_CN), clock('Genève', TZ_CH)),
    h('div', { class: 'card-sub small', style: { marginTop: '12px' } }, `La Chine a ${diff} h d’avance sur la Suisse.`));
}

function etapesCard(v) {
  const rows = v.etapes().map((e) => h('div', { class: 'row' },
    h('div', { class: 'emoji' }, '📍'),
    h('div', { class: 'grow' },
      h('div', { class: 'title' }, e.ville.nom, ' ', h('span', { class: 'zh muted' }, e.ville.nomZh || '')),
      h('div', { class: 'sub' }, `${fmtJourCourt(e.du)} → ${fmtJourCourt(e.au)} · ${e.nuits} nuit${e.nuits > 1 ? 's' : ''}`))));
  return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Itinéraire'), h('div', { class: 'list' }, rows));
}

function statsCard(v, app) {
  const stat = (n, l) => h('div', { class: 'stat' }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l));
  return h('div', { class: 'card' }, h('div', { class: 'grid-4' },
    stat(v.days.length, 'jours'), stat(v.vols.length, 'vols'),
    stat(v.activites.length, 'activités'), stat(v.ideesLibres(app.etat).length, 'idées')));
}

function dayCard(v, ph) {
  const ville = v.villeForDate(ph.date);
  return h('div', { class: 'card hero' },
    h('div', { class: 'card-label' }, `Jour ${ph.jour} sur ${v.days.length}`),
    h('div', { class: 'card-title', style: { fontSize: '34px' } }, ville ? ville.nom : 'En route'),
    ville?.nomZh ? h('div', { class: 'card-sub zh' }, ville.nomZh) : null);
}

function volsCards(v, date) {
  return v.volsForDate(date).map((f) => h('div', { class: 'card' },
    h('div', { class: 'card-label' }, icon('plane'), `Vol ${f.numero}`),
    h('div', { class: 'card-title' }, `${f.de.iata} → ${f.vers.iata}`),
    h('div', { class: 'card-sub' },
      `Départ ${fmtHeure(f.dep, f.de.fuseau)}${f.de.terminal ? ' · terminal ' + f.de.terminal : ''} — arrivée ${fmtHeure(f.arr, f.vers.fuseau)} (heures locales)`)));
}

function hotelCard(v, date) {
  const hot = v.hotelForNight(date);
  if (!hot) return null;
  return h('div', { class: 'card' },
    h('div', { class: 'card-label' }, icon('bed'), 'Hôtel ce soir'),
    h('div', { class: 'card-title' }, hot.nom),
    h('div', { class: 'card-sub zh', style: { fontSize: '17px', color: 'var(--label)' } }, hot.nomZh),
    h('div', { class: 'card-sub zh' }, hot.adresseZh));
}

function programmeCard(v, date, app) {
  const items = v.itemsForDate(date, app.etat);
  if (!items.length) return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Programme'), h('div', { class: 'muted' }, 'Journée libre.'));
  return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Programme'),
    h('div', { class: 'list' }, items.map((a) => h('div', { class: 'row' },
      h('div', { class: 'time' }, a.heure || '—'),
      h('div', { class: 'emoji' }, v.cat(a.categorie).emoji),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, a.nom), h('div', { class: 'sub zh' }, a.nomZh || ''))))));
}

function finCard() {
  return h('div', { class: 'card hero' },
    h('div', { class: 'card-label' }, 'Voyage terminé'),
    h('div', { class: 'card-title' }, 'Bon retour !'),
    h('div', { class: 'card-sub' }, 'Le récapitulatif du voyage se trouve dans Souvenirs.'));
}

function reglages(app) {
  sheet({
    title: 'Réglages',
    content: h('div', { class: 'stack' },
      h('div', { class: 'list' },
        toggleRow('Sons au toucher', app.reglages.sons, (on) => { app.setReglage('sons', on); setSons(on, true); }, 'Petits clics discrets')),
      h('div', { class: 'muted small', style: { padding: '0 4px' } },
        'Tes données personnelles (cases cochées, dépenses, journal, documents) restent uniquement sur ce téléphone.')),
  });
}
