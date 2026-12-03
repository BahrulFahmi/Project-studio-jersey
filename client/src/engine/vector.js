// Exports the pattern sheet as PNG, SVG or CDR. Vector objects are in millimetres, y up.
import opentype from 'opentype.js';
import shoulders from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff?url';
import instrument from '@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff?url';
import mono from '@fontsource/rubik-mono-one/files/rubik-mono-one-latin-400-normal.woff?url';
import marker from '@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff?url';
import anton from '@fontsource/anton/files/anton-latin-400-normal.woff?url';
import bebas from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff?url';
import oswald from '@fontsource/oswald/files/oswald-latin-700-normal.woff?url';
import russo from '@fontsource/russo-one/files/russo-one-latin-400-normal.woff?url';
import archivo from '@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff?url';
import { halvesOf, halfPoly, doc, model, layout, assets, livePieces, pieceName, isTrim, canDesign, collarLines, colorOf, layerOffsets, isText, textMetrics, paintPiece, tracePiece, shapePath, hasFx, pictureOf } from './sheet.js';

const URLS = { 'Big Shoulders Display': shoulders, 'Instrument Sans': instrument, 'Rubik Mono One': mono, 'Permanent Marker': marker, Anton: anton, 'Bebas Neue': bebas, Oswald: oswald, 'Russo One': russo, 'Archivo Black': archivo }, fonts = {};
async function font(name) { const u = URLS[name] || instrument; return (fonts[u] ||= fetch(u).then(r => r.arrayBuffer()).then(b => opentype.parse(b))); }

// Glyph outlines in the same layout units the canvas uses.
async function glyphs(l) {
  const f = await font(l.font), t = textMetrics(l), out = [], sp = (l.spacing || 0) / 100;
  const add = (s, x, y, tf) => {
    let px = 0, py = 0; const p = (a, b) => { if (l.italic) a += .21 * (y - b); return tf ? tf(a, b) : [a, b]; };
    for (const c of f.getPath(s, x, y, 100, { letterSpacing: sp, kerning: true }).commands) {
      if (c.type === 'M') out.push(['M', ...p(c.x, c.y)]); else if (c.type === 'L') out.push(['L', ...p(c.x, c.y)]); else if (c.type === 'C') out.push(['C', ...p(c.x1, c.y1), ...p(c.x2, c.y2), ...p(c.x, c.y)]);
      else if (c.type === 'Q') out.push(['C', ...p(px + (c.x1 - px) * 2 / 3, py + (c.y1 - py) * 2 / 3), ...p(c.x + (c.x1 - c.x) * 2 / 3, c.y + (c.y1 - c.y) * 2 / 3), ...p(c.x, c.y)]); else out.push(['Z']);
      if (c.type !== 'Z') { px = c.x; py = c.y; }
    }
  };
  if (t.glyphs) for (const g of t.glyphs) { const co = Math.cos(g.a), si = Math.sin(g.a); add(g.ch, -g.half, 0, (a, b) => [g.x + a * co - b * si, g.y + a * si + b * co]); }
  else t.lines.forEach((s, i) => add(s, t.w / 2 - (f.getAdvanceWidth(s, 100) + s.length * (l.spacing || 0)) / 2, i * t.lh + 84));
  return [out, t];
}
const mapPath = (d, f) => d.map(([op, ...a]) => { const o = [op]; for (let i = 0; i < a.length; i += 2) o.push(...f(a[i], a[i + 1])); return o; });
const rectPath = (x0, y0, x1, y1) => [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']];
async function baked(l) { // a picture with effects becomes its own asset for the export
  if (!hasFx(l)) return l.asset; const cv = pictureOf(l), id = 'fx-' + l.id, src = cv.toDataURL('image/png'), img = new Image(); img.src = src; await img.decode(); assets.set(id, { src, img }); return id;
}

function inPoly(poly, x, y) {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; }
  if (c) return true; // a point on the cut line counts as inside
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < .3) return true; }
  return false;
}
function within(it, poly) {
  if (it.t === 'image') { const [p, q, r] = it.corners; return [p, q, r, [q[0] + r[0] - p[0], q[1] + r[1] - p[1]]].every(([x, y]) => inPoly(poly, x, y)); }
  let px = 0, py = 0;
  for (const [op, ...a] of it.d) {
    if (op === 'C') { for (const t of [.25, .5, .75]) { const u = 1 - t, x = u * u * u * px + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t * t * t * a[4], y = u * u * u * py + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t * t * t * a[5]; if (!inPoly(poly, x, y)) return false; } }
    if (a.length) { px = a.at(-2); py = a.at(-1); if (!inPoly(poly, px, py)) return false; }
  }
  return !it.kids || it.kids.every(k => within(k, poly));
}

function points(it) { if (it.t === 'image') { const [p, q, r] = it.corners; return [p, q, r, [q[0] + r[0] - p[0], q[1] + r[1] - p[1]]]; } const out = []; for (const [, ...a] of it.d) for (let i = 0; i < a.length; i += 2) out.push([a[i], a[i + 1]]); for (const k of it.kids || []) out.push(...points(k)); return out; }
// An object that overlaps a half at all is clipped into it; an object wholly on the other half is left out.
function touches(it, poly) { const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pts = points(it), px = pts.map(p => p[0]), py = pts.map(p => p[1]); return Math.max(...px) > x0 && Math.min(...px) < x1 && Math.max(...py) > y0 && Math.min(...py) < y1; }

export async function sheetObjects() {
  const L = layout(), m = model(), out = [];
  for (const n of livePieces()) {
    const [ox, oy] = L.at[n], b = m.pieces[n].box, mm = (u, v) => [(ox + u) * 10, (L.h - oy + v) * 10], poly = m.pieces[n].outline, kids = [], skin = doc.state.skins?.[n];
    if (skin && canDesign(n)) {
      const kx = (b[2] - b[0]) / skin.w, ky = (b[3] - b[1]) / skin.h, at = (x, y) => mm(b[0] + x * kx, b[1] + y * ky);
      const conv = (it, at) => it.t === 'g' ? it.kids.flatMap(k => [conv(k, (x, y) => at(it.m[0] * x + it.m[2] * y + it.m[4], it.m[1] * x + it.m[3] * y + it.m[5]))].flat()) : it.t === 'i' ? { t: 'image', asset: it.asset, corners: [at(it.x, it.y), at(it.x + it.w, it.y), at(it.x, it.y + it.h)] } : { t: 'path', d: mapPath(it.d, at), fill: it.f, kids: it.kids?.flatMap(k => [conv(k, at)].flat()) };
      // The outer wrapper has the piece's own shape, so its contents go straight into the piece.
      for (const i of skin.items) for (const c of [conv(i, at)].flat()) { if (c.t === 'path' && c.kids && !c.fill) kids.push(...c.kids); else kids.push(c); }
    }
    for (const r of collarLines(n)) kids.push({ t: 'path', d: rectPath(...mm(r.x, r.y), ...mm(r.x + r.w, r.y + r.h)), fill: r.color });
    for (const l of doc.state.layers) if (l.visible) for (const dx of layerOffsets(l, n)) {
      const a = l.rot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), at = (x, y) => { if (l.flipX) x = -x; if (l.flipY) y = -y; return mm(l.x + dx + x * co - y * si, l.y - x * si - y * co); }, thick = (l.thick ?? .4) * 10;
      const look = { fill: l.outline ? null : l.color, stroke: l.outline ? l.color : l.stroke, sw: l.outline ? thick : l.stroke ? (l.strokeW ?? .35) * 20 : 0 };
      if (isText(l)) { const [d, t] = await glyphs(l); kids.push({ t: 'path', d: mapPath(d, (x, y) => at((x / t.w - .5) * l.w, (y / t.h - .5) * l.h)), ...look }); }
      else if (l.type === 'shape') kids.push({ t: 'path', d: mapPath(shapePath(l), (x, y) => at(x - l.w / 2, y - l.h / 2)), ...look });
      else if (l.type === 'image') kids.push({ t: 'image', asset: await baked(l), opacity: (l.opacity ?? 100) / 100, corners: [at(-l.w / 2, l.h / 2), at(l.w / 2, l.h / 2), at(-l.w / 2, -l.h / 2)] });
    }
    // Each object stands on its own on top of the piece; only objects that run past the cut line stay clipped inside it.
    const fill = colorOf(n);
    for (const part of halvesOf(n) || [{ side: 0, name: pieceName(n), shift: 0 }]) {
      const dx = part.shift * 10, move = it => it.t === 'image' ? { ...it, corners: it.corners.map(([x, y]) => [x + dx, y]) } : { ...it, d: mapPath(it.d, (x, y) => [x + dx, y]), kids: it.kids?.map(move) };
      const shape = (part.side ? halfPoly(poly, part.side) : poly).map(([x, y]) => { const q = mm(x, y); return [q[0] + dx, q[1]]; }), pd = [...shape.map((p, i) => [i ? 'L' : 'M', ...p]), ['Z']], mine = kids.map(move);
      const loose = mine.filter(k => within(k, shape)), cut = mine.filter(k => !within(k, shape) && (!part.side || touches(k, shape)));
      out.push({ t: 'path', piece: n, half: part.side, name: part.name, d: pd, fill, stroke: '#333333', sw: .2 });
      if (cut.length) out.push({ t: 'path', piece: n, half: part.side, name: part.name + ' isi', d: pd, fill, kids: cut });
      out.push(...loose.map(k => ({ ...k, piece: n, half: part.side })));
      const [tx, ty] = mm(part.side * (b[2] - b[0]) / 4, b[1]), l = { type: 'text', font: 'Instrument Sans', text: `SIZE ${m.size} ${part.name.toUpperCase()}` }, [d, t] = await glyphs(l), h = isTrim(n) ? 8 : 12;
      out.push({ t: 'path', label: n, d: mapPath(d, (x, y) => [tx + dx + (x - t.w / 2) / 100 * h, ty - 2 - y / 100 * h]), fill: '#7f7f7f' });
    }
  }
  return { w: L.w * 10, h: L.h * 10, items: out };
}

// One sheet, or a single piece when its name is given; for a piece cut in two (a jacket front), side picks one half.
export async function toSvg(only, side = 0) {
  const o = await sheetObjects(), items = only ? o.items.filter(i => i.piece === only && (!side || i.half === side)) : o.items; let { w, h } = o, x0 = 0, y0 = 0;
  if (only) { const b = model().pieces[only].box, [ox, oy] = layout().at[only], part = side ? halvesOf(only).find(p => p.side === side) : { shift: 0 }, l = side > 0 ? 0 : b[0], r = side < 0 ? 0 : b[2]; x0 = (ox + part.shift + l) * 10 - 2; y0 = (oy - b[3]) * 10 - 2; w = (r - l) * 10 + 4; h = (b[3] - b[1]) * 10 + 4; }
  let id = 0; const H = o.h, f = v => Math.round(v * 1000) / 1000, D = d => d.map(([op, ...a]) => op + a.map((v, i) => f(i % 2 ? H - v : v)).join(' ')).join('');
  const el = it => {
    if (it.t === 'image') { const a = assets.get(it.asset), [p, q, r] = it.corners; if (!a) return ''; const m = [q[0] - p[0], -(q[1] - p[1]), p[0] - r[0], -(p[1] - r[1]), r[0], H - r[1]]; return `<image href="${a.src}" width="1" height="1" preserveAspectRatio="none" transform="matrix(${m.map(f).join(' ')})"${it.opacity < 1 ? ` opacity="${it.opacity}"` : ''}/>`; }
    const p = D(it.d), stroke = it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw}"` : '', base = `<path d="${p}" fill="${it.fill || 'none'}" fill-rule="evenodd" stroke-linejoin="round" paint-order="stroke"${stroke}/>`;
    if (!it.kids?.length) return base; const c = 'k' + id++;
    return `<g${it.name ? ` id="${it.name.replace(/ /g, '_')}"` : ''}><clipPath id="${c}"><path d="${p}" clip-rule="evenodd"/></clipPath><path d="${p}" fill="${it.fill || 'none'}" fill-rule="evenodd"/><g clip-path="url(#${c})">${it.kids.map(el).join('')}</g>${it.stroke ? `<path d="${p}" fill="none"${stroke}/>` : ''}</g>`;
  };
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}">${items.map(el).join('\n')}</svg>`], { type: 'image/svg+xml' });
}

export function sheetCanvas(k, white = false) {
  const L = layout(), cv = document.createElement('canvas'); cv.width = Math.round(L.w * k); cv.height = Math.round(L.h * k); const c = cv.getContext('2d'); if (white) { c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); }
  for (const [n, [x, y]] of Object.entries(L.at)) {
    const b0 = model().pieces[n].box;
    for (const part of halvesOf(n) || [{ side: 0, shift: 0 }]) {
      c.setTransform(k, 0, 0, k, (x + part.shift) * k, y * k); c.save();
      if (part.side) { c.beginPath(); c.rect(part.side < 0 ? b0[0] - 2 : 0, -b0[3] - 2, (b0[2] - b0[0]) / 2 + 2, b0[3] - b0[1] + 4); c.clip(); }
      paintPiece(c, n, { stitch: 0 }); tracePiece(c, n); c.strokeStyle = '#333'; c.lineWidth = Math.max(.05, 1 / k); c.stroke(); if (part.side) { c.beginPath(); c.moveTo(0, -b0[3]); c.lineTo(0, -b0[1]); c.stroke(); } c.restore();
    }
    const b = model().pieces[n].box; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#7f7f7f'; c.textAlign = 'center'; c.textBaseline = 'top'; c.font = `700 ${Math.max(8, 1.2 * k)}px "Instrument Sans"`; c.fillText(`SIZE ${model().size} ${pieceName(n).toUpperCase()}`, x * k, (y - b[1] + .3) * k);
  }
  return cv;
}
