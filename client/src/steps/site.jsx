// Pieces shared by the shop pages (Beranda, Produk, Harga, Kontak): navigation, footer, product data and the product sheet.
import { useEffect, useRef, useState } from 'react';
import { go, ui, setVariant, change, setPlayer } from '../store.js';
import { COLLARS, SIZES, collarsFor, grade, fitText } from '../engine/sheet.js';
import { loadCatalog, rupiah, unitPrice, fabricsOf, collarAdd } from '../pricing.js';
import './landing.css';

// Colourways for the "Coba warna" jersey: name, body, accent, lettering.
export const KITS = [['Hijau tua', '#2f4a3a', '#e9e4d4', '#e9e4d4'], ['Hitam', '#111318', '#c6ff3d', '#c6ff3d'], ['Putih', '#f2f4f8', '#ff5a1f', '#12172a'], ['Marun', '#7a1626', '#e8d9b0', '#e8d9b0'], ['Navy', '#14287f', '#ffffff', '#ffffff'], ['Krem', '#f5efe2', '#1b2b6b', '#1b2b6b']];
// Size M of each base pattern, in cm (width is flat across the chest). Other sizes follow grade() in the studio.
export const PRODUCTS = [
  { key: 'pendek', name: 'Jersey Lengan Pendek', use: 'Harian, olahraga, komunitas', M: { W: 52, L: 71, sl: 24 }, feats: ['Printing penuh dari depan sampai lengan', 'Bisa pesan satuan', 'Potongan reguler'] },
  { key: 'panjang', name: 'Jersey Lengan Panjang', use: 'Sepeda, touring, esport', M: { W: 52, L: 71, sl: 58 }, feats: ['Printing penuh termasuk lengan', 'Bisa pesan satuan', 'Potongan reguler'] },
  { key: 'basket', name: 'Jersey Basket', use: 'Basket dan santai', M: { W: 55, L: 77 }, feats: ['Leher depan scoop, belakang tinggi', 'Kerung lengan lebar untuk gerak bebas', 'List kerung lengan bisa beda warna'] },
  { key: 'jaket', name: 'Jaket', use: 'Harian, acara, seragam', M: { W: 60.5, L: 72, sl: 57 }, feats: ['Resleting penuh di depan', 'Kerah berdiri 6 cm', 'Rib pinggang dan rib manset'] },
];
export const VIEWS = [['depan', 'Depan'], ['belakang', 'Belakang'], ['samping', 'Samping']];
const bright = hex => { const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2); return .2126 * r + .7152 * g + .0722 * b > .18; };
// A colour that reads on the dark page: the accent if it is light, else the body, else white.
export const readable = (a, b) => (bright(a) ? a : bright(b) ? b : '#ffffff');
export const short = n => (n >= 1000 ? '+' + n / 1000 + 'rb' : '');
export const sizeRow = (p, s) => { const [fx, fy] = grade(s); return { W: Math.round(p.M.W * fx), L: Math.round(p.M.L * fy), sl: p.M.sl && Math.round(p.M.sl * fy) }; };
export const photo = (cat, k, v) => cat?.products?.[k]?.photos?.[v] || `/landing/${k}-${v}.webp`;
export const productName = k => PRODUCTS.find(p => p.key === k)?.name || k;
export const lowest = cat => { const v = cat ? PRODUCTS.map(p => cat.products?.[p.key]?.price).filter(x => x != null) : []; return v.length ? Math.min(...v) : null; };
export const waLink = (num, text = '') => `https://wa.me/${num}${text ? '?text=' + encodeURIComponent(text) : ''}`;

export function useCatalog() {
  const [cat, setCat] = useState(null);
  useEffect(() => { loadCatalog().then(setCat).catch(() => {}); }, []);
  return cat;
}

// Opens the studio, then switches it to the chosen product once it has loaded.
export function openStudio(model) {
  go('desain');
  if (!model) return;
  const t = setInterval(() => { if (ui.ready) { clearInterval(t); setVariant({ model }); } }, 100);
}

// Opens the studio with a design from the shop (model, collar, colours and lettering). It is one undoable change.
// The studio has no motifs of its own yet, so the motif stays behind.
export function bringToStudio(d) {
  go('desain');
  const t = setInterval(async () => {
    if (!ui.ready) return; clearInterval(t);
    await setVariant({ model: d.model || 'pendek', ...(d.collar ? { collar: d.collar } : {}) });
    change(s => {
      Object.assign(s.colors, { body: d.body, sleeve: d.body, collar: d.accent, trim: d.accent, rib: d.accent });
      const big = (d.team || d.chest || '').toUpperCase(), team = s.layers.find(l => l.type === 'text' && l.name === 'Nama tim');
      if (team) { team.visible = !!big; if (big) { team.text = big; team.color = d.ink; fitText(team); } }
      for (const l of s.layers) if (l.type === 'name' || l.type === 'number') l.color = d.ink;
    });
    setPlayer({ name: (d.name || '').toUpperCase(), number: d.number || '' });
  }, 100);
}

// The price page opens its calculator on the model asked for from another page.
let calcFor = null;
export const askPrice = model => { calcFor = { model }; location.hash = 'harga'; };
export const takeCalc = () => { const m = calcFor; calcFor = null; return m; };

// Smooth scroll to a section of the current page. Hash links are routes here, so sections are reached by id instead.
export const scrollToId = id => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

// Adds .in to elements with .rv once they scroll into view.
export function useReveal(root) {
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
    const watch = () => root.current?.querySelectorAll('.rv:not(.in)').forEach(el => io.observe(el)); watch();
    const mo = new MutationObserver(watch); mo.observe(root.current, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [root]);
}

export const Words = ({ text, start = 120 }) => text.split(' ').map((w, i) => <span key={i}><span className="lp-w"><span style={{ animationDelay: `${start + i * 70}ms` }}>{w}</span></span>{' '}</span>);

const LINKS = [['produk', 'Produk'], ['harga', 'Harga'], ['kontak', 'Kontak']];

function Nav({ page }) {
  const [menu, setMenu] = useState(false);
  const studio = e => { e.preventDefault(); openStudio(); };
  return <nav className="lp-nav">
    <a href="#beranda" className="lp-logo" aria-label="Beranda"><img src="/logo.webp" alt="CHTTN Basic" width="2000" height="433" /></a>
    <div className={'lp-links' + (menu ? ' open' : '')}>
      <a href="#beranda" className="lp-only-menu" aria-current={page === 'beranda' ? 'page' : undefined} onClick={() => setMenu(false)}>Beranda</a>
      {LINKS.map(([k, l]) => <a key={k} href={'#' + k} aria-current={page === k ? 'page' : undefined} onClick={() => setMenu(false)}>{l}</a>)}
    </div>
    <button type="button" className="lp-burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><span /><span /></button>
    <a href="#desain" className="lp-btn main small" onClick={studio}>Desain sekarang</a>
  </nav>;
}

function Foot({ cat }) {
  const k = cat?.contact || {};
  return <footer className="lp-foot">
    <div className="lp-foot-in">
      <div className="lp-foot-brand">
        <img src="/logo.webp" alt="CHTTN Basic" width="2000" height="433" />
        <p>Kaos, jersey, dan jaket custom full printing. Bisa pesan satuan.</p>
      </div>
      <div><h4>Halaman</h4><ul>
        <li><a href="#beranda">Beranda</a></li>{LINKS.map(([h, l]) => <li key={h}><a href={'#' + h}>{l}</a></li>)}
        <li><a href="#desain" onClick={e => { e.preventDefault(); openStudio(); }}>Studio desain</a></li>
      </ul></div>
      <div><h4>Hubungi</h4><ul>
        {k.whatsapp && <li><a href={waLink(k.whatsapp)} target="_blank" rel="noopener">WhatsApp</a></li>}
        {k.instagram && <li><a href={`https://instagram.com/${k.instagram}`} target="_blank" rel="noopener">@{k.instagram}</a></li>}
        {k.email && <li><a href={'mailto:' + k.email}>{k.email}</a></li>}
        <li><a href="#kontak">Halaman kontak</a></li>
      </ul></div>
    </div>
    <div className="lp-foot-bot">
      <p className="lp-credit">Foto jersey lengan pendek: <a href="https://www.vecteezy.com/free-png/soccer-jersey" target="_blank" rel="noopener">Vecteezy.com</a></p>
      <a href="#login" className="lp-admin-link">Masuk admin</a>
    </div>
  </footer>;
}

// Frame of every shop page: navigation, the page, the footer.
export function SitePage({ page, title, cat, style, children }) {
  const root = useRef(null);
  useReveal(root);
  useEffect(() => { document.title = title; return () => { document.title = 'Jersey Studio'; }; }, [title]);
  return <div className="lp" ref={root} style={style}>
    <Nav page={page} />
    <main className="lp-main">{children}</main>
    <Foot cat={cat} />
  </div>;
}

// Heading block at the top of the inner pages.
export const PageHead = ({ kick, title, lead, children }) => <header className="lp-phead">
  <p className="lp-kick">{kick}</p>
  <h1><Words text={title} /></h1>
  {lead && <p className="lp-plead">{lead}</p>}
  {children}
</header>;

function Jersey({ body, trim }) {
  return <div className="lp-jersey" style={{ '--body': body, '--trim': trim }}>
    <i className="lp-j-body" /><i className="lp-j-trim" />
    <img className="lp-j-shade" src="/landing/jersey-shade.webp" alt="" width="760" height="949" draggable="false" />
  </div>;
}

// A row of slides that follows the finger or mouse and settles on the nearest slide; a quick flick also turns the page.
function Swipe({ slides, label }) {
  const [i, setI] = useState(0), [dx, setDx] = useState(0), box = useRef(null), drag = useRef(null);
  const n = slides.length, to = k => { setI(Math.max(0, Math.min(n - 1, k))); setDx(0); };
  const down = e => { if (e.button > 0) return; drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), lock: null }; };
  const move = e => {
    const d = drag.current; if (!d) return; const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (d.lock === null && Math.hypot(mx, my) > 6) { d.lock = Math.abs(mx) > Math.abs(my); if (d.lock) box.current.setPointerCapture(e.pointerId); }
    if (!d.lock) return;
    const edge = (i === 0 && mx > 0) || (i === n - 1 && mx < 0); setDx(edge ? mx / 3 : mx);
  };
  const up = e => {
    const d = drag.current; drag.current = null; if (!d?.lock) return;
    const mx = e.clientX - d.x, v = mx / (performance.now() - d.t), w = box.current.clientWidth;
    to(mx < -w * .18 || v < -.45 ? i + 1 : mx > w * .18 || v > .45 ? i - 1 : i);
  };
  return <div className="lp-swipe" role="region" aria-roledescription="galeri" aria-label={label} tabIndex={0}
    onKeyDown={e => { if (e.key === 'ArrowRight') to(i + 1); if (e.key === 'ArrowLeft') to(i - 1); }}>
    <div ref={box} className={'lp-track' + (dx ? ' moving' : '')} style={{ transform: `translateX(calc(${-i * 100}% + ${dx}px))` }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {slides.map((s, k) => <div className="lp-slide" key={k} aria-hidden={k !== i} style={k === 0 ? { viewTransitionName: 'lp-pic' } : undefined}>{s.node}</div>)}
    </div>
    <button type="button" className="lp-nav-btn prev" aria-label="Sebelumnya" disabled={i === 0} onClick={() => to(i - 1)}>‹</button>
    <button type="button" className="lp-nav-btn next" aria-label="Berikutnya" disabled={i === n - 1} onClick={() => to(i + 1)}>›</button>
    <div className="lp-dots">{slides.map((s, k) => <button type="button" key={k} aria-label={s.label} aria-current={k === i} onClick={() => to(k)}><span>{s.label}</span></button>)}</div>
  </div>;
}

export function SizeTable({ p, pick, onPick }) {
  return <div className="lp-table-wrap"><table className="lp-table">
    <thead><tr><th>Ukuran</th><th>Lebar dada</th><th>Panjang</th>{p.M.sl && <th>Lengan</th>}</tr></thead>
    <tbody>{SIZES.map(s => { const r = sizeRow(p, s); return <tr key={s} className={s === pick ? 'on' : ''} onClick={() => onPick?.(s)}>
      <td>{s}</td><td>{r.W}</td><td>{r.L}</td>{p.M.sl && <td>{r.sl}</td>}</tr>; })}</tbody>
  </table></div>;
}

// The product sheet: photos to swipe, price, collars, sizes and details.
export function Detail({ p, cat, onClose }) {
  const [size, setSize] = useState('M'), sheet = useRef(null), pull = useRef(null), [dy, setDy] = useState(0);
  useEffect(() => {
    const key = e => e.key === 'Escape' && onClose(); addEventListener('keydown', key);
    const was = document.body.style.overflow; document.body.style.overflow = 'hidden'; sheet.current?.focus();
    return () => { removeEventListener('keydown', key); document.body.style.overflow = was; };
  }, [onClose]);
  const slides = VIEWS.map(([v, l]) => ({ label: l, node: <img src={photo(cat, p.key, v)} alt={`${p.name}, tampak ${l.toLowerCase()}`} draggable="false" /> }));
  if (p.key === 'pendek' && !cat?.products?.pendek?.photos?.depan?.startsWith('/media/')) slides.unshift({ label: 'Foto', node: <Jersey body={KITS[0][1]} trim={KITS[0][2]} /> });
  const r = sizeRow(p, size), collars = collarsFor(p.key), price = cat?.products?.[p.key]?.price, each = unitPrice(cat, { model: p.key, collar: collars[0], fabric: fabricsOf(cat)[0]?.name, size });
  // Drag the handle down to close the sheet on phones.
  const grab = { onPointerDown: e => { pull.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }, onPointerMove: e => pull.current !== null && setDy(Math.max(0, e.clientY - pull.current)), onPointerUp: () => { pull.current = null; if (dy > 110) onClose(); else setDy(0); } };
  return <div className="lp-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
    <div ref={sheet} className={'lp-sheet' + (dy ? ' pulling' : '')} role="dialog" aria-modal="true" aria-label={p.name} tabIndex={-1} style={{ transform: dy ? `translateY(${dy}px)` : undefined }}>
      <div className="lp-grab" {...grab}><i /></div>
      <button type="button" className="lp-close" aria-label="Tutup" onClick={onClose}>✕</button>
      <Swipe slides={slides} label={'Foto ' + p.name} />
      <div className="lp-info">
        <p className="lp-use">{p.use}</p>
        <h2>{p.name}</h2>
        <p className="lp-price">{price != null ? <><small>Mulai </small>{rupiah(price)}<small> / pcs</small></> : <span>Harga belum tersedia</span>}</p>
        <h3>Kerah</h3>
        <ul className="lp-chips">{collars.map(c => <li key={c}>{COLLARS[c].name}{collarAdd(cat, p.key, c) ? <small> {short(collarAdd(cat, p.key, c))}</small> : null}</li>)}</ul>
        <h3>Ukuran</h3>
        <div className="lp-sizes" role="radiogroup" aria-label="Ukuran">{SIZES.map(s => <button type="button" key={s} role="radio" aria-checked={s === size} onClick={() => setSize(s)}>{s}</button>)}</div>
        <p className="lp-dim">Lebar dada <b>{r.W} cm</b> · Panjang <b>{r.L} cm</b>{r.sl ? <> · Lengan <b>{r.sl} cm</b></> : null}</p>
        {each != null && <p className="lp-dim">Harga ukuran {size}: <b>{rupiah(each)}</b>{cat?.sizes?.[size] ? ` (termasuk tambahan ${rupiah(cat.sizes[size])})` : ''}</p>}
        <details className="lp-more"><summary>Tabel ukuran lengkap</summary><SizeTable p={p} pick={size} onPick={setSize} /></details>
        <h3>Detail</h3>
        <ul className="lp-feats">{p.feats.map(f => <li key={f}>{f}</li>)}</ul>
        <div className="lp-two">
          <button type="button" className="lp-btn line" onClick={() => askPrice(p.key)}>Hitung harga</button>
          <button type="button" className="lp-btn main" onClick={() => openStudio(p.key)}>Desain model ini</button>
        </div>
      </div>
    </div>
  </div>;
}

// Line drawing of each neckline, for the collar list.
const NECK = {
  o: <><path d="M24 7Q32 19 40 7" /><path d="M21.5 6Q32 23 42.5 6" /></>,
  v: <><path d="M24 7L32 21 40 7" /><path d="M21.5 6L32 25 42.5 6" /></>,
  silang: <><path d="M24 7L32 21 40 7" /><path d="M21.5 6L34 25" /><path d="M42.5 6L30 25" /></>,
  polo: <><path d="M23 6L28 17 32 11 36 17 41 6" /><path d="M30 13V28H34V13" /><circle cx="32" cy="18" r=".9" /><circle cx="32" cy="23" r=".9" /></>,
  sanghai: <><path d="M23.5 6.5V1.5H40.5V6.5" /><path d="M32 1.5V38" /><path d="M30.5 4H33.5" /></>,
};
export const CollarIcon = ({ k }) => <svg className="lp-neck" viewBox="0 0 64 40" aria-hidden="true">
  <path className="lp-neck-body" d="M24 6H20L4 14 10 26 16 23V38H48V23L54 26 60 14 44 6H40" />{NECK[k]}
</svg>;
