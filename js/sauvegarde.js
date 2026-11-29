// Sauvegarde des données du téléphone (cases cochées, dépenses, journal, documents, infos privées, réglages)
// dans un seul fichier .json, et restauration depuis ce fichier.
import { h, sheet, toast } from './ui.js';
import { STORES } from './store.js';

const A_SAUVER = STORES.filter((s) => s !== 'cache'); // la météo et le taux se retéléchargent

const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
async function dataURLToBlob(u) { return (await fetch(u)).blob(); }

async function encode(v) {
  if (v instanceof Blob) return { __blob: await blobToDataURL(v), type: v.type };
  if (Array.isArray(v)) return Promise.all(v.map(encode));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await encode(x); return o; }
  return v;
}
async function decode(v) {
  if (v && typeof v === 'object' && v.__blob) { const b = await dataURLToBlob(v.__blob); return new Blob([b], { type: v.type || b.type }); }
  if (Array.isArray(v)) return Promise.all(v.map(decode));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await decode(x); return o; }
  return v;
}

export async function exporter(app) {
  const out = { app: 'voyage-chine', format: 1, date: new Date().toISOString(), stores: {} };
  for (const s of A_SAUVER) out.stores[s] = await Promise.all((await app.store.all(s)).map(async ({ key, value }) => [key, await encode(value)]));
  const nom = `voyage-chine-sauvegarde-${out.date.slice(0, 10)}.json`;
  const file = new File([JSON.stringify(out)], nom, { type: 'application/json' });
  await app.setReglage('derniereSauvegarde', out.date);
  // iPhone : feuille de partage → « Enregistrer dans Fichiers ». Sinon : téléchargement classique.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nom }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

export async function importer(app, file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'voyage-chine' || !data.stores) throw new Error('Ce fichier n’est pas une sauvegarde de cette app.');
  let n = 0;
  for (const [s, rows] of Object.entries(data.stores)) {
    if (!A_SAUVER.includes(s)) continue;
    for (const [k, v] of rows) { await app.store.set(s, k, await decode(v)); n++; }
  }
  return { n, date: data.date };
}

export function ouvrirSauvegarde(app) {
  const derniere = app.reglages.derniereSauvegarde;
  const input = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });
  const info = h('div', { class: 'small muted' }, derniere ? `Dernière sauvegarde : ${new Date(derniere).toLocaleString('fr-CH', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Aucune sauvegarde pour l’instant.');
  input.addEventListener('change', async () => {
    const f = input.files[0]; input.value = '';
    if (!f) return;
    if (!confirm('Restaurer cette sauvegarde ? Les éléments du fichier remplaceront ceux du téléphone qui ont le même identifiant ; les autres sont conservés.')) return;
    try {
      const r = await importer(app, f);
      toast(`${r.n} éléments restaurés`);
      setTimeout(() => location.reload(), 900);
    } catch (e) { toast(e.message || 'Fichier illisible'); }
  });
  sheet({
    title: 'Sauvegarde',
    content: h('div', { class: 'stack' },
      h('div', { class: 'card' },
        h('div', { class: 'card-label' }, 'Ce qui est sauvegardé'),
        h('div', null, 'Cases cochées, jours choisis pour les idées, dépenses, journal et photos, documents, infos privées (réservations, assurance), check-lists et réglages.'),
        h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'Le programme du voyage (vols, hôtels, activités) n’en fait pas partie : il est déjà en ligne.')),
      h('button', { class: 'btn block press', onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true; b.textContent = 'Préparation…';
        try { if (await exporter(app)) { toast('Sauvegarde prête'); info.textContent = 'Dernière sauvegarde : à l’instant'; } }
        catch { toast('Échec de la sauvegarde'); }
        b.disabled = false; b.textContent = '⬆️ Exporter une sauvegarde';
      } }, '⬆️ Exporter une sauvegarde'),
      h('button', { class: 'btn secondary block press', onclick: () => input.click() }, '⬇️ Restaurer depuis un fichier'), input,
      info,
      h('div', { class: 'muted small' }, 'Sur iPhone : « Exporter » ouvre le menu de partage → choisis « Enregistrer dans Fichiers » (iCloud Drive), ou envoie-le-toi par e-mail. Le fichier contient tes infos privées : ne le partage pas.')),
  });
}
