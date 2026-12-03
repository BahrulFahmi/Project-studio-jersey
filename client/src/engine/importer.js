// Turns a PNG, SVG or CDR pattern sheet into separate pieces that can be assigned to the jersey.
import { readCdr, apply } from './cdr.js';
import { assets, collarPieces, livePieces, model } from './sheet.js';
import { uid, loadImg } from '../store.js';

const LABEL = /kerah|depan|belakang|kanan|kiri|front|back|size|ukuran/i;
function guessFromText(t) {
  if (/kerah|collar|\brib\b/i.test(t)) return /daun|leaf/i.test(t) ? 'leaf' : /kaki|stand/i.test(t) ? 'stand' : /belakang|back/i.test(t) ? 'ribB' : 'ribF';
  if (/kanan|right/i.test(t)) return 'sleeveR';
  if (/kiri|left/i.test(t)) return 'sleeveL';
  if (/depan|front/i.test(t)) return 'front';
  if (/belakang|punggung|back/i.test(t)) return 'back';
  return null;
}
// Groups carry a transform in cm, y up: x' = a x + c y + e, y' = b x + d y + f.
const group = (m, kids) => ({ t: 'g', m, kids });
const mapPt = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
// A tall strip such as a jacket collar drawn upright is turned to lie along the piece.
function turn(p) {
  const m = [0, -1, 1, 0, 0, p.w];
  p.skin = { w: p.h, h: p.w, fill: p.skin.fill, items: [group(m, p.skin.items)] };
  p.layers = p.layers.map(l => { const [px, py] = mapPt(m, l.px, l.py); return { ...l, px, py, rot: (l.rot || 0) - 90 }; });
  [p.w, p.h] = [p.h, p.w]; return p;
}
// Pieces cut apart in the file (a jacket front in two halves, a waistband in three) become one piece, left to right.
function join(list) {
  const out = list[0], h = Math.max(...list.map(p => p.h)); let x = 0; const items = [], layers = [];
  for (const p of list) { items.push(group([1, 0, 0, 1, x, 0], p.skin.items)); layers.push(...p.layers.map(l => ({ ...l, px: l.px + x }))); x += p.w; }
  return { ...out, w: x, h, real: list.every(p => p.real), skin: { w: x, h, fill: out.skin.fill, items }, layers, label: list.map(p => p.label).filter(Boolean).join(' + ') };
}
// Fills any unassigned role: tall pieces are bodies, wide pieces are sleeves, thin strips are collars and bands.
function assign(input) {
  const parts = collarPieces(), live = livePieces(), jacket = live.includes('waist'); let pieces = input;
  for (const p of pieces) if (p.role && !live.includes(p.role)) p.role = ['ribF', 'ribB', 'stand', 'leaf'].includes(p.role) ? parts[0] || '' : '';
  // A piece read at its real size (CDR) is matched to the studio piece of that size. A sheet from a picture has no size, so its scale is taken
  // from the largest piece, the body. A pair goes right then left by position; front and back are told apart by the neckline below.
  const box = r => model().pieces[r].box, dim = r => { const [x0, y0, x1, y1] = box(r); return [x1 - x0, y1 - y0]; };
  const body = pieces.reduce((a, p) => !a || p.w * p.h > a.w * a.h ? p : a, null), [bw, bh] = dim('back'), unit = p => p.real ? 1 : body ? Math.sqrt(body.w * body.h / (bw * bh)) : 0;
  // A traced picture gains about a centimetre of outline, which matters on thin strips such as the collar stand.
  const off = (p, r) => { const [w, h] = dim(r), u = unit(p), slack = p.real ? 0 : 1.2, e = (v, s) => Math.max(0, Math.abs(v / u - s) - slack) / s; return Math.max(e(p.w, w), e(p.h, h)); };
  const kind = r => r === 'front' || r === 'back' ? 'body' : r.replace(/[RL]$/, ''), sized = new Map();
  for (const p of pieces.filter(p => unit(p) && !p.role)) { const [r, e] = live.map(r => [r, off(p, r)]).sort((a, b) => a[1] - b[1])[0] || []; if (e < .12) sized.set(p, kind(r)); }
  for (const k of new Set([...sized.values()].filter(k => k !== 'body'))) {
    const want = live.filter(r => kind(r) === k && !pieces.some(p => p.role === r)).sort((a, b) => b.endsWith('R') - a.endsWith('R'));
    pieces.filter(p => sized.get(p) === k).sort((a, b) => a.x - b.x).forEach((p, i) => { p.role = want[i] || ''; });
  }
  if (jacket) {
    pieces.filter(p => p.h / p.w > 4).forEach(p => { turn(p); p.role ||= 'stand'; });
    const area = p => p.w * p.h, tall = pieces.filter(p => !p.role && p.h > p.w).sort((a, b) => b.w - a.w);
    const halves = tall.slice(1).filter(p => p.w < tall[0].w * .7 && p.h > tall[0].h * .85).slice(0, 2), fronts = pieces.filter(p => p.role === 'front');
    const pair = fronts.length === 2 ? fronts : halves.length === 2 && !fronts.length ? halves : null;
    if (pair) { pair.sort((a, b) => a.x - b.x); const f = join(pair); f.role = 'front'; pieces = [...pieces.filter(p => !pair.includes(p)), f]; }
    const sleeves = pieces.filter(p => p.w >= p.h && p.w / p.h <= 4 && (!p.role || p.role.startsWith('sleeve'))).sort((a, b) => area(b) - area(a)), big = sleeves[0] ? area(sleeves[0]) : 0;
    sleeves.filter(p => area(p) < big * .25).sort((a, b) => a.x - b.x).forEach((p, i) => { p.role = p.role === 'sleeveL' ? 'cuffL' : p.role === 'sleeveR' ? 'cuffR' : ['cuffR', 'cuffL'][i] || ''; });
    const bands = pieces.filter(p => p.w / p.h > 4 && (!p.role || p.role === 'waist')).sort((a, b) => b.w - a.w);
    if (bands.length) { const [mid, ...rest] = bands, ordered = rest.length ? [rest[0], mid, ...rest.slice(1)] : [mid], wb = ordered.length > 1 ? join(ordered) : mid; wb.role = 'waist'; pieces = [...pieces.filter(p => !bands.includes(p)), wb]; }
  }
  const free = r => !pieces.some(p => p.role === r);
  const thin = p => p.w / p.h > 4; pieces.filter(p => !p.role && thin(p)).forEach(p => { p.role = parts.find(free) || ''; });
  const open = pieces.filter(p => !p.role && !thin(p)), tall = open.filter(p => p.h > p.w).sort((a, b) => b.neck - a.neck);
  tall.forEach(p => { p.role = ['front', 'back'].find(free) || ''; }); // the deeper neckline is the front
  open.filter(p => p.h <= p.w).forEach(p => { p.role = ['sleeveR', 'sleeveL'].find(free) || ''; });
  const seen = new Set(); for (const p of pieces) { if (seen.has(p.role)) p.role = ''; if (p.role) seen.add(p.role); }
  return pieces;
}
function addAsset(canvas, type = 'image/png') { const id = uid(), src = canvas.toDataURL(type); return loadImg(src).then(img => { assets.set(id, { src, img }); return id; }); }

// ---------- CDR
async function fromCdr(u8) {
  const { items, warnings } = await readCdr(u8), area = i => (i.box[2] - i.box[0]) * (i.box[3] - i.box[1]), shapes = items.filter(i => i.t === 'path' && i.box);
  if (!shapes.length) throw new Error('Tidak ada potongan pola di file ini.');
  const big = Math.max(...shapes.map(area)), inside = (a, b) => { const x = (a.box[0] + a.box[2]) / 2, y = (a.box[1] + a.box[3]) / 2; return x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3]; };
  let bases = shapes.filter(i => area(i) > big * .008); bases = bases.filter((i, n) => !bases.some((j, m) => m !== n && area(j) > area(i) * 1.02 && inside(i, j)));
  // Studio exports draw a piece twice when artwork runs past the cut line: the outline, then a PowerClip copy holding that artwork. Keep the copy with contents.
  const same = (a, b) => a.box.every((v, k) => Math.abs(v - b.box[k]) < 1), full = i => !!i.kids?.length;
  const dupes = new Set(bases.filter((i, n) => bases.some((j, m) => m !== n && same(i, j) && (full(j) && !full(i) || full(j) === full(i) && m < n))));
  bases = bases.filter(i => !dupes.has(i));
  const pieces = [];
  for (const base of bases.sort((a, b) => a.box[0] - b.box[0]).slice(0, 12)) {
    const [x0, y0, x1, y1] = base.box, w = (x1 - x0) / 10, h = (y1 - y0) / 10, cm = (x, y) => [(x - x0) / 10, (y - y0) / 10], layers = [], vec = [];
    const conv = i => ({ t: 'p', d: i.path.map(([op, ...a]) => { const o = [op]; for (let k = 0; k < a.length; k += 2) o.push(...cm(a[k], a[k + 1]).map(v => Math.round(v * 1e4) / 1e4)); return o; }), f: i.fill, s: i.fill ? undefined : i.line?.color, sw: (i.line?.width || 0) / 10, kids: i.kids ? i.kids.filter(k => k.t === 'path').map(conv) : undefined });
    const take = async it => {
      if (it.t === 'bitmap') {
        const k = Math.min(1, 2400 / Math.max(it.img.w, it.img.h)), r = it.img.rgba(k), cv = document.createElement('canvas'); cv.width = r.w; cv.height = r.h; cv.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
        const c = cm(...apply(it.m, it.w / 2, it.h / 2)), sx = Math.hypot(it.m[0], it.m[1]), sy = Math.hypot(it.m[2], it.m[3]);
        layers.push({ id: uid(), type: 'image', name: 'Gambar CDR', asset: await addAsset(cv), px: c[0], py: c[1], w: it.w * sx / 10, h: it.h * sy / 10, rot: Math.round(-Math.atan2(it.m[1], it.m[0]) * 180 / Math.PI * 10) / 10, opacity: 100, visible: true });
      } else if (it.t === 'text' && it.text && !(LABEL.test(it.text) && it.box[3] - it.box[1] < 12 && guessFromText(it.text))) {
        const c = cm((it.box[0] + it.box[2]) / 2, (it.box[1] + it.box[3]) / 2); layers.push({ id: uid(), type: 'text', text: it.text, font: 'Instrument Sans', color: it.fill || '#151a24', px: c[0], py: c[1], w: (it.box[2] - it.box[0]) / 10, h: (it.box[3] - it.box[1]) / 10 * 1.35, rot: 0, opacity: 100, visible: true });
      } else if (it.t === 'path') vec.push(conv(it));
    };
    const mine = items.filter(i => i !== base && i.box && inside(i, base) && !bases.includes(i) && !dupes.has(i));
    for (const k of base.kids || []) if (k.t !== 'path') await take(k);
    for (const i of mine) await take(i);
    const role = mine.filter(i => i.t === 'text').map(i => guessFromText(i.text)).find(Boolean) || null;
    const art = conv(base); art.f = undefined; art.s = undefined;
    const mid = base.path.flatMap(([, ...a]) => a.length ? [a.slice(-2)] : []).filter(([x, y]) => Math.abs(x - (x0 + x1) / 2) < (x1 - x0) * .14 && y > (y0 + y1) / 2).map(p => p[1]);
    pieces.push({ id: uid(), x: x0, role, neck: mid.length ? (y1 - Math.min(...mid)) / (y1 - y0) : 0, w, h, label: mine.find(i => i.t === 'text' && guessFromText(i.text))?.text || '', real: true, skin: { w, h, fill: base.fill || '#ffffff', items: [...(art.kids?.length ? [art] : []), ...vec] }, layers });
  }
  if (items.some(i => i.t === 'text')) warnings.push('Teks CDR masuk sebagai layer teks dengan font studio. Teks melengkung jadi lurus; ubah jadi kurva dulu bila harus persis.');
  return { pieces: assign(pieces), warnings };
}

// ---------- PNG, JPG, SVG: separate the sheet into pieces by flood filling the background
async function fromImage(file) {
  const src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); }), img = await loadImg(src);
  const nw = img.naturalWidth || 2000, nh = img.naturalHeight || 1000, vector = file.type === 'image/svg+xml', k = vector ? 3600 / Math.max(nw, nh) : Math.min(1, 6000 / Math.max(nw, nh)), W = Math.round(nw * k), H = Math.round(nh * k);
  const full = document.createElement('canvas'); full.width = W; full.height = H; const fc = full.getContext('2d', { willReadFrequently: true }); fc.imageSmoothingQuality = 'high'; fc.drawImage(img, 0, 0, W, H);
  // Work on a reduced copy; thin outlines survive because the darkest or most opaque pixel of each cell wins.
  const s = Math.max(1, Math.ceil(Math.max(W, H) / 1400)), gw = Math.ceil(W / s) + 2, gh = Math.ceil(H / s) + 2, wall = new Uint8Array(gw * gh), px = fc.getImageData(0, 0, W, H).data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; if (px[o + 3] > 40 && (px[o] < 236 || px[o + 1] < 236 || px[o + 2] < 236)) wall[(Math.floor(y / s) + 1) * gw + Math.floor(x / s) + 1] = 1; }
  let clear = 0; for (let o = 3; o < px.length; o += 4 * 97) if (px[o] < 40) clear++;
  if (clear / (px.length / (4 * 97)) > .02) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 40) wall[(Math.floor(y / s) + 1) * gw + Math.floor(x / s) + 1] = 1;
  const out = new Uint8Array(gw * gh), q = [0]; out[0] = 1;
  while (q.length) { const i = q.pop(), x = i % gw; for (const j of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, i - gw, i + gw]) if (j >= 0 && j < out.length && !out[j] && !wall[j]) { out[j] = 1; q.push(j); } }
  const id = new Int32Array(gw * gh), regs = [];
  for (let i = 0; i < id.length; i++) if (!out[i] && !id[i]) {
    const n = regs.length + 1, r = { n, c: 0, x0: 1e9, y0: 1e9, x1: 0, y1: 0 }, st = [i]; id[i] = n;
    while (st.length) { const j = st.pop(), x = j % gw, y = (j - x) / gw; r.c++; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y); for (const t of [j - 1, j + 1, j - gw, j + gw, j - gw - 1, j - gw + 1, j + gw - 1, j + gw + 1]) if (t >= 0 && t < id.length && !out[t] && !id[t]) { id[t] = n; st.push(t); } }
    regs.push(r);
  }
  const top = Math.max(0, ...regs.map(r => r.c)), pieces = [];
  for (const r of regs.filter(r => r.c > top * .008).sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0).slice(0, 12)) {
    const x = (r.x0 - 1) * s, y = (r.y0 - 1) * s, w = Math.min(W - x, (r.x1 - r.x0 + 1) * s), h = Math.min(H - y, (r.y1 - r.y0 + 1) * s), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.drawImage(full, x, y, w, h, 0, 0, w, h);
    // Drop the outline itself (two cells) and find the most common colour to fill behind the artwork.
    const solid = (gx, gy) => { for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) if (id[(gy + j) * gw + gx + i] !== r.n) return false; return true; }, tally = new Map();
    const d = c.getImageData(0, 0, w, h); for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const o = (b * w + a) * 4; if (!solid(Math.floor((x + a) / s) + 1, Math.floor((y + b) / s) + 1)) d.data[o + 3] = 0; else if (d.data[o + 3] > 200) { const k = d.data[o] >> 3 << 10 | d.data[o + 1] >> 3 << 5 | d.data[o + 2] >> 3; const t = tally.get(k) || [0, o]; t[0]++; tally.set(k, t); } } c.putImageData(d, 0, 0);
    const best = [...tally.values()].sort((p, q) => q[0] - p[0])[0], fill = best ? '#' + [0, 1, 2].map(i => d.data[best[1] + i].toString(16).padStart(2, '0')).join('') : null;
    let neck = 0; const mx = w >> 1; while (neck < h && !d.data[(neck * w + mx) * 4 + 3]) neck++;
    pieces.push({ id: uid(), x, role: null, neck: neck / h, w, h, label: '', real: false, skin: { w, h, fill, items: [{ t: 'i', asset: await addAsset(cv), x: 0, y: 0, w, h }] }, layers: [] });
  }
  // A file named after one part, or a long strip such as a collar, is a single piece even when its artwork has white in it.
  const name = guessFromText(file.name);
  if (pieces.length !== 1 && (name || W / H > 4)) { const whole = { id: uid(), role: null, neck: 0, w: W, h: H, label: '', real: false, skin: { w: W, h: H, fill: null, items: [{ t: 'i', asset: await addAsset(full), x: 0, y: 0, w: W, h: H }] }, layers: [] }; pieces.splice(0, pieces.length, whole); }
  if (!pieces.length) throw new Error('Tidak ada potongan pola di gambar ini.'); if (pieces.length === 1 && name) pieces[0].role = name;
  return { pieces: assign(pieces), warnings: pieces.length > 1 ? [] : ['Hanya satu potongan terdeteksi. Beri jarak dan garis tepi tertutup agar potongan bisa dipisah otomatis.'] };
}

export async function importPattern(file) {
  if (file.size > 80e6) throw new Error('File lebih dari 80 MB.');
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b || /\.cdr$/i.test(file.name)) return fromCdr(new Uint8Array(await file.arrayBuffer()));
  if (!file.type.startsWith('image/')) throw new Error('Pakai file PNG, JPG, SVG, atau CDR.');
  return fromImage(file);
}

// Writes the chosen pieces into the document. Extra pictures and texts become editable layers.
export function applyPattern(s, pieces, model, clear) {
  if (clear) s.layers = s.layers.filter(l => l.type === 'name' || l.type === 'number');
  for (const p of pieces) {
    if (!p.role) continue;
    const b = model.pieces[p.role].box, kx = (b[2] - b[0]) / p.w, ky = (b[3] - b[1]) / p.h; s.skins[p.role] = p.skin;
    for (const { px, py, ...l } of p.layers) { const n = { ...l, piece: p.role, x: b[0] + px * kx, y: b[1] + py * ky, w: l.w * Math.min(kx, ky), h: l.h * Math.min(kx, ky) }; s.layers.push(n); }
  }
}
