import { useState } from 'react';
import { useStudio, S, selected, edit, change, commit, duplicate, removeLayer } from '../store.js';
import { FONTS, model, isText, fitText, bounds, layerLabel, pieceName, canDesign, isCollar } from '../engine/sheet.js';
import { fmt, UNITS } from '../engine/patternCanvas.js';
import { Btn, Field, Icon, Pick, Seg, Slider, Swatches, Toggle } from '../ui.jsx';

const PLACES = [
  ['Dada tengah', m => ['front', 0, m.L - 25 * m.ky]], ['Logo dada kiri', m => ['front', 11 * m.kx, m.L - 17 * m.ky, 9]], ['Logo dada kanan', m => ['front', -11 * m.kx, m.L - 17 * m.ky, 9]], ['Depan bawah', m => ['front', 0, 14 * m.ky]], ['Punggung', m => ['back', 0, m.L - 24 * m.ky]], ['Tengkuk', m => ['back', 0, m.L - 7 * m.ky, 8]],
  ['Lengan kanan', m => ['sleeveR', 0, m.pieces.sleeveR.box[3] * .5, 10]], ['Lengan kiri', m => ['sleeveL', 0, m.pieces.sleeveL.box[3] * .5, 10]], ['Label dalam', m => ['back', 0, m.L - 9 * m.ky, 6, true]],
];
// Places that exist on the current collar.
function collarPlaces(m) {
  const at = (n, k) => () => { const b = m.pieces[n].box; return [n, b[2] * k, (b[1] + b[3]) / 2]; };
  if (m.pieces.hoodL) { const mid = n => () => { const b = m.pieces[n].box; return [n, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 10]; }; return [['Tudung kanan', mid('hoodR')], ['Tudung kiri', mid('hoodL')]]; }
  if (m.pieces.leaf) return [['Daun kerah kanan', at('leaf', .74)], ['Daun kerah kiri', at('leaf', -.74)], ['Daun kerah belakang', at('leaf', 0)], ['Kaki kerah', at('stand', 0)]];
  if (m.pieces.stand) return [['Kerah kanan', at('stand', .62)], ['Kerah kiri', at('stand', -.62)], ['Kerah belakang', at('stand', 0)]];
  return [['Kerah depan kanan', at('ribF', -.45)], ['Kerah depan kiri', at('ribF', .45)], ['Kerah belakang', at('ribB', 0)]];
}
function Num({ label, value, onSet }) {
  const [k, d] = UNITS[S().unit], shown = (value * k).toFixed(d);
  const done = e => { const v = parseFloat(e.target.value); if (isFinite(v) && e.target.value !== shown) { onSet(v / k); commit(); } };
  return <Field label={label}><input key={shown} type="number" step={d ? .1 : 1} defaultValue={shown} onBlur={done} onKeyDown={e => e.key === 'Enter' && e.target.blur()} /></Field>;
}

// Everything that belongs to the chosen element, floating over the 3D preview.
export default function Selected() {
  useStudio(); const l = selected(), [open, setOpen] = useState(true), [crop, setCrop] = useState(false); if (!l) return null;
  const live = f => edit(() => f(l)), once = f => change(() => f(l)), auto = l.type === 'name' || l.type === 'number', txt = isText(l), img = l.type === 'image', b = model().pieces[l.piece].box, refit = f => live(x => { f(x); fitText(x); });
  const scale = k => { l.w *= k; l.h *= k; if (auto) fitText(l); }, set = k => v => live(x => { x[k] = v; }), setCropAt = i => v => live(x => { const c = [...(x.crop || [0, 0, 0, 0])], w0 = 1 - c[0] - c[2], h0 = 1 - c[1] - c[3]; c[i] = Math.min(v / 100, .95 - c[(i + 2) % 4]); x.w *= (1 - c[0] - c[2]) / w0; x.h *= (1 - c[1] - c[3]) / h0; x.crop = c; });
  return <div className="selected"><button type="button" className="sel-head" aria-expanded={open} onClick={() => setOpen(!open)}><span><b>{layerLabel(l)}</b><small>{pieceName(l.piece)}{l.inside ? ', sisi dalam' : ''}</small></span><Icon n={open ? 'up' : 'down'} /></button>
    {open && <div className="sel-body">
      {l.type === 'text' && <textarea aria-label="Isi teks" rows={2} value={l.text} onChange={e => live(x => { const n = x.text.split('\n').length; x.text = e.target.value; x.h *= x.text.split('\n').length / n; fitText(x); })} onBlur={commit} />}
      {txt && <>
        <Pick label="Font" value={l.font} options={FONTS.map(([f, t]) => [f, t])} onPick={v => once(x => { x.font = v; fitText(x); })} />
        <div className="row tight">{[['bold', 'B', 'Tebal'], ['italic', 'I', 'Miring'], ['upper', 'AA', 'Huruf besar']].map(([k, t, n]) => <Btn key={k} kind="small" aria-label={n} title={n} aria-pressed={!!l[k]} onClick={() => once(x => { x[k] = !x[k]; fitText(x); })}>{t}</Btn>)}</div>
        <Slider label="Jarak huruf" min={-10} max={60} value={l.spacing || 0} onLive={v => refit(x => { x.spacing = v; })} />
        {l.type === 'text' && <><Slider label="Jarak baris" min={.7} max={2} step={.05} value={l.lineHeight || 1} show={v => v.toFixed(2)} onLive={v => refit(x => { x.lineHeight = v; })} /><Slider label="Lengkung" min={-300} max={300} step={5} value={l.arc || 0} show={v => v + '°'} onLive={v => live(x => { const k = x.w; x.arc = v; fitText(x); const q = Math.min(1, k * 1.6 / x.w); x.w *= q; x.h *= q; })} /></>}
      </>}
      {l.type === 'shape' && l.shape === 'kotak' && <Slider label="Sudut bulat" min={0} max={8} step={.2} value={l.radius || 0} show={fmt} onLive={set('radius')} />}
      {!img && <>
        <Seg label="Isian" options={[[false, 'Polos'], [true, 'Gradasi']]} value={!!l.grad} onPick={v => once(x => { x.grad = v; x.color2 ||= '#f5c518'; })} />
        <Swatches label="Warna" value={l.color} onLive={set('color')} />
        {l.grad && <><Swatches label="Warna kedua" value={l.color2} onLive={set('color2')} /><div className="row tight"><Btn kind="small" onClick={() => once(x => { [x.color, x.color2] = [x.color2, x.color]; })}>Tukar warna</Btn><Btn kind="small" aria-pressed={l.gradType === 'radial'} onClick={() => once(x => { x.gradType = x.gradType === 'radial' ? 'linear' : 'radial'; })}>Radial</Btn></div>{l.gradType !== 'radial' && <Slider label="Sudut" min={-180} max={180} value={l.gradAngle || 0} show={v => v + '°'} onLive={set('gradAngle')} />}</>}
        <Toggle label="Garis saja" checked={!!l.outline} onChange={v => once(x => { x.outline = v; })} />
        {l.outline && <><Slider label="Tebal garis" min={.1} max={3} step={.1} value={l.thick ?? .4} show={fmt} onLive={set('thick')} />{l.type === 'shape' && <Toggle label="Putus-putus" checked={!!l.dashed} onChange={v => once(x => { x.dashed = v; })} />}</>}
        {txt && !l.outline && <><Toggle label="Garis luar" checked={!!l.stroke} onChange={v => once(x => { x.stroke = v ? '#151a24' : undefined; })} />{l.stroke && <><Swatches label="Warna garis luar" value={l.stroke} onLive={set('stroke')} /><Slider label="Tebal luar" min={.1} max={1.5} step={.05} value={l.strokeW ?? .35} show={fmt} onLive={set('strokeW')} /></>}</>}
      </>}
      {img && <>
        <div className="row tight"><Btn kind="small" aria-pressed={!!l.invert} onClick={() => once(x => { x.invert = !x.invert; })}>Balik warna</Btn><Btn kind="small" aria-pressed={crop} onClick={() => setCrop(!crop)}>Potong</Btn><Btn kind="small" onClick={() => once(x => { Object.assign(x, { hue: 0, sat: 100, tint: undefined, invert: false, halftone: 0 }); })}>Warna asli</Btn></div>
        {crop && ['Kiri', 'Atas', 'Kanan', 'Bawah'].map((t, i) => <Slider key={t} label={'Potong ' + t.toLowerCase()} min={0} max={90} value={Math.round((l.crop?.[i] || 0) * 100)} show={v => v + '%'} onLive={setCropAt(i)} />)}
        <Slider label="Rona" min={-180} max={180} value={l.hue || 0} show={v => v + '°'} onLive={set('hue')} /><Slider label="Saturasi" min={0} max={200} value={l.sat ?? 100} show={v => v + '%'} onLive={set('sat')} />
        <Toggle label="Isi satu warna" checked={!!l.tint} onChange={v => once(x => { x.tint = v ? '#ffffff' : undefined; })} />{l.tint && <Swatches label="Warna isi" value={l.tint} onLive={set('tint')} />}
        <Toggle label="Halftone" checked={!!l.halftone} onChange={v => once(x => { x.halftone = v ? 60 : 0; })} />{l.halftone > 0 && <Slider label="Ukuran titik" min={5} max={100} value={l.halftone} onLive={set('halftone')} />}
      </>}
      <Slider label="Opasitas" min={5} max={100} value={l.opacity} show={v => v + '%'} onLive={set('opacity')} />
      {(l.piece === 'front' || l.piece === 'back') && !l.inside && <Toggle label="Sambung lewat jahitan" checked={!!l.wrap} onChange={v => once(x => { x.wrap = v; })} />}
      <h4>Taruh di</h4><div className="chips tight">{[...PLACES, ...collarPlaces(model())].filter(([, f]) => canDesign(f(model())[0])).map(([t, f]) => <button key={t} className="chip" type="button" onClick={() => change(() => { const [p, x, y, w, inside] = f(model()); Object.assign(l, { piece: p, x, y, rot: 0, inside: inside || undefined }); if (isCollar(p)) { const bx = model().pieces[p].box, hh = (bx[3] - bx[1]) * .72; const ww = p.startsWith('rib') ? (bx[2] - bx[0]) * .8 : 11; if (l.h > hh) scale(hh / l.h); if (l.w > ww) scale(ww / l.w); } else if (w && !auto) scale(w / l.w); })}>{t}</button>)}<button className="chip" type="button" onClick={() => once(x => { const W = b[2] - b[0], H = b[3] - b[1]; x.rot = 0; x.x = 0; x.y = (b[1] + b[3]) / 2; if (x.type === 'shape') { x.w = W; x.h = H; } else { const k = x.type === 'image' ? Math.max(W / x.w, H / x.h) : Math.min(W / x.w, H / x.h); scale(k); } })}>Penuhi potongan</button></div>
      <h4>Ukuran dan letak</h4>
      <div className="two"><Num label="Lebar" value={l.w} onSet={v => scale(Math.max(.2, v) / l.w)} /><Num label="Tinggi" value={l.h} onSet={v => { v = Math.max(.2, v); if (l.type === 'shape') l.h = v; else scale(v / l.h); }} /><Num label="Dari tengah" value={l.x} onSet={v => { l.x = v; }} /><Num label="Dari atas" value={b[3] - l.y - bounds(l)[1]} onSet={v => { l.y = b[3] - v - bounds(l)[1]; }} /></div>
      <Slider label="Putar" min={-180} max={180} value={l.rot} show={v => v + '°'} onLive={set('rot')} />
      <div className="row tight"><Btn kind="small" onClick={() => once(x => { x.rot = ((x.rot - 90 + 180) % 360 + 360) % 360 - 180; })}>↺ 90°</Btn><Btn kind="small" onClick={() => once(x => { x.rot = ((x.rot + 90 + 180) % 360 + 360) % 360 - 180; })}>↻ 90°</Btn><Btn kind="small" onClick={() => once(x => { x.x = 0; })}>Tengah</Btn></div>
      <div className="row tight"><Btn kind="small" onClick={() => once(x => { x.x = b[0] + bounds(x)[0]; })}>Rata kiri</Btn><Btn kind="small" onClick={() => once(x => { x.x = b[2] - bounds(x)[0]; })}>Rata kanan</Btn><Btn kind="small" onClick={() => once(x => { x.y = (b[1] + b[3]) / 2; })}>Tengah tegak</Btn></div>
      <div className="row tight"><Btn kind="small" onClick={() => once(x => { x.flipX = !x.flipX; })}>Cermin</Btn><Btn kind="small" onClick={() => once(x => { x.flipY = !x.flipY; })}>Balik</Btn><Btn kind="small" onClick={duplicate}>Duplikat</Btn><Btn kind="small danger" onClick={removeLayer}>Hapus</Btn></div>
    </div>}
  </div>;
}
