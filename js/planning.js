// Programme d'une journée (vols, hôtels, activités dans l'ordre, avec trajets estimés)
// et prochaines étapes avec l'heure conseillée de départ.
import { estimate } from './trajet.js';
import { addDays, zoned, ymdIn, fmtHeure } from './data.js';

const pt = (o) => (o && typeof o.lat === 'number' && typeof o.lng === 'number') ? { lat: o.lat, lng: o.lng } : null;
const ORDER = { checkout: 0, vol: 1, checkin: 2, rappel: 3, activite: 4 };
const MIN = 60000;

/** Marge avant un vol : 3 h à l'international, 2 h en vol intérieur (+ trajet jusqu'à l'aéroport). */
export const margeVol = (f) => (f.de.fuseau !== f.vers.fuseau ? 180 : 120);

export function programme(v, etat, date) {
  const items = [];
  const vols = v.volsForDate(date);
  const firstDep = vols.find((f) => ymdIn(f.dep, f.de.fuseau) === date)?.dep;
  const lastArr = [...vols].reverse().find((f) => ymdIn(f.arr, f.vers.fuseau) === date)?.arr;

  for (const f of vols) {
    const depHere = ymdIn(f.dep, f.de.fuseau) === date;
    const arrHere = ymdIn(f.arr, f.vers.fuseau) === date;
    items.push({
      kind: 'vol', id: f.id, ref: f, depHere, arrHere,
      at: depHere ? f.dep : f.arr,
      heure: depHere ? fmtHeure(f.dep, f.de.fuseau) : fmtHeure(f.arr, f.vers.fuseau),
      in: depHere ? pt(f.de) : null, out: pt(f.vers),
    });
  }
  for (const hot of v.hotels) {
    const tz = v.tzOf(hot);
    if (hot.depart === date) {
      let at = zoned(date, hot.checkout || '12:00', tz);
      if (firstDep && firstDep - margeVol(vols[0]) * MIN - 30 * MIN < at) at = new Date(firstDep - (margeVol(vols[0]) + 30) * MIN);
      items.push({ kind: 'checkout', id: hot.id + ':out', ref: hot, at, heure: fmtHeure(at, tz), in: pt(hot), out: pt(hot) });
    }
    if (hot.arrivee === date) {
      let at = zoned(date, hot.checkin || '15:00', tz);
      if (lastArr) at = new Date(lastArr.getTime() + 75 * MIN); // dépôt des bagages en arrivant
      items.push({ kind: 'checkin', id: hot.id + ':in', ref: hot, at, heure: fmtHeure(at, tz), in: pt(hot), out: pt(hot) });
    }
  }
  for (const a of v.itemsForDate(date, etat)) {
    items.push({
      kind: 'activite', id: a.id, ref: a, heure: a.heure || null,
      at: a.heure ? zoned(date, a.heure, v.tzOf(a)) : null,
      in: pt(a), out: pt(a),
    });
  }

  for (const r of v.rappels) {
    if (r.date !== date) continue;
    items.push({ kind: 'rappel', id: r.id, ref: r, heure: r.heure, at: zoned(date, r.heure, v.tzOf(r)), in: null, out: null });
  }

  const timed = items.filter((i) => i.at).sort((a, b) => a.at - b.at || ORDER[a.kind] - ORDER[b.kind]);
  const untimed = items.filter((i) => !i.at);

  // Trajets : depuis l'hôtel de la nuit précédente, puis d'étape en étape.
  let prev = pt(v.hotelForNight(addDays(date, -1)));
  for (const it of timed) {
    if (prev && it.in) it.trajet = estimate(prev, it.in);
    if (it.out) prev = it.out;
  }
  return { timed, untimed };
}

/** Heure conseillée pour partir vers une étape. Un rappel lié à un vol (champ « lie ») fixe l'heure de départ. */
export function leaveAt(it, v) {
  if (it.kind === 'activite') return new Date(it.at - ((it.trajet?.min ?? 0) + 5) * MIN);
  if (it.kind === 'rappel') return it.at;
  if (it.kind === 'vol' && it.depHere) {
    const r = v?.rappels.find((x) => x.lie === it.ref.id);
    if (r) return zoned(r.date, r.heure, v.tzOf(r));
    return new Date(it.at - (margeVol(it.ref) + (it.trajet?.min ?? 45)) * MIN);
  }
  return null;
}

/** Étapes à venir (aujourd'hui et demain), avec l'heure de départ conseillée. */
export function prochains(v, etat, now) {
  const ph = v.phase(now);
  if (ph.type === 'apres') return [];
  const d0 = ph.type === 'pendant' ? ph.date : v.info.debut;
  const out = [];
  for (const d of [d0, addDays(d0, 1)]) {
    if (d > v.info.fin) break;
    for (const it of programme(v, etat, d).timed) {
      if (it.kind === 'checkin' || it.kind === 'checkout') continue;
      if (it.kind === 'vol' && !it.depHere) continue;
      if (it.kind === 'rappel' && it.ref.lie) continue; // déjà porté par le vol lié
      if (it.at <= now) continue;
      if (etat.get(it.ref.id)?.fait) continue;
      out.push({ ...it, date: d, leaveAt: leaveAt(it, v) });
    }
  }
  return out;
}

/** Activité en cours (commencée, pas encore terminée selon sa durée). */
export function enCours(v, etat, now) {
  const ph = v.phase(now);
  if (ph.type !== 'pendant') return null;
  return programme(v, etat, ph.date).timed.find((it) => it.kind === 'activite' && it.at <= now
    && now < it.at.getTime() + (it.ref.duree || 60) * MIN && !etat.get(it.ref.id)?.fait) || null;
}
