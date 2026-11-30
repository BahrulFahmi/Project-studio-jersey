import { useEffect, useRef, useState } from 'react';
import { ui, setUi, useStudio, listProjects, openProject, deleteProject, toast } from '../store.js';
import { getView } from '../engine/view3d.js';
import { download, toBlob } from '../engine/exporter.js';
import { Btn, Check, Dialog, Field } from '../ui.jsx';
import { name } from './Header.jsx';

const SIZES = [['1200x1500', '1200 × 1500 · 4:5'], ['1600x2000', '1600 × 2000 · 4:5'], ['2000x2500', '2000 × 2500 · 4:5'], ['3000x3750', '3000 × 3750 · 4:5'], ['2000x2000', '2000 × 2000 · 1:1'], ['1500x2000', '1500 × 2000 · 3:4'], ['2000x1500', '2000 × 1500 · 4:3'], ['1080x1920', '1080 × 1920 · 9:16'], ['1920x1080', '1920 × 1080 · 16:9'], ['3840x2160', '3840 × 2160 · 16:9']];
const QUALITY = [['1', 'Draf'], ['16', 'Baik · 16 lintasan'], ['48', 'Tinggi · 48 lintasan'], ['96', 'Maksimum · 96 lintasan']];
const FRAME = [['live', 'Seperti pratinjau 3D'], ['front', 'Depan, seluruh jersey'], ['angle', 'Serong, seluruh jersey'], ['side', 'Samping, seluruh jersey'], ['back', 'Belakang, seluruh jersey']];
const AZ = { front: 0, angle: .45, side: Math.PI / 2, back: Math.PI };

function Render({ onClose }) {
  const [size, setSize] = useState('2000x2500'), [q, setQ] = useState('16'), [frame, setFrame] = useState('live'), [clear, setClear] = useState(false), [url, setUrl] = useState(''), [p, setP] = useState(0), [busy, setBusy] = useState(false), out = useRef(null), stop = useRef(false);
  const opt = () => ({ az: frame === 'live' ? null : AZ[frame], el: .05, transparent: clear });
  useEffect(() => { let on = true; const [w, h] = size.split('x').map(Number), k = 620 / Math.max(w, h); getView().shot(Math.round(w * k), Math.round(h * k), opt()).then(c => on && setUrl(c.toDataURL('image/png'))); out.current = null; setP(0); return () => { on = false; }; }, [size, frame, clear]);
  const render = async () => {
    setBusy(true); stop.current = false; const [w, h] = size.split('x').map(Number);
    try { const c = await getView().shot(w, h, { ...opt(), passes: +q, onPass: setP, stop: () => stop.current }); out.current = c; setP(1); const t = document.createElement('canvas'), k = 900 / Math.max(w, h); t.width = w * k; t.height = h * k; const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); setUrl(t.toDataURL()); } catch { toast('Render gagal. Coba ukuran lebih kecil.'); }
    setBusy(false);
  };
  const save = async type => download(await toBlob(out.current, type, .92), name() + (type === 'image/webp' ? '.webp' : '.png'));
  return <Dialog title="Render katalog" wide onClose={() => { stop.current = true; onClose(); }}><div className="render">
    <div className="render-pic">{url && <img src={url} alt="Pratinjau render" />}</div>
    <div>
      <Field label="Ukuran gambar"><select value={size} onChange={e => setSize(e.target.value)}>{SIZES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
      <Field label="Bingkai"><select value={frame} onChange={e => setFrame(e.target.value)}>{FRAME.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
      <Field label="Kualitas"><select value={q} onChange={e => setQ(e.target.value)}>{QUALITY.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
      <Check label="Latar transparan" checked={clear} onChange={setClear} />
      <p className="note">Lintasan lebih banyak membuat bayangan lebih lembut dan tepi lebih halus. Render berjalan di komputer ini.</p>
      {busy ? <><div className="prog"><i style={{ width: p * 100 + '%' }} /></div><Btn kind="wide" onClick={() => { stop.current = true; }}>Berhenti</Btn></> : <Btn kind="primary wide" onClick={render}>Render</Btn>}
      <div className="row"><Btn disabled={!out.current || busy} onClick={() => save('image/png')}>Simpan PNG</Btn><Btn disabled={!out.current || busy} onClick={() => save('image/webp')}>Simpan WebP</Btn></div>
    </div></div></Dialog>;
}

function Files({ onClose }) {
  const [list, setList] = useState(null), [ask, setAsk] = useState(null), load = () => listProjects().then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const pick = async id => { try { await openProject(id); toast('Proyek dibuka.'); onClose(); } catch { toast('Proyek tidak bisa dibuka.'); } };
  return <Dialog title="Proyek Anda" wide onClose={onClose}>
    {!list ? <p className="note">Memuat…</p> : !list.length ? <p className="note">Belum ada proyek tersimpan. Tekan ikon simpan di bilah atas.</p> : <ul className="projects">{list.map(p => <li key={p.id}><button type="button" className="proj" onClick={() => pick(p.id)}><img src={p.thumb} alt="" width="120" height="120" /><b>{p.title}</b><small>{new Date(p.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</small></button>{ask === p.id ? <div className="row"><Btn kind="small danger" onClick={async () => { await deleteProject(p.id); if (ui.project === p.id) setUi({ project: null }); setAsk(null); load(); }}>Ya, hapus</Btn><Btn kind="small" onClick={() => setAsk(null)}>Batal</Btn></div> : <Btn kind="small" onClick={() => setAsk(p.id)}>Hapus</Btn>}</li>)}</ul>}
    <p className="note">Proyek tersimpan di browser ini saja. Untuk pindah komputer, pakai Ekspor, Simpan proyek ke file.</p></Dialog>;
}

const KEYS = [['Seret di pola', 'Pindahkan desain'], ['Seret pegangan sudut', 'Ubah ukuran; Shift untuk bebas'], ['Seret lingkaran atas', 'Putar; Shift per 15°'], ['Roda tetikus', 'Perbesar pola atau 3D'], ['Spasi + seret', 'Geser lembar pola'], ['Panah', 'Geser 1 mm; Shift 1 cm'], ['Ctrl+D', 'Duplikat'], ['Delete', 'Hapus'], ['Ctrl+Z / Ctrl+Y', 'Urungkan / ulangi'], ['Ctrl+V', 'Tempel gambar']];
const Help = ({ onClose }) => <Dialog title="Bantuan dan pintasan" onClose={onClose}><ol className="steps-help"><li>Pilih model, kerah, dan ukuran lewat tombol di kanan atas pratinjau 3D.</li><li>Impor pola, atau tambah gambar, teks, dan bentuk dari bilah alat kiri.</li><li>Atur warna dan bahan di tab Desain, cahaya dan latar di tab Suasana.</li><li>Isi daftar pemain di Pesanan, lalu kirim.</li></ol><dl className="keys">{KEYS.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl></Dialog>;

export default function Dialogs() {
  useStudio(); const close = () => setUi({ dialog: null });
  return ui.dialog === 'render' ? <Render onClose={close} /> : ui.dialog === 'files' ? <Files onClose={close} /> : ui.dialog === 'help' ? <Help onClose={close} /> : null;
}
