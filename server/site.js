// The shop's editable content: prices, product photos, the example rack and the gallery.
// server/catalog.json holds the starting values; once the admin saves, data/catalog.json is used instead.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const MODELS = ['pendek', 'panjang', 'basket', 'jaket', 'hoodie'];
export const COLLARS = ['o', 'v', 'silang', 'polo', 'sanghai', 'hood'];
export const SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
export const PATTERNS = ['plain', 'band', 'stripes', 'pin', 'hoops', 'fade', 'chevron', 'split'];
const VIEWS = ['depan', 'belakang', 'samping'];

export function siteStore({ dataDir, defaults }) {
  const file = path.join(dataDir, 'catalog.json'), media = path.join(dataDir, 'media');
  return {
    media,
    async read() { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return JSON.parse(await fs.readFile(defaults, 'utf8')); } },
    async write(c) { await fs.mkdir(dataDir, { recursive: true }); const tmp = file + '.tmp'; await fs.writeFile(tmp, JSON.stringify(c, null, 2)); await fs.rename(tmp, file); },
    // Saves an uploaded picture under a random name and returns its address.
    async save(buf) {
      const ext = kind(buf); if (!ext) return null;
      await fs.mkdir(media, { recursive: true }); const name = randomBytes(8).toString('hex') + '.' + ext;
      await fs.writeFile(path.join(media, name), buf); return '/media/' + name;
    },
  };
}

// Only JPEG, PNG and WebP pictures are kept, judged by their first bytes rather than by what the browser claims.
export function kind(b) {
  if (!Buffer.isBuffer(b) || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const money = v => Number.isInteger(v) && v >= 0 && v <= 50_000_000;
const count = v => Number.isInteger(v) && v >= 0 && v <= 10_000;
const text = (v, max, min = 0) => typeof v === 'string' && v.length <= max && v.trim().length >= min;
const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const pic = v => typeof v === 'string' && /^\/(landing|media)\/[\w-]+\.(webp|png|jpg)$/.test(v);

// Checks a catalog sent by the admin page. Returns [error, clean copy]; only known fields are kept.
export function checkCatalog(c) {
  const bad = m => [m, null];
  if (!c || typeof c !== 'object') return bad('Data tidak valid.');
  const out = { note: text(c.note, 300) ? c.note : '', products: {}, collars: {}, fabricGroups: [], sizes: {}, express: {}, smallOrder: {}, examples: [], gallery: [] };
  for (const m of MODELS) {
    const p = c.products?.[m]; if (!p) continue;
    if (p.price !== null && !money(p.price)) return bad(`Harga ${m} tidak valid.`);
    const photos = {}; for (const v of VIEWS) if (p.photos?.[v] != null) { if (!pic(p.photos[v])) return bad(`Foto ${m} ${v} tidak valid.`); photos[v] = p.photos[v]; }
    out.products[m] = { price: p.price, ...(p.collarIncluded ? { collarIncluded: true } : {}), ...(Object.keys(photos).length ? { photos } : {}) };
  }
  for (const k of COLLARS) { const v = c.collars?.[k] ?? 0; if (!money(v)) return bad('Harga kerah tidak valid.'); out.collars[k] = v; }
  if (!Array.isArray(c.fabricGroups) || !c.fabricGroups.length || c.fabricGroups.length > 8) return bad('Kelompok bahan tidak valid.');
  for (const g of c.fabricGroups) {
    if (!text(g?.name, 30, 1) || !text(g.days ?? '', 40) || !Array.isArray(g.fabrics) || !g.fabrics.length || g.fabrics.length > 16) return bad('Kelompok bahan tidak valid.');
    if (!g.fabrics.every(f => Array.isArray(f) && text(f[0], 30, 1) && money(f[1]) && text(f[2] ?? '', 120))) return bad(`Bahan di kelompok ${g.name} tidak valid.`);
    out.fabricGroups.push({ name: g.name.trim(), days: g.days || '', express: g.express === true, fabrics: g.fabrics.map(([n, a, t]) => (t?.trim() ? [n.trim(), a, t.trim()] : [n.trim(), a])) });
  }
  for (const s of SIZES) { const v = c.sizes?.[s] ?? 0; if (!money(v)) return bad('Tambahan ukuran tidak valid.'); out.sizes[s] = v; }
  const e = c.express, so = c.smallOrder;
  if (!count(e?.upTo) || !money(e.small) || !money(e.large)) return bad('Biaya Express tidak valid.');
  if (!count(so?.under) || !money(so.fee)) return bad('Biaya pesanan kecil tidak valid.');
  out.express = { upTo: e.upTo, small: e.small, large: e.large }; out.smallOrder = { under: so.under, fee: so.fee };
  const fabrics = out.fabricGroups.flatMap(g => g.fabrics.map(f => f[0]));
  if (!Array.isArray(c.examples ?? []) || (c.examples ?? []).length > 12) return bad('Contoh rak paling banyak 12.');
  for (const x of c.examples ?? []) {
    if (!text(x?.label, 40, 1) || !text(x.use ?? '', 30) || !MODELS.includes(x.model) || !COLLARS.includes(x.collar) || !fabrics.includes(x.fabric)) return bad(`Contoh "${x?.label || ''}" belum lengkap.`);
    if (![x.body, x.accent, x.ink].every(hex) || (x.alt && !hex(x.alt)) || !PATTERNS.includes(x.pattern)) return bad(`Warna atau motif contoh "${x.label}" tidak valid.`);
    if (!text(x.chest ?? '', 14) || !text(x.team ?? '', 16) || !text(x.name ?? '', 12) || !/^\d{0,2}$/.test(x.number ?? '')) return bad(`Tulisan contoh "${x.label}" terlalu panjang.`);
    out.examples.push({ id: /^[\w-]{1,24}$/.test(x.id) ? x.id : randomBytes(4).toString('hex'), label: x.label.trim(), use: x.use || '', model: x.model, collar: x.collar, fabric: x.fabric, body: x.body, accent: x.accent, ...(x.alt ? { alt: x.alt } : {}), ink: x.ink, pattern: x.pattern, chest: x.chest || '', team: x.team || '', name: x.name || '', number: x.number || '' });
  }
  if (!Array.isArray(c.gallery ?? []) || (c.gallery ?? []).length > 60) return bad('Galeri paling banyak 60 foto.');
  for (const g of c.gallery ?? []) {
    if (!pic(g?.src) || !text(g.title ?? '', 60) || !text(g.note ?? '', 160) || (g.model && !MODELS.includes(g.model))) return bad('Isi galeri tidak valid.');
    out.gallery.push({ src: g.src, title: g.title || '', note: g.note || '', ...(g.model ? { model: g.model } : {}) });
  }
  const [err, contact] = checkContact(c.contact ?? {}); if (err) return bad(err);
  out.contact = contact;
  return [null, out];
}

// Shop contact details. Every field may be empty; the contact page shows only the ones filled in.
function checkContact(k) {
  if (!k || typeof k !== 'object') return ['Kontak tidak valid.'];
  const wa = String(k.whatsapp ?? '').replace(/[^\d+]/g, '');
  if (wa && !/^(\+?62|0)8\d{7,12}$/.test(wa)) return ['Nomor WhatsApp tidak valid. Contoh: 081234567890.'];
  const ig = String(k.instagram ?? '').trim().replace(/^@/, '');
  if (ig && !/^[\w.]{1,30}$/.test(ig)) return ['Nama Instagram tidak valid.'];
  const email = String(k.email ?? '').trim();
  if (email && (email.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return ['Email tidak valid.'];
  const maps = String(k.maps ?? '').trim();
  if (maps && (maps.length > 300 || !/^https:\/\/\S+$/.test(maps))) return ['Link peta harus diawali https://.'];
  if (!text(k.address ?? '', 200) || !text(k.hours ?? '', 120) || !text(k.note ?? '', 200)) return ['Isi kontak terlalu panjang.'];
  return [null, { whatsapp: wa.replace(/^\+?62|^0/, '62'), instagram: ig, email, address: (k.address || '').trim(), hours: (k.hours || '').trim(), maps, note: (k.note || '').trim() }];
}
