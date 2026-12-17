# Catatan lanjutan Jersey Studio

Ringkasan untuk melanjutkan pekerjaan di percakapan baru.

## Proyek

- Studio desain jersey: React + Vite (folder `client`), Three.js untuk 3D, server pesanan Node.js + Express (folder `server`).
- Repo GitHub: https://github.com/BahrulFahmi/Project-studio-jersey (Public), branch `main`.
- Jalankan: `npm install`, lalu `npm run dev`, buka http://localhost:5178. Server API di port 3001.
- Tes server: `npm test`. Build produksi: `npm run build`, lalu `npm start` (port 3001).

## Sudah selesai

- Tampilan mengikuti warna CHTTN (tema gelap) dengan logo CHTTN Basic, susunan seperti BlankBuilder: pola di kiri, 3D di tengah, panel Desain/Suasana di kanan, panel elemen terpilih mengambang di atas 3D.
- Model: lengan pendek, lengan panjang, basket. Pola dasar lengan pendek ukuran M diambil dari file CDR CHTTN. Ukuran S sampai 3XL dihitung di `grade()` (`client/src/engine/sheet.js`). Lengan pendek dan lengan panjang diubah ke ukuran jadi Reguler Fit M dari tabel ukuran kalzasport.com (lingkar badan 104, panjang badan 71, lengan pendek 24, lengan panjang 58) lewat opsi `fit` di `tools/bake.mjs`: lebar dan panjang pola diskalakan, bentuk kurva tetap. Lengan pendek juga merampingkan model GLB (`girth`).
- 5 kerah: O-Neck, V-Neck, V-Neck silang, Polo, Sanghai zipper. Kerah bisa didesain dan diberi garis kerah.
- Impor pola PNG, JPG, SVG, CDR (CorelDRAW X6 ke atas). Ekspor pola PNG, CDR (X7), SVG, file cetak, panel sublim, lembar spesifikasi, render katalog, video putar.
- Langkah Pesanan: daftar pemain (bisa tempel dari Excel), kirim pesanan ke server (`data/orders/`).
- Bentuk 3D dihitung oleh `tools/bake.mjs` (simulasi kain). Contoh: `node tools/bake.mjs pendek-v`. Hasil di `client/src/engine/models/`.

- Ekspor CDR/SVG: tiap objek dipisah; hanya objek yang melewati garis potong yang tetap di PowerClip (salinan "isi" di atas garis potong).
- Tombol simpan menyimpan file `.jersey.json` ke komputer; tiap simpan/ekspor menyebut lokasi file.
- Produk Jaket: pola badan lengan panjang, kaki kerah 6 cm, resleting penuh di depan, rib pinggang, rib manset. Depan dipotong dua saat ekspor (Depan kanan dan Depan kiri), termasuk File cetak ZIP. Di lembar pola, rib pinggang mulai dari tepi kiri dan rib manset di baris bawahnya.
- Impor pola: potongan dicocokkan dengan ukuran potongan studio (CDR pakai ukuran cm asli, PNG/SVG skala ditaksir dari potongan badan); kalau tidak cocok, pakai tebakan bentuk lama. Duplikat garis potong + salinan PowerClip digabung. Ekspor lalu impor ulang CDR/SVG/PNG sudah diuji benar untuk semua model.
- Bentuk 3D: lengan panjang dan basket dari simulasi kain (lengan 46 dan 32 derajat). Lengan pendek (semua kerah) dan jaket mengambil bentuk dari model GLB di `tools/shapes/` (`tshirt.glb`, `varsity_jacket.glb`, tidak masuk git, simpan sendiri): opsi `glb` di `tools/bake.mjs` mencocokkan tiap potongan pola dengan potongan UV model, lalu kerah dan rib dijahit dengan simulasi. `tools/glb.mjs` membaca GLB. Satu bake sekitar 1 menit (GLB) atau 4 menit (simulasi). Basket memakai opsi `cut`: garis kerung lengan, bahu, dan leher (depan dan belakang) diambil dari template pola UV jersey basket (PSD Yellow Images, lisensi komersial pemiliknya) dan disimpan di `tools/shapes/basket.json`: leher depan scoop, leher belakang tinggi, tali bahu sempit, kerung lengan lebar. Ukuran tetap W 55, L 77. Lengan pendek O-Neck memakai garis leher depan dari template UV kaos (PSD Yellow Images, kaos raglan): opsi `oNeck` di `tools/bake.mjs`, dalam 8 cm, lebar tetap 9.49 cm supaya bahu tidak berubah. Lengan tetap set-in dari pola CDR; pola raglan PSD sengaja tidak dipakai. Opsi `band` di `glb` (lengan pendek): rib leher ditarik ke kerah model GLB tiap langkah simulasi, jadi rib rata dengan bahu, tidak berdiri; V-Neck juga menempel ke permukaan dada model.
- Halaman depan (`#beranda`, juga alamat `/`): landing sekaligus katalog di `client/src/steps/Landing.jsx` + `landing.css`. Katalog bisa digeser, detail produk dengan galeri geser (foto 3D depan/belakang/samping di `client/public/landing/`, dirender dari studio), tabel ukuran, bagian harga dan biaya, dan kalkulator estimasi (`Calculator.jsx`). Tombol Custom Jersey membuka studio (`#desain`). Bagian atas memakai jersey 3D sendiri (`Showcase3D.jsx`, bentuk `pendek-v.json` dengan tekstur kecil buatan sendiri): warna, nama tim, nama, dan nomor berubah langsung, bisa diputar, dan berputar depan-samping-belakang mengikuti gulir. Tombol "Lanjutkan di studio" membawa pilihan itu ke studio sebagai satu perubahan yang bisa diurungkan.

Toko dibagi ke beberapa halaman (rute di hash, `client/src/App.jsx`): `#beranda` (`Landing.jsx`: rak contoh, poin, produk, Coba warna, hasil jadi, cara pesan), `#produk` (`Products.jsx`: model, bahan, kerah, ukuran; `#produk/<model>` membuka lembar detail model itu), `#harga` (`Prices.jsx`: daftar harga per model, biaya tambahan, kalkulator), `#kontak` (`Contact.jsx`: kontak dari admin, formulir pertanyaan yang dibuka di WhatsApp pelanggan, tanya jawab), dan `#login` atau `#admin` untuk admin (link "Masuk admin" di kaki halaman). Bagian bersama (menu, kaki halaman, lembar detail, data model) ada di `client/src/steps/site.jsx`. Karena hash dipakai untuk rute, lompat ke bagian dalam halaman memakai `scrollToId`, bukan link `#id`.
Bagian paling atas landing (`#contoh`, `Rack3D.jsx`) adalah rak gantungan 3D yang berjalan sendiri tiap 5 detik sampai disentuh, dengan label harga yang tergantung di jersey tengah. Isinya `examples` di katalog (diatur dari halaman admin). Motif (polos, pita, garis, halftone, chevron, belah dua) dan tulisan (logo kecil di dada, tulisan besar, nama, nomor; semua opsional) digambar oleh `jersey3d.js`, yang juga dipakai bagian "Coba warna". "Pakai desain ini" membawa model, kerah, warna, dan tulisan ke studio; motifnya tidak ikut, karena studio belum punya motif itu. Bagian "Hasil jadi" (tumpukan foto yang bisa dilempar) hanya muncul kalau galeri di admin berisi foto. Foto produk bawaan di `client/public/landing/` dirender dari mesin 3D yang sama. Foto jersey lengan pendek di detail produk dari Vecteezy (lisensi gratis, atribusi di kaki halaman).
- Harga dan isi toko: nilai awal di `server/catalog.json`. Setelah admin menyimpan, server memakai `data/site/catalog.json` (tidak ikut git), dan foto yang diunggah ada di `data/site/media/` (disajikan di `/media/...`, hanya JPG/PNG/WebP yang diperiksa dari isi file). Angka awal diambil dari daftar harga kalzasport.com sebagai contoh. Rumus di `client/src/pricing.js`, dipakai kalkulator, langkah Pesanan, dan server (server menghitung ulang estimasi saat pesanan masuk, disimpan di `pesanan.json`).
- Halaman admin: `#admin`. Masuk dengan isi `ADMIN_TOKEN`. Taruh di file `.env` di folder proyek (`ADMIN_TOKEN=...`, sudah diabaikan git); `npm run dev` dan `npm start` membacanya. Tanpa `ADMIN_TOKEN`, admin selalu tertutup. Isi admin: harga (model, kerah, ukuran, bahan, Express, biaya pesanan sedikit), foto produk (depan/belakang/samping), contoh di rak (dengan pratinjau 3D), galeri hasil jadi, dan kontak (WhatsApp, Instagram, email, alamat, link peta, jam buka). Bahan bisa diberi keterangan singkat yang tampil di halaman Produk. Foto besar diperkecil ke 1800 px WebP sebelum diunggah. Foto lama yang tidak dipakai lagi tidak dihapus otomatis dari `data/site/media/`.

## Catatan Windows

- Folder yang terlalu dalam membuat `npm install`/Vite gagal (batas path 260). Pakai `subst J: <folder repo>` dan set `ESBUILD_BINARY_PATH` ke `esbuild.exe` di `J:\node_modules\...`. Kalau Vite crash `EBUSY` saat file diedit, set `CHOKIDAR_USEPOLLING=1`.

## Langkah berikutnya

- Minta pengguna mencoba CDR hasil ekspor di CorelDRAW (warna kain dan objek terpisah).
- Uji impor dengan contoh pola jaket asli dari CHTTN (baru diuji dengan file hasil ekspor studio sendiri).
- Kerah jaket bagian belakang masih sedikit bergelombang di 3D.
