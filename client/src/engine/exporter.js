// Sublimation print files per size and per player, a spec sheet, and a minimal ZIP writer (store only).
import { halvesOf, doc, model, layout, regrade, fitPlayerText, livePieces, pieceName, COLLARS, paintPiece, tracePiece, bounds, layerOffsets, layerLabel, SIZES } from './sheet.js';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

export async function withDpi(blob, dpi) {
  const a = new Uint8Array(await blob.arrayBuffer()), ch = new Uint8Array(21), d = new DataView(ch.buffer), ppm = Math.round(dpi / .0254);
  d.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); d.setUint32(8, ppm); d.setUint32(12, ppm); ch[16] = 1; d.setUint32(17, crc(ch.subarray(4, 17)));
  const o = new Uint8Array(a.length + 21); o.set(a.subarray(0, 33)); o.set(ch, 33); o.set(a.subarray(33), 54); return o;
}
export function zip(files, type = 'application/zip') {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0, cl = 0;
  const now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  for (const [name, data] of files) {
    const n = enc.encode(name), c = crc(data), h = new DataView(new ArrayBuffer(30)), e = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, n.length, true);
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(12, tm, true); e.setUint16(14, dt, true); e.setUint32(16, c, true); e.setUint32(20, data.length, true); e.setUint32(24, data.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
    parts.push(h, n, data); cen.push(e, n); off += 30 + n.length + data.length; cl += 46 + n.length;
  }
  const z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, cl, true); z.setUint32(16, off, true);
  return new Blob([...parts, ...cen, z], { type });
}
export const f1 = n => (Math.round(n * 10) / 10).toFixed(1);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'jersey';
// Asks where to save when the browser allows it (Chrome, Edge); otherwise the file goes to the Downloads folder.
// The picker only opens right after a click, so long exports fall back to Downloads.
export async function download(blob, name) {
  const tell = where => window.dispatchEvent(new CustomEvent('jersey-saved', { detail: { name, where } }));
  if (window.showSaveFilePicker && navigator.userActivation?.isActive !== false) {
    try {
      const ext = name.slice(name.lastIndexOf('.')), h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: ext.slice(1).toUpperCase(), accept: { [blob.type || 'application/octet-stream']: [ext] } }] });
      const w = await h.createWritable(); await w.write(blob); await w.close(); tell('picked'); return 'picked';
    } catch (e) { if (e.name === 'AbortError') { tell('cancelled'); return 'cancelled'; } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  tell('downloads'); return 'downloads';
}
export const toBlob = (cv, type = 'image/png', q) => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('kanvas terlalu besar untuk browser ini')), type, q));

const BLEED = 1;
async function panelPng(n, dpi, side = 0) {
  const f = model().pieces[n].box, b = side < 0 ? [f[0], f[1], 0, f[3]] : side > 0 ? [0, f[1], f[2], f[3]] : f, k = dpi / 2.54, cv = document.createElement('canvas'); cv.width = Math.round((b[2] - b[0] + 2 * BLEED) * k); cv.height = Math.round((b[3] - b[1] + 2 * BLEED) * k);
  const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, (BLEED - b[0]) * k, (b[3] + BLEED) * k); paintPiece(c, n, { bleed: BLEED, stitch: 0 });
  const data = await withDpi(await toBlob(cv), dpi); cv.width = cv.height = 0; return data;
}
function sheetImage() {
  const L = layout(), k = 1500 / L.w, cv = document.createElement('canvas'); cv.width = 1500; cv.height = Math.round(L.h * k); const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
  for (const [n, [x, y]] of Object.entries(L.at)) {
    const b = model().pieces[n].box; c.setTransform(k, 0, 0, k, x * k, y * k); paintPiece(c, n); tracePiece(c, n); c.strokeStyle = '#222'; c.lineWidth = .15; c.stroke();
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#222'; c.font = '20px sans-serif'; c.textAlign = 'center'; c.fillText(`${pieceName(n)}, ${f1(b[2] - b[0])} x ${f1(b[3] - b[1])} cm`, x * k, (y - b[1]) * k + 26);
  }
  return cv.toDataURL('image/jpeg', .9);
}
export function specHtml() {
  const s = doc.state, m = model(), top = n => m.pieces[n].box[3];
  return `<!doctype html><html lang="id"><meta charset="utf-8"><title>Spesifikasi ${esc(s.title)}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px auto;max-width:960px;padding:0 16px}h1{font-size:24px;margin:0}h2{font-size:16px;margin:28px 0 8px}img{width:100%;border:1px solid #ddd}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{border-bottom:1px solid #e5e5e5;padding:6px 8px;text-align:left;font-weight:400}th{color:#555}.n{text-align:right}@media print{body{margin:0}h2{break-after:avoid}tr{break-inside:avoid}}</style>
<h1>${esc(s.title)}</h1><p>Jersey ${esc(m.name)}. Bahan ${esc(s.fabric.material)}. Badan ${esc(s.colors.body)}, lengan ${esc(s.colors.sleeve)}, kerah ${esc(s.colors.collar)}. Kerah ${esc(COLLARS[s.collar].name)}. Ukuran acuan ${esc(s.size)}. ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}.</p>
<img src="${sheetImage()}" alt="Lembar pola ukuran ${m.size}"><h2>Letak desain, acuan ukuran ${m.size} (${f1(m.W)} x ${f1(m.L)} cm)</h2>
<table><tr><th>Lapisan</th><th>Potongan</th><th class="n">Lebar</th><th class="n">Tinggi</th><th class="n">Dari tengah</th><th class="n">Dari titik tertinggi</th></tr>${s.layers.filter(l => l.visible).map(l => `<tr><td>${esc(layerLabel(l))}</td><td>${pieceName(l.piece)}</td><td class="n">${f1(l.w)} cm</td><td class="n">${f1(l.h)} cm</td><td class="n">${f1(l.x)} cm</td><td class="n">${f1(top(l.piece) - l.y - bounds(l)[1])} cm</td></tr>`).join('')}</table>
<h2>Daftar pemain</h2><table><tr><th class="n">Nomor</th><th>Nama</th><th>Ukuran</th></tr>${s.roster.map(p => `<tr><td class="n">${esc(p.number)}</td><td>${esc(p.name)}</td><td>${esc(p.size)}</td></tr>`).join('')}</table>
<p>File cetak sudah termasuk lebihan ${BLEED} cm di tiap sisi. Ukuran tabel adalah garis bersih tanpa kampuh.</p></html>`;
}
// One set of shared panels per ordered size, plus the panels that carry a name or number for each player.
export async function buildZip(dpi, mockups, progress) {
  const live = doc.state, files = [['lembar-spesifikasi.html', new TextEncoder().encode(specHtml())]];
  for (const [n, b] of mockups) files.push([n, new Uint8Array(await b.arrayBuffer())]);
  const players = live.roster, sizes = SIZES.filter(z => players.some(p => p.size === z)), list = sizes.length ? sizes : [live.size];
  // Painting is synchronous and reads doc.state; PNG encoding runs in parallel, a few panels at a time.
  const wait = new Set(); let step = 0; const jobs = [];
  const put = async (name, n) => {
    const halves = halvesOf(n); if (halves) { for (const h of halves) await put1(name.replace(/^(.*\/)?[^/_]+/, `$1${slug(h.name)}`), n, h.side); return; } return put1(name, n, 0);
  };
  const put1 = async (name, n, side) => {
    const job = panelPng(n, dpi, side).then(d => { files.push([name, d]); progress(step++ / (list.length * livePieces().length + players.length * 2)); }).finally(() => wait.delete(job));
    wait.add(job); jobs.push(job); if (wait.size >= 4) await Promise.race(wait);
  };
  try {
    for (const z of list) {
      doc.state = structuredClone(live); regrade({ size: z });
      const personal = livePieces().filter(n => doc.state.layers.some(l => l.visible && !l.inside && (l.type === 'name' || l.type === 'number') && layerOffsets(l, n, !!l.inside).length));
      for (const n of livePieces()) if (!personal.includes(n) || !players.length) await put(`ukuran-${z}/${slug(pieceName(n))}_${dpi}dpi.png`, n);
      for (const [i, p] of players.entries()) if (p.size === z) {
        doc.state.player = { name: p.name, number: p.number }; fitPlayerText();
        for (const n of personal) await put(`pemain/${String(i + 1).padStart(2, '0')}-${slug(p.number + ' ' + p.name)}-${z}/${slug(pieceName(n))}_${dpi}dpi.png`, n);
      }
    }
  } finally { doc.state = live; }
  await Promise.all(jobs); files.sort((x, y) => x[0] < y[0] ? -1 : 1);
  return [zip(files), files.length];
}
