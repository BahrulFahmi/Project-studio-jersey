import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadShape, paint, stage, cloth, shapeOf } from './jersey3d.js';

// A clothes rail of example jerseys. Swipe or drag: the jerseys slide along the rail and swing on
// their hangers; the ones at the side hang edge-on like on a shop rack, the one in the middle turns
// to face the reader. Tap the middle one to see its back.
export default function Rack3D({ items, index, onIndex, children }) {
  const host = useRef(null), api = useRef(null);
  useEffect(() => {
    let dead = false, raf = 0, visible = false, started = false;
    const el = host.current, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 10, 1200); stage(renderer, scene, RoomEnvironment);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const metal = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .9, roughness: .3 }), wood = new THREE.MeshStandardMaterial({ color: '#d9c4a4', roughness: .55 });
    const tube = (pts, r, m) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), 48, r, 10), m);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 2400, 16), metal); rail.rotation.z = Math.PI / 2; rail.position.y = 1.2; scene.add(rail);
    const hangerGeo = [tube([[-20, -15.3], [-10, -10.8], [-3, -8.2], [0, -7.8], [3, -8.2], [10, -10.8], [20, -15.3]], 1.1, wood), tube([[0, -7.8], [0, -2.8], [0, .2], [2.6, 2.6], [1.6, 5.8], [-2, 6], [-3, 3.6]], .32, metal)];
    const racks = items.map(() => { const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.add(...hangerGeo.map(h => h.clone())); scene.add(g); return { g, inner, swing: 0, swingV: 0, tilt: 0, flip: 0, mesh: null }; });
    const st = { idle: performance.now(), hover: false, o: -2.6, target: 0, v: 0, held: null, last: 0, lastT: 0, moved: 0, back: false, cur: -1 };
    const unit = () => (el.clientWidth < 700 ? 50 : 70);
    const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; const d = 50 / Math.tan(13 * Math.PI / 180) * Math.max(1, .9 / cam.aspect) * (w < 700 ? .95 : 1); cam.position.set(0, -36, d); cam.lookAt(0, -42, 0); cam.updateProjectionMatrix(); };
    Promise.all(items.map(async (it, i) => {
      const shape = await loadShape(shapeOf(it.model, it.collar), 10); if (dead) return;
      await document.fonts.load('900 40px "Big Shoulders Display"').catch(() => {});
      const cv = document.createElement('canvas'); paint(cv, shape, it);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mesh = new THREE.Mesh(shape.geo, cloth(tex)), b = shape.geo.boundingBox;
      mesh.position.set(-(b.min.x + b.max.x) / 2, -9.6 - b.max.y, -(b.min.z + b.max.z) / 2); racks[i].inner.add(mesh); racks[i].mesh = mesh;
    })).then(() => { if (!dead) el.classList.add('ready'); });

    const place = dt => {
      const W1 = unit(), W2 = W1 * .36;
      // Spring the rail position toward its target unless a finger holds it.
      if (st.held === null) { const a = (st.target - st.o) * 70 - st.v * 14; st.v += a * dt; st.o += st.v * dt; }
      racks.forEach((r, i) => {
        const d = i - st.o, ad = Math.abs(d), s = Math.sign(d), near = Math.min(ad, 1);
        const center = Math.round(st.o) === i, ease = 1 - near;
        r.flip += ((center && st.back ? Math.PI : 0) - r.flip) * Math.min(1, dt * 7);
        r.g.position.set(s * (near * W1 + Math.max(ad - 1, 0) * W2), 0, -near * 30 - Math.max(ad - 1, 0) * 4);
        r.g.rotation.y = -s * near * 1.32 + r.flip;
        // Each hanger lags behind the rail and swings back.
        const acc = -r.swing * 38 - r.swingV * 3.2 + (reduce ? 0 : st.v * (1.1 + i % 3 * .15));
        r.swingV += acc * dt; r.swing += r.swingV * dt; r.g.rotation.z = r.swing * .35; r.inner.rotation.x = r.swing * .12;
        r.g.scale.setScalar(.88 + ease * .12);
      });
      const c = Math.max(0, Math.min(items.length - 1, Math.round(st.o)));
      // The price tag hangs from the middle hanger: hand its screen position and swing to the page.
      const r = racks[c]; r.g.updateMatrixWorld(); tagAt.set(13, -11, 3); r.inner.localToWorld(tagAt); tagAt.project(cam);
      const still = Math.max(0, 1 - Math.abs(st.o - c) * 5) * (r.flip > .3 ? 0 : 1);
      el.style.setProperty('--tag-x', ((tagAt.x + 1) / 2 * el.clientWidth).toFixed(1) + 'px'); el.style.setProperty('--tag-y', ((1 - tagAt.y) / 2 * el.clientHeight).toFixed(1) + 'px');
      el.style.setProperty('--tag-r', (r.swing * 40 + st.v * -6).toFixed(2) + 'deg'); el.style.setProperty('--tag-o', still.toFixed(2));
      if (c !== st.cur) { st.cur = c; st.back = false; onIndex.current?.(c); }
    };
    const tagAt = new THREE.Vector3(); let prev = performance.now();
    const loop = now => { raf = requestAnimationFrame(loop); const dt = Math.min(.05, (now - prev) / 1000); prev = now; if (!visible) return;
      // Walk along the rack by itself until someone touches it.
      if (!reduce && st.held === null && !st.hover && !document.hidden && now - st.idle > 5000) { st.idle = now; st.target = (st.target + 1) % items.length; }
      place(dt); renderer.render(scene, cam); };

    const ro = new ResizeObserver(size); ro.observe(el);
    // Slide the rack in the first time it comes into view.
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !started) { started = true; if (reduce) st.o = st.target; } }, { threshold: .25 }); io.observe(el);
    const pick = e => {
      const r = el.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
      const hit = ray.intersectObjects(racks.map(x => x.mesh).filter(Boolean))[0]; return hit ? racks.findIndex(x => x.mesh === hit.object) : -1;
    };
    const down = e => { st.idle = performance.now() + 15000; st.from = Math.round(st.o); st.held = e.clientX; st.last = e.clientX; st.lastT = performance.now(); st.moved = 0; st.v = 0; el.setPointerCapture(e.pointerId); el.classList.add('grab'); };
    const move = e => {
      if (st.held === null) return; const dx = e.clientX - st.last, now = performance.now(), px = Math.max(140, el.clientWidth * .32);
      st.o = Math.max(-.6, Math.min(items.length - .4, st.o - dx / px)); st.v = -dx / px / Math.max(.008, (now - st.lastT) / 1000) * .5 + st.v * .5; st.last = e.clientX; st.lastT = now; st.moved += Math.abs(dx);
    };
    const up = e => {
      if (st.held === null) return; st.held = null; el.classList.remove('grab');
      if (st.moved < 6) { const i = pick(e); if (i >= 0 && i === st.cur) st.back = !st.back; else if (i >= 0) st.target = i; st.v = 0; return; }
      const fling = Math.abs(st.v) > 1.2 ? Math.sign(st.v) * .5 : 0; // a quick flick moves one more
      st.target = Math.max(0, Math.min(items.length - 1, Math.max(st.from - 2, Math.min(st.from + 2, Math.round(st.o + fling)))));
    };
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') st.hover = true; }); el.addEventListener('pointerleave', () => { st.hover = false; st.idle = performance.now(); });
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    api.current = { go: i => { if (Math.max(0, Math.min(items.length - 1, i)) !== st.target) st.idle = performance.now() + 10000; st.target = Math.max(0, Math.min(items.length - 1, i)); }, flip: () => { st.back = !st.back; } };
    raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); scene.traverse(o => { if (o.isMesh) { o.material.map?.dispose(); if (o.material !== metal && o.material !== wood) o.material.dispose(); } }); renderer.dispose(); renderer.domElement.remove(); };
  }, [items]);
  useEffect(() => { api.current?.go(index); }, [index]);
  return <div ref={host} className="lp-rack" role="region" aria-roledescription="rak contoh" aria-label="Contoh desain. Geser untuk melihat yang lain, ketuk jersey tengah untuk melihat punggung."
    tabIndex={0} onKeyDown={e => { if (e.key === 'ArrowRight') api.current?.go(index + 1); if (e.key === 'ArrowLeft') api.current?.go(index - 1); if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.current?.flip(); } }}>{children}</div>;
}
