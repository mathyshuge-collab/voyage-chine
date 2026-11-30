// Fiches détaillées (lieu, hôtel, vol) qui montent du bas, + liens Amap / Didi.
import { h, sheet, icon, taxi, toast, checkButton, tagStatut } from './ui.js';
import { fmtJourComplet, fmtJourCourt, fmtJour, fmtDuree, fmtHeure, diffDays, TZ_CN } from './data.js';

// ---------- Liens vers les apps chinoises ----------
/** Itinéraire dans Amap (高德地图). Les coordonnées du fichier sont en WGS-84 : on le précise à Amap. */
// mode : 'walk' (à pied), 'bus' (métro et bus) ou 'car'. Sans point de départ, Amap part de ta position actuelle.
export function amapUrl(p, mode = 'walk') {
  const name = encodeURIComponent(p.nomZh || p.nom || '');
  return `https://uri.amap.com/navigation?to=${p.lng},${p.lat},${name}&mode=${mode}&policy=1&src=voyage-chine&coordinate=wgs84&callnative=1`;
}

/** Gros bouton « Y aller à pied » : ouvre Amap en mode piéton depuis ma position. */
export function boutonPied(p, { compact = false } = {}) {
  if (p?.lat == null) return null;
  return h('a', { class: (compact ? 'btn secondary' : 'btn block btn-pied') + ' press', href: amapUrl(p, 'walk'), target: '_blank', rel: 'noopener', onclick: (e) => e.stopPropagation() },
    compact ? '🚶 À pied' : [h('span', { class: 'pied-ic' }, '🚶'), h('span', null, 'Y aller à pied'), h('span', { class: 'pied-sub' }, 'Amap')]);
}
/** Didi n'accepte pas de destination par lien : on copie l'adresse chinoise puis on ouvre l'app. */
export async function openDidi(p) {
  const txt = p.adresseZh || p.nomZh || '';
  try { await navigator.clipboard.writeText(txt); toast('Adresse copiée : colle-la comme destination dans Didi'); }
  catch { toast('Ouvre Didi et saisis l’adresse affichée'); }
  setTimeout(() => { location.href = 'diditaxi://'; }, 350);
}

function actions(p) {
  const btn = (ic, label, props) => h(props.href ? 'a' : 'button', { class: 'action press', ...props }, h('span', { class: 'action-ic' }, ic), h('span', null, label));
  return h('div', { class: 'stack', style: { gap: '10px' } },
    boutonPied(p),
    h('div', { class: 'actions' + (p.site ? ' four' : '') },
      btn('🚇', 'Métro', { href: amapUrl(p, 'bus'), target: '_blank', rel: 'noopener' }),
      btn('🚖', 'Didi', { onclick: () => openDidi(p) }),
      btn('🀄', 'Taxi', { onclick: () => taxi(p) }),
      p.site ? btn('🌐', siteLabel(p.site), { href: p.site, target: '_blank', rel: 'noopener' }) : null));
}

/** Nom court du site d'information d'un lieu. */
export function siteLabel(url) {
  if (/wikipedia\.org/.test(url)) return 'Wikipédia';
  if (/bing\.com\/search/.test(url)) return 'Infos web';
  return 'Site web';
}

/** Gros lien « En savoir plus » dans la fiche. */
function lienSite(p) {
  if (!p.site) return null;
  let host = '';
  try { host = new URL(p.site).hostname.replace(/^www\./, ''); } catch { /* lien invalide */ }
  return h('a', { class: 'site-link press', href: p.site, target: '_blank', rel: 'noopener' },
    h('span', { class: 'site-ic' }, '🌐'),
    h('span', { class: 'grow' }, h('span', { class: 'site-t' }, 'En savoir plus'), h('span', { class: 'site-h' }, /bing\.com/.test(host) ? 'Recherche web (fonctionne en Chine)' : host)),
    icon('chevron', 'chev'));
}

function adresse(p) {
  if (!p.adresseZh) return null;
  return h('div', { class: 'card adresse' },
    h('div', { class: 'card-label' }, 'Adresse'),
    h('div', { class: 'zh adresse-zh selectable' }, p.adresseZh),
    h('button', {
      class: 'btn secondary small-btn press',
      onclick: async () => { try { await navigator.clipboard.writeText(p.adresseZh); toast('Adresse copiée'); } catch { toast('Copie impossible'); } },
    }, 'Copier'));
}

function infos(rows) {
  const r = rows.filter(([, val]) => val);
  if (!r.length) return null;
  return h('div', { class: 'list fiche-infos' }, r.map(([k, val]) => h('div', { class: 'row' }, h('div', { class: 'muted' }, k), h('div', { class: 'grow right' }, val))));
}

/** Zone de texte privée : stockée uniquement sur le téléphone. */
function prive(app, id, placeholder) {
  const ta = h('textarea', { class: 'prive-input', rows: 3, placeholder });
  app.store.get('prive', id).then((x) => { if (x?.texte) ta.value = x.texte; });
  let t;
  ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => app.store.set('prive', id, { texte: ta.value, maj: Date.now() }), 400); });
  return h('div', { class: 'card' }, h('div', { class: 'card-label' }, '🔒 Privé · seulement sur ce téléphone'), ta);
}

// ---------- Ouverture ----------
export function openFiche(app, id) {
  const it = app.voyage.byId.get(id);
  if (!it) return;
  if (it._type === 'vol') return ficheVol(app, it);
  if (it._type === 'hotel') return ficheHotel(app, it);
  return ficheLieu(app, it);
}

function ficheLieu(app, a) {
  const v = app.voyage, cat = v.cat(a.categorie), plan = v.planOf(a, app.etat);
  const fait = !!app.etat.get(a.id)?.fait;
  const estIdee = a._type === 'idee' && !plan.date;
  let s;
  const content = h('div', { class: 'stack' },
    h('div', { class: 'fiche-head' },
      h('div', { class: 'fiche-emoji', style: { '--c': cat.couleur } }, cat.emoji),
      h('div', { class: 'grow' },
        h('div', { class: 'chip', style: { '--c': cat.couleur } }, estIdee ? `Idée · ${cat.nom}` : cat.nom, plan.date ? tagStatut(a) : null),
        h('div', { class: 'fiche-nom' }, a.nom),
        a.nomZh ? h('div', { class: 'fiche-zh zh selectable' }, a.nomZh) : null),
      plan.date ? checkButton(fait, async (on) => { await app.patchEtat(a.id, { fait: on, faitLe: on ? new Date().toISOString() : null }); s.close(); }) : null),
    a.lat != null ? actions(a) : null,
    a.lat == null ? lienSite(a) : null,
    adresse(a),
    infos([
      ['Quand', plan.date ? h('span', null, `${fmtJourComplet(plan.date)}${plan.heure ? ' à ' + plan.heure : ''}`, a.provisoire ? h('span', { class: 'small muted' }, ' (à confirmer)') : null) : 'Pas encore placée'],
      ['Durée', a.duree ? fmtDuree(a.duree) : ''],
      ['Horaires', a.horaires],
      ['Prix', a.prix],
      ['Ville', v.villes.get(a.ville)?.nom],
    ]),
    a.notes ? h('div', { class: 'card notes selectable' }, a.notes) : null,
    lienSite(a),
    h('button', { class: 'btn secondary block press', onclick: () => choisirJour(app, a, () => s.close()) },
      estIdee ? '📅 Placer dans un jour' : '📅 Changer de jour ou d’heure'));
  s = sheet({ title: '', content });
}

function ficheHotel(app, x) {
  const nuits = diffDays(x.arrivee, x.depart);
  sheet({
    title: '',
    content: h('div', { class: 'stack' },
      h('div', { class: 'fiche-head' },
        h('div', { class: 'fiche-emoji', style: { '--c': '#ffffff' } }, '🛏️'),
        h('div', { class: 'grow' },
          h('div', { class: 'chip', style: { '--c': '#ffffff' } }, 'Hôtel'),
          h('div', { class: 'fiche-nom' }, x.nom),
          h('div', { class: 'fiche-zh zh selectable' }, x.nomZh))),
      actions(x),
      adresse(x),
      infos([
        ['Arrivée', fmtJourComplet(x.arrivee)],
        ['Départ', fmtJourComplet(x.depart)],
        ['Nuits', String(nuits)],
        ['Téléphone', x.tel ? h('a', { href: 'tel:' + x.tel.replace(/\s/g, '') }, x.tel) : ''],
      ]),
      x.notes ? h('div', { class: 'card notes selectable' }, x.notes) : null,
      lienSite(x),
      prive(app, x.id, 'Code de réservation, n° de chambre…')),
  });
}

function ficheVol(app, f) {
  const dur = Math.round((f.arr - f.dep) / 60000);
  const side = (lbl, a, d) => h('div', { class: 'vol-side' },
    h('div', { class: 'card-label' }, lbl),
    h('div', { class: 'vol-iata' }, a.iata),
    h('div', { class: 'vol-time' }, fmtHeure(d, a.fuseau)),
    h('div', { class: 'card-sub small' }, fmtJour(f[lbl === 'Départ' ? 'depart' : 'arrivee'].slice(0, 10))),
    h('div', { class: 'card-sub small' }, `${a.aeroport || a.ville}${a.terminal ? ' · terminal ' + a.terminal : ''}`),
    a.fuseau !== TZ_CN ? h('div', { class: 'card-sub small' }, `soit ${fmtHeure(d, TZ_CN)} en Chine`) : null);
  sheet({
    title: '',
    content: h('div', { class: 'stack' },
      h('div', { class: 'fiche-head' },
        h('div', { class: 'fiche-emoji', style: { '--c': '#3DF5FF' } }, '✈️'),
        h('div', { class: 'grow' },
          h('div', { class: 'chip', style: { '--c': '#3DF5FF' } }, f.compagnie, tagStatut(f)),
          h('div', { class: 'fiche-nom' }, f.statut === 'a-reserver' ? 'Vol à réserver' : `Vol ${f.numero}`),
          h('div', { class: 'card-sub' }, `${f.de.ville} → ${f.vers.ville} · ${fmtDuree(dur)}`))),
      h('div', { class: 'card' }, h('div', { class: 'grid-2' }, side('Départ', f.de, f.dep), side('Arrivée', f.vers, f.arr)),
        h('div', { class: 'card-sub small', style: { marginTop: '12px' } }, 'Heures locales de chaque aéroport.')),
      f.notes ? h('div', { class: 'card notes selectable' }, f.notes) : null,
      prive(app, f.id, 'Code de réservation, siège, bagages…')),
  });
}

// ---------- Placer / déplacer dans un jour ----------
function choisirJour(app, a, apres) {
  const v = app.voyage, plan = v.planOf(a, app.etat);
  const villeIdx = new Map([...v.villes.keys()].map((k, i) => [k, i]));
  let sel = plan.date || v.days.find((d) => v.villeForDate(d)?.id === a.ville) || v.days[0];
  const time = h('input', { type: 'time', class: 'time-input', value: plan.heure || '' });
  const grid = h('div', { class: 'daygrid' });
  const draw = () => grid.replaceChildren(...v.days.map((d) => {
    const ville = v.villeForDate(d);
    return h('button', {
      class: 'daychip press' + (d === sel ? ' on' : '') + (ville?.id === a.ville ? '' : ' dim'),
      style: { '--c': ville ? CITY_COLORS[villeIdx.get(ville.id) % CITY_COLORS.length] : 'var(--label-3)' },
      onclick: () => { sel = d; draw(); },
    }, h('span', { class: 'dc-j' }, `J${v.dayNumber(d)}`), h('span', { class: 'dc-n' }, d.slice(8).replace(/^0/, '')), h('span', { class: 'dc-m' }, fmtJourCourt(d).split(' ')[1] || ''));
  }));
  draw();
  let s;
  const save = async (planVal, msg) => { await app.patchEtat(a.id, { plan: planVal }); toast(msg); s.close(); apres?.(); };
  const estIdee = a._type === 'idee';
  const aOverride = app.etat.get(a.id)?.plan;
  s = sheet({
    title: estIdee && !plan.date ? 'Placer dans un jour' : 'Changer de jour',
    content: h('div', { class: 'stack' },
      h('div', { class: 'muted small' }, `Les jours en couleur sont à ${v.villes.get(a.ville)?.nom || 'la bonne ville'}.`),
      grid,
      h('label', { class: 'list' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, 'Heure (facultatif)'), time)),
      h('button', { class: 'btn block press', onclick: () => save({ date: sel, heure: time.value || null }, `Placé : ${fmtJour(sel)}${time.value ? ' à ' + time.value : ''}`) }, 'Enregistrer'),
      estIdee && plan.date ? h('button', { class: 'btn secondary block press', onclick: () => save({ date: null }, 'Remis dans les idées') }, 'Remettre dans les idées') : null,
      !estIdee && aOverride ? h('button', { class: 'btn secondary block press', onclick: () => save(undefined, 'Remis au jour prévu') }, 'Revenir au jour prévu') : null),
  });
}

export const CITY_COLORS = ['#3DF5FF', '#FF5AD9', '#FFD84D', '#4DFFA1'];
