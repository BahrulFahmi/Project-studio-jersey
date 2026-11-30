import { useEffect, useRef, useState } from 'react';
import { useStudio, ui, setUi, S, edit, change, commit, addFiles, addText, addShape, setVariant, target } from '../store.js';
import { createSheet, UNITS } from '../engine/patternCanvas.js';
import { getView } from '../engine/view3d.js';
import { PRODUCTS, COLLARS, SIZES, SHAPES, collarsFor, pieceName, isCollar } from '../engine/sheet.js';
import { Icon, IconBtn, Menu, Seg, Chips } from '../ui.jsx';
import Collars from './Collars.jsx';
import Selected from './Selected.jsx';

const AZ = { front: 0, side: Math.PI / 2, back: Math.PI };

export function PatternPane() {
  const v = useStudio(), ref = useRef(null), sheet = useRef(null), pick = useRef(null), [zoom, setZoom] = useState(4), [drop, setDrop] = useState(false), tool = (k, label, n) => <IconBtn n={n || k} label={label} aria-pressed={ui.tool === k} onClick={() => setUi({ tool: k })} />;
  useEffect(() => {
    sheet.current = createSheet(ref.current, { getSel: () => ui.sel, setSel: (id, piece) => setUi({ sel: id, ...(piece ? { target: piece } : {}), ...(piece === 'front' || piece === 'back' ? { side: piece } : {}) }), live: () => edit(() => {}), commit, onZoom: setZoom, mode: () => ({ inside: ui.inside, marks: ui.marks, hand: ui.tool === 'hand', target: target() }) });
    return () => sheet.current.destroy();
  }, []);
  useEffect(() => { sheet.current?.draw(); }, [v]);
  useEffect(() => { if (!ui.focus) return; isCollar(ui.focus.n) ? sheet.current.focus(ui.focus.n) : sheet.current.fit(); }, [ui.focus]);
  return <section className={'pane' + (drop ? ' drop' : '')} aria-label="Pola jahit" onDragOver={e => { e.preventDefault(); setDrop(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDrop(false); }} onDrop={e => { e.preventDefault(); setDrop(false); addFiles([...e.dataTransfer.files]); }}>
    <div className="pane-head"><h2>Pola jahit</h2><Seg label="Sisi kain" options={[[false, 'Luar'], [true, 'Dalam']]} value={ui.inside} onPick={k => setUi({ inside: k, sel: null })} /></div>
    <div className="pane-body"><canvas ref={ref} aria-label="Potongan pola jersey. Seret desain untuk memindahkan." />
      <div className="rail" role="toolbar" aria-label="Alat">
        {tool('select', 'Pilih')}{tool('hand', 'Tangan, geser lembar')}
        <IconBtn n="image" label="Gambar" onClick={() => pick.current.click()} /><IconBtn n="text" label="Teks" onClick={addText} />
        <Menu className="side" button={p => <IconBtn n="shape" label="Bentuk" {...p} />}>{Object.entries(SHAPES).map(([k, t]) => <button key={k} type="button" data-close onClick={() => addShape(k)}>{t}</button>)}</Menu>
      </div>
      <div className="rail units" role="group" aria-label="Satuan">{Object.keys(UNITS).map(u => <button key={u} type="button" aria-pressed={S().unit === u} onClick={() => change(s => { s.unit = u; })}>{u}</button>)}</div>
      <div className="float"><IconBtn n="minus" label="Perkecil pola" onClick={() => sheet.current.zoom(.8)} /><span className="num">{Math.round(zoom / 37.8 * 100)}%</span><IconBtn n="plus" label="Perbesar pola" onClick={() => sheet.current.zoom(1.25)} /><button type="button" className="txt" onClick={() => sheet.current.fit()}>Pas</button><IconBtn n="ruler" label="Tanda pola" aria-pressed={ui.marks} onClick={() => setUi({ marks: !ui.marks })} /></div>
      {drop && <div className="dropnote">Lepas gambar di {pieceName(target())}</div>}</div>
    <input ref={pick} type="file" accept="image/*" multiple hidden onChange={async e => { await addFiles([...e.target.files]); pick.current.value = ''; }} />
  </section>;
}

export function ViewPane() {
  useStudio(); const ref = useRef(null), [spin, setSpin] = useState(false), [tip, setTip] = useState(() => { try { return !localStorage.getItem('jersey-tip'); } catch { return true; } }), s = S(), d = s.details;
  useEffect(() => { const view = getView(), el = ref.current; el.prepend(view.host); view.sync(); return () => { view.orbit.autoRotate = false; view.host.remove(); }; }, []);
  const side = k => { setUi({ side: k, target: k === 'side' ? 'sleeveL' : k }); getView().frameCam(AZ[k], .05); };
  const closeTip = () => { setTip(false); try { localStorage.setItem('jersey-tip', '1'); } catch { /* shown again next time */ } };
  return <section className="pane" aria-label="Pratinjau 3D">
    <div className="pane-head"><h2>Pratinjau 3D</h2><select aria-label="Kualitas pratinjau" value={s.scene.quality} onChange={e => change(x => { x.scene.quality = +e.target.value; })}><option value={1}>Cepat</option><option value={1.5}>Sedang</option><option value={2}>Tajam</option></select><Seg label="Arah pandang" options={[['front', 'Depan'], ['back', 'Belakang'], ['side', 'Samping']]} value={ui.side} onPick={side} /></div>
    <div className="pane-body" ref={ref}>
      <div className="model-chip"><Menu right className="models" button={p => <button type="button" className="chipbtn" {...p}><span><b>{PRODUCTS[s.model].name}</b><small>{COLLARS[s.collar].name}, ukuran {s.size}</small></span><Icon n="down" /></button>}>
        <h3>Model</h3><Chips label="Model jersey" options={Object.entries(PRODUCTS).map(([k, p]) => [k, p.name])} value={s.model} onPick={k => setVariant({ model: k })} />
        <h3>Kerah</h3><Collars options={collarsFor(s.model)} value={s.collar} onPick={k => setVariant({ collar: k })} />
        <h3>Ukuran</h3><Chips label="Ukuran" options={SIZES.map(z => [z, z])} value={s.size} onPick={k => setVariant({ size: k })} />
      </Menu></div>
      <Selected />
      {tip && <div className="tip" role="note"><b>Ini 3D, gerakkan</b><span>Seret untuk memutar, gulir untuk memperbesar</span><IconBtn n="x" label="Tutup" onClick={closeTip} /></div>}
      <div className="float"><IconBtn n="spin" label="Putar otomatis" aria-pressed={spin} onClick={() => { getView().orbit.autoRotate = !spin; setSpin(!spin); }} /><button type="button" className="txt" onClick={() => { getView().frameCam(); }}>Atur ulang</button><IconBtn n="tag" label="Label leher" aria-pressed={d.label} onClick={() => change(x => { x.details.label = !x.details.label; })} /><IconBtn n="hanger" label="Gantungan" aria-pressed={d.hanger} disabled={s.model === 'basket'} onClick={() => change(x => { x.details.hanger = !x.details.hanger; })} /></div>
    </div>
  </section>;
}
