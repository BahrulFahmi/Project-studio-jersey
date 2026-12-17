import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './app.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const good = () => ({ customer: { name: 'Uji Coba', phone: '081234567890', note: '' }, design: { v: 2, state: { model: 'pendek', layers: [], roster: [{ name: 'RAKA', number: '10', size: 'L' }] }, assets: [] }, mockups: { front: png, back: png } });
async function run(fn) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'jersey-')), srv = createApp({ dataDir, siteDir: path.join(dataDir, 'site'), adminToken: 'rahasia-uji' }).listen(0), base = `http://localhost:${srv.address().port}`;
  const post = b => fetch(base + '/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  try { await fn({ base, post, dataDir }); } finally { srv.closeAllConnections(); srv.close(); await fs.rm(dataDir, { recursive: true, force: true }); }
}
test('saves a valid order and lists it for the admin only', () => run(async ({ base, post, dataDir }) => {
  const r = await post(good()), { id } = await r.json(); assert.equal(r.status, 201); assert.match(id, /^JS-\d{6}-[0-9A-F]{6}$/);
  assert.deepEqual((await fs.readdir(path.join(dataDir, id))).sort(), ['desain.jersey.json', 'mockup-back.png', 'mockup-front.png', 'pesanan.json']);
  assert.equal((await fetch(base + '/api/admin/orders')).status, 401);
  const headers = { authorization: 'Bearer rahasia-uji' }, list = await (await fetch(base + '/api/admin/orders', { headers })).json(); assert.equal(list[0].sizes.L, 1);
  const img = await fetch(`${base}/api/admin/orders/${id}/mockup-front.png`, { headers }); assert.equal(img.headers.get('content-type'), 'image/png'); await img.arrayBuffer();
  assert.equal((await fetch(`${base}/api/admin/orders/${id}/..%2f..%2fpackage.json`, { headers })).status, 404);
}));
test('works out the price from the catalog, not from the browser', () => run(async ({ base, post }) => {
  const b = good(); b.options = { fabric: 'Milano', express: true }; b.estimate = { total: 1 }; assert.equal((await post(b)).status, 201);
  const [o] = await (await fetch(base + '/api/admin/orders', { headers: { authorization: 'Bearer rahasia-uji' } })).json();
  // 120000 base + 20000 Milano, + 15000 Express for one piece, + 50000 because it is under 6 pieces
  assert.equal(o.fabric, 'Milano'); assert.deepEqual(o.estimate, { subtotal: 140000, express: 15000, smallOrder: 50000, total: 205000 });
}));
test('rejects bad input', () => run(async ({ post }) => {
  for (const f of [b => { b.customer.phone = '123'; }, b => { b.customer.name = ''; }, b => { b.design.state.roster = []; }, b => { b.design.state.roster[0].size = 'XXS'; }, b => { b.mockups.front = 'data:image/svg+xml,x'; }, b => { b.web = 'bot'; }]) { const b = good(); f(b); assert.equal((await post(b)).status, 400); }
}));
test('limits repeated orders', () => run(async ({ post }) => { const codes = []; for (let i = 0; i < 9; i++) codes.push((await post(good())).status); assert.equal(codes[8], 429); }));
test('admin stays closed without a token', async () => {
  const srv = createApp({ adminToken: '' }).listen(0);
  try { assert.equal((await fetch(`http://localhost:${srv.address().port}/api/admin/orders`, { headers: { authorization: 'Bearer ' } })).status, 401); } finally { srv.closeAllConnections(); srv.close(); }
});
test('admin saves prices and photos; the page then reads them', () => run(async ({ base }) => {
  const auth = { authorization: 'Bearer rahasia-uji' }, cat = await (await fetch(base + '/api/catalog')).json();
  cat.products.pendek.price = 99000;
  assert.equal((await fetch(base + '/api/admin/catalog', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cat) })).status, 401);
  const put = c => fetch(base + '/api/admin/catalog', { method: 'PUT', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(c) });
  assert.equal((await put(cat)).status, 200);
  assert.equal((await (await fetch(base + '/api/catalog')).json()).products.pendek.price, 99000);
  assert.equal((await put({ ...cat, products: { ...cat.products, pendek: { price: -1 } } })).status, 400);
  assert.equal((await put({ ...cat, gallery: [{ src: 'https://elsewhere.example/x.jpg' }] })).status, 400);
  assert.equal((await put({ ...cat, contact: { whatsapp: '0812-3456-7890', instagram: '@chttn.basic' } })).status, 200);
  const k = (await (await fetch(base + '/api/catalog')).json()).contact;
  assert.equal(k.whatsapp, '6281234567890'); assert.equal(k.instagram, 'chttn.basic');
  assert.equal((await put({ ...cat, contact: { whatsapp: '12345' } })).status, 400);
  assert.equal((await put({ ...cat, contact: { maps: 'javascript:alert(1)' } })).status, 400);
  // Pictures are judged by their bytes: a PNG is kept, an SVG is refused.
  const bytes = Buffer.from(png.split(',')[1], 'base64'), up = await fetch(base + '/api/admin/media', { method: 'POST', headers: { ...auth, 'content-type': 'image/png' }, body: bytes });
  assert.equal(up.status, 201); const { url } = await up.json(); assert.match(url, /^\/media\/[0-9a-f]{16}\.png$/);
  assert.equal((await fetch(base + '/api/admin/media', { method: 'POST', headers: { ...auth, 'content-type': 'image/svg+xml' }, body: '<svg/>' })).status, 400);
  const got = await fetch(base + url); assert.equal(got.status, 200); assert.equal(got.headers.get('content-type'), 'image/png'); await got.arrayBuffer();
  assert.equal((await put({ ...cat, gallery: [{ src: url, title: 'Kaos satuan' }] })).status, 200);
  assert.equal((await fetch(base + '/media/../catalog.json')).status, 404);
}));
