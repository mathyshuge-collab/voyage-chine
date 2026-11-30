// Onglet « Souvenirs » : journal (une photo et quelques lignes par jour) + récap façon « Wrapped ».
import { h, shell, icon, sheet, toast, segmented, play } from '../ui.js';
import { fmtJour, fmtJourComplet, fmtJourCourt, fmtDuree, ymdIn, TZ_CN } from '../data.js';
import { programme } from '../planning.js';
import { distanceKm } from '../trajet.js';
import { getTaux, fmtCHF, fmtCNY } from '../taux.js';
import { ouvrirSauvegarde } from '../sauvegarde.js';
import { kmPied, pourcentages, tracePoints } from '../decouverte.js';
import { statsPlats } from '../menus.js';

let S = null;

export default {
  mount(root, app) {
    const v = app.voyage;
    S = { app, mode: v.phase(app.now()).type === 'apres' ? 'recap' : 'journal', urls: [], ...shell(root, { title: 'Souvenirs' }) };
    S.sub.textContent = `${fmtJourCourt(v.info.debut)} → ${fmtJourCourt(v.info.fin)}`;
    render();
  },
  onShow() { render().then(() => play(S.body)); },
};

async function render() {
  const seg = segmented([['journal', 'Journal'], ['recap', 'Récap']], S.mode, (m) => { S.mode = m; render(); });
  const content = S.mode === 'journal' ? await journal() : await recapCard();
  const app = S.app, derniere = app.reglages.derniereSauvegarde;
  S.body.replaceChildren(seg, content,
    h('button', { class: 'row card press', style: { width: '100%', textAlign: 'left' }, onclick: () => ouvrirSauvegarde(app) },
      h('div', { class: 'emoji' }, '💾'),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Sauvegarde'), h('div', { class: 'sub' }, derniere ? `Dernière : ${new Date(derniere).toLocaleDateString('fr-CH')}` : 'Exporter les données du téléphone')),
      icon('chevron', 'chev')));
}

// ------------------------------------------------------------------ Journal
async function journal() {
  const { app } = S, v = app.voyage;
  S.urls.splice(0).forEach(URL.revokeObjectURL);
  const entries = new Map((await app.store.all('journal')).map(({ key, value }) => [key, value]));
  const today = ymdIn(app.now(), TZ_CN);
  return h('div', { class: 'stack' }, v.days.map((d) => {
    const e = entries.get(d), ville = v.villeForDate(d);
    let photo = null;
    if (e?.photo) { const u = URL.createObjectURL(e.photo); S.urls.push(u); photo = h('img', { class: 'journal-photo', src: u, alt: '' }); }
    return h('button', { class: 'card press journal-card' + (d === today ? ' today' : '') + (d > today && !e ? ' futur' : ''), onclick: () => editer(d) },
      photo,
      h('div', { class: 'journal-body' },
        h('div', { class: 'card-label' }, `Jour ${v.dayNumber(d)} · ${fmtJour(d)}${ville ? ' · ' + ville.nom : ''}`),
        e?.texte ? h('div', { class: 'journal-text' }, e.texte) : h('div', { class: 'muted' }, d > today ? 'À venir' : '＋ Ajouter un souvenir')));
  }));
}

/** Réduit une photo (1600 px max, JPEG) pour ne pas remplir le téléphone. */
async function compresser(file, max = 1600, q = 0.82) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', q));
  } catch { return new Blob([await file.arrayBuffer()], { type: file.type }); }
  finally { URL.revokeObjectURL(url); }
}

async function editer(d) {
  const { app } = S, v = app.voyage;
  let e = (await app.store.get('journal', d)) || { texte: '', photo: null };
  let url = null;
  const zone = h('div', { class: 'journal-edit-photo' });
  const input = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  const save = () => app.store.set('journal', d, { ...e, maj: Date.now() });
  const drawPhoto = () => {
    if (url) URL.revokeObjectURL(url);
    url = e.photo ? URL.createObjectURL(e.photo) : null;
    zone.replaceChildren(url
      ? h('div', { class: 'photo-wrap' }, h('img', { src: url, alt: '' }),
        h('div', { class: 'photo-actions' },
          h('button', { class: 'btn secondary press', onclick: () => input.click() }, 'Changer'),
          h('button', { class: 'btn danger press', onclick: async () => { e = { ...e, photo: null }; await save(); drawPhoto(); } }, 'Retirer')))
      : h('button', { class: 'photo-add press', onclick: () => input.click() }, h('span', { class: 'tile-emoji' }, '📷'), h('span', null, 'Ajouter la photo du jour')));
  };
  input.addEventListener('change', async () => {
    const f = input.files[0]; input.value = '';
    if (!f) return;
    e = { ...e, photo: await compresser(f) };
    await save(); drawPhoto(); toast('Photo enregistrée');
  });
  const ta = h('textarea', { class: 'prive-input journal-ta', rows: 7, placeholder: 'Ce qu’on a fait, mangé, vu, ressenti…' });
  ta.value = e.texte || '';
  let t;
  ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { e = { ...e, texte: ta.value }; save(); }, 400); });
  drawPhoto();
  sheet({
    title: `Jour ${v.dayNumber(d)}`,
    content: h('div', { class: 'stack' },
      h('div', { class: 'muted' }, fmtJourComplet(d) + (v.villeForDate(d) ? ' · ' + v.villeForDate(d).nom : '')),
      zone, input, ta,
      h('div', { class: 'muted small' }, '🔒 Enregistré automatiquement, uniquement sur ce téléphone.')),
    onClose: () => { clearTimeout(t); e = { ...e, texte: ta.value }; save().then(render); if (url) URL.revokeObjectURL(url); },
  });
}

// ------------------------------------------------------------------ Récap
async function stats() {
  const { app } = S, v = app.voyage, now = app.now();
  const ph = v.phase(now);
  const today = ph.type === 'apres' ? v.info.fin : ph.type === 'avant' ? null : ph.date;
  const volsFaits = v.vols.filter((f) => f.arr <= now);
  const kmVol = volsFaits.reduce((s, f) => s + distanceKm(f.de, f.vers), 0);
  const hVol = volsFaits.reduce((s, f) => s + (f.arr - f.dep) / 60000, 0);
  let kmSol = 0;
  const parCat = new Map();
  let lieux = 0;
  if (today) for (const d of v.days.filter((x) => x <= today)) {
    for (const it of programme(v, app.etat, d).timed) {
      const fait = it.kind === 'activite' ? !!app.etat.get(it.ref.id)?.fait : it.kind !== 'vol' && (d < today || it.at <= now);
      if (it.trajet && fait) kmSol += it.trajet.km * 1.35;
      if (it.kind === 'activite' && fait) { lieux++; parCat.set(it.ref.categorie, (parCat.get(it.ref.categorie) || 0) + 1); }
    }
  }
  const taux = await getTaux();
  const deps = (await app.store.all('depenses')).map((x) => x.value);
  const toCHF = (d) => (d.devise === 'CHF' ? d.montant : d.montant / taux.cnyParChf) / (d.partagee ? 2 : 1);
  const totCHF = deps.reduce((s, d) => s + toCHF(d), 0);
  const depCat = new Map();
  for (const d of deps) depCat.set(d.categorie, (depCat.get(d.categorie) || 0) + toCHF(d));
  const journalE = (await app.store.all('journal')).filter((x) => x.value.texte || x.value.photo);
  const photos = journalE.filter((x) => x.value.photo).sort((a, b) => a.key.localeCompare(b.key)).map((x) => x.value.photo);
  const joursPasses = today ? v.days.filter((x) => x <= today).length : 0;
  const villes = new Set(v.days.filter((d) => !today || d <= today).map((d) => v.villeForDate(d)?.id).filter(Boolean));
  const topCat = [...parCat].sort((a, b) => b[1] - a[1])[0];
  const topDep = [...depCat].sort((a, b) => b[1] - a[1])[0];
  const pied = kmPied(), decouv = pourcentages(v).filter((x) => x.pct > 0 || tracePoints().length);
  const plats = await statsPlats(app);
  return { pied, decouv, trace: tracePoints().length, plats, ph, kmVol, hVol, nVols: volsFaits.length, kmSol, lieux, topCat, totCHF, cny: totCHF * taux.cnyParChf, topDep, joursPasses, nJours: v.days.length, villes: villes.size, nJournal: journalE.length, photos };
}

const DEP_NOMS = { bouffe: 'Repas', transport: 'Transport', hebergement: 'Hébergement', visite: 'Visites', shopping: 'Shopping', autre: 'Autre' };
const km = (x) => Math.round(x).toLocaleString('fr-CH');

async function recapCard() {
  const s = await stats();
  const etat = s.ph.type === 'apres' ? 'Ton voyage est terminé : voici le récap.' : s.ph.type === 'avant' ? 'Le récap se remplira au fil du voyage. Aperçu disponible dès maintenant.' : `Aperçu après ${s.joursPasses} jour${s.joursPasses > 1 ? 's' : ''} ; le récap complet sera prêt le dernier jour.`;
  return h('div', { class: 'stack' },
    h('button', { class: 'card hero press wrapped-teaser', onclick: () => wrapped(s) },
      h('div', { class: 'card-label' }, 'Chine 2026 · Wrapped'),
      h('div', { class: 'card-title', style: { fontSize: '30px' } }, '▶︎ Lancer le récap'),
      h('div', { class: 'card-sub' }, etat)),
    h('div', { class: 'card' }, h('div', { class: 'grid-2 recap-grid' },
      stat(`${km(s.kmVol)} km`, 'en avion'), stat(`${km(s.kmSol)} km`, 'sur place (estimé)'),
      stat(s.lieux, 'lieux visités'), stat(fmtCHF(s.totCHF), 'dépensés (ma part)'),
      stat(s.nVols, 'vols'), stat(s.nJournal, 'jours dans le journal'),
      stat(`${s.pied.toFixed(1).replace('.', ',')} km`, 'à pied (trace GPS)'), stat(s.plats.goutes, 'plats goûtés'))),
    s.trace ? h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Carte à découvrir'),
      h('div', { class: 'stack', style: { gap: '10px' } }, s.decouv.map((x) => h('div', null,
        h('div', { class: 'decouv-l' }, h('span', null, x.ville.nom), h('span', null, `${x.pct.toFixed(1).replace('.', ',')} %`)),
        h('div', { class: 'progress' }, h('span', { style: { width: Math.min(100, x.pct) + '%' } })))))) :
      h('div', { class: 'card muted small' }, '🌫️ Active « Carte à découvrir » dans les réglages (roue dentée) pour suivre les kilomètres à pied et les zones découvertes.'));
}
const stat = (n, l) => h('div', { class: 'stat', style: { textAlign: 'left' } }, h('div', { class: 'n', style: { fontSize: '24px' } }, n), h('div', { class: 'l' }, l));

/** Récap plein écran, façon « stories » : touche à droite / à gauche pour avancer / reculer. */
function wrapped(s) {
  const { app } = S, v = app.voyage;
  const cat = s.topCat ? v.cat(s.topCat[0]) : null;
  const urls = s.photos.slice(0, 6).map((b) => URL.createObjectURL(b));
  const slides = [
    { bg: ['#1d4ed8', '#7c3aed'], big: 'Chine 2026', sub: `${s.nJours} jours · ${[...v.villes.values()].map((c) => c.nom).join(' & ')}`, small: 'Ton voyage en quelques chiffres' },
    { bg: ['#0891b2', '#1e3a8a'], emoji: '✈️', big: `${km(s.kmVol)} km`, sub: `en avion · ${s.nVols} vol${s.nVols > 1 ? 's' : ''}`, small: s.hVol ? `${fmtDuree(s.hVol)} dans les airs` : '' },
    { bg: ['#059669', '#0f766e'], emoji: '🚶', big: `${km(s.kmSol)} km`, sub: 'parcourus sur place', small: 'estimation d’après les trajets entre les étapes' },
    { bg: ['#db2777', '#7c3aed'], emoji: '📍', big: String(s.lieux), sub: `lieu${s.lieux > 1 ? 'x' : ''} visité${s.lieux > 1 ? 's' : ''}`, small: cat ? `surtout ${cat.emoji} ${cat.nom} (${s.topCat[1]})` : '' },
    { bg: ['#ea580c', '#b91c1c'], emoji: '💰', big: fmtCHF(s.totCHF), sub: `≈ ${fmtCNY(s.cny)} · ma part`, small: s.topDep ? `poste n° 1 : ${DEP_NOMS[s.topDep[0]] || s.topDep[0]}${s.joursPasses ? ` · ${fmtCHF(s.totCHF / s.joursPasses)} par jour` : ''}` : '' },
    s.trace ? { bg: ['#0f766e', '#1e1b4b'], emoji: '🌫️', big: `${s.pied.toFixed(1).replace('.', ',')} km`, sub: 'à pied, d’après ta trace', small: s.decouv.filter((x) => x.pct >= 0.5).map((x) => `${x.ville.nom} découverte à ${Math.round(x.pct)} %`).join(' · ') } : null,
    s.plats.goutes ? { bg: ['#c2410c', '#831843'], emoji: '🥢', big: String(s.plats.goutes), sub: `plat${s.plats.goutes > 1 ? 's' : ''} goûté${s.plats.goutes > 1 ? 's' : ''}`, small: s.plats.coeur ? `coup de cœur : ${s.plats.coeur.zh} · ${s.plats.coeur.fr}` : '' } : null,
    { bg: ['#4338ca', '#0f172a'], emoji: '📸', big: String(s.nJournal), sub: `jour${s.nJournal > 1 ? 's' : ''} raconté${s.nJournal > 1 ? 's' : ''} dans le journal`, photos: urls },
    { bg: ['#111827', '#7f1d1d'], big: '再见', sub: 'zàijiàn · à bientôt, la Chine', share: true },
  ].filter(Boolean);
  let i = 0, timer = null;
  const bars = h('div', { class: 'w-bars' }, slides.map(() => h('div', { class: 'w-bar' }, h('span'))));
  const stage = h('div', { class: 'w-stage' });
  const ov = h('div', { class: 'wrapped' }, stage, bars, h('button', { class: 'viewer-btn w-close press', 'aria-label': 'Fermer', onclick: (e) => { e.stopPropagation(); close(); } }, icon('xmark')));
  document.body.append(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('show')));
  const texte = () => `Chine 2026 : ${s.nJours} jours, ${km(s.kmVol)} km en avion, ${km(s.kmSol)} km sur place, ${s.lieux} lieux visités.`;
  function show(n) {
    i = Math.max(0, Math.min(slides.length - 1, n));
    const sl = slides[i];
    ov.style.background = `linear-gradient(160deg, ${sl.bg[0]}, ${sl.bg[1]})`;
    stage.replaceChildren(h('div', { class: 'w-slide' },
      sl.emoji ? h('div', { class: 'w-emoji' }, sl.emoji) : null,
      h('div', { class: 'w-big' + (sl.big.length > 6 ? ' long' : '') }, sl.big),
      h('div', { class: 'w-sub' }, sl.sub),
      sl.small ? h('div', { class: 'w-small' }, sl.small) : null,
      sl.photos?.length ? h('div', { class: 'w-photos' }, sl.photos.map((u) => h('img', { src: u, alt: '' }))) : null,
      sl.share && navigator.share ? h('button', { class: 'btn press w-share', onclick: (e) => { e.stopPropagation(); navigator.share({ text: texte() }).catch(() => {}); } }, 'Partager le résumé') : null));
    [...bars.children].forEach((b, k) => { b.className = 'w-bar' + (k < i ? ' done' : k === i ? ' cur' : ''); });
    clearTimeout(timer);
    if (i < slides.length - 1) timer = setTimeout(() => show(i + 1), 5000);
  }
  ov.addEventListener('click', (e) => { show(e.clientX > innerWidth / 3 ? i + 1 : i - 1); });
  function close() { clearTimeout(timer); ov.classList.remove('show'); setTimeout(() => { ov.remove(); urls.forEach(URL.revokeObjectURL); }, 350); }
  show(0);
}
