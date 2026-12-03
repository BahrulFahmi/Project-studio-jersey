// Writes a CorelDRAW X7 file by filling a stripped document template with curves, clips and pictures.
import { zip } from './exporter.js';

const enc = new TextEncoder(), fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const view = u => new DataView(u.buffer, u.byteOffset, u.byteLength);
const join = list => { let n = 0; for (const a of list) n += a.length; const o = new Uint8Array(n); n = 0; for (const a of list) { o.set(a, n); n += a.length; } return o; };
const u32 = (...v) => { const a = new Uint8Array(v.length * 4), d = view(a); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0, true)); return a; };
const i32 = (...v) => { const a = new Uint8Array(v.length * 4), d = view(a); v.forEach((x, i) => d.setInt32(i * 4, Math.round(x), true)); return a; };
const guid = () => crypto.getRandomValues(new Uint8Array(16));
const kid = (n, id) => n[1].find(k => k[0] === id);
const clone = n => Array.isArray(n[1]) ? [n[0], n[1].map(clone)] : [...n];
const bytes = n => typeof n[1] === 'string' ? fromB64(n[1]) : n[1];
const set = (n, id, data) => { const k = kid(n, id); if (k) k[1] = data; };

function readArgs(node) {
  const u = bytes(kid(kid(node, 'lgob'), 'loda')), d = view(u), n = d.getUint32(4, true), sa = d.getUint32(8, true), st = d.getUint32(12, true), out = [];
  for (let i = 0; i < n; i++) out.push([d.getUint32(st + (n - 1 - i) * 4, true), u.slice(d.getUint32(sa + i * 4, true), d.getUint32(sa + i * 4 + 4, true))]);
  return { type: d.getUint32(16, true), args: out };
}
function writeArgs(node, { type, args }) {
  const n = args.length, base = 20 + (n + 1) * 4 + n * 4, off = []; let p = base; for (const [, v] of args) { off.push(p); p += v.length; }
  kid(kid(node, 'lgob'), 'loda')[1] = join([u32(p, n, 20, 20 + (n + 1) * 4, type, ...off, p, ...args.map(a => a[0]).reverse()), ...args.map(a => a[1])]);
}
const arg = (o, id, v) => { const a = o.args.find(x => x[0] === id); if (a) a[1] = v; };
function trafo(node, m) {
  const t = kid(kid(kid(node, 'lgob'), 'trfl'), 'trfd'); if (!t) return; const u = bytes(t), d = view(u), o = d.getUint32(d.getUint32(8, true), true) + 8;
  [m[0], m[2], m[4] * 1e4, m[1], m[3], m[5] * 1e4].forEach((v, i) => d.setFloat64(o + 8 + i * 8, v, true)); t[1] = u;
}
function style(o, rgb) { // the JSON copy of the fill must agree with the fill record
  const a = o.args.find(x => x[0] === 0xc9); if (!a) return; let s = new TextDecoder().decode(a[1].subarray(8));
  s = s.replace(/"primaryColor":"[^"]*"/, `"primaryColor":"RGB255,USER,${rgb.join(',')},100,00000000-0000-0000-0000-000000000000"`); const b = enc.encode(s); a[1] = join([a[1].slice(0, 4), u32(b.length), b]);
}
const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function bounds(d) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [, ...a] of d) for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); } return [x0, y0, x1, y1]; }

// Corel node flags: 0x0c start of a closed path, 0x44 line, 0xc0 control, 0x84 curve end; 0x08 marks the last node.
function curve(d) {
  const xy = [], ty = []; let start = null;
  const close = () => { if (!start || !ty.length) return; const n = xy.length; if (Math.hypot(xy[n - 2] - start[0], xy[n - 1] - start[1]) > 1e-4) { xy.push(...start); ty.push(0x44); } ty[ty.length - 1] = (ty[ty.length - 1] & 0xf0) | 8; start = null; };
  for (const [op, ...a] of d) {
    if (op === 'M') { close(); start = a; xy.push(...a); ty.push(0x0c); } else if (op === 'L') { xy.push(...a); ty.push(0x44); } else if (op === 'C') { xy.push(...a); ty.push(0xc0, 0xc0, 0x84); } else close();
  }
  close(); const n = ty.length; if (n > 65000) throw new Error('kurva terlalu rumit untuk CDR');
  return join([u32(n), i32(...xy.map(v => v * 1e4)), Uint8Array.from(ty)]);
}

async function pixels(asset, opacity = 1) {
  const img = asset.img, k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
  const c = cv.getContext('2d'); c.globalAlpha = opacity; c.drawImage(img, 0, 0, cv.width, cv.height); return c.getImageData(0, 0, cv.width, cv.height);
}

export async function writeCdr({ w, h, items }, assets, preview) {
  const S0 = { fill: 0 };
  const T = structuredClone((await import('./cdrTemplate.json')).default), root = T.root, doc = kid(root, 'doc '), filt = kid(doc, 'filt')[1], clpt = kid(doc, 'clpt')[1], bmpt = kid(root, 'bmpt')[1], P = T.proto;
  filt.forEach(f => { const r = kid(f, 'fild'); if (r) S0.fill = Math.max(S0.fill, view(bytes(r)).getUint32(0, true)); });
  const page = root[1].filter(k => k[0] === 'page')[1], layer = kid(page, 'gobj')[1].filter(k => k[0] === 'layr')[3];
  // New fills take the ids right after the template's own, as CorelDRAW numbers them.
  const S = { uid: 0x100, usdn: 0x7000, clip: 0, fill: S0.fill, fills: new Map(), bmp: 0, imgs: new Map(), lost: new Set() };
  const fillId = c => { if (!S.fills.has(c)) { const f = clone(P.fild), n = kid(f, 'fild'), u = bytes(n).slice(), d = view(u), [r, g, b] = rgbOf(c); d.setUint32(0, ++S.fill, true); u.set([b, g, r, 0], 35); n[1] = u; filt.push(f); S.fills.set(c, S.fill); } return S.fills.get(c); };
  const box = (n, [x0, y0, x1, y1]) => { set(n, 'spid', guid()); set(n, 'bbox', i32(x0 * 1e4, y1 * 1e4, x1 * 1e4, y0 * 1e4)); set(n, 'obbx', i32(x0 * 1e4, y1 * 1e4, x1 * 1e4, y0 * 1e4, x0 * 1e4, y1 * 1e4, x1 * 1e4, y0 * 1e4)); if (kid(n, 'usdn')) set(n, 'usdn', u32(++S.usdn)); };
  async function picture(it) {
    const key = it.asset + (it.opacity ?? 1), a = assets.get(it.asset); if (!a?.img) return null;
    if (!S.imgs.has(key)) {
      const im = await pixels(a, it.opacity ?? 1), st = im.width * 3 + 3 & ~3, sz = st * im.height, ms = im.width + 3 & ~3, msz = ms * im.height, mh = fromB64(P.mask), head = fromB64(P.bmp[1]), id = ++S.bmp, A = new Uint8Array(sz), M = new Uint8Array(msz);
      for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) { const s = (y * im.width + x) * 4, t = (im.height - 1 - y) * st + x * 3; A[t] = im.data[s + 2]; A[t + 1] = im.data[s + 1]; A[t + 2] = im.data[s]; M[(im.height - 1 - y) * ms + x] = im.data[s + 3]; }
      const fix = (u, o, stride, size) => { const d = view(u); d.setUint32(o + 2, size + d.getUint32(o + 10, true), true); d.setUint32(o + 22, im.width, true); d.setUint32(o + 26, im.height, true); d.setUint32(o + 38, stride, true); d.setUint32(o + 42, size, true); };
      fix(head, 40, st, sz); fix(mh, 0, ms, msz); const total = head.length + sz + mh.length + msz, d = view(head); d.setUint32(0, id, true); d.setUint32(12, total - 8, true); d.setUint32(24, head.length + sz - 8, true);
      bmpt.push(['bmp ', join([head, A, mh, M]), 0]); S.imgs.set(key, { id, w: im.width, h: im.height });
    }
    const B = S.imgs.get(key), [p, q, r] = it.corners, W = Math.hypot(q[0] - p[0], q[1] - p[1]), H = Math.hypot(r[0] - p[0], r[1] - p[1]), n = clone(P.bitmap), o = readArgs(n), m = [(q[0] - p[0]) / W, (q[1] - p[1]) / W, (r[0] - p[0]) / H, (r[1] - p[1]) / H, p[0], p[1]];
    const c = o.args.find(x => x[0] === 0x1e)[1], d = view(c); [0, 4, 20, 24].forEach((k, i) => { d.setInt32(4 + (i < 2 ? i * 4 : 16 + (i - 2) * 4), Math.round((i % 2 ? H : W) * 1e4), true); });
    d.setUint32(36, B.w, true); d.setUint32(40, B.h, true); d.setUint32(48, B.id, true); d.setUint32(44, 0, true);
    for (let k = 52; k + 4 <= c.length; k += 4) { const v = d.getUint32(k, true); if (v === 0x119a2e) d.setUint32(k, Math.round(W * 1e4), true); else if (v === 0xf72f8) d.setUint32(k, Math.round(H * 1e4), true); }
    arg(o, 0x64, u32(++S.uid)); writeArgs(n, o); trafo(n, m);
    const xs = [p[0], q[0], r[0], q[0] + r[0] - p[0]], ys = [p[1], q[1], r[1], q[1] + r[1] - p[1]]; box(n, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]); return n;
  }
  async function shape(it) {
    if (it.t === 'image') return picture(it);
    const kids = []; for (const k of it.kids || []) { const n = await shape(k); if (n) kids.push(n); }
    const clip = kids.length > 0, n = clone(clip ? P.clipObj : P.curve), o = readArgs(n), c = it.fill || '#ffffff'; if (!it.fill && !clip) return null;
    if (it.stroke && !it.name) S.lost.add('Garis luar huruf tidak ikut di CDR.');
    if (clip) {
      const id = ++S.clip, g = clone(P.clipGroup), q = readArgs(g); arg(q, 0x64, u32(++S.uid)); writeArgs(g, q); trafo(g, [1, 0, 0, 1, 0, 0]); set(g, 'spnd', u32(id)); box(g, bounds(it.d)); g[1].push(...kids.reverse()); clpt.push(g);
      arg(o, 0x9d08, u32(id)); arg(o, 0x1f45, u32(id, 1, 0, 1));
    }
    arg(o, 0x1e, curve(it.d)); arg(o, 0x14, u32(fillId(c))); arg(o, 0x0a, u32(it.name ? 3 : 1)); arg(o, 0x64, u32(++S.uid)); style(o, rgbOf(c)); writeArgs(n, o); trafo(n, [1, 0, 0, 1, 0, 0]); box(n, bounds(it.d)); return n;
  }
  const objs = []; for (const it of items) { const n = await shape(it); if (n) objs.push(n); }
  layer[1].push(...objs.reverse()); box(page, [0, 0, w, h]);

  // Lay the records out again: short data stays inline, the rest goes to its stream.
  const streams = T.names.map(() => ({ parts: [], n: 0 }));
  const pack = n => {
    if (Array.isArray(n[1])) { const body = join(n[1].map(pack)), id = n[0].startsWith('CDR') ? 'RIFF' : 'LIST'; return join([enc.encode(id), u32(body.length + 4), enc.encode(n[0]), body]); }
    const b = bytes(n); let ref;
    if (b.length <= 8) { const pad = new Uint8Array(8); pad.set(b); ref = join([i32(-1), u32(b.length), pad]); } else { const k = n[2] > 0 || n[0] === 'bmp ' ? Math.max(0, n[2]) : 3, s = streams[k], at = s.n; s.parts.push(b); s.n += b.length; ref = join([i32(k), u32(b.length, at, 0)]); }
    return join([enc.encode(n[0]), u32(16), ref]);
  };
  const rootData = pack(root), files = new Map(Object.entries(T.files).map(([k, v]) => [k, fromB64(v)]));
  const x = s => enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n' + s);
  files.set('content/root.dat', rootData); files.set('content/dataFileList.dat', enc.encode(T.names.join('\n'))); T.names.forEach((n, i) => files.set('content/data/' + n, join(streams[i].parts)));
  files.set('previews/thumbnail.png', preview); files.set('previews/page1.png', preview);
  files.set('META-INF/textinfo.xml', x('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns="http://namespace.corel.com/Cdr/metadata"><ObjectNames><rdf:Bag /></ObjectNames><LayerNames><rdf:Bag><rdf:li>Layer 1</rdf:li></rdf:Bag></LayerNames><PageNames><rdf:Bag /></PageNames></rdf:Description></rdf:RDF></x:xmpmeta>'));
  files.set('META-INF/metadata.xml', x('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:cdrinfo="http://namespace.corel.com/cdr/metadata/1.0/fileinfo/" xmlns:cdr="http://namespace.corel.com/cdr/metadata/1.0/"><dc:format>application/x-vnd.corel.zcf.draw.document+zip</dc:format><cdr:ProductName>CorelDRAW</cdr:ProductName><cdr:CoreVersion>1700</cdr:CoreVersion><cdr:AppVersion>2450</cdr:AppVersion><cdrinfo:NumPages>1</cdrinfo:NumPages></rdf:Description></rdf:RDF></x:xmpmeta>'));
  const order = ['mimetype', ...[...files.keys()].filter(k => k !== 'mimetype')];
  return { blob: zip(order.map(k => [k, files.get(k)]), 'application/x-vnd.corel.zcf.draw.document+zip'), warnings: [...S.lost] };
}
