import { useEffect, useRef, useState } from 'react';
import { useStudio, S, change, toast } from '../store.js';
import { model, pieceName, canDesign, collarPieces, livePieces, PIECES } from '../engine/sheet.js';
import { paintSkin, path2d } from '../engine/skin.js';
import { importPattern, applyPattern } from '../engine/importer.js';
import { Btn, Check } from '../ui.jsx';

const ROLES = ['front', 'back', 'sleeveR', 'sleeveL'];
const cm = v => v.toFixed(1);

// Fills the piece outline that clips the artwork; joined or turned pieces (jacket front halves, upright collar) keep theirs inside groups.
function fillBase(c, items, fill) {
  const first = items[0];
  if (first?.t === 'g') { let any = false; for (const g of items) { if (g.t !== 'g') continue; const [a, b, cc, d, e, f] = g.m; c.save(); c.transform(a, -b, -cc, d, e, -f); any = fillBase(c, g.kids, fill) || any; c.restore(); } return any; }
  if (!first?.kids) return false;
  c.fillStyle = fill; c.fill(path2d(first), 'evenodd'); return true;
}
function Thumb({ piece }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, c = cv.getContext('2d'), k = Math.min(cv.width / piece.w, cv.height / piece.h) * .92; c.clearRect(0, 0, cv.width, cv.height);
    c.translate((cv.width - piece.w * k) / 2, (cv.height + piece.h * k) / 2); c.scale(k, k);
    const based = piece.real && fillBase(c, piece.skin.items, piece.skin.fill);
    paintSkin(c, { ...piece.skin, fill: based ? null : piece.skin.fill }, [0, 0, piece.w, piece.h]);
  }, [piece]);
  return <canvas ref={ref} width={200} height={160} />;
}

function Assign({ data, onClose }) {
  const [pieces, setPieces] = useState(data.pieces), body = data.pieces.some(p => p.role === 'front' || p.role === 'back'), [clear, setClear] = useState(body), [hide, setHide] = useState(body), ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  const roles = [...(model().sleeveless ? ROLES.slice(0, 2) : ROLES), ...livePieces().filter(n => canDesign(n) && !ROLES.includes(n))];
  const pick = (id, role) => setPieces(ps => ps.map(p => p.id === id ? { ...p, role } : role && p.role === role ? { ...p, role: '' } : p));
  const ok = () => {
    const use = pieces.filter(p => roles.includes(p.role)); if (!use.length) return toast('Pilih bagian jersey untuk minimal satu potongan.');
    change(s => { applyPattern(s, use, model(), clear); if (hide) s.layers.forEach(l => { if (l.type === 'name' || l.type === 'number') l.visible = false; }); }); toast(`${use.length} potongan pola dipasang.`); onClose();
  };
  return <dialog ref={ref} className="dlg" onClose={onClose} aria-label="Pasang pola">
    <h2>Pasang pola ke jersey</h2><p className="note">{data.name}</p>
    <div className="found">{pieces.map((p, i) => {
      const b = roles.includes(p.role) && model().pieces[p.role].box;
      return <div key={p.id} className="found-item"><Thumb piece={p} />
        <select aria-label={`Bagian untuk potongan ${i + 1}`} value={roles.includes(p.role) ? p.role : ''} onChange={e => pick(p.id, e.target.value)}><option value="">Abaikan</option>{roles.map(r => <option key={r} value={r}>{pieceName(r)}</option>)}</select>
        <small>{p.real ? `${cm(p.w)} × ${cm(p.h)} cm di file` : 'Ukuran ikut pola studio'}{p.real && b ? `, studio ${cm(b[2] - b[0])} × ${cm(b[3] - b[1])}` : ''}</small></div>;
    })}</div>
    {data.warnings.map(w => <p key={w} className="note warn">{w}</p>)}
    <Check label="Hapus teks dan gambar yang sudah ada" checked={clear} onChange={setClear} /><Check label="Sembunyikan nama dan nomor pemain" checked={hide} onChange={setHide} />
    <div className="row"><Btn onClick={() => ref.current.close()}>Batal</Btn><Btn kind="primary" onClick={ok}>Pasang pola</Btn></div>
  </dialog>;
}

export default function Pattern() {
  useStudio(); const pick = useRef(null), [data, setData] = useState(null), [busy, setBusy] = useState(''), s = S(), used = PIECES.filter(n => s.skins[n] && model().pieces[n] && canDesign(n));
  const load = async e => { const f = e.target.files[0]; pick.current.value = ''; if (!f) return; setBusy('Membaca pola…'); await new Promise(r => setTimeout(r, 60)); try { setData({ ...(await importPattern(f)), name: f.name }); } catch (x) { toast(x.message || 'Gagal memproses file.'); } setBusy(''); };
  return <><Btn kind="wide" disabled={!!busy} onClick={() => pick.current.click()}>{busy || 'Impor pola PNG / CDR'}</Btn>
    <input ref={pick} type="file" accept=".png,.jpg,.jpeg,.svg,.webp,.cdr,.zip,image/*" hidden onChange={load} />
    {used.length > 0 && <ul className="used">{used.map(n => <li key={n}>Pola {pieceName(n).toLowerCase()}<button className="link" onClick={() => change(x => { delete x.skins[n]; })}>Lepas</button></li>)}</ul>}
    {data && <Assign data={data} onClose={() => setData(null)} />}</>;
}
