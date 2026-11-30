import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './app.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const good = () => ({ customer: { name: 'Uji Coba', phone: '081234567890', note: '' }, design: { v: 2, state: { model: 'pendek', layers: [], roster: [{ name: 'RAKA', number: '10', size: 'L' }] }, assets: [] }, mockups: { front: png, back: png } });
async function run(fn) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'jersey-')), srv = createApp({ dataDir, adminToken: 'rahasia-uji' }).listen(0), base = `http://localhost:${srv.address().port}`;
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
test('rejects bad input', () => run(async ({ post }) => {
  for (const f of [b => { b.customer.phone = '123'; }, b => { b.customer.name = ''; }, b => { b.design.state.roster = []; }, b => { b.design.state.roster[0].size = 'XXS'; }, b => { b.mockups.front = 'data:image/svg+xml,x'; }, b => { b.web = 'bot'; }]) { const b = good(); f(b); assert.equal((await post(b)).status, 400); }
}));
test('limits repeated orders', () => run(async ({ post }) => { const codes = []; for (let i = 0; i < 9; i++) codes.push((await post(good())).status); assert.equal(codes[8], 429); }));
test('admin stays closed without a token', async () => {
  const srv = createApp({ adminToken: '' }).listen(0);
  try { assert.equal((await fetch(`http://localhost:${srv.address().port}/api/admin/orders`, { headers: { authorization: 'Bearer ' } })).status, 401); } finally { srv.closeAllConnections(); srv.close(); }
});
