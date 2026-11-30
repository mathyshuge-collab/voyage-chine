// Tests automatiques (sans navigateur) : fuseaux horaires, vols, phases du voyage, planning, alertes.
// Usage : node scripts/test.mjs
import fs from 'node:fs';
import { Voyage, zoned, ymdIn, offsetMin, TZ_CN, TZ_CH } from '../js/data.js';
import { programme, prochains, leaveAt } from '../js/planning.js';
import { estimate } from '../js/trajet.js';

let ok = 0, ko = 0;
const t = (nom, cond, info = '') => { if (cond) ok++; else { ko++; console.error(`✗ ${nom} ${info}`); } };
const iso = (d) => d.toISOString().slice(0, 16) + 'Z';

// 1. Conversions de fuseaux
t('Genève UTC+1 en hiver', offsetMin(new Date('2026-12-24T12:00Z'), TZ_CH) === 60);
t('Genève UTC+2 en été', offsetMin(new Date('2026-07-01T12:00Z'), TZ_CH) === 120);
t('Chine UTC+8', offsetMin(new Date('2026-12-24T12:00Z'), TZ_CN) === 480);
t('17:05 Genève = 16:05 UTC', iso(zoned('2026-12-24', '17:05', TZ_CH)) === '2026-12-24T16:05Z');
t('00:50 Shanghai le 8 = 16:50 UTC le 7', iso(zoned('2027-01-08', '00:50', TZ_CN)) === '2027-01-07T16:50Z');
t('Passage d’heure de mars (Zurich)', iso(zoned('2027-03-28', '03:30', TZ_CH)) === '2027-03-28T01:30Z');
t('Date chinoise vs suisse', ymdIn(new Date('2026-12-24T20:00Z'), TZ_CN) === '2026-12-25' && ymdIn(new Date('2026-12-24T20:00Z'), TZ_CH) === '2026-12-24');

// 2. Les vrais vols de voyage.json
const raw = JSON.parse(fs.readFileSync(new URL('../data/voyage.json', import.meta.url), 'utf8'));
const v = new Voyage(raw);
const aller = v.byId.get('vol-aller'), retour = v.byId.get('vol-retour');
if (aller) t('Aller : 14 h 30 de vol', (aller.arr - aller.dep) / 60000 === 870, `(${(aller.arr - aller.dep) / 60000} min)`);
if (retour) t('Retour : 13 h de vol', (retour.arr - retour.dep) / 60000 === 780, `(${(retour.arr - retour.dep) / 60000} min)`);

// 3. Phases du voyage
t('Avant le départ', v.phase(new Date('2026-12-01T10:00Z')).type === 'avant');
t('Pendant : jour 1 dans l’avion', v.phase(new Date('2026-12-24T20:00Z')).type === 'pendant');
const p = v.phase(new Date('2026-12-27T02:00Z'));
t('27.12 10:00 Chine = jour 4', p.type === 'pendant' && p.date === '2026-12-27' && p.jour === 4, JSON.stringify(p));
t('Après le retour', v.phase(new Date('2027-01-08T08:00Z')).type === 'apres');
t('16 jours', v.days.length === 16);

// 4. Vol de retour de nuit : l'alerte de départ tombe le 7 au soir
if (retour) {
  const list = prochains(v, new Map(), zoned('2027-01-07', '18:00', TZ_CN));
  const r = list.find((x) => x.id === 'vol-retour');
  t('Le vol retour apparaît dès le 7 au soir', !!r);
  if (r) t('Partir à 21:30 le 7 (rappel lié au vol)', iso(r.leaveAt) === '2027-01-07T13:30Z', iso(r.leaveAt));
  t('Le rappel apparaît dans l’agenda du 7', programme(v, new Map(), '2027-01-07').timed.some((x) => x.kind === 'rappel'));
}

// 5. Planning avec données fictives (copie en mémoire, le fichier n'est pas modifié)
const demo = new Voyage({
  ...raw,
  vols: raw.vols.filter((f) => f.id === 'vol-aller' || f.id === 'vol-retour'),
  hotels: [{ id: 'hot-t', nom: 'H', nomZh: 'H', adresseZh: 'x', ville: 'shanghai', lat: 31.2372, lng: 121.4876, arrivee: '2026-12-25', depart: '2027-01-02' }],
  activites: [
    { id: 'act-a', nom: 'A', categorie: 'visite', ville: 'shanghai', date: '2026-12-26', heure: '10:00', lat: 31.2397, lng: 121.4906 },
    { id: 'act-b', nom: 'B', categorie: 'bouffe', ville: 'shanghai', date: '2026-12-26', heure: '12:30', lat: 31.2273, lng: 121.4921 },
  ],
  idees: [{ id: 'idee-c', nom: 'C', categorie: 'visite', ville: 'shanghai', lat: 31.2063, lng: 121.438 }],
});
const prog = programme(demo, new Map(), '2026-12-26').timed;
t('Programme trié par heure', prog.map((x) => x.id).join() === 'act-a,act-b');
t('Trajet depuis l’hôtel calculé', prog[0].trajet && prog[0].trajet.mode === 'pied');
t('Heure de départ = début − trajet − 5 min', leaveAt(prog[1]).getTime() === prog[1].at.getTime() - (prog[1].trajet.min + 5) * 60000);
const etat = new Map([['idee-c', { plan: { date: '2026-12-26', heure: '16:00' } }]]);
t('Idée placée dans un jour', programme(demo, etat, '2026-12-26').timed.some((x) => x.id === 'idee-c'));
t('Idée placée retirée des idées libres', demo.ideesLibres(etat).length === 0);
t('Arrivée à l’hôtel après l’atterrissage', programme(demo, new Map(), '2026-12-25').timed.find((x) => x.kind === 'checkin')?.at > aller.arr);
t('Estimation à pied < 1,2 km', estimate({ lat: 31.23, lng: 121.49 }, { lat: 31.235, lng: 121.49 }).mode === 'pied');
t('Estimation taxi en ville', estimate({ lat: 31.23, lng: 121.49 }, { lat: 31.20, lng: 121.43 }).mode === 'taxi');

console.log(`${ko ? '✗' : '✓'} ${ok} tests réussis${ko ? `, ${ko} en échec` : ''}.`);
process.exit(ko ? 1 : 0);
