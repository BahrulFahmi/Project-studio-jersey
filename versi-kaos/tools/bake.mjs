// Sews flat pattern pieces onto a mannequin with a position-based cloth solver
// and writes the draped meshes to src/models.json. Units are centimetres.
import Delaunator from 'delaunator';
import fs from 'node:fs';

const H = 1.25; // mesh spacing

const MODELS = {
  oversize: { name: 'Kaos oversize', size: 'L', W: 60, L: 73, nw: 9.5, nf: 9.5, nb: 2.4, sw: 27.5, drop: 4.6, arm: 24, capH: 9, bicep: 46, hem: 41, sl: 25, theta: 38 },
  regular: { name: 'Kaos reguler', size: 'L', W: 53, L: 71, nw: 9, nf: 9.5, nb: 2.2, sw: 23, drop: 4.2, arm: 22, capH: 13, bicep: 39, hem: 35, sl: 23, theta: 38 },
  long: { name: 'Kaos lengan panjang', size: 'L', W: 56, L: 72, nw: 9, nf: 9.5, nb: 2.2, sw: 24.5, drop: 4.3, arm: 23, capH: 12, bicep: 42, hem: 24, sl: 60, theta: 34 },
};

const bez = (a, b, c, d, n = 60) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, s = 1 - t;
  return [0, 1].map(k => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]);
});
const plen = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
function resample(p, n) {
  const L = plen(p), out = [p[0]]; let acc = 0, i = 1;
  for (let k = 1; k < n; k++) {
    const t = L * k / n;
    for (;;) {
      const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      if (acc + d >= t) { const u = (t - acc) / d; out.push([p[i - 1][0] + u * (p[i][0] - p[i - 1][0]), p[i - 1][1] + u * (p[i][1] - p[i - 1][1])]); break; }
      acc += d; i++;
    }
  }
  out.push(p[p.length - 1]); return out;
}
const mir = p => p.map(([x, y]) => [-x, y]).reverse();

function pieces(m) {
  const w = m.W / 2, tip = [m.sw, m.L - m.drop], ua = [w, m.L - m.drop - m.arm];
  const armhole = bez(ua, [w - (w - m.sw) * .9 - .5, ua[1] + 1.2], [m.sw - 1.8, ua[1] + m.arm * .38], tip);
  const body = depth => {
    const np = [m.nw, m.L], half = bez(np, [m.nw - .6, m.L - depth * .62], [m.nw * .62, m.L - depth], [0, m.L - depth]);
    return {
      hem: [[-w, 0], [w, 0]], pSide: [[w, 0], ua], pArm: armhole, pSh: [tip, np],
      neck: [...half, ...mir(half).slice(1)],
      nSh: [[-np[0], np[1]], [-tip[0], tip[1]]], nArm: mir(armhole), nSide: [[-ua[0], ua[1]], [-w, 0]],
    };
  };
  const b = m.bicep / 2, hw = m.hem / 2, base = m.sl - m.capH;
  const cap = bez([b, base], [b * .62, base + .6], [b * .5, m.sl], [0, m.sl]);
  const sleeve = { hem: [[-hw, 0], [hw, 0]], pUn: [[hw, 0], [b, base]], pCap: cap, nCap: mir(cap), nUn: [[-b, base], [-hw, 0]] };
  const front = body(m.nf), back = body(m.nb);
  const rib = e => { const l = plen(e) * .9 / 2, t = l * .93, h = 2.4; return { bottom: [[-l, 0], [l, 0]], pEnd: [[l, 0], [t, h]], top: [[t, h], [-t, h]], nEnd: [[-t, h], [-l, 0]] }; };
  return { front, back, sleeveL: sleeve, sleeveR: sleeve, ribF: rib(front.neck), ribB: rib(back.neck) };
}

const SEAMS = [
  ['front', 'pSide', 'back', 'nSide'], ['front', 'nSide', 'back', 'pSide'],
  ['front', 'pSh', 'back', 'nSh'], ['front', 'nSh', 'back', 'pSh'],
  ['front', 'pArm', 'sleeveL', 'nCap'], ['back', 'nArm', 'sleeveL', 'pCap'],
  ['front', 'nArm', 'sleeveR', 'pCap'], ['back', 'pArm', 'sleeveR', 'nCap'],
  ['sleeveL', 'pUn', 'sleeveL', 'nUn'], ['sleeveR', 'pUn', 'sleeveR', 'nUn'],
  ['front', 'neck', 'ribF', 'bottom'], ['back', 'neck', 'ribB', 'bottom'],
  ['ribF', 'pEnd', 'ribB', 'nEnd'], ['ribF', 'nEnd', 'ribB', 'pEnd'],
];

function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(poly, x, y) {
  let m = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return m;
}

// Mannequin as a signed distance field.
function makeBody(theta) {
  const th = theta * Math.PI / 180, prof = [[60, 17.5, 11.5], [88, 17.5, 11.8], [104, 14.6, 10.3], [122, 16.4, 11.6], [134, 16.2, 10.4], [142, 13, 7.5], [150, 6, 5.5]];
  const at = y => { let i = 0; while (i < prof.length - 2 && y > prof[i + 1][0]) i++; const [a, b] = [prof[i], prof[i + 1]]; let t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); t = t * t * (3 - 2 * t); return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; };
  const cone = (x, y, z, A, ra, B, rb) => { const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], q = [x - A[0], y - A[1], z - A[2]]; const t = Math.max(0, Math.min(1, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return Math.hypot(q[0] - t * d[0], q[1] - t * d[1], q[2] - t * d[2]) - (ra + t * (rb - ra)); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  const S = [17, 139, -.5], E = [17 + 62 * Math.sin(th), 139 - 62 * Math.cos(th), 1.5];
  return { S, th, sdf(x, y, z) {
    const ax = Math.abs(x), [a, b] = at(y), r = Math.hypot(ax / a, z / b);
    const g = Math.hypot(ax / a / a, z / b / b) || 1e-6;
    let d = y > 150 ? 1e3 : r * (r - 1) / g;
    if (r < .05) d = -Math.min(a, b);
    d = smin(d, cone(ax, y, z, [3, 143.5, -1], 5.5, S, 5.6), 3);
    d = smin(d, cone(ax, y, z, [0, 140, -.5], 5.6, [0, 160, 1], 5.2), 3);
    return smin(d, cone(ax, y, z, S, 5.4, E, 3.3), 2);
  } };
}

function bake(key, m) {
  const P = pieces(m), names = Object.keys(P), n = {};
  const cnt = (p, e) => Math.max(2, Math.round(plen(P[p][e]) / H));
  for (const [a, ea, b, eb] of SEAMS) n[a + ea] = n[b + eb] = Math.max(2, Math.round((plen(P[a][ea]) + plen(P[b][eb])) / 2 / H));
  const V = [], T = [], edgeIdx = {}, info = {};
  for (const nm of names) {
    const start = V.length, poly = [];
    for (const [e, pl] of Object.entries(P[nm])) {
      const r = resample(pl, n[nm + e] || cnt(nm, e)); edgeIdx[nm + e] = [poly.length, r.length];
      poly.push(...r.slice(0, -1));
    }
    for (const e of Object.keys(P[nm])) { const [s, c] = edgeIdx[nm + e]; edgeIdx[nm + e] = Array.from({ length: c }, (_, i) => start + (s + i) % poly.length); }
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pts = [...poly]; let row = 0;
    for (let y = y0 + H * .5; y < y1; y += H * .866, row++) for (let x = x0 + (row % 2) * H / 2; x < x1; x += H) if (inside(poly, x, y) && segDist(poly, x, y) > H * .6) pts.push([x, y]);
    const t0 = T.length, del = new Delaunator(pts.flat());
    for (let i = 0; i < del.triangles.length; i += 3) {
      let [a, b, c] = del.triangles.slice(i, i + 3); const A = pts[a], B = pts[b], C = pts[c];
      const cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3;
      const ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (!inside(poly, cx, cy) || Math.abs(ar) < .01) continue;
      if (ar < 0) [b, c] = [c, b];
      T.push([start + a, start + b, start + c]);
    }
    for (const p of pts) V.push({ p: nm, u: p[0], v: p[1] });
    info[nm] = { v0: start, vn: pts.length, t0: t0, tn: T.length - t0, outline: poly, box: [x0, y0, x1, y1] };
  }
  const N = V.length, X = new Float64Array(N * 3), Q = new Float64Array(N * 3);
  const body = makeBody(m.theta), { S, th } = body, shY = 148.5;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
  V.forEach((v, i) => {
    let x, y, z; const { u, v: w } = v;
    if (v.p === 'front' || v.p === 'back') {
      const s = v.p === 'front' ? 1 : -1, k = u / (m.W / 2);
      x = s * u * .92; z = s * (5 + 12 * Math.sqrt(Math.max(0, 1 - k * k * .92))); y = w - m.L + shY;
      if (w > m.L - 20) z *= 1 - .25 * (w - m.L + 20) / 20;
    } else if (v.p.startsWith('rib')) {
      const s = v.p === 'ribF' ? 1 : -1, hb = info[v.p].box[2], a = u / hb * Math.PI / 2;
      x = s * Math.sin(a) * 9; z = s * Math.cos(a) * 9; y = shY + 1 + w - (s > 0 ? 5 * Math.cos(a) : 0);
    } else {
      const s = v.p === 'sleeveL' ? 1 : -1, along = m.sl - w; // distance from cap top
      const r = 9 - (m.sl > 40 ? along * .05 : 0), a = u / (m.bicep / 2) * Math.PI * .95;
      // a = 0 faces up and outward, perpendicular to the arm axis
      const dx = Math.sin(th), dy = -Math.cos(th), nx = Math.cos(th), ny = Math.sin(th);
      const back = s > 0 ? Math.sin(a) : -Math.sin(a);
      const off = m.sw - 20;
      const lx = S[0] + off * .8 + dx * (along - 1) + nx * Math.cos(a) * r;
      x = s * lx; y = S[1] - off * .4 + dy * (along - 1) + ny * Math.cos(a) * r; z = S[2] - back * r;
    }
    X.set([x + rnd() * .15, y + rnd() * .15, z + rnd() * .15], i * 3);
  });
  Q.set(X);
  const rest = (a, b) => Math.hypot(V[a].u - V[b].u, V[a].v - V[b].v);
  const stretch = [], bend = [], em = new Map();
  for (const t of T) for (let k = 0; k < 3; k++) {
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], id = a < b ? a * N + b : b * N + a;
    if (em.has(id)) bend.push([em.get(id), c, rest(em.get(id), c)]); else { em.set(id, c); stretch.push([a, b, rest(a, b)]); }
  }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((rnd() + .5) * (i + 1)) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } };
  shuffle(stretch); shuffle(bend);
  const uf = Array.from({ length: N }, (_, i) => i), find = i => uf[i] === i ? i : (uf[i] = find(uf[i]));
  const seams = [];
  for (const [a, ea, b, eb] of SEAMS) { const A = edgeIdx[a + ea], B = [...edgeIdx[b + eb]].reverse(); A.forEach((x, i) => { if (x !== B[i]) { seams.push([x, B[i]]); uf[find(x)] = find(B[i]); } }); }
  let rep = Int32Array.from({ length: N }, (_, i) => i);
  const groups = Int32Array.from({ length: N }, (_, i) => find(i));

  const dist = (a, b, l, k) => {
    a = rep[a] * 3; b = rep[b] * 3; if (a === b) return;
    const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz) || 1e-9, f = k * .5 * (d - l) / d;
    X[a] += dx * f; X[a + 1] += dy * f; X[a + 2] += dz * f; X[b] -= dx * f; X[b + 1] -= dy * f; X[b + 2] -= dz * f;
  };
  const selfCollide = thick => {
    const cell = thick, grid = new Map(), k3 = (x, y, z) => (x + 500) * 1e6 + (y + 500) * 1e3 + (z + 500);
    const act = []; for (let i = 0; i < N; i++) if (rep[i] === i) act.push(i);
    for (const i of act) { const k = k3(Math.floor(X[i * 3] / cell), Math.floor(X[i * 3 + 1] / cell), Math.floor(X[i * 3 + 2] / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    for (const i of act) {
      const cx = Math.floor(X[i * 3] / cell), cy = Math.floor(X[i * 3 + 1] / cell), cz = Math.floor(X[i * 3 + 2] / cell);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of grid.get(k3(cx + a, cy + b, cz + c)) || []) {
        if (j <= i) continue;
        if (V[i].p === V[j].p ? rest(i, j) < thick * 2.2 : seamNear[i] && seamNear[j]) continue;
        const A = i * 3, B = j * 3, dx = X[B] - X[A], dy = X[B + 1] - X[A + 1], dz = X[B + 2] - X[A + 2], d = Math.hypot(dx, dy, dz);
        if (d >= thick || d < 1e-6) continue;
        const f = .25 * (thick - d) / d; X[A] -= dx * f; X[A + 1] -= dy * f; X[A + 2] -= dz * f; X[B] += dx * f; X[B + 1] += dy * f; X[B + 2] += dz * f;
      }
    }
  };
  const seamNear = new Uint8Array(N);
  for (const [a, b] of seams) { seamNear[a] = seamNear[b] = 1; }
  for (let r = 0; r < 2; r++) { const c = seamNear.slice(); for (const [a, b] of stretch) { if (c[a]) seamNear[b] = 1; if (c[b]) seamNear[a] = 1; } }

  const step = (g, damp, iters, sk, bk, self) => {
    for (let i = 0; i < N; i++) if (rep[i] === i) for (let k = 0; k < 3; k++) {
      const o = i * 3 + k; let vel = (X[o] - Q[o]) * damp; vel = Math.max(-1, Math.min(1, vel)); Q[o] = X[o]; X[o] += vel - (k === 1 ? g : 0);
    }
    for (let it = 0; it < iters; it++) {
      for (const [a, b, l] of stretch) dist(a, b, l, 1);
      for (const [a, b, l] of bend) dist(a, b, l, bk);
      if (sk) for (const [a, b] of seams) dist(a, b, 0, sk);
    }
    if (self) selfCollide(.9);
    for (let i = 0; i < N; i++) if (rep[i] === i) {
      const o = i * 3, x = X[o], y = X[o + 1], z = X[o + 2], d = body.sdf(x, y, z) - .35;
      if (d >= 0) continue;
      const e = .05, gx = body.sdf(x + e, y, z) - body.sdf(x - e, y, z), gy = body.sdf(x, y + e, z) - body.sdf(x, y - e, z), gz = body.sdf(x, y, z + e) - body.sdf(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1;
      const mv = Math.min(-d, 1); X[o] += gx / gl * mv; X[o + 1] += gy / gl * mv; X[o + 2] += gz / gl * mv;
      for (let k = 0; k < 3; k++) Q[o + k] += (X[o + k] - Q[o + k]) * .6;
    }
  };
  const gap = () => Math.max(...seams.map(([a, b]) => Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2])));
  for (let s = 0; s < 260; s++) step(.004, .85, 6, .05 + .6 * s / 260, .05, false);
  console.log(key, 'verts', N, 'tris', T.length, 'seam gap', gap().toFixed(2));
  // Weld
  const acc = new Map();
  for (let i = 0; i < N; i++) { const g = groups[i]; const a = acc.get(g) || [0, 0, 0, 0]; a[0] += X[i * 3]; a[1] += X[i * 3 + 1]; a[2] += X[i * 3 + 2]; a[3]++; acc.set(g, a); }
  for (const [g, a] of acc) { for (let k = 0; k < 3; k++) X[g * 3 + k] = Q[g * 3 + k] = a[k] / a[3]; }
  rep = groups;
  for (let s = 0; s < 520; s++) step(.02, .965, 9, 0, .06, s > 60 && s % 2 === 0);
  for (let s = 0; s < 160; s++) step(.02, .8, 10, 0, .06, true);
  for (let i = 0; i < N; i++) if (rep[i] !== i) for (let k = 0; k < 3; k++) X[i * 3 + k] = X[rep[i] * 3 + k];
  let st = 0, ns = 0, bad = 0; for (const [a, b, l] of stretch) { const r = Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]) / l; st += Math.abs(r - 1); ns++; if (r > 1.25) bad++; }
  const ys = []; for (let i = 0; i < N; i++) ys.push(X[i * 3 + 1]);
  console.log('  mean strain', (st / ns).toFixed(3), 'overstretched', bad, 'y', Math.min(...ys).toFixed(1), Math.max(...ys).toFixed(1));
  const r2 = x => Math.round(x * 100) / 100, pos = new Int16Array(N * 3), uv = new Int16Array(N * 2), idx = new Uint16Array(T.flat()), weld = new Uint16Array(groups);
  const cy = 112; for (let i = 0; i < N; i++) { pos[i * 3] = X[i * 3] * 200; pos[i * 3 + 1] = (X[i * 3 + 1] - cy) * 200; pos[i * 3 + 2] = X[i * 3 + 2] * 200; uv[i * 2] = V[i].u * 200; uv[i * 2 + 1] = V[i].v * 200; }
  const b64 = a => Buffer.from(a.buffer).toString('base64');
  for (const i of Object.values(info)) { i.outline = i.outline.map(p => p.map(r2)); i.box = i.box.map(r2); }
  return { name: m.name, size: m.size, W: m.W, L: m.L, sl: m.sl, hem: m.hem, pieces: info, pos: b64(pos), uv: b64(uv), idx: b64(idx), weld: b64(weld) };
}
const out = {};
for (const [k, m] of Object.entries(MODELS)) out[k] = bake(k, m);
fs.writeFileSync('src/models.json', JSON.stringify(out));
console.log((fs.statSync('src/models.json').size / 1024 | 0) + ' KB');
