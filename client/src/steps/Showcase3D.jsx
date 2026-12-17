import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { loadShape, paint, stage, cloth } from './jersey3d.js';

// The hero jersey: turned by scroll and by dragging, repainted as the reader types.
export default function Showcase3D({ design, yaw = 0, shape: key = 'pendek-v', className, label }) {
  const host = useRef(null), api = useRef(null), last = useRef(design); last.current = design;
  useEffect(() => {
    let dead = false, raf = 0, visible = true;
    const el = host.current, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 10, 900); stage(renderer, scene, RoomEnvironment);
    const cv = document.createElement('canvas'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = cloth(tex);
    const turn = new THREE.Group(); scene.add(turn);
    const st = { yaw: 0, target: 0, drag: 0, dragV: 0, held: null, t0: performance.now(), shape: null, mesh: null, design: last.current };
    const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; fit(); };
    const fit = () => { if (!st.shape) return; const b = st.shape.geo.boundingBox, hgt = b.max.y - b.min.y, wid = b.max.x - b.min.x; const d = Math.max(hgt / 2 / Math.tan(cam.fov * Math.PI / 360), wid / 2 / Math.tan(cam.fov * Math.PI / 360) / cam.aspect) * 1.18; cam.position.set(0, 4, d); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); };
    const repaint = () => { if (st.shape && st.design) { paint(cv, st.shape, st.design); tex.needsUpdate = true; } };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = now => {
      raf = requestAnimationFrame(loop); if (!visible || !st.mesh) return;
      const t = (now - st.t0) / 1000;
      if (st.held === null) { st.drag += st.dragV; st.dragV *= .94; st.drag *= .985; }
      const sway = reduce ? 0 : Math.sin(t * .6) * .16;
      st.yaw += (st.target + st.drag + sway - st.yaw) * .08;
      turn.rotation.y = st.yaw; turn.position.y = reduce ? 0 : Math.sin(t * 1.1) * .8;
      renderer.render(scene, cam);
    };
    loadShape(key).then(async shape => {
      if (dead) return; st.shape = shape; const b = st.shape.geo.boundingBox, cy = (b.min.y + b.max.y) / 2;
      st.mesh = new THREE.Mesh(st.shape.geo, mat); st.mesh.position.y = -cy; turn.add(st.mesh);
      await document.fonts.load('900 40px "Big Shoulders Display"').catch(() => {});
      repaint(); size(); el.classList.add('ready');
    });
    const ro = new ResizeObserver(size); ro.observe(el);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(el);
    // Drag to turn; a flick keeps spinning and settles back.
    const down = e => { st.held = e.clientX; st.dragV = 0; el.setPointerCapture(e.pointerId); el.classList.add('grab'); };
    const move = e => { if (st.held === null) return; const d = (e.clientX - st.held) * .012; st.held = e.clientX; st.drag += d; st.dragV = d; };
    const up = () => { st.held = null; el.classList.remove('grab'); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    api.current = { set: d => { st.design = d; repaint(); }, yaw: y => { st.target = y; } };
    raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); renderer.dispose(); tex.dispose(); mat.dispose(); renderer.domElement.remove(); };
  }, [key]);
  useEffect(() => { api.current?.set(design); }, [design]);
  useEffect(() => { api.current?.yaw(yaw); }, [yaw]);
  return <div ref={host} className={'lp-3d ' + (className || '')} role="img" aria-label={label || 'Pratinjau 3D. Geser untuk memutar.'} />;
}
