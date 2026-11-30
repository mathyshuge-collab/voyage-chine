// Briques d'interface : création d'éléments, icônes, feuilles iOS, interrupteurs, sons.

export const $ = (s, root = document) => root.querySelector(s);

/** h('div', {class:'card', onclick}, enfant1, 'texte', ...) */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

// Icônes au trait (style SF Symbols simplifié)
const P = {
  today: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  map: '<path d="M9 4.5 3.5 6.6v13l5.5-2.1 6 2.1 5.5-2.1v-13L15 6.6 9 4.5z"/><path d="M9 4.5v13M15 6.6v13"/>',
  agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8.5" cy="14.5" r=".6" fill="currentColor"/><circle cx="12" cy="14.5" r=".6" fill="currentColor"/><circle cx="15.5" cy="14.5" r=".6" fill="currentColor"/>',
  pratique: '<rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2"/><rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2"/><rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2"/><rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2"/>',
  souvenirs: '<rect x="3" y="5" width="18" height="14.5" rx="3.5"/><circle cx="8.5" cy="10" r="1.7"/><path d="m3.5 17 5-4.5 4 3.5 3-2.5 5 4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  xmark: '<path d="M6 6l12 12M18 6 6 18" stroke-width="2.6"/>',
  chevron: '<path d="m9 5 7 7-7 7" stroke-width="2.2"/>',
  plane: '<path d="M10.5 21 12 18l1.5 3M12 18V13l8 2.5v-2L12 9V4.5a1.5 1.5 0 0 0-3 0V9l-8 4.5v2L9 13v5"/>',
  bed: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
};
export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.className = 'ic ' + cls;
  span.style.display = 'contents';
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  return span.firstChild;
}

/** Cadre standard d'un onglet : grand titre iOS + barre compacte au défilement. */
export function shell(root, { title, action = null, titleClass = '' }) {
  const bar = h('div', { class: 'topbar' }, h('div', { class: 'topbar-title' + (titleClass ? ' rose' : '') }, title), action ? h('div', { class: 'topbar-action' }, action) : null);
  const sub = h('div', { class: 'eyebrow' });
  const body = h('div', { class: 'stack' });
  const scroll = h('div', { class: 'scroll' }, sub, h('h1', { class: 'large-title ' + titleClass }, title), body);
  root.append(bar, scroll);
  scroll.addEventListener('scroll', () => bar.classList.toggle('scrolled', scroll.scrollTop > 38), { passive: true });
  return { bar, scroll, body, sub };
}

/** Feuille iOS qui monte du bas. Glisser vers le bas pour fermer. */
let openSheets = 0;
export function sheet({ title = '', content, onClose } = {}) {
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const closeBtn = h('button', { class: 'sheet-close press', 'aria-label': 'Fermer' }, icon('xmark'));
  const head = h('div', { class: 'sheet-head' }, h('div', { class: 'sheet-title' }, title), closeBtn);
  const body = h('div', { class: 'sheet-body' }, content);
  const grab = h('div', { class: 'grabber' });
  const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, grab, head, body);
  document.body.append(backdrop, el);
  openSheets++;
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    backdrop.classList.add('open'); el.classList.add('open');
    if (!calme()) { el.classList.add('intro'); setTimeout(() => el.classList.remove('intro'), 1000); }
  }));

  let closed = false;
  function close() {
    if (closed) return; closed = true;
    el.style.transition = ''; el.style.transform = '';
    el.classList.remove('open'); backdrop.classList.remove('open');
    if (--openSheets === 0) document.body.classList.remove('sheet-open');
    setTimeout(() => { el.remove(); backdrop.remove(); onClose?.(); }, 480);
  }
  backdrop.addEventListener('click', close);
  closeBtn.addEventListener('click', close);

  // Glisser pour fermer (depuis la poignée / l'en-tête, ou le contenu s'il est en haut)
  let y0 = null, dy = 0, t0 = 0;
  const down = (e) => {
    if (e.target.closest('button, input, textarea, select, a')) return;
    if (body.contains(e.target) && body.scrollTop > 0) return;
    y0 = e.clientY; dy = 0; t0 = performance.now();
  };
  const move = (e) => {
    if (y0 == null) return;
    dy = e.clientY - y0;
    if (dy <= 0) { el.style.transform = ''; return; }
    if (body.contains(e.target) && dy < 8) return;
    el.style.transition = 'none';
    el.style.transform = `translateY(${dy}px)`;
  };
  const up = () => {
    if (y0 == null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    y0 = null; el.style.transition = '';
    if (dy > 110 || (dy > 30 && v > 0.6)) close(); else el.style.transform = '';
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  return { el, body, close };
}

/** Ligne de réglage avec interrupteur iOS. */
export function toggleRow(label, checked, onChange, sub = '') {
  const input = h('input', { type: 'checkbox', role: 'switch' });
  input.checked = !!checked;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'row' },
    h('div', { class: 'grow' }, h('div', { class: 'title' }, label), sub ? h('div', { class: 'sub' }, sub) : null),
    h('span', { class: 'switch' }, input, h('span')));
}

// ---------- Animations ----------
const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Rejoue l'entrée en cascade des enfants d'un conteneur (cartes qui montent une à une). */
export function play(el) {
  if (!el || calme()) return;
  el.classList.remove('play');
  void el.offsetWidth; // relance l'animation
  el.classList.add('play');
  clearTimeout(el._playT);
  el._playT = setTimeout(() => el.classList.remove('play'), 1400);
  countUp(el);
}

/** Fait défiler les nombres [data-count] de 0 à leur valeur. */
export function countUp(root) {
  for (const el of root.querySelectorAll('[data-count]')) {
    const to = +el.dataset.count;
    if (!Number.isFinite(to) || calme()) { el.textContent = el.dataset.count; continue; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

/** Écrit un texte lettre par lettre. */
export function typeText(el, txt, speed = 26) {
  if (calme()) { el.textContent = txt; return; }
  el.textContent = '';
  [...txt].forEach((c, i) => setTimeout(() => { el.textContent += c; }, i * speed));
}

/** Heure « 05:49 » avec deux-points qui clignotent. */
export function heureVive(txt) {
  const [a, b] = txt.split(':');
  return [a, h('span', { class: 'colon' }, ':'), b];
}

/** Petite étiquette discrète : « à confirmer » (horaire provisoire) ou « à réserver ». */
export function tagStatut(item) {
  if (!item) return null;
  if (item.statut === 'a-reserver') return h('span', { class: 'tag tag-reserver' }, 'à réserver');
  if (item.provisoire) return h('span', { class: 'tag' }, 'à confirmer');
  return null;
}

/** Petit message temporaire en bas de l'écran. */
export function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 2600);
}

/** Contrôle segmenté iOS. options = [[valeur, libellé], …] */
export function segmented(options, value, onChange) {
  const el = h('div', { class: 'segmented', role: 'tablist' });
  for (const [v, label] of options) {
    el.append(h('button', {
      class: v === value ? 'on' : '', role: 'tab', 'data-v': v,
      onclick: () => { for (const b of el.children) b.classList.toggle('on', b.dataset.v === v); onChange(v); },
    }, label));
  }
  return el;
}

/** Bouton rond « fait ». */
export function checkButton(done, onToggle) {
  return h('button', {
    class: 'check press' + (done ? ' on' : ''), 'aria-label': done ? 'Marquer comme à faire' : 'Marquer comme fait',
    onclick: (e) => {
      e.stopPropagation();
      const b = e.currentTarget;
      if (!done) { b.classList.add('on', 'burst'); setTimeout(() => onToggle(true), 280); } // petite explosion avant de valider
      else onToggle(false);
    },
  }, h('span', { class: 'check-ic', html: '<svg viewBox="0 0 24 24" fill="none"><path d="m6 12.5 4 4 8-9" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' }));
}

/** Mode taxi : adresse en chinois, en très gros, plein écran, à montrer au chauffeur. */
export function taxi({ nom, nomZh, adresseZh }) {
  const fit = (s, base) => `${Math.max(26, Math.min(base, Math.floor(base * 12 / Math.max(6, [...(s || '')].length))))}px`;
  const ov = h('div', { class: 'taxi', role: 'dialog', 'aria-label': 'Mode taxi' },
    h('div', { class: 'taxi-ask zh' }, '您好，请带我去：'),
    nomZh ? h('div', { class: 'taxi-name zh', style: { fontSize: fit(nomZh, 64) } }, nomZh) : null,
    adresseZh ? h('div', { class: 'taxi-addr zh', style: { fontSize: fit(adresseZh, 52) } }, adresseZh) : null,
    h('div', { class: 'taxi-fr' }, nom || ''),
    h('div', { class: 'taxi-thanks zh' }, '谢谢！'),
    h('button', { class: 'taxi-close press', onclick: () => { ov.classList.remove('show'); setTimeout(() => ov.remove(), 350); } }, 'Fermer'));
  document.body.append(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('show')));
}

// ---------- Sons discrets au toucher (désactivés par défaut) ----------
let sons = false, actx = null;
export function setSons(v, retour = false) { sons = !!v; if (sons && retour) tick(); }
function tick() {
  if (!sons) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // respecte le bouton silencieux (iOS 17+)
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1500, t);
    o.frequency.exponentialRampToValueAtTime(800, t + 0.035);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.06);
  } catch { /* pas de son, tant pis */ }
}
/** Petit carillon (alerte de départ), seulement si les sons sont activés. */
export function chime() {
  if (!sons) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    [880, 1318].forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.06, t + i * 0.16 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.5);
      o.connect(g).connect(actx.destination);
      o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.55);
    });
  } catch { /* rien */ }
}

document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .press, [role=button], label.switch')) tick();
}, { passive: true });
