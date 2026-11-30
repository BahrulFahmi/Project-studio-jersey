import { MODELS, MOTIFS, SHAPES, PIECE, FONTS, assets, doc, layout, model, tracePiece, paintPiece, paintLayer, textMetrics, layerOffsets, lum } from './sheet.js';
import { createView } from './view3d.js';
import { exportZip, download, bounds, label } from './exporter.js';

const $ = s => document.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'style') e.style.cssText = v;
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
};
const ICON = {
  image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.5" cy="6.5" r="1"/><path d="m3 12 4-3.5 2.5 2L12 8l2 2"/>',
  text: '<path d="M3 4V3h10v1M8 3v10M6 13h4"/>',
  motif: '<path d="M8 1.5 14.5 8 8 14.5 1.5 8zM8 5l3 3-3 3-3-3z"/>',
  shape: '<rect x="2" y="2" width="7" height="7" rx="1"/><circle cx="10.5" cy="10.5" r="3.5"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  off: '<path d="M2 2l12 12M6 3.8c.6-.2 1.3-.3 2-.3 4 0 6.5 4.5 6.5 4.5s-.8 1.5-2.3 2.8M9.5 12.3c-.5.1-1 .2-1.5.2C4 12.5 1.5 8 1.5 8s.8-1.5 2.2-2.7"/>',
  up: '<path d="m4 10 4-4 4 4"/>', down: '<path d="m4 6 4 4 4-4"/>',
  undo: '<path d="M6 3 3 6l3 3M3 6h6.5a3.5 3.5 0 0 1 0 7H6"/>', redo: '<path d="m10 3 3 3-3 3M13 6H6.5a3.5 3.5 0 0 0 0 7H10"/>',
  plus: '<path d="M8 3v10M3 8h10"/>', minus: '<path d="M3 8h10"/>',
  fit: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>',
  reset: '<path d="M3 8a5 5 0 1 1 1.5 3.5M3 12V8.5h3.5"/>',
  spin: '<ellipse cx="8" cy="8" rx="6.5" ry="3"/><path d="m10 9.5 2 1-1 2"/>',
  camera: '<rect x="1.5" y="4.5" width="13" height="9" rx="1.5"/><circle cx="8" cy="9" r="2.5"/><path d="m5.5 4.5 1-2h3l1 2"/>',
};
const icon = n => { const s = h('span', { class: 'ic', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`; return s; };
const uid = () => Math.random().toString(36).slice(2, 9);
const FABRIC = ['#f4f3ef', '#1b1c1e', '#173a34', '#1f3a5f', '#7b1e28', '#c99a2e', '#8a9a7b', '#a9bccb', '#d8a7a4', '#6b6e72'];
const MATERIAL = { katun: 'Katun', pique: 'Piqué', rib: 'Rib', fleece: 'Fleece', mesh: 'Mesh olahraga' };
const GOBO = { polos: 'Polos', daun: 'Daun', jendela: 'Jendela', bilah: 'Kerai' };
const BONE = '#f1eadb', GOLD = '#e0a72e';

function demo() {
  const M = MODELS.oversize, L = M.L, mk = o => ({ id: uid(), rot: 0, opacity: 100, visible: true, type: 'motif', color: BONE, color2: GOLD, tile: 7, ...o });
  const b = M.pieces.sleeveR.box, sw = b[2] - b[0], sh = b[3];
  return {
    name: 'Kaos Surya Kawung', model: 'oversize', unit: 'cm',
    fabric: { color: '#173a34', material: 'katun', wrinkle: 1.25, texture: .6, fold: 1.4 },
    scene: { bg: '#b9c3bf', gobo: 'daun', side: -40, height: 130, power: 1 },
    layers: [
      mk({ name: 'Kawung depan', piece: 'front', motif: 'kawung', x: -19, y: L / 2, w: 22, h: L }),
      mk({ name: 'Tumpal depan', piece: 'front', motif: 'tumpal', tile: 4, x: -5.5, y: L / 2, w: L, h: 5, rot: 90 }),
      mk({ name: 'Kawung belakang', piece: 'back', motif: 'kawung', x: 19, y: L / 2, w: 22, h: L }),
      mk({ name: 'Tumpal belakang', piece: 'back', motif: 'tumpal', tile: 4, x: 5.5, y: L / 2, w: L, h: 5, rot: -90 }),
      mk({ name: 'Kawung lengan', piece: 'sleeveR', motif: 'kawung', x: 0, y: sh / 2 + 4, w: sw, h: sh - 8 }),
      mk({ name: 'Tumpal lengan', piece: 'sleeveR', motif: 'tumpal', tile: 4, x: 0, y: 5.5, w: sw, h: 5 }),
      mk({ name: 'Surya sisi kiri', piece: 'front', motif: 'surya', x: 24, y: 27, w: 36, h: 36, wrap: true }),
      mk({ name: 'Tulisan', type: 'text', text: 'SURYA', font: 'Archivo Black', weight: 400, piece: 'back', x: -14, y: 60.5, w: 17, h: 4.6 }),
    ],
  };
}

let sel = null, undo = [], redo = [], saved = '', view3d, V = { k: 6, x: 0, y: 0 };
const S = () => doc.state, cur = () => S().layers.find(l => l.id === sel);

// ---------- persistence: one IndexedDB record holds the document and its images
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('guntingan', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const bundle = () => { const used = new Set(S().layers.map(l => l.asset)); return { v: 1, state: S(), assets: [...assets].filter(([k]) => used.has(k)).map(([k, a]) => [k, a.src]) }; };
let saveT;
function autosave() { clearTimeout(saveT); saveT = setTimeout(async () => { try { (await idb()).transaction('kv', 'readwrite').objectStore('kv').put(JSON.stringify(bundle()), 'doc'); } catch { /* storage can be blocked; saving to a file still works */ } }, 500); }
async function restore() { try { const d = await idb(); return await new Promise(r => { const q = d.transaction('kv').objectStore('kv').get('doc'); q.onsuccess = () => r(q.result ? JSON.parse(q.result) : null); q.onerror = () => r(null); }); } catch { return null; } }
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function adopt(b) { for (const [k, src] of b.assets || []) { if (!/^data:image\//.test(src)) continue; try { assets.set(k, { src, img: await loadImg(src) }); } catch { /* skip unreadable image */ } } doc.state = b.state; }

function commit() { const j = JSON.stringify(S()); if (j === saved) return; undo.push(saved); if (undo.length > 80) undo.shift(); redo = []; saved = j; autosave(); history(); }
function travel(from, to) {
  if (!from.length) return; to.push(saved); saved = from.pop(); const m = S().model; doc.state = JSON.parse(saved); if (!cur()) sel = null;
  if (S().model !== m) { view3d.load(S().model); fit(); }
  view3d.shape(); view3d.backdrop(); refresh(); autosave();
}
function history() { $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; }
function changed() { draw(); view3d.repaint(); }
function refresh() { view3d.fabric(); changed(); panel(); history(); $('#name').value = S().name; $('#model').value = S().model; $('#unit').value = S().unit; }

// ---------- units
const U = { cm: [1, 1, 'cm'], mm: [10, 0, 'mm'], in: [1 / 2.54, 2, 'in'] };
const fmt = cm => { const [k, d, n] = U[S().unit]; return (cm * k).toFixed(d) + ' ' + n; };

// ---------- pattern canvas
const cv = $('#sheet'), cx = cv.getContext('2d'); let raf = 0, dpr = 1, guide = null, C = {};
const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function fit() {
  const w = cv.clientWidth, H = cv.clientHeight, L = layout(), r = 22; if (!w) return;
  V.k = Math.min((w - r - 8) / L.w, (H - r - 50) / L.h); V.x = r + (w - r - L.w * V.k) / 2; V.y = r + Math.max(0, (H - r - 46 - L.h * V.k) / 2); zoomLabel(); draw();
}
const zoomLabel = () => { $('#zoom').textContent = Math.round(V.k / 37.8 * 100) + '%'; };
const toPx = (n, u, v) => { const [ox, oy] = layout().at[n]; return [(ox + u) * V.k + V.x, (oy - v) * V.k + V.y]; };
const toPiece = (n, px, py) => { const [ox, oy] = layout().at[n]; return [(px - V.x) / V.k - ox, oy - (py - V.y) / V.k]; };
function pieceAt(px, py) { for (const n of Object.keys(PIECE)) { const [u, v] = toPiece(n, px, py), b = model().pieces[n].box; if (u >= b[0] && u <= b[2] && v >= b[1] && v <= b[3]) return n; } return null; }

function paint() {
  raf = 0; const w = cv.clientWidth, H = cv.clientHeight; if (!w) return; dpr = Math.min(2, devicePixelRatio);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(H * dpr); }
  const L = layout(), m = model(), l = cur(); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = C.paper; cx.fillRect(0, 0, w, H);
  const st = V.k < 5 ? 10 : 5; cx.fillStyle = C.dot;
  for (let x = Math.floor((22 - V.x) / V.k / st) * st; x * V.k + V.x < w; x += st) for (let y = Math.floor((22 - V.y) / V.k / st) * st; y * V.k + V.y < H; y += st) cx.fillRect(x * V.k + V.x - .75, y * V.k + V.y - .75, 1.5, 1.5);
  for (const [n, [ox, oy]] of Object.entries(L.at)) {
    cx.setTransform(dpr * V.k, 0, 0, dpr * V.k, dpr * (ox * V.k + V.x), dpr * (oy * V.k + V.y));
    if (l?.visible) for (const dx of layerOffsets(l, n)) { cx.save(); cx.translate(l.x + dx, -l.y); cx.rotate(l.rot * Math.PI / 180); paintLayer(cx, { ...l, opacity: 22 }); cx.restore(); }
    paintPiece(cx, n); tracePiece(cx, n); cx.lineWidth = 1 / V.k; cx.strokeStyle = l?.piece === n ? C.accent : C.line; cx.stroke();
    const b = m.pieces[n].box, rib = n.startsWith('rib');
    if (!rib) { cx.beginPath(); cx.setLineDash([5 / V.k, 5 / V.k]); cx.moveTo(0, -b[1]); cx.lineTo(0, -b[3]); cx.strokeStyle = lum(S().fabric.color) > .5 ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.28)'; cx.stroke(); cx.setLineDash([]); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); const [px, py] = toPx(n, 0, b[1]); cx.textAlign = 'center'; cx.textBaseline = 'top';
    cx.fillStyle = C.text; cx.font = '500 12px "IBM Plex Sans",sans-serif'; const dim = `${fmt(b[2] - b[0])} × ${fmt(b[3] - b[1])}`;
    if (rib || V.k < 4.5) { cx.fillText(PIECE[n], px, py + 4); }
    else { cx.fillText(PIECE[n], px, py + 5); cx.fillStyle = C.muted; cx.font = '11px "IBM Plex Mono",monospace'; cx.fillText(dim, px, py + 20); }
  }
  if (guide) { cx.strokeStyle = C.accent; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(guide[0], guide[1]); cx.lineTo(guide[2], guide[3]); cx.stroke(); }
  if (l) {
    const { pts, rotH } = handles(l); cx.strokeStyle = C.accent; cx.lineWidth = 1.5; cx.beginPath(); [0, 2, 4, 6].forEach((i, j) => cx[j ? 'lineTo' : 'moveTo'](...pts[i])); cx.closePath(); cx.moveTo(...pts[1]); cx.lineTo(...rotH); cx.stroke();
    cx.fillStyle = '#fff'; for (const p of pts) { cx.beginPath(); cx.rect(p[0] - 4, p[1] - 4, 8, 8); cx.fill(); cx.stroke(); }
    cx.beginPath(); cx.arc(...rotH, 5, 0, 7); cx.fill(); cx.stroke();
    const by = Math.min(H - 74, Math.max(...pts.map(p => p[1])) + 12), bx = toPx(l.piece, l.x, 0)[0], t = `${fmt(l.w)} × ${fmt(l.h)}${l.rot ? '  ' + Math.round(l.rot) + '°' : ''}`;
    cx.font = '500 11px "IBM Plex Mono",monospace'; const tw = cx.measureText(t).width + 14;
    cx.fillStyle = C.accent; cx.beginPath(); cx.roundRect(bx - tw / 2, by, tw, 20, 4); cx.fill(); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, bx, by + 10.5);
  }
  rulers(w, H);
}
function rulers(w, H) {
  const u = V.k / U[S().unit][0], R = 22, s = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(x => x * u > 46) || 500;
  cx.fillStyle = C.frame; cx.fillRect(0, 0, w, R); cx.fillRect(0, 0, R, H); cx.fillStyle = C.muted; cx.strokeStyle = C.line; cx.lineWidth = 1; cx.font = '10px "IBM Plex Mono",monospace'; cx.textBaseline = 'middle'; cx.textAlign = 'center'; cx.beginPath();
  for (let i = Math.ceil((R - V.x) / u / s); i * s * u + V.x < w; i++) { const x = i * s * u + V.x; cx.moveTo(x, R - 6); cx.lineTo(x, R); if (x > R + 12) cx.fillText(i * s, x, 8); }
  for (let i = Math.ceil((R - V.y) / u / s); i * s * u + V.y < H; i++) { const y = i * s * u + V.y; cx.moveTo(R - 6, y); cx.lineTo(R, y); if (y > R + 12) { cx.save(); cx.translate(8, y); cx.rotate(-Math.PI / 2); cx.fillText(i * s, 0, 0); cx.restore(); } }
  cx.stroke(); cx.fillStyle = C.frame; cx.fillRect(0, 0, R, R);
}
const DIRS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
function handles(l) {
  const c = toPx(l.piece, l.x, l.y), a = l.rot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), W = l.w * V.k / 2, H = l.h * V.k / 2, p = (x, y) => [c[0] + x * co - y * si, c[1] + x * si + y * co];
  return { c, pts: DIRS.map(([x, y]) => p(x * W, y * H)), rotH: p(0, -H - 24) };
}
function hit(px, py) {
  for (const l of [...S().layers].reverse()) {
    if (!l.visible) continue;
    for (const n of Object.keys(PIECE)) for (const dx of layerOffsets(l, n)) {
      const [x, y] = toPx(n, l.x + dx, l.y), a = -l.rot * Math.PI / 180, qx = (px - x) / V.k, qy = (py - y) / V.k;
      if (Math.abs(qx * Math.cos(a) - qy * Math.sin(a)) > l.w / 2 || Math.abs(qx * Math.sin(a) + qy * Math.cos(a)) > l.h / 2) continue;
      const [u, v] = toPiece(n, px, py), o = model().pieces[n].outline; let c = false;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > v) !== (o[j][1] > v) && u < (o[j][0] - o[i][0]) * (v - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c;
      if (c) return l;
    }
  }
  return null;
}
const ptr = new Map(); let drag = null, space = false;
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
cv.onpointerdown = e => {
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  const p = pos(e), [x, y] = p; ptr.set(e.pointerId, p); document.activeElement?.blur?.();
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; drag = { m: 'pinch', d: dist(a, b), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...V }; return; }
  if (e.button === 1 || space) { drag = { m: 'pan', x, y, vx: V.x, vy: V.y }; return; }
  if (e.button !== 0) return;
  const l = cur(), R = e.pointerType === 'touch' ? 16 : 9;
  if (l) {
    const q = handles(l); if (dist(q.rotH, p) < R + 2) { drag = { m: 'rot', l, c: q.c }; return; }
    const i = q.pts.findIndex(t => dist(t, p) < R); if (i >= 0) { drag = { m: 'size', l, d: DIRS[i], o: { ...l } }; return; }
  }
  const t = hit(x, y);
  if (t) { sel = t.id; panel(); drag = { m: 'move', l: t, x, y, o: { ...t } }; draw(); } else drag = { m: 'pan', x, y, vx: V.x, vy: V.y, tap: true };
};
cv.onpointermove = e => {
  const p = pos(e), [x, y] = p; if (ptr.has(e.pointerId)) ptr.set(e.pointerId, p);
  if (!drag) { const l = cur(); let c = 'default'; if (l) { const q = handles(l); if (dist(q.rotH, p) < 10) c = 'grab'; else if (q.pts.some(t => dist(t, p) < 9)) c = 'crosshair'; } if (c === 'default' && hit(x, y)) c = 'move'; cv.style.cursor = space ? 'grab' : c; return; }
  if (drag.m === 'pinch') { if (ptr.size < 2) return; const [a, b] = [...ptr.values()], k = Math.max(1.2, Math.min(60, drag.k * dist(a, b) / drag.d)); V = { k, x: (a[0] + b[0]) / 2 - (drag.c[0] - drag.x) * k / drag.k, y: (a[1] + b[1]) / 2 - (drag.c[1] - drag.y) * k / drag.k }; zoomLabel(); draw(); return; }
  if (drag.m === 'pan') { if (Math.hypot(x - drag.x, y - drag.y) > 4) drag.tap = false; V.x = drag.vx + x - drag.x; V.y = drag.vy + y - drag.y; draw(); return; }
  const l = drag.l;
  if (drag.m === 'move') {
    if (!drag.go && Math.hypot(x - drag.x, y - drag.y) < 3) return; drag.go = true;
    l.piece = drag.o.piece; l.x = drag.o.x + (x - drag.x) / V.k; l.y = drag.o.y - (y - drag.y) / V.k; guide = null;
    // A layer changes piece when the pointer itself enters another piece.
    const n = pieceAt(x, y), from = pieceAt(drag.x, drag.y);
    if (n && n !== l.piece && n !== from) { const q = toPx(l.piece, l.x, l.y), [u, v] = toPiece(n, ...q); l.piece = n; l.x = u; l.y = v; }
    if (Math.abs(l.x) * V.k < 6 && !e.altKey) { l.x = 0; const b = model().pieces[l.piece].box; guide = [...toPx(l.piece, 0, b[3]), ...toPx(l.piece, 0, b[1])]; }
  } else if (drag.m === 'rot') {
    let a = Math.atan2(y - drag.c[1], x - drag.c[0]) * 180 / Math.PI + 90; a = ((a + 180) % 360 + 360) % 360 - 180; const s = e.shiftKey ? 15 : 90, r = Math.round(a / s) * s;
    l.rot = e.shiftKey || Math.abs(a - r) < 4 ? r : Math.round(a); if (l.rot === -180) l.rot = 180;
  } else {
    const { d, o } = drag, a = o.rot * Math.PI / 180, [u, v] = toPiece(l.piece, x, y), ax = [Math.cos(a), -Math.sin(a)], ay = [-Math.sin(a), -Math.cos(a)];
    const fx = o.x - (d[0] * ax[0] * o.w + d[1] * ay[0] * o.h) / 2, fy = o.y - (d[0] * ax[1] * o.w + d[1] * ay[1] * o.h) / 2;
    let W = d[0] ? Math.max(.5, ((u - fx) * ax[0] + (v - fy) * ax[1]) * d[0]) : o.w, H = d[1] ? Math.max(.5, ((u - fx) * ay[0] + (v - fy) * ay[1]) * d[1]) : o.h;
    if (d[0] && d[1] && (l.type !== 'motif' || MOTIFS[l.motif].single) !== e.shiftKey) { const k = Math.max(W / o.w, H / o.h); W = o.w * k; H = o.h * k; }
    l.w = W; l.h = H; l.x = fx + (d[0] * ax[0] * W + d[1] * ay[0] * H) / 2; l.y = fy + (d[0] * ax[1] * W + d[1] * ay[1] * H) / 2;
  }
  changed();
};
cv.onpointerup = cv.onpointercancel = e => {
  ptr.delete(e.pointerId); if (!drag) return; if (drag.m === 'pan' && drag.tap) { sel = null; panel(); }
  const ed = ['move', 'rot', 'size'].includes(drag.m); guide = drag = null; draw(); if (ed) { commit(); panel(); }
};
cv.addEventListener('wheel', e => {
  e.preventDefault(); const [x, y] = pos(e);
  if (e.ctrlKey || e.metaKey || (!e.shiftKey && Math.abs(e.deltaY) >= 50 && !e.deltaX)) zoomAt(x, y, Math.exp(-e.deltaY * .0016)); else { V.x -= e.shiftKey ? e.deltaY : e.deltaX; V.y -= e.shiftKey ? 0 : e.deltaY; draw(); }
}, { passive: false });
function zoomAt(x, y, f) { const k = Math.max(1.2, Math.min(60, V.k * f)); V.x = x - (x - V.x) * k / V.k; V.y = y - (y - V.y) * k / V.k; V.k = k; zoomLabel(); draw(); }

// ---------- adding and placing
function add(o, fitW = 26) {
  const m = model(), c = cur(), piece = c && !c.piece.startsWith('rib') ? c.piece : 'front', b = m.pieces[piece].box;
  const l = { id: uid(), rot: 0, opacity: 100, visible: true, piece, x: 0, y: piece === 'front' || piece === 'back' ? m.L * .56 : b[3] * .45, color: lum(S().fabric.color) > .5 ? '#1b1c1e' : BONE, color2: GOLD, ...o };
  const k = Math.min(fitW, (b[2] - b[0]) * .6) / l.w; l.w *= k; l.h *= k; S().layers.push(l); sel = l.id; commit(); changed(); panel();
}
async function addFiles(files) {
  for (const f of files) {
    if (!f.type.startsWith('image/')) { toast(`${f.name} bukan gambar.`); continue; }
    try {
      const src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }), img = await loadImg(src), id = uid();
      assets.set(id, { src, img }); add({ type: 'image', asset: id, name: f.name.replace(/\.[^.]+$/, '').slice(0, 40), w: img.naturalWidth || 400, h: img.naturalHeight || 400 });
    } catch { toast(`${f.name} tidak bisa dibaca.`); }
  }
}
function addText() { const l = { text: 'Teks', font: 'Archivo Black', weight: 400 }, t = textMetrics(l); add({ type: 'text', ...l, w: t.w, h: t.h }, 20); }
const PLACES = [
  ['Dada tengah', m => ['front', 0, m.L - 25, 28]], ['Dada kiri', m => ['front', 11, m.L - 19, 9]], ['Punggung', m => ['back', 0, m.L - 24, 34]], ['Tengkuk', m => ['back', 0, m.L - 7, 8]],
  ['Lengan kanan', m => ['sleeveR', 0, m.pieces.sleeveR.box[3] * .5, 11]], ['Lengan kiri', m => ['sleeveL', 0, m.pieces.sleeveL.box[3] * .5, 11]],
];
function place(fn) { const l = cur(), [p, x, y, w] = fn(model()); l.piece = p; l.x = x; l.y = y; l.h *= w / l.w; l.w = w; l.rot = 0; commit(); changed(); panel(); }
function cover() {
  const l = cur(), b = model().pieces[l.piece].box, W = b[2] - b[0], H = b[3] - b[1]; l.rot = 0; l.x = 0; l.y = (b[1] + b[3]) / 2;
  if (l.type === 'motif' && !MOTIFS[l.motif].single) { l.w = W; l.h = H; } else { const k = Math.max(W / l.w, H / l.h); l.w *= k; l.h *= k; }
  commit(); changed(); panel();
}
function remove() { if (!cur()) return; S().layers = S().layers.filter(l => l.id !== sel); sel = null; commit(); changed(); panel(); }
function duplicate() { const l = cur(); if (!l) return; const n = { ...l, id: uid(), x: l.x + 2, y: l.y - 2 }; S().layers.splice(S().layers.indexOf(l) + 1, 0, n); sel = n.id; commit(); changed(); panel(); }
function setModel(k) {
  const from = model(); S().model = k; const to = model();
  for (const l of S().layers) l.y += to.pieces[l.piece].box[3] - from.pieces[l.piece].box[3];
  view3d.load(k); view3d.frameCam(); fit(); commit(); refresh();
}

// ---------- inspector
const btn = (t, on, o = {}) => h('button', { type: 'button', class: 'btn ' + (o.class || ''), onclick: on, 'aria-label': o.label, title: o.label }, o.icon && icon(o.icon), t);
const sect = (t, ...k) => h('section', { class: 'sect' }, h('h2', {}, t), ...k);
const row = (t, ...k) => h('label', { class: 'row' }, h('span', {}, t), ...k);
function slider(t, get, set, min, max, step, show, after) {
  const out = h('output', { class: 'num' }, show(get())), i = h('input', { type: 'range', min, max, step, value: get(), 'aria-label': t, onchange: commit });
  const fill = () => i.style.setProperty('--p', (i.value - min) / (max - min) * 100 + '%');
  i.oninput = () => { set(+i.value); out.textContent = show(+i.value); fill(); after(); }; fill(); return h('label', { class: 'row slide' }, h('span', {}, t), i, out);
}
function num(t, get, set) {
  const [k, d] = U[S().unit], i = h('input', { class: 'inp num', type: 'number', step: d ? .1 : 1, value: (get() * k).toFixed(d), 'aria-label': t });
  i.onchange = () => { const v = parseFloat(i.value); if (isFinite(v)) { set(v / k); commit(); changed(); } panel(); }; return h('label', { class: 'fld' }, h('span', {}, t), i);
}
const select = (opts, val, on, lab) => { const s = h('select', { class: 'inp', 'aria-label': lab }, Object.entries(opts).map(([v, t]) => h('option', { value: v, selected: v === val }, t))); s.onchange = () => on(s.value); return s; };
function color(t, get, set) { const n = h('span', { class: 'num' }, get()), i = h('input', { type: 'color', value: get(), 'aria-label': t }); i.oninput = () => { set(i.value); n.textContent = i.value; changed(); }; i.onchange = () => { commit(); panel(); }; return row(t, h('span', { class: 'col' }, n, i)); }
function thumb(l) {
  const c = h('canvas', { width: 64, height: 64, class: 'th', 'aria-hidden': 'true' }), x = c.getContext('2d'); x.fillStyle = S().fabric.color; x.fillRect(0, 0, 64, 64); x.translate(32, 32);
  if (l.type === 'motif' && !MOTIFS[l.motif].single) { const s = l.tile * 2.4; x.scale(64 / s, 64 / s); paintLayer(x, { ...l, w: s, h: l.motif === 'tumpal' ? s * .44 : s, flipX: false }); } else { const k = 56 / Math.max(l.w, l.h); x.scale(k, k); paintLayer(x, l); }
  return c;
}
function selectedPanel(l) {
  const lock = l.type !== 'motif' || MOTIFS[l.motif].single, b = model().pieces[l.piece].box, out = [];
  if (l.type === 'text') {
    const ref = () => { const t = textMetrics(l); l.w = l.h / t.h * t.w; changed(); };
    const ta = h('textarea', { class: 'inp', rows: 2, 'aria-label': 'Isi teks' }); ta.value = l.text;
    ta.oninput = () => { const n = l.text.split('\n').length; l.text = ta.value; l.h *= ta.value.split('\n').length / n; ref(); }; ta.onchange = () => { commit(); panel(); };
    out.push(ta, row('Huruf', select(Object.fromEntries(FONTS.map(f => [f, f])), l.font, async v => { l.font = v; l.weight = v === 'IBM Plex Sans' ? 600 : 400; try { await document.fonts.load(`${l.weight} 20px "${v}"`); } catch { /* falls back */ } ref(); commit(); panel(); }, 'Huruf')));
  }
  if (l.type === 'motif') out.push(row('Motif', select(Object.fromEntries(Object.entries(MOTIFS).map(([k, m]) => [k, m.name])), l.motif, v => { l.motif = v; l.name = ''; l.tile = MOTIFS[v].tile; if (MOTIFS[v].single) l.h = l.w; commit(); changed(); panel(); }, 'Motif')));
  if (!lock) out.push(slider('Ukuran ulang', () => l.tile, v => l.tile = v, 1, 20, .5, fmt, changed));
  if (l.type !== 'image') out.push(color('Warna', () => l.color, v => l.color = v));
  if (l.type === 'motif') out.push(color('Warna kedua', () => l.color2, v => l.color2 = v));
  out.push(h('div', { class: 'grid' },
    num('Lebar', () => l.w, v => { v = Math.max(.2, v); if (lock) l.h *= v / l.w; l.w = v; }), num('Tinggi', () => l.h, v => { v = Math.max(.2, v); if (lock) l.w *= v / l.h; l.h = v; }),
    num('Dari tengah', () => l.x, v => l.x = v), num('Dari atas', () => b[3] - l.y - bounds(l)[1], v => l.y = b[3] - v - bounds(l)[1])));
  out.push(slider('Putar', () => l.rot, v => l.rot = v, -180, 180, 1, v => v + '°', changed), slider('Opasitas', () => l.opacity, v => l.opacity = v, 5, 100, 1, v => v + '%', changed));
  if (l.piece === 'front' || l.piece === 'back') { const c = h('input', { type: 'checkbox', class: 'sw', checked: !!l.wrap, 'aria-label': 'Sambung lewat jahitan samping' }); c.onchange = () => { l.wrap = c.checked; commit(); changed(); }; out.push(row('Sambung lewat jahitan samping', c)); }
  out.push(h('div', { class: 'btns' }, btn('Cermin', () => { l.flipX = !l.flipX; commit(); changed(); }), btn('Salin', duplicate), btn('Hapus', remove, { class: 'danger' })));
  out.push(h('p', { class: 'lab' }, 'Taruh di'), h('div', { class: 'btns wrap' }, PLACES.map(([t, f]) => btn(t, () => place(f))), btn('Penuhi potongan', cover)));
  return sect(label(l), ...out);
}
let panelSel = null;
function panel() {
  const s = S(), f = s.fabric, sc = s.scene, box = $('#panel'), top = box.scrollTop, l = cur(), key = box.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
  const shape = () => view3d.shape(), fab = () => view3d.fabric(), bg = () => view3d.backdrop(), n2 = v => v.toFixed(2);
  const move = (x, d) => { const a = s.layers, i = a.indexOf(x), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; commit(); changed(); panel(); };
  box.replaceChildren(...[
    l && selectedPanel(l),
    sect('Lapisan', s.layers.length ? h('ul', { class: 'layers' }, [...s.layers].reverse().map(x => h('li', { class: x.id === sel ? 'on' : '' },
      h('button', { type: 'button', class: 'pick', 'aria-pressed': String(x.id === sel), onclick: () => { sel = x.id === sel ? null : x.id; panel(); draw(); } }, thumb(x), h('span', {}, h('b', {}, label(x)), h('small', {}, PIECE[x.piece]))),
      btn('', () => move(x, 1), { icon: 'up', label: 'Naikkan', class: 'ico' }), btn('', () => move(x, -1), { icon: 'down', label: 'Turunkan', class: 'ico' }),
      btn('', () => { x.visible = !x.visible; commit(); changed(); panel(); }, { icon: x.visible ? 'eye' : 'off', label: x.visible ? 'Sembunyikan' : 'Tampilkan', class: 'ico' }))))
      : h('p', { class: 'empty' }, 'Belum ada desain. Seret gambar ke lembar pola, atau tambah teks dan motif dari bilah atas.')),
    sect('Kain', h('div', { class: 'sws' }, FABRIC.map(c => h('button', { type: 'button', class: 'swt', style: `background:${c}`, 'aria-label': 'Warna kain ' + c, 'aria-pressed': String(c === f.color), onclick: () => { f.color = c; commit(); fab(); changed(); panel(); } }))),
      color('Warna lain', () => f.color, v => { f.color = v; fab(); }), row('Bahan', select(MATERIAL, f.material, v => { f.material = v; commit(); fab(); }, 'Bahan')),
      slider('Kerutan', () => f.wrinkle, v => f.wrinkle = v, 0, 1.6, .05, n2, shape), slider('Tekstur', () => f.texture, v => f.texture = v, 0, 2, .05, n2, fab), slider('Bayangan lipatan', () => f.fold, v => f.fold = v, 0, 2, .05, n2, shape)),
    sect('Cahaya dan latar', h('div', { class: 'seg', role: 'group', 'aria-label': 'Bayangan latar' }, Object.entries(GOBO).map(([k, t]) => h('button', { type: 'button', 'aria-label': 'Latar ' + t, 'aria-pressed': String(k === sc.gobo), onclick: () => { sc.gobo = k; commit(); bg(); panel(); } }, t))),
      color('Warna latar', () => sc.bg, v => { sc.bg = v; bg(); }), slider('Arah', () => sc.side, v => sc.side = v, -90, 90, 1, v => v + '°', bg), slider('Tinggi cahaya', () => sc.height, v => sc.height = v, 0, 220, 5, v => v + ' cm', bg), slider('Kuat', () => sc.power, v => sc.power = v, .3, 2, .05, n2, bg)),
  ].filter(Boolean));
  box.scrollTop = l && panelSel !== sel ? 0 : top; panelSel = sel;
  if (key) [...box.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === key)?.focus({ preventScroll: true });
}

// ---------- chrome
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 3200); }
function closeMenus() { document.querySelectorAll('.menu').forEach(m => m.hidden = true); document.querySelectorAll('[aria-expanded]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
function menu(id) { const b = $(id), m = $('#' + b.getAttribute('aria-controls')); b.onclick = e => { e.stopPropagation(); const o = m.hidden; closeMenus(); m.hidden = !o; b.setAttribute('aria-expanded', String(o)); }; }
async function busy(t, fn) { const b = $('#export'); b.disabled = true; toast(t); await new Promise(r => setTimeout(r, 60)); try { await fn(); } catch (e) { toast('Gagal: ' + e.message); } b.disabled = false; }
const slug = () => S().name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'desain';
function chrome() {
  document.querySelectorAll('[data-ic]').forEach(e => e.prepend(icon(e.dataset.ic)));
  ['#add-motif', '#add-shape', '#export', '#file'].forEach(menu); document.addEventListener('click', closeMenus);
  $('#m-motif').append(...Object.entries(MOTIFS).map(([k, m]) => {
    const t = h('canvas', { width: 144, height: 144 }), x = t.getContext('2d'), s = m.single ? 10 : m.tile * 2.4, hh = k === 'tumpal' ? s * .44 : s; x.fillStyle = '#26302e'; x.fillRect(0, 0, 144, 144); x.translate(72, 72); x.scale(144 / s, 144 / s);
    paintLayer(x, { type: 'motif', motif: k, w: s, h: hh, tile: m.tile, color: BONE, color2: GOLD });
    return h('button', { type: 'button', onclick: () => add({ type: 'motif', motif: k, tile: m.tile, w: 26, h: k === 'tumpal' ? 5 : 26 }) }, t, m.name);
  }));
  $('#m-shape').append(...Object.entries(SHAPES).map(([k, [t]]) => h('button', { type: 'button', onclick: () => add({ type: 'shape', shape: k, w: 14, h: 14 }, 14) }, t)));
  $('#model').append(...Object.entries(MODELS).map(([k, m]) => h('option', { value: k }, m.name))); $('#model').onchange = e => setModel(e.target.value);
  $('#unit').onchange = e => { S().unit = e.target.value; commit(); draw(); panel(); };
  $('#name').onchange = e => { S().name = e.target.value.trim() || 'Desain tanpa nama'; e.target.value = S().name; commit(); };
  $('#add-image').onclick = () => $('#pick').click(); $('#pick').onchange = async e => { await addFiles([...e.target.files]); $('#pick').value = ''; }; $('#add-text').onclick = addText;
  $('#undo').onclick = () => travel(undo, redo); $('#redo').onclick = () => travel(redo, undo);
  const mid = () => [cv.clientWidth / 2, cv.clientHeight / 2]; $('#zin').onclick = () => zoomAt(...mid(), 1.25); $('#zout').onclick = () => zoomAt(...mid(), .8); $('#zfit').onclick = fit;
  $('#reset').onclick = () => view3d.frameCam(); $('#vfront').onclick = () => view3d.frameCam(0, .05); $('#vback').onclick = () => view3d.frameCam(Math.PI, .05); $('#vside').onclick = () => view3d.frameCam(Math.PI / 2, .05);
  $('#spin').onclick = e => { const o = view3d.orbit.autoRotate = !view3d.orbit.autoRotate; e.currentTarget.setAttribute('aria-pressed', String(o)); };
  const shot = t => busy('Merender foto 2000 × 2500…', async () => { download(await view3d.shot(2000, 2500, t), slug() + (t ? '-transparan' : '') + '.png'); toast('Foto tersimpan.'); });
  $('#x-photo').onclick = () => shot(false); $('#x-alpha').onclick = () => shot(true); $('#snap').onclick = () => shot(false);
  $('#x-zip').onclick = () => busy('Menyiapkan file cetak 300 DPI…', async () => { const n = await exportZip(S().name, await view3d.shot(1600, 2000, false)); toast(n ? `${n} file tersimpan dalam ZIP.` : 'Belum ada desain yang bisa dicetak.'); });
  $('#f-save').onclick = () => download(new Blob([JSON.stringify(bundle())], { type: 'application/json' }), slug() + '.guntingan.json');
  $('#f-open').onclick = () => $('#pickp').click();
  $('#pickp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const b = JSON.parse(await f.text()); if (!b.state?.layers || !MODELS[b.state.model]) throw 0; await adopt(b); sel = null; boot(); commit(); toast('Proyek dibuka.'); } catch { toast('File proyek tidak dikenali.'); } $('#pickp').value = ''; };
  $('#f-new').onclick = () => { S().layers = []; S().name = 'Desain baru'; sel = null; commit(); refresh(); toast('Lembar kosong. Urungkan untuk kembali.'); };
  $('#f-demo').onclick = () => { doc.state = demo(); sel = null; boot(); commit(); };
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { document.body.dataset.view = b.dataset.tab; document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  const dz = $('#pane-sheet'); dz.ondragover = e => { e.preventDefault(); dz.classList.add('drop'); }; dz.ondragleave = () => dz.classList.remove('drop'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drop'); addFiles([...e.dataTransfer.files]); };
  addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) addFiles(f); });
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !['checkbox', 'color'].includes(e.target.type);
  addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMenus();
    if (typing(e) && !(e.target.type === 'range' && (e.ctrlKey || e.metaKey))) return; const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); } else if (mod && k === 'y') { e.preventDefault(); travel(redo, undo); } else if (mod && k === 'd') { e.preventDefault(); duplicate(); }
    else if (k === 'delete' || k === 'backspace') { if (cur()) { e.preventDefault(); remove(); } } else if (k === 'escape') { sel = null; panel(); draw(); } else if (k === ' ' && e.target === document.body) { e.preventDefault(); space = true; }
    else if (k.startsWith('arrow') && cur()) { e.preventDefault(); const l = cur(), d = e.shiftKey ? 1 : .1; if (k === 'arrowleft') l.x -= d; if (k === 'arrowright') l.x += d; if (k === 'arrowup') l.y += d; if (k === 'arrowdown') l.y -= d; changed(); clearTimeout(chrome.t); chrome.t = setTimeout(() => { commit(); panel(); }, 400); }
  });
  addEventListener('keyup', e => { if (e.key === ' ') space = false; });
}
function boot() { view3d.load(S().model); view3d.fabric(); view3d.backdrop(); view3d.frameCam(); fit(); refresh(); }

(async () => {
  C = { paper: css('--paper'), dot: css('--dot'), accent: css('--accent'), line: css('--line'), text: css('--text'), muted: css('--muted'), frame: css('--ground') };
  const b = await restore(); if (b?.state?.layers && MODELS[b.state.model]) await adopt(b); else doc.state = demo();
  saved = JSON.stringify(S()); view3d = createView($('#stage')); chrome(); view3d.size(); boot();
  let fw = 0, fh = 0; new ResizeObserver(() => { if (cv.clientWidth !== fw || cv.clientHeight !== fh) { fw = cv.clientWidth; fh = cv.clientHeight; fit(); } }).observe(cv);
  await Promise.allSettled(FONTS.map(f => document.fonts.load(`${f === 'IBM Plex Sans' ? 600 : 400} 20px "${f}"`))); changed(); panel();
})();
