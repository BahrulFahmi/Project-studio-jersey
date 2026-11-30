import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RAW, doc, model, rawKey, layout, paintAtlas } from './sheet.js';

const dec = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

function createView() {
  const host = document.createElement('div'); host.className = 'gl';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 5, 800), orbit = new OrbitControls(cam, renderer.domElement);
  orbit.enableDamping = true; orbit.minDistance = 60; orbit.maxDistance = 420; orbit.enablePan = true; orbit.autoRotateSpeed = 2.2; orbit.zoomSpeed = .7;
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
  const atlasIn = document.createElement('canvas'), texIn = new THREE.CanvasTexture(atlasIn); texIn.colorSpace = THREE.SRGBColorSpace;
  const tone = { uB: { value: 1 }, uC: { value: 1 } }, grade = m => { m.onBeforeCompile = sh => { Object.assign(sh.uniforms, tone); sh.fragmentShader = 'uniform float uB;uniform float uC;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = max(vec3(0.), (diffuseColor.rgb * uB - .18) * uC + .18);'); }; return m; };
  grade(outer); const inner = new THREE.MeshStandardMaterial({ map: texIn, roughness: 1, side: THREE.BackSide, vertexColors: true });
  const geo = new THREE.BufferGeometry(), group = new THREE.Group(); scene.add(group);
  const mo = new THREE.Mesh(geo, outer), mi = new THREE.Mesh(geo, inner); mo.castShadow = mo.receiveShadow = mi.receiveShadow = true; mo.frustumCulled = mi.frustumCulled = false; group.add(mo, mi);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: .3 })); floor.position.z = -46; floor.receiveShadow = true; rig.add(floor);
  // Hanger: hook and arms inside the shoulders.
  const hanger = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .9, roughness: .3 }), wood = new THREE.MeshStandardMaterial({ color: '#e9ebee', roughness: .5 }), v3 = (x, y) => new THREE.Vector3(x, y, -1), tube = (pts, r, m) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 10), m); t.castShadow = true; hanger.add(t); };
  tube([v3(-20, -7.5), v3(-10, -3), v3(-3, -.4), v3(0, 0), v3(3, -.4), v3(10, -3), v3(20, -7.5)], 1.1, wood); tube([v3(0, 0), v3(0, 5), v3(0, 8), v3(2.6, 10.4), v3(1.6, 13.6), v3(-2, 13.8), v3(-3, 11.4)], .32, metal); group.add(hanger);
  let cur = null, dirty = true, touched = false, lastView = [];

  function load() {
    const sm = model(), k = sm.key, m = RAW[sm.rawKey], L = layout(), q = dec(m.pos, Int16Array), uv = dec(m.uv, Int16Array), idx = dec(m.idx, Uint16Array), weld = dec(m.weld, Uint16Array), N = weld.length;
    const sim = new Float32Array(N * 3).map((_, i) => q[i] / 200), uvs = new Float32Array(N * 2);
    for (const [n, p] of Object.entries(sm.pieces)) { const [ox, oy] = L.at[n]; for (let i = p.v0; i < p.v0 + p.vn; i++) { uvs[i * 2] = (ox + uv[i * 2] / 200 * p.sx) / L.w; uvs[i * 2 + 1] = 1 - (oy - uv[i * 2 + 1] / 200 * p.sy) / L.h; } }
    // Neighbours on welded vertices; open borders only average along the border.
    const ec = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = weld[idx[t + e]], b = weld[idx[t + (e + 1) % 3]], id = Math.min(a, b) * 65536 + Math.max(a, b); ec.set(id, (ec.get(id) || 0) + 1); }
    const nb = Array.from({ length: N }, () => []), bn = Array.from({ length: N }, () => []);
    for (const [id, c] of ec) { const a = Math.floor(id / 65536), b = id % 65536; nb[a].push(b); nb[b].push(a); if (c === 1) { bn[a].push(b); bn[b].push(a); } }
    const relax = (src, n, lambda) => { let A = Float32Array.from(src), B = new Float32Array(A.length); for (let r = 0; r < n; r++) { for (let i = 0; i < N; i++) { if (weld[i] !== i) continue; const l = bn[i].length ? bn[i] : nb[i]; for (let d = 0; d < 3; d++) { let s = 0; for (const j of l) s += A[j * 3 + d]; B[i * 3 + d] = A[i * 3 + d] + lambda * (s / l.length - A[i * 3 + d]); } } [A, B] = [B, A]; } return A; };
    const fine = relax(sim, 2, .4), base = relax(sim, 26, .5);
    let mx = 0, y0 = 1e9, y1 = -1e9; for (let i = 0; i < N; i++) { mx = Math.max(mx, Math.hypot(sim[i * 3], sim[i * 3 + 2])); y0 = Math.min(y0, sim[i * 3 + 1]); y1 = Math.max(y1, sim[i * 3 + 1]); }
    cur = { k, N, idx, weld, sim: fine, base, wide: mx * 2 * 1.06, tall: (y1 - y0) * 1.26, mid: (y0 + y1) / 2 - 4, top: y1 };
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    atlas.width = Math.min(4096, renderer.capabilities.maxTextureSize); atlas.height = Math.round(atlas.width * L.h / L.w); tex.dispose(); atlasIn.width = 1536; atlasIn.height = Math.round(1536 * L.h / L.w); texIn.dispose();
    hanger.position.y = cur.top - 6; group.scale.set(sm.kx, sm.ky, sm.kx); shape();
  }
  function shape() {
    const { N, idx, weld, sim, base } = cur, f = doc.state.fabric, p = geo.attributes.position.array, nr = geo.attributes.normal.array, col = geo.attributes.color.array, wn = new Float32Array(N * 3);
    const nrm = P => { wn.fill(0); for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [weld[idx[t]] * 3, weld[idx[t + 1]] * 3, weld[idx[t + 2]] * 3]; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { wn[o] += x; wn[o + 1] += y; wn[o + 2] += z; } } for (let i = 0; i < N; i++) { const o = i * 3, l = Math.hypot(wn[o], wn[o + 1], wn[o + 2]) || 1; wn[o] /= l; wn[o + 1] /= l; wn[o + 2] /= l; } };
    const wr = f.wrinkleOn === false ? 0 : f.wrinkle, fd = f.foldOn === false ? 0 : f.fold, W = Float32Array.from(base, (b, i) => b + (sim[i] - b) * wr); nrm(W);
    for (let i = 0; i < N; i++) {
      const o = weld[i] * 3, d = (sim[o] - base[o]) * wn[o] + (sim[o + 1] - base[o + 1]) * wn[o + 1] + (sim[o + 2] - base[o + 2]) * wn[o + 2];
      const s = Math.max(.35, Math.min(1.12, 1 + d * .55 * fd));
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
    const f = doc.state.fabric, L = layout(), t = fabricNormal(f.material), cm = (f.material === 'rib' ? 3 : 4) * (f.knit || 1);
    t.repeat.set(L.w / cm, L.h / cm); if (outer.normalMap !== t) { outer.normalMap = t; outer.needsUpdate = true; }
    outer.normalScale.setScalar(f.texture * .6); outer.roughness = f.material === 'mesh' ? .6 : .9; outer.sheen = f.material === 'fleece' ? .6 : .2;
    inner.color.set('#d9d9d9'); tone.uB.value = f.bright ?? 1; tone.uC.value = f.contrast ?? 1; dirty = true;
  }

  // Window, blinds and leaf shadows are drawn small and scaled up, which softens them.
  function gobo(kind, W, H, hi, lo, seed = 11) {
    const s = document.createElement('canvas'), sharp = kind === 'kerai' || kind === 'garis' ? 130 : 72; s.width = sharp; s.height = Math.max(8, Math.round(sharp * H / W)); const c = s.getContext('2d'), w = s.width, h = s.height; let sd = seed; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    if (doc.state.scene.gInvert) [hi, lo] = [lo, hi];
    c.fillStyle = hi; c.fillRect(0, 0, w, h); c.fillStyle = lo; c.strokeStyle = lo;
    const leaves = (n, a, b) => { for (let i = 0; i < n; i++) { c.save(); c.translate(rnd() * w, rnd() * h); c.rotate(rnd() * 6.3); c.globalAlpha = .75; c.beginPath(); c.ellipse(0, 0, a + rnd() * 5, b + rnd() * 1.6, 0, 0, 6.3); c.fill(); c.restore(); } };
    const panes = () => { c.fillRect(0, 0, w, h); c.fillStyle = hi; c.setTransform(1, -.18, .12, 1, w * .1, h * .22); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) c.fillRect(i * w * .27, j * h * .21, w * .23, h * .18); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = lo; };
    if (kind === 'bilah' || kind === 'kerai') { const p = kind === 'kerai' ? w / 10 : 11; c.translate(w / 2, h / 2); c.rotate(-.2); for (let y = -h * 1.5; y < h * 1.5; y += p) c.fillRect(-w * 1.5, y, w * 3, p / 2); }
    if (kind === 'garis') { c.translate(w / 2, h / 2); c.rotate(.6); for (let x = -h * 2; x < h * 2; x += w / 5) c.fillRect(x, -h * 2, w / 11, h * 4); }
    if (kind === 'jendela') panes();
    if (kind === 'jendelaDaun') { panes(); leaves(16, 6, 2); }
    if (kind === 'lengkung') { c.fillRect(0, 0, w, h); c.fillStyle = hi; c.setTransform(1, -.15, .1, 1, w * .2, h * .12); for (const i of [0, 1]) { const x = i * w * .34, r = w * .15; c.beginPath(); c.moveTo(x, h * .7); c.lineTo(x, r + h * .1); c.arc(x + r, r + h * .1, r, Math.PI, 0); c.lineTo(x + 2 * r, h * .7); c.fill(); } }
    if (kind === 'sorot') { c.fillRect(0, 0, w, h); c.fillStyle = hi; c.beginPath(); c.moveTo(w * .05, 0); c.lineTo(w * .4, 0); c.lineTo(w * .95, h); c.lineTo(w * .3, h); c.fill(); }
    if (kind === 'daun') leaves(46, 7, 2);
    if (kind === 'palem') for (let i = 0; i < 5; i++) { c.save(); c.translate(rnd() * w, rnd() * h); c.rotate(rnd() * 6.3); for (let k = -9; k < 10; k++) { c.save(); c.rotate(k * .17); c.beginPath(); c.ellipse(h * .22, 0, h * .22, 1.1, 0, 0, 6.3); c.fill(); c.restore(); } c.restore(); }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, W, H); return o;
  }
  const wall = (w, h, bg) => { const q = doc.state.scene, b = q.gBright ?? 1, ct = q.gContrast ?? 1, hi = shade(bg, b), lo = shade(bg, b * (1 - .38 * ct)); return q.backdropOn === false ? gobo('polos', w, h, '#141822', '#141822') : gobo(q.gobo, w, h, hi, lo, q.seed || 11); };
  const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  function backdrop() {
    const s = doc.state.scene, w = host.clientWidth || 800, h = host.clientHeight || 800;
    scene.background?.dispose?.(); const t = new THREE.CanvasTexture(wall(w, h, s.bg)); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
    key.map?.dispose(); key.map = s.gobo === 'polos' || s.backdropOn === false ? null : Object.assign(new THREE.CanvasTexture(gobo(s.gobo, 512, 512, '#ffffff', '#8c8c8c', s.seed || 11)), { colorSpace: THREE.SRGBColorSpace });
    const a = s.side * Math.PI / 180; key.position.set(Math.sin(a) * 200, s.height, Math.cos(a) * 200); key.target.position.set(0, 0, 0); key.intensity = 2.4 * s.power; fill.position.set(-Math.sin(a) * 150, 20, 160); fill.intensity = .35 * s.power; scene.environmentIntensity = s.hdri === false ? 0 : .33 * (s.hdriPower ?? 1.15); scene.environmentRotation.y = (s.hdriRot ?? 38) * Math.PI / 180; floor.visible = s.wallShadow !== false && s.backdropOn !== false;
    dirty = true;
  }

  let inner0 = ''; const innerKey = () => { const q = doc.state; return JSON.stringify([q.model, q.size, q.collar, q.colors, q.details, q.skins && Object.values(q.skins).map(k => k.fill), q.fabric.grad, q.fabric.gradFlip, q.layers.filter(l => l.inside)]); };
  let lastPaint = 0, pend = 0;
  function repaint() {
    if (pend) return; pend = setTimeout(() => { pend = 0; lastPaint = performance.now(); paintAtlas(atlas); tex.needsUpdate = true; if (inner0 !== (inner0 = innerKey())) { paintAtlas(atlasIn, true); texIn.needsUpdate = true; } dirty = true; }, Math.max(0, 45 - (performance.now() - lastPaint)));
  }
  function size() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(doc.state?.scene.quality || 2, devicePixelRatio * 1.0)); renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); backdrop(); if (cur && !touched) frameCam(...lastView);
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
  // Renders the current document at a chosen size without touching the live camera. More passes give softer shadows and cleaner edges.
  async function shot(w, h, { az = null, el = .08, transparent = false, bg = null, passes = 1, onPass, stop, zoom = 1, painted = false } = {}) {
    if (!painted) { clearTimeout(pend); pend = 0; paintAtlas(atlas); tex.needsUpdate = true; paintAtlas(atlasIn, true); texIn.needsUpdate = true; }
    const live = cam.clone(), tgt = orbit.target.clone(), keyAt = key.position.clone(), s = doc.state.scene, t = transparent ? null : new THREE.CanvasTexture(wall(w, h, bg || s.bg)); if (t) t.colorSpace = THREE.SRGBColorSpace;
    const out = document.createElement('canvas'); out.width = w; out.height = h; const o = out.getContext('2d', { willReadFrequently: passes > 1 }), acc = passes > 1 ? new Float32Array(w * h * 4) : null; let n = 0;
    const once = i => {
      const asp = cam.aspect, bg0 = scene.background, spin = orbit.autoRotate, floor0 = floor.visible, pos0 = cam.position.clone(), q0 = cam.quaternion.clone(); orbit.autoRotate = false;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.aspect = w / h;
      if (az !== null) { const r = reach(cam.aspect) * .94 / zoom; orbit.target.set(0, cur.mid + 3, 0); cam.position.set(Math.sin(az) * Math.cos(el) * r, cur.mid + 3 + Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r); cam.lookAt(orbit.target); }
      else { cam.position.copy(live.position); cam.quaternion.copy(live.quaternion); orbit.target.copy(tgt); const need = Math.max(1, live.aspect / cam.aspect * .8); if (cam.aspect < live.aspect) cam.position.sub(tgt).multiplyScalar(Math.min(need, 1.8)).add(tgt); }
      if (passes > 1) { const a = i * 2.399963, r = Math.sqrt((i + .5) / passes); cam.setViewOffset(w, h, Math.cos(a) * r * .6, Math.sin(a) * r * .6, w, h); key.position.set(keyAt.x + Math.cos(a) * r * 22, keyAt.y + Math.sin(a) * r * 22, keyAt.z); }
      cam.updateProjectionMatrix(); scene.background = t; if (transparent) floor.visible = false; render();
      o.clearRect(0, 0, w, h); o.drawImage(renderer.domElement, 0, 0);
      cam.clearViewOffset(); key.position.copy(keyAt); scene.background = bg0; floor.visible = floor0; cam.position.copy(pos0); cam.quaternion.copy(q0); orbit.target.copy(tgt); cam.aspect = asp; cam.updateProjectionMatrix(); orbit.autoRotate = spin;
    };
    for (let i = 0; i < passes && !(stop && stop()); i++) { once(i); n++; if (acc) { const d = o.getImageData(0, 0, w, h).data; for (let k = 0; k < d.length; k += 4) { const a = d[k + 3] / 255; acc[k] += d[k] * a; acc[k + 1] += d[k + 1] * a; acc[k + 2] += d[k + 2] * a; acc[k + 3] += d[k + 3]; } onPass?.(n / passes); if (i % 2) { size(); await new Promise(r => setTimeout(r)); } } }
    if (acc) { const im = o.createImageData(w, h), d = im.data; for (let k = 0; k < d.length; k += 4) { const a = acc[k + 3] / 255 || 1; d[k] = acc[k] / a; d[k + 1] = acc[k + 1] / a; d[k + 2] = acc[k + 2] / a; d[k + 3] = acc[k + 3] / n; } o.putImageData(im, 0, 0); }
    t?.dispose(); size(); dirty = true; return out;
  }
  // One full turn recorded from a canvas the recorder can stream.
  async function turntable(w, h, secs, onStep) {
    const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t)); if (!type) throw new Error('Browser ini tidak bisa merekam video.');
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), fps = 24, frames = cv.captureStream(0), track = frames.getVideoTracks()[0], rec = new MediaRecorder(frames, { mimeType: type, videoBitsPerSecond: 9e6 }), parts = []; rec.ondataavailable = e => parts.push(e.data); const done = new Promise(r => { rec.onstop = r; }); rec.start();
    // The angle follows the clock, so the clip keeps its length on slow computers.
    const t0 = performance.now(); let first = true;
    for (;;) { const t = performance.now(), p = (t - t0) / 1000 / secs; if (p >= 1) break; c.drawImage(await shot(w, h, { az: p * Math.PI * 2, el: .06, painted: !first }), 0, 0); first = false; track.requestFrame?.(); onStep(p); await new Promise(r => setTimeout(r, Math.max(1, 1000 / fps - (performance.now() - t)))); }
    rec.stop(); await done; return new Blob(parts, { type: type.split(';')[0] });
  }
  // Brings the scene in line with the document, doing only the work that changed.
  const was = {}; const diff = (k, v) => { v = JSON.stringify(v); if (was[k] === v) return false; was[k] = v; return true; };
  function sync() {
    const s = doc.state; if (!RAW[rawKey(s.model, s.collar)]) return;
    const fresh = diff('m', [model().rawKey, s.size]); if (fresh) { load(); touched || frameCam(...lastView); }
    if (!fresh && diff('s', [s.fabric.wrinkle, s.fabric.fold, s.fabric.wrinkleOn, s.fabric.foldOn])) shape();
    if (fresh || diff('f', [s.fabric, s.colors.body, s.skins?.front?.fill])) fabric();
    if (diff('q', s.scene.quality)) size(); if (diff('b', s.scene)) backdrop(); hanger.visible = !!s.details?.hanger && !model().sleeveless; repaint();
  }
  return { host, sync, frameCam, shot, turntable, orbit };
}
let view; export const getView = () => view || (view = createView());
