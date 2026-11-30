// Onglet « Agenda » : frise jour par jour + idées en vrac.
import { h, shell, icon, segmented, checkButton, tagStatut, play } from '../ui.js';
import { fmtJourComplet, fmtJourCourt, fmtDuree, fmtHeure, TZ_CN } from '../data.js';
import { programme } from '../planning.js';
import { trajetTxt } from '../trajet.js';
import { openFiche, CITY_COLORS, amapUrl } from '../fiche.js';
import { meteoJour, meteoTxt } from '../meteo.js';
import { airJour, airBadge } from '../air.js';
import { ymdIn, TZ_CN as CN } from '../data.js';

let S = null;

export default {
  mount(root, app) {
    const v = app.voyage, ph = v.phase(app.now());
    S = { app, mode: 'jours', date: ph.type === 'pendant' ? ph.date : v.info.debut, ...shell(root, { title: 'Agenda' }) };
    S.sub.textContent = `${fmtJourCourt(v.info.debut)} → ${fmtJourCourt(v.info.fin)} · ${v.days.length} jours`;
    S.strip = h('div', { class: 'daystrip' });
    S.content = h('div', { class: 'stack' });
    swipe(S.content);
    render();
    app.on('etat', render);
    app.on('meteo', render);
  },
  onShow() { render(); play(S.body); },
};

const cityColor = (v, ville) => ville ? CITY_COLORS[[...v.villes.keys()].indexOf(ville.id) % CITY_COLORS.length] : 'var(--label-3)';

function render() {
  const { app } = S, v = app.voyage;
  const nIdees = v.ideesLibres(app.etat).length;
  const seg = segmented([['jours', 'Jours'], ['idees', `Idées en vrac${nIdees ? ' · ' + nIdees : ''}`]], S.mode, (m) => { S.mode = m; render(); play(S.content); });
  if (S.mode === 'jours') {
    renderStrip();
    renderDay();
    S.body.replaceChildren(seg, S.strip, S.content);
    S.strip.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  } else {
    renderIdees();
    S.body.replaceChildren(seg, S.content);
  }
}

function renderStrip() {
  const { app } = S, v = app.voyage, ph = v.phase(app.now());
  S.strip.replaceChildren(...v.days.map((d) => h('button', {
    class: 'daychip press' + (d === S.date ? ' on' : '') + (ph.type === 'pendant' && ph.date === d ? ' today' : ''),
    style: { '--c': cityColor(v, v.villeForDate(d)) },
    onclick: () => { S.date = d; render(); play(S.content); },
  }, h('span', { class: 'dc-j' }, `J${v.dayNumber(d)}`), h('span', { class: 'dc-n' }, d.slice(8).replace(/^0/, '')), h('span', { class: 'dc-m' }, fmtJourCourt(d).split(' ')[1] || ''))));
}

function renderDay() {
  const { app } = S, v = app.voyage, d = S.date;
  const ville = v.villeForDate(d), hot = v.hotelForNight(d);
  const { timed, untimed } = programme(v, app.etat, d);
  const head = h('div', { class: 'card day-head', style: { '--c': cityColor(v, ville) } },
    h('div', { class: 'card-label' }, `Jour ${v.dayNumber(d)} · ${ville ? ville.nom : v.volsForDate(d).length ? 'En route' : 'Ville à planifier'}`),
    h('div', { class: 'card-title' }, fmtJourComplet(d)),
    (() => { const m = ville && meteoJour(app.meteo, ville.id, d); return m ? h('div', { class: 'meteo-chip' }, meteoTxt(m), m.normale ? h('span', { class: 'small muted' }, 'moyenne') : null) : null; })(),
    ville ? airBadge(airJour(app.air, ville.id, d, ymdIn(app.now(), CN)), { petit: true }) : null,
    v.notesJours[d] ? h('div', { class: 'day-note' }, '📝 ', v.notesJours[d]) : null,
    hot ? h('button', { class: 'day-hotel press', onclick: () => openFiche(app, hot.id) }, icon('bed'), h('span', null, hot.nom), icon('chevron', 'chev')) : null);

  const tl = h('div', { class: 'tl' });
  for (const it of timed) tl.append(...tlItem(it));
  if (!timed.length && !untimed.length) tl.append(h('div', { class: 'card muted' }, 'Journée libre. Place une idée depuis « Idées en vrac ».'));
  const sans = untimed.length ? [h('div', { class: 'section-title' }, 'Sans heure'), h('div', { class: 'tl' }, untimed.flatMap((it) => tlItem({ ...it, trajet: null })))] : [];
  S.content.replaceChildren(head, tl, ...sans);
}

function tlItem(it) {
  const { app } = S, v = app.voyage;
  const out = [];
  if (it.trajet) {
    // toucher le trajet ouvre l'itinéraire dans Amap : à pied si c'est proche, sinon en métro/bus
    const dest = it.kind === 'vol' ? { ...it.ref.de, nom: it.ref.de.aeroport } : it.ref;
    const mode = it.trajet.mode === 'pied' ? 'walk' : 'bus';
    out.push(h('a', { class: 'tl-trajet press', href: amapUrl(dest, mode), target: '_blank', rel: 'noopener' },
      trajetTxt(it.trajet), h('span', { class: 'tl-go' }, mode === 'walk' ? 'Y aller à pied ›' : 'Itinéraire ›')));
  }
  if (it.kind === 'activite') {
    const a = it.ref, cat = v.cat(a.categorie), fait = !!app.etat.get(a.id)?.fait;
    const idee = a._type === 'idee';
    out.push(h('div', { class: 'tl-item' + (fait ? ' fait' : ''), style: { '--c': cat.couleur } },
      h('div', { class: 'tl-time' }, it.heure || ''),
      h('div', { class: 'tl-dot' }),
      h('div', { class: 'tl-card card press', onclick: () => openFiche(app, a.id) },
        h('div', { class: 'tl-title' }, `${cat.emoji} ${a.nom}`),
        a.nomZh ? h('div', { class: 'tl-sub zh' }, a.nomZh) : null,
        h('div', { class: 'tl-meta' }, tagStatut(a), [a.duree ? fmtDuree(a.duree) : '', a.prix, idee ? 'idée placée' : ''].filter(Boolean).join(' · '))),
      checkButton(fait, (on) => app.patchEtat(a.id, { fait: on, faitLe: on ? new Date().toISOString() : null }))));
  } else if (it.kind === 'vol') {
    const f = it.ref;
    const dep = `${f.de.iata} ${fmtHeure(f.dep, f.de.fuseau)}`, arr = `${f.vers.iata} ${fmtHeure(f.arr, f.vers.fuseau)}`;
    const note = !it.depHere ? 'arrivée (parti la veille)' : !it.arrHere ? 'arrivée le lendemain' : '';
    out.push(h('div', { class: 'tl-item', style: { '--c': '#3DF5FF' } },
      h('div', { class: 'tl-time' }, it.heure),
      h('div', { class: 'tl-dot' }),
      h('div', { class: 'tl-card card press vol', onclick: () => openFiche(app, f.id) },
        h('div', { class: 'tl-title' }, f.statut === 'a-reserver' ? `✈️ Vol ${f.de.ville} → ${f.vers.ville}` : `✈️ Vol ${f.numero}`),
        h('div', { class: 'tl-sub' }, `${dep} → ${arr}`),
        h('div', { class: 'tl-meta' }, tagStatut(f), ['heures locales', note, f.de.terminal && it.depHere ? 'terminal ' + f.de.terminal : ''].filter(Boolean).join(' · '))),
      h('div', { class: 'check-spacer' })));
  } else if (it.kind === 'rappel') {
    const r = it.ref;
    out.push(h('div', { class: 'tl-item mini rappel', style: { '--c': '#FFD84D' } },
      h('div', { class: 'tl-time' }, it.heure),
      h('div', { class: 'tl-dot' }),
      h('button', { class: 'tl-mini press', onclick: () => r.lie && openFiche(app, r.lie) }, `⏰ ${r.texte}`)));
  } else {
    const x = it.ref, inn = it.kind === 'checkin';
    out.push(h('div', { class: 'tl-item mini', style: { '--c': '#ffffff' } },
      h('div', { class: 'tl-time' }, it.heure),
      h('div', { class: 'tl-dot' }),
      h('button', { class: 'tl-mini press', onclick: () => openFiche(app, x.id) }, `${inn ? '🛎️ Arrivée à l’hôtel' : '🧳 Départ de l’hôtel'} · ${x.nom}`)));
  }
  return out;
}

function renderIdees() {
  const { app } = S, v = app.voyage;
  const libres = v.ideesLibres(app.etat);
  if (!libres.length) { S.content.replaceChildren(h('div', { class: 'card placeholder' }, h('div', { class: 'big' }, '🎉'), h('div', { class: 'card-title' }, 'Toutes les idées sont placées'))); return; }
  const parVille = new Map();
  for (const a of libres) { if (!parVille.has(a.ville)) parVille.set(a.ville, []); parVille.get(a.ville).push(a); }
  S.content.replaceChildren(
    h('div', { class: 'muted small', style: { padding: '0 4px' } }, 'Touche une idée pour la placer dans un jour.'),
    ...[...parVille].map(([vid, list]) => h('div', { class: 'card' },
      h('div', { class: 'card-label' }, v.villes.get(vid)?.nom || vid),
      h('div', { class: 'list' }, list.map((a) => {
        const cat = v.cat(a.categorie);
        return h('button', { class: 'row press idee-row', onclick: () => openFiche(app, a.id) },
          h('div', { class: 'emoji', style: { '--c': cat.couleur } }, cat.emoji),
          h('div', { class: 'grow' }, h('div', { class: 'title' }, a.nom), h('div', { class: 'sub zh' }, [a.nomZh, a.duree ? fmtDuree(a.duree) : ''].filter(Boolean).join(' · '))),
          icon('chevron', 'chev'));
      })))));
}

// Glisser à gauche / à droite pour changer de jour
function swipe(el) {
  let x0 = null, y0 = 0;
  el.addEventListener('touchstart', (e) => { if (S.mode !== 'jours') return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
    const days = S.app.voyage.days, i = days.indexOf(S.date) + (dx < 0 ? 1 : -1);
    if (i < 0 || i >= days.length) return;
    S.date = days[i];
    S.content.classList.remove('slide-l', 'slide-r');
    void S.content.offsetWidth;
    S.content.classList.add(dx < 0 ? 'slide-l' : 'slide-r');
    render();
    play(S.content);
  }, { passive: true });
}
