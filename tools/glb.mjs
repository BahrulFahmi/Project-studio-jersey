// Reads a garment GLB (as exported from CLO3D through Sketchfab) into UV islands: each island is one pattern piece,
// with its triangles in 3D (node transforms applied, Y up) and in UV. Positions are in the file's own units.
import fs from 'node:fs';

const mul = (A, B) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return o; };
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// meshes: which mesh indices to read (CLO writes the outside, the inside and the edges of the cloth as separate meshes); all when left out.
export function loadGlb(file, meshes) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n);
  const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const st = v.byteStride || T.BYTES_PER_ELEMENT * k, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * k), dv = new DataView(bin.buffer, bin.byteOffset);
    const rd = { 5126: p => dv.getFloat32(p, true), 5125: p => dv.getUint32(p, true), 5123: p => dv.getUint16(p, true), 5121: p => dv.getUint8(p) }[a.componentType];
    for (let i2 = 0; i2 < a.count; i2++) for (let c = 0; c < k; c++) out[i2 * k + c] = rd(o + i2 * st + c * T.BYTES_PER_ELEMENT);
    return out;
  };
  const P = [], U = [], F = [];
  const walk = (ni, M) => {
    const nd = j.nodes[ni]; M = mul(M, nd.matrix || I);
    if (nd.mesh !== undefined && (!meshes || meshes.includes(nd.mesh))) for (const p of j.meshes[nd.mesh].primitives) {
      const pos = acc(p.attributes.POSITION), uv = acc(p.attributes.TEXCOORD_0), ix = acc(p.indices), base = P.length / 3;
      for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]]; for (let r = 0; r < 3; r++) P.push(M[r] * x + M[4 + r] * y + M[8 + r] * z + M[12 + r]); }
      for (const t of uv) U.push(t);
      for (const t of ix) F.push(base + t);
    }
    for (const c of nd.children || []) walk(c, M);
  };
  for (const r of j.scenes[j.scene || 0].nodes) walk(r, I);
  // Islands: faces joined through shared vertices, and through copies of a vertex (same place and same UV) that the exporter split between meshes.
  const N = P.length / 3, uf = Int32Array.from({ length: N }, (_, i) => i), find = i => { while (uf[i] !== i) i = uf[i] = uf[uf[i]]; return i; }, seen = new Map();
  for (let i = 0; i < N; i++) { const k = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], U[i * 2] * 1e3, U[i * 2 + 1] * 1e3].map(Math.round).join(); seen.has(k) ? uf[find(i)] = find(seen.get(k)) : seen.set(k, i); }
  for (let t = 0; t < F.length; t += 3) { uf[find(F[t + 1])] = find(F[t]); uf[find(F[t + 2])] = find(F[t]); }
  const by = new Map();
  for (let t = 0; t < F.length; t += 3) { const r = find(F[t]); (by.get(r) || by.set(r, []).get(r)).push(t); }
  return [...by.values()].map(ts => {
    const tri = new Float64Array(ts.length * 9), uv = new Float64Array(ts.length * 6), box = [1e9, 1e9, -1e9, -1e9], c = [0, 0, 0]; let area = 0, area3 = 0;
    ts.forEach((t, k) => {
      for (let m = 0; m < 3; m++) { const v = F[t + m]; for (let d = 0; d < 3; d++) tri[k * 9 + m * 3 + d] = P[v * 3 + d]; uv[k * 6 + m * 2] = U[v * 2]; uv[k * 6 + m * 2 + 1] = U[v * 2 + 1]; }
      const o = k * 6, a = Math.abs((uv[o + 2] - uv[o]) * (uv[o + 5] - uv[o + 1]) - (uv[o + 4] - uv[o]) * (uv[o + 3] - uv[o + 1])) / 2; area += a;
      const q = k * 9, e = [0, 1, 2].map(d => tri[q + 3 + d] - tri[q + d]), f = [0, 1, 2].map(d => tri[q + 6 + d] - tri[q + d]);
      area3 += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
      for (let m = 0; m < 3; m++) { box[0] = Math.min(box[0], uv[o + m * 2]); box[1] = Math.min(box[1], uv[o + m * 2 + 1]); box[2] = Math.max(box[2], uv[o + m * 2]); box[3] = Math.max(box[3], uv[o + m * 2 + 1]); for (let d = 0; d < 3; d++) c[d] += tri[k * 9 + m * 3 + d] * a / 3; }
    });
    return { n: ts.length, tri, uv, box, area, area3, centre: c.map(v => v / (area || 1)) };
  }).sort((a, b) => b.area - a.area);
}
