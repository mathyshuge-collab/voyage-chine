// Visionneuse plein écran avec zoom à deux doigts (plans de métro, photos, documents).
// Pendant le geste : transformation CSS (fluide) ; à la fin : vraie largeur (net, même pour un SVG).
import { h, icon } from './ui.js';

export function viewer({ title = '', src, iframe = false, credit = '', onShare = null, onClose = null }) {
  const stage = h('div', { class: 'viewer-stage' });
  const top = h('div', { class: 'viewer-top' },
    h('div', { class: 'viewer-title' }, title),
    onShare ? h('button', { class: 'viewer-btn press', 'aria-label': 'Partager', onclick: onShare, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>' }) : null,
    h('button', { class: 'viewer-btn press', 'aria-label': 'Fermer', onclick: close }, icon('xmark')));
  const ov = h('div', { class: 'viewer', role: 'dialog', 'aria-label': title }, stage, top, credit ? h('div', { class: 'viewer-credit' }, credit) : null);
  document.body.append(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('show')));

  function close() { ov.classList.remove('show'); setTimeout(() => { ov.remove(); onClose?.(); }, 300); }

  if (iframe) { stage.append(h('iframe', { class: 'viewer-frame', src, title })); return { close }; }

  const img = h('img', { class: 'viewer-img', src, alt: title, draggable: 'false' });
  stage.append(img);
  let w = 0, x = 0, y = 0, ratio = 1, maxW = 6000;
  const apply = () => { img.style.width = w + 'px'; img.style.transform = `translate(${x}px, ${y}px)`; };
  const fitInit = () => {
    const sw = stage.clientWidth, sh = stage.clientHeight;
    ratio = (img.naturalHeight || 1) / (img.naturalWidth || 1);
    w = Math.min(sw, sh / ratio); x = (sw - w) / 2; y = (sh - w * ratio) / 2;
    maxW = Math.max(sw * 8, 2000); apply();
  };
  img.addEventListener('load', fitInit);
  if (img.complete) setTimeout(fitInit);

  const pts = new Map();
  let g = null, live = null, lastTap = 0;
  const mid = () => { const a = [...pts.values()]; return a.length > 1 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) } : { x: a[0].x, y: a[0].y, d: 1 }; };
  const begin = () => { const m = mid(); g = { w0: w, x0: x, y0: y, m0: m, n: pts.size }; };
  const commit = () => { if (live) { ({ w, x, y } = live); live = null; apply(); } };
  const zoomAt = (k, px, py) => {
    const nw = Math.max(stage.clientWidth * 0.5, Math.min(maxW, w * k)); k = nw / w;
    x = px - (px - x) * k; y = py - (py - y) * k; w = nw; apply();
  };
  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    commit(); begin();
    if (pts.size === 1) {
      const now = Date.now();
      if (now - lastTap < 300) zoomAt(w > stage.clientWidth * 1.5 ? stage.clientWidth / w : 2.5, e.clientX, e.clientY);
      lastTap = now;
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size !== g.n) { commit(); begin(); return; }
    const m = mid();
    let k = g.n > 1 ? m.d / g.m0.d : 1;
    const nw = Math.max(stage.clientWidth * 0.5, Math.min(maxW, g.w0 * k)); k = nw / g.w0;
    const nx = m.x - (g.m0.x - g.x0) * k, ny = m.y - (g.m0.y - g.y0) * k;
    live = { w: nw, x: nx, y: ny };
    img.style.transform = `translate(${nx}px, ${ny}px) scale(${k})`;
  });
  const end = (e) => { pts.delete(e.pointerId); commit(); if (pts.size) begin(); else g = null; };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
  return { close };
}
