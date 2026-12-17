import { useEffect, useMemo, useState } from 'react';
import { COLLARS, PRODUCTS, collarsFor } from '../engine/sheet.js';
import { forgetCatalog } from '../pricing.js';
import Showcase3D from './Showcase3D.jsx';
import { shapeOf } from './jersey3d.js';
import './admin.css';

const KEY = 'chttn-admin', VIEWS = [['depan', 'Depan'], ['belakang', 'Belakang'], ['samping', 'Samping']], PHOTO_MODELS = ['pendek', 'panjang', 'basket', 'jaket'];
const PATTERNS = [['plain', 'Polos'], ['band', 'Pita diagonal'], ['stripes', 'Garis tegak'], ['pin', 'Garis tipis'], ['hoops', 'Garis melintang'], ['fade', 'Halftone'], ['chevron', 'Chevron'], ['split', 'Belah dua']];
const TABS = [['harga', 'Harga'], ['foto', 'Foto produk'], ['contoh', 'Contoh di rak'], ['galeri', 'Galeri hasil jadi'], ['kontak', 'Kontak']];

async function call(token, url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), authorization: 'Bearer ' + token } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || 'Gagal (' + r.status + ').'), { status: r.status });
  return body;
}

// Large photos are shrunk to 1800 px and sent as WebP, so the page stays fast.
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Pakai foto JPG, PNG, atau WebP.');
  const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.type === 'image/webp' && file.size < 900e3) return file;
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise(ok => cv.toBlob(ok, 'image/webp', .86));
}

function Login({ onIn }) {
  const [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await call(v, '/api/admin/check'); sessionStorage.setItem(KEY, v); onIn(v); }
    catch (x) { setErr(x.status === 401 ? 'Kunci salah, atau ADMIN_TOKEN belum diatur di server.' : x.message); }
    setBusy(false);
  };
  return <div className="ad ad-login"><form onSubmit={go}>
    <img src="/logo.webp" alt="CHTTN Basic" width="2000" height="433" />
    <h1>Admin</h1>
    <label><span>Kunci admin</span><input type="password" autoComplete="current-password" value={v} onChange={e => setV(e.target.value)} autoFocus /></label>
    {err && <p className="ad-err" role="alert">{err}</p>}
    <button className="ad-btn main" disabled={!v || busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
    <a href="#beranda">Kembali ke toko</a>
  </form></div>;
}

const Money = ({ value, onChange, label }) => <label className="ad-money"><span>{label}</span><div><i>Rp</i><input type="number" min="0" step="1000" inputMode="numeric" value={value ?? ''} onChange={e => onChange(e.target.value === '' ? 0 : Math.max(0, Math.round(+e.target.value)))} /></div></label>;

function Prices({ c, set }) {
  const up = fn => set(d => { fn(d); });
  return <div className="ad-grid">
    <section className="ad-card"><h2>Harga dasar per pcs</h2><p className="ad-muted">Sudah termasuk kerah biasa dan bahan termurah.</p>
      {Object.keys(c.products).map(k => <Money key={k} label={PRODUCTS[k]?.name || k} value={c.products[k].price} onChange={v => up(d => { d.products[k].price = v; })} />)}
    </section>
    <section className="ad-card"><h2>Tambahan kerah</h2>
      {Object.keys(c.collars).filter(k => k !== 'hood').map(k => <Money key={k} label={COLLARS[k].name} value={c.collars[k]} onChange={v => up(d => { d.collars[k] = v; })} />)}
      <h2>Tambahan ukuran</h2>
      <div className="ad-mini">{Object.keys(c.sizes).map(k => <Money key={k} label={k} value={c.sizes[k]} onChange={v => up(d => { d.sizes[k] = v; })} />)}</div>
    </section>
    <section className="ad-card wide"><h2>Bahan</h2>
      {c.fabricGroups.map((g, gi) => <div key={gi} className="ad-group">
        <div className="ad-row">
          <label><span>Kelompok</span><input value={g.name} maxLength={30} onChange={e => up(d => { d.fabricGroups[gi].name = e.target.value; })} /></label>
          <label><span>Lama pengerjaan</span><input value={g.days} maxLength={40} onChange={e => up(d => { d.fabricGroups[gi].days = e.target.value; })} /></label>
          <label className="ad-check"><input type="checkbox" checked={g.express} onChange={e => up(d => { d.fabricGroups[gi].express = e.target.checked; })} /> Bisa Express</label>
          <button type="button" className="ad-x" aria-label={'Hapus kelompok ' + g.name} disabled={c.fabricGroups.length < 2} onClick={() => up(d => { d.fabricGroups.splice(gi, 1); })}>✕</button>
        </div>
        {g.fabrics.map(([n, a], fi) => <div key={fi} className="ad-row sub">
          <label><span>Nama bahan</span><input value={n} maxLength={30} onChange={e => up(d => { d.fabricGroups[gi].fabrics[fi][0] = e.target.value; })} /></label>
          <Money label="Tambahan per pcs" value={a} onChange={v => up(d => { d.fabricGroups[gi].fabrics[fi][1] = v; })} />
          <label className="ad-grow"><span>Keterangan (opsional)</span><input value={g.fabrics[fi][2] || ''} maxLength={120} placeholder="Contoh: tebal, pori besar, adem" onChange={e => up(d => { d.fabricGroups[gi].fabrics[fi][2] = e.target.value; })} /></label>
          <button type="button" className="ad-x" aria-label={'Hapus bahan ' + n} disabled={g.fabrics.length < 2} onClick={() => up(d => { d.fabricGroups[gi].fabrics.splice(fi, 1); })}>✕</button>
        </div>)}
        <button type="button" className="ad-btn line small" onClick={() => up(d => { d.fabricGroups[gi].fabrics.push(['', 0]); })}>+ Bahan</button>
      </div>)}
      <button type="button" className="ad-btn line small" onClick={() => up(d => { d.fabricGroups.push({ name: 'Baru', days: '', express: false, fabrics: [['', 0]] }); })}>+ Kelompok bahan</button>
    </section>
    <section className="ad-card"><h2>Express</h2>
      <label><span>Batas pesanan kecil (pcs)</span><input type="number" min="0" value={c.express.upTo} onChange={e => up(d => { d.express.upTo = Math.max(0, Math.round(+e.target.value)); })} /></label>
      <Money label={`Per pcs, sampai ${c.express.upTo} pcs`} value={c.express.small} onChange={v => up(d => { d.express.small = v; })} />
      <Money label={`Per pcs, di atas ${c.express.upTo} pcs`} value={c.express.large} onChange={v => up(d => { d.express.large = v; })} />
    </section>
    <section className="ad-card"><h2>Pesanan sedikit</h2>
      <label><span>Kena biaya jika di bawah (pcs)</span><input type="number" min="0" value={c.smallOrder.under} onChange={e => up(d => { d.smallOrder.under = Math.max(0, Math.round(+e.target.value)); })} /></label>
      <Money label="Biaya per pesanan" value={c.smallOrder.fee} onChange={v => up(d => { d.smallOrder.fee = v; })} />
      <p className="ad-muted">Isi 0 agar pesanan satuan tidak kena biaya tambahan.</p>
    </section>
  </div>;
}

const CONTACT = [
  ['whatsapp', 'Nomor WhatsApp', 'Contoh: 081234567890. Dipakai tombol Chat dan formulir pertanyaan.', 20, 'tel'],
  ['instagram', 'Instagram', 'Nama akun tanpa @.', 31],
  ['email', 'Email', '', 80, 'email'],
  ['address', 'Alamat', 'Kosongkan kalau tidak ada toko yang bisa didatangi.', 200],
  ['maps', 'Link Google Maps', 'Opsional. Kalau kosong, tombol peta mencari alamat di atas.', 300, 'url'],
  ['hours', 'Jam buka', '', 120],
  ['note', 'Kalimat di atas halaman Kontak', 'Opsional. Kosongkan untuk kalimat bawaan.', 200],
];

function Contact({ c, set }) {
  const k = c.contact || {};
  return <div className="ad-grid"><section className="ad-card wide"><h2>Kontak</h2>
    <p className="ad-muted">Tampil di halaman Kontak dan kaki halaman. Yang kosong tidak ditampilkan.</p>
    <div className="ad-form">{CONTACT.map(([f, l, hint, max, type]) => <label key={f} className={f === 'address' || f === 'note' ? 'wide' : ''}>
      <span>{l}</span>
      {f === 'address' || f === 'note' ? <textarea rows={2} maxLength={max} value={k[f] || ''} onChange={e => set(d => { d.contact = { ...d.contact, [f]: e.target.value }; })} />
        : <input type={type || 'text'} maxLength={max} value={f === 'whatsapp' ? (k[f] || '').replace(/^62(?=8)/, '0') : k[f] || ''} onChange={e => set(d => { d.contact = { ...d.contact, [f]: e.target.value }; })} />}
      {hint && <small>{hint}</small>}
    </label>)}</div>
  </section></div>;
}

function Upload({ onFiles, multiple, children, className = 'ad-btn line small' }) {
  return <label className={className}>{children}<input type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} hidden onChange={e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onFiles(f); }} /></label>;
}

function Photos({ c, set, upload }) {
  return <div className="ad-photos">{PHOTO_MODELS.filter(k => c.products[k]).map(k => <section key={k} className="ad-card"><h2>{PRODUCTS[k].name}</h2>
    <div className="ad-trio">{VIEWS.map(([v, l]) => { const src = c.products[k].photos?.[v] || `/landing/${k}-${v}.webp`, own = src.startsWith('/media/'); return <figure key={v}>
      <img src={src} alt={`${PRODUCTS[k].name}, ${l}`} loading="lazy" />
      <figcaption>{l}{own ? '' : <small> · bawaan</small>}</figcaption>
      <div className="ad-two">
        <Upload onFiles={async ([f]) => { const url = await upload(f); if (url) set(d => { d.products[k].photos = { ...(d.products[k].photos || {}), [v]: url }; }); }}>Ganti</Upload>
        {own && <button type="button" className="ad-btn line small" onClick={() => set(d => { d.products[k].photos[v] = `/landing/${k}-${v}.webp`; })}>Bawaan</button>}
      </div>
    </figure>; })}</div>
  </section>)}</div>;
}

const blank = c => ({ id: Math.random().toString(36).slice(2, 10), label: 'Contoh baru', use: 'Harian', model: 'pendek', collar: 'o', fabric: c.fabricGroups[0].fabrics[0][0], body: '#1d2a44', accent: '#f2f2f2', ink: '#f2f2f2', pattern: 'plain', chest: '', team: '', name: '', number: '' });

function Examples({ c, set }) {
  const [i, setI] = useState(0), list = c.examples, x = list[Math.min(i, list.length - 1)], fabrics = c.fabricGroups.flatMap(g => g.fabrics.map(f => f[0])).filter(Boolean);
  const up = fn => set(d => { fn(d.examples[Math.min(i, list.length - 1)]); });
  const move = k => { const j = i + k; if (j < 0 || j >= list.length) return; set(d => { [d.examples[i], d.examples[j]] = [d.examples[j], d.examples[i]]; }); setI(j); };
  const design = useMemo(() => x && ({ ...x, team: x.team.toUpperCase(), chest: x.chest.toUpperCase(), name: x.name.toUpperCase() }), [x]);
  return <div className="ad-ex">
    <aside className="ad-card"><h2>Urutan di rak</h2>
      <ol>{list.map((e, k) => <li key={e.id}><button type="button" className={k === i ? 'on' : ''} onClick={() => setI(k)}><i style={{ background: `linear-gradient(135deg,${e.body} 55%,${e.accent} 55%)` }} />{e.label}<small>{e.use}</small></button></li>)}</ol>
      <div className="ad-two">
        <button type="button" className="ad-btn line small" disabled={list.length >= 12} onClick={() => { set(d => { d.examples.push(blank(d)); }); setI(list.length); }}>+ Contoh</button>
        {x && <><button type="button" className="ad-btn line small" aria-label="Naikkan" onClick={() => move(-1)}>↑</button><button type="button" className="ad-btn line small" aria-label="Turunkan" onClick={() => move(1)}>↓</button></>}
      </div>
    </aside>
    {x ? <section className="ad-card ad-ex-edit">
      <div className="ad-ex-form">
        <div className="ad-row"><label><span>Nama contoh</span><input value={x.label} maxLength={40} onChange={e => up(d => { d.label = e.target.value; })} /></label><label><span>Kegunaan</span><input value={x.use} maxLength={30} onChange={e => up(d => { d.use = e.target.value; })} /></label></div>
        <div className="ad-row">
          <label><span>Model</span><select value={x.model} onChange={e => up(d => { d.model = e.target.value; if (!collarsFor(d.model).includes(d.collar)) d.collar = collarsFor(d.model)[0]; })}>{Object.keys(c.products).map(k => <option key={k} value={k}>{PRODUCTS[k]?.name || k}</option>)}</select></label>
          <label><span>Kerah</span><select value={x.collar} onChange={e => up(d => { d.collar = e.target.value; })}>{collarsFor(x.model).map(k => <option key={k} value={k}>{COLLARS[k].name}</option>)}</select></label>
          <label><span>Bahan</span><select value={x.fabric} onChange={e => up(d => { d.fabric = e.target.value; })}>{fabrics.map(f => <option key={f}>{f}</option>)}</select></label>
        </div>
        <div className="ad-row">
          <label><span>Motif</span><select value={x.pattern} onChange={e => up(d => { d.pattern = e.target.value; })}>{PATTERNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {[['body', 'Badan'], ['accent', 'Aksen'], ['ink', 'Tulisan'], ...(x.pattern === 'split' || x.pattern === 'chevron' ? [['alt', 'Garis']] : [])].map(([k, l]) => <label key={k} className="ad-color"><span>{l}</span><input type="color" value={x[k] || '#ffffff'} onChange={e => up(d => { d[k] = e.target.value; })} /></label>)}
        </div>
        <div className="ad-row">
          <label><span>Logo kecil di dada</span><input value={x.chest} maxLength={14} onChange={e => up(d => { d.chest = e.target.value; })} placeholder="kosongkan jika tidak ada" /></label>
          <label><span>Tulisan besar di dada</span><input value={x.team} maxLength={16} onChange={e => up(d => { d.team = e.target.value; })} placeholder="opsional" /></label>
        </div>
        <div className="ad-row">
          <label><span>Nama di punggung</span><input value={x.name} maxLength={12} onChange={e => up(d => { d.name = e.target.value; })} placeholder="opsional" /></label>
          <label className="ad-no"><span>Nomor</span><input value={x.number} maxLength={2} inputMode="numeric" onChange={e => up(d => { d.number = e.target.value.replace(/\D/g, ''); })} placeholder="–" /></label>
        </div>
        <button type="button" className="ad-btn danger small" onClick={() => { set(d => { d.examples.splice(i, 1); }); setI(Math.max(0, i - 1)); }}>Hapus contoh ini</button>
      </div>
      <div className="ad-ex-view"><Showcase3D key={shapeOf(x.model, x.collar)} shape={shapeOf(x.model, x.collar)} design={design} label={'Pratinjau ' + x.label} /><small>Geser untuk memutar</small></div>
    </section> : <section className="ad-card"><p className="ad-muted">Belum ada contoh. Rak di halaman toko disembunyikan sampai ada contoh.</p></section>}
  </div>;
}

function Gallery({ c, set, upload }) {
  const add = async files => { for (const f of files) { const url = await upload(f); if (url) set(d => { d.gallery.push({ src: url, title: '', note: '' }); }); } };
  const move = (i, k) => set(d => { const j = i + k; if (j < 0 || j >= d.gallery.length) return; [d.gallery[i], d.gallery[j]] = [d.gallery[j], d.gallery[i]]; });
  return <section className="ad-card">
    <div className="ad-head"><div><h2>Galeri hasil jadi</h2><p className="ad-muted">Foto pesanan yang sudah jadi. Bagian ini muncul di halaman toko setelah ada minimal satu foto.</p></div><Upload multiple onFiles={add} className="ad-btn main small">+ Tambah foto</Upload></div>
    <div className="ad-gal">{c.gallery.map((g, i) => <figure key={g.src + i}>
      <img src={g.src} alt={g.title} loading="lazy" />
      <input value={g.title} maxLength={60} placeholder="Judul, mis. Kaos komunitas" onChange={e => set(d => { d.gallery[i].title = e.target.value; })} />
      <input value={g.note} maxLength={160} placeholder="Keterangan singkat (opsional)" onChange={e => set(d => { d.gallery[i].note = e.target.value; })} />
      <select value={g.model || ''} onChange={e => set(d => { if (e.target.value) d.gallery[i].model = e.target.value; else delete d.gallery[i].model; })}><option value="">Model: tidak disebut</option>{Object.keys(c.products).map(k => <option key={k} value={k}>{PRODUCTS[k]?.name || k}</option>)}</select>
      <div className="ad-two"><button type="button" className="ad-btn line small" aria-label="Geser ke kiri" onClick={() => move(i, -1)}>←</button><button type="button" className="ad-btn line small" aria-label="Geser ke kanan" onClick={() => move(i, 1)}>→</button><button type="button" className="ad-btn danger small" onClick={() => set(d => { d.gallery.splice(i, 1); })}>Hapus</button></div>
    </figure>)}</div>
  </section>;
}

export default function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) || ''), [c, setC] = useState(null), [saved, setSaved] = useState(''), [tab, setTab] = useState('harga'), [msg, setMsg] = useState(null), [busy, setBusy] = useState(0);
  useEffect(() => { document.title = 'Admin · CHTTN Basic'; return () => { document.title = 'Jersey Studio'; }; }, []);
  useEffect(() => { if (!token) return; fetch('/api/catalog', { cache: 'no-store' }).then(r => r.json()).then(d => { d.examples ||= []; d.gallery ||= []; d.contact ||= {}; setC(d); setSaved(JSON.stringify(d)); }); }, [token]);
  const dirty = c && JSON.stringify(c) !== saved;
  useEffect(() => { const warn = e => { if (dirty) e.preventDefault(); }; addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn); }, [dirty]);
  if (!token) return <Login onIn={setToken} />;
  if (!c) return <div className="ad"><p className="ad-muted ad-pad">Memuat…</p></div>;
  const set = fn => setC(prev => { const d = structuredClone(prev); fn(d); return d; });
  const out = () => { sessionStorage.removeItem(KEY); setToken(''); setC(null); };
  const fail = x => { if (x.status === 401) { setMsg({ bad: true, t: 'Sesi berakhir. Masuk lagi.' }); out(); } else setMsg({ bad: true, t: x.message }); };
  const upload = async f => {
    setBusy(n => n + 1); setMsg(null);
    try { const blob = await shrink(f); return (await call(token, '/api/admin/media', { method: 'POST', headers: { 'content-type': blob.type }, body: blob })).url; }
    catch (x) { fail(x); return null; } finally { setBusy(n => n - 1); }
  };
  const save = async () => {
    setBusy(n => n + 1); setMsg(null);
    try { const d = await call(token, '/api/admin/catalog', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c) }); setC(d); setSaved(JSON.stringify(d)); forgetCatalog(); setMsg({ t: 'Tersimpan. Halaman toko sudah memakai data baru.' }); setTimeout(() => setMsg(m => (m?.bad ? m : null)), 3500); }
    catch (x) { fail(x); } finally { setBusy(n => n - 1); }
  };
  return <div className="ad">
    <header className="ad-top">
      <a href="#beranda" className="ad-logo"><img src="/logo.webp" alt="CHTTN Basic" width="2000" height="433" /><span>Admin</span></a>
      <nav role="tablist">{TABS.map(([k, l]) => <button type="button" role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</nav>
      <div className="ad-actions">
        <a href="#beranda" className="ad-btn line small" target="_blank" rel="noopener">Lihat toko</a>
        <button type="button" className="ad-btn line small" onClick={out}>Keluar</button>
      </div>
    </header>
    <main className="ad-main">
      {tab === 'harga' && <Prices c={c} set={set} />}
      {tab === 'foto' && <Photos c={c} set={set} upload={upload} />}
      {tab === 'contoh' && <Examples c={c} set={set} />}
      {tab === 'galeri' && <Gallery c={c} set={set} upload={upload} />}
      {tab === 'kontak' && <Contact c={c} set={set} />}
    </main>
    <footer className={'ad-save' + (dirty || msg ? ' show' : '')}>
      <p className={msg?.bad ? 'ad-err' : ''} role="status">{busy ? 'Memproses…' : msg ? msg.t : dirty ? 'Ada perubahan yang belum disimpan.' : ''}</p>
      {dirty && <button type="button" className="ad-btn line small" onClick={() => { setC(JSON.parse(saved)); setMsg(null); }}>Batalkan</button>}
      <button type="button" className="ad-btn main" disabled={!dirty || busy > 0} onClick={save}>Simpan</button>
    </footer>
  </div>;
}
