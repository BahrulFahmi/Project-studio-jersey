// Order API. Orders are written to disk, one folder each.
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const MODELS = ['pendek', 'panjang', 'basket', 'jaket'], COLLARS = ['o', 'v', 'silang', 'polo', 'sanghai'], SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const str = (v, max) => typeof v === 'string' && v.length <= max;
const HEAD = 'data:image/png;base64,';
// Decodes a PNG data URL, or returns null when the content is not a PNG.
function png(v) {
  if (typeof v !== 'string' || !v.startsWith(HEAD)) return null;
  const b = Buffer.from(v.slice(HEAD.length), 'base64');
  return b.length > 8 && b.readUInt32BE(0) === 0x89504e47 ? b : null;
}
export function checkOrder(b) {
  const c = b?.customer, s = b?.design?.state;
  if (!str(c?.name, 80) || c.name.trim().length < 2) return 'Nama pemesan belum diisi.';
  if (!str(c.phone, 20) || !/^(\+?62|0)8\d{7,12}$/.test(c.phone)) return 'Nomor WhatsApp tidak valid.';
  if (c.note !== undefined && !str(c.note, 1000)) return 'Catatan terlalu panjang.';
  if (!s || !MODELS.includes(s.model) || !Array.isArray(s.layers) || s.layers.length > 200) return 'Desain tidak valid.';
  if (!Array.isArray(s.roster) || !s.roster.length || s.roster.length > 500) return 'Daftar pemain kosong atau terlalu panjang.';
  if (!s.roster.every(p => str(p?.name, 24) && str(p.number, 3) && /^\d*$/.test(p.number) && SIZES.includes(p.size))) return 'Daftar pemain tidak valid.';
  if (!png(b.mockups?.front) || !png(b.mockups?.back)) return 'Mockup tidak valid.';
  return null;
}
function limiter(max, ms) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now(), a = (hits.get(req.ip) || []).filter(t => now - t < ms);
    if (a.length >= max) return res.status(429).json({ error: 'Terlalu banyak pesanan. Coba lagi beberapa menit lagi.' });
    if (hits.size > 5000) hits.clear();
    a.push(now); hits.set(req.ip, a); next();
  };
}
export function createApp({ dataDir = path.join(here, '..', 'data', 'orders'), adminToken = process.env.ADMIN_TOKEN || '' } = {}) {
  const app = express(); app.disable('x-powered-by');
  app.use((_, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' }); next(); });
  app.get('/api/health', (_, res) => res.json({ ok: true }));
  app.get('/api/catalog', async (_, res) => res.json(JSON.parse(await fs.readFile(path.join(here, 'catalog.json'), 'utf8'))));
  app.post('/api/orders', limiter(8, 10 * 60e3), express.json({ limit: '40mb' }), async (req, res) => {
    const b = req.body; if (b?.web) return res.status(400).json({ error: 'Pesanan ditolak.' });
    const bad = checkOrder(b); if (bad) return res.status(400).json({ error: bad });
    const d = new Date(), id = `JS-${d.toISOString().slice(2, 10).replace(/-/g, '')}-${randomBytes(3).toString('hex').toUpperCase()}`, dir = path.join(dataDir, id), s = b.design.state;
    const order = {
      id, at: d.toISOString(), status: 'baru', customer: { name: b.customer.name.trim(), phone: b.customer.phone, note: b.customer.note || '' }, model: s.model, collar: COLLARS.includes(s.collar) ? s.collar : null, total: s.roster.length,
      sizes: Object.fromEntries(SIZES.map(z => [z, s.roster.filter(p => p.size === z).length])), roster: s.roster.map(({ name, number, size }) => ({ name, number, size })),
    };
    await fs.mkdir(dir, { recursive: true });
    await Promise.all([fs.writeFile(path.join(dir, 'desain.jersey.json'), JSON.stringify(b.design)), ...['front', 'back'].map(k => fs.writeFile(path.join(dir, `mockup-${k}.png`), png(b.mockups[k])))]);
    await fs.writeFile(path.join(dir, 'pesanan.json'), JSON.stringify(order, null, 2));
    res.status(201).json({ id });
  });
  const admin = (req, res, next) => {
    const got = Buffer.from((req.get('authorization') || '').replace(/^Bearer /, '')), want = Buffer.from(adminToken);
    if (!adminToken || got.length !== want.length || !timingSafeEqual(got, want)) return res.status(401).json({ error: 'Tidak diizinkan.' });
    next();
  };
  app.get('/api/admin/orders', admin, async (_, res) => {
    const ids = await fs.readdir(dataDir).catch(() => []), out = [];
    for (const id of ids) try { out.push(JSON.parse(await fs.readFile(path.join(dataDir, id, 'pesanan.json'), 'utf8'))); } catch { /* incomplete folder */ }
    res.json(out.sort((a, b) => b.at.localeCompare(a.at)));
  });
  app.get('/api/admin/orders/:id/:file', admin, (req, res) => {
    const { id, file } = req.params;
    if (!/^JS-\d{6}-[0-9A-F]{6}$/.test(id) || !['pesanan.json', 'desain.jersey.json', 'mockup-front.png', 'mockup-back.png'].includes(file)) return res.status(404).json({ error: 'Tidak ada.' });
    res.sendFile(file, { root: path.resolve(dataDir, id) }, e => { if (e && !res.headersSent) res.status(404).json({ error: 'Tidak ada.' }); });
  });
  app.use('/api', (_, res) => res.status(404).json({ error: 'Tidak ada.' }));
  app.use(express.static(path.join(here, '..', 'dist')));
  app.get('/', (_, res) => res.status(503).send('Jalankan "npm run build" dulu.'));
  app.use((e, _req, res, _next) => {
    const big = e.type === 'entity.too.large'; if (!big && e.type !== 'entity.parse.failed') console.error(e);
    res.status(big ? 413 : e.status || 500).json({ error: big ? 'Desain terlalu besar. Kecilkan ukuran file gambar.' : 'Terjadi kesalahan di server.' });
  });
  return app;
}
