// Génère les icônes PNG de l'app (sans dépendance) : node scripts/make-icons.mjs
// Fond bleu nuit, fine grille « écran de contrôle », arc de vol cyan lumineux entre deux points.
import zlib from 'node:zlib';
import fs from 'node:fs';

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const clamp = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const CYAN = [61, 245, 255];

function draw(S) {
  const px = Buffer.alloc(S * S * 4);
  const cx = 0.5, cy = 1.05, r = 0.62;          // cercle porteur de l'arc
  const ends = [[0.2, 0.507], [0.8, 0.507]];    // extrémités de l'arc
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S, v = (y + 0.5) / S;
    let R = lerp(12, 2, v), G = lerp(22, 5, v), B = lerp(52, 14, v);
    let add = 0;
    // halo central
    const dg = Math.hypot(u - 0.5, v - 0.55);
    add += Math.exp(-(dg * dg) / 0.08) * 0.22;
    // grille
    const gx = Math.abs(u * 8 - Math.round(u * 8)) * S / 8, gy = Math.abs(v * 8 - Math.round(v * 8)) * S / 8;
    const grid = Math.max(clamp(1 - gx / (S / 256 + 0.6)), clamp(1 - gy / (S / 256 + 0.6))) * 0.07;
    // arc
    let core = 0;
    const mask = clamp((u - 0.2) * S / 2 + 1) * clamp((0.8 - u) * S / 2 + 1);
    if (v < 0.75) {
      const dist = Math.abs(Math.hypot(u - cx, v - cy) - r);
      core = Math.max(core, clamp(1 - (dist - 0.009) / (1.5 / S)) * mask);
      add += Math.exp(-(dist * dist) / (2 * 0.028 * 0.028)) * 0.6 * mask;
    }
    // points
    for (const [px0, py0] of ends) {
      const dd = Math.hypot(u - px0, v - py0);
      core = Math.max(core, clamp(1 - (dd - 0.038) / (1.5 / S)));
      add += Math.exp(-(dd * dd) / (2 * 0.075 * 0.075)) * 0.7;
    }
    R += CYAN[0] * (add + grid); G += CYAN[1] * (add + grid); B += CYAN[2] * (add + grid);
    // cœur blanc-cyan
    R = lerp(R, 225, core); G = lerp(G, 255, core); B = lerp(B, 255, core);
    const i = (y * S + x) * 4;
    px[i] = Math.min(255, R); px[i + 1] = Math.min(255, G); px[i + 2] = Math.min(255, B); px[i + 3] = 255;
  }
  return png(S, S, px);
}

const out = new URL('../icons/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
for (const s of [180, 192, 512]) {
  fs.writeFileSync(new URL(`icon-${s}.png`, out), draw(s));
  console.log(`icons/icon-${s}.png`);
}
