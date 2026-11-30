// Reader for CorelDRAW X6 and newer (.cdr is a ZIP with RIFF data). Returns vector objects in millimetres.
const dec = new TextDecoder();
export const isZip = b => b[0] === 0x50 && b[1] === 0x4b;

export async function unzip(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ZIP rusak.');
  const n = v.getUint16(e + 10, true), files = new Map(); let o = v.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = v.getUint16(o + 10, true), size = v.getUint32(o + 20, true), full = v.getUint32(o + 24, true), nl = v.getUint16(o + 28, true), xl = v.getUint16(o + 30, true), cl = v.getUint16(o + 32, true), at = v.getUint32(o + 42, true), name = dec.decode(u8.subarray(o + 46, o + 46 + nl));
    if (full > 400e6) throw new Error('Isi file terlalu besar.');
    const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u8.subarray(s, s + size);
    files.set(name, method === 0 ? async () => raw : method === 8 ? async () => new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : async () => { throw new Error('Kompresi tidak didukung.'); });
    o += 46 + nl + xl + cl;
  }
  return files;
}

const view = u => new DataView(u.buffer, u.byteOffset, u.byteLength);
const hex = (r, g, b) => '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
function color(d, o) { // colour record: 01 0c 00 00 00, model u16, palette u16, 4 bytes, value
  const m = d.getUint16(o + 5, true), a = [0, 1, 2, 3].map(i => d.getUint8(o + 13 + i)), cmyk = (c, m2, y, k) => hex(255 * (1 - c) * (1 - k), 255 * (1 - m2) * (1 - k), 255 * (1 - y) * (1 - k));
  if (m === 5) return hex(a[2], a[1], a[0]);
  if (m === 2) return cmyk(...a.map(x => x / 100));
  if (m === 3) return cmyk(...a.map(x => x / 255));
  if (m === 9) return hex(a[0], a[0], a[0]);
  if (m === 0x14) return '#000000';
  return '#808080';
}
const mul = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export async function readCdr(u8) {
  if (!isZip(u8)) throw new Error('CDR versi lama. Simpan ulang dari CorelDRAW sebagai versi X6 atau lebih baru.');
  const zip = await unzip(u8), get = async n => { const f = zip.get(n); if (!f) throw new Error('CDR ini tidak didukung. Simpan ulang sebagai versi X6 atau lebih baru.'); return f(); };
  const names = dec.decode(await get('content/dataFileList.dat')).split(/\r?\n/).filter(Boolean);
  const streams = await Promise.all(names.map(n => get('content/data/' + n))), root = await get('content/root.dat'), rv = view(root);
  const cc = o => String.fromCharCode(...root.subarray(o, o + 4));
  function body(o, n) { // a 16 byte record points at a range of an external stream
    if (n !== 16) return root.subarray(o, o + n);
    const s = rv.getInt32(o, true), len = rv.getUint32(o + 4, true), off = rv.getUint32(o + 8, true);
    if (s < 0) return root.subarray(o + 8, o + 8 + Math.min(8, len));
    const x = streams[s]?.subarray(off, off + len); if (!x || x.length !== len) throw new Error('Data CDR tidak lengkap.'); return x;
  }
  function tree(o, end) {
    const out = [];
    while (o + 8 <= end) {
      const id = cc(o), n = rv.getUint32(o + 4, true), p = o + 8; if (p + n > end) break;
      out.push(id === 'LIST' || id === 'RIFF' ? { id: cc(p), kids: tree(p + 4, p + n) } : { id, get data() { return body(p, n); } });
      o = p + n + (n & 1);
    }
    return out;
  }
  const top = tree(0, root.length)[0]; if (!top || !top.id.startsWith('CDR')) throw new Error('Bukan file CDR.');
  const find = (k, id) => k.find(x => x.id === id), all = (k, id) => k.filter(x => x.id === id), doc = find(top.kids, 'doc ');
  const warn = new Set(), fills = new Map(), lines = new Map(), clips = new Map(), bmps = new Map();

  for (const f of all(find(doc.kids, 'filt')?.kids || [], 'filc')) for (const c of all(f.kids, 'fild')) {
    const d = view(c.data), id = d.getUint32(0, true), type = d.getUint16(12, true);
    if (type === 1 && d.byteLength > 45) fills.set(id, color(d, 22)); else if (type === 0) fills.set(id, null); else { fills.set(id, '#b0b0b0'); warn.add('Isian gradasi atau tekstur diganti abu-abu.'); }
  }
  for (const c of all(find(doc.kids, 'otlt')?.kids || [], 'outl')) { const d = view(c.data); if (d.byteLength > 100) lines.set(d.getUint32(0, true), { color: color(d, 24), width: d.getUint32(81, true) / 1e4 }); }
  for (const c of find(top.kids, 'bmpt') ? all(find(top.kids, 'bmpt').kids, 'bmp ') : []) { try { const b = bitmap(c.data); bmps.set(b.id, b); } catch { warn.add('Satu gambar di dalam CDR tidak bisa dibaca.'); } }
  for (const c of find(doc.kids, 'clpt')?.kids || []) { const s = find(c.kids || [], 'spnd'); if (s) clips.set(view(s.data).getUint32(0, true), c); }
  let texts = []; try { const x = dec.decode(await get('META-INF/textinfo.xml')); texts = [...x.matchAll(/<TextStream>([\s\S]*?)<\/TextStream>/g)].map(m => [...m[1].matchAll(/<TextRun[^>]*>([\s\S]*?)<\/TextRun>/g)].map(r => r[1]).join('').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim()); } catch { /* optional */ }
  let textAt = 0; const isText = new Map();
  // Text strings are listed in the order the text objects appear on the page.
  const order = k => { for (const c of k) { if (c.id === 'obj ') { const l = loda(c); if (l?.type === 4) isText.set(c, texts[textAt++] || ''); } if (c.kids) order(c.kids); } };

  function loda(node) {
    const g = find(node.kids, 'lgob'), l = g && find(g.kids, 'loda'); if (!l) return null;
    const u = l.data, d = view(u), n = d.getUint32(4, true), sa = d.getUint32(8, true), st = d.getUint32(12, true), args = new Map();
    for (let i = 0; i < n; i++) args.set(d.getUint32(st + (n - 1 - i) * 4, true), d.getUint32(sa + i * 4, true));
    let m = [1, 0, 0, 1, 0, 0];
    for (const t of find(g.kids, 'trfl') ? all(find(g.kids, 'trfl').kids, 'trfd') : []) {
      const q = view(t.data), cnt = q.getUint32(4, true), so = q.getUint32(8, true);
      for (let i = 0; i < cnt; i++) { const o = q.getUint32(so + i * 4, true) + 8; if (o + 56 <= q.byteLength && q.getUint16(o, true) === 8) { const f = k => q.getFloat64(o + 8 + k * 8, true); m = mul([f(0), f(3), f(1), f(4), f(2) / 1e4, f(5) / 1e4], m); } }
    }
    return { type: d.getUint32(16, true), d, args, m };
  }
  function points(l) { // → [[op, x, y, ...]] in mm after the object's transform
    const { d, args, m, type } = l, o = args.get(0x1e); if (o == null) return null; const P = (x, y) => apply(m, x / 1e4, y / 1e4);
    if (type === 1) { const w = d.getFloat64(o, true), h = d.getFloat64(o + 8, true), c = [[0, 0], [w, 0], [w, h], [0, h]].map(p => P(...p)); return [['M', ...c[0]], ...c.slice(1).map(p => ['L', ...p]), ['Z']]; }
    if (type === 2) { const w = d.getFloat64(o, true), h = d.getFloat64(o + 8, true), k = .5523, a = w / 2, b = h / 2, q = (...p) => p.flatMap(([x, y]) => P(a + a * x, b + b * y)); return [['M', ...q([1, 0])], ['C', ...q([1, k], [k, 1], [0, 1])], ['C', ...q([-k, 1], [-1, k], [-1, 0])], ['C', ...q([-1, -k], [-k, -1], [0, -1])], ['C', ...q([k, -1], [1, -k], [1, 0])], ['Z']]; }
    if (type !== 3) return null;
    const s = o, n = d.getUint16(s, true);
    const out = [], ty = s + 4 + n * 8; let ctl = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = P(d.getInt32(s + 4 + i * 8, true), d.getInt32(s + 8 + i * 8, true)), t = d.getUint8(ty + i), k = t & 0xc0;
      if (k === 0xc0) { ctl.push(x, y); continue; }
      if (k === 0) out.push(['M', x, y]); else if (k === 0x80 && ctl.length >= 4) out.push(['C', ...ctl.slice(0, 4), x, y]); else out.push(['L', x, y]);
      ctl = []; if (t & 8 && k) out.push(['Z']);
    }
    return out;
  }
  function emit(node, out, depth = 0) {
    if (depth > 40) return;
    if (node.id === 'obj ') {
      const l = loda(node); if (!l) return; const { d, args } = l, u = k => args.has(k) ? d.getUint32(args.get(k), true) : null, bb = find(node.kids, 'bbox'), b = bb && view(bb.data), box = b && [0, 4, 8, 12].map(k => b.getInt32(k, true) / 1e4), rect = box && [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
      const it = { box: rect, fill: fills.get(u(0x14)) ?? null, line: lines.get(u(0x0a)) || null };
      if (l.type === 4) out.push({ ...it, t: 'text', text: isText.get(node) || '' });
      else if (l.type === 5) { const o = args.get(0x1e), im = o + 52 <= d.byteLength && bmps.get(d.getUint32(o + 48, true)); if (im) out.push({ ...it, t: 'bitmap', img: im, w: d.getInt32(o + 4, true) / 1e4, h: d.getInt32(o + 8, true) / 1e4, m: l.m }); else warn.add('Satu gambar di dalam CDR tidak bisa dibaca.'); }
      else {
        const path = points(l); if (!path) { warn.add('Beberapa objek khusus CorelDRAW dilewati. Ubah jadi kurva (Ctrl+Q) sebelum impor.'); return; }
        const clip = clips.get(u(0x1f45)), kids = []; if (clip) emit(clip, kids, depth + 1);
        out.push({ ...it, t: 'path', path, kids: clip ? kids : null });
      }
    } else if (node.id === 'grp ' || node.id === 'layr' || node.id === 'gobj') [...node.kids].reverse().forEach(k => k.kids && emit(k, out, depth + 1));
  }
  const pages = all(top.kids, 'page'), page = pages[pages.length - 1], items = []; order(page.kids);
  page.kids.filter(k => k.id === 'gobj').forEach(k => emit(k, items));
  return { items, warnings: [...warn] };
}

// Raw bitmap record: header, then bottom-up rows; an optional 8-bit mask follows in the same format.
function raster(u, d, o) {
  if (u[o] !== 0x52 || u[o + 1] !== 0x49) return null;
  const size = d.getUint32(o + 2, true), at = d.getUint32(o + 10, true), w = d.getUint32(o + 22, true), h = d.getUint32(o + 26, true), bpp = d.getUint32(o + 34, true), stride = d.getUint32(o + 38, true);
  if (!w || !h || w > 20000 || h > 20000 || o + at + stride * h > u.length || stride < w * bpp / 8) return null;
  return { size, w, h, bpp, stride, at: o + at };
}
function bitmap(u) {
  const d = view(u), id = d.getUint32(0, true), a = raster(u, d, 40); if (!a || ![8, 24, 32].includes(a.bpp)) throw new Error('bitmap');
  const mo = 40 + a.size, mask = mo + 80 < u.length ? raster(u, d, mo) : null;
  return { id, w: a.w, h: a.h, rgba(scale = 1) { // decoded on demand, optionally reduced
    const W = Math.max(1, Math.round(a.w * scale)), H = Math.max(1, Math.round(a.h * scale)), out = new Uint8ClampedArray(W * H * 4), b = a.bpp / 8;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = Math.min(a.w - 1, Math.floor(x / scale)), sy = a.h - 1 - Math.min(a.h - 1, Math.floor(y / scale)), s = a.at + sy * a.stride + sx * b, t = (y * W + x) * 4;
      if (b === 1) out[t] = out[t + 1] = out[t + 2] = u[s]; else { out[t] = u[s + 2]; out[t + 1] = u[s + 1]; out[t + 2] = u[s]; }
      out[t + 3] = mask && mask.bpp === 8 && mask.w === a.w && mask.h === a.h ? u[mask.at + sy * mask.stride + sx] : 255;
    }
    return { w: W, h: H, data: out };
  } };
}
