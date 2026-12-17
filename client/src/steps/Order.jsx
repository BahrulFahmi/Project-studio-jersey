import { useEffect, useRef, useState } from 'react';
import { useStudio, S, change, edit, commit, uid, setPlayer, bundle, open, toast } from '../store.js';
import { SIZES } from '../engine/sheet.js';
import { getView } from '../engine/view3d.js';
import { buildZip, download, slug, toBlob } from '../engine/exporter.js';
import { Panel, Field, Btn, Chips } from '../ui.jsx';
import { loadCatalog, estimate, fabricsOf } from '../pricing.js';

const rp = n => 'Rp' + n.toLocaleString('id-ID');
const clean = {
  name: v => v.toUpperCase().slice(0, 24), number: v => v.replace(/\D/g, '').slice(0, 3),
  size: v => { const z = v.trim().toUpperCase().replace('XXXL', '3XL').replace('2XL', 'XXL'); return SIZES.includes(z) ? z : 'L'; },
};
const dataUrl = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function snap() {
  const v = getView(); v.sync();
  return [['mockup-depan.png', await toBlob(await v.shot(1200, 1300, { az: .18, bg: '#e3e6ed' }))], ['mockup-belakang.png', await toBlob(await v.shot(1200, 1300, { az: Math.PI - .18, bg: '#e3e6ed' }))]];
}

function Mockups({ shots }) {
  return <Panel title="Mockup"><div className="mocks">{[['front', 'Depan'], ['back', 'Belakang']].map(([k, t]) => <figure key={k}>{shots[k] ? <img src={shots[k]} alt={`Mockup ${t.toLowerCase()}`} /> : <div className="ph" />}<figcaption>{t}</figcaption></figure>)}</div></Panel>;
}

function Roster() {
  const r = S().roster, set = (p, k, v) => edit(() => { p[k] = clean[k](v); });
  const dup = new Set(r.map(p => p.number).filter((n, i, a) => n && a.indexOf(n) !== i));
  const paste = e => {
    const t = e.clipboardData.getData('text'); if (!/[\t\n]/.test(t.trim())) return; e.preventDefault();
    const rows = t.trim().split(/\r?\n/).map(x => x.split(/\t|;|,/)).filter(x => x[0]?.trim()).slice(0, 200).map(([a, b = '', c = 'L']) => ({ id: uid(), name: clean.name(a.trim()), number: clean.number(b), size: clean.size(c) }));
    change(s => { s.roster = [...s.roster.filter(p => p.name || p.number), ...rows]; }); toast(`${rows.length} pemain ditambahkan.`);
  };
  return <Panel title="Daftar pemain" extra={<span className="muted">{r.length} jersey</span>}>
    {r.length > 0 && <div className="scroll"><table className="roster"><thead><tr><th>Nama punggung</th><th>Nomor</th><th>Ukuran</th><th><span className="sr">Aksi</span></th></tr></thead><tbody>
      {r.map(p => <tr key={p.id}>
        <td><input aria-label="Nama punggung" value={p.name} onPaste={paste} onChange={e => set(p, 'name', e.target.value)} onBlur={commit} /></td>
        <td><input aria-label="Nomor" className={dup.has(p.number) ? 'warn' : ''} inputMode="numeric" value={p.number} onChange={e => set(p, 'number', e.target.value)} onBlur={commit} /></td>
        <td><select aria-label="Ukuran" value={p.size} onChange={e => change(() => { p.size = e.target.value; })}>{SIZES.map(z => <option key={z}>{z}</option>)}</select></td>
        <td className="acts"><Btn kind="small" onClick={() => setPlayer({ name: p.name, number: p.number })}>Lihat</Btn><Btn kind="small" aria-label={`Hapus ${p.name || 'pemain'}`} onClick={() => change(s => { s.roster = s.roster.filter(x => x !== p); })}>Hapus</Btn></td>
      </tr>)}
    </tbody></table></div>}
    {!r.length && <p className="note">Belum ada pemain. Tambah satu per satu atau tempel dari Excel.</p>}
    {dup.size > 0 && <p className="note warn">Nomor ganda: {[...dup].join(', ')}.</p>}
    <div className="row"><Btn onClick={() => change(s => { s.roster.push({ id: uid(), name: '', number: '', size: 'L' }); })}>+ Pemain</Btn></div>
    <p className="note">Bisa tempel langsung dari Excel atau Google Sheets ke kolom nama. Urutan kolom: nama, nomor, ukuran.</p>
  </Panel>;
}

function Files() {
  const [dpi, setDpi] = useState('150'), [work, setWork] = useState(false), bar = useRef(null), pick = useRef(null), s = S();
  const zip = async () => {
    setWork(true); await new Promise(r => setTimeout(r, 80));
    try {
      const [b, n] = await buildZip(+dpi, await snap(), p => { if (bar.current) bar.current.style.width = p * 100 + '%'; });
      download(b, slug(s.title) + '-produksi.zip'); toast(`${n} file tersimpan dalam ZIP.`);
    } catch (e) { toast('Gagal: ' + e.message); }
    setWork(false);
  };
  const load = async e => { const f = e.target.files[0]; if (f) try { await open(JSON.parse(await f.text())); toast('Proyek dibuka.'); } catch { toast('File proyek tidak dikenali.'); } pick.current.value = ''; };
  return <Panel title="File produksi">
    <Chips label="Resolusi" options={[['150', '150 DPI'], ['300', '300 DPI']]} value={dpi} onPick={setDpi} />
    <Btn kind="wide" onClick={zip} disabled={work}>Unduh file cetak, ZIP</Btn>
    <p className="note">Panel sublim per ukuran, panel nama dan nomor per pemain, mockup, dan lembar spesifikasi. Lebihan 1 cm tiap sisi.</p>
    <div className="row"><Btn onClick={() => download(new Blob([JSON.stringify(bundle())], { type: 'application/json' }), slug(s.title) + '.jersey.json')}>Simpan proyek</Btn><Btn onClick={() => pick.current.click()}>Buka proyek</Btn></div>
    <input ref={pick} type="file" accept=".json,application/json" hidden onChange={load} />
    {work && <div className="overlay" role="alertdialog" aria-label="Menyiapkan file"><div className="panel"><p>Menyiapkan file cetak…</p><div className="prog"><i ref={bar} /></div></div></div>}
  </Panel>;
}

function Send() {
  const s = S(), n = s.roster.length, [f, setF] = useState({ name: '', phone: '', note: '', web: '' }), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(null), [cat, setCat] = useState(null), [opt, setOpt] = useState({ fabric: '', express: false });
  useEffect(() => { loadCatalog().then(c => { setCat(c); setOpt(o => ({ ...o, fabric: o.fabric || fabricsOf(c)[0]?.name || '' })); }).catch(() => {}); }, []);
  const qty = Object.fromEntries(SIZES.map(z => [z, s.roster.filter(p => p.size === z).length]));
  const est = cat && estimate(cat, [{ model: s.model, collar: s.collar, fabric: opt.fabric, qty }], { express: opt.express });
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => {
    e.preventDefault(); setErr('');
    if (!n) return setErr('Isi daftar pemain dulu.');
    if (f.name.trim().length < 2) return setErr('Nama pemesan belum diisi.');
    const phone = f.phone.replace(/[^\d+]/g, ''); if (!/^(\+?62|0)8\d{7,12}$/.test(phone)) return setErr('Nomor WhatsApp tidak valid. Contoh: 081234567890.');
    setBusy(true);
    try {
      const [a, b] = await snap(), body = { customer: { name: f.name.trim(), phone, note: f.note.trim() }, web: f.web, options: { fabric: opt.fabric, express: !!(opt.express && est?.canExpress) }, design: bundle(), mockups: { front: await dataUrl(a[1]), back: await dataUrl(b[1]) } };
      const r = await fetch('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Server tidak menjawab. Coba lagi.'); setDone(j.id);
    } catch (x) { setErr(x instanceof TypeError ? 'Server tidak terhubung. Coba lagi.' : x.message); }
    setBusy(false);
  };
  if (done) return <Panel title="Pesanan terkirim"><p className="big">{done}</p><p className="note">Simpan nomor pesanan ini. Admin akan menghubungi lewat WhatsApp untuk konfirmasi harga dan DP.</p><Btn kind="wide" onClick={() => setDone(null)}>Kirim pesanan lain</Btn></Panel>;
  return <Panel title="Kirim pesanan"><form onSubmit={submit} noValidate>
    {cat && <><Field label="Bahan"><select value={opt.fabric} onChange={e => setOpt({ ...opt, fabric: e.target.value })}>{cat.fabricGroups.map(g => <optgroup key={g.name} label={`${g.name} · ${g.days}`}>{g.fabrics.map(([nm, a]) => <option key={nm} value={nm}>{nm}{a ? ` (+${rp(a)})` : ''}</option>)}</optgroup>)}</select></Field>
      <label className="check"><input type="checkbox" checked={!!(opt.express && est?.canExpress)} disabled={!est?.canExpress} onChange={e => setOpt({ ...opt, express: e.target.checked })} />Express (selesai lebih cepat){est?.canExpress || !n ? '' : `, hanya bahan ${cat.fabricGroups.filter(g => g.express).map(g => g.name).join('/')}`}</label></>}
    <div className="est"><span>Estimasi harga</span><b>{!est || !est.priced ? 'Dikonfirmasi admin' : n ? rp(est.total) : 'Isi daftar pemain'}</b></div>
    {est?.priced && n > 0 && <p className="note">{n} pcs = {rp(est.subtotal)}{est.expressFee ? ` + Express ${rp(est.expressFee)}` : ''}{est.smallFee ? ` + pesanan kecil ${rp(est.smallFee)}` : ''}. Harga akhir dikonfirmasi admin.</p>}
    <Field label="Nama"><input autoComplete="name" value={f.name} onChange={set('name')} maxLength={80} /></Field>
    <Field label="Nomor WhatsApp"><input type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} maxLength={20} /></Field>
    <Field label="Catatan (opsional)"><textarea rows={3} value={f.note} onChange={set('note')} maxLength={1000} /></Field>
    <div className="sr" aria-hidden="true"><input tabIndex={-1} autoComplete="off" name="web" value={f.web} onChange={set('web')} /></div>
    {err && <p className="note warn" role="alert">{err}</p>}
    <button className="btn primary wide" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim pesanan'}</button>
    <p className="note">Desain, mockup, dan daftar pemain ikut terkirim. Nama dan nomor WhatsApp dipakai untuk konfirmasi pesanan.</p>
  </form></Panel>;
}

export default function Order() {
  useStudio(); const s = S(), [shots, setShots] = useState({});
  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => { const [a, b] = await snap(); if (on) setShots(o => { Object.values(o).forEach(URL.revokeObjectURL); return { front: URL.createObjectURL(a[1]), back: URL.createObjectURL(b[1]) }; }); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [JSON.stringify([s.player, s.layers, s.colors, s.skins, s.model, s.collar, s.size])]);
  return <section>
    <div className="order">
      <div className="col"><Mockups shots={shots} /><Roster /></div>
      <div className="col">
        <Panel title="Jumlah per ukuran"><table className="sizes"><tbody>{SIZES.map(z => { const n = s.roster.filter(p => p.size === z).length; return <tr key={z}><td>{z}</td><td className={n ? '' : 'muted'}>{n}</td></tr>; })}<tr className="sum"><td>Total</td><td>{s.roster.length}</td></tr></tbody></table></Panel>
        <Send /><Files />
      </div>
    </div>
  </section>;
}
