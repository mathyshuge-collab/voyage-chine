// Décodeur de menus : base de plats (data/plats.json), recherche, découpage des caractères, favoris.
import { h, sheet, icon, toast, segmented, play } from './ui.js';
import { parler } from './voix.js';

let DATA = null;
export async function chargerPlats() {
  if (DATA) return DATA;
  const r = await fetch('data/plats.json');
  DATA = await r.json();
  // dictionnaire pour le découpage : lexique + noms de plats
  DATA.dico = new Map();
  for (const m of DATA.lexique) DATA.dico.set(m.zh, m);
  for (const p of DATA.plats) if (!DATA.dico.has(p.zh)) DATA.dico.set(p.zh, { zh: p.zh, py: p.py, fr: p.fr, plat: p.id });
  DATA.maxLen = Math.max(...[...DATA.dico.keys()].map((k) => [...k].length));
  return DATA;
}

const CJK = /[㐀-鿿]/;
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9㐀-鿿]/g, '');
const piments = (n) => n ? '🌶️'.repeat(n) : '';
const etatPlat = (app, id) => app.etat.get('plat:' + id) || {};
export const photoPlat = (p) => p.photo?.fichier || 'plats/img/neutre.svg';

/** Découpe un texte chinois en morceaux connus (le plus long d'abord). */
export function decouper(txt) {
  const chars = [...txt.replace(/\s/g, '')];
  const out = [];
  for (let i = 0; i < chars.length;) {
    if (!CJK.test(chars[i])) { i++; continue; }
    let trouve = null;
    for (let L = Math.min(DATA.maxLen, chars.length - i); L >= 1; L--) {
      const m = DATA.dico.get(chars.slice(i, i + L).join(''));
      if (m) { trouve = m; i += L; break; }
    }
    if (trouve) out.push(trouve); else { out.push({ zh: chars[i], fr: '?' }); i++; }
  }
  return out;
}

function chercher(q) {
  const plats = DATA.plats;
  if (!q.trim()) return plats;
  if (CJK.test(q)) {
    const c = q.replace(/\s/g, '');
    // plats proches : nombre de paires de caractères en commun (ex. 麻辣牛肉面 → 兰州牛肉面)
    const paires = (t) => { const a = [...t]; return new Set(a.slice(0, -1).map((x, i) => x + a[i + 1])); };
    const pc = paires(c);
    const commun = (t) => [...paires(t)].filter((x) => pc.has(x)).length;
    return plats.map((p) => ({ p, s: p.zh === c ? 100 : c.includes(p.zh) ? 50 + p.zh.length : p.zh.includes(c) ? 40 : commun(p.zh) }))
      .filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.p);
  }
  const n = norm(q);
  return plats.filter((p) => norm(p.py).includes(n) || norm(p.fr).includes(n) || p.ingredients.some((i) => norm(i).includes(n)) || norm(p.region).includes(n));
}

// ------------------------------------------------------------------ Liste
export async function ouvrirMenus(app) {
  try { await chargerPlats(); } catch { return toast('Base de plats indisponible'); }
  let mode = 'tous', q = '';
  const input = h('input', { type: 'search', class: 'text-input menu-search', placeholder: 'Caractères, pinyin ou nom français', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off' });
  const zone = h('div', { class: 'stack' });
  const segZone = h('div');
  input.addEventListener('input', () => { q = input.value; draw(); });

  function draw() {
    const nG = DATA.plats.filter((p) => etatPlat(app, p.id).aGouter && !etatPlat(app, p.id).goute).length;
    const nD = DATA.plats.filter((p) => etatPlat(app, p.id).goute).length;
    segZone.replaceChildren(segmented([['tous', 'Tous'], ['gouter', `À goûter${nG ? ' · ' + nG : ''}`], ['goutes', `Goûtés${nD ? ' · ' + nD : ''}`]], mode, (m) => { mode = m; draw(); play(zone); }));
    let liste = chercher(q);
    if (mode === 'gouter') liste = liste.filter((p) => etatPlat(app, p.id).aGouter && !etatPlat(app, p.id).goute);
    if (mode === 'goutes') liste = liste.filter((p) => etatPlat(app, p.id).goute);
    const blocs = [];
    // Décodage mot à mot si on a collé des caractères qui ne sont pas exactement un plat connu
    if (CJK.test(q) && !DATA.plats.some((p) => p.zh === q.replace(/\s/g, ''))) {
      const morceaux = decouper(q);
      if (morceaux.length) {
        blocs.push(h('div', { class: 'card decode' },
          h('div', { class: 'card-label' }, 'Décodage mot à mot'),
          h('div', { class: 'decode-row' }, morceaux.map((m) => h('div', { class: 'decode-bit' + (m.fr === '?' ? ' inconnu' : ''), onclick: () => m.plat && fiche(app, DATA.plats.find((p) => p.id === m.plat)) },
            h('div', { class: 'zh decode-zh' }, m.zh), m.py ? h('div', { class: 'decode-py' }, m.py) : null, h('div', { class: 'decode-fr' }, m.fr)))),
          h('div', { class: 'small muted', style: { marginTop: '10px' } }, 'Les morceaux reconnus sont traduits ; « ? » = caractère pas dans le lexique.')));
      }
    }
    if (!liste.length) blocs.push(h('div', { class: 'card muted' }, mode === 'tous' ? 'Aucun plat trouvé dans la base.' : mode === 'gouter' ? 'Touche ⭐ sur un plat pour l’ajouter à ta liste « À goûter ».' : 'Aucun plat goûté pour l’instant.'));
    else blocs.push(h('div', { class: 'list plat-list' }, liste.map((p) => {
      const e = etatPlat(app, p.id);
      return h('button', { class: 'row press plat-row', onclick: () => fiche(app, p, draw) },
        h('img', { class: 'plat-thumb', src: photoPlat(p), alt: '', loading: 'lazy' }),
        h('div', { class: 'grow' },
          h('div', { class: 'plat-zh zh' }, p.zh, e.goute ? h('span', { class: 'plat-badge ok' }, '✓') : e.aGouter ? h('span', { class: 'plat-badge' }, '⭐') : null),
          h('div', { class: 'title' }, p.fr),
          h('div', { class: 'sub' }, [p.py, piments(p.piment)].filter(Boolean).join(' · '))),
        icon('chevron', 'chev'));
    })));
    zone.replaceChildren(...blocs);
  }

  sheet({
    title: 'Décodeur de menus',
    content: h('div', { class: 'stack' },
      input,
      h('div', { class: 'small muted' }, `${DATA.plats.length} plats et ${DATA.lexique.length} mots. Colle un nom de plat vu sur un menu pour le traduire.`),
      segZone, zone),
  });
  draw();
}

// ------------------------------------------------------------------ Fiche d'un plat
function fiche(app, p, apres) {
  if (!p) return;
  const e = () => etatPlat(app, p.id);
  const maj = async (patch) => { await app.patchEtat('plat:' + p.id, { ...e(), ...patch }); dessinerBoutons(); apres?.(); };
  const boutons = h('div', { class: 'plat-actions' });
  function dessinerBoutons() {
    const s = e();
    boutons.replaceChildren(
      h('button', { class: 'btn ' + (s.aGouter ? '' : 'secondary') + ' press', onclick: () => maj({ aGouter: !s.aGouter }) }, s.aGouter ? '⭐ Dans « À goûter »' : '☆ À goûter'),
      h('button', { class: 'btn ' + (s.goute ? '' : 'secondary') + ' press', onclick: () => maj({ goute: !s.goute, gouteLe: !s.goute ? new Date().toISOString() : null }) }, s.goute ? '✓ Goûté' : 'J’ai goûté'),
      s.goute ? h('button', { class: 'btn ' + (s.coeur ? 'coeur-on' : 'secondary') + ' press', onclick: () => maj({ coeur: !s.coeur }) }, s.coeur ? '❤️ Coup de cœur' : '🤍 Coup de cœur') : null);
  }
  dessinerBoutons();
  sheet({
    title: '',
    content: h('div', { class: 'stack' },
      h('div', { class: 'plat-photo' },
        h('img', { src: photoPlat(p), alt: p.fr }),
        p.photo ? h('a', { class: 'plat-credit', href: p.photo.source, target: '_blank', rel: 'noopener' }, `📷 ${p.photo.auteur} · ${p.photo.licence} · Wikimedia Commons`) : h('div', { class: 'plat-credit' }, 'Illustration (pas de photo libre trouvée)')),
      h('div', { class: 'plat-head' },
        h('div', { class: 'zh plat-big selectable' }, p.zh),
        h('div', { class: 'plat-py' }, p.py),
        h('div', { class: 'fiche-nom' }, p.fr),
        h('div', { class: 'plat-tags' },
          h('span', { class: 'tag' }, '📍 ' + p.region),
          h('span', { class: 'tag' }, p.piment ? `${piments(p.piment)} piquant ${['', 'léger', 'moyen', 'fort'][p.piment]}` : 'pas piquant'),
          p.allergenes.map((a) => h('span', { class: 'tag tag-reserver' }, '⚠️ ' + a)))),
      h('div', { class: 'grid-2' },
        h('button', { class: 'btn secondary press', onclick: () => parler(p.zh) }, '🔊 Prononcer'),
        h('button', { class: 'btn press', onclick: () => montrer(p) }, '🙋 Montrer au serveur')),
      h('div', { class: 'card notes' }, p.desc),
      h('div', { class: 'card' }, h('div', { class: 'card-label' }, 'Ingrédients principaux'), h('div', null, p.ingredients.join(', '))),
      boutons,
      h('a', { class: 'site-link press', href: p.wiki, target: '_blank', rel: 'noopener' },
        h('span', { class: 'site-ic' }, '🌐'),
        h('span', { class: 'grow' }, h('span', { class: 'site-t' }, 'En savoir plus'), h('span', { class: 'site-h' }, /search=/.test(p.wiki) ? 'Recherche Wikipédia' : (/fr\.wikipedia/.test(p.wiki) ? 'Wikipédia (français)' : 'Wikipédia (anglais)'))),
        icon('chevron', 'chev'))),
  });
}

/** Plein écran : le nom du plat en très gros, pour le serveur. */
function montrer(p) {
  const ov = h('div', { class: 'taxi', role: 'dialog', 'aria-label': 'Montrer au serveur' },
    h('div', { class: 'taxi-ask zh' }, '您好，我想要这个：'),
    h('div', { class: 'taxi-name zh', style: { fontSize: [...p.zh].length > 5 ? '64px' : '88px' } }, p.zh),
    h('div', { class: 'taxi-fr' }, `${p.py} — ${p.fr}`),
    p.piment ? h('div', { class: 'taxi-ask zh' }, '可以微辣吗？', h('span', { style: { fontSize: '15px', color: '#888' } }, '  (peu piquant, possible ?)')) : null,
    h('div', { class: 'taxi-thanks zh' }, '谢谢！'),
    h('button', { class: 'taxi-close press', onclick: () => { ov.classList.remove('show'); setTimeout(() => ov.remove(), 350); } }, 'Fermer'));
  document.body.append(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('show')));
}

/** Stats pour le récap de fin de voyage. */
export async function statsPlats(app) {
  try { await chargerPlats(); } catch { return { goutes: 0, coeur: null }; }
  const goutes = DATA.plats.filter((p) => etatPlat(app, p.id).goute);
  const coeur = goutes.find((p) => etatPlat(app, p.id).coeur) || null;
  return { goutes: goutes.length, coeur, liste: goutes };
}
