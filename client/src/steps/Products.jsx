import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { COLLARS, collarsFor } from '../engine/sheet.js';
import { rupiah, fabricsOf } from '../pricing.js';
import { CollarIcon, Detail, PRODUCTS, PageHead, SitePage, SizeTable, askPrice, openStudio, photo, scrollToId, useCatalog } from './site.jsx';

const PARTS = [['p-model', 'Model'], ['p-bahan', 'Bahan'], ['p-kerah', 'Kerah'], ['p-ukuran', 'Ukuran']];
const sheetOf = () => { const k = location.hash.split('/')[1]; return PRODUCTS.some(p => p.key === k) ? k : null; };

// Highlights the section of the page in view.
function useSpy(ids) {
  const [on, setOn] = useState(ids[0]);
  useEffect(() => {
    const f = () => { let cur = ids[0]; for (const id of ids) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < innerHeight * .35) cur = id; } setOn(cur); };
    f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f);
  }, [ids]);
  return on;
}

export default function Products() {
  const cat = useCatalog(), [open, setOpen] = useState(sheetOf), [sizeTab, setSizeTab] = useState('pendek'), on = useSpy(PARTS.map(p => p[0]));
  // #produk/<model> opens that product's sheet, so a product can be linked and the back button closes the sheet.
  useEffect(() => { const f = () => setOpen(sheetOf()); addEventListener('popstate', f); addEventListener('hashchange', f); return () => { removeEventListener('popstate', f); removeEventListener('hashchange', f); }; }, []);
  const show = (key, el) => {
    history.pushState({ sheet: 1 }, '', '#produk/' + key);
    const pic = el?.querySelector('.lp-card-pic');
    if (!pic || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setOpen(key);
    pic.style.viewTransitionName = 'lp-pic';
    const vt = document.startViewTransition(() => { pic.style.viewTransitionName = ''; flushSync(() => setOpen(key)); });
    vt.finished.finally(() => { pic.style.viewTransitionName = ''; });
  };
  const close = useCallback(() => { if (history.state?.sheet) history.back(); else { history.replaceState(null, '', '#produk'); setOpen(null); } }, []);
  const price = k => cat?.products?.[k]?.price, base = fabricsOf(cat)[0]?.name, sizeP = PRODUCTS.find(p => p.key === sizeTab);
  const collarModels = c => PRODUCTS.filter(p => collarsFor(p.key).includes(c)).map(p => p.name.replace('Jersey ', ''));

  return <SitePage page="produk" title="Produk · CHTTN Basic" cat={cat}>
    <PageHead kick="Katalog" title="Produk" lead="Model, bahan, kerah, dan ukuran yang bisa dipilih. Semua full printing sublim dan bisa dipesan satuan." />
    <nav className="lp-subnav" aria-label="Bagian halaman">{PARTS.map(([id, l]) => <button type="button" key={id} aria-current={on === id || undefined} onClick={() => scrollToId(id)}>{l}</button>)}</nav>

    <section id="p-model" className="lp-sec">
      <div className="lp-head rv"><div><h2>Model</h2><p>Ketuk model untuk lihat foto dari tiap sisi, kerah, dan ukuran.</p></div></div>
      <div className="lp-grid">
        {PRODUCTS.map((p, i) => <button type="button" key={p.key} className="lp-card rv" style={{ '--d': i }} onClick={e => show(p.key, e.currentTarget)}>
          <span className="lp-card-pic"><img src={photo(cat, p.key, 'depan')} alt="" draggable="false" loading="lazy" /></span>
          <span className="lp-card-body">
            <b>{p.name}</b>
            <small>{p.use}</small>
            <span className="lp-card-tags">{collarsFor(p.key).map(c => <em key={c}>{COLLARS[c].name}</em>)}</span>
            <span className="lp-card-foot"><span>{price(p.key) != null ? <><small>Mulai</small>{rupiah(price(p.key))}</> : 'Lihat detail'}</span><i aria-hidden="true">→</i></span>
          </span>
        </button>)}
      </div>
    </section>

    <section id="p-bahan" className="lp-sec">
      <div className="lp-head rv"><div><h2>Bahan</h2><p>Harga dasar sudah termasuk bahan {base || 'termurah'}. Bahan lain menambah harga per pcs.</p></div></div>
      {cat ? <div className="lp-fabrics">{cat.fabricGroups.map((g, gi) => <div key={g.name} className="lp-fab-g rv" style={{ '--d': gi }}>
        <header><h3>{g.name}</h3><p>{[g.days && 'Pengerjaan ' + g.days, g.express && 'Bisa Express'].filter(Boolean).join(' · ')}</p></header>
        <ul>{g.fabrics.map(([n, a, t]) => <li key={n}><div><b>{n}</b>{t && <p>{t}</p>}</div><span className={a ? '' : 'inc'}>{a ? '+' + rupiah(a) : 'Termasuk'}</span></li>)}</ul>
      </div>)}</div> : <p className="lp-muted">Memuat bahan…</p>}
    </section>

    <section id="p-kerah" className="lp-sec">
      <div className="lp-head rv"><div><h2>Kerah</h2><p>Kerah bisa beda warna dari badan. Pilihan kerah tergantung model.</p></div></div>
      <div className="lp-collars">{Object.keys(COLLARS).filter(c => c !== 'hood').map((c, i) => {
        const add = cat?.collars?.[c];
        return <div key={c} className="lp-collar rv" style={{ '--d': i }}>
          <CollarIcon k={c} />
          <b>{COLLARS[c].name}</b>
          <span className={add ? '' : 'inc'}>{cat ? (add ? '+' + rupiah(add) : 'Termasuk') : ''}</span>
          <small>{collarModels(c).join(', ')}{add && c === 'sanghai' && cat?.products?.jaket?.collarIncluded ? '. Di jaket sudah termasuk.' : ''}</small>
        </div>;
      })}</div>
    </section>

    <section id="p-ukuran" className="lp-sec">
      <div className="lp-head rv"><div><h2>Ukuran</h2><p>Ukuran jadi dalam cm. Lebar dada diukur rata dari ketiak kiri ke ketiak kanan. Bandingkan dengan baju yang biasa dipakai.</p></div></div>
      <div className="lp-tabs" role="tablist">{PRODUCTS.map(p => <button type="button" role="tab" key={p.key} aria-selected={p.key === sizeTab} onClick={() => setSizeTab(p.key)}>{p.name.replace('Jersey ', '')}</button>)}</div>
      <SizeTable p={sizeP} />
      {cat && Object.values(cat.sizes).some(Boolean) && <p className="lp-muted lp-under">Tambahan harga: {Object.entries(cat.sizes).filter(([, a]) => a).map(([k, a]) => `${k} +${rupiah(a)}`).join(', ')}.</p>}
    </section>

    <section className="lp-sec lp-band rv">
      <div><h2>Sudah ada pilihan?</h2><p>Desain di studio, atau hitung dulu harganya.</p></div>
      <div className="lp-actions">
        <button type="button" className="lp-btn line" onClick={() => askPrice(null)}>Hitung harga</button>
        <button type="button" className="lp-btn main" onClick={() => openStudio()}>Desain sekarang</button>
      </div>
    </section>

    {open && <Detail key={open} p={PRODUCTS.find(p => p.key === open)} cat={cat} onClose={close} />}
  </SitePage>;
}
