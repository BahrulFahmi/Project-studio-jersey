import { useRef } from 'react';
import { useStudio, ui, setUi, S, edit, change, commit, setVariant, setPlayer, addText, addFiles, reorder, target, saveDefaults, useDefaults as applyDefaults } from '../store.js';
import { COLLARS, FONTS, LABELS, collarsFor, model, livePieces, canDesign, fitText, layerLabel, pieceName } from '../engine/sheet.js';
import { Btn, Field, Icon, IconBtn, Pick, Sect, Seg, Slider, Swatches, Toggle } from '../ui.jsx';
import Collars from '../components/Collars.jsx';
import Pattern from '../components/Pattern.jsx';
import { PatternPane, ViewPane } from '../components/Stage.jsx';

const MATERIAL = [['mesh', 'Mesh olahraga'], ['pique', 'Piqué'], ['katun', 'Katun'], ['rib', 'Rib'], ['fleece', 'Fleece']];
const WASH = [['none', 'Tanpa'], ['stone', 'Stone wash'], ['acid', 'Acid wash'], ['tie', 'Tie-dye']];
const GOBO = [['polos', 'Tanpa'], ['jendela', 'Jendela'], ['lengkung', 'Jendela lengkung'], ['jendelaDaun', 'Jendela dan daun'], ['sorot', 'Sorot'], ['kerai', 'Kerai'], ['bilah', 'Kerai lembut'], ['garis', 'Garis cahaya'], ['daun', 'Bayangan daun'], ['palem', 'Daun palem']];
const BACKDROPS = [['Gelap', '#141822'], ['Abu', '#8b93a3'], ['Terang', '#e3e6ed'], ['Putih', '#f4f3f0'], ['Biru', '#2b4b8f'], ['Hijau', '#335e50'], ['Krem', '#d9cdb8']];
const n2 = v => v.toFixed(2), setIn = part => k => v => edit(s => { s[part][k] = v; }), putIn = part => k => v => change(s => { s[part][k] = v; });

function Artwork() {
  const pick = useRef(null);
  return <Sect title="Desain">
    <Pick label="Taruh di" value={target()} options={livePieces().filter(canDesign).map(n => [n, pieceName(n)])} onPick={k => setUi({ target: k, focus: { n: k }, sel: null, ...(k === 'front' || k === 'back' ? { side: k } : {}) })} />
    <div className="row"><Btn onClick={() => pick.current.click()}><Icon n="image" /> Gambar</Btn><Btn onClick={addText}><Icon n="text" /> Teks</Btn></div>
    <input ref={pick} type="file" accept="image/*" multiple hidden onChange={async e => { await addFiles([...e.target.files]); pick.current.value = ''; }} /><Pattern />
  </Sect>;
}

function Layers() {
  const a = [...S().layers].reverse(), tag = { text: 'TXT', name: 'NAMA', number: 'NO', image: 'IMG', shape: 'BTK' };
  return <Sect title="Layer" extra={<span className="muted">{a.length}</span>}>{a.length ? <ul className="layers">{a.map(l => <li key={l.id} className={'layer' + (l.id === ui.sel ? ' on' : '') + (l.visible ? '' : ' off')}>
    <IconBtn n={l.visible ? 'eye' : 'off'} label={`${l.visible ? 'Sembunyikan' : 'Tampilkan'} ${layerLabel(l)}`} onClick={() => change(() => { l.visible = !l.visible; })} />
    <button className="pickl" aria-pressed={l.id === ui.sel} onClick={() => setUi({ sel: l.id === ui.sel ? null : l.id, inside: !!l.inside })}><span className="type">{tag[l.type]}</span><span className="nm">{layerLabel(l)}<small>{pieceName(l.piece)}{l.inside ? ', dalam' : ''}</small></span></button>
    <IconBtn n="up" label={`Naikkan ${layerLabel(l)}`} onClick={() => reorder(l, 1)} /><IconBtn n="down" label={`Turunkan ${layerLabel(l)}`} onClick={() => reorder(l, -1)} />
  </li>)}</ul> : <p className="note">Belum ada elemen.</p>}</Sect>;
}

function Collar() {
  const s = S(), t = s.tip, live = k => v => edit(x => { x.tip[k] = v; });
  return <Sect title="Kerah"><Collars options={collarsFor(s.model)} value={s.collar} onPick={k => setVariant({ collar: k })} />
    <Swatches label="Warna kerah" value={s.colors.collar} onLive={v => edit(x => { x.colors.collar = v; })} />
    <Pick label="Garis kerah" value={String(t.n)} options={[['0', 'Tanpa'], ['1', '1 garis'], ['2', '2 garis'], ['3', '3 garis']]} onPick={v => change(x => { x.tip.n = +v; })} />
    {t.n > 0 && <><Swatches label="Warna garis" value={t.color} onLive={live('color')} />{t.n > 1 && <Swatches label="Warna garis kedua" value={t.color2} onLive={live('color2')} />}<Slider label="Tebal garis" min={.1} max={1.5} step={.05} value={t.w} show={v => v.toFixed(2) + ' cm'} onLive={live('w')} /><Slider label="Jarak dari tepi" min={0} max={2} step={.05} value={t.off} show={v => v.toFixed(2) + ' cm'} onLive={live('off')} /></>}
    <p className="note">Gambar, teks, dan bentuk juga bisa ditaruh di kerah: pilih bagian kerah di "Taruh di", atau klik potongannya di pola.</p></Sect>;
}

function Player() {
  const s = S(), pl = s.player, marks = s.layers.filter(l => l.type === 'name' || l.type === 'number'), backs = marks.filter(l => l.piece === 'back'), chest = s.layers.find(l => l.type === 'number' && l.piece === 'front'), ink = backs[0] || marks[0];
  return <Sect title="Nama dan nomor" fold={false}>
    <div className="two">
      <Field label="Nama punggung"><input value={pl.name} maxLength={24} onChange={e => setPlayer({ name: e.target.value.toUpperCase() }, true)} onBlur={commit} /></Field>
      <Field label="Nomor"><input value={pl.number} inputMode="numeric" maxLength={3} onChange={e => setPlayer({ number: e.target.value.replace(/\D/g, '') }, true)} onBlur={commit} /></Field>
    </div>
    {backs.length > 0 && <Toggle label="Tampil di punggung" checked={backs.some(l => l.visible)} onChange={v => change(() => backs.forEach(l => { l.visible = v; }))} />}
    {chest && <Toggle label="Nomor di dada" checked={chest.visible} onChange={v => change(() => { chest.visible = v; })} />}
    {ink && <><Pick label="Font" value={ink.font} options={FONTS.map(([f, t]) => [f, t])} onPick={v => change(() => marks.forEach(l => { l.font = v; fitText(l); }))} /><Swatches label="Warna nama dan nomor" value={ink.color} onLive={v => edit(() => marks.forEach(l => { l.color = v; }))} /></>}
    <p className="note">Daftar semua pemain diisi di Pesanan.</p>
  </Sect>;
}

function Fabric() {
  const s = S(), c = s.colors, f = s.fabric, set = k => v => edit(x => { x.colors[k] = v; }), live = setIn('fabric'), put = putIn('fabric'), basket = model().sleeveless, neck = COLLARS[s.collar].neck;
  return <Sect title="Warna kain">
    <Swatches label="Badan" value={c.body} onLive={set('body')} />
    {!basket && <Swatches label="Lengan" value={c.sleeve} onLive={set('sleeve')} />}
    {model().jacket && <Swatches label="Rib pinggang dan manset" value={c.rib || c.collar} onLive={set('rib')} />}
    {(neck === 'polo' || neck === 'stand') && <Swatches label={neck === 'polo' ? 'Plaket kancing' : 'Resleting'} value={c.trim} onLive={set('trim')} />}
    <div className="row-field field"><span>Jenis warna</span><Seg label="Jenis warna" options={[[false, 'Polos'], [true, 'Gradasi']]} value={!!f.grad} onPick={v => put('grad')(v ? '#12245f' : '')} /></div>
    {f.grad && <><Swatches label="Warna gradasi" value={f.grad} onLive={live('grad')} /><Toggle label="Balik arah" checked={f.gradFlip} onChange={put('gradFlip')} /></>}
    <Pick label="Cucian" value={f.wash} options={WASH} onPick={put('wash')} />
    {f.wash !== 'none' && <><Slider label="Kekuatan" min={5} max={100} value={f.washPower} show={v => v + '%'} onLive={live('washPower')} /><Slider label="Ukuran noda" min={.4} max={2.5} step={.1} value={f.washSize} show={v => '×' + v.toFixed(1)} onLive={live('washSize')} /><Toggle label="Cuci sablon juga" checked={f.washPrints} onChange={put('washPrints')} /></>}
    {(s.skins.front || s.skins.back) && <p className="note">Potongan yang memakai pola impor mengikuti warna pola itu.</p>}
  </Sect>;
}

function Appearance() {
  const f = S().fabric, live = setIn('fabric'), put = putIn('fabric');
  return <Sect title="Tampilan">
    <Pick label="Bahan" value={f.material} options={MATERIAL} onPick={put('material')} />
    <Toggle label="Bayangan lipatan" checked={f.foldOn} onChange={put('foldOn')} /><Toggle label="Kerutan kain" checked={f.wrinkleOn} onChange={put('wrinkleOn')} />
    <Slider label="Kerutan" min={0} max={1.6} step={.05} value={f.wrinkle} show={n2} disabled={!f.wrinkleOn} onLive={live('wrinkle')} />
    <Slider label="Bayangan" min={0} max={2} step={.05} value={f.fold} show={n2} disabled={!f.foldOn} onLive={live('fold')} />
    <Slider label="Tekstur" min={0} max={2} step={.05} value={f.texture} show={n2} onLive={live('texture')} />
    <Slider label="Ukuran rajut" min={.4} max={3} step={.1} value={f.knit} show={v => '×' + v.toFixed(1)} onLive={live('knit')} />
    <Slider label="Terang" min={.5} max={1.6} step={.01} value={f.bright} show={n2} onLive={live('bright')} />
    <Slider label="Kontras" min={.5} max={1.6} step={.01} value={f.contrast} show={n2} onLive={live('contrast')} />
  </Sect>;
}

function KeyLight() {
  const c = S().scene, live = setIn('scene');
  return <Sect title="Cahaya utama" fold><Slider label="Arah" min={-90} max={90} value={c.side} show={v => v + '°'} onLive={live('side')} /><Slider label="Tinggi" min={0} max={220} step={5} value={c.height} show={v => v + ' cm'} onLive={live('height')} /><Slider label="Kuat" min={.2} max={2} step={.05} value={c.power} show={n2} onLive={live('power')} /></Sect>;
}

const Defaults = () => <Sect title="Pengaturan bawaan"><Btn kind="wide" onClick={() => applyDefaults('saved')}>Kembali ke bawaan tersimpan</Btn><div className="row"><Btn onClick={saveDefaults}>Jadikan bawaan</Btn><Btn onClick={() => applyDefaults('factory')}>Setelan awal</Btn></div></Sect>;

function Scene() {
  const s = S(), c = s.scene, d = s.details, live = setIn('scene'), put = putIn('scene'), det = putIn('details');
  return <>
    <Sect title="Latar">
      <Toggle label="Cahaya studio (HDRI)" checked={c.hdri} onChange={put('hdri')} />
      <Slider label="Kekuatan HDRI" min={0} max={3} step={.05} value={c.hdriPower} show={n2} disabled={!c.hdri} onLive={live('hdriPower')} /><Slider label="Putar HDRI" min={-180} max={180} value={c.hdriRot} show={v => v + '°'} disabled={!c.hdri} onLive={live('hdriRot')} />
      <Toggle label="Latar studio" checked={c.backdropOn} onChange={put('backdropOn')} />
      {c.backdropOn && <>
        <Swatches label="Warna latar" colors={BACKDROPS} value={c.bg} onLive={live('bg')} /><Toggle label="Bayangan di latar" checked={c.wallShadow} onChange={put('wallShadow')} /><Pick label="Cahaya latar" value={c.gobo} options={GOBO} onPick={put('gobo')} />
        {c.gobo !== 'polos' && <><Toggle label="Balik cahaya" checked={c.gInvert} onChange={put('gInvert')} /><Btn kind="wide" onClick={() => put('seed')(Math.floor(Math.random() * 9e4) + 10)}>Pola lain</Btn></>}
        <Slider label="Terang latar" min={.4} max={1.6} step={.02} value={c.gBright} show={n2} onLive={live('gBright')} /><Slider label="Kontras latar" min={0} max={2} step={.05} value={c.gContrast} show={n2} onLive={live('gContrast')} />
      </>}
    </Sect>
    <KeyLight />
    <Sect title="Gantungan"><Toggle label="Tampilkan gantungan" checked={d.hanger} onChange={det('hanger')} />{s.model === 'basket' && <p className="note">Gantungan tidak dipakai di model basket.</p>}</Sect>
    <Sect title="Detail"><Toggle label="Label leher" checked={d.label} onChange={det('label')} />{d.label && <Pick label="Bentuk label" value={d.labelShape} options={Object.entries(LABELS).map(([k, [t]]) => [k, t])} onPick={det('labelShape')} />}<Toggle label="Tanda pola" checked={ui.marks} onChange={v => setUi({ marks: v })} /></Sect>
    <Defaults />
  </>;
}

export default function Editor() {
  useStudio();
  return <div className={'editor ' + ui.view}>
    {ui.view !== '3d' && <PatternPane />}{ui.view !== 'pattern' && <ViewPane />}
    <aside className="side-panel" aria-label="Pengaturan">
      <div className="tabs" role="tablist">{[['design', 'Desain'], ['scene', 'Suasana']].map(([k, t]) => <button key={k} role="tab" type="button" aria-selected={ui.tab === k} onClick={() => setUi({ tab: k })}>{t}</button>)}</div>
      <div className="tab-body">{ui.tab === 'design' ? <><Artwork /><Layers /><Collar /><Player /><Fabric /><Appearance /><KeyLight /><Defaults /></> : <Scene />}</div>
    </aside>
  </div>;
}
