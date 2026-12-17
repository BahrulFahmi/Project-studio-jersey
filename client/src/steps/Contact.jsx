import { useState } from 'react';
import { rupiah } from '../pricing.js';
import { PageHead, SitePage, openStudio, useCatalog, waLink } from './site.jsx';

const TOPICS = ['Harga', 'Bahan', 'Ukuran', 'Desain', 'Lainnya'];
const pretty = wa => wa.replace(/^62/, '0').replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3');

export default function Contact() {
  const cat = useCatalog(), k = cat?.contact || {}, [f, setF] = useState({ name: '', topic: 'Harga', text: '' });
  const maps = k.maps || (k.address && 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(k.address));
  // The question goes out through the customer's own WhatsApp; nothing is sent from this page.
  const send = e => {
    e.preventDefault();
    const msg = `Halo CHTTN Basic, saya ${f.name.trim() || 'mau tanya'}.\nTopik: ${f.topic}\n\n${f.text.trim()}`;
    window.open(waLink(k.whatsapp, msg), '_blank', 'noopener');
  };
  const days = cat?.fabricGroups?.map(g => g.days && `${g.name} ${g.days}`).filter(Boolean).join(', ');
  const faq = cat ? [
    ['Bisa pesan 1 pcs?', cat.smallOrder.fee ? `Bisa. Pesanan di bawah ${cat.smallOrder.under} pcs kena biaya ${rupiah(cat.smallOrder.fee)} per pesanan, bukan per pcs.` : 'Bisa, tanpa biaya tambahan.'],
    ['Berapa lama pengerjaannya?', days ? `Tergantung bahan: ${days}. Untuk bahan tertentu ada pilihan Express.` : 'Tergantung bahan dan jumlah. Tanyakan lewat WhatsApp.'],
    ['Bisa pakai logo atau gambar sendiri?', 'Bisa. Unggah logo atau gambar di studio desain, lalu atur posisi dan ukurannya. Hasilnya bisa dicek dalam 3D.'],
    ['Bagaimana cara bayarnya?', 'Setelah pesanan dikirim dari studio, admin menghubungi lewat WhatsApp untuk konfirmasi harga dan DP.'],
  ] : [];
  const items = [
    k.whatsapp && { t: 'WhatsApp', v: pretty(k.whatsapp), href: waLink(k.whatsapp), go: 'Chat' },
    k.instagram && { t: 'Instagram', v: '@' + k.instagram, href: `https://instagram.com/${k.instagram}`, go: 'Buka' },
    k.email && { t: 'Email', v: k.email, href: 'mailto:' + k.email, go: 'Kirim email' },
    k.address && { t: 'Alamat', v: k.address, href: maps, go: 'Buka peta' },
    k.hours && { t: 'Jam buka', v: k.hours },
  ].filter(Boolean);

  return <SitePage page="kontak" title="Kontak · CHTTN Basic" cat={cat}>
    <PageHead kick="Kontak" title="Tanya dulu, baru pesan." lead={k.note || 'Soal bahan, ukuran, harga, atau desain. Kirim pertanyaan, kami balas lewat WhatsApp.'} />

    <section className="lp-sec lp-contact">
      <ul className="lp-clist">
        {items.map((x, i) => <li key={x.t} className="rv" style={{ '--d': i }}>
          <small>{x.t}</small><b>{x.v}</b>
          {x.href && <a href={x.href} target={x.href.startsWith('mailto:') ? undefined : '_blank'} rel="noopener" className="lp-more-link">{x.go} <i aria-hidden="true">→</i></a>}
        </li>)}
        <li className="rv" style={{ '--d': items.length }}>
          <small>Langsung pesan</small><b>Desain sendiri di studio</b>
          <button type="button" className="lp-more-link" onClick={() => openStudio()}>Buka studio <i aria-hidden="true">→</i></button>
        </li>
      </ul>

      {k.whatsapp ? <form className="lp-ask rv" onSubmit={send}>
        <h2>Kirim pertanyaan</h2>
        <p>Pertanyaan dikirim lewat WhatsApp milikmu.</p>
        <label><span>Nama</span><input value={f.name} maxLength={40} autoComplete="name" onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <fieldset><legend>Topik</legend><div className="lp-motifs">{TOPICS.map(t => <button type="button" key={t} role="radio" aria-checked={f.topic === t} onClick={() => setF({ ...f, topic: t })}>{t}</button>)}</div></fieldset>
        <label><span>Pertanyaan</span><textarea rows={5} maxLength={600} value={f.text} onChange={e => setF({ ...f, text: e.target.value })} placeholder="Contoh: kaos lengan pendek 3 pcs, bahan Milano, ukuran L. Berapa lama jadinya?" /></label>
        <button className="lp-btn main" disabled={!f.text.trim()}>Kirim lewat WhatsApp</button>
      </form> : <div className="lp-ask rv"><h2>Pesan lewat studio</h2><p>Desain di studio, isi ukuran, lalu kirim pesanan. Admin akan menghubungi lewat WhatsApp untuk konfirmasi.</p><button type="button" className="lp-btn main" onClick={() => openStudio()}>Buka studio</button></div>}
    </section>

    {faq.length > 0 && <section className="lp-sec">
      <div className="lp-head rv"><div><h2>Yang sering ditanya</h2></div></div>
      <div className="lp-faq">{faq.map(([q, a], i) => <details key={q} className="rv" style={{ '--d': i }} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </section>}
  </SitePage>;
}
