# Jersey Studio

Studio desain jersey: React (Vite), Three.js, dan API Node.js (Express).

- `npm install`
- `npm run dev`: mode pengembangan di http://localhost:5178
- `npm run build` lalu `npm start`: produksi di http://localhost:3001
- `npm test`: uji server
- `npm run bake pendek-v` (model `pendek`, `panjang`, `basket`; leher `o`, `v`, `polo`, `stand`): hitung ulang bentuk 3D setelah ukuran pola di `tools/bake.mjs` diubah

Harga per jersey diisi di `server/catalog.json`. Pesanan tersimpan di `data/orders/`.
Daftar pesanan lewat API: isi variabel `ADMIN_TOKEN`, lalu `GET /api/admin/orders` dengan header `Authorization: Bearer <token>`.
Versi kaos lama ada di `versi-kaos/`.

## Pola

- Pola dasar lengan pendek dibaca dari file CorelDRAW CHTTN ukuran M. Ukuran lain dihitung dari situ di `grade()` pada `client/src/engine/sheet.js`.
- Impor: PNG, JPG, SVG, dan CDR (CorelDRAW X6 atau lebih baru). Ekspor: PNG, CDR (format X7), dan SVG, ukuran asli.
- `tools/make_cdr_template.py` membuat ulang kerangka CDR di `client/src/engine/cdrTemplate.json`.
