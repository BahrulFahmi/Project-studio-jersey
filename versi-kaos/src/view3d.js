import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MODELS, doc, layout, paintAtlas, lum } from './sheet.js';

const dec = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

export function createView(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 5, 800), orbit = new OrbitControls(cam, renderer.domElement);
  orbit.enableDamping = true; orbit.minDistance = 60; orbit.maxDistance = 420; orbit.enablePan = true; orbit.autoRotateSpeed = 2.2;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  const rig = new THREE.Group(); scene.add(rig); // lights turn with the camera so every side is lit
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8f96', .5); scene.add(hemi);
  const key = new THREE.SpotLight('#ffffff', 1, 0, .34, .5, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 60; key.shadow.camera.far = 500; key.shadow.normalBias = .5; key.shadow.bias = -.0004; key.shadow.radius = 5;
  rig.add(key); scene.add(key.target);
  const fill = new THREE.DirectionalLight('#ffffff', .4); rig.add(fill);
  const rim = new THREE.DirectionalLight('#ffffff', .8); rim.position.set(-60, 80, -140); rig.add(rim);

  const atlas = document.createElement('canvas'), tex = new THREE.CanvasTexture(atlas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const outer = new THREE.MeshPhysicalMaterial({ map: tex, roughness: .88, sheen: .25, sheenRoughness: .6, sheenColor: '#ffffff', vertexColors: true, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
  const inner = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.BackSide, vertexColors: true });
  const geo = new THREE.BufferGeometry(), group = new THREE.Group(); scene.add(group);
  const mo = new THREE.Mesh(geo, outer), mi = new THREE.Mesh(geo, inner); mo.castShadow = mo.receiveShadow = mi.receiveShadow = true; mo.frustumCulled = mi.frustumCulled = false; group.add(mo, mi);
  let cur = null, dirty = true, touched = false, lastView = [];

  function load(k) {
    const m = MODELS[k], L = layout(), q = dec(m.pos, Int16Array), uv = dec(m.uv, Int16Array), idx = dec(m.idx, Uint16Array), weld = dec(m.weld, Uint16Array), N = weld.length;
    const sim = new Float32Array(N * 3).map((_, i) => q[i] / 200), uvs = new Float32Array(N * 2);
    for (const [n, p] of Object.entries(m.pieces)) { const [ox, oy] = L.at[n]; for (let i = p.v0; i < p.v0 + p.vn; i++) { uvs[i * 2] = (ox + uv[i * 2] / 200) / L.w; uvs[i * 2 + 1] = 1 - (oy - uv[i * 2 + 1] / 200) / L.h; } }
    // Neighbours on welded vertices; open borders only average along the border.
    const ec = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = weld[idx[t + e]], b = weld[idx[t + (e + 1) % 3]], id = Math.min(a, b) * 65536 + Math.max(a, b); ec.set(id, (ec.get(id) || 0) + 1); }
    const nb = Array.from({ length: N }, () => []), bn = Array.from({ length: N }, () => []);
    for (const [id, c] of ec) { const a = Math.floor(id / 65536), b = id % 65536; nb[a].push(b); nb[b].push(a); if (c === 1) { bn[a].push(b); bn[b].push(a); } }
    const relax = (src, n, lambda) => { let A = Float32Array.from(src), B = new Float32Array(A.length); for (let r = 0; r < n; r++) { for (let i = 0; i < N; i++) { if (weld[i] !== i) continue; const l = bn[i].length ? bn[i] : nb[i]; for (let d = 0; d < 3; d++) { let s = 0; for (const j of l) s += A[j * 3 + d]; B[i * 3 + d] = A[i * 3 + d] + lambda * (s / l.length - A[i * 3 + d]); } } [A, B] = [B, A]; } return A; };
    const fine = relax(sim, 2, .4), base = relax(sim, 26, .5);
    let mx = 0, y0 = 1e9, y1 = -1e9; for (let i = 0; i < N; i++) { mx = Math.max(mx, Math.hypot(sim[i * 3], sim[i * 3 + 2])); y0 = Math.min(y0, sim[i * 3 + 1]); y1 = Math.max(y1, sim[i * 3 + 1]); }
    cur = { k, N, idx, weld, sim: fine, base, wide: mx * 2 * 1.06, tall: (y1 - y0) * 1.26, mid: (y0 + y1) / 2 - 4 };
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    atlas.width = Math.min(3072, renderer.capabilities.maxTextureSize); atlas.height = Math.round(atlas.width * L.h / L.w); tex.dispose();
    shape();
  }
  function shape() {
    const { N, idx, weld, sim, base } = cur, f = doc.state.fabric, p = geo.attributes.position.array, nr = geo.attributes.normal.array, col = geo.attributes.color.array, wn = new Float32Array(N * 3);
    const nrm = P => { wn.fill(0); for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [weld[idx[t]] * 3, weld[idx[t + 1]] * 3, weld[idx[t + 2]] * 3]; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { wn[o] += x; wn[o + 1] += y; wn[o + 2] += z; } } for (let i = 0; i < N; i++) { const o = i * 3, l = Math.hypot(wn[o], wn[o + 1], wn[o + 2]) || 1; wn[o] /= l; wn[o + 1] /= l; wn[o + 2] /= l; } };
    const W = Float32Array.from(base, (b, i) => b + (sim[i] - b) * f.wrinkle); nrm(W);
    for (let i = 0; i < N; i++) {
      const o = weld[i] * 3, d = (sim[o] - base[o]) * wn[o] + (sim[o + 1] - base[o + 1]) * wn[o + 1] + (sim[o + 2] - base[o + 2]) * wn[o + 2];
      const s = Math.max(.35, Math.min(1.12, 1 + d * .55 * f.fold));
      for (let k = 0; k < 3; k++) { p[i * 3 + k] = W[o + k]; nr[i * 3 + k] = wn[o + k]; col[i * 3 + k] = s; }
    }
    for (const a of ['position', 'normal', 'color']) geo.attributes[a].needsUpdate = true;
    dirty = true;
  }

  const normals = {};
  function fabricNormal(kind) {
    if (normals[kind]) return normals[kind];
    const n = 256, h = new Float32Array(n * n), at = (x, y) => h[((y + n) % n) * n + (x + n) % n]; let sd = 3; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    const noise = new Float32Array(n * n).map(rnd), T = Math.PI * 2 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0; const r = noise[y * n + x];
      if (kind === 'katun') v = Math.abs(Math.sin(x * T * 12 + Math.sin(y * T * 24) * .7)) * .8 + r * .25;
      else if (kind === 'pique') v = Math.cos(x * T * 12) * Math.cos(y * T * 12) * 1.2 + r * .15;
      else if (kind === 'rib') v = Math.pow(Math.abs(Math.cos(x * T * 5)), .6) * 2.2 + r * .2;
      else if (kind === 'fleece') v = (r + noise[((y + 1) % n) * n + x] + noise[y * n + (x + 1) % n]) * .7;
      else { const j = Math.round(y / 16), ox = (j & 1) * 8, dx = ((x + ox) % 16) - 8, dy = y - j * 16; v = -Math.exp(-(dx * dx + dy * dy) / 12) * 3; }
      h[y * n + x] = v;
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'), im = c.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y - 1) - at(x, y + 1), l = Math.hypot(dx, dy, 1.4), o = (y * n + x) * 4; im.data[o] = (dx / l * .5 + .5) * 255; im.data[o + 1] = (dy / l * .5 + .5) * 255; im.data[o + 2] = (1.4 / l * .5 + .5) * 255; im.data[o + 3] = 255; }
    c.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return (normals[kind] = t);
  }
  function fabric() {
    const f = doc.state.fabric, L = layout(), t = fabricNormal(f.material), cm = f.material === 'rib' ? 3 : 4;
    t.repeat.set(L.w / cm, L.h / cm); if (outer.normalMap !== t) { outer.normalMap = t; outer.needsUpdate = true; }
    outer.normalScale.setScalar(f.texture * .6); outer.roughness = f.material === 'mesh' ? .6 : .9; outer.sheen = f.material === 'fleece' ? .6 : .2;
    inner.color.set(f.color).multiplyScalar(.75); dirty = true;
  }

  // Window, blinds and leaf shadows are drawn small and scaled up, which softens them.
  function gobo(kind, W, H, hi, lo) {
    const s = document.createElement('canvas'); s.width = 72; s.height = Math.max(8, Math.round(72 * H / W)); const c = s.getContext('2d'), w = s.width, h = s.height; let sd = 11; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    c.fillStyle = hi; c.fillRect(0, 0, w, h); c.fillStyle = lo; c.strokeStyle = lo;
    if (kind === 'bilah') { c.translate(w / 2, h / 2); c.rotate(-.2); for (let y = -h; y < h; y += 11) c.fillRect(-w, y, w * 2, 5.5); }
    if (kind === 'jendela') { c.fillRect(0, 0, w, h); c.fillStyle = hi; c.setTransform(1, -.18, .12, 1, w * .1, h * .22); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) c.fillRect(i * w * .27, j * h * .21, w * .23, h * .18); }
    if (kind === 'daun') for (let i = 0; i < 46; i++) { c.save(); c.translate(rnd() * w, rnd() * h); c.rotate(rnd() * 6.3); c.globalAlpha = .75; c.beginPath(); c.ellipse(0, 0, 7 + rnd() * 5, 2 + rnd() * 1.6, 0, 0, 6.3); c.fill(); c.restore(); }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, W, H); return o;
  }
  const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  function backdrop() {
    const s = doc.state.scene, w = host.clientWidth || 800, h = host.clientHeight || 800;
    scene.background?.dispose?.(); const t = new THREE.CanvasTexture(gobo(s.gobo, w, h, s.bg, shade(s.bg, .62))); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
    key.map?.dispose(); key.map = s.gobo === 'polos' ? null : Object.assign(new THREE.CanvasTexture(gobo(s.gobo, 512, 512, '#ffffff', '#8c8c8c')), { colorSpace: THREE.SRGBColorSpace });
    const a = s.side * Math.PI / 180; key.position.set(Math.sin(a) * 200, s.height, Math.cos(a) * 200); key.target.position.set(0, 0, 0); key.intensity = 2.4 * s.power; fill.position.set(-Math.sin(a) * 150, 20, 160); fill.intensity = .35 * s.power; scene.environmentIntensity = .38;
    dirty = true;
  }

  let lastPaint = 0, pend = 0;
  function repaint() {
    if (pend) return; pend = setTimeout(() => { pend = 0; lastPaint = performance.now(); paintAtlas(atlas); tex.needsUpdate = true; dirty = true; }, Math.max(0, 45 - (performance.now() - lastPaint)));
  }
  function size() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); backdrop(); if (cur && !touched) frameCam(...lastView);
  }
  const reach = asp => { const fv = Math.tan(cam.fov * Math.PI / 360); return Math.max(cur.tall / 2 / fv, cur.wide / 2 / fv / asp); };
  function frameCam(az = .45, el = .1) {
    touched = false; lastView = [az, el];
    const r = reach(cam.aspect);
    orbit.target.set(0, cur.mid, 0); cam.position.set(Math.sin(az) * Math.cos(el) * r, cur.mid + Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r); orbit.update(); dirty = true;
  }
  orbit.addEventListener('start', () => touched = true);
  orbit.addEventListener('change', () => dirty = true);
  new ResizeObserver(() => { size(); }).observe(host);
  requestAnimationFrame(function loop() { requestAnimationFrame(loop); if (!host.clientWidth) return; orbit.update(); if (dirty || orbit.autoRotate) { dirty = false; render(); } });

  const render = () => { rig.rotation.y = Math.atan2(cam.position.x - orbit.target.x, cam.position.z - orbit.target.z); renderer.render(scene, cam); };
  function shot(w, h, transparent) {
    const asp = cam.aspect, bg = scene.background; renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.aspect = w / h;
    const dist = cam.position.distanceTo(orbit.target), need = reach(cam.aspect), p = cam.position.clone();
    if (cam.aspect < asp) cam.position.sub(orbit.target).setLength(Math.max(dist, Math.min(need, dist * asp / cam.aspect))).add(orbit.target);
    cam.updateProjectionMatrix(); let t = null;
    if (transparent) scene.background = null; else { t = new THREE.CanvasTexture(gobo(doc.state.scene.gobo, w, h, doc.state.scene.bg, shade(doc.state.scene.bg, .62))); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; }
    render();
    return new Promise(res => renderer.domElement.toBlob(b => { t?.dispose(); scene.background = bg; cam.position.copy(p); size(); res(b); }, 'image/png'));
  }
  return { load, shape, fabric, backdrop, repaint, size, frameCam, shot, orbit, cam, lum };
}
