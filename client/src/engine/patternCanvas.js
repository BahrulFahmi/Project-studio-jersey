// Interactive pattern sheet: draws pieces with rulers and handles moving, sizing and rotating layers.
import { doc, layout, model, livePieces, pieceName, isTrim, canDesign, colorOf, tracePiece, paintPiece, paintLayer, layerOffsets, isText, fitText, lum } from './sheet.js';

export const UNITS = { cm: [1, 1, 'cm'], mm: [10, 0, 'mm'], in: [1 / 2.54, 2, 'in'] };
export const fmt = cm => { const [k, d, n] = UNITS[doc.state.unit]; return (cm * k).toFixed(d) + ' ' + n; };
const C = { paper: '#141822', dot: '#262c3a', accent: '#6f8bff', ink: '#e8ebf2', muted: '#98a0b3', line: '#4a5268', frame: '#181c26' };
const DIRS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], R = 22;

export function createSheet(cv, { getSel, setSel, live, commit, onZoom, mode }) {
  const cx = cv.getContext('2d'); let V = { k: 4, x: 0, y: 0 }, raf = 0, guide = null, drag = null, space = false, layoutKey = ''; const ptr = new Map();
  const S = () => doc.state, cur = () => S().layers.find(l => l.id === getSel() && layout().at[l.piece] && canDesign(l.piece));
  const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
  function fit() {
    const w = cv.clientWidth, H = cv.clientHeight; if (!w) return; const L = layout(); layoutKey = model().rawKey + S().size;
    V.k = Math.min((w - R - 56) / L.w, (H - R - 64) / L.h); V.x = R + 44 + (w - R - 48 - L.w * V.k) / 2; V.y = R + Math.max(0, (H - R - 56 - L.h * V.k) / 2); onZoom(V.k); draw();
  }
  const toPx = (n, u, v) => { const [ox, oy] = layout().at[n]; return [(ox + u) * V.k + V.x, (oy - v) * V.k + V.y]; };
  const toPiece = (n, px, py) => { const [ox, oy] = layout().at[n]; return [(px - V.x) / V.k - ox, oy - (py - V.y) / V.k]; };
  const pieceAt = (px, py) => livePieces().find(n => { if (!canDesign(n)) return false; const [u, v] = toPiece(n, px, py), b = model().pieces[n].box; return u >= b[0] && u <= b[2] && v >= b[1] && v <= b[3]; });

  function paint() {
    raf = 0; const w = cv.clientWidth, H = cv.clientHeight; if (!w || !S()) return; if (layoutKey !== model().rawKey + S().size) fit();
    const dpr = Math.min(2, devicePixelRatio); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(H * dpr); }
    const L = layout(), m = model(), l = cur(); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalAlpha = 1; cx.fillStyle = C.paper; cx.fillRect(0, 0, w, H);
    const st = V.k < 5 ? 10 : 5; cx.fillStyle = C.dot;
    for (let x = Math.floor((R - V.x) / V.k / st) * st; x * V.k + V.x < w; x += st) for (let y = Math.floor((R - V.y) / V.k / st) * st; y * V.k + V.y < H; y += st) cx.fillRect(x * V.k + V.x - .75, y * V.k + V.y - .75, 1.5, 1.5);
    for (const [n, [ox, oy]] of Object.entries(L.at)) {
      cx.setTransform(dpr * V.k, 0, 0, dpr * V.k, dpr * (ox * V.k + V.x), dpr * (oy * V.k + V.y));
      const inn = mode().inside; if (l?.visible) for (const dx of layerOffsets(l, n, inn)) { cx.save(); cx.translate(l.x + dx, -l.y); cx.rotate(l.rot * Math.PI / 180); paintLayer(cx, { ...l, opacity: 25 }); cx.restore(); }
      paintPiece(cx, n, { inside: inn }); tracePiece(cx, n); cx.lineWidth = 1 / V.k; cx.strokeStyle = l?.piece === n || (!l && mode().target === n) ? C.accent : C.line; cx.stroke();
      const b = m.pieces[n].box;
      if (!isTrim(n) && mode().marks) { cx.beginPath(); cx.setLineDash([5 / V.k, 5 / V.k]); cx.moveTo(0, -b[1]); cx.lineTo(0, -b[3]); cx.strokeStyle = lum(colorOf(n)) > .5 ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.25)'; cx.stroke(); cx.setLineDash([]); }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); if (!mode().marks) continue; const [px, py] = toPx(n, 0, b[1]); cx.textAlign = 'center'; cx.textBaseline = 'top'; cx.fillStyle = C.ink; const small = V.k < 2.3; cx.font = `600 ${small ? 10 : 12}px "Instrument Sans",sans-serif`; if (!small || !isTrim(n)) cx.fillText(pieceName(n), px, py + (small ? 2 : 4));
      if (!isTrim(n) && V.k > 4.2) { cx.fillStyle = C.muted; cx.font = '11px "JetBrains Mono",monospace'; cx.fillText(`${fmt(b[2] - b[0])} × ${fmt(b[3] - b[1])}`, px, py + 19); }
    }
    if (guide) { cx.strokeStyle = C.accent; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(guide[0], guide[1]); cx.lineTo(guide[2], guide[3]); cx.stroke(); }
    if (l) {
      const { pts, rotH } = handles(l); cx.strokeStyle = C.accent; cx.lineWidth = 1.5; cx.beginPath(); [0, 2, 4, 6].forEach((i, j) => cx[j ? 'lineTo' : 'moveTo'](...pts[i])); cx.closePath(); cx.moveTo(...pts[1]); cx.lineTo(...rotH); cx.stroke();
      cx.fillStyle = '#fff'; for (const p of pts) { cx.beginPath(); cx.rect(p[0] - 4, p[1] - 4, 8, 8); cx.fill(); cx.stroke(); }
      cx.beginPath(); cx.arc(...rotH, 5, 0, 7); cx.fill(); cx.stroke();
      const by = Math.min(H - 76, Math.max(...pts.map(p => p[1])) + 12), t = `${fmt(l.w)} × ${fmt(l.h)}${l.rot ? '  ' + Math.round(l.rot) + '°' : ''}`; cx.font = '500 11px "JetBrains Mono",monospace'; const tw = cx.measureText(t).width + 14, bx = Math.max(R + tw / 2 + 4, Math.min(w - tw / 2 - 4, toPx(l.piece, l.x, 0)[0]));
      cx.fillStyle = C.accent; cx.beginPath(); cx.roundRect(bx - tw / 2, by, tw, 20, 4); cx.fill(); cx.fillStyle = '#0c1020'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, bx, by + 10.5);
    }
    const u = V.k / UNITS[S().unit][0], s = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(x => x * u > 46) || 500;
    cx.fillStyle = C.frame; cx.fillRect(0, 0, w, R); cx.fillRect(0, 0, R, H); cx.fillStyle = C.muted; cx.strokeStyle = C.line; cx.lineWidth = 1; cx.font = '10px "JetBrains Mono",monospace'; cx.textBaseline = 'middle'; cx.textAlign = 'center'; cx.beginPath();
    for (let i = Math.ceil((R - V.x) / u / s); i * s * u + V.x < w; i++) { const x = i * s * u + V.x; cx.moveTo(x, R - 6); cx.lineTo(x, R); if (x > R + 12) cx.fillText(i * s, x, 8); }
    for (let i = Math.ceil((R - V.y) / u / s); i * s * u + V.y < H; i++) { const y = i * s * u + V.y; cx.moveTo(R - 6, y); cx.lineTo(R, y); if (y > R + 12) { cx.save(); cx.translate(8, y); cx.rotate(-Math.PI / 2); cx.fillText(i * s, 0, 0); cx.restore(); } }
    cx.stroke(); cx.fillStyle = C.frame; cx.fillRect(0, 0, R, R);
  }
  function handles(l) {
    const c = toPx(l.piece, l.x, l.y), a = l.rot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), W = l.w * V.k / 2, H = l.h * V.k / 2, p = (x, y) => [c[0] + x * co - y * si, c[1] + x * si + y * co];
    return { c, pts: DIRS.map(([x, y]) => p(x * W, y * H)), rotH: p(0, -H - 24) };
  }
  function hit(px, py) {
    for (const l of [...S().layers].reverse()) if (l.visible) for (const n of livePieces()) for (const dx of layerOffsets(l, n, mode().inside)) {
      const [x, y] = toPx(n, l.x + dx, l.y), a = -l.rot * Math.PI / 180, qx = (px - x) / V.k, qy = (py - y) / V.k;
      if (Math.abs(qx * Math.cos(a) - qy * Math.sin(a)) > l.w / 2 || Math.abs(qx * Math.sin(a) + qy * Math.cos(a)) > l.h / 2) continue;
      const [u, v] = toPiece(n, px, py), o = model().pieces[n].outline; let c = false;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > v) !== (o[j][1] > v) && u < (o[j][0] - o[i][0]) * (v - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c;
      if (c) return l;
    }
    return null;
  }
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const zoomAt = (x, y, f) => { const k = Math.max(1, Math.min(60, V.k * f)); V.x = x - (x - V.x) * k / V.k; V.y = y - (y - V.y) * k / V.k; V.k = k; onZoom(k); draw(); };
  const on = {
    pointerdown(e) {
      try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      const p = pos(e), [x, y] = p; ptr.set(e.pointerId, p); document.activeElement?.blur?.();
      if (ptr.size === 2) { const [a, b] = [...ptr.values()]; drag = { m: 'pinch', d: dist(a, b), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...V }; return; }
      if (e.button === 1 || space || mode().hand) { drag = { m: 'pan', x, y, vx: V.x, vy: V.y }; return; }
      if (e.button !== 0) return; const l = cur(), r = e.pointerType === 'touch' ? 16 : 9;
      if (l) { const q = handles(l); if (dist(q.rotH, p) < r + 2) { drag = { m: 'rot', l, c: q.c }; return; } const i = q.pts.findIndex(t => dist(t, p) < r); if (i >= 0) { drag = { m: 'size', l, d: DIRS[i], o: { ...l } }; return; } }
      const t = hit(x, y); if (t) { drag = { m: 'move', l: t, x, y, o: { ...t }, from: pieceAt(x, y) }; setSel(t.id, t.piece); } else drag = { m: 'pan', x, y, vx: V.x, vy: V.y, tap: true };
    },
    pointermove(e) {
      const p = pos(e), [x, y] = p; if (ptr.has(e.pointerId)) ptr.set(e.pointerId, p);
      if (!drag) { const l = cur(); let c = 'default'; if (l) { const q = handles(l); if (dist(q.rotH, p) < 10) c = 'grab'; else if (q.pts.some(t => dist(t, p) < 9)) c = 'crosshair'; } if (c === 'default' && hit(x, y)) c = 'move'; cv.style.cursor = space || mode().hand ? 'grab' : c; return; }
      if (drag.m === 'pinch') { if (ptr.size < 2) return; const [a, b] = [...ptr.values()], k = Math.max(1, Math.min(60, drag.k * dist(a, b) / drag.d)); V = { k, x: (a[0] + b[0]) / 2 - (drag.c[0] - drag.x) * k / drag.k, y: (a[1] + b[1]) / 2 - (drag.c[1] - drag.y) * k / drag.k }; onZoom(k); draw(); return; }
      if (drag.m === 'pan') { if (Math.hypot(x - drag.x, y - drag.y) > 4) drag.tap = false; V.x = drag.vx + x - drag.x; V.y = drag.vy + y - drag.y; draw(); return; }
      const l = drag.l;
      if (drag.m === 'move') {
        if (!drag.go && Math.hypot(x - drag.x, y - drag.y) < 3) return; drag.go = true;
        l.piece = drag.o.piece; l.x = drag.o.x + (x - drag.x) / V.k; l.y = drag.o.y - (y - drag.y) / V.k; guide = null; const n = pieceAt(x, y);
        if (n && n !== l.piece && n !== drag.from) { const [u, v] = toPiece(n, ...toPx(l.piece, l.x, l.y)); l.piece = n; l.x = u; l.y = v; }
        if (Math.abs(l.x) * V.k < 6 && !e.altKey) { l.x = 0; const b = model().pieces[l.piece].box; guide = [...toPx(l.piece, 0, b[3]), ...toPx(l.piece, 0, b[1])]; }
      } else if (drag.m === 'rot') {
        let a = Math.atan2(y - drag.c[1], x - drag.c[0]) * 180 / Math.PI + 90; a = ((a + 180) % 360 + 360) % 360 - 180; const s = e.shiftKey ? 15 : 90, r = Math.round(a / s) * s; l.rot = e.shiftKey || Math.abs(a - r) < 4 ? r : Math.round(a); if (l.rot === -180) l.rot = 180;
      } else {
        const { d, o } = drag, a = o.rot * Math.PI / 180, [u, v] = toPiece(l.piece, x, y), ax = [Math.cos(a), -Math.sin(a)], ay = [-Math.sin(a), -Math.cos(a)], auto = l.type === 'name' || l.type === 'number';
        const fx = o.x - (d[0] * ax[0] * o.w + d[1] * ay[0] * o.h) / 2, fy = o.y - (d[0] * ax[1] * o.w + d[1] * ay[1] * o.h) / 2;
        let W = d[0] ? Math.max(.5, ((u - fx) * ax[0] + (v - fy) * ax[1]) * d[0]) : o.w, H = d[1] ? Math.max(.5, ((u - fx) * ay[0] + (v - fy) * ay[1]) * d[1]) : o.h;
        if (auto || isText(l) || (d[0] && d[1] && !e.shiftKey)) { const k = d[0] && d[1] ? Math.max(W / o.w, H / o.h) : d[0] ? W / o.w : H / o.h; W = o.w * k; H = o.h * k; }
        l.w = W; l.h = H; if (auto) fitText(l); l.x = fx + (d[0] * ax[0] * l.w + d[1] * ay[0] * l.h) / 2; l.y = fy + (d[0] * ax[1] * l.w + d[1] * ay[1] * l.h) / 2;
      }
      live();
    },
    pointerup(e) { ptr.delete(e.pointerId); if (!drag) return; const d = drag; guide = drag = null; if (d.m === 'pan' && d.tap) setSel(null, pieceAt(...pos(e))); draw(); if (['move', 'rot', 'size'].includes(d.m)) commit(); },
    wheel(e) { e.preventDefault(); const [x, y] = pos(e); if (e.ctrlKey || e.metaKey || (!e.shiftKey && Math.abs(e.deltaY) >= 50 && !e.deltaX)) zoomAt(x, y, Math.exp(-e.deltaY * .0016)); else { V.x -= e.shiftKey ? e.deltaY : e.deltaX; V.y -= e.shiftKey ? 0 : e.deltaY; draw(); } },
  };
  on.pointercancel = on.pointerup; for (const [k, f] of Object.entries(on)) cv.addEventListener(k, f, k === 'wheel' ? { passive: false } : undefined);
  const key = e => { if (e.key === ' ') { if (e.type === 'keyup') space = false; else if (e.target === document.body) { e.preventDefault(); space = true; } } }; addEventListener('keydown', key); addEventListener('keyup', key);
  const ro = new ResizeObserver(fit); ro.observe(cv);
  function focus(n) { const b = model().pieces[n]?.box, w = cv.clientWidth, H = cv.clientHeight; if (!b || !w) return; V.k = Math.min((w - R - 90) / (b[2] - b[0] + 2), (H - 200) / (b[3] - b[1] + 2), 30); const [ox, oy] = layout().at[n]; V.x = R + 44 + (w - R - 44) / 2 - (ox + (b[0] + b[2]) / 2) * V.k; V.y = H / 2 - 20 - (oy - (b[1] + b[3]) / 2) * V.k; onZoom(V.k); draw(); }
  return { draw, fit, focus, zoom: f => zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, f), destroy() { ro.disconnect(); cancelAnimationFrame(raf); raf = 1; removeEventListener('keydown', key); removeEventListener('keyup', key); } };
}
