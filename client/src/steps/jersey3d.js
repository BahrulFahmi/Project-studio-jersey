// Shared by the landing page 3D views: turns a baked model into a mesh with its own small texture,
// and paints that texture (colours, a motif, team name, player name, number).
import * as THREE from 'three';

const NECK = { o: 'o', v: 'v', silang: 'v', polo: 'polo', sanghai: 'stand', hood: 'hood' };
// Which baked model shows a product with a given collar.
export const shapeOf = (model, collar) => model === 'jaket' ? 'jaket-stand' : model === 'hoodie' ? 'hoodie-hood' : model === 'basket' ? 'basket-' + (NECK[collar] === 'o' ? 'o' : 'v') : `${model}-${NECK[collar] || 'v'}`;

const dec = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
const models = import.meta.glob('../engine/models/*.json');
const cache = {};

// Loads and builds a model once; the result is shared by every jersey that uses it.
export function loadShape(key, ppc = 14) {
  const id = key + '@' + ppc;
  return cache[id] ||= models[`../engine/models/${key}.json`]().then(m => buildShape(m.default, ppc));
}

function buildShape(m, PPC) {
  const q = dec(m.pos, Int16Array), uv = dec(m.uv, Int16Array), idx = dec(m.idx, Uint16Array), weld = dec(m.weld, Uint16Array), N = weld.length;
  const pos = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) pos[i] = q[i] / 200;
  // Smooth normals shared across seams (welded vertices).
  const acc = new Float32Array(N * 3), nrm = new Float32Array(N * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [idx[t], idx[t + 1], idx[t + 2]]) { const w = weld[v] * 3; acc[w] += n[0]; acc[w + 1] += n[1]; acc[w + 2] += n[2]; }
  }
  for (let i = 0; i < N; i++) { const w = weld[i] * 3, l = Math.hypot(acc[w], acc[w + 1], acc[w + 2]) || 1; nrm[i * 3] = acc[w] / l; nrm[i * 3 + 1] = acc[w + 1] / l; nrm[i * 3 + 2] = acc[w + 2] / l; }
  // Shelf-pack the pieces into one texture, keeping their pattern size in cm.
  const boxes = {};
  for (const [n, p] of Object.entries(m.pieces)) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = p.v0; i < p.v0 + p.vn; i++) { const x = uv[i * 2] / 200, y = uv[i * 2 + 1] / 200; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } boxes[n] = { x0, y0, x1, y1, p }; }
  const W = Math.min(2048, Math.ceil(PPC * 150)), pad = 8; let x = pad, y = pad, row = 0;
  for (const b of Object.values(boxes)) { const w = (b.x1 - b.x0) * PPC, h = (b.y1 - b.y0) * PPC; if (x + w + pad > W) { x = pad; y += row + pad; row = 0; } b.ox = x; b.oy = y; b.w = w; b.h = h; x += w + pad; row = Math.max(row, h); }
  const H = Math.ceil(y + row + pad), uvs = new Float32Array(N * 2);
  for (const b of Object.values(boxes)) for (let i = b.p.v0; i < b.p.v0 + b.p.vn; i++) { uvs[i * 2] = (b.ox + (uv[i * 2] / 200 - b.x0) * PPC) / W; uvs[i * 2 + 1] = 1 - (b.oy + (b.y1 - uv[i * 2 + 1] / 200) * PPC) / H; }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  return { geo, boxes, W, H, PPC, sleeveless: !!m.sleeveless };
}

const mix = (hex, to, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(to), k).getHexString();
const FONT = '"Big Shoulders Display"';

// d: { body, accent, alt?, ink, pattern, team, name, number }
export function paint(cv, shape, d) {
  const { boxes, W, H, PPC } = shape, c = cv.getContext('2d'); cv.width = W; cv.height = H;
  const alt = d.alt || d.accent;
  for (const [n, b] of Object.entries(boxes)) {
    const at = (cx, cy) => [b.ox + (cx - b.x0) * PPC, b.oy + (b.y1 - cy) * PPC]; // pattern cm (y up) to texture pixels
    const X = cx => b.ox + (cx - b.x0) * PPC, Y = cy => b.oy + (b.y1 - cy) * PPC, cm = v => v * PPC;
    const L = b.ox - 2, T = b.oy - 2, R = b.ox + b.w + 2, B = b.oy + b.h + 2;
    c.save(); c.beginPath(); c.rect(L, T, R - L, B - T); c.clip();
    const body = n === 'front' || n === 'back', sleeve = n.startsWith('sleeve') && !shape.sleeveless, trim = !body && !sleeve;
    c.fillStyle = trim ? d.accent : d.body; c.fillRect(L, T, R - L, B - T);
    if (!trim) {
      const p = d.pattern;
      if (p === 'band' && body) {
        const py = Y(n === 'front' ? b.y1 - 30 : b.y1 - 52);
        c.fillStyle = d.accent; c.beginPath(); c.moveTo(L, py + cm(5)); c.lineTo(R, py - cm(6.5)); c.lineTo(R, py - cm(2)); c.lineTo(L, py + cm(9.3)); c.fill();
        c.fillStyle = mix(d.accent, '#000', .25); c.beginPath(); c.moveTo(L, py + cm(10)); c.lineTo(R, py - cm(1.4)); c.lineTo(R, py - cm(.4)); c.lineTo(L, py + cm(11)); c.fill();
      }
      if (p === 'hoops') { c.fillStyle = d.accent; for (let yy = b.y0 + 3; yy < b.y1; yy += 10) c.fillRect(L, Y(yy + 4.5), R - L, cm(4.5)); }
      if (p === 'stripes') { c.fillStyle = d.accent; const mid = (b.x0 + b.x1) / 2; for (let k = -12; k <= 12; k++) c.fillRect(X(mid + k * 9 - 2.2), T, cm(4.4), B - T); }
      if (p === 'pin') { c.fillStyle = d.accent; const mid = (b.x0 + b.x1) / 2; for (let k = -30; k <= 30; k++) c.fillRect(X(mid + k * 3.2 - .2), T, cm(.4), B - T); }
      if (p === 'fade') { // halftone dots, large at the hem and vanishing toward the chest
        c.fillStyle = d.accent; const top = b.y0 + (b.y1 - b.y0) * .62;
        for (let yy = b.y0; yy < top; yy += 1.6) { const r = .72 * (1 - (yy - b.y0) / (top - b.y0)); for (let xx = b.x0 + ((yy / 1.6) % 2) * .8; xx < b.x1; xx += 1.6) { c.beginPath(); c.arc(X(xx), Y(yy), cm(r), 0, 7); c.fill(); } }
      }
      if (p === 'chevron' && body) {
        const mid = (b.x0 + b.x1) / 2, cy = n === 'front' ? b.y1 - 34 : b.y1 - 50;
        for (const [o, w, col] of [[0, 5, d.accent], [6.5, 1.6, alt]]) { c.strokeStyle = col; c.lineWidth = cm(w); c.lineJoin = 'miter'; c.beginPath(); c.moveTo(X(b.x0 - 4), Y(cy + 16 - o)); c.lineTo(X(mid), Y(cy - o)); c.lineTo(X(b.x1 + 4), Y(cy + 16 - o)); c.stroke(); }
      }
      if (p === 'split' && body) { const m = X((b.x0 + b.x1) / 2); c.fillStyle = d.accent; c.fillRect(m, T, R - m, B - T); c.fillStyle = alt; c.fillRect(m - cm(.8), T, cm(1.6), B - T); }
      if (p === 'split' && n === 'sleeveL') { c.fillStyle = d.accent; c.fillRect(L, T, R - L, B - T); }
      // Fine sublimated texture over everything.
      c.globalAlpha = .07; c.strokeStyle = '#ffffff'; c.lineWidth = 2;
      for (let k = -b.h; k < b.w + b.h; k += 18) { c.beginPath(); c.moveTo(b.ox + k, B); c.lineTo(b.ox + k + b.h * .7, T); c.stroke(); }
      c.globalAlpha = 1;
      if (sleeve) { c.fillStyle = d.accent; c.fillRect(L, Y(b.y0 + 3.4), R - L, cm(1.4)); }
    }
    const mid = (b.x0 + b.x1) / 2;
    const text = (s, cx, cy, hcm, maxW) => {
      if (!s) return; s = String(s).toUpperCase(); const [px, py] = at(cx, cy); let size = cm(hcm); c.font = `900 ${size}px ${FONT}`;
      const w = c.measureText(s).width; if (w > cm(maxW)) { size *= cm(maxW) / w; c.font = `900 ${size}px ${FONT}`; }
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      if (d.pattern === 'stripes' || d.pattern === 'hoops' || d.pattern === 'split') { c.strokeStyle = d.body; c.lineWidth = size * .14; c.strokeText(s, px, py); }
      c.fillStyle = d.ink; c.fillText(s, px, py);
    };
    // Front: a small chest mark on the wearer's left, a big name across the chest, or both. Back: name and number only when given.
    if (n === 'front') { text(d.team, mid, b.y1 - (d.chest ? 24 : 20), 5.2, 32); if (d.chest) text(d.chest, mid + 10, b.y1 - 13, 2.6, 12); else if (d.team) text(d.number, mid + 11, b.y1 - 13, 4.5, 8); }
    if (n === 'back') { if (d.number) { text(d.name, mid, b.y1 - 13, 6, 34); text(d.number, mid, b.y1 - 32, 24, 40); } else text(d.name, mid, b.y1 - 18, 7, 34); }
    c.restore();
  }
}

// Same light for every landing scene.
export function stage(renderer, scene, RoomEnvironment) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .45;
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a4050', .35));
  const key = new THREE.DirectionalLight('#ffffff', 1.5); key.position.set(60, 90, 120); scene.add(key);
  const rim = new THREE.DirectionalLight('#b9c7ff', 1.4); rim.position.set(-90, 60, -120); scene.add(rim);
}
export const cloth = tex => new THREE.MeshPhysicalMaterial({ map: tex, roughness: .82, sheen: .25, sheenRoughness: .5, sheenColor: '#ffffff', side: THREE.DoubleSide });
