import { useRef, useState } from 'react';
import { useStudio, ui, setUi, S, change, go, goUndo, goRedo, can, toast, bundle, open, newDesign, saveProject } from '../store.js';
import { PRODUCTS, COLLARS, assets, livePieces, pieceName, model, halvesOf } from '../engine/sheet.js';
import { getView } from '../engine/view3d.js';
import { download, slug, toBlob, buildZip, specHtml, zip, withDpi } from '../engine/exporter.js';
import { Btn, Icon, IconBtn, Menu, Seg } from '../ui.jsx';

export const name = () => slug(`${S().title}-${S().model}-${S().size}`);
const AZ = { front: .3, side: Math.PI / 2, back: Math.PI };

export default function Header() {
  useStudio(); const s = S(), h = can(), bar = useRef(null), pick = useRef(null), [work, setWork] = useState('');
  const run = async (t, f) => { setWork(t); await new Promise(r => setTimeout(r, 70)); try { await f(p => { if (bar.current) bar.current.style.width = p * 100 + '%'; }); } catch (e) { toast('Gagal: ' + (e.message || 'coba lagi')); } setWork(''); };
  const snap = () => run('Merender foto…', async () => { download(await toBlob(await getView().shot(1600, 2000, { passes: 8 })), name() + '.png'); toast('Foto 3D tersimpan.'); });
  // Saves a project file on the computer first (the save dialog needs the click), then keeps a copy in the project list.
  const save = async () => {
    const where = await download(new Blob([JSON.stringify(bundle())], { type: 'application/json' }), name() + '.jersey.json');
    try { const t = document.createElement('canvas'); t.width = 200; t.height = 200; t.getContext('2d').drawImage(await getView().shot(400, 400, { az: .3, bg: '#e3e6ed' }), 0, 0, 200, 200); await saveProject(t.toDataURL('image/jpeg', .8)); } catch { /* the file on the computer is the copy that matters */ }
    if (where === 'cancelled') toast('Tidak disimpan ke komputer. Salinan tetap ada di Proyek Anda.');
  };
  const png = () => run('Menyiapkan PNG…', async () => { const { sheetCanvas } = await import('../engine/vector.js'); for (const dpi of [150, 100, 72]) try { const b = await toBlob(sheetCanvas(dpi / 2.54)); download(new Blob([await withDpi(b, dpi)], { type: 'image/png' }), `${name()}-${dpi}dpi.png`); return toast(`Pola tersimpan, ${dpi} DPI.`); } catch { /* try a smaller size */ } throw new Error('pola terlalu besar untuk browser ini'); });
  const svg = () => run('Menyiapkan SVG…', async () => { const { toSvg } = await import('../engine/vector.js'); download(await toSvg(), name() + '.svg'); toast('Pola tersimpan.'); });
  const cdr = () => run('Menyiapkan CDR…', async () => {
    const [{ sheetObjects, sheetCanvas }, { writeCdr }] = await Promise.all([import('../engine/vector.js'), import('../engine/cdrWrite.js')]);
    const o = await sheetObjects(), thumb = new Uint8Array(await (await toBlob(sheetCanvas(256 / (o.h / 10), true))).arrayBuffer()), { blob, warnings } = await writeCdr(o, assets, thumb); download(blob, name() + '.cdr'); toast(warnings[0] || 'Pola tersimpan.');
  });
  const pieces = () => run('Menyiapkan file cetak…', async step => { const { toSvg } = await import('../engine/vector.js'), out = [], l = livePieces(); for (const [i, n] of l.entries()) { for (const p of halvesOf(n) || [{ side: 0, name: pieceName(n) }]) out.push([`${slug(p.name)}.svg`, new Uint8Array(await (await toSvg(n, p.side)).arrayBuffer())]); step((i + 1) / l.length); } download(zip(out), name() + '-file-cetak.zip'); toast(`${out.length} file SVG tersimpan.`); });
  const panels = () => run('Menyiapkan panel sublim…', async step => { const v = getView(), [b, n] = await buildZip(150, [['mockup-depan.png', await toBlob(await v.shot(1200, 1300, { az: .18, bg: '#e3e6ed' }))], ['mockup-belakang.png', await toBlob(await v.shot(1200, 1300, { az: Math.PI - .18, bg: '#e3e6ed' }))]], step); download(b, name() + '-panel-sublim.zip'); toast(`${n} file tersimpan dalam ZIP.`); });
  const spec = () => { const w = window.open(URL.createObjectURL(new Blob([specHtml()], { type: 'text/html' })), '_blank'); if (!w) toast('Izinkan pop-up untuk membuka lembar spesifikasi.'); else w.addEventListener?.('load', () => w.print()); };
  const video = () => run('Merekam video putar, biarkan tab ini terbuka…', async step => { const b = await getView().turntable(1080, 1350, 6, step); download(b, name() + (b.type.includes('mp4') ? '.mp4' : '.webm')); toast('Video tersimpan.'); });
  const load = async e => { const f = e.target.files[0]; pick.current.value = ''; if (f) try { await open(JSON.parse(await f.text())); setUi({ project: null }); toast('Proyek dibuka.'); } catch { toast('File proyek tidak dikenali.'); } };
  const item = (t, note, f) => <button type="button" data-close onClick={f}><b>{t}</b><small>{note}</small></button>, design = ui.step === 'desain';
  return <header className="top">
    <a href="#beranda" className="logo" title="Beranda"><img src="/logo.webp" alt="CHTTN Basic" width="2000" height="433" /></a>
    <h1>Jersey Studio</h1>
    <input className="title" aria-label="Nama desain" value={s.title} maxLength={60} onChange={e => { s.title = e.target.value; setUi({}); }} onBlur={() => change(x => { x.title = x.title.trim() || 'Desain tanpa nama'; })} />
    <div className="mid">{design && <><span className="code">{PRODUCTS[s.model].name} · {COLLARS[s.collar].name} · {s.size}</span><Seg label="Tampilan" options={[['pattern', 'Pola jahit'], ['both', 'Bagi dua'], ['3d', '3D']]} value={ui.view} onPick={k => setUi({ view: k })} /></>}</div>
    {design ? <div className="acts-top">
      <IconBtn n="help" label="Bantuan dan pintasan" onClick={() => setUi({ dialog: 'help' })} />
      <IconBtn n="undo" label="Urungkan (Ctrl+Z)" disabled={!h.undo} onClick={goUndo} /><IconBtn n="redo" label="Ulangi (Ctrl+Shift+Z)" disabled={!h.redo} onClick={goRedo} />
      <IconBtn n="file" label="Desain baru" onClick={async () => { await newDesign(); toast('Lembar baru siap.'); }} /><IconBtn n="folder" label="Proyek Anda" onClick={() => setUi({ dialog: 'files' })} /><IconBtn n="save" label="Simpan proyek ke komputer" onClick={save} />
      <Btn onClick={snap}>Foto 3D</Btn>
      <Menu right className="exports" button={p => <button type="button" className="btn" {...p}>Ekspor <Icon n="down" s={14} /></button>}>
        {item('Render katalog', 'Foto halus untuk toko dan iklan', () => setUi({ dialog: 'render' }))}
        {item('Video putar', 'Putaran 360°, 6 detik', video)}
        {item('Pola PNG', 'Semua potongan, ukuran asli', png)}{item('Pola CDR', 'CorelDRAW X7', cdr)}{item('Pola SVG', 'Vektor, ukuran asli', svg)}
        {item('File cetak, ZIP', 'Satu SVG per potongan', pieces)}{item('Panel sublim, ZIP', 'Semua ukuran dan pemain, 150 DPI', panels)}{item('Lembar spesifikasi', 'Cetak atau simpan sebagai PDF', spec)}
        {item('Simpan proyek ke file', 'Bisa dibuka di komputer lain', () => download(new Blob([JSON.stringify(bundle())], { type: 'application/json' }), name() + '.jersey.json'))}{item('Buka file proyek', 'File .jersey.json', () => pick.current.click())}
      </Menu>
      <Btn kind="primary" onClick={() => go('pesanan')}>Pesanan →</Btn>
    </div> : <div className="acts-top"><Btn onClick={() => go('desain')}>← Kembali ke desain</Btn></div>}
    <input ref={pick} type="file" accept=".json,application/json" hidden onChange={load} />
    {work && <div className="overlay" role="alertdialog" aria-label={work}><div className="panel"><p>{work}</p><div className="prog"><i ref={bar} /></div></div></div>}
  </header>;
}
export { AZ, model };
