// Jersey pattern sheet: models, sizes, layout and drawing. Units are centimetres.
import { paintSkin } from './skin.js';

const files = import.meta.glob('./models/*.json');
export const RAW = {};
export const COLLARS = { o: { name: 'O-Neck', neck: 'o' }, v: { name: 'V-Neck', neck: 'v' }, silang: { name: 'V-Neck silang', neck: 'v' }, polo: { name: 'Polo', neck: 'polo' }, sanghai: { name: 'Sanghai zipper', neck: 'stand' }, hood: { name: 'Tudung', neck: 'hood' } };
export const PRODUCTS = { pendek: { name: 'Lengan pendek' }, panjang: { name: 'Lengan panjang' }, basket: { name: 'Basket' }, jaket: { name: 'Jaket' }, hoodie: { name: 'Hoodie' } };
// A jacket always has a standing collar with a zip, a hoodie its hood; a basketball jersey has an open neck.
export const collarsFor = key => key === 'jaket' ? ['sanghai'] : key === 'hoodie' ? ['hood'] : Object.keys(COLLARS).filter(c => c !== 'hood' && (key !== 'basket' || COLLARS[c].neck === 'o' || COLLARS[c].neck === 'v'));
export const fitCollar = (key, c) => { const ok = collarsFor(key); return ok.includes(c) ? c : ok.includes('v') ? 'v' : ok[0]; };
export const rawKey = (key, collar) => `${key}-${COLLARS[collar].neck}`;
export async function loadModel(key, collar) { const id = rawKey(key, collar); if (!RAW[id]) RAW[id] = (await files[`./models/${id}.json`]()).default; return RAW[id]; }
export const SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
export const grade = s => { const k = SIZES.indexOf(s) - 1; return [1 + k * .037, 1 + k * .028]; }; // the base pattern is size M
const PIECE_NAME = { front: 'Depan', back: 'Belakang', sleeveR: 'Lengan kanan', sleeveL: 'Lengan kiri', ribF: 'Kerah depan', ribB: 'Kerah belakang', stand: 'Kaki kerah', leaf: 'Daun kerah', waist: 'Rib pinggang', cuffR: 'Rib manset kanan', cuffL: 'Rib manset kiri', hoodR: 'Tudung kanan', hoodL: 'Tudung kiri' };
export const PIECES = Object.keys(PIECE_NAME);
export const livePieces = () => Object.keys(layout().at);
export const pieceName = n => model().sleeveless && n.startsWith('sleeve') ? (n === 'sleeveR' ? 'List lengan kanan' : 'List lengan kiri') : PIECE_NAME[n];
const neckTrim = n => n.startsWith('rib') || n === 'stand' || n === 'leaf';
export const isCollar = neckTrim;
// Every piece takes artwork except the thin armhole binding of the basketball jersey.
export const canDesign = n => !(model().sleeveless && n.startsWith('sleeve'));
export const collarPieces = () => Object.keys(model().pieces).filter(neckTrim);
export const isBand = n => n === 'waist' || n.startsWith('cuff');
export const isTrim = n => neckTrim(n) || isBand(n) || (model().sleeveless && n.startsWith('sleeve'));
export const FONTS = [['Big Shoulders Display', 'Big Shoulders (jersey)', 900], ['Instrument Sans', 'Instrument Sans', 700], ['Anton', 'Anton', 400], ['Bebas Neue', 'Bebas Neue', 400], ['Oswald', 'Oswald', 700], ['Russo One', 'Russo One', 400], ['Archivo Black', 'Archivo Black', 400], ['Rubik Mono One', 'Rubik Mono', 400], ['Permanent Marker', 'Permanent Marker', 400]];
export const fontWeight = f => FONTS.find(x => x[0] === f)?.[2] || 700;
export const SHAPES = { kotak: 'Kotak', lingkaran: 'Lingkaran', segitiga: 'Segitiga', bintang: 'Bintang', garis: 'Garis', perisai: 'Perisai' };
export const assets = new Map(); // id -> { src, img }
export const doc = { state: null };

const cache = new Map();
export function modelOf(key, size, collar) {
  const rk = rawKey(key, collar), id = rk + size; if (cache.has(id)) return cache.get(id);
  const raw = RAW[rk], [kx, ky] = grade(size), pieces = {};
  for (const [n, p] of Object.entries(raw.pieces)) {
    const rib = neckTrim(n) || isBand(n), bind = raw.sleeveless && n.startsWith('sleeve'), sx = bind ? ky : kx, sy = rib || bind ? 1 : ky;
    pieces[n] = { v0: p.v0, vn: p.vn, sx, sy, outline: p.outline.map(([x, y]) => [x * sx, y * sy]), box: [p.box[0] * sx, p.box[1] * sy, p.box[2] * sx, p.box[3] * sy] };
  }
  const mid = pieces.front.outline.filter(([x, y]) => Math.abs(x) < .9 && y > raw.L * ky * .5), m = { key, rawKey: rk, raw, kx, ky, sleeveless: raw.sleeveless, name: PRODUCTS[key].name, size, W: raw.W * kx, L: raw.L * ky, sl: raw.sleeveless ? 0 : raw.sl * ky, pieces, jacket: !!raw.pieces.waist, neckY: Math.min(...mid.map(q => q[1])) };
  const g = 5, P = pieces, dim = n => [P[n].box[2] - P[n].box[0], P[n].box[3] - P[n].box[1]], at = {}, t = Object.keys(P).filter(n => neckTrim(n) || n.startsWith('hood')).sort((a, b) => (b === 'hoodR') - (a === 'hoodR')); // a hood takes the collar row, right side first like the sleeves
  const cw = Math.max(dim('front')[0], dim('sleeveL')[0]), slY = g + Math.max(...t.map(n => dim(n)[1])) + 8, bdY = slY + dim('sleeveL')[1] + 8;
  const put = (n, col, y) => { at[n] = [g + cw / 2 + col * (cw + g), y + P[n].box[3]]; };
  t.forEach((n, i) => put(n, i, g)); put('sleeveR', 0, slY); put('sleeveL', 1, slY); put('front', 0, bdY); put('back', 1, bdY);
  let h = bdY + dim('front')[1] + g;
  // The waistband is wider than a column: it starts at the left edge, with the cuffs on the row below.
  if (P.waist) { const y = h + 4, cy = y + dim('waist')[1] + 4; at.waist = [g - P.waist.box[0], y + P.waist.box[3]]; at.cuffR = [g - P.cuffR.box[0], cy + P.cuffR.box[3]]; at.cuffL = [g + dim('cuffR')[0] + g - P.cuffL.box[0], cy + P.cuffL.box[3]]; h = cy + Math.max(dim('cuffR')[1], dim('cuffL')[1]) + g; }
  m.layout = { w: Math.max(cw * 2 + g * 3, P.waist ? dim('waist')[0] + g * 2 : 0), h, at };
  cache.set(id, m); return m;
}
// A jacket front is cut in two at the zip; the halves are moved apart on the production sheet.
export const halvesOf = n => model().jacket && n === 'front' ? [{ side: -1, name: 'Depan kanan', shift: -1.5 }, { side: 1, name: 'Depan kiri', shift: 1.5 }] : null;
export function halfPoly(poly, side) { // keeps the part of a closed outline on one side of x = 0
  const out = [], inS = p => p[0] * side >= -1e-9;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (inS(a)) out.push(a); if (inS(a) !== inS(b)) { const t = a[0] / (a[0] - b[0]); out.push([0, a[1] + t * (b[1] - a[1])]); } }
  return out;
}
export const model = () => modelOf(doc.state.model, doc.state.size, doc.state.collar);
export const layout = () => model().layout;

export function tracePiece(c, n) { const o = model().pieces[n].outline; c.beginPath(); o.forEach(([x, y], i) => i ? c.lineTo(x, -y) : c.moveTo(x, -y)); c.closePath(); }

// ---------- text
const meas = document.createElement('canvas').getContext('2d');
export const isText = l => l.type === 'text' || l.type === 'name' || l.type === 'number';
export function textOf(l) { const t = l.type === 'name' ? doc.state.player.name || ' ' : l.type === 'number' ? doc.state.player.number || ' ' : l.text || ' '; return l.upper ? t.toUpperCase() : t; }
function setFont(c, l) { c.font = `${fontWeight(l.font)} 100px "${l.font}"`; if ('letterSpacing' in c) c.letterSpacing = (l.spacing || 0) + 'px'; }
// Text is laid out in units where one line is 100 tall; every glyph position is shared by the screen and vector exports.
export function textMetrics(l) {
  setFont(meas, l); const lines = textOf(l).split('\n'), lh = (l.lineHeight || 1) * 100, W = s => Math.max(8, meas.measureText(s).width), arc = (l.arc || 0) * Math.PI / 180;
  if (Math.abs(arc) < .05) return { lines, lh, w: Math.max(20, ...lines.map(W)), h: (lines.length - 1) * lh + 100 };
  const s = lines.join(' '), total = W(s), R = total / Math.abs(arc), up = arc > 0, glyphs = [], half = Math.min(Math.PI, Math.abs(arc)) / 2, w = 2 * (R + (up ? 84 : 16)) * Math.sin(Math.min(half, Math.PI / 2)) + 20, cy = up ? R + 84 : 84 - R * Math.cos(half);
  let at = 0; for (const ch of s) { const cwid = meas.measureText(ch).width, a = (at + cwid / 2 - total / 2) / R; at += cwid; glyphs.push({ ch, half: cwid / 2, x: w / 2 + R * Math.sin(a), y: up ? cy - R * Math.cos(a) : cy + R * Math.cos(a), a: up ? a : -a }); }
  return { lines: [s], lh, w, h: up ? 84 + R * (1 - Math.cos(half)) + 24 : cy + R + 24, glyphs };
}
// Names and numbers keep their height; long names are condensed to the widest allowed width.
export function fitText(l) { if (!isText(l)) return; const t = textMetrics(l), w = l.h / t.h * t.w; l.w = l.type === 'text' ? w : Math.min(w, model().W * .68); }
export function fitPlayerText() { doc.state.layers.forEach(l => { if (l.type === 'name' || l.type === 'number') fitText(l); }); }

export function shapePath(l) { // closed path in layer units, origin at the top left
  const { w, h } = l, k = .5523;
  if (l.shape === 'lingkaran') { const a = w / 2, b = h / 2; return [['M', w, b], ['C', w, b + b * k, a + a * k, h, a, h], ['C', a - a * k, h, 0, b + b * k, 0, b], ['C', 0, b - b * k, a - a * k, 0, a, 0], ['C', a + a * k, 0, w, b - b * k, w, b], ['Z']]; }
  if (l.shape === 'segitiga') return [['M', w / 2, 0], ['L', w, h], ['L', 0, h], ['Z']];
  if (l.shape === 'bintang') return [...Array(10)].map((_, i) => { const r = i % 2 ? .2 : .5, t = i / 10 * Math.PI * 2 - Math.PI / 2; return [i ? 'L' : 'M', w * (.5 + Math.cos(t) * r), h * (.5 + Math.sin(t) * r)]; }).concat([['Z']]);
  if (l.shape === 'perisai') return [['M', 0, 0], ['L', w, 0], ['L', w, h * .5], ['C', w, h * .78, w * .7, h * .92, w / 2, h], ['C', w * .3, h * .92, 0, h * .78, 0, h * .5], ['Z']];
  const r = l.shape === 'garis' ? 0 : Math.min(l.radius || 0, w / 2, h / 2), q = r * (1 - k);
  if (!r) return [['M', 0, 0], ['L', w, 0], ['L', w, h], ['L', 0, h], ['Z']];
  return [['M', r, 0], ['L', w - r, 0], ['C', w - q, 0, w, q, w, r], ['L', w, h - r], ['C', w, h - q, w - q, h, w - r, h], ['L', r, h], ['C', q, h, 0, h - q, 0, h - r], ['L', 0, r], ['C', 0, q, q, 0, r, 0], ['Z']];
}
function trace(c, d) { c.beginPath(); for (const [op, ...a] of d) op === 'M' ? c.moveTo(...a) : op === 'L' ? c.lineTo(...a) : op === 'C' ? c.bezierCurveTo(...a) : c.closePath(); }

export function fillOf(c, l, w, h) {
  if (!l.grad) return l.color; const a = (l.gradAngle || 0) * Math.PI / 180, r = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2, dx = Math.sin(a) * r, dy = Math.cos(a) * r;
  const g = l.gradType === 'radial' ? c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2) : c.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  g.addColorStop(0, l.color); g.addColorStop(1, l.color2 || '#000000'); return g;
}

// ---------- pictures: crop, hue, saturation, tint, invert and halftone are baked into a cached copy
const fxCache = new Map();
export const hasFx = l => !!(l.crop || l.hue || (l.sat ?? 100) !== 100 || l.tint || l.invert || l.halftone);
export function pictureOf(l) {
  const a = assets.get(l.asset); if (!a?.img?.complete || !a.img.naturalWidth) return null; if (!hasFx(l)) return a.img;
  const key = JSON.stringify([l.asset, l.crop, l.hue, l.sat, l.tint, l.invert, l.halftone]); if (fxCache.has(key)) return fxCache.get(key);
  const W0 = a.img.naturalWidth, H0 = a.img.naturalHeight, [cl, ct, cr, cb] = l.crop || [0, 0, 0, 0], sx = W0 * cl, sy = H0 * ct, sw = Math.max(1, W0 * (1 - cl - cr)), sh = Math.max(1, H0 * (1 - ct - cb)), k = Math.min(1, 2400 / Math.max(sw, sh));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k)); const c = cv.getContext('2d', { willReadFrequently: true });
  c.filter = `hue-rotate(${l.hue || 0}deg) saturate(${l.sat ?? 100}%)${l.invert ? ' invert(1)' : ''}`; c.drawImage(a.img, sx, sy, sw, sh, 0, 0, cv.width, cv.height); c.filter = 'none';
  if (l.tint) { c.globalCompositeOperation = 'source-in'; c.fillStyle = l.tint; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over'; }
  if (l.halftone) {
    const src = c.getImageData(0, 0, cv.width, cv.height).data, st = Math.max(3, cv.width / (120 - l.halftone)), o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const x = o.getContext('2d');
    for (let j = 0, y = 0; y < cv.height + st; y += st * .866, j++) for (let i = (j & 1) * st / 2; i < cv.width + st; i += st) { const q = (Math.min(cv.height - 1, Math.round(y)) * cv.width + Math.min(cv.width - 1, Math.round(i))) * 4, al = src[q + 3] / 255, r = st * .62 * Math.sqrt(al); if (r > .4) { x.fillStyle = `rgb(${src[q]},${src[q + 1]},${src[q + 2]})`; x.beginPath(); x.arc(i, y, r * (l.tint ? 1 : .55 + .45 * (1 - (src[q] + src[q + 1] + src[q + 2]) / 765)), 0, 7); x.fill(); } }
    fxCache.set(key, o); return o;
  }
  if (fxCache.size > 40) fxCache.clear(); fxCache.set(key, cv); return cv;
}

export function paintLayer(c, l) {
  const { w, h } = l;
  c.globalAlpha = (l.opacity ?? 100) / 100; if (l.flipX) c.scale(-1, 1); if (l.flipY) c.scale(1, -1); c.translate(-w / 2, -h / 2);
  if (l.type === 'image') { const p = pictureOf(l); if (p) c.drawImage(p, 0, 0, w, h); return; }
  if (l.type === 'shape') {
    trace(c, shapePath(l)); if (l.outline) { c.strokeStyle = l.color; c.lineWidth = l.thick ?? .5; c.lineJoin = 'round'; c.setLineDash(l.dashed ? [c.lineWidth * 2.5, c.lineWidth * 1.6] : []); c.stroke(); c.setLineDash([]); } else { c.fillStyle = fillOf(c, l, w, h); c.fill(); } return;
  }
  if (!isText(l)) return;
  const t = textMetrics(l), kx = w / t.w, ky = h / t.h; c.scale(kx, ky); setFont(c, l); c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; const fill = fillOf(c, l, t.w, t.h);
  const put = (s, x, y) => {
    if (l.italic) c.transform(1, 0, -.21, 1, .21 * y, 0);
    if (l.stroke) { c.strokeStyle = l.stroke; c.lineWidth = 2 * (l.strokeW ?? .35) / ky; c.strokeText(s, x, y); }
    if (l.outline) { c.strokeStyle = l.color; c.lineWidth = (l.thick ?? .4) / ky; c.strokeText(s, x, y); return; }
    c.fillStyle = fill; c.fillText(s, x, y); if (l.bold) { c.strokeStyle = fill; c.lineWidth = 5; c.strokeText(s, x, y); }
  };
  if (t.glyphs) { c.textAlign = 'left'; if ('letterSpacing' in c) c.letterSpacing = '0px'; for (const g of t.glyphs) { c.save(); c.translate(g.x, g.y); c.rotate(g.a); put(g.ch, -g.half, 0); c.restore(); } }
  else { c.textAlign = 'left'; t.lines.forEach((s, i) => { c.save(); put(s, t.w / 2 - meas.measureText((setFont(meas, l), s)).width / 2, i * t.lh + 84); c.restore(); }); }
}

const other = { front: 'back', back: 'front' };
export function layerOffsets(l, n, inside = false) { if (!canDesign(n) || !!l.inside !== inside) return []; if (l.piece === n) return [0]; return l.wrap && other[l.piece] === n ? [-model().W, model().W] : []; }
export function paintLayers(c, n, inside = false) {
  for (const l of doc.state.layers) if (l.visible) for (const dx of layerOffsets(l, n, inside)) { c.save(); c.translate(l.x + dx, -l.y); c.rotate(l.rot * Math.PI / 180); paintLayer(c, l); c.restore(); }
}

export function lum(hex) { const v = parseInt(hex.slice(1), 16), f = s => ((v >> s) & 255) / 255; return .3 * f(16) + .59 * f(8) + .11 * f(0); }
export function colorOf(n) { const k = doc.state.colors; return !canDesign(n) ? k.collar : isBand(n) ? k.rib || k.collar : doc.state.skins?.[n]?.fill ? doc.state.skins[n].fill : neckTrim(n) ? k.collar : false ? doc.state.skins[n].fill : n.startsWith('sleeve') ? k.sleeve : k.body; }
export const inkFor = hex => lum(hex) > .45 ? '#151a24' : '#f4f5f7';
// Stitching, ribbing, placket, buttons and zip are drawn on the fabric.
function details(c, n, alpha) {
  const m = model(), b = m.pieces[n].box, kind = doc.state.collar; c.save();
  if (n === 'front' && m.jacket) zip(c, 0, -m.neckY - 1, m.neckY + 1, inkFor(doc.state.colors.trim || doc.state.colors.collar));
  else if (n === 'front' && (kind === 'polo' || kind === 'sanghai')) {
    const y0 = -m.neckY - 1, trim = doc.state.colors.trim || doc.state.colors.collar, ink = inkFor(trim);
    if (kind === 'polo') {
      c.fillStyle = trim; c.fillRect(-1.7, y0, 3.4, 15); c.globalAlpha = .55; c.strokeStyle = ink; c.lineWidth = .06; c.setLineDash([.3, .14]); c.strokeRect(-1.45, y0, 2.9, 14.7); c.setLineDash([]); c.globalAlpha = .8; c.lineWidth = .08; c.beginPath(); c.moveTo(1.7, y0); c.lineTo(1.7, y0 + 15); c.stroke();
      for (const y of [4, 8, 12]) { c.globalAlpha = 1; c.fillStyle = ink; c.beginPath(); c.arc(0, y0 + y, .55, 0, 7); c.fill(); c.fillStyle = trim; for (const [x, z] of [[-.15, -.15], [.15, -.15], [-.15, .15], [.15, .15]]) { c.beginPath(); c.arc(x, y0 + y + z, .08, 0, 7); c.fill(); } }
    } else zip(c, 0, y0, 20, ink);
  }
  c.globalAlpha = alpha; c.strokeStyle = lum(colorOf(n)) > .35 ? '#000' : '#fff'; c.lineWidth = .07;
  if (n === 'leaf') { c.setLineDash([.3, .14]); c.beginPath(); c.moveTo(b[0], -b[1] - 1.1); c.lineTo(b[2], -b[1] - 1.1); c.stroke(); }
  else if (n === 'waist') { c.globalAlpha = 1; for (const x of [b[0] + .3, b[2] - .3]) zip(c, x, -b[3], b[3], inkFor(colorOf(n))); c.globalAlpha = alpha * .45; c.beginPath(); for (let x = b[0]; x < b[2]; x += .36) { c.moveTo(x, -b[3]); c.lineTo(x, -b[1]); } c.stroke(); }
  else if (n === 'stand') { if (kind === 'sanghai') { c.globalAlpha = 1; for (const x of [b[0] + .3, b[2] - .3]) zip(c, x, -b[3], b[3], inkFor(colorOf(n))); } }
  else if (isTrim(n)) {
    c.globalAlpha = alpha * .45; c.beginPath(); for (let x = b[0]; x < b[2]; x += .36) { c.moveTo(x, -b[3]); c.lineTo(x, -b[1]); } c.stroke();
    if (n === 'ribF' && COLLARS[kind].neck === 'v') { c.globalAlpha = .75; c.lineWidth = .14; c.beginPath(); if (kind === 'silang') { c.moveTo(-1.5, -b[3]); c.lineTo(1.5, 0); } else { c.moveTo(0, -b[3]); c.lineTo(0, 0); } c.stroke(); if (kind === 'silang') { c.globalAlpha = .16; c.beginPath(); c.moveTo(-1.5, -b[3]); c.lineTo(1.5, 0); c.lineTo(2.4, 0); c.lineTo(-.6, -b[3]); c.fillStyle = '#000'; c.fill(); } }
  } else { c.setLineDash([.3, .14]); for (const y of [1.9, 2.3]) { c.beginPath(); c.moveTo(b[0], -y); c.lineTo(b[2], -y); c.stroke(); } }
  c.restore();
}
function zip(c, x, y, len, ink) {
  c.save(); c.globalAlpha = 1; c.fillStyle = doc.state.colors.trim || doc.state.colors.collar; c.fillRect(x - .75, y, 1.5, len); c.strokeStyle = ink; c.lineWidth = .28; c.setLineDash([.16, .12]); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + len); c.stroke(); c.setLineDash([]);
  if (len > 8) { c.fillStyle = ink; c.beginPath(); c.roundRect(x - .4, y + 1, .8, 2.4, .3); c.fill(); } c.restore();
}

const washes = {};
function washTile(kind) {
  if (washes[kind]) return washes[kind]; const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'); let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const blob = (x, y, r, col) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } };
  const [cnt, r0, r1, al] = { stone: [70, 10, 40, .22], acid: [160, 4, 22, .5], tie: [34, 24, 70, .55] }[kind];
  for (let i = 0; i < cnt; i++) blob(rnd() * n, rnd() * n, r0 + rnd() * (r1 - r0), rnd() < (kind === 'acid' ? .75 : .55) ? `rgba(255,255,255,${al})` : `rgba(0,0,0,${al * .8})`);
  return (washes[kind] = cv);
}
function wash(c, b) { const f = doc.state.fabric; if (!f.wash || f.wash === 'none') return; const t = washTile(f.wash), s = 34 * (f.washSize || 1); c.save(); c.globalAlpha = (f.washPower ?? 60) / 100; for (let x = Math.floor(b[0] / s - 1) * s; x < b[2] + s; x += s) for (let y = Math.floor(-b[3] / s - 1) * s; y < -b[1] + s; y += s) c.drawImage(t, x, y, s + .05, s + .05); c.restore(); }

// Tipping: coloured lines that follow the outer edge of the collar, in cm with y up from the bottom of the piece.
export function collarLines(n) {
  const t = doc.state.tip; if (!t?.n || !neckTrim(n) || (n === 'stand' && model().pieces.leaf)) return [];
  const b = model().pieces[n].box, w = t.w, out = []; let y = t.off; if (y + w > b[3] - b[1]) y = Math.max(0, b[3] - b[1] - w);
  for (let i = 0; i < t.n && y + w <= b[3] - b[1] + .01; i++, y += w * 2) out.push({ x: b[0] - 1, y: n === 'leaf' ? b[1] + .6 + y : b[3] - y - w, w: b[2] - b[0] + 2, h: w, color: i % 2 ? t.color2 : t.color });
  return out;
}
export function paintPiece(c, n, { bleed = 0, stitch = .3, inside = false } = {}) {
  const b = model().pieces[n].box, st = doc.state, k = st.skins?.[n], f = st.fabric; c.save();
  if (bleed) { c.beginPath(); c.rect(b[0] - bleed, -b[3] - bleed, b[2] - b[0] + 2 * bleed, b[3] - b[1] + 2 * bleed); } else tracePiece(c, n);
  c.clip(); c.fillStyle = colorOf(n); c.fillRect(b[0] - 3, -b[3] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6);
  if (f.grad && !isTrim(n) && !k) { const g = c.createLinearGradient(0, -b[3], 0, -b[1]); if (f.gradFlip) { g.addColorStop(0, f.grad); g.addColorStop(1, f.grad + '00'); } else { g.addColorStop(0, f.grad + '00'); g.addColorStop(1, f.grad); } c.fillStyle = g; c.fillRect(b[0] - 3, -b[3] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6); }
  if (inside) { c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(b[0] - 3, -b[3] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6); if (n === 'back') neckLabel(c); paintLayers(c, n, true); c.restore(); return; }
  if (!f.washPrints && !isTrim(n)) wash(c, b);
  if (k && canDesign(n)) paintSkin(c, k, b);
  for (const r of collarLines(n)) { c.fillStyle = r.color; c.fillRect(r.x, -r.y - r.h, r.w, r.h); }
  paintLayers(c, n); if (f.washPrints && !isTrim(n)) wash(c, b); if (stitch) details(c, n, stitch); c.restore();
}
export const LABELS = { kecil: ['Kecil', 4, 2.4], lebar: ['Lebar', 6.5, 2.2], kotak: ['Kotak', 3.6, 3.6], tinggi: ['Tinggi', 2.8, 4.6] };
let logo = null; const logoImg = () => { if (!logo) { logo = new Image(); logo.src = '/logo.webp'; } return logo; };
function neckLabel(c) {
  const d = doc.state.details; if (!d?.label) return; const [, w, h] = LABELS[d.labelShape] || LABELS.kecil, y = -model().L + 3.4; c.fillStyle = '#f4f5f7'; c.fillRect(-w / 2, y, w, h);
  const im = logoImg(), lw = w * .78, lh = lw * 433 / 2000; if (im.complete && im.naturalWidth) { const t = document.createElement('canvas'); t.width = 500; t.height = 108; const x = t.getContext('2d'); x.drawImage(im, 0, 0, 500, 108); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#151a24'; x.fillRect(0, 0, 500, 108); c.drawImage(t, -lw / 2, y + h * .2, lw, lh); }
  c.fillStyle = '#151a24'; c.font = '700 1px "Instrument Sans"'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(doc.state.size, 0, y + h - .3);
}
export function paintAtlas(cv, inside = false) {
  const L = layout(), c = cv.getContext('2d'), k = cv.width / L.w;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = doc.state.colors.body; c.fillRect(0, 0, cv.width, cv.height);
  // Seen from inside every piece is mirrored.
  for (const [n, [x, y]] of Object.entries(L.at)) { c.setTransform(inside ? -k : k, 0, 0, k, x * k, y * k); paintPiece(c, n, { bleed: 1.2, inside }); }
}

// ---------- changing size or product keeps every layer at its real size and relative place
// Artwork on a collar part that the new collar does not have moves to the closest part.
function moveCollarArt(l, from, to) {
  if (to.pieces[l.piece]) return; const a = from.pieces[l.piece]?.box, strip = to.pieces.leaf ? 'leaf' : to.pieces.stand ? 'stand' : null;
  let piece = 'front', x = 0;
  // A model without collar parts (a hoodie) takes collar art at the top of the back.
  if (neckTrim(l.piece) && !Object.keys(to.pieces).some(neckTrim)) { const b = to.pieces.back.box; l.piece = 'back'; l.x = 0; l.y = b[3] - 8; l.moved = true; return; }
  if (neckTrim(l.piece)) {
    // rel runs along the whole neck: 0 at the back centre, 1 at the front centre on the wearer's right, -1 on the left.
    const q = a ? Math.max(-1, Math.min(1, l.x / a[2])) : 0, rel = l.piece === 'ribB' ? q * .45 : l.piece === 'ribF' ? -(Math.sign(q) || 1) * (.45 + .55 * (1 - Math.abs(q))) : q;
    piece = strip || (Math.abs(rel) < .45 ? 'ribB' : 'ribF'); const w = to.pieces[piece].box[2];
    x = strip ? Math.max(-.9, Math.min(.9, rel)) * w : piece === 'ribB' ? rel / .45 * w : -Math.sign(rel) * (1 - (Math.abs(rel) - .45) / .55) * w;
  }
  const b = to.pieces[piece].box, h0 = a ? a[3] - a[1] : b[3] - b[1], k = l.h <= h0 && l.h > (b[3] - b[1]) * .9 ? (b[3] - b[1]) * .9 / l.h : 1; l.w *= k; l.h *= k; l.piece = piece; l.x = x; l.y = (b[1] + b[3]) / 2; l.moved = true;
}
export function repairLayers() { const m = model(); doc.state.layers.forEach(l => { moveCollarArt(l, m, m); delete l.moved; }); }
export function regrade({ model: mk, size, collar }) {
  const st = doc.state, from = model(); st.model = mk ?? st.model; st.size = size ?? st.size; st.collar = collar ?? st.collar; st.collar = fitCollar(st.model, st.collar); const to = model();
  for (const l of st.layers) moveCollarArt(l, from, to);
  for (const l of st.layers) { const a = from.pieces[l.piece]?.box, b = to.pieces[l.piece].box; if (!a || l.moved) { delete l.moved; continue; } l.x *= b[2] / a[2]; l.y = b[3] - (a[3] - l.y) * (b[3] - b[1]) / (a[3] - a[1]); }
  fitPlayerText();
}
export function bounds(l) { const a = l.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [(l.w * c + l.h * s) / 2, (l.w * s + l.h * c) / 2]; }
export const layerLabel = l => l.name || (l.type === 'name' ? 'Nama pemain' : l.type === 'number' ? 'Nomor' : l.type === 'text' ? l.text.split('\n')[0] : l.type === 'shape' ? SHAPES[l.shape] : 'Gambar');
