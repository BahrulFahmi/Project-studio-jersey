import { useEffect, useState } from 'react';
import { COLLARS, collarsFor } from '../engine/sheet.js';
import { rupiah, fabricsOf } from '../pricing.js';
import Calculator from './Calculator.jsx';
import { PRODUCTS, PageHead, SitePage, openStudio, photo, scrollToId, sizeRow, takeCalc, useCatalog } from './site.jsx';

export default function Prices() {
  const cat = useCatalog(), [preset, setPreset] = useState(null);
  // Arriving from "Hitung harga" on another page: open the calculator on that model.
  useEffect(() => { const a = takeCalc(); if (!a) return; if (a.model) setPreset({ model: a.model, t: Date.now() }); setTimeout(() => scrollToId('hitung'), 300); }, []);
  const calc = model => { setPreset({ model, t: Date.now() }); setTimeout(() => scrollToId('hitung'), 50); };
  const price = k => cat?.products?.[k]?.price, base = fabricsOf(cat)[0]?.name;

  return <SitePage page="harga" title="Harga · CHTTN Basic" cat={cat}>
    <PageHead kick="Daftar harga" title="Harga" lead={`Harga per pcs, bisa pesan satuan. Sudah termasuk kerah biasa dan bahan ${base || 'standar'}.`}>
      <div className="lp-actions"><button type="button" className="lp-btn main" onClick={() => scrollToId('hitung')}>Hitung pesanan</button><button type="button" className="lp-btn line" onClick={() => scrollToId('tambahan')}>Biaya tambahan</button></div>
    </PageHead>

    <section className="lp-sec">
      <div className="lp-plist">{PRODUCTS.map((p, i) => {
        const m = sizeRow(p, 'M');
        return <article key={p.key} className="lp-prow rv" style={{ '--d': i }}>
          <a href={'#produk/' + p.key} className="lp-prow-pic" aria-label={'Detail ' + p.name}><img src={photo(cat, p.key, 'depan')} alt="" loading="lazy" draggable="false" /></a>
          <div className="lp-prow-main">
            <small>{p.use}</small>
            <h2>{p.name}</h2>
            <ul className="lp-prow-feats">{p.feats.map(f => <li key={f}>{f}</li>)}</ul>
            <dl className="lp-prow-spec">
              <div><dt>Kerah</dt><dd>{collarsFor(p.key).map(c => COLLARS[c].name).join(', ')}</dd></div>
              <div><dt>Ukuran M</dt><dd>{m.W} × {m.L} cm{m.sl ? `, lengan ${m.sl}` : ''}</dd></div>
              <div><dt>Ukuran</dt><dd>S sampai 3XL</dd></div>
            </dl>
          </div>
          <div className="lp-prow-price">
            <p><small>Mulai</small><b>{price(p.key) != null ? rupiah(price(p.key)) : '—'}</b><small>per pcs</small></p>
            <button type="button" className="lp-btn main small" onClick={() => calc(p.key)}>Hitung</button>
            <a href={'#produk/' + p.key} className="lp-btn line small">Detail</a>
          </div>
        </article>;
      })}</div>
    </section>

    <section id="tambahan" className="lp-sec">
      <div className="lp-head rv"><div><h2>Biaya tambahan</h2><p>Dihitung per pcs, kecuali biaya pesanan sedikit.</p></div></div>
      {cat ? <div className="lp-fees">
        <div className="lp-fee rv"><h3>Bahan</h3>{cat.fabricGroups.map(g => <div key={g.name} className="lp-fee-g"><p><b>{g.name}</b>{g.days ? ' · ' + g.days : ''}{g.express ? ' · bisa Express' : ''}</p><ul>{g.fabrics.map(([n, a]) => <li key={n}><span>{n}</span><b>{a ? '+' + rupiah(a) : 'Termasuk'}</b></li>)}</ul></div>)}</div>
        <div className="lp-fee rv" style={{ '--d': 1 }}><h3>Kerah</h3><ul>{Object.entries(cat.collars).filter(([k]) => k !== 'hood').map(([k, a]) => <li key={k}><span>{COLLARS[k]?.name || k}</span><b>{a ? '+' + rupiah(a) : 'Termasuk'}</b></li>)}</ul>
          {PRODUCTS.some(p => cat.products?.[p.key]?.collarIncluded) && <p className="lp-fee-note">{PRODUCTS.filter(p => cat.products?.[p.key]?.collarIncluded).map(p => p.name).join(' dan ')}: kerah sudah termasuk.</p>}
          <h3>Ukuran</h3><ul>{Object.entries(cat.sizes).filter(([, a]) => a).map(([k, a]) => <li key={k}><span>{k}</span><b>+{rupiah(a)}</b></li>)}<li><span>{Object.entries(cat.sizes).filter(([, a]) => !a).map(([k]) => k).join(', ')}</span><b>Termasuk</b></li></ul></div>
        <div className="lp-fee rv" style={{ '--d': 2 }}><h3>Biaya lain</h3>
          {cat.smallOrder.fee > 0 ? <p><b>Pesanan sedikit</b><br />Di bawah {cat.smallOrder.under} pcs ada biaya {rupiah(cat.smallOrder.fee)} per pesanan.</p> : <p><b>Pesanan satuan</b><br />Tidak ada biaya tambahan.</p>}
          <p><b>Express</b><br />{rupiah(cat.express.small)} per pcs sampai {cat.express.upTo} pcs, {rupiah(cat.express.large)} per pcs di atasnya. Hanya untuk bahan {cat.fabricGroups.filter(g => g.express).map(g => g.name).join(' dan ')}.</p></div>
      </div> : <p className="lp-muted">Memuat harga…</p>}
    </section>

    <section id="hitung" className="lp-sec">
      <div className="lp-head rv"><div><h2>Hitung pesanan</h2><p>Isi jumlah per ukuran, mulai dari 1 pcs. Bisa beberapa model sekaligus.</p></div></div>
      {cat ? <Calculator cat={cat} products={PRODUCTS} preset={preset} onDesign={openStudio} /> : <p className="lp-muted">Memuat harga…</p>}
      <p className="lp-muted lp-under">Ini perkiraan. Harga akhir dikonfirmasi admin lewat WhatsApp setelah pesanan dikirim. Ada pertanyaan? <a href="#kontak">Hubungi kami</a>.</p>
    </section>
  </SitePage>;
}
