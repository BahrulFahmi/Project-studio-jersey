# Catatan lanjutan Jersey Studio

Ringkasan untuk melanjutkan pekerjaan di percakapan baru.

## Proyek

- Studio desain jersey: React + Vite (folder `client`), Three.js untuk 3D, server pesanan Node.js + Express (folder `server`).
- Repo GitHub: https://github.com/BahrulFahmi/Project-studio-jersey (Public), branch `main`.
- Jalankan: `npm install`, lalu `npm run dev`, buka http://localhost:5178. Server API di port 3001.
- Tes server: `npm test`. Build produksi: `npm run build`, lalu `npm start` (port 3001).

## Sudah selesai

- Tampilan mengikuti warna CHTTN (tema gelap) dengan logo CHTTN Basic, susunan seperti BlankBuilder: pola di kiri, 3D di tengah, panel Desain/Suasana di kanan, panel elemen terpilih mengambang di atas 3D.
- Model: lengan pendek, lengan panjang, basket. Pola dasar lengan pendek ukuran M diambil dari file CDR CHTTN. Ukuran S sampai 3XL dihitung di `grade()` (`client/src/engine/sheet.js`).
- 5 kerah: O-Neck, V-Neck, V-Neck silang, Polo, Sanghai zipper. Kerah bisa didesain dan diberi garis kerah.
- Impor pola PNG, JPG, SVG, CDR (CorelDRAW X6 ke atas). Ekspor pola PNG, CDR (X7), SVG, file cetak, panel sublim, lembar spesifikasi, render katalog, video putar.
- Langkah Pesanan: daftar pemain (bisa tempel dari Excel), kirim pesanan ke server (`data/orders/`).
- Bentuk 3D dihitung oleh `tools/bake.mjs` (simulasi kain). Contoh: `node tools/bake.mjs pendek-v`. Hasil di `client/src/engine/models/`.

## Belum di-commit (penting)

Perubahan setelah commit `4c78a91` belum di-commit dan belum di-push:

1. Ekspor CDR/SVG: tiap objek dipisah; hanya objek yang melewati garis potong yang tetap di PowerClip. Percobaan perbaikan warna kain di CorelDRAW (belum dicoba di CorelDRAW).
2. Tombol simpan menyimpan file `.jersey.json` ke komputer; tiap simpan/ekspor menyebut lokasi file.
3. Produk Jaket (sedang dikerjakan): pola badan lengan panjang, kerah berdiri, resleting penuh di depan, rib pinggang, rib manset. Depan dipotong dua saat ekspor (Depan kanan dan Depan kiri). Impor pola jaket menggabungkan dua belahan depan, memutar kerah tegak, dan mengenali rib. Bentuk 3D `client/src/engine/models/jaket-stand.json` sudah dihitung, tetapi tampilan jaket di browser belum diuji.

## Langkah berikutnya

- Uji produk Jaket di browser: tampilan 3D, impor contoh pola jaket, ekspor CDR/PNG/panel sublim.
- Minta pengguna mencoba CDR hasil ekspor di CorelDRAW (warna kain dan objek terpisah).
- Commit lalu push ke GitHub setelah pengguna setuju.
