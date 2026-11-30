// Print files at real size, a spec sheet, and a minimal ZIP writer (store only).
import { doc, model, layout, PIECE, MOTIFS, SHAPES, paintLayers, tracePiece, paintPiece, layerOffsets } from './sheet.js';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

async function withDpi(blob, dpi) {
  const a = new Uint8Array(await blob.arrayBuffer()), ch = new Uint8Array(21), d = new DataView(ch.buffer), ppm = Math.round(dpi / .0254);
  d.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); d.setUint32(8, ppm); d.setUint32(12, ppm); ch[16] = 1; d.setUint32(17, crc(ch.subarray(4, 17)));
  const o = new Uint8Array(a.length + 21); o.set(a.subarray(0, 33)); o.set(ch, 33); o.set(a.subarray(33), 54); return o;
}
function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0, cl = 0;
  const now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  for (const [name, data] of files) {
    const n = enc.encode(name), c = crc(data), h = new DataView(new ArrayBuffer(30)), e = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, n.length, true);
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(12, tm, true); e.setUint16(14, dt, true); e.setUint32(16, c, true); e.setUint32(20, data.length, true); e.setUint32(24, data.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
    parts.push(h, n, data); cen.push(e, n); off += 30 + n.length + data.length; cl += 46 + n.length;
  }
  const z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, cl, true); z.setUint32(16, off, true);
  return new Blob([...parts, ...cen, z], { type: 'application/zip' });
}
export const f1 = n => (Math.round(n * 10) / 10).toFixed(1);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function bounds(l) { const a = l.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [(l.w * c + l.h * s) / 2, (l.w * s + l.h * c) / 2]; }
export function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }

function printBox(n) {
  const b = model().pieces[n].box; let r = null;
  for (const l of doc.state.layers) if (l.visible) for (const dx of layerOffsets(l, n)) {
    const [hw, hh] = bounds(l), q = [Math.max(b[0], l.x + dx - hw), Math.max(b[1], l.y - hh), Math.min(b[2], l.x + dx + hw), Math.min(b[3], l.y + hh)];
    if (q[2] - q[0] < .05 || q[3] - q[1] < .05) continue;
    r = r ? [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.max(r[3], q[3])] : q;
  }
  return r;
}
async function renderPrint(n, r) {
  for (const dpi of [300, 200, 150, 100]) {
    const k = dpi / 2.54, cv = document.createElement('canvas'); cv.width = Math.round((r[2] - r[0]) * k); cv.height = Math.round((r[3] - r[1]) * k);
    const c = cv.getContext('2d'); if (!c) continue;
    c.setTransform(k, 0, 0, k, -r[0] * k, r[3] * k); tracePiece(c, n); c.clip(); paintLayers(c, n);
    const blob = await new Promise(f => cv.toBlob(f, 'image/png')); cv.width = cv.height = 0;
    if (blob) return [await withDpi(blob, dpi), dpi];
  }
  throw new Error('kanvas cetak terlalu besar untuk browser ini');
}
export const label = l => l.name || (l.type === 'text' ? l.text.split('\n')[0] : l.type === 'motif' ? MOTIFS[l.motif].name : l.type === 'shape' ? SHAPES[l.shape][0] : 'Gambar');

export async function exportZip(name, shot) {
  const files = [], s = doc.state, m = model(), rows = [];
  for (const n of Object.keys(PIECE)) {
    const r = printBox(n); if (!r) continue;
    const [data, dpi] = await renderPrint(n, r), fn = `cetak/${PIECE[n].toLowerCase().replace(/ /g, '-')}_${f1(r[2] - r[0])}x${f1(r[3] - r[1])}cm_${dpi}dpi.png`;
    files.push([fn, data]); rows.push([PIECE[n], r, dpi, fn]);
  }
  if (!files.length) return 0;
  const L = layout(), k = 1600 / L.w, cv = document.createElement('canvas'); cv.width = 1600; cv.height = Math.round(L.h * k); const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
  for (const [n, [x, y]] of Object.entries(L.at)) {
    c.setTransform(k, 0, 0, k, x * k, y * k); paintPiece(c, n); tracePiece(c, n); c.strokeStyle = '#222'; c.lineWidth = .15; c.stroke();
    const b = m.pieces[n].box; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#222'; c.font = '20px sans-serif'; c.textAlign = 'center'; c.fillText(`${PIECE[n]}, ${f1(b[2] - b[0])} x ${f1(b[3] - b[1])} cm`, x * k, (y - b[1]) * k + 26);
  }
  const top = n => m.pieces[n].box[3], day = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
  const html = `<!doctype html><html lang="id"><meta charset="utf-8"><title>Spesifikasi ${esc(name)}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px auto;max-width:960px;padding:0 16px}h1{font-size:24px;margin:0}h2{font-size:16px;margin:28px 0 8px}img{width:100%;border:1px solid #ddd}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{border-bottom:1px solid #e5e5e5;padding:6px 8px;text-align:left;font-weight:400}th{color:#555}.n{text-align:right}@media print{body{margin:0}h2{break-after:avoid}tr{break-inside:avoid}}</style>
<h1>${esc(name)}</h1><p>${m.name}, ukuran ${m.size}. Lebar badan ${m.W} cm, panjang badan ${m.L} cm, panjang lengan ${m.sl} cm. Kain ${esc(s.fabric.material)}, warna ${esc(s.fabric.color)}. ${day}.</p>
<img src="${cv.toDataURL('image/jpeg', .9)}" alt="Lembar pola">
<h2>File cetak</h2><table><tr><th>Potongan</th><th class="n">Lebar</th><th class="n">Tinggi</th><th class="n">DPI</th><th>File</th></tr>${rows.map(([p, r, d, f]) => `<tr><td>${p}</td><td class="n">${f1(r[2] - r[0])} cm</td><td class="n">${f1(r[3] - r[1])} cm</td><td class="n">${d}</td><td>${esc(f)}</td></tr>`).join('')}</table>
<h2>Letak desain</h2><table><tr><th>Lapisan</th><th>Potongan</th><th class="n">Lebar</th><th class="n">Tinggi</th><th class="n">Dari tengah</th><th class="n">Dari titik tertinggi</th><th class="n">Putar</th><th>Sambung</th></tr>${s.layers.filter(l => l.visible).map(l => `<tr><td>${esc(label(l))}</td><td>${PIECE[l.piece]}</td><td class="n">${f1(l.w)} cm</td><td class="n">${f1(l.h)} cm</td><td class="n">${f1(l.x)} cm</td><td class="n">${f1(top(l.piece) - l.y - bounds(l)[1])} cm</td><td class="n">${Math.round(l.rot)}°</td><td>${l.wrap ? 'Lewat jahitan samping' : '–'}</td></tr>`).join('')}</table>
<p>Jarak dari tengah: angka positif ke kanan saat potongan dilihat dari luar. Ukuran adalah garis bersih, belum termasuk kampuh dan kelim.</p></html>`;
  files.push(['lembar-spesifikasi.html', new TextEncoder().encode(html)]);
  if (shot) files.push(['foto-3d.png', new Uint8Array(await shot.arrayBuffer())]);
  download(zip(files), `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'desain'}.zip`); return files.length;
}
