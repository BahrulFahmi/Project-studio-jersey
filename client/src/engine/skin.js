// A skin is imported artwork for one pattern piece: vector paths and pictures in cm, origin at the lower left, y up.
import { assets } from './sheet.js';

const paths = new WeakMap();
export function path2d(item) {
  if (!paths.has(item)) {
    const p = new Path2D();
    for (const [op, ...a] of item.d) {
      if (op === 'M') p.moveTo(a[0], -a[1]); else if (op === 'L') p.lineTo(a[0], -a[1]);
      else if (op === 'C') p.bezierCurveTo(a[0], -a[1], a[2], -a[3], a[4], -a[5]); else p.closePath();
    }
    paths.set(item, p);
  }
  return paths.get(item);
}
function paintItem(c, it) {
  if (it.t === 'g') { const [a, b, cc, d, e, f] = it.m; c.save(); c.transform(a, -b, -cc, d, e, -f); it.kids.forEach(k => paintItem(c, k)); c.restore(); return; }
  if (it.t === 'i') { const a = assets.get(it.asset); if (a?.img?.complete && a.img.naturalWidth) c.drawImage(a.img, it.x, -it.y - it.h, it.w, it.h); return; }
  const p = path2d(it);
  if (it.f) { c.fillStyle = it.f; c.fill(p, 'evenodd'); } else if (it.s && it.sw > 0) { c.strokeStyle = it.s; c.lineWidth = it.sw; c.stroke(p); }
  if (it.kids) { c.save(); c.clip(p, 'evenodd'); it.kids.forEach(k => paintItem(c, k)); c.restore(); }
}
// Stretches the artwork to the piece so it follows the chosen size.
export function paintSkin(c, skin, box) {
  c.save(); c.translate(box[0], -box[1]); c.scale((box[2] - box[0]) / skin.w, (box[3] - box[1]) / skin.h);
  if (skin.fill) { c.fillStyle = skin.fill; c.fillRect(-2, -skin.h - 2, skin.w + 4, skin.h + 4); }
  skin.items.forEach(i => paintItem(c, i)); c.restore();
}
const walk = (items, f) => items.forEach(i => { f(i); if (i.kids) walk(i.kids, f); });
export function skinAssets(skin) { const out = []; walk(skin.items, i => i.asset && out.push(i.asset)); return out; }
