// Onglet « Pratique » : une grille de grosses tuiles, chacune ouvre une feuille.
import { h, shell, icon, sheet, taxi, toast, segmented, checkButton, toggleRow, play } from '../ui.js';
import { TZ_CN, ymdIn, fmtJour, fmtJourCourt } from '../data.js';
import { prochains } from '../planning.js';
import { getMeteo, meteoJour, wmo } from '../meteo.js';
import { getTaux, fmtCHF, fmtCNY } from '../taux.js';
import { viewer } from '../viewer.js';
import { amapUrl } from '../fiche.js';
import { ajouterHorsLigne } from '../horsligne.js';

let S = null;

export default {
  mount(root, app) {
    S = { app, ...shell(root, { title: 'Pratique' }) };
    const metro = app.voyage.raw.pratique?.metro || [];
    ajouterHorsLigne(metro.map((m) => m.fichier));
    render();
    app.on('meteo', render);
  },
  onShow() { render().then(() => play(S.body)); },
};

const P = () => S.app.voyage.raw.pratique || {};
const dateRef = (app) => { const ph = app.voyage.phase(app.now()); return ph.type === 'pendant' ? ph.date : null; };
const fmtTaille = (o) => o > 1e6 ? `${(o / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(o / 1e3))} Ko`;
const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function render() {
  const { app } = S;
  S.sub.textContent = 'Tout sous la main';
  const tile = (emoji, titre, sub, onclick, cls = '') => h('button', { class: 'tile card press ' + cls, onclick },
    h('div', { class: 'tile-emoji' }, emoji), h('div', { class: 'tile-title' }, titre), h('div', { class: 'tile-sub' }, sub || ''));

  const [docs, deps] = await Promise.all([app.store.all('documents').catch(() => []), app.store.all('depenses').catch(() => [])]);
  const chk = (P().checklists || []).flatMap((c) => c.items);
  const nChk = chk.filter((i) => app.etat.get(i.id)?.fait).length;

  S.body.replaceChildren(
    await meteoCard(app),
    tile('🀄', 'Mode taxi', 'Adresse en chinois, en très grand', () => ouvrirTaxi(app), 'tile-hero'),
    h('div', { class: 'grid-2' },
      tile('🆘', 'Urgence', 'Numéros, consulats, assurance', () => urgence(app), 'tile-red'),
      tile('💰', 'Budget', deps.length ? `${deps.length} dépense${deps.length > 1 ? 's' : ''}` : 'Dépenses et convertisseur', () => budget(app)),
      tile('📄', 'Documents', docs.length ? `${docs.length} sur le téléphone` : 'Billets, réservations', () => documents(app)),
      tile('✅', 'Check-lists', `${nChk} / ${chk.length} cochés`, () => checklists(app)),
      tile('🗣️', 'Phrases', 'Chinois + prononciation', () => phrases(app)),
      tile('🚇', 'Métro', 'Plans hors ligne', () => metro(app)),
    ),
    h('button', { class: 'row card press', style: { width: '100%', textAlign: 'left' }, onclick: async () => (await import('./carte.js')).ouvrirHorsLigne(app) },
      h('div', { class: 'emoji' }, '⬇️'), h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Préparer le hors-ligne'), h('div', { class: 'sub' }, 'Cartes et plans de métro')), icon('chevron', 'chev')));
}

// ------------------------------------------------------------------ Météo
async function meteoCard(app) {
  const v = app.voyage, villes = [...v.villes.values()];
  const m = await getMeteo(villes).catch(() => null);
  const d = dateRef(app);
  const ville = d && v.villeForDate(d);
  const montre = ville ? [ville] : v.villesEtapes().slice(0, 2);
  const jour = d || v.vols[0]?.arrivee.slice(0, 10) || v.info.debut;
  return h('button', { class: 'card press meteo-card', onclick: () => meteoSheet(app, m) },
    h('div', { class: 'card-label' }, d ? 'Météo du jour' : `Météo · ${fmtJourCourt(jour)}`),
    h('div', { class: 'meteo-row' }, montre.map((c) => {
      const j = meteoJour(m, c.id, jour);
      return h('div', { class: 'meteo-city' },
        h('div', { class: 'meteo-big' }, j ? `${j.normale ? '' : wmo(j.code).e + ' '}${Math.round(j.tmax)}°` : '—'),
        h('div', { class: 'small muted' }, `${c.nom}${j ? ` · min ${Math.round(j.tmin)}°` : ''}`),
        j?.normale ? h('div', { class: 'small muted' }, 'moyenne de saison') : null);
    })));
}

function meteoSheet(app, m) {
  const v = app.voyage;
  const d0 = ymdIn(app.now(), TZ_CN);
  const jours = v.days.filter((d) => d >= d0);
  const majTxt = m?.maj ? `Mis à jour le ${new Date(m.maj).toLocaleString('fr-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · Open-Meteo` : 'Pas encore de prévision téléchargée';
  sheet({
    title: 'Météo',
    content: h('div', { class: 'stack' },
      [...v.villes.values()].map((c) => h('div', { class: 'card' },
        h('div', { class: 'card-label' }, c.nom),
        h('div', { class: 'list' }, (jours.length ? jours : v.days).map((d) => {
          const j = meteoJour(m, c.id, d), here = v.villeForDate(d)?.id === c.id;
          return h('div', { class: 'row' + (here ? '' : ' dimrow') },
            h('div', { class: 'grow' }, fmtJour(d)),
            h('div', null, j ? (j.normale ? '≈' : wmo(j.code).e) : ''),
            h('div', { class: 'time', style: { minWidth: '84px', textAlign: 'right' } }, j ? `${Math.round(j.tmin)}° / ${Math.round(j.tmax)}°` : '—'),
            h('div', { class: 'small muted', style: { minWidth: '40px', textAlign: 'right' } }, j?.pluie != null ? `💧${j.pluie}%` : ''));
        })))),
      h('div', { class: 'muted small' }, majTxt + '. Prévisions disponibles 16 jours à l’avance ; avant, « ≈ » indique la moyenne de saison.')),
  });
}

// ------------------------------------------------------------------ Taxi
function ouvrirTaxi(app) {
  const v = app.voyage, d = dateRef(app);
  const choix = [];
  const hot = d && v.hotelForNight(d);
  if (hot) choix.push(['🛏️', 'Hôtel ce soir', hot]);
  const next = prochains(v, app.etat, app.now()).find((x) => x.kind === 'activite' && x.ref.adresseZh);
  if (next) choix.push(['➡️', 'Prochaine étape', next.ref]);
  if (choix.length === 1) return taxi(choix[0][2]);
  const autres = [...v.hotels, ...v.activites, ...v.idees].filter((x) => x.adresseZh && !choix.some((c) => c[2].id === x.id));
  const row = ([e, label, x]) => h('button', { class: 'row press', style: { width: '100%', textAlign: 'left' }, onclick: () => taxi(x) },
    h('div', { class: 'emoji' }, e), h('div', { class: 'grow' }, h('div', { class: 'title' }, label === x.nom ? x.nom : `${label} · ${x.nom}`), h('div', { class: 'sub zh' }, x.adresseZh)), icon('chevron', 'chev'));
  sheet({
    title: 'Mode taxi',
    content: h('div', { class: 'stack' },
      choix.length ? h('div', { class: 'list' }, choix.map(row)) : null,
      autres.length ? h('div', { class: 'list' }, autres.map((x) => row([x._type === 'hotel' ? '🛏️' : v.cat(x.categorie).emoji, x.nom, x]))) : null,
      !choix.length && !autres.length ? h('div', { class: 'card muted' }, 'Aucune adresse pour l’instant : elles apparaîtront ici dès que des hôtels ou activités seront ajoutés.') : null),
  });
}

// ------------------------------------------------------------------ Urgence
function urgence(app) {
  const v = app.voyage, p = P(), d = dateRef(app);
  const hot = d && v.hotelForNight(d);
  const tel = (n) => 'tel:' + n.replace(/[^\d+]/g, '');
  const ta = h('textarea', { class: 'prive-input', rows: 4, placeholder: 'Compagnie, n° de police, n° d’urgence 24 h…' });
  app.store.get('prive', 'assurance').then((x) => { if (x?.texte) ta.value = x.texte; });
  let t;
  ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => app.store.set('prive', 'assurance', { texte: ta.value, maj: Date.now() }), 400); });
  sheet({
    title: 'Urgence',
    content: h('div', { class: 'stack' },
      h('div', { class: 'grid-2' }, (p.urgences || []).map((u) => h('a', { class: 'sos press', href: tel(u.numero) },
        h('div', { class: 'sos-n' }, u.numero), h('div', { class: 'sos-l' }, u.nom), h('div', { class: 'sos-zh zh' }, u.zh)))),
      hot ? h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Mon hôtel ce soir'),
        h('div', { class: 'card-title' }, hot.nom), h('div', { class: 'zh adresse-zh selectable' }, hot.adresseZh),
        h('button', { class: 'btn secondary press', onclick: () => taxi(hot) }, '🀄 Mode taxi')) : null,
      h('div', { class: 'section-title' }, 'Représentations suisses'),
      (p.consulats || []).map((c) => h('div', { class: 'card' },
        h('div', { class: 'card-title', style: { fontSize: '18px' } }, c.nom),
        c.pour ? h('div', { class: 'card-sub small' }, c.pour) : null,
        c.adresse ? h('div', { class: 'small', style: { marginTop: '8px' } }, c.adresse) : null,
        c.adresseZh ? h('div', { class: 'zh selectable', style: { marginTop: '4px' } }, c.adresseZh) : null,
        c.horaires ? h('div', { class: 'small muted', style: { marginTop: '4px' } }, c.horaires) : null,
        h('div', { class: 'mini-actions' },
          h('a', { class: 'btn press', href: tel(c.tel) }, '📞 ' + c.tel),
          c.tel2 ? h('a', { class: 'btn secondary press', href: tel(c.tel2) }, c.tel2) : null,
          c.lat != null ? h('a', { class: 'btn secondary press', href: amapUrl({ ...c, nomZh: c.adresseZh }, 'car'), target: '_blank', rel: 'noopener' }, '🧭') : null),
        c.email ? h('div', { class: 'small', style: { marginTop: '10px' } }, h('a', { href: 'mailto:' + c.email }, c.email)) : null)),
      h('div', { class: 'muted small' }, `Source : ${p.sourceConsulats || 'eda.admin.ch'}.`),
      h('div', { class: 'card' }, h('div', { class: 'card-label' }, '🔒 Assurance voyage · seulement sur ce téléphone'), ta)),
  });
}

// ------------------------------------------------------------------ Documents
async function documents(app) {
  const list = h('div', { class: 'list doc-list' });
  const input = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, style: { display: 'none' } });
  input.addEventListener('change', async () => {
    for (const f of input.files) {
      const blob = new Blob([await f.arrayBuffer()], { type: f.type || 'application/octet-stream' });
      await app.store.set('documents', uid('doc'), { nom: f.name.replace(/\.[^.]+$/, ''), type: blob.type, taille: blob.size, blob, ajouteLe: new Date().toISOString(), lie: null });
    }
    input.value = '';
    toast('Document ajouté');
    draw(); render();
  });
  const urls = [];
  async function draw() {
    urls.splice(0).forEach(URL.revokeObjectURL);
    const all = (await app.store.all('documents')).sort((a, b) => b.value.ajouteLe.localeCompare(a.value.ajouteLe));
    if (!all.length) { list.replaceChildren(h('div', { class: 'row muted' }, 'Aucun document. Ajoute tes cartes d’embarquement, réservations, assurance…')); return; }
    list.replaceChildren(...all.map(({ key, value: d }) => {
      let thumb;
      if (d.type.startsWith('image/')) { const u = URL.createObjectURL(d.blob); urls.push(u); thumb = h('img', { class: 'doc-thumb', src: u, alt: '' }); }
      else thumb = h('div', { class: 'doc-thumb pdf' }, 'PDF');
      const lie = d.lie && app.voyage.byId.get(d.lie);
      return h('div', { class: 'row press', onclick: () => voirDoc(d) },
        thumb,
        h('div', { class: 'grow' }, h('div', { class: 'title' }, d.nom), h('div', { class: 'sub' }, [lie ? (lie.nom || 'Vol ' + lie.numero) : '', fmtTaille(d.taille || d.blob.size)].filter(Boolean).join(' · '))),
        h('button', { class: 'icon-btn press', 'aria-label': 'Options', onclick: (e) => { e.stopPropagation(); optionsDoc(key, d); } }, '⋯'));
    }));
  }
  function voirDoc(d) {
    const u = URL.createObjectURL(d.blob);
    const share = navigator.canShare?.({ files: [new File([d.blob], d.nom, { type: d.type })] })
      ? () => navigator.share({ files: [new File([d.blob], d.nom + (d.type === 'application/pdf' ? '.pdf' : ''), { type: d.type })] }).catch(() => {}) : null;
    viewer({ title: d.nom, src: u, iframe: !d.type.startsWith('image/'), onShare: share, onClose: () => URL.revokeObjectURL(u) });
  }
  function optionsDoc(key, d) {
    const v = app.voyage;
    const nom = h('input', { class: 'text-input', value: d.nom });
    const sel = h('select', { class: 'text-input' }, h('option', { value: '' }, '— Aucun —'),
      [...v.vols, ...v.hotels].map((x) => h('option', { value: x.id, selected: d.lie === x.id }, x._type === 'vol' ? `✈️ Vol ${x.numero} · ${fmtJourCourt(x.depart.slice(0, 10))}` : `🛏️ ${x.nom}`)));
    let s;
    s = sheet({
      title: 'Document',
      content: h('div', { class: 'stack' },
        h('label', { class: 'field' }, h('span', null, 'Nom'), nom),
        h('label', { class: 'field' }, h('span', null, 'Lié à'), sel),
        h('button', { class: 'btn block press', onclick: async () => { await app.store.set('documents', key, { ...d, nom: nom.value.trim() || d.nom, lie: sel.value || null }); s.close(); draw(); } }, 'Enregistrer'),
        h('button', { class: 'btn block danger press', onclick: async () => { if (!confirm(`Supprimer « ${d.nom} » de ce téléphone ? Impossible d’annuler.`)) return; await app.store.del('documents', key); s.close(); draw(); render(); } }, 'Supprimer')),
    });
  }
  sheet({
    title: 'Documents',
    content: h('div', { class: 'stack' },
      h('button', { class: 'btn block press', onclick: () => input.click() }, '＋ Ajouter une photo ou un PDF'), input,
      list,
      h('div', { class: 'muted small' }, '🔒 Stockés uniquement sur ce téléphone, consultables hors ligne. Pense à faire une sauvegarde (Souvenirs › Sauvegarde).')),
    onClose: () => urls.forEach(URL.revokeObjectURL),
  });
  draw();
}

// ------------------------------------------------------------------ Budget
const CAT_BUDGET = [['bouffe', '🥟', 'Repas'], ['transport', '🚕', 'Transport'], ['hebergement', '🛏️', 'Hébergement'], ['visite', '🎟️', 'Visites'], ['shopping', '🛍️', 'Shopping'], ['autre', '•', 'Autre']];

async function budget(app) {
  let taux = await getTaux();
  const toCHF = (dep) => dep.devise === 'CHF' ? dep.montant : dep.montant / taux.cnyParChf;
  const part = (dep) => toCHF(dep) / (dep.partagee ? 2 : 1);

  // Convertisseur
  const chf = h('input', { class: 'conv-input', inputmode: 'decimal', placeholder: '0' });
  const cny = h('input', { class: 'conv-input', inputmode: 'decimal', placeholder: '0' });
  const num = (s) => parseFloat(String(s).replace(',', '.').replace(/[^\d.]/g, '')) || 0;
  chf.addEventListener('input', () => { cny.value = chf.value ? (num(chf.value) * taux.cnyParChf).toFixed(0) : ''; });
  cny.addEventListener('input', () => { chf.value = cny.value ? (num(cny.value) / taux.cnyParChf).toFixed(2) : ''; });
  const tauxTxt = h('div', { class: 'small muted' });
  const majTaux = () => { tauxTxt.textContent = `1 CHF = ${taux.cnyParChf.toFixed(3).replace('.', ',')} ¥ · ${taux.defaut ? 'taux approximatif (pas encore de réseau)' : `${taux.source}${taux.date ? ', ' + taux.date : ''}`}`; };
  majTaux();
  getTaux({ force: true }).then((t) => { taux = t; majTaux(); draw(); });

  const totals = h('div', { class: 'card' });
  const list = h('div', { class: 'stack' });
  async function draw() {
    const all = (await app.store.all('depenses')).map((x) => ({ id: x.key, ...x.value })).sort((a, b) => b.date.localeCompare(a.date) || b.cree - a.cree);
    const tot = all.reduce((s, d) => s + part(d), 0), totPaye = all.reduce((s, d) => s + toCHF(d), 0);
    const today = dateRef(app) || ymdIn(app.now(), TZ_CN);
    const totJ = all.filter((d) => d.date === today).reduce((s, d) => s + part(d), 0);
    totals.replaceChildren(
      h('div', { class: 'grid-2' },
        h('div', null, h('div', { class: 'card-label' }, 'Aujourd’hui'), h('div', { class: 'big-num' }, fmtCHF(totJ)), h('div', { class: 'small muted' }, fmtCNY(totJ * taux.cnyParChf))),
        h('div', null, h('div', { class: 'card-label' }, 'Tout le voyage'), h('div', { class: 'big-num' }, fmtCHF(tot)), h('div', { class: 'small muted' }, fmtCNY(tot * taux.cnyParChf)))),
      h('div', { class: 'small muted', style: { marginTop: '10px' } }, `Ma part (dépenses partagées divisées par 2). Total payé : ${fmtCHF(totPaye)}.`));
    const parJour = new Map();
    for (const d of all) { if (!parJour.has(d.date)) parJour.set(d.date, []); parJour.get(d.date).push(d); }
    list.replaceChildren(...(all.length ? [...parJour].map(([date, deps]) => h('div', { class: 'card' },
      h('div', { class: 'card-label', style: { justifyContent: 'space-between' } }, h('span', null, fmtJour(date)), h('span', null, fmtCHF(deps.reduce((s, d) => s + part(d), 0)))),
      h('div', { class: 'list' }, deps.map((d) => {
        const c = CAT_BUDGET.find((x) => x[0] === d.categorie) || CAT_BUDGET.at(-1);
        return h('button', { class: 'row press', style: { width: '100%', textAlign: 'left' }, onclick: () => form(d) },
          h('div', { class: 'emoji' }, c[1]),
          h('div', { class: 'grow' }, h('div', { class: 'title' }, d.libelle || c[2]), h('div', { class: 'sub' }, `${d.devise === 'CHF' ? fmtCHF(d.montant) : fmtCNY(d.montant)}${d.partagee ? ' · partagée ÷2' : ''}`)),
          h('div', { class: 'time', style: { minWidth: 'auto' } }, fmtCHF(part(d))));
      })))) : [h('div', { class: 'card muted' }, 'Aucune dépense pour l’instant.')]));
  }

  function form(dep = null) {
    const d = dep || { date: dateRef(app) || ymdIn(app.now(), TZ_CN), devise: 'CNY', categorie: 'bouffe', partagee: true, montant: '', libelle: '' };
    const montant = h('input', { class: 'conv-input', inputmode: 'decimal', placeholder: '0', value: dep ? String(d.montant) : '' });
    let devise = d.devise, cat = d.categorie, partagee = d.partagee;
    const lib = h('input', { class: 'text-input', placeholder: 'Ex. Fondue, taxi…', value: d.libelle || '' });
    const date = h('input', { class: 'text-input', type: 'date', value: d.date });
    const cats = h('div', { class: 'cat-chips' });
    const drawCats = () => cats.replaceChildren(...CAT_BUDGET.map(([id, e, n]) => h('button', { class: 'chip-btn2 press' + (cat === id ? ' on' : ''), onclick: () => { cat = id; drawCats(); } }, `${e} ${n}`)));
    drawCats();
    let s;
    s = sheet({
      title: dep ? 'Modifier la dépense' : 'Nouvelle dépense',
      content: h('div', { class: 'stack' },
        h('div', { class: 'card conv' }, montant, segmented([['CNY', '¥ Yuans'], ['CHF', 'CHF']], devise, (x) => { devise = x; })),
        cats,
        h('label', { class: 'field' }, h('span', null, 'Libellé'), lib),
        h('label', { class: 'field' }, h('span', null, 'Date'), date),
        h('div', { class: 'list' }, toggleRow('Partagée à deux', partagee, (x) => { partagee = x; }, 'Ma part = la moitié')),
        h('button', { class: 'btn block press', onclick: async () => {
          const m = num(montant.value);
          if (!m) return toast('Indique un montant');
          await app.store.set('depenses', dep?.id || uid('dep'), { date: date.value || d.date, montant: m, devise, categorie: cat, libelle: lib.value.trim(), partagee, cree: dep?.cree || Date.now() });
          s.close(); draw(); render();
        } }, 'Enregistrer'),
        dep ? h('button', { class: 'btn block danger press', onclick: async () => { if (!confirm('Supprimer cette dépense ?')) return; await app.store.del('depenses', dep.id); s.close(); draw(); render(); } }, 'Supprimer') : null),
    });
    setTimeout(() => montant.focus(), 450);
  }

  sheet({
    title: 'Budget',
    content: h('div', { class: 'stack' },
      h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Convertisseur'),
        h('div', { class: 'conv-grid' }, h('label', null, h('span', null, 'CHF'), chf), h('div', { class: 'conv-eq' }, '⇄'), h('label', null, h('span', null, '¥'), cny)), tauxTxt),
      h('button', { class: 'btn block press', onclick: () => form() }, '＋ Ajouter une dépense'),
      totals, list),
  });
  draw();
}

// ------------------------------------------------------------------ Check-lists
function checklists(app) {
  const lists = P().checklists || [];
  let cur = lists[0]?.id, edit = false;
  const body = h('div', { class: 'stack' });
  const key = (id) => `checklist-${id}`;
  async function draw() {
    const l = lists.find((x) => x.id === cur);
    const perso = app.reglages[key(cur)] || { ajouts: [], masques: [] };
    const items = [...l.items.filter((i) => !perso.masques.includes(i.id)), ...perso.ajouts];
    const n = items.filter((i) => app.etat.get(i.id)?.fait).length;
    const input = h('input', { class: 'text-input', placeholder: 'Ajouter un élément…', enterkeyhint: 'done' });
    const add = async () => {
      const t = input.value.trim(); if (!t) return;
      await app.setReglage(key(cur), { ...perso, ajouts: [...perso.ajouts, { id: uid('chk-perso'), texte: t }] });
      draw();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    body.replaceChildren(
      segmented(lists.map((x) => [x.id, x.nom]), cur, (x) => { cur = x; draw(); }),
      h('div', { class: 'progress' }, h('span', { style: { width: `${items.length ? (n / items.length) * 100 : 0}%` } })),
      h('div', { class: 'small muted' }, `${n} / ${items.length} cochés`),
      h('div', { class: 'list card-list' }, items.map((i) => {
        const fait = !!app.etat.get(i.id)?.fait;
        return h('div', { class: 'row' + (fait ? ' fait' : '') },
          checkButton(fait, async (on) => { await app.patchEtat(i.id, { fait: on }); draw(); }),
          h('div', { class: 'grow title' }, i.texte),
          edit ? h('button', { class: 'del-btn press', 'aria-label': 'Supprimer', onclick: async () => {
            const p = { ...perso };
            if (i.id.startsWith('chk-perso')) p.ajouts = p.ajouts.filter((x) => x.id !== i.id); else p.masques = [...p.masques, i.id];
            await app.setReglage(key(cur), p); draw();
          } }, '−') : null);
      })),
      h('div', { class: 'add-row' }, input, h('button', { class: 'btn press', onclick: add }, 'Ajouter')),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn secondary press', onclick: () => { edit = !edit; draw(); } }, edit ? 'Terminé' : 'Modifier la liste'),
        perso.masques.length ? h('button', { class: 'btn secondary press', onclick: async () => { await app.setReglage(key(cur), { ...perso, masques: [] }); draw(); } }, 'Rétablir les éléments supprimés') : null));
  }
  sheet({ title: 'Check-lists', content: body, onClose: render });
  draw();
}

// ------------------------------------------------------------------ Phrases
let voixZh = null;
function parler(txt) {
  if (!('speechSynthesis' in window)) return toast('Synthèse vocale indisponible');
  const synth = window.speechSynthesis;
  voixZh ||= synth.getVoices().find((v) => /zh[-_]CN/i.test(v.lang)) || synth.getVoices().find((v) => /^zh/i.test(v.lang)) || null;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(txt.replace(/[/／]/g, '，'));
  u.lang = 'zh-CN'; u.rate = 0.8;
  if (voixZh) u.voice = voixZh;
  synth.speak(u);
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => { voixZh = null; });

function phrases() {
  const ph = P().phrases || [];
  const cats = [...new Set(ph.map((p) => p.cat))];
  const montrer = (p) => {
    parler(p.zh);
    sheet({
      title: p.fr,
      content: h('div', { class: 'stack', style: { textAlign: 'center' } },
        h('div', { class: 'zh phrase-big selectable' }, p.zh),
        h('div', { class: 'phrase-py' }, p.py),
        h('button', { class: 'btn block press', onclick: () => parler(p.zh) }, '🔊 Réécouter')),
    });
  };
  sheet({
    title: 'Phrases utiles',
    content: h('div', { class: 'stack' },
      h('div', { class: 'muted small' }, 'Touche une phrase : le téléphone la prononce et l’affiche en grand pour la montrer.'),
      cats.map((c) => h('div', { class: 'card' }, h('div', { class: 'card-label' }, c),
        h('div', { class: 'list' }, ph.filter((p) => p.cat === c).map((p) => h('button', { class: 'row press phrase-row', onclick: () => montrer(p) },
          h('div', { class: 'grow' }, h('div', { class: 'title' }, p.fr), h('div', { class: 'sub' }, p.py)),
          h('div', { class: 'zh phrase-zh' }, p.zh))))))),
  });
}

// ------------------------------------------------------------------ Métro
function metro() {
  const plans = P().metro || [];
  sheet({
    title: 'Plans de métro',
    content: h('div', { class: 'stack' },
      plans.map((m) => h('button', { class: 'card press metro-card', onclick: () => viewer({ title: m.nom, src: m.fichier, credit: m.credit }) },
        h('div', { class: 'tile-emoji' }, '🚇'),
        h('div', { class: 'grow' }, h('div', { class: 'card-title', style: { fontSize: '19px' } }, m.nom), h('div', { class: 'small muted' }, m.credit)),
        icon('chevron', 'chev'))),
      h('div', { class: 'muted small' }, 'Zoom avec deux doigts, double-touche pour zoomer. Plans disponibles hors ligne après « Préparer le hors-ligne ». Sites officiels : ',
        plans.map((m, i) => [i ? ' · ' : '', h('a', { href: m.lien, target: '_blank', rel: 'noopener' }, m.nom.replace(/ \(.*/, ''))]))),
  });
}
