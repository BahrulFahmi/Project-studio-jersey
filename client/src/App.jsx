import { useEffect } from 'react';
import { toast, useStudio, ui, boot, commit, goUndo, goRedo, removeLayer, duplicate, selected, edit, setUi, addFiles } from './store.js';
import { FONTS, doc, fitText } from './engine/sheet.js';
import { getView } from './engine/view3d.js';
import Header from './components/Header.jsx';
import Dialogs from './components/Dialogs.jsx';
import Design from './steps/Editor.jsx';
import Order from './steps/Order.jsx';
import Landing from './steps/Landing.jsx';
import Products from './steps/Products.jsx';
import Prices from './steps/Prices.jsx';
import Contact from './steps/Contact.jsx';
import { lazy, Suspense } from 'react';
const Admin = lazy(() => import('./steps/Admin.jsx'));

const STEPS = [['desain', 'Desain'], ['pesanan', 'Pesanan']];
// Shop pages. A hash may carry more after a slash (#produk/jaket opens that product), so only the first part picks the page.
const SITE = { beranda: Landing, produk: Products, harga: Prices, kontak: Contact };
const route = () => { const h = location.hash.slice(1).split('/')[0]; return h === 'login' ? 'admin' : STEPS.some(s => s[0] === h) || SITE[h] || h === 'admin' ? h : 'beranda'; };
let nudgeT;
function onKey(e) {
  if (!ui.ready || ui.step !== 'desain') return;
  const t = e.target, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !['checkbox', 'color', 'range'].includes(t.type);
  if (typing) return; const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? goRedo() : goUndo(); }
  else if (mod && k === 'y') { e.preventDefault(); goRedo(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicate(); }
  else if (t.type === 'range') return;
  else if ((k === 'delete' || k === 'backspace') && selected()) { e.preventDefault(); removeLayer(); }
  else if (k === 'escape') setUi({ sel: null });
  else if (k.startsWith('arrow') && selected()) {
    e.preventDefault(); const l = selected(), d = e.shiftKey ? 1 : .1;
    edit(() => { if (k === 'arrowleft') l.x -= d; if (k === 'arrowright') l.x += d; if (k === 'arrowup') l.y += d; if (k === 'arrowdown') l.y -= d; });
    clearTimeout(nudgeT); nudgeT = setTimeout(commit, 400);
  }
}

export default function App() {
  const v = useStudio();
  useEffect(() => {
    const hash = () => { const step = route(); if (step !== ui.step && SITE[step]) scrollTo(0, 0); setUi({ step }); };
    const paste = e => { const f = [...(e.clipboardData?.files || [])]; if (f.length && ui.step === 'desain') addFiles(f); };
    hash();
    Promise.allSettled(FONTS.map(([f, , w]) => document.fonts.load(`${w} 40px "${f}"`))).then(boot).then(() => { doc.state.layers.forEach(l => l.type !== 'text' && fitText(l)); });
    const saved = e => { const { name, where } = e.detail; if (where === 'picked') toast(`${name} tersimpan.`); else if (where === 'downloads') toast(`${name} tersimpan di folder Unduhan (Downloads).`); };
    addEventListener('jersey-saved', saved);
    addEventListener('popstate', hash); addEventListener('hashchange', hash); addEventListener('keydown', onKey); addEventListener('paste', paste);
    return () => { removeEventListener('jersey-saved', saved); removeEventListener('popstate', hash); removeEventListener('hashchange', hash); removeEventListener('keydown', onKey); removeEventListener('paste', paste); };
  }, []);
  useEffect(() => { if (ui.ready && ui.step === 'desain') getView().sync(); }, [v]);
  const Page = SITE[ui.step];
  if (Page) return <Page key={ui.step} />;
  if (ui.step === 'admin') return <Suspense fallback={null}><Admin /></Suspense>;
  if (!ui.ready) return <p className="loading">Menyiapkan jersey…</p>;
  return <div className={'shell ' + ui.step}>
    <Header />
    <main>{ui.step === 'desain' ? <Design /> : <Order />}</main>
    <Dialogs />
    <div className="toast" role="status" hidden={!ui.toast}>{ui.toast}</div>
  </div>;
}
