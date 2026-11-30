// Onglet « Aujourd'hui » : ce qui compte maintenant, en un coup d'œil.
import { h, shell, icon, sheet, toggleRow, setSons, checkButton, taxi, tagStatut, play, heureVive, segmented, toast } from '../ui.js';
import { TZ_CN, TZ_CH, fmtHeure, fmtJourLong, fmtJour, fmtJourCourt, fmtUtc, offsetMin, ymdIn } from '../data.js';
import { prochains, enCours } from '../planning.js';
import { trajetTxt } from '../trajet.js';
import { openFiche, boutonPied } from '../fiche.js';
import { meteoJour, wmo } from '../meteo.js';
import { airJour, airBadge } from '../air.js';

let S = null;

export default {
  mount(root, app) {
    const gear = h('button', { class: 'icon-btn press', 'aria-label': 'Réglages', onclick: () => reglages(app) }, icon('gear'));
    S = { app, root, ...shell(root, { title: 'Voyage des croquettes', action: gear, titleClass: 'titre-croquettes' }) };
    render();
    setInterval(() => { if (!document.hidden && root.classList.contains('active')) render(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
    app.on('etat', render);
    app.on('meteo', render);
  },
  onShow() { render(); play(S.body); },
};

function render() {
  const { app } = S, v = app.voyage, now = app.now(), ph = v.phase(now);
  S.sub.textContent = `Aujourd’hui · ${fmtJourLong(now, ph.type === 'pendant' ? TZ_CN : TZ_CH)}`;
  const cards = [];
  if (ph.type === 'avant') cards.push(countdownCard(v, now));
  if (ph.type === 'pendant') cards.push(dayCard(v, ph), nextCard(v, app, now), ...volsCards(v, ph.date), programmeCard(v, ph.date, app), hotelCard(v, ph.date));
  if (ph.type === 'apres') cards.push(finCard());
  cards.push(clocksCard(now));
  if (ph.type === 'avant') cards.push(meteoAvant(v, app), etapesCard(v), statsCard(v, app));
  S.body.replaceChildren(...cards.filter(Boolean));
}

function countdownCard(v, now) {
  const f = v.vols[0];
  const ms = Math.max(0, v.start - now);
  const j = Math.floor(ms / 864e5), hh = Math.floor((ms % 864e5) / 36e5), mm = Math.floor((ms % 36e5) / 6e4);
  // un chiffre qui change « tombe » à sa place
  const prev = S.cd || {};
  S.cd = { j, hh, mm };
  const num = (n, u, k) => h('span', null, h('span', { class: 'n' + (prev[k] != null && prev[k] !== n ? ' flip' : '') }, String(n).padStart(k === 'j' ? 1 : 2, '0')), h('span', { class: 'u' }, u));
  return h('div', { class: 'card hero press', onclick: () => f && openFiche(S.app, f.id) },
    h('div', { class: 'sheen' }),
    h('div', { class: 'card-label' }, 'Départ dans'),
    h('div', { class: 'countdown' }, num(j, 'j', 'j'), num(hh, 'h', 'hh'), num(mm, 'min', 'mm')),
    f ? h('div', { class: 'card-sub' },
      `${f.numero} · ${f.de.ville} → ${f.vers.ville}`, h('br'),
      `${fmtJour(f.depart.slice(0, 10))} à ${f.depart.slice(11)}, heure de ${f.de.ville}`) : null);
}

function clocksCard(now) {
  const diff = (offsetMin(now, TZ_CN) - offsetMin(now, TZ_CH)) / 60;
  const clock = (nom, tz) => h('div', { class: 'clock' },
    h('div', { class: 'card-label' }, nom),
    h('div', { class: 't' }, heureVive(fmtHeure(now, tz))),
    h('div', { class: 'card-sub small' }, `${fmtJourCourt(ymdIn(now, tz))} · ${fmtUtc(tz, now)}`));
  return h('div', { class: 'card' },
    h('div', { class: 'grid-2' }, clock('Chine', TZ_CN), clock('Genève', TZ_CH)),
    h('div', { class: 'card-sub small', style: { marginTop: '12px' } }, `La Chine a ${diff} h d’avance sur la Suisse.`));
}

function etapesCard(v) {
  const et = v.etapes();
  if (!et.length) {
    return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Itinéraire'),
      h('div', { class: 'list' }, [...v.villes.values()].map((c) => h('div', { class: 'row' },
        h('div', { class: 'emoji' }, '📍'),
        h('div', { class: 'grow' }, h('div', { class: 'title' }, c.nom, ' ', h('span', { class: 'zh muted' }, c.nomZh || '')), h('div', { class: 'sub' }, 'Dates et hôtel à planifier'))))));
  }
  // Itinéraire en « route » : étapes numérotées reliées par un trait lumineux
  const rows = et.map((e, i) => h('div', { class: 'etape' },
    h('div', { class: 'etape-n' }, i + 1),
    h('div', { class: 'grow' },
      h('div', { class: 'title' }, e.ville.nom, ' ', h('span', { class: 'zh muted' }, e.ville.nomZh || '')),
      h('div', { class: 'sub' }, `${fmtJourCourt(e.du)} → ${fmtJourCourt(e.au)}`),
      h('div', { class: 'sub small' }, `${e.nuits} nuit${e.nuits > 1 ? 's' : ''}${e.hotels.length ? ' · ' + e.hotels.map((x) => x.nom).join(', ') : ' · hôtel à ajouter'}`))));
  return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Itinéraire'), h('div', { class: 'etapes' }, rows));
}

function statsCard(v, app) {
  const stat = (n, l) => h('div', { class: 'stat' }, h('div', { class: 'n', 'data-count': n }, n), h('div', { class: 'l' }, l));
  return h('div', { class: 'card' }, h('div', { class: 'grid-4' },
    stat(v.days.length, 'jours'), stat(v.vols.length, 'vols'),
    stat(v.activites.length, 'activités'), stat(v.ideesLibres(app.etat).length, 'idées')));
}

function dayCard(v, ph) {
  const ville = v.villeForDate(ph.date);
  const m = ville && meteoJour(S.app.meteo, ville.id, ph.date);
  return h('div', { class: 'card hero' }, h('div', { class: 'sheen' }),
    h('div', { class: 'card-label' }, `Jour ${ph.jour} sur ${v.days.length}`),
    h('div', { class: 'card-title', style: { fontSize: '34px' } }, ville ? ville.nom : 'En route'),
    ville?.nomZh ? h('div', { class: 'card-sub zh' }, ville.nomZh) : null,
    m ? h('div', { class: 'meteo-chip' }, `${m.normale ? '≈' : wmo(m.code).e} ${Math.round(m.tmax)}° · min ${Math.round(m.tmin)}°${m.pluie != null ? ` · 💧 ${m.pluie} %` : ''}${m.normale ? ' (moyenne de saison)' : ''}`) : null,
    ville ? airBadge(airJour(S.app.air, ville.id, ph.date, ph.date)) : null,
    v.notesJours[ph.date] ? h('div', { class: 'card-sub', style: { marginTop: '10px' } }, '📝 ' + v.notesJours[ph.date]) : null);
}

/** Avant le départ : météo prévue (ou moyenne de saison) à l'arrivée. */
function meteoAvant(v, app) {
  const villes = v.villesEtapes().slice(0, 2);
  const d = v.vols[0] ? v.vols[0].arrivee.slice(0, 10) : v.info.debut;
  return h('div', { class: 'card' },
    h('div', { class: 'card-label' }, `Météo à l’arrivée · ${fmtJourCourt(d)}`),
    h('div', { class: 'meteo-row' }, villes.map((c) => {
      const m = meteoJour(app.meteo, c.id, d);
      return h('div', { class: 'meteo-city' },
        h('div', { class: 'meteo-big' }, m ? `${m.normale ? '' : wmo(m.code).e + ' '}${Math.round(m.tmax)}°` : '—'),
        h('div', { class: 'small muted' }, `${c.nom}${m ? ` · min ${Math.round(m.tmin)}°` : ''}`),
        airBadge(airJour(app.air, c.id, d, ymdIn(app.now(), TZ_CN)), { conseil: false, petit: true }));
    })),
    h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'Moyennes de saison tant que les prévisions (16 jours) ne couvrent pas la date.'));
}

/** Prochaine étape : compte à rebours, heure conseillée de départ, boutons taxi / Amap. */
function nextCard(v, app, now) {
  const cur = enCours(v, app.etat, now);
  const next = prochains(v, app.etat, now)[0];
  if (!next && !cur) return null;
  const rel = (ms) => {
    const m = Math.round(ms / 60000);
    if (m < 60) return `dans ${m} min`;
    if (m < 24 * 60) return `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
    return '';
  };
  const parts = [];
  if (cur) parts.push(h('div', { class: 'now-line' }, h('span', { class: 'live-dot' }), `En cours : ${cur.ref.nom}`));
  if (next) {
    const nom = next.kind === 'vol' ? `Vol ${next.ref.numero} → ${next.ref.vers.ville}` : next.ref.nom;
    const place = next.kind === 'vol' ? { ...next.ref.de, nom: next.ref.de.aeroport, nomZh: '', adresseZh: '' } : next.ref;
    const leave = next.leaveAt;
    const quand = rel(next.at - now) || `${fmtJour(next.date)} à ${next.heure}`;
    parts.push(
      h('div', { class: 'card-label' }, `À suivre · ${quand}`),
      h('div', { class: 'card-title' }, nom),
      h('div', { class: 'card-sub' }, [next.heure, next.ref.nomZh].filter(Boolean).join(' · '), ' ', tagStatut(next.ref)),
      leave ? h('div', { class: 'leave' + (leave <= now ? ' urgent' : '') },
        leave <= now ? 'Il est temps de partir' : `Partir vers ${fmtHeure(leave, TZ_CN)}`,
        next.trajet ? h('span', { class: 'muted' }, ' · ' + trajetTxt(next.trajet)) : next.kind === 'vol' ? h('span', { class: 'muted' }, ` · ${next.ref.de.fuseau !== next.ref.vers.fuseau ? '3' : '2'} h avant le vol`) : null) : null,
      h('div', { class: 'mini-actions' },
        next.ref.adresseZh ? h('button', { class: 'btn secondary press', onclick: (e) => { e.stopPropagation(); taxi(next.ref); } }, '🀄 Taxi') : null,
        next.kind === 'activite' ? boutonPied(place, { compact: true }) : null));
  }
  return h('div', { class: 'card next press', onclick: () => next && openFiche(app, next.ref.id) }, parts);
}

function volsCards(v, date) {
  return v.volsForDate(date).map((f) => h('div', { class: 'card press', onclick: () => openFiche(S.app, f.id) },
    h('div', { class: 'card-label' }, icon('plane'), f.statut === 'a-reserver' ? 'Vol intérieur' : `Vol ${f.numero}`, tagStatut(f)),
    h('div', { class: 'card-title' }, `${f.de.iata} → ${f.vers.iata}`),
    h('div', { class: 'card-sub' },
      `Départ ${fmtHeure(f.dep, f.de.fuseau)}${f.de.terminal ? ' · terminal ' + f.de.terminal : ''} — arrivée ${fmtHeure(f.arr, f.vers.fuseau)} (heures locales)`)));
}

function hotelCard(v, date) {
  const hot = v.hotelForNight(date);
  if (!hot) return null;
  return h('div', { class: 'card press', onclick: () => openFiche(S.app, hot.id) },
    h('div', { class: 'card-label' }, icon('bed'), 'Hôtel ce soir'),
    h('div', { class: 'card-title' }, hot.nom),
    h('div', { class: 'card-sub zh', style: { fontSize: '17px', color: 'var(--label)' } }, hot.nomZh),
    h('div', { class: 'card-sub zh' }, hot.adresseZh),
    h('div', { class: 'mini-actions' },
      h('button', { class: 'btn press', onclick: (e) => { e.stopPropagation(); taxi(hot); } }, '🀄 Mode taxi'),
      boutonPied(hot, { compact: true })));
}

function programmeCard(v, date, app) {
  const items = v.itemsForDate(date, app.etat);
  if (!items.length) return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Programme'), h('div', { class: 'muted' }, 'Journée libre.'));
  return h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Programme du jour'),
    h('div', { class: 'list' }, items.map((a) => {
      const fait = !!app.etat.get(a.id)?.fait;
      return h('div', { class: 'row press' + (fait ? ' fait' : ''), onclick: () => openFiche(app, a.id) },
        h('div', { class: 'time' }, a.heure || '—'),
        h('div', { class: 'emoji' }, v.cat(a.categorie).emoji),
        h('div', { class: 'grow' }, h('div', { class: 'title' }, a.nom), h('div', { class: 'sub zh' }, a.nomZh || '')),
        checkButton(fait, (on) => app.patchEtat(a.id, { fait: on, faitLe: on ? new Date().toISOString() : null })));
    })));
}

function finCard() {
  return h('div', { class: 'card hero' }, h('div', { class: 'sheen' }),
    h('div', { class: 'card-label' }, 'Voyage terminé'),
    h('div', { class: 'card-title' }, 'Bon retour !'),
    h('div', { class: 'card-sub' }, 'Le récapitulatif du voyage se trouve dans Souvenirs.'));
}

function reglages(app) {
  sheet({
    title: 'Réglages',
    content: h('div', { class: 'stack' },
      h('div', { class: 'list' },
        toggleRow('Sons au toucher', app.reglages.sons, (on) => { app.setReglage('sons', on); setSons(on, true); }, 'Petits clics discrets'),
        toggleRow('Carte à découvrir', app.reglages.decouverte, (on) => {
          app.setReglage('decouverte', on);
          // demande l'autorisation de localisation tout de suite
          if (on) navigator.geolocation?.getCurrentPosition(() => {}, () => toast('Localisation refusée : active-la dans Réglages › Safari ou pour l’app'), { timeout: 15000 });
        }, 'Brouillard sur la carte, effacé là où tu passes')),
      h('div', { class: 'muted small', style: { padding: '0 4px', marginTop: '-6px' } },
        '📍 Sur iPhone, la trace ne s’enregistre que quand l’app est ouverte à l’écran (indicateur « ● Trace » en haut). Elle reste uniquement sur le téléphone.'),
      h('div', { class: 'card' },
        h('div', { class: 'card-label' }, 'Thème de couleurs'),
        segmented([['auto', 'Auto'], ...Object.entries(app.voyage.raw.themes || {}).map(([id, t]) => [id, t.nom])], app.reglages.theme || 'auto', (x) => app.setReglage('theme', x)),
        h('div', { class: 'small muted', style: { marginTop: '8px' } }, `Auto : selon ta position ou la ville du jour. Actuellement : ${app.theme?.nom || '—'} (${app.theme?.raison || ''}).`)),
      h('div', { class: 'list' },
        h('button', { class: 'row press', style: { width: '100%', textAlign: 'left' }, onclick: () => app.verifierMaj({ manuel: true }) },
          h('div', { class: 'emoji' }, '🔄'),
          h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Vérifier les mises à jour'), h('div', { class: 'sub' }, 'Nouveau programme ou nouvelle version')),
          icon('chevron', 'chev')),
        h('button', { class: 'row press', style: { width: '100%', textAlign: 'left' }, onclick: async () => (await import('./carte.js')).ouvrirHorsLigne(app) },
          h('div', { class: 'emoji' }, '⬇️'),
          h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Préparer le hors-ligne'),
            h('div', { class: 'sub' }, app.reglages.horsligne ? `Dernière préparation : ${new Date(app.reglages.horsligne.le).toLocaleDateString('fr-CH')}` : 'Télécharger les cartes avant le départ')),
          icon('chevron', 'chev')),
        h('button', { class: 'row press', style: { width: '100%', textAlign: 'left' }, onclick: async () => (await import('../sauvegarde.js')).ouvrirSauvegarde(app) },
          h('div', { class: 'emoji' }, '💾'),
          h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Sauvegarde'),
            h('div', { class: 'sub' }, app.reglages.derniereSauvegarde ? `Dernière : ${new Date(app.reglages.derniereSauvegarde).toLocaleDateString('fr-CH')}` : 'Exporter les données du téléphone')),
          icon('chevron', 'chev'))),
      h('div', { class: 'muted small', style: { padding: '0 4px' } },
        'Tes données personnelles (cases cochées, dépenses, journal, documents) restent uniquement sur ce téléphone.')),
  });
}
