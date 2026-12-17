import { useEffect, useRef, useState } from 'react';
import { COLLARS, SIZES, collarsFor } from '../engine/sheet.js';
import { estimate, fabricsOf, rupiah, collarAdd } from '../pricing.js';

const blank = (cat, model = 'pendek') => ({ id: Math.random().toString(36).slice(2, 9), model, collar: collarsFor(model)[0], fabric: fabricsOf(cat)[0]?.name, qty: {} });

// A number that glides to its new value.
function useTween(v, ms = 450) {
  const [shown, setShown] = useState(v), from = useRef(v);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = v; return setShown(v); }
    const a = from.current, t0 = performance.now(); let raf = 0;
    const tick = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3, x = a + (v - a) * e; from.current = x; setShown(x); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [v, ms]);
  return Math.round(shown / 100) * 100;
}

// Order estimate: one or more product lines with a count per size, and the fees that follow from the totals.
export default function Calculator({ cat, products, preset, onDesign }) {
  const [lines, setLines] = useState(() => [blank(cat)]), [express, setExpress] = useState(false);
  const est = estimate(cat, lines, { express }), shown = useTween(est.total);
  const name = k => products.find(p => p.key === k)?.name || k;
  const set = (id, patch) => setLines(ls => ls.map(l => l.id === id ? { ...l, ...patch } : l));
  const setModel = (id, model) => set(id, { model, collar: collarsFor(model)[0] });
  const setQty = (id, size, n) => setLines(ls => ls.map(l => l.id === id ? { ...l, qty: { ...l.qty, [size]: Math.max(0, Math.min(999, n | 0)) } } : l));
  // "Hitung estimasi" in a product sheet: reuse an empty first line, otherwise add a new one.
  useEffect(() => {
    if (!preset) return;
    setLines(ls => ls.length === 1 && !Object.values(ls[0].qty).some(Boolean) ? [{ ...blank(cat, preset.model), id: ls[0].id }] : [...ls, blank(cat, preset.model)]);
  }, [preset, cat]);
  useEffect(() => { if (!est.canExpress) setExpress(false); }, [est.canExpress]);

  return <div className="lp-calc">
    <div className="lp-lines">
      {lines.map((l, i) => {
        const row = est.rows[i], groups = cat.fabricGroups;
        return <fieldset key={l.id} className="lp-line">
          <legend>Produk {i + 1}</legend>
          {lines.length > 1 && <button type="button" className="lp-x" aria-label={`Hapus produk ${i + 1}`} onClick={() => setLines(ls => ls.filter(x => x.id !== l.id))}>Hapus</button>}
          <div className="lp-selects">
            <label><span>Model</span><select value={l.model} onChange={e => setModel(l.id, e.target.value)}>{products.filter(p => cat.products[p.key]?.price != null).map(p => <option key={p.key} value={p.key}>{p.name} ({rupiah(cat.products[p.key].price)})</option>)}</select></label>
            <label><span>Kerah</span><select value={l.collar} onChange={e => set(l.id, { collar: e.target.value })}>{collarsFor(l.model).map(c => <option key={c} value={c}>{COLLARS[c].name}{collarAdd(cat, l.model, c) ? ` (+${rupiah(collarAdd(cat, l.model, c))})` : ''}</option>)}</select></label>
            <label><span>Bahan</span><select value={l.fabric} onChange={e => set(l.id, { fabric: e.target.value })}>{groups.map(g => <optgroup key={g.name} label={`${g.name} · ${g.days}`}>{g.fabrics.map(([n, a]) => <option key={n} value={n}>{n}{a ? ` (+${rupiah(a)})` : ''}</option>)}</optgroup>)}</select></label>
          </div>
          <div className="lp-qty">
            {SIZES.map(s => { const n = l.qty[s] || 0; return <div key={s} className={n ? 'on' : ''}>
              <span>{s}{cat.sizes[s] ? <small>+{cat.sizes[s] / 1000}rb</small> : null}</span>
              <div className="lp-step">
                <button type="button" aria-label={`Kurangi ${s}`} disabled={!n} onClick={() => setQty(l.id, s, n - 1)}>−</button>
                <input inputMode="numeric" aria-label={`Jumlah ukuran ${s}`} value={n || ''} placeholder="0" onChange={e => setQty(l.id, s, e.target.value.replace(/\D/g, ''))} />
                <button type="button" aria-label={`Tambah ${s}`} onClick={() => setQty(l.id, s, n + 1)}>+</button>
              </div>
            </div>; })}
          </div>
          <p className="lp-line-sum">{row.n ? <>{row.n} pcs · <b>{rupiah(row.sum)}</b></> : 'Belum ada jumlah'}</p>
        </fieldset>;
      })}
      <button type="button" className="lp-btn line" onClick={() => setLines(ls => [...ls, blank(cat)])}>+ Tambah produk lain</button>
    </div>

    <aside className="lp-total" aria-live="polite">
      <h3>Estimasi total</h3>
      <p className="lp-big">{rupiah(shown)}</p>
      {est.n ? <ul>
        {est.rows.filter(r => r.n).map(r => <li key={r.id}><span>{name(r.model)} · {COLLARS[r.collar].name} · {r.fabric}<small>{r.sizes.map(s => `${s.size} ${s.n}`).join(', ')}</small></span><b>{rupiah(r.sum)}</b></li>)}
        {est.expressFee > 0 && <li><span>Express<small>{est.n} pcs × {rupiah(est.expressFee / est.n)}</small></span><b>{rupiah(est.expressFee)}</b></li>}
        {est.smallFee > 0 && <li><span>Pesanan kecil<small>di bawah {cat.smallOrder.under} pcs</small></span><b>{rupiah(est.smallFee)}</b></li>}
      </ul> : <p className="lp-muted">Isi jumlah per ukuran untuk melihat total.</p>}
      <label className={'lp-check' + (est.canExpress ? '' : ' off')}>
        <input type="checkbox" checked={express} disabled={!est.canExpress} onChange={e => setExpress(e.target.checked)} />
        <span>Pakai Express<small>{est.canExpress ? 'Selesai lebih cepat' : `Hanya untuk bahan ${cat.fabricGroups.filter(g => g.express).map(g => g.name).join(' dan ')}`}</small></span>
      </label>
      <p className="lp-muted small">{est.n} pcs. Estimasi, harga akhir dikonfirmasi saat pesanan diperiksa.</p>
      <button type="button" className="lp-btn main wide" onClick={() => onDesign(lines[0].model)}>Lanjut desain</button>
    </aside>
  </div>;
}
