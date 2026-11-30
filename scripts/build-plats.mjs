// Construit data/plats.json à partir de scripts/plats-source.mjs :
// - lien Wikipédia (français si l'article existe, sinon anglais) ;
// - photo libre de Wikimedia Commons (vignette 500 px) téléchargée dans plats/img/, avec auteur et licence.
// Les fichiers non libres (« fair use », hébergés hors de Commons) sont ignorés → illustration neutre.
// Usage : node scripts/build-plats.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { plats, lexique } from './plats-source.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const imgDir = path.join(root, 'plats', 'img');
fs.mkdirSync(imgDir, { recursive: true });
const UA = { 'User-Agent': 'voyage-pwa/1.0 (offline travel app)' };
const get = async (u) => { for (let i = 0; i < 4; i++) { const r = await fetch(u, { headers: UA }); if (r.ok) return r; await new Promise((s) => setTimeout(s, 1500 * (i + 1))); } throw new Error('HTTP ' + u); };
const strip = (html) => (html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// 1) Articles Wikipédia anglais : redirections, lien français, image principale
const titres = [...new Set(plats.map((p) => p.wikiEn).filter(Boolean))];
const infos = new Map();
for (let i = 0; i < titres.length; i += 40) {
  const lot = titres.slice(i, i + 40);
  const u = `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=langlinks|pageimages|info&inprop=url&lllang=fr&lllimit=max&piprop=name&titles=${encodeURIComponent(lot.join('|'))}`;
  const j = await (await get(u)).json();
  const alias = new Map();
  for (const n of j.query.normalized || []) alias.set(n.to, n.from);
  for (const r of j.query.redirects || []) alias.set(r.to, alias.get(r.from) || r.from);
  for (const p of Object.values(j.query.pages)) {
    if (p.missing !== undefined) continue;
    const src = alias.get(p.title) || p.title;
    const fr = p.langlinks?.[0]?.['*'];
    infos.set(src, {
      wiki: fr ? `https://fr.wikipedia.org/wiki/${encodeURIComponent(fr.replace(/ /g, '_'))}` : p.fullurl,
      image: p.pageimage || null,
    });
  }
}

// 1 bis) Plats sans article anglais (ou sans image) : article chinois du même nom
const zhInfos = new Map();
const aChercher = plats.filter((p) => !p.wikiEn || !infos.get(p.wikiEn)?.image).map((p) => p.zh);
for (let i = 0; i < aChercher.length; i += 40) {
  const lot = aChercher.slice(i, i + 40);
  const u = `https://zh.wikipedia.org/w/api.php?action=query&format=json&redirects=1&converttitles=1&prop=langlinks|pageimages|info&inprop=url&lllimit=max&piprop=name&titles=${encodeURIComponent(lot.join('|'))}`;
  const j = await (await get(u)).json();
  const alias = new Map();
  for (const n of [...(j.query.normalized || []), ...(j.query.converted || [])]) alias.set(n.to, alias.get(n.from) || n.from);
  for (const r of j.query.redirects || []) alias.set(r.to, alias.get(r.from) || r.from);
  for (const p of Object.values(j.query.pages || {})) {
    if (p.missing !== undefined) continue;
    const src = alias.get(p.title) || p.title;
    const ll = Object.fromEntries((p.langlinks || []).map((l) => [l.lang, l['*']]));
    const wiki = ll.fr ? `https://fr.wikipedia.org/wiki/${encodeURIComponent(ll.fr.replace(/ /g, '_'))}`
      : ll.en ? `https://en.wikipedia.org/wiki/${encodeURIComponent(ll.en.replace(/ /g, '_'))}` : null;
    zhInfos.set(src, { wiki, image: p.pageimage || null });
  }
}

// 2) Images : uniquement celles hébergées sur Commons, avec licence libre
const fichiers = [...new Set([...infos.values(), ...zhInfos.values()].map((x) => x.image).filter(Boolean))];
const photos = new Map();
for (let i = 0; i < fichiers.length; i += 40) {
  const lot = fichiers.slice(i, i + 40).map((f) => 'File:' + f);
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=500&titles=${encodeURIComponent(lot.join('|'))}`;
  const j = await (await get(u)).json();
  const norm = new Map((j.query.normalized || []).map((n) => [n.to, n.from]));
  for (const p of Object.values(j.query.pages)) {
    const ii = p.imageinfo?.[0];
    if (!ii || p.missing !== undefined) continue;
    const m = ii.extmetadata || {};
    const lic = m.LicenseShortName?.value || '';
    if (!lic || /non-free|fair use/i.test(lic)) continue;
    const name = (norm.get(p.title) || p.title).replace(/^File:/, '');
    photos.set(name, {
      url: ii.thumburl || ii.url,
      page: ii.descriptionurl,
      auteur: strip(m.Artist?.value).slice(0, 80) || 'Auteur inconnu',
      licence: lic,
    });
  }
}

// 3) Téléchargement des vignettes (une fois par fichier)
const locaux = new Map();
for (const [name, ph] of photos) {
  const ext = /\.png($|\?)/i.test(ph.url) ? 'png' : 'jpg';
  const fname = createHash('md5').update(name).digest('hex').slice(0, 10) + '.' + ext;
  const dest = path.join(imgDir, fname);
  if (!fs.existsSync(dest)) {
    try { fs.writeFileSync(dest, Buffer.from(await (await get(ph.url)).arrayBuffer())); }
    catch (e) { console.warn('échec', name); continue; }
    await new Promise((s) => setTimeout(s, 250));
  }
  locaux.set(name, `plats/img/${fname}`);
}

// 4) Écriture de data/plats.json
const out = plats.map(({ wikiEn, ...p }) => {
  const en = wikiEn ? infos.get(wikiEn) : null;
  const zh = zhInfos.get(p.zh);
  // photo : d'abord celle de l'article anglais, sinon celle de l'article chinois
  const img = [en?.image, zh?.image].find((f) => f && photos.get(f) && locaux.get(f));
  const ph = img && photos.get(img);
  const fichier = img && locaux.get(img);
  return {
    ...p,
    wiki: en?.wiki || zh?.wiki || `https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(p.zh)}`,
    photo: ph && fichier ? { fichier, auteur: ph.auteur, licence: ph.licence, source: ph.page } : null,
  };
});
const json = { maj: new Date().toISOString().slice(0, 10), plats: out, lexique };
fs.writeFileSync(path.join(root, 'data', 'plats.json'), JSON.stringify(json, null, 1));
const avec = out.filter((p) => p.photo).length;
const taille = fs.readdirSync(imgDir).reduce((s, f) => s + fs.statSync(path.join(imgDir, f)).size, 0);
console.log(`${out.length} plats, ${avec} avec photo libre, ${out.filter((p) => !/search=/.test(p.wiki)).length} avec article Wikipédia, ${lexique.length} mots de lexique. Images : ${(taille / 1e6).toFixed(1)} Mo.`);
console.log('Sans photo :', out.filter((p) => !p.photo).map((p) => p.id).join(', '));
