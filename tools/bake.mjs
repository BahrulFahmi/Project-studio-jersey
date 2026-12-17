// Sews flat pattern pieces onto a mannequin with a position-based cloth solver
// and writes the draped meshes to client/src/engine/models. Units are centimetres.
import Delaunator from 'delaunator';
import fs from 'node:fs';
import { loadGlb } from './glb.mjs';

const H = 1.25; // mesh spacing

// theta is the arm angle from the body in the finished drape; with from, the pieces are sewn with the arms at that angle and then lowered.
// fill and limb make the mannequin fuller; collar is the height of a standing collar in cm.
// cut gives the body pieces' armhole, shoulder and neckline as half curves in cm (front and back), read from a pattern template.
// glb takes the shape of the pieces named in map from a garment model (tools/shapes, not in git): each pattern piece is laid over
// the matching piece of that model through its UV, then held there while collars and ribs are sewn on. split cuts a piece in two
// halves when the model has it in two (a jacket front, a back with a centre seam); meshes picks the outside layer of the cloth.
const MODELS = {
  // Short sleeve: drafted from the workshop's own CorelDRAW pattern, size M, front with V neck, then fitted to Kalzasport's
  // Reguler Fit size M (chest 104, length 71, short sleeve 24, long sleeve 58).
  // oNeck: the O-neck front half from a T-shirt UV template, from the neck point to the centre: 8 cm deep, width kept at nw.
  pendek: { name: 'Lengan pendek', W: 60.55, L: 75, nw: 9.49, nf: 12.53, nb: 2.07, sw: 25.34, drop: 4.87, arm: 25.53, capH: 9.71, bicep: 54.92, hem: 44.99, sl: 28, theta: 38, own: true, fit: { W: 52, L: 71, sl: 24 },
    oNeck: [[9.49, 75], [9.17, 74.71], [8.86, 74.07], [8.22, 72.81], [7.59, 71.71], [6.96, 70.81], [6.33, 70.02], [5.69, 69.4], [5.06, 68.82], [4.43, 68.39], [3.8, 68.01], [3.16, 67.71], [2.53, 67.47], [1.9, 67.27], [1.27, 67.17], [0.63, 67.09], [0, 67.03]],
    glb: { file: 'tools/shapes/tshirt.glb', map: ['front', 'back', 'sleeveL', 'sleeveR'], split: ['back'], band: true } },
  basket: { name: 'Jersey Basket', W: 55, L: 77, nw: 9.5, nf: 14, nb: 4.5, sw: 17, drop: 2.8, arm: 28, sl: 1.9, theta: 32, from: 32, sleeveless: true,
    // Outline from a basketball jersey UV template (scoop front neck, high back neck, wide armholes): tools/shapes/basket.json.
    cut: 'tools/shapes/basket.json' },
  panjang: { name: 'Lengan panjang', W: 60.55, L: 75, nw: 9.49, nf: 12.53, nb: 2.07, sw: 25.34, drop: 4.87, arm: 25.53, capH: 9.71, bicep: 54.92, hem: 26, sl: 64, theta: 46, own: true, fit: { W: 52, L: 71, sl: 58 } },
  // Jacket: long sleeve body with a standing collar, a full-length zip, a rib waistband and rib cuffs.
  jaket: { name: 'Jaket', W: 60.55, L: 72, nw: 9.49, nf: 12.53, nb: 2.07, sw: 25.34, drop: 4.87, arm: 25.53, capH: 9.71, bicep: 54.92, hem: 27, sl: 57, theta: 46, own: true, jacket: true, collar: 6,
    glb: { file: 'tools/shapes/varsity_jacket.glb', meshes: [0], map: ['front', 'back', 'sleeveL', 'sleeveR', 'waist', 'cuffL', 'cuffR'], split: ['front'] } },
  // Full-zip raglan hoodie, after a hoodie UV template: raglan sleeves up to the neck, a two-piece hood, rib waistband and cuffs.
  // arm is the armhole depth below the back neck point, rag the distance from the neck to the shoulder joint along the arm.
  hoodie: { name: 'Hoodie', W: 60.55, L: 64, nw: 10, arm: 23, fdrop: 4, nf: 9, hoodH: 1.12, nb: 2, st: 3.4, sl: 66, rag: 11, bicep: 44, hem: 24, theta: 46, from: 46,
    sw: 20, fill: 1.06, limb: 1.12, head: true, hoodie: true, jacket: true },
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

const mirPiece = p => Object.fromEntries(Object.entries(p).reverse().map(([k, e]) => [k, mir(e)]));
const split = (p, ls) => { // cuts a polyline into parts of the given lengths (the last part takes the rest)
  const r = resample(p, 400), out = []; let i = 0;
  for (const l of ls.slice(0, -1)) { const part = [r[i]]; let acc = 0; while (i < r.length - 1 && acc + Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]) <= l) { acc += Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]); part.push(r[++i]); } out.push(part); }
  out.push(r.slice(i)); return out;
};
function hoodiePieces(m) {
  const w = m.W / 2, L = m.L, ua = [w, L - m.arm], fNp = [m.nw, L - m.fdrop], bNp = [m.nw - .8, L];
  const rag = np => bez(ua, [ua[0] - 4.5, ua[1] + 1.2], [np[0] + 6, np[1] - 8], np);
  const fRag = rag(fNp), bRag = rag(bNp);
  const fNeck = bez(fNp, [fNp[0] - .3, fNp[1] - 4], [fNp[0] * .55, L - m.nf], [0, L - m.nf]), bNeck = bez(bNp, [bNp[0] - 1, bNp[1] - 1.3], [bNp[0] * .5, L - m.nb], [0, L - m.nb]);
  const side = [[w, 0], ua], nSide = [[-w, ua[1]], [-w, 0]];
  const front = { hemN: [[-w, 0], [0, 0]], hemP: [[0, 0], [w, 0]], pSide: side, pRag: fRag, neckP: fNeck, neckN: mir(fNeck), nRag: mir(fRag), nSide };
  const back = { hem: [[-w, 0], [w, 0]], pSide: side, pRag: bRag, neckP: bNeck, neckN: mir(bNeck), nRag: mir(bRag), nSide };
  // Raglan sleeve: the back edge on +x, the front edge on -x, each as long as the body edge it is sewn to; the top joins the hood.
  const b = m.bicep / 2, hw = m.hem / 2, base = m.sl - 21;
  const edge = (sx, len) => { let lo = base + 2, hi = base + 40, e; for (let k = 0; k < 40; k++) { const y = (lo + hi) / 2, t = [sx * m.st, y]; e = bez([sx * b, base], [sx * (b - 4.5), base + 1.2], [sx * (m.st + 6), y - 8], t); if (plen(e) < len) lo = y; else hi = y; } return e; };
  const eB = edge(1, plen(bRag)), eF = edge(-1, plen(fRag)), BT = eB[eB.length - 1], FT = eF[eF.length - 1];
  m.sl = Math.max(BT[1], FT[1]);
  const sleeveL = { hem: [[-hw, 0], [hw, 0]], pUn: [[hw, 0], [b, base]], pRag: eB, top: [BT, FT], nRag: [...eF].reverse(), nUn: [[-b, base], [-hw, 0]] };
  // Hood side from the template, face edge at x = 0 and the neck edge along the bottom, widened so the neck edge fits the neckline
  // and made hoodH times taller, so the face edge reaches from the lowered front neck to the forehead.
  const parts = [plen(fNeck), Math.hypot(BT[0] - FT[0], BT[1] - FT[1]), plen(bNeck)], ln = parts.reduce((a, c) => a + c);
  const neck0 = bez([0, 0], [9, 1.2], [19, 5.5], [27.8, 12.1]), k = ln / plen(neck0), sc = p => p.map(([x, y]) => [x * k, y * m.hoodH]);
  const [hF, hS, hB] = split(sc(neck0), parts);
  const hoodL = { hF, hS, hB, crown: sc(bez([27.8, 12.1], [26.5, 27], [14, 36.5], [0, 34.4])), face: [[0, 34.4], [0, 0]] };
  const f2 = w * .9, T = f2 * 2, H = 6.5, c = hw * .88, C = 7;
  return { front, back, sleeveL, sleeveR: mirPiece(sleeveL), hoodL, hoodR: mirPiece(hoodL),
    waist: { bottom: [[-T, 0], [T, 0]], pEnd: [[T, 0], [T, H]], tR: [[T, H], [f2, H]], tB: [[f2, H], [-f2, H]], tL: [[-f2, H], [-T, H]], nEnd: [[-T, H], [-T, 0]] },
    cuffL: { bottom: [[-c, 0], [c, 0]], pUn: [[c, 0], [c, C]], top: [[c, C], [-c, C]], nUn: [[-c, C], [-c, 0]] },
    cuffR: { bottom: [[-c, 0], [c, 0]], pUn: [[c, 0], [c, C]], top: [[c, C], [-c, C]], nUn: [[-c, C], [-c, 0]] } };
}
const HOODIE = [
  ['front', 'pSide', 'back', 'nSide'], ['front', 'nSide', 'back', 'pSide'],
  ['front', 'pRag', 'sleeveL', 'nRag'], ['back', 'nRag', 'sleeveL', 'pRag'], ['front', 'nRag', 'sleeveR', 'nRag'], ['back', 'pRag', 'sleeveR', 'pRag'],
  ['sleeveL', 'pUn', 'sleeveL', 'nUn'], ['sleeveR', 'pUn', 'sleeveR', 'nUn'],
  ['hoodL', 'hF', 'front', 'neckP'], ['hoodL', 'hS', 'sleeveL', 'top'], ['hoodL', 'hB', 'back', 'neckN'],
  ['hoodR', 'hF', 'front', 'neckN'], ['hoodR', 'hS', 'sleeveR', 'top'], ['hoodR', 'hB', 'back', 'neckP'], ['hoodL', 'crown', 'hoodR', 'crown'],
];

function pieces(m, neck) {
  if (m.hoodie) return hoodiePieces(m);
  const w = m.W / 2, tip = [m.sw, m.L - m.drop], ua = [w, m.L - m.drop - m.arm];
  const armhole = bez(ua, [w - (w - m.sw) * .9 - .5, ua[1] + 1.2], [m.sw - 1.8, ua[1] + m.arm * .38], tip);
  // Curves read from the workshop file, in cm from the hem centre (body) and sleeve hem centre.
  const ownArm = [[30.27, 44.6], ...bez([29.37, 44.6], [21.37, 47.93], [24.16, 60.45], [25.34, 70.13])];
  const frontNeck = { v: bez([9.49, 75], [9.27, 73.89], [7.59, 66.72], [0, 62.47]), o: bez([9.49, 75], [9.3, 70.5], [5.6, 65.6], [0, 65.6]), polo: bez([9.49, 75], [9.2, 71.4], [5.5, 67.6], [0, 67.6]) };
  frontNeck.stand = frontNeck.polo;
  const ownNeck = v => v ? (neck === 'o' && m.oNeck) || frontNeck[neck] :[...bez([9.49, 75], [9.0, 73.31], [6.18, 72.98], [4.17, 72.93]), [0, 72.93]];
  const ownCap = h => [...bez([27.46, 18.29 + h], [21.25, 20.01 + h], [17.65, 19.82 + h], [12.2, 24.41 + h]), ...bez([12.2, 24.41 + h], [9.03, 27.37 + h], [4.38, 28.03 + h], [0, 28 + h]).slice(1)];
  const cut = m.cut && JSON.parse(fs.readFileSync(m.cut));
  const body = (depth, part) => {
    if (cut) {
      const c = cut[part], np = c.neck[0], ua = c.arm[0];
      const half = part === 'front' && neck === 'v' ? bez(np, [np[0] * .92, m.L - 5], [np[0] * .45, m.L - 11], [0, m.L - 17]) : c.neck;
      return { hem: [[-w, 0], [w, 0]], pSide: [[w, 0], ua], pArm: c.arm, pSh: c.sh, neck: [...half, ...mir(half).slice(1)], nSh: mir(c.sh), nArm: mir(c.arm), nSide: [[-ua[0], ua[1]], [-w, 0]] };
    }
    const np = [m.nw, m.L], half = m.own ? ownNeck(depth > 8) : neck === 'v' && depth > 8 ? bez(np, [8.6, m.L - 5], [4.2, m.L - 10.5], [0, m.L - 15.5]) : bez(np, [m.nw - .6, m.L - depth * .62], [m.nw * .62, m.L - depth], [0, m.L - depth]);
    return {
      hem: [[-w, 0], [w, 0]], pSide: [[w, 0], ua], pArm: m.own ? ownArm : armhole, pSh: [tip, np],
      neck: [...half, ...mir(half).slice(1)],
      nSh: [[-np[0], np[1]], [-tip[0], tip[1]]], nArm: mir(m.own ? ownArm : armhole), nSide: [[-ua[0], ua[1]], [-w, 0]],
    };
  };
  const front = body(m.nf, 'front'), back = body(m.nb, 'back');
  if (m.sleeveless) { m.bicep = (plen(front.pArm) + plen(back.pArm)) * .93; m.hem = m.bicep * .94; m.capH = 0; }
  const b = m.bicep / 2, hw = m.hem / 2, base = m.sl - m.capH;
  const cap = m.own ? ownCap(m.sl - 28) : m.sleeveless ? [[b, m.sl], [0, m.sl]] : bez([b, base], [b * .62, base + .6], [b * .5, m.sl], [0, m.sl]);
  const sleeve = { hem: [[-hw, 0], [hw, 0]], pUn: [[hw, 0], [b, base]], pCap: cap, nCap: mir(cap), nUn: [[-b, base], [-hw, 0]] };
  // fit resizes the drafted pieces to finished measurements (front width W, body length L, sleeve length sl), keeping their curves:
  // the body by width and length, the sleeve cap like the armhole it is sewn to, the sleeve below the cap to the new length.
  if (m.fit) {
    const kx = m.fit.W / m.W, ky = m.fit.L / m.L, nb = m.fit.sl - (m.sl - base) * ky;
    for (const p of [front, back]) for (const e in p) p[e] = p[e].map(([x, y]) => [x * kx, y * ky]);
    for (const e in sleeve) sleeve[e] = sleeve[e].map(([x, y]) => [x * kx, y <= base ? y * nb / base : nb + (y - base) * ky]);
    m.girth = kx / ky; m.W = m.fit.W; m.L = m.fit.L; m.sl = m.fit.sl; m.bicep *= kx; m.hem *= kx; m.sw *= kx; m.fit = null;
  }
  const rib = e => { const l = plen(e) * .9 / 2, t = l * .93, h = 2.4; return { bottom: [[-l, 0], [l, 0]], pEnd: [[l, 0], [t, h]], top: [[t, h], [-t, h]], nEnd: [[-t, h], [-l, 0]] }; };
  const out = { front, back, sleeveL: sleeve, sleeveR: sleeve };
  if (neck === 'o' || neck === 'v') return { ...out, ribF: rib(front.neck), ribB: rib(back.neck) };
  // Standing collar, one strip that opens at the front centre; polo adds a fold-over leaf on its top edge.
  const i = front.neck.findIndex(p => Math.abs(p[0]) < 1e-9), { neck: nk, ...rest } = front;
  out.front = { hem: rest.hem, pSide: rest.pSide, pArm: rest.pArm, pSh: rest.pSh, neckP: nk.slice(0, i + 1), neckN: nk.slice(i), nSh: rest.nSh, nArm: rest.nArm, nSide: rest.nSide };
  const f = plen(nk) / 2 * .97, b2 = plen(back.neck) / 2 * .97, sw = f + b2, h = neck === "polo" ? 2.9 : m.collar || 3.8, t = sw * .94;
  out.stand = { bL: [[-sw, 0], [-b2, 0]], bB: [[-b2, 0], [b2, 0]], bR: [[b2, 0], [sw, 0]], pEnd: [[sw, 0], [t, h]], top: [[t, h], [-t, h]], nEnd: [[-t, h], [-sw, 0]] };
  if (m.jacket) {
    const { hem, ...fr } = out.front; out.front = { hemN: [[-w, 0], [0, 0]], hemP: [[0, 0], [w, 0]], ...fr };
    const f2 = w * .9, b3 = w * .9, T = f2 + b3, H = 6.5, c = hw * .88, C = 7;
    out.waist = { bottom: [[-T, 0], [T, 0]], pEnd: [[T, 0], [T, H]], tR: [[T, H], [b3, H]], tB: [[b3, H], [-b3, H]], tL: [[-b3, H], [-T, H]], nEnd: [[-T, H], [-T, 0]] };
    out.cuffL = out.cuffR = { bottom: [[-c, 0], [c, 0]], pUn: [[c, 0], [c, C]], top: [[c, C], [-c, C]], nUn: [[-c, C], [-c, 0]] };
  }
  if (neck === 'polo') out.leaf = { low: [[-t * 1.17 - 1.6, -.6], [-t * .7, 0], [t * .7, 0], [t * 1.17 + 1.6, -.6]], pEnd: [[t * 1.17 + 1.6, -.6], [t, 6.6]], top: [[t, 6.6], [-t, 6.6]], nEnd: [[-t, 6.6], [-t * 1.17 - 1.6, -.6]] };
  return out;
}

const SEAMS = [
  ['front', 'pSide', 'back', 'nSide'], ['front', 'nSide', 'back', 'pSide'],
  ['front', 'pSh', 'back', 'nSh'], ['front', 'nSh', 'back', 'pSh'],
  ['front', 'pArm', 'sleeveL', 'nCap'], ['back', 'nArm', 'sleeveL', 'pCap'],
  ['front', 'nArm', 'sleeveR', 'pCap'], ['back', 'pArm', 'sleeveR', 'nCap'],
  ['sleeveL', 'pUn', 'sleeveL', 'nUn'], ['sleeveR', 'pUn', 'sleeveR', 'nUn'],
];

const NECK = {
  rib: [['front', 'neck', 'ribF', 'bottom'], ['back', 'neck', 'ribB', 'bottom'], ['ribF', 'pEnd', 'ribB', 'nEnd'], ['ribF', 'nEnd', 'ribB', 'pEnd']],
  stand: [['front', 'neckN', 'stand', 'bR'], ['front', 'neckP', 'stand', 'bL'], ['back', 'neck', 'stand', 'bB'], ['stand', 'pEnd', 'stand', 'nEnd']],
};
const JACKET = [['front', 'hemN', 'waist', 'tR'], ['front', 'hemP', 'waist', 'tL'], ['back', 'hem', 'waist', 'tB'], ['waist', 'pEnd', 'waist', 'nEnd'], ['sleeveL', 'hem', 'cuffL', 'top'], ['sleeveR', 'hem', 'cuffR', 'top'], ['cuffL', 'pUn', 'cuffL', 'nUn'], ['cuffR', 'pUn', 'cuffR', 'nUn']];
const seamsOf = (neck, m) => m.hoodie ? [...JACKET, ...HOODIE] : [...(m.jacket ? JACKET : []), ...SEAMS, ...(neck === 'o' || neck === 'v' ? NECK.rib : NECK.stand), ...(neck === 'polo' ? [['leaf', 'top', 'stand', 'top', true]] : [])];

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
// fill widens the torso and the upper arm, so a looser garment such as the jacket is filled out like on a ghost mannequin.
function makeBody(theta, fill = 1, limb = 1, head = false) {
  const th = theta * Math.PI / 180, prof = [[60, 17.5, 11.5], [88, 17.5, 11.8], [104, 14.6, 10.3], [122, 16.4, 11.6], [134, 16.2, 10.4], [142, 13, 7.5], [150, 6, 5.5]].map(([y, a, b]) => y < 145 ? [y, a * fill, b * fill] : [y, a, b]);
  const at = y => { let i = 0; while (i < prof.length - 2 && y > prof[i + 1][0]) i++; const [a, b] = [prof[i], prof[i + 1]]; let t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); t = t * t * (3 - 2 * t); return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; };
  const cone = (x, y, z, A, ra, B, rb) => { const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], q = [x - A[0], y - A[1], z - A[2]]; const t = Math.max(0, Math.min(1, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return Math.hypot(q[0] - t * d[0], q[1] - t * d[1], q[2] - t * d[2]) - (ra + t * (rb - ra)); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  const S = [17 * fill, 139, -.5], E = [0, 0, 1.5], aim = t => { E[0] = S[0] + 62 * Math.sin(t); E[1] = 139 - 62 * Math.cos(t); };
  aim(th);
  // aim moves the arm: the garment is sewn with the arms out, then they are lowered so the sleeves fall against the body.
  return { S, th, aim: deg => aim(deg * Math.PI / 180), sdf(x, y, z) {
    const ax = Math.abs(x), [a, b] = at(y), r = Math.hypot(ax / a, z / b);
    const g = Math.hypot(ax / a / a, z / b / b) || 1e-6;
    let d = y > 150 ? 1e3 : r * (r - 1) / g;
    if (r < .05) d = -Math.min(a, b);
    d = smin(d, cone(ax, y, z, [3, 143.5, -1], 5.5, S, 5.6 * limb), 3);
    d = smin(d, cone(ax, y, z, [0, 140, -.5], 5.6, [0, 160, 1], 5.2), 3);
    d = smin(d, cone(ax, y, z, S, 5.4 * limb, E, 3.3 + (limb - 1)), 2);
    if (head) { const p = [x / 8.8, (y - 167) / 11.5, (z - 1.5) / 10.2], k0 = Math.hypot(...p), k1 = Math.hypot(x / 77.4, (y - 167) / 132.3, (z - 1.5) / 104); d = Math.min(d, k0 * (k0 - 1) / (k1 || 1e-6));
      // the face, so the hood opening stays open
      const f = [x / 7.8, (y - 163) / 12.5, (z - 7) / 6.5], f0 = Math.hypot(...f), f1 = Math.hypot(x / 60.8, (y - 163) / 156.3, (z - 7) / 42.3); d = Math.min(d, f0 * (f0 - 1) / (f1 || 1e-6)); }
    return d;
  } };
}

function bake(key, m, neck) {
  const SEAMS = seamsOf(neck, m), P = pieces(m, neck), names = Object.keys(P), n = {};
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
  const from = m.from ?? m.theta, body = makeBody(from, m.fill, m.limb, m.head), { S, th } = body, shY = 148.5;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
  V.forEach((v, i) => {
    let x, y, z; const { u, v: w } = v;
    if (v.p === 'front' || v.p === 'back') {
      const s = v.p === 'front' ? 1 : -1, k = u / (m.W / 2);
      x = s * u * .92; z = s * (5 + 12 * Math.sqrt(Math.max(0, 1 - k * k * .92))); y = w - m.L + shY;
      if (w > m.L - 20) z *= 1 - .25 * (w - m.L + 20) / 20;
    } else if (v.p === 'stand' || v.p === 'leaf') {
      const hb = Math.max(...P.stand.bR.map(q => q[0])), hS = P.stand.top[0][1], k = v.p === 'leaf', a = u / hb * Math.PI * (k ? .86 : .99), drop = (1 - Math.cos(a)) / 2 * 5;
      const r = k ? 9.6 + (6.6 - w) * .75 : 9 - w * .15;
      x = -Math.sin(a) * r; z = -Math.cos(a) * r; y = shY + 1 + (k ? hS + .5 - (6.6 - w) * .6 : w) - drop;
    } else if (v.p === 'waist') {
      const T = P.waist.bottom[1][0], a = u / T * Math.PI * .99;
      x = -Math.sin(a) * 31; z = -Math.cos(a) * 19.5; y = shY - m.L + w - 6.5 - .3;
    } else if (v.p.startsWith('hood')) {
      // The hood starts wrapped around the head: its crown seam on the centre plane from the nape over the top to the forehead,
      // each point as far to its side, around a sphere, as it lies from the crown seam on the pattern.
      const s = v.p === 'hoodL' ? 1 : -1, cr = P.hoodL.crown, ax = Math.abs(u);
      let best = 1e9, at = 0, acc = 0;
      for (let k = 1; k < cr.length; k++) {
        const [x0, y0] = cr[k - 1], dx = cr[k][0] - x0, dy = cr[k][1] - y0, l = Math.hypot(dx, dy), t = Math.max(0, Math.min(1, ((ax - x0) * dx + (w - y0) * dy) / (l * l))), d = Math.hypot(ax - x0 - t * dx, w - y0 - t * dy);
        if (d < best) { best = d; at = acc + t * l; } acc += l;
      }
      const R = 12.2, span = acc / R, psi = (125 * Math.PI / 180) - at / acc * span, lat = Math.min(best / R, 1.75);
      x = s * Math.sin(lat) * R; y = 167 + Math.cos(lat) * R * Math.cos(psi); z = 1.5 - Math.cos(lat) * R * Math.sin(psi);
    } else if (v.p.startsWith('rib')) {
      const s = v.p === 'ribF' ? 1 : -1, hb = info[v.p].box[2], a = u / hb * Math.PI / 2;
      x = s * Math.sin(a) * 9; z = s * Math.cos(a) * 9; y = shY + 1 + w - (s > 0 ? 5 * Math.cos(a) : 0);
    } else {
      const cuff = v.p.startsWith('cuff'), s = v.p === 'sleeveL' || v.p === 'cuffL' ? 1 : -1, along = (cuff ? m.sl + 7 - w : m.sl - w) - (m.rag || 0); // distance from cap top
      const r = cuff ? 4.6 : (m.sleeveless ? m.bicep / 6 : 9) - (m.sl > 40 ? along * .05 : 0), a = u / (cuff ? P.cuffL.bottom[1][0] : m.bicep / 2) * Math.PI * .95;
      // a = 0 faces up and outward, perpendicular to the arm axis
      const dx = Math.sin(th), dy = -Math.cos(th), nx = Math.cos(th), ny = Math.sin(th);
      const back = s > 0 ? Math.sin(a) : -Math.sin(a);
      const off = m.sleeveless ? 0 : m.sw - 20;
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
  const seams = [], leafSeams = [], isLeaf = i => V[i].p === 'leaf'; let leafOn = !V.some(v => v.p === 'leaf');
  for (const [a, ea, b, eb, same] of SEAMS) { const A = edgeIdx[a + ea], B = same ? [...edgeIdx[b + eb]] : [...edgeIdx[b + eb]].reverse(); A.forEach((x, i) => { if (x !== B[i]) { if (a === 'leaf') { leafSeams.push([x, B[i]]); return; } seams.push([x, B[i]]); uf[find(x)] = find(B[i]); } }); }
  let rep = Int32Array.from({ length: N }, (_, i) => i);
  const fix = new Uint8Array(N); // held in place: the pieces that took their shape from a garment model
  const groups = Int32Array.from({ length: N }, (_, i) => find(i));

  const dist = (a, b, l, k) => {
    a = rep[a]; b = rep[b]; if (a === b) return;
    const wa = 1 - fix[a], wb = 1 - fix[b]; if (!wa && !wb) return; a *= 3; b *= 3;
    const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz) || 1e-9, f = k * (d - l) / d / (wa + wb);
    X[a] += dx * f * wa; X[a + 1] += dy * f * wa; X[a + 2] += dz * f * wa; X[b] -= dx * f * wb; X[b + 1] -= dy * f * wb; X[b + 2] -= dz * f * wb;
  };
  const selfCollide = thick => {
    const cell = thick, grid = new Map(), k3 = (x, y, z) => (x + 500) * 1e6 + (y + 500) * 1e3 + (z + 500);
    const act = []; for (let i = 0; i < N; i++) if (rep[i] === i && (leafOn || !isLeaf(i))) act.push(i);
    for (const i of act) { const k = k3(Math.floor(X[i * 3] / cell), Math.floor(X[i * 3 + 1] / cell), Math.floor(X[i * 3 + 2] / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    for (const i of act) {
      const cx = Math.floor(X[i * 3] / cell), cy = Math.floor(X[i * 3 + 1] / cell), cz = Math.floor(X[i * 3 + 2] / cell);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of grid.get(k3(cx + a, cy + b, cz + c)) || []) {
        if (j <= i || (V[i].p === 'leaf' && V[j].p === 'stand') || (V[i].p === 'stand' && V[j].p === 'leaf')) continue;
        if (V[i].p === V[j].p ? rest(i, j) < thick * 2.2 : seamNear[i] && seamNear[j]) continue;
        const A = i * 3, B = j * 3, dx = X[B] - X[A], dy = X[B + 1] - X[A + 1], dz = X[B + 2] - X[A + 2], d = Math.hypot(dx, dy, dz);
        if (d >= thick || d < 1e-6) continue;
        const wa = 1 - fix[i], wb = 1 - fix[j]; if (!wa && !wb) continue;
        const f = .5 * (thick - d) / d / (wa + wb); X[A] -= dx * f * wa; X[A + 1] -= dy * f * wa; X[A + 2] -= dz * f * wa; X[B] += dx * f * wb; X[B + 1] += dy * f * wb; X[B + 2] += dz * f * wb;
      }
    }
  };
  const seamNear = new Uint8Array(N);
  for (const [a, b] of seams) { seamNear[a] = seamNear[b] = 1; }
  for (let r = 0; r < 2; r++) { const c = seamNear.slice(); for (const [a, b] of stretch) { if (c[a]) seamNear[b] = 1; if (c[b]) seamNear[a] = 1; } }

  let grip = 0; // friction against the mannequin, switched on once the pieces are sewn
  // A hood's face edge stays out of the face opening: an ellipse in front view, 15 cm wide and 26 cm high.
  const faceEdge = m.hoodie ? [...edgeIdx.hoodLface, ...edgeIdx.hoodRface] : [];
  const openFace = () => { for (const v of faceEdge) { const i = rep[v] * 3, ex = X[i] / 7.5, ey = (X[i + 1] - 163) / 13, r = Math.hypot(ex, ey); if (X[i + 2] < 0 || r >= 1) continue; const k = 1 / Math.max(r, .05); if (r < .05) { X[i] = (V[v].p === 'hoodL' ? 1 : -1) * 7.5; continue; } X[i] *= k; X[i + 1] = 163 + (X[i + 1] - 163) * k; } };
  const step = (g, damp, iters, sk, bk, self) => {
    for (let i = 0; i < N; i++) if (rep[i] === i && !fix[i] && (leafOn || !isLeaf(i))) for (let k = 0; k < 3; k++) {
      const o = i * 3 + k; let vel = (X[o] - Q[o]) * damp; vel = Math.max(-1, Math.min(1, vel)); Q[o] = X[o]; X[o] += vel - (k === 1 ? g : 0);
    }
    for (let it = 0; it < iters; it++) {
      for (const [a, b, l] of stretch) if (leafOn || !isLeaf(a)) dist(a, b, l, 1);
      for (const [a, b, l] of bend) if (!isLeaf(a)) dist(a, b, l, bk); else if (leafOn) dist(a, b, l, .5);
      if (sk) for (const [a, b] of seams) dist(a, b, 0, sk);
    }
    if (self) selfCollide(.9);
    for (let i = 0; i < N; i++) if (rep[i] === i && !fix[i] && (leafOn || !isLeaf(i))) {
      const o = i * 3, x = X[o], y = X[o + 1], z = X[o + 2], d = body.sdf(x, y, z) - .35;
      if (d >= 0) continue;
      const e = .05, gx = body.sdf(x + e, y, z) - body.sdf(x - e, y, z), gy = body.sdf(x, y + e, z) - body.sdf(x, y - e, z), gz = body.sdf(x, y, z + e) - body.sdf(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1;
      const mv = Math.min(-d, 1); X[o] += gx / gl * mv; X[o + 1] += gy / gl * mv; X[o + 2] += gz / gl * mv;
      // Friction: cloth touching the mannequin keeps only the part of this step's movement that leaves the surface.
      if (grip) { const n = [gx / gl, gy / gl, gz / gl], dv = [0, 1, 2].map(k => X[o + k] - Q[o + k]), dn = dv[0] * n[0] + dv[1] * n[1] + dv[2] * n[2]; for (let k = 0; k < 3; k++) X[o + k] -= (dv[k] - dn * n[k]) * grip; }
      for (let k = 0; k < 3; k++) Q[o + k] += (X[o + k] - Q[o + k]) * .7;
    }
    if (faceEdge.length) openFace();
  };
  // Takes the shape of the mapped pieces from a garment model. Each piece (or half piece) is matched to one UV island of the model
  // and one of the eight ways to lay it over that island, whichever puts its vertices closest to where they were sewn.
  // Its vertices then take the 3D place of their UV point, slide on the model surface until the cloth is even, and are held there.
  const fromGlb = g => {
    const all = loadGlb(g.file, g.meshes), isl = all.filter((q, i, a) => q.area3 > a[0].area3 * .02), big = isl[0];
    // With band, the neck rib lies on the model's own neck band: its thin island highest on the body.
    const neckBand = g.band ? all.filter(q => (q.box[3] - q.box[1]) < (q.box[2] - q.box[0]) * .1).sort((a, b) => b.centre[1] - a.centre[1])[0] : null;
    const k = Math.sqrt(isl.reduce((t, q) => t + q.area3, 0) / isl.reduce((t, q) => t + q.area, 0));
    const body = ['front', 'back'].map(n => info[n].box[3] - info[n].box[1]), s = Math.max(...body) / ((big.box[3] - big.box[1]) * k);
    // Model units to cm: scaled like the pattern, centred, with the top of its biggest body piece where the sewn body ends.
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], top = -1e9;
    for (const q of isl) for (let i = 0; i < q.tri.length; i += 3) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], q.tri[i + d]); hi[d] = Math.max(hi[d], q.tri[i + d]); }
    for (let i = 1; i < big.tri.length; i += 3) top = Math.max(top, big.tri[i]);
    const gw = m.girth || 1; // a fitted pattern is narrower or wider than the model for its length
    let sewnTop = -1e9; for (let i = 0; i < N; i++) if (V[i].p === 'front' || V[i].p === 'back') sewnTop = Math.max(sewnTop, X[rep[i] * 3 + 1]);
    for (const q of neckBand && !isl.includes(neckBand) ? [...isl, neckBand] : isl) for (let i = 0; i < q.tri.length; i += 3) { q.tri[i] = (q.tri[i] - (lo[0] + hi[0]) / 2) * s * gw; q.tri[i + 1] = (q.tri[i + 1] - top) * s + sewnTop; q.tri[i + 2] = (q.tri[i + 2] - (lo[2] + hi[2]) / 2) * s * gw; }
    // UV lookup per island: the 3D point at a UV point, or at the nearest point of the island when it falls outside.
    for (const q of isl) {
      const G = 48, [x0, y0, x1, y1] = q.box, cw = (x1 - x0) / G, ch = (y1 - y0) / G, cells = Array.from({ length: G * G }, () => []);
      for (let t = 0; t < q.n; t++) {
        const o = t * 6, xs = [q.uv[o], q.uv[o + 2], q.uv[o + 4]], ys = [q.uv[o + 1], q.uv[o + 3], q.uv[o + 5]];
        const a0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / cw)), a1 = Math.min(G - 1, Math.floor((Math.max(...xs) - x0) / cw)), b0 = Math.max(0, Math.floor((Math.min(...ys) - y0) / ch)), b1 = Math.min(G - 1, Math.floor((Math.max(...ys) - y0) / ch));
        for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) cells[b * G + a].push(t);
      }
      q.at = (u, v) => {
        const ca = Math.max(0, Math.min(G - 1, Math.floor((u - x0) / cw))), cb = Math.max(0, Math.min(G - 1, Math.floor((v - y0) / ch)));
        let best = null, bd = 1e18;
        for (let r = 0; r < G && (best === null || r < 3); r++) {
          for (let a = ca - r; a <= ca + r; a++) for (let b = cb - r; b <= cb + r; b++) {
            if (a < 0 || b < 0 || a >= G || b >= G || Math.max(Math.abs(a - ca), Math.abs(b - cb)) !== r) continue;
            for (const t of cells[b * G + a]) {
              const o = t * 6, [ax, ay, bx, by, cx, cy] = q.uv.subarray(o, o + 6), den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-14) continue;
              let w1 = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / den, w2 = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / den, w3 = 1 - w1 - w2, d = 0;
              if (w1 < 0 || w2 < 0 || w3 < 0) { w1 = Math.max(0, w1); w2 = Math.max(0, w2); w3 = Math.max(0, w3); const sm = w1 + w2 + w3; w1 /= sm; w2 /= sm; w3 /= sm; d = (w1 * ax + w2 * bx + w3 * cx - u) ** 2 + (w1 * ay + w2 * by + w3 * cy - v) ** 2; }
              if (d < bd) { bd = d; best = [t, w1, w2, w3]; if (!d) break; }
            }
            if (!bd) break;
          }
          if (best && !bd) break;
        }
        const [t, w1, w2, w3] = best, o = t * 9;
        return [0, 1, 2].map(d => w1 * q.tri[o + d] + w2 * q.tri[o + 3 + d] + w3 * q.tri[o + 6 + d]);
      };
    }
    // Units: a piece, or each half of a split piece. The eight layouts swap and flip the island's UV axes.
    const units = [];
    for (const n of g.map) {
      const [bx0, by0, bx1, by1] = info[n].box;
      if ((g.split || []).includes(n)) units.push({ n, half: true, box: [bx0, by0, 0, by1], has: v => v.u < 0 }, { n, half: true, box: [0, by0, bx1, by1], has: v => v.u >= 0 });
      else units.push({ n, box: info[n].box, has: () => true });
    }
    const lay = (q, o, box, u, v, qb = q.box) => {
      let a = (u - box[0]) / (box[2] - box[0]), b = (v - box[1]) / (box[3] - box[1]);
      if (o & 1) a = 1 - a; if (o & 2) b = 1 - b; if (o & 4) [a, b] = [b, a];
      return q.at(qb[0] + a * (qb[2] - qb[0]), qb[1] + b * (qb[3] - qb[1]));
    };
    // A half piece only uses the part of an island on its own side of the body centre: the halves of a jacket front overlap there.
    const sideBox = (q, side) => { const b = [1e9, 1e9, -1e9, -1e9]; for (let t = 0; t < q.n * 3; t++) if (q.tri[t * 3] * side >= 0) { const u = q.uv[t * 2], v = q.uv[t * 2 + 1]; b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.max(b[2], u); b[3] = Math.max(b[3], v); } return b[0] < b[2] && b[1] < b[3] ? b : q.box; };
    const where = new Int16Array(N).fill(-1), place = new Float64Array(N * 3);
    for (const un of units) {
      const vs = []; for (let i = 0; i < N; i++) if (V[i].p === un.n && un.has(V[i])) vs.push(i);
      const sample = vs.filter((_, i) => i % Math.max(1, Math.floor(vs.length / 150)) === 0), want = (un.box[2] - un.box[0]) / (un.box[3] - un.box[1]);
      let pick = null, err = 1e18, side = 0;
      if (un.half) side = Math.sign(vs.reduce((t, i) => t + X[rep[i] * 3], 0));
      isl.forEach((q, qi) => {
        const qb = side ? sideBox(q, side) : q.box;
        for (let o = 0; o < 8; o++) {
          const r = (qb[2] - qb[0]) / (qb[3] - qb[1]), have = o & 4 ? 1 / r : r; if (Math.abs(Math.log(have / want)) > .5) continue;
          let e = 0; for (const i of sample) { const p = lay(q, o, un.box, V[i].u, V[i].v, qb), r3 = rep[i] * 3; e += (p[0] - X[r3]) ** 2 + (p[1] - X[r3 + 1]) ** 2 + (p[2] - X[r3 + 2]) ** 2; }
          if (e < err) { err = e; pick = [qi, o, qb]; }
        }
      });
      if (!pick) throw new Error(`no piece of ${g.file} fits ${un.n}`);
      console.log('  ', un.n, un.box[0] === 0 ? '+' : un.box[2] === 0 ? '-' : '', 'island', pick[0], 'layout', pick[1], 'off', Math.sqrt(err / sample.length).toFixed(1), 'cm');
      for (const i of vs) { where[i] = pick[0]; place.set(lay(isl[pick[0]], pick[1], un.box, V[i].u, V[i].v, pick[2]), i * 3); }
    }
    // Welded vertices take the mean of their copies; each keeps the islands of its copies for sliding.
    const sum = new Map();
    for (let i = 0; i < N; i++) if (where[i] >= 0) { const r = rep[i], a = sum.get(r) || [0, 0, 0, 0, new Set()]; for (let d = 0; d < 3; d++) a[d] += place[i * 3 + d]; a[3]++; a[4].add(where[i]); sum.set(r, a); }
    for (const [r, a] of sum) for (let d = 0; d < 3; d++) X[r * 3 + d] = Q[r * 3 + d] = a[d] / a[3];
    // Where two pieces meet, the pattern outline and the model's piece outline differ a little: smooth a narrow band along the seams.
    const nb = new Map(); for (const [a, b] of stretch) { const A = rep[a], B = rep[b]; if (A === B || !sum.has(A) || !sum.has(B)) continue; (nb.get(A) || nb.set(A, []).get(A)).push(B); (nb.get(B) || nb.set(B, []).get(B)).push(A); }
    const band = [...sum.keys()].filter(r => seamNear[r] && nb.has(r));
    for (let it = 0; it < 10; it++) { const nx = band.map(r => { const L = nb.get(r); return [0, 1, 2].map(d => (X[r * 3 + d] + L.reduce((t, j) => t + X[j * 3 + d], 0) / L.length) / 2); }); band.forEach((r, k2) => { for (let d = 0; d < 3; d++) X[r * 3 + d] = Q[r * 3 + d] = nx[k2][d]; }); }
    for (const r of sum.keys()) fix[r] = 1;
    // Collars and ribs settle on the held body.
    grip = 0;
    if (!neckBand) { for (let it = 0; it < 300; it++) step(.01, .85, 9, 0, .06, it % 2 === 0); return; }
    // The free rib vertices are pulled onto the neck band after every step, so the rib lies flat with the shoulders.
    // A V neck goes below the model's round band: there the rib lies on the model's body pieces instead.
    const surf = neck === 'v' ? [neckBand, ...new Set([...sum.values()].flatMap(a => [...a[4]].map(q => isl[q])))] : [neckBand];
    const bt = new Float64Array(surf.reduce((t, q) => t + q.tri.length, 0)); let off = 0; for (const q of surf) { bt.set(q.tri, off); off += q.tri.length; }
    const bg = new Map(), cell = 2, key3 = (x, y, z) => (x + 500) * 1e6 + (y + 500) * 1e3 + (z + 500);
    for (let t = 0; t < bt.length / 9; t++) {
      const o = t * 9, l3 = [0, 1, 2].map(d => Math.floor(Math.min(bt[o + d], bt[o + 3 + d], bt[o + 6 + d]) / cell)), h3 = [0, 1, 2].map(d => Math.floor(Math.max(bt[o + d], bt[o + 3 + d], bt[o + 6 + d]) / cell));
      for (let a = l3[0]; a <= h3[0]; a++) for (let b = l3[1]; b <= h3[1]; b++) for (let c = l3[2]; c <= h3[2]; c++) { const kk = key3(a, b, c); (bg.get(kk) || bg.set(kk, []).get(kk)).push(t); }
    }
    const closest = (p, a, b, c) => { // nearest point of triangle abc to p
      const ab = [0, 1, 2].map(d => b[d] - a[d]), ac = [0, 1, 2].map(d => c[d] - a[d]), ap = [0, 1, 2].map(d => p[d] - a[d]), dt = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
      const d1 = dt(ab, ap), d2 = dt(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
      const bp = [0, 1, 2].map(d => p[d] - b[d]), d3 = dt(ab, bp), d4 = dt(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
      const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return a.map((x, d) => x + v * ab[d]); }
      const cp = [0, 1, 2].map(d => p[d] - c[d]), d5 = dt(ab, cp), d6 = dt(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
      const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return a.map((x, d) => x + w * ac[d]); }
      const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return b.map((x, d) => x + w * (c[d] - b[d])); }
      const dn = 1 / (va + vb + vc), v = vb * dn, w = vc * dn; return a.map((x, d) => x + ab[d] * v + ac[d] * w);
    };
    const ribs = []; for (let i = 0; i < N; i++) if (rep[i] === i && !fix[i] && V[i].p.startsWith('rib')) ribs.push(i);
    const toBand = r => {
      const p = [X[r * 3], X[r * 3 + 1], X[r * 3 + 2]], c0 = p.map(x => Math.floor(x / cell)); let best = null, bd = 1e18;
      for (let rad = 1; rad <= 4 && !best; rad++) for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) for (let c = -rad; c <= rad; c++) {
        const L = bg.get(key3(c0[0] + a, c0[1] + b, c0[2] + c)); if (!L) continue;
        for (const t of L) { const o = t * 9, h = closest(p, [bt[o], bt[o + 1], bt[o + 2]], [bt[o + 3], bt[o + 4], bt[o + 5]], [bt[o + 6], bt[o + 7], bt[o + 8]]), d = (h[0] - p[0]) ** 2 + (h[1] - p[1]) ** 2 + (h[2] - p[2]) ** 2; if (d < bd) { bd = d; best = h; } }
      }
      return best;
    };
    for (let it = 0; it < 300; it++) {
      step(.01, .85, 9, 0, .06, it % 2 === 0);
      for (const r of ribs) { const h = toBand(r); if (h) for (let d = 0; d < 3; d++) X[r * 3 + d] = Q[r * 3 + d] = h[d]; }
    }
  };
  const gap = () => Math.max(...seams.map(([a, b]) => Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2])));
  for (let s = 0; s < 260; s++) step(.004, .85, 6, .05 + .6 * s / 260, .05, false);
  console.log(key, 'verts', N, 'tris', T.length, 'seam gap', gap().toFixed(2));
  // Weld
  const acc = new Map();
  for (let i = 0; i < N; i++) { const g = groups[i]; const a = acc.get(g) || [0, 0, 0, 0]; a[0] += X[i * 3]; a[1] += X[i * 3 + 1]; a[2] += X[i * 3 + 2]; a[3]++; acc.set(g, a); }
  for (const [g, a] of acc) { for (let k = 0; k < 3; k++) X[g * 3 + k] = Q[g * 3 + k] = a[k] / a[3]; }
  rep = groups; if (m.from !== undefined) grip = .9;
  if (m.glb) fromGlb(m.glb);
  else {
    for (let s = 0; s < 420; s++) { const t = Math.min(1, s / 300); body.aim(from + (m.theta - from) * t * t * (3 - 2 * t)); step(.02, .965, 9, 0, .06, s > 60 && s % 2 === 0); }
    for (let s = 0; s < 160; s++) step(.02, .8, 10, 0, .06, true);
  }
  if (!leafOn) {
    // The garment is settled; fold the collar leaf over the outside of the stand and let it rest there.
    for (let i = 0; i < N; i++) if (rep[i] !== i) for (let k = 0; k < 3; k++) X[i * 3 + k] = X[rep[i] * 3 + k];
    const edge = leafSeams.map(([, b]) => [V[leafSeams.find(q => q[1] === b)[0]].u, X[b * 3], X[b * 3 + 1], X[b * 3 + 2]]).sort((p, q) => p[0] - q[0]), T = edge[edge.length - 1][0], cz = edge.reduce((t, q) => t + q[3], 0) / edge.length;
    const at = u => { let i = 0; while (i < edge.length - 2 && u > edge[i + 1][0]) i++; const t = Math.max(0, Math.min(1, (u - edge[i][0]) / (edge[i + 1][0] - edge[i][0]))); return [1, 2, 3].map(k => edge[i][k] + t * (edge[i + 1][k] - edge[i][k])); };
    for (let i = 0; i < N; i++) if (isLeaf(i)) {
      const { u, v } = V[i], d = 6.6 - v, wide = T + (T * .17 + 1.6) * d / 7.2, [px, py, pz] = at(u / wide * T), l = Math.hypot(px, pz - cz) || 1, rx = px / l, rz = (pz - cz) / l, out = Math.min(d, .9) * .9 + Math.max(0, d - 2) * .55;
      X[i * 3] = px + rx * out; X[i * 3 + 1] = py + Math.min(.25, d * .3) - Math.max(0, d - .4) * .82; X[i * 3 + 2] = pz + rz * out;
      for (let k = 0; k < 3; k++) Q[i * 3 + k] = X[i * 3 + k];
    }
    const pose = X.slice(); // a soft pull towards the folded pose stops the leaf from flipping up
    for (const [a, b] of leafSeams) { seams.push([a, b]); seamNear[a] = 1; groups[a] = groups[b]; }
    leafOn = true; for (let s = 0; s < 200; s++) { step(.012, .75, 9, 0, .06, true); for (let i = 0; i < N; i++) if (isLeaf(i) && rep[i] === i) for (let k = 0; k < 3; k++) X[i * 3 + k] += (pose[i * 3 + k] - X[i * 3 + k]) * .12; }
  }
  for (let i = 0; i < N; i++) if (rep[i] !== i) for (let k = 0; k < 3; k++) X[i * 3 + k] = X[rep[i] * 3 + k];
  let st = 0, ns = 0, bad = 0; for (const [a, b, l] of stretch) { const r = Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]) / l; st += Math.abs(r - 1); ns++; if (r > 1.25) bad++; }
  const ys = []; for (let i = 0; i < N; i++) ys.push(X[i * 3 + 1]);
  console.log('  mean strain', (st / ns).toFixed(3), 'overstretched', bad, 'y', Math.min(...ys).toFixed(1), Math.max(...ys).toFixed(1));
  const r2 = x => Math.round(x * 100) / 100, pos = new Int16Array(N * 3), uv = new Int16Array(N * 2), idx = new Uint16Array(T.flat()), weld = new Uint16Array(groups);
  const cy = 112; for (let i = 0; i < N; i++) { pos[i * 3] = X[i * 3] * 200; pos[i * 3 + 1] = (X[i * 3 + 1] - cy) * 200; pos[i * 3 + 2] = X[i * 3 + 2] * 200; uv[i * 2] = V[i].u * 200; uv[i * 2 + 1] = V[i].v * 200; }
  const b64 = a => Buffer.from(a.buffer).toString('base64');
  for (const i of Object.values(info)) { i.outline = i.outline.map(p => p.map(r2)); i.box = i.box.map(r2); }
  return { name: m.name, sleeveless: !!m.sleeveless, W: m.W, L: m.L, sl: m.sl, hem: m.hem, pieces: info, pos: b64(pos), uv: b64(uv), idx: b64(idx), weld: b64(weld) };
}
const [key, neck] = (process.argv[2] || '').split('-');
if (MODELS[key]?.hoodie && neck !== 'hood') throw new Error('hoodie memakai tudung: node tools/bake.mjs hoodie-hood');
if (MODELS[key]?.jacket && !MODELS[key].hoodie && neck !== 'stand') throw new Error('jaket memakai kerah berdiri: node tools/bake.mjs jaket-stand');
if (!MODELS[key] || !['o', 'v', 'polo', 'stand', 'hood'].includes(neck)) throw new Error('usage: node tools/bake.mjs pendek|panjang|basket - o|v|polo|stand, for example pendek-o');
fs.writeFileSync(`client/src/engine/models/${key}-${neck}.json`, JSON.stringify({ ...bake(key, MODELS[key], neck), neck }));
