// Pattern sheet: piece layout, drawing, and the shared document state.
import MODELS from './models.json';
import { MOTIFS, SHAPES } from './motifs.js';
export { MODELS, MOTIFS, SHAPES };

export const PIECE = { front: 'Depan', back: 'Belakang', sleeveR: 'Lengan kanan', sleeveL: 'Lengan kiri', ribF: 'Rib leher depan', ribB: 'Rib leher belakang' };
export const FONTS = ['IBM Plex Sans', 'Archivo Black', 'Bebas Neue', 'DM Serif Display', 'Caveat Brush', 'Rubik Mono One'];
export const assets = new Map(); // id -> { src, img }
export const doc = { state: null };

export function layoutOf(key) {
  const m = MODELS[key]; if (m.layout) return m.layout;
  const g = 5, P = m.pieces, size = n => { const b = P[n].box; return [b[2] - b[0], b[3] - b[1]]; };
  const cw = Math.max(size('front')[0], size('sleeveL')[0]), sw = cw * 2 + g * 3, ribY = g, slY = ribY + size('ribF')[1] + 4.5, bdY = slY + size('sleeveL')[1] + g + 1;
  const at = {}, put = (n, col, y) => { at[n] = [g + cw / 2 + col * (cw + g), y + P[n].box[3]]; };
  put('ribF', 0, ribY); put('ribB', 1, ribY); put('sleeveR', 0, slY); put('sleeveL', 1, slY); put('front', 0, bdY); put('back', 1, bdY);
  return (m.layout = { w: sw, h: bdY + size('front')[1] + g, at });
}
export const model = () => MODELS[doc.state.model];
export const layout = () => layoutOf(doc.state.model);

export function tracePiece(c, n) {
  const o = model().pieces[n].outline; c.beginPath(); o.forEach(([x, y], i) => i ? c.lineTo(x, -y) : c.moveTo(x, -y)); c.closePath();
}

const meas = document.createElement('canvas').getContext('2d');
export function textMetrics(l) {
  meas.font = `${l.weight || 700} 100px "${l.font}"`; const lines = (l.text || ' ').split('\n');
  return { lines, w: Math.max(20, ...lines.map(t => meas.measureText(t).width)), h: lines.length * 105 };
}

export function paintLayer(c, l) {
  // Origin at the layer centre, y down, centimetres.
  const { w, h } = l;
  c.globalAlpha = (l.opacity ?? 100) / 100; if (l.flipX) c.scale(-1, 1); c.translate(-w / 2, -h / 2);
  if (l.type === 'image') { const a = assets.get(l.asset); if (a?.img?.complete && a.img.naturalWidth) c.drawImage(a.img, 0, 0, w, h); }
  else if (l.type === 'text') {
    const t = textMetrics(l); c.scale(w / t.w, h / t.h); c.font = `${l.weight || 700} 100px "${l.font}"`; c.fillStyle = l.color; c.textAlign = 'center'; c.textBaseline = 'middle';
    t.lines.forEach((s, i) => c.fillText(s, t.w / 2, i * 105 + 55));
  } else if (l.type === 'shape') { c.fillStyle = l.color; c.beginPath(); SHAPES[l.shape][1](c, w, h); c.fill(); }
  else if (l.type === 'motif') { c.beginPath(); c.rect(0, 0, w, h); c.clip(); paintMotif(c, l); }
}
// Motifs with cut-outs need their own buffer so they never erase the fabric.
function paintMotif(c, l) {
  const m = MOTIFS[l.motif];
  if (l.motif !== 'wajik') return m.draw(c, l.w, l.h, l.tile, l.color, l.color2);
  const t = c.getTransform(), k = Math.min(Math.hypot(t.a, t.b), 4000 / Math.max(l.w, l.h)), b = document.createElement('canvas');
  b.width = Math.max(1, l.w * k); b.height = Math.max(1, l.h * k); const x = b.getContext('2d'); x.scale(k, k); m.draw(x, l.w, l.h, l.tile, l.color, l.color2); c.drawImage(b, 0, 0, l.w, l.h);
}

const other = { front: 'back', back: 'front' };
export function layerOffsets(l, n) {
  if (l.piece === n) return [0];
  return l.wrap && other[l.piece] === n ? [-model().W, model().W] : [];
}
export function paintLayers(c, n, onlyVisible = true) {
  for (const l of doc.state.layers) {
    if (onlyVisible && !l.visible) continue;
    for (const dx of layerOffsets(l, n)) {
      c.save(); c.translate(l.x + dx, -l.y); c.rotate(l.rot * Math.PI / 180); paintLayer(c, l); c.restore();
    }
  }
}

function details(c, n, alpha) {
  const m = model(), b = m.pieces[n].box;
  c.save(); c.globalAlpha = alpha; c.strokeStyle = lum(doc.state.fabric.color) > .35 ? '#000' : '#fff'; c.lineWidth = .07;
  if (n.startsWith('rib')) { c.globalAlpha = alpha * .45; c.beginPath(); for (let x = b[0]; x < b[2]; x += .36) { c.moveTo(x, -b[3]); c.lineTo(x, 0); } c.stroke(); }
  else { c.setLineDash([.3, .14]); for (const y of [1.9, 2.3]) { c.beginPath(); c.moveTo(b[0], -y); c.lineTo(b[2], -y); c.stroke(); } }
  c.restore();
}
export function lum(hex) { const v = parseInt(hex.slice(1), 16), f = s => ((v >> s) & 255) / 255; return .3 * f(16) + .59 * f(8) + .11 * f(0); }

export function paintPiece(c, n, { bleed = 0, stitch = .3 } = {}) {
  const b = model().pieces[n].box, f = doc.state.fabric;
  c.save();
  if (bleed) { c.beginPath(); c.rect(b[0] - bleed, -b[3] - bleed, b[2] - b[0] + 2 * bleed, b[3] - b[1] + 2 * bleed); } else tracePiece(c, n);
  c.clip(); c.fillStyle = f.color; c.fillRect(b[0] - 3, -b[3] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6);
  paintLayers(c, n); details(c, n, stitch); c.restore();
}

export function paintAtlas(cv) {
  const L = layout(), c = cv.getContext('2d'), k = cv.width / L.w;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = doc.state.fabric.color; c.fillRect(0, 0, cv.width, cv.height);
  for (const [n, [x, y]] of Object.entries(L.at)) { c.setTransform(k, 0, 0, k, x * k, y * k); paintPiece(c, n, { bleed: 1.2 }); }
}
