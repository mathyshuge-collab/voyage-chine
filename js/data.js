// Lecture de data/voyage.json + calculs de dates et de fuseaux horaires.
// Règle : les heures du fichier sont toujours en heure LOCALE du lieu
// (fuseau de l'aéroport pour un vol, fuseau de la ville pour une activité).

export const TZ_CN = 'Asia/Shanghai';
export const TZ_CH = 'Europe/Zurich';

const partsFmt = new Map();
function parts(date, tz) {
  let f = partsFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    partsFmt.set(tz, f);
  }
  const o = {};
  for (const p of f.formatToParts(date)) if (p.type !== 'literal') o[p.type] = +p.value;
  if (o.hour === 24) o.hour = 0;
  return o;
}
/** Décalage du fuseau en minutes à un instant donné (ex. +480 pour la Chine). */
export function offsetMin(date, tz) {
  const p = parts(date, tz);
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60000;
}
/** Convertit une date + heure locales d'un fuseau en instant (Date). */
export function zoned(ymd, hm = '00:00', tz = TZ_CN) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [hh, mi] = (hm || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mi);
  const t1 = guess - offsetMin(new Date(guess), tz) * 60000;
  return new Date(guess - offsetMin(new Date(t1), tz) * 60000);
}
/** 'AAAA-MM-JJTHH:MM' + fuseau → Date */
export const zonedLocal = (local, tz) => zoned(local.slice(0, 10), local.slice(11, 16), tz);
/** Date du jour (AAAA-MM-JJ) dans un fuseau. */
export function ymdIn(date, tz) {
  const p = parts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export function diffDays(a, b) {
  const t = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 864e5);
}

// ---------- Formatage en français ----------
const fmtCache = new Map();
function fmt(opts) {
  const k = JSON.stringify(opts);
  let f = fmtCache.get(k);
  if (!f) { f = new Intl.DateTimeFormat('fr-CH', opts); fmtCache.set(k, f); }
  return f;
}
export const fmtHeure = (date, tz) => fmt({ timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(date);
export const fmtJourLong = (date, tz) => fmt({ timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(date);
const ymdDate = (ymd) => new Date(ymd + 'T12:00:00Z');
export const fmtJour = (ymd) => fmt({ timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(ymdDate(ymd));
export const fmtJourCourt = (ymd) => fmt({ timeZone: 'UTC', day: 'numeric', month: 'short' }).format(ymdDate(ymd));
export const fmtJourComplet = (ymd) => fmt({ timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(ymdDate(ymd));
export function fmtDuree(min) {
  if (min == null) return '';
  if (min < 60) return `${Math.round(min)} min`;
  const hh = Math.floor(min / 60), mm = Math.round(min % 60);
  return mm ? `${hh} h ${String(mm).padStart(2, '0')}` : `${hh} h`;
}
export function fmtUtc(tz, date = new Date()) {
  const o = offsetMin(date, tz) / 60;
  return `UTC${o >= 0 ? '+' : '−'}${Math.abs(o)}`;
}

// ---------- Modèle du voyage ----------
export async function loadVoyage() {
  const r = await fetch('data/voyage.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('voyage.json : ' + r.status);
  return new Voyage(await r.json());
}

export class Voyage {
  constructor(raw) {
    this.raw = raw;
    this.info = raw.voyage;
    this.categories = raw.categories || [];
    this.cats = new Map(this.categories.map((c) => [c.id, c]));
    this.villes = new Map((raw.villes || []).map((v) => [v.id, v]));
    this.vols = (raw.vols || []).map((v) => ({
      ...v, _type: 'vol',
      dep: zonedLocal(v.depart, v.de.fuseau),
      arr: zonedLocal(v.arrivee, v.vers.fuseau),
    })).sort((a, b) => a.dep - b.dep);
    this.hotels = (raw.hotels || []).map((x) => ({ ...x, _type: 'hotel' })).sort((a, b) => a.arrivee.localeCompare(b.arrivee));
    this.activites = (raw.activites || []).map((x) => ({ ...x, _type: 'activite' }));
    this.idees = (raw.idees || []).map((x) => ({ ...x, _type: 'idee' }));
    this.rappels = (raw.rappels || []).map((x) => ({ ...x, _type: 'rappel' }));
    this.notesJours = raw.jours || {};
    const aff = raw.affichage || {};
    this.couleurIdees = aff.couleurIdees || '#EEF3FA';
    this.couleurHotels = aff.couleurHotels || '#FFFFFF';
    this.byId = new Map();
    for (const x of [...this.vols, ...this.hotels, ...this.activites, ...this.idees]) this.byId.set(x.id, x);
    this.days = [];
    for (let d = this.info.debut; d <= this.info.fin; d = addDays(d, 1)) this.days.push(d);
  }

  cat(id) { return this.cats.get(id) || { id, nom: id, emoji: '📍', couleur: '#8E8E93' }; }
  tzOf(item) { return this.villes.get(item?.ville)?.fuseau || TZ_CN; }

  /** Début / fin réels du voyage (premier départ, dernière arrivée). */
  get start() { return this.vols[0]?.dep || zoned(this.info.debut, '00:00', this.info.fuseauDomicile || TZ_CH); }
  get end() { return this.vols.at(-1)?.arr || zoned(this.info.fin, '23:59', TZ_CN); }

  /** Avant, pendant ou après le voyage. */
  phase(now) {
    if (now < this.start) return { type: 'avant', jours: Math.ceil((this.start - now) / 864e5) };
    if (now > this.end) return { type: 'apres' };
    let date = ymdIn(now, TZ_CN);
    if (date < this.info.debut) date = this.info.debut;
    if (date > this.info.fin) date = this.info.fin;
    return { type: 'pendant', date, jour: this.dayNumber(date) };
  }
  dayNumber(ymd) { return diffDays(this.info.debut, ymd) + 1; }

  hotelForNight(ymd) { return this.hotels.find((x) => x.arrivee <= ymd && ymd < x.depart) || null; }
  villeForDate(ymd) {
    const h = this.hotelForNight(ymd) || this.hotels.find((x) => x.depart === ymd);
    if (h) return this.villes.get(h.ville) || null;
    const f = [...this.vols].reverse().find((v) => ymdIn(v.arr, v.vers.fuseau) <= ymd);
    return f ? [...this.villes.values()].find((c) => c.nom === f.vers.ville) || null : null;
  }
  volsForDate(ymd) {
    return this.vols.filter((v) => ymdIn(v.dep, v.de.fuseau) === ymd || ymdIn(v.arr, v.vers.fuseau) === ymd);
  }

  /** Date et heure effectives d'un élément (en tenant compte des déplacements faits sur le téléphone). */
  planOf(item, etat) {
    const p = etat?.get(item.id)?.plan;
    if (p && 'date' in p) return { date: p.date || null, heure: p.heure ?? item.heure ?? null };
    return { date: item.date || null, heure: item.heure || null };
  }
  /** Activités (et idées placées) d'un jour, triées par heure. */
  itemsForDate(ymd, etat) {
    const out = [];
    for (const a of [...this.activites, ...this.idees]) {
      const p = this.planOf(a, etat);
      if (p.date === ymd) out.push({ ...a, date: p.date, heure: p.heure });
    }
    return out.sort((a, b) => (a.heure || '99:99').localeCompare(b.heure || '99:99') || (a.ordre ?? 0) - (b.ordre ?? 0));
  }
  /** Idées pas encore placées dans un jour. */
  ideesLibres(etat) { return this.idees.filter((a) => !this.planOf(a, etat).date); }
  startOf(item) { return item.date && item.heure ? zoned(item.date, item.heure, this.tzOf(item)) : null; }

  /** Villes où l'on dort (dans l'ordre, sans doublon) : pas les excursions d'un jour. */
  villesEtapes() {
    const seen = new Map();
    for (const e of this.etapes()) if (!seen.has(e.ville.id)) seen.set(e.ville.id, e.ville);
    return seen.size ? [...seen.values()] : [...this.villes.values()];
  }

  /** Étapes du voyage (ville par ville) déduites des hôtels, ou à défaut des vols. */
  etapes() {
    if (!this.hotels.length) return this.etapesParVols();
    const out = [];
    for (const x of this.hotels) {
      const last = out.at(-1);
      if (last && last.ville.id === x.ville && last.au === x.arrivee) { last.au = x.depart; last.hotels.push(x); continue; }
      out.push({ ville: this.villes.get(x.ville) || { id: x.ville, nom: x.ville }, du: x.arrivee, au: x.depart, hotels: [x] });
    }
    return out.map((e) => ({ ...e, nuits: diffDays(e.du, e.au) }));
  }

  /** Sans hôtel : une étape par arrivée dans une ville du voyage, jusqu'au vol suivant. */
  etapesParVols() {
    const parNom = new Map([...this.villes.values()].map((c) => [c.nom, c]));
    const out = [];
    this.vols.forEach((f, i) => {
      const ville = parNom.get(f.vers.ville);
      if (!ville) return;
      const suivant = this.vols[i + 1];
      const du = ymdIn(f.arr, f.vers.fuseau);
      let au = suivant ? ymdIn(suivant.dep, suivant.de.fuseau) : this.info.fin;
      // vol de nuit (avant 6 h) : la dernière nuit est celle de la veille
      if (suivant && +suivant.depart.slice(11, 13) < 6) au = addDays(au, -1);
      if (au > du) out.push({ ville, du, au, nuits: diffDays(du, au), hotels: [] });
    });
    return out;
  }
}
