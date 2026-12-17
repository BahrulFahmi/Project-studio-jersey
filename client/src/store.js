import { useSyncExternalStore } from 'react';
import { skinAssets } from './engine/skin.js';
import { doc, assets, loadModel, PRODUCTS, COLLARS, SIZES, model, regrade, fitText, fitPlayerText, isText, canDesign, isCollar, repairLayers, colorOf, inkFor, textMetrics, PIECES, collarsFor, fitCollar, rawKey, RAW } from './engine/sheet.js';

export const uid = () => Math.random().toString(36).slice(2, 9);
const FACTORY = {
  fabric: { material: 'mesh', wrinkleOn: true, wrinkle: 1.2, foldOn: true, fold: 1.3, texture: .7, knit: 1, bright: 1, contrast: 1, grad: '', gradFlip: false, wash: 'none', washPower: 60, washSize: 1, washPrints: false },
  scene: { bg: '#141822', backdropOn: true, wallShadow: true, gobo: 'polos', gInvert: false, gBright: 1, gContrast: 1, seed: 11, hdri: true, hdriPower: 1.15, hdriRot: 38, side: -40, height: 130, power: .9, quality: 2 },
  details: { hanger: false, label: true, labelShape: 'kecil' },
};
const TIP = { n: 0, w: .4, off: .3, color: '#f4f5f7', color2: '#151a24' };
const factory = () => structuredClone(FACTORY);
const DEF = 'jersey-studio-defaults';
function defaults() { const f = factory(); try { const d = JSON.parse(localStorage.getItem(DEF)); for (const k of Object.keys(f)) Object.assign(f[k], d?.[k]); } catch { /* keep factory values */ } return f; }
export function saveDefaults() { try { const { fabric, scene, details } = S(); localStorage.setItem(DEF, JSON.stringify({ fabric, scene, details })); toast('Pengaturan disimpan sebagai bawaan.'); } catch { toast('Browser menolak penyimpanan.'); } }
export function useDefaults(which) { if (which === 'factory') try { localStorage.removeItem(DEF); } catch { /* nothing stored */ } const d = which === 'factory' ? factory() : defaults(); change(s => Object.assign(s, d)); }

export function fresh(empty = false) {
  const L = 75, mk = o => ({ id: uid(), type: 'text', rot: 0, opacity: 100, visible: true, font: 'Big Shoulders Display', color: '#ffffff', x: 0, w: 10, ...o });
  doc.state = {
    v: 4, title: empty ? 'Desain baru' : 'Jersey Kota Tua', model: 'pendek', collar: 'v', size: 'M', unit: 'cm', colors: { body: '#1c3fae', sleeve: '#12245f', collar: '#f5c518', trim: '#12245f', rib: '#151a24' }, skins: {}, tip: { ...TIP }, player: { name: 'RAKA', number: '10' }, ...defaults(),
    roster: empty ? [] : [{ id: uid(), name: 'RAKA', number: '10', size: 'L' }, { id: uid(), name: 'DIMAS', number: '7', size: 'M' }, { id: uid(), name: 'YOGA', number: '1', size: 'XL' }],
    layers: [
      ...(empty ? [] : [mk({ name: 'Nama tim', text: 'KOTA TUA', piece: 'front', y: L - 27, h: 6.5 })]),
      mk({ type: 'number', piece: 'front', name: 'Nomor dada', x: 11, y: L - 18, h: 8, visible: false }),
      mk({ type: 'name', piece: 'back', y: L - 13, h: 8, visible: !empty }), mk({ type: 'number', piece: 'back', name: 'Nomor punggung', y: L - 34, h: 30, visible: !empty }),
    ],
  };
  doc.state.layers.forEach(fitText);
}

let version = 0, undo = [], redo = [], saved = ''; const subs = new Set();
export const ui = { sel: null, side: 'front', target: null, focus: null, view: innerWidth <= 820 ? '3d' : 'both', step: (h => h === 'login' ? 'admin' : /^(desain|pesanan|admin|produk|harga|kontak)$/.test(h) ? h : 'beranda')(location.hash.slice(1).split('/')[0]), tab: 'design', tool: 'select', inside: false, marks: true, ready: false, toast: '', dialog: null, project: null };
const emit = () => { version++; subs.forEach(f => f()); };
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export const useStudio = () => useSyncExternalStore(subscribe, () => version);
export const S = () => doc.state, selected = () => S()?.layers.find(l => l.id === ui.sel) || null;
export const setUi = o => { Object.assign(ui, o); emit(); };
let toastT; export function toast(t) { setUi({ toast: t }); clearTimeout(toastT); toastT = setTimeout(() => setUi({ toast: '' }), 3600); }

// edit() changes live; commit() records an undo step.
export function edit(fn) { fn(S()); emit(); }
export function commit() { const j = JSON.stringify(S()); if (j !== saved) { undo.push(saved); if (undo.length > 80) undo.shift(); redo = []; saved = j; autosave(); } emit(); }
export function change(fn) { fn(S()); commit(); }
async function travel(from, to) { if (!from.length) return; const next = JSON.parse(from.at(-1)); await loadModel(next.model, next.collar); to.push(saved); saved = from.pop(); doc.state = JSON.parse(saved); if (!selected()) ui.sel = null; autosave(); emit(); }
export const goUndo = () => travel(undo, redo), goRedo = () => travel(redo, undo), can = () => ({ undo: undo.length > 0, redo: redo.length > 0 });
function resetHistory() { undo = []; redo = []; saved = JSON.stringify(S()); ui.sel = null; }

// ---------- persistence: the working document plus named projects
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('jersey-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (mode, f) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = () => no(t.error); }); };
export const bundle = () => { const used = new Set([...S().layers.map(l => l.asset), ...Object.values(S().skins).flatMap(skinAssets)]); return { v: 4, state: S(), assets: [...assets].filter(([k]) => used.has(k)).map(([k, a]) => [k, a.src]) }; };
let saveT; function autosave() { clearTimeout(saveT); saveT = setTimeout(async () => { try { const b = JSON.stringify({ ...bundle(), state: JSON.parse(saved), project: ui.project }); await kv('readwrite', s => s.put(b, 'doc')); } catch { /* storage can be blocked; saving to a file still works */ } }, 500); }
export async function saveProject(thumb) { const id = ui.project || uid(); await kv('readwrite', s => s.put(JSON.stringify({ id, title: S().title, at: Date.now(), thumb, bundle: bundle() }), 'p:' + id)); setUi({ project: id }); autosave(); }
export async function listProjects() { const keys = (await kv('readonly', s => s.getAllKeys())).filter(k => String(k).startsWith('p:')), out = []; for (const k of keys) try { const { id, title, at, thumb } = JSON.parse(await kv('readonly', s => s.get(k))); out.push({ id, title, at, thumb }); } catch { /* unreadable entry */ } return out.sort((a, b) => b.at - a.at); }
export async function openProject(id) { const p = JSON.parse(await kv('readonly', s => s.get('p:' + id))); await open(p.bundle); setUi({ project: id }); }
export const deleteProject = id => kv('readwrite', s => s.delete('p:' + id));
export const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export function validBundle(b) { const s = b?.state; return !!(s && (s.v === 3 || s.v === 4) && PRODUCTS[s.model] && SIZES.includes(s.size) && Array.isArray(s.layers) && Array.isArray(s.roster) && s.colors && s.skins && s.fabric && s.scene && s.player && s.layers.every(l => PIECES.includes(l.piece))); }
function upgrade(s) { const f = factory(); for (const k of Object.keys(f)) s[k] = { ...f[k], ...s[k] }; s.v = 4; s.collar = COLLARS[s.collar] ? s.collar : s.model === 'basket' ? 'o' : 'v'; s.collar = fitCollar(s.model, s.collar); s.colors.trim ||= s.colors.sleeve; s.colors.rib ||= s.colors.collar; s.tip ||= { ...TIP }; return s; }
export async function open(b) {
  if (!validBundle(b)) throw new Error('File proyek tidak dikenali.');
  for (const [k, src] of b.assets || []) { if (!/^data:image\//.test(src)) continue; try { assets.set(k, { src, img: await loadImg(src) }); } catch { /* skip unreadable image */ } }
  const s = upgrade(b.state); await loadModel(s.model, s.collar); doc.state = s; repairLayers(); resetHistory(); autosave(); emit();
}
export async function newDesign() { await loadModel('pendek', 'v'); fresh(true); ui.project = null; resetHistory(); autosave(); emit(); }
export async function boot() {
  let b = null; try { b = JSON.parse(await kv('readonly', s => s.get('doc')) || 'null'); } catch { /* no saved work */ }
  await loadModel('pendek', 'v');
  if (b && validBundle(b)) { await open(b); ui.project = b.project || null; } else { fresh(); resetHistory(); }
  setUi({ ready: true });
}
// Changes the jersey type, collar or size, loading the 3D shape first when needed.
export async function setVariant(v) {
  const mk = v.model ?? S().model; const c = fitCollar(mk, v.collar ?? S().collar);
  const wait = !RAW[rawKey(mk, c)]; if (wait) toast('Memuat bentuk 3D…'); await loadModel(mk, c); if (wait) ui.toast = ''; change(() => regrade({ ...v, collar: c }));
}
export function go(step) { ui.step = step; if (location.hash !== '#' + step) history.pushState(null, '', '#' + step); scrollTo(0, 0); emit(); }

// ---------- layers
// The piece that new artwork lands on.
export const target = () => { const t = ui.target || ui.side; return model().pieces[t] && canDesign(t) ? t : 'front'; };
export function addLayer(o, width = 22) {
  const m = model(), piece = target(), b = m.pieces[piece].box;
  const l = { id: uid(), rot: 0, opacity: 100, visible: true, piece, x: 0, y: isCollar(piece) ? (b[1] + b[3]) / 2 : piece.startsWith('sleeve') ? b[3] * .45 : m.L * .55, color: inkFor(colorOf(piece)), color2: '#f5c518', inside: ui.inside || undefined, ...o };
  const k = Math.min(width, (b[2] - b[0]) * .6) / l.w; l.w *= k; l.h *= k; if (isCollar(piece)) { const q = Math.min(1, (b[3] - b[1]) * .72 / l.h); l.w *= q; l.h *= q; } S().layers.push(l); ui.sel = l.id; ui.tool = 'select'; commit();
}
export function addText() { const l = { type: 'text', text: 'TEKS', font: 'Big Shoulders Display' }, t = textMetrics(l); addLayer({ ...l, w: t.w, h: t.h }); }
export const addShape = k => addLayer({ type: 'shape', shape: k, w: k === 'garis' ? 20 : 12, h: k === 'garis' ? .8 : k === 'perisai' ? 14 : 12 }, k === 'garis' ? 20 : 12);
export async function addFiles(files) {
  for (const f of files) {
    if (!f.type.startsWith('image/')) { toast(`${f.name} bukan gambar. Pakai Impor pola untuk CDR.`); continue; }
    if (f.size > 12e6) { toast(`${f.name} lebih dari 12 MB.`); continue; }
    try {
      const src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }), img = await loadImg(src), id = uid();
      assets.set(id, { src, img }); addLayer({ type: 'image', asset: id, name: f.name.replace(/\.[^.]+$/, '').slice(0, 40), w: img.naturalWidth || 400, h: img.naturalHeight || 400 }, 12);
    } catch { toast(`${f.name} tidak bisa dibaca.`); }
  }
}
export function removeLayer() { if (selected()) change(s => { s.layers = s.layers.filter(l => l.id !== ui.sel); ui.sel = null; }); }
export function duplicate() { const l = selected(); if (l) change(s => { const n = { ...structuredClone(l), id: uid(), x: l.x + 2, y: l.y - 2 }; s.layers.splice(s.layers.indexOf(l) + 1, 0, n); ui.sel = n.id; }); }
export function reorder(l, d) { change(s => { const a = s.layers, i = a.indexOf(l), j = i + d; if (a[j]) [a[i], a[j]] = [a[j], a[i]]; }); }
export function setPlayer(o, live) { const f = s => { Object.assign(s.player, o); fitPlayerText(); }; live ? edit(f) : change(f); }
export { isText };
