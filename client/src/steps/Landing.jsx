import { useEffect, useMemo, useRef, useState } from 'react';
import { COLLARS } from '../engine/sheet.js';
import Showcase3D from './Showcase3D.jsx';
import { rupiah, unitPrice } from '../pricing.js';
import Rack3D from './Rack3D.jsx';
import { KITS, PRODUCTS, SitePage, Words, bringToStudio, lowest, openStudio, photo, productName, readable, useCatalog } from './site.jsx';

const MOTIFS = [['plain', 'Polos'], ['band', 'Pita'], ['hoops', 'Garis'], ['fade', 'Halftone']];
// Where the jersey faces while each part of the story is on screen.
const STORY = [
  { yaw: 0, tag: 'Depan', title: 'Logo atau tulisan di dada', text: 'Pasang logo sendiri, nama usaha, atau gambar apa saja. Dicetak sublim menyatu dengan serat kain, jadi tidak mengelupas.' },
  { yaw: -1.35, tag: 'Samping', title: 'Lengan dan kerah', text: 'Lengan, kerah, dan list manset bisa beda warna. Pilih O-Neck, V-Neck, Polo, atau Sanghai.' },
  { yaw: -Math.PI, tag: 'Belakang', title: 'Nama di punggung, kalau mau', text: 'Boleh polos, boleh pakai nama dan nomor. Pesan beberapa pcs, nama tiap baju bisa beda.' },
];

// Photos of finished orders as a pile of prints: drag or flick the top one away and it goes to the bottom.
function Deck({ items }) {
  const [top, setTop] = useState(0), [drag, setDrag] = useState(null), [gone, setGone] = useState(null), start = useRef(null), n = items.length;
  const next = dir => { setGone({ i: top, dir }); setTop((top + 1) % n); setDrag(null); setTimeout(() => setGone(null), 420); };
  const prev = () => setTop((top - 1 + n) % n);
  const down = e => { if (e.button > 0) return; start.current = { x: e.clientX, y: e.clientY, t: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = e => { const s = start.current; if (!s) return; setDrag({ x: e.clientX - s.x, y: (e.clientY - s.y) * .3 }); };
  const up = e => { const s = start.current; start.current = null; if (!s) return; const dx = e.clientX - s.x, v = dx / (performance.now() - s.t); if (n > 1 && (Math.abs(dx) > 110 || Math.abs(v) > .6)) next(Math.sign(dx) || 1); else setDrag(null); };
  const cur = items[top];
  return <div className="lp-deck-wrap">
    <div className="lp-deck" role="region" aria-roledescription="tumpukan foto" aria-label="Hasil jadi" tabIndex={0} onKeyDown={e => { if (e.key === 'ArrowRight') next(1); if (e.key === 'ArrowLeft') prev(); }}>
      {items.map((g, i) => {
        const depth = (i - top + n) % n; if (depth > 3 && gone?.i !== i) return null;
        const isTop = depth === 0, out = gone?.i === i, tilt = ((i * 37) % 9) - 4;
        const t = out ? `translate(${gone.dir * 130}%, -6%) rotate(${gone.dir * 18}deg)` : isTop && drag ? `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)` : `translate(${depth * 16}px, ${depth * 6}px) scale(${1 - depth * .04}) rotate(${isTop ? 0 : tilt * 1.6}deg)`;
        return <figure key={g.src + i} className={'lp-print' + (isTop ? ' top' : '') + (isTop && drag ? ' held' : '') + (out ? ' out' : '')} style={{ transform: t, zIndex: out ? 10 : 9 - depth }}
          {...(isTop && !out ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } : {})}>
          <img src={g.src} alt={g.title || 'Hasil jadi'} draggable="false" loading={depth ? 'lazy' : 'eager'} />
        </figure>;
      })}
    </div>
    <div className="lp-deck-cap" key={top} aria-live="polite">
      <span className="lp-ex-n">{String(top + 1).padStart(2, '0')}<small> / {String(n).padStart(2, '0')}</small></span>
      {cur.title && <b>{cur.title}</b>}
      {(cur.note || cur.model) && <p>{[cur.model && productName(cur.model), cur.note].filter(Boolean).join(' · ')}</p>}
      {n > 1 && <div className="lp-arrows"><button type="button" aria-label="Foto sebelumnya" onClick={prev}>‹</button><button type="button" aria-label="Foto berikutnya" onClick={() => next(1)}>›</button></div>}
    </div>
  </div>;
}

export default function Landing() {
  const cat = useCatalog(), [kit, setKit] = useState(0), [motif, setMotif] = useState('plain');
  const rail = useRef(null), drag = useRef(null), [prog, setProg] = useState(0), story = useRef(null);
  const [chest, setChest] = useState('CHTTN'), [pname, setPname] = useState('RAKA'), [num, setNum] = useState(''), [yaw, setYaw] = useState(-.35), [part, setPart] = useState(-1);
  const [, body, accent, ink] = KITS[kit], design = useMemo(() => ({ body, accent, ink, pattern: motif, chest, name: pname, number: num }), [body, accent, ink, motif, chest, pname, num]);
  const examples = cat?.examples || [], gallery = cat?.gallery || [];
  const [exI, setExI] = useState(0), ex = examples[Math.min(exI, examples.length - 1)], exRef = useRef(null); exRef.current = setExI;
  // The story column drives which side of the jersey faces the reader.
  useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const arts = [...(story.current?.querySelectorAll('.lp-story') || [])], sb = story.current?.parentElement.querySelector('.lp-show-stage')?.getBoundingClientRect(), stacked = innerWidth <= 980;
      const mid = stacked && sb ? sb.bottom + (innerHeight - sb.bottom) * .45 : innerHeight * .55; // on phones the jersey sits on top, so read below it
      let i = -1, f = 0; arts.forEach((a, k) => { const r = a.getBoundingClientRect(); if (r.top < mid) { i = k; f = Math.min(1, (mid - r.top) / r.height); } });
      setPart(i);
      if (i < 0) setYaw(-.35); else { const a = STORY[i].yaw, b = STORY[i + 1]?.yaw ?? a, k = Math.max(0, (f - .55) / .45); setYaw(a + (b - a) * k * k * (3 - 2 * k)); }
    }); };
    on(); addEventListener('scroll', on, { passive: true }); addEventListener('resize', on);
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  // Cards lean toward the pointer.
  const tilt = e => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; e.currentTarget.style.setProperty('--rx', `${-y * 7}deg`); e.currentTarget.style.setProperty('--ry', `${x * 9}deg`); e.currentTarget.style.setProperty('--mx', `${(x + .5) * 100}%`); };
  const untilt = e => { e.currentTarget.style.setProperty('--rx', '0deg'); e.currentTarget.style.setProperty('--ry', '0deg'); };
  const studio = e => { e.preventDefault(); openStudio(); };
  const price = k => cat?.products?.[k]?.price, low = lowest(cat);
  // The product rail scrolls natively on touch; with a mouse it can be dragged too, and a drag does not count as a click.
  const railDown = e => { if (e.pointerType !== 'mouse') return; drag.current = { x: e.clientX, s: rail.current.scrollLeft, moved: false }; };
  const railMove = e => { const d = drag.current; if (!d) return; const mx = e.clientX - d.x; if (Math.abs(mx) > 5) { d.moved = true; rail.current.classList.add('dragging'); } rail.current.scrollLeft = d.s - mx; };
  const railUp = () => { if (!drag.current) return; setTimeout(() => { drag.current = null; }, 0); rail.current.classList.remove('dragging'); };
  const slide = d => { const r = rail.current, c = r.firstElementChild; r.scrollBy({ left: d * (c.offsetWidth + 16), behavior: 'smooth' }); };
  const onScroll = () => { const r = rail.current; setProg(r.scrollLeft / Math.max(1, r.scrollWidth - r.clientWidth)); };
  const exPrice = ex && cat ? unitPrice(cat, { model: ex.model, collar: ex.collar, fabric: ex.fabric, size: 'M' }) : null;

  return <SitePage page="beranda" title="CHTTN Basic · Kaos dan jersey custom, bisa satuan" cat={cat} style={{ '--kit': body, '--kit-acc': readable(accent, body) }}>
    <section id="contoh" className="lp-top" style={ex ? { '--ex': ex.body, '--ex-acc': readable(ex.accent, ex.body) } : undefined}>
      <header className="lp-top-head">
        <div>
          <p className="lp-kick">Custom printing · bisa satuan</p>
          <h1><Words text="Kaos dan jersey custom," /><br /><span className="lp-h-acc"><Words text="mulai 1 pcs." start={400} /></span></h1>
        </div>
        <div className="lp-top-side">
          <p>Pilih contoh di rak atau desain sendiri di studio 3D. Full printing sublim, ukuran S sampai 3XL{low != null ? <>, mulai <b>{rupiah(low)}</b></> : null}.</p>
          <div className="lp-actions">
            <a href="#desain" className="lp-btn main" onClick={studio}>Desain sekarang</a>
            <a href="#harga" className="lp-btn line">Lihat harga</a>
          </div>
        </div>
      </header>
      <div className="lp-top-stage">
        <div className="lp-ex-light" aria-hidden="true" />
        {examples.length > 0 && <Rack3D items={examples} index={exI} onIndex={exRef}>
          {exPrice != null && <div className="lp-tag" aria-hidden="true"><i className="lp-tag-string" /><div className="lp-tag-card" key={ex.id}><small>{ex.use || 'Custom'}</small><b>{rupiah(exPrice)}</b><span>per pcs</span></div></div>}
        </Rack3D>}
      </div>
      {ex && <div className="lp-top-bar">
        <div className="lp-top-name" key={ex.id} aria-live="polite">
          <span className="lp-ex-n">{String(exI + 1).padStart(2, '0')}<small> / {String(examples.length).padStart(2, '0')}</small></span>
          <b>{ex.label}</b>
          <small>{productName(ex.model).replace('Jersey ', '')} · {COLLARS[ex.collar]?.name} · {ex.fabric}{exPrice != null ? ` · ${rupiah(exPrice)}` : ''}</small>
        </div>
        <div className="lp-top-go">
          <div className="lp-arrows"><button type="button" aria-label="Contoh sebelumnya" disabled={exI === 0} onClick={() => setExI(exI - 1)}>‹</button><button type="button" aria-label="Contoh berikutnya" disabled={exI === examples.length - 1} onClick={() => setExI(exI + 1)}>›</button></div>
          <button type="button" className="lp-btn main" onClick={() => bringToStudio(ex)}>Pakai desain ini</button>
        </div>
        <div className="lp-ex-dots" aria-hidden="true">{examples.map((e, i) => <i key={e.id} className={i === exI ? 'on' : ''} style={{ '--c': e.body }} onClick={() => setExI(i)} />)}</div>
      </div>}
    </section>

    <section className="lp-points" aria-label="Keunggulan">
      <ul>
        <li className="rv" style={{ '--d': 0 }}><b>Mulai 1 pcs</b><p>{cat?.smallOrder?.fee ? `Di bawah ${cat.smallOrder.under} pcs ada biaya ${rupiah(cat.smallOrder.fee)} per pesanan.` : 'Pesan satu pun dikerjakan.'}</p></li>
        <li className="rv" style={{ '--d': 1 }}><b>Desain sendiri</b><p>Atur warna, logo, dan tulisan di studio, lihat hasilnya dalam 3D.</p></li>
        <li className="rv" style={{ '--d': 2 }}><b>Full printing sublim</b><p>Warna menyatu dengan kain, tidak mengelupas.</p></li>
        <li className="rv" style={{ '--d': 3 }}><b>S sampai 3XL</b><p>Ukuran jadi tercantum di tabel, bisa dicek sebelum pesan.</p></li>
      </ul>
    </section>

    <section id="katalog" className="lp-sec">
      <div className="lp-head rv">
        <div><h2>Produk</h2><p>Ketuk model untuk lihat foto, kerah, ukuran, dan harga.</p></div>
        <div className="lp-head-go">
          <a href="#produk" className="lp-more-link">Semua produk <i aria-hidden="true">→</i></a>
          <div className="lp-arrows"><button type="button" aria-label="Geser kiri" onClick={() => slide(-1)}>‹</button><button type="button" aria-label="Geser kanan" onClick={() => slide(1)}>›</button></div>
        </div>
      </div>
      <div ref={rail} className="lp-rail" onScroll={onScroll} onPointerDown={railDown} onPointerMove={railMove} onPointerUp={railUp} onPointerLeave={railUp}>
        {PRODUCTS.map((p, i) => <a key={p.key} href={'#produk/' + p.key} className="lp-card rv" style={{ '--d': i }} draggable="false" onClick={e => drag.current?.moved && e.preventDefault()} onPointerMove={tilt} onPointerLeave={untilt}>
          <span className="lp-card-pic"><img src={photo(cat, p.key, 'depan')} alt="" draggable="false" loading="lazy" /></span>
          <span className="lp-card-body">
            <b>{p.name}</b>
            <small>{p.use}</small>
            <span className="lp-card-foot"><span>{price(p.key) != null ? <><small>Mulai</small>{rupiah(price(p.key))}</> : 'Lihat detail'}</span><i aria-hidden="true">→</i></span>
          </span>
        </a>)}
      </div>
      <div className="lp-progress" aria-hidden="true"><i style={{ width: `${25 + prog * 75}%` }} /></div>
    </section>

    <section id="coba" className="lp-show">
      <div className="lp-show-copy" ref={story}>
        <header className="lp-hero">
          <p className="lp-kick rv">Coba sekarang</p>
          <h2 className="rv">Pilih warna, lihat langsung.</h2>
          <p className="lp-lead rv">Ganti warna dan motif, isi tulisan di dada dan nama di punggung. Putar bajunya untuk melihat semua sisi.</p>
          <div className="lp-config rv">
            <div className="lp-sw" role="radiogroup" aria-label="Warna">
              {KITS.map(([n, b, a], i) => <button type="button" key={n} role="radio" aria-checked={i === kit} aria-label={n} title={n} onClick={() => setKit(i)} style={{ '--b': b, '--a': a }} />)}
            </div>
            <div className="lp-motifs" role="radiogroup" aria-label="Motif">{MOTIFS.map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={motif === k} onClick={() => setMotif(k)}>{l}</button>)}</div>
            <div className="lp-fields">
              <label className="wide"><span>Tulisan di dada</span><input value={chest} maxLength={14} onChange={e => setChest(e.target.value)} placeholder="Kosongkan untuk polos" /></label>
              <label><span>Nama di punggung</span><input value={pname} maxLength={12} onChange={e => setPname(e.target.value)} placeholder="Opsional" /></label>
              <label className="no"><span>No.</span><input value={num} inputMode="numeric" maxLength={2} onChange={e => setNum(e.target.value.replace(/\D/g, ''))} placeholder="–" /></label>
            </div>
          </div>
          <div className="lp-actions rv">
            <button type="button" className="lp-btn main" onClick={() => bringToStudio({ ...design, model: 'pendek', collar: 'v' })}>Lanjut di studio</button>
          </div>
        </header>
        {STORY.map((st, i) => <article key={st.tag} className={'lp-story' + (part === i ? ' on' : '')}>
          <span className="lp-story-n">0{i + 1}<small>{st.tag}</small></span>
          <h2>{st.title}</h2><p>{st.text}</p>
        </article>)}
      </div>
      <div className="lp-show-stage">
        <div className="lp-glow" aria-hidden="true" />
        <Showcase3D design={design} yaw={yaw} label="Pratinjau 3D baju. Geser untuk memutar." />
        <ol className="lp-sides" aria-hidden="true">{['Depan', 'Samping', 'Belakang'].map((t, i) => <li key={t} className={Math.max(0, part) === i ? 'on' : ''}>{t}</li>)}</ol>
      </div>
    </section>

    {gallery.length > 0 && <section id="hasil" className="lp-sec lp-hasil">
      <div className="lp-head rv"><div><h2>Hasil jadi</h2><p>Foto pesanan yang sudah dikirim. Geser fotonya untuk melihat berikutnya.</p></div></div>
      <Deck items={gallery} />
    </section>}

    <section id="cara" className="lp-sec">
      <div className="lp-head rv"><div><h2>Cara pesan</h2></div></div>
      <ol className="lp-steps">
        <li className="rv"><b>Pilih model</b><p>Ambil contoh dari rak, atau mulai dari model kosong.</p></li>
        <li className="rv"><b>Desain di studio</b><p>Atur warna, motif, logo, dan tulisan. Cek hasilnya dalam 3D.</p></li>
        <li className="rv"><b>Isi ukuran, kirim</b><p>Isi ukuran dan jumlah. Tambah nama dan nomor kalau perlu, lalu kirim pesanan.</p></li>
      </ol>
    </section>

    <section className="lp-sec lp-next">
      <a href="#harga" className="lp-next-a rv" style={{ '--d': 0 }}><small>Harga</small><b>{low != null ? `Mulai ${rupiah(low)} per pcs` : 'Daftar harga'}</b><span>Daftar harga, biaya tambahan, dan kalkulator pesanan.</span><i aria-hidden="true">→</i></a>
      <a href="#kontak" className="lp-next-a rv" style={{ '--d': 1 }}><small>Kontak</small><b>Tanya dulu sebelum pesan</b><span>Soal bahan, ukuran, atau desain.</span><i aria-hidden="true">→</i></a>
    </section>
  </SitePage>;
}
