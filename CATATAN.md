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

- Ekspor CDR/SVG: tiap objek dipisah; hanya objek yang melewati garis potong yang tetap di PowerClip (salinan "isi" di atas garis potong).
- Tombol simpan menyimpan file `.jersey.json` ke komputer; tiap simpan/ekspor menyebut lokasi file.
- Produk Jaket: pola badan lengan panjang, kaki kerah 6 cm, resleting penuh di depan, rib pinggang, rib manset. Depan dipotong dua saat ekspor (Depan kanan dan Depan kiri), termasuk File cetak ZIP. Di lembar pola, rib pinggang mulai dari tepi kiri dan rib manset di baris bawahnya.
- Impor pola: potongan dicocokkan dengan ukuran potongan studio (CDR pakai ukuran cm asli, PNG/SVG skala ditaksir dari potongan badan); kalau tidak cocok, pakai tebakan bentuk lama. Duplikat garis potong + salinan PowerClip digabung. Ekspor lalu impor ulang CDR/SVG/PNG sudah diuji benar untuk semua model.
- Bentuk 3D: lengan panjang dan basket dari simulasi kain (lengan 46 dan 32 derajat). Lengan pendek (semua kerah) dan jaket mengambil bentuk dari model GLB di `tools/shapes/` (`tshirt.glb`, `varsity_jacket.glb`, tidak masuk git, simpan sendiri): opsi `glb` di `tools/bake.mjs` mencocokkan tiap potongan pola dengan potongan UV model, lalu kerah dan rib dijahit dengan simulasi. `tools/glb.mjs` membaca GLB. Satu bake sekitar 1 menit (GLB) atau 4 menit (simulasi). Basket memakai opsi `cut`: garis kerung lengan, bahu, dan leher (depan dan belakang) diambil dari template pola UV jersey basket (PSD Yellow Images, lisensi komersial pemiliknya) dan disimpan di `tools/shapes/basket.json`: leher depan scoop, leher belakang tinggi, tali bahu sempit, kerung lengan lebar. Ukuran tetap W 55, L 77. Lengan pendek O-Neck memakai garis leher depan dari template UV kaos (PSD Yellow Images, kaos raglan): opsi `oNeck` di `tools/bake.mjs`, dalam 8 cm, lebar tetap 9.49 cm supaya bahu tidak berubah. Lengan tetap set-in dari pola CDR; pola raglan PSD sengaja tidak dipakai. Opsi `band` di `glb` (lengan pendek): rib leher ditarik ke kerah model GLB tiap langkah simulasi, jadi rib rata dengan bahu, tidak berdiri; V-Neck juga menempel ke permukaan dada model.

## Catatan Windows

- Folder yang terlalu dalam membuat `npm install`/Vite gagal (batas path 260). Pakai `subst J: <folder repo>` dan set `ESBUILD_BINARY_PATH` ke `esbuild.exe` di `J:\node_modules\...`. Kalau Vite crash `EBUSY` saat file diedit, set `CHOKIDAR_USEPOLLING=1`.

## Langkah berikutnya

- Minta pengguna mencoba CDR hasil ekspor di CorelDRAW (warna kain dan objek terpisah).
- Uji impor dengan contoh pola jaket asli dari CHTTN (baru diuji dengan file hasil ekspor studio sendiri).
- Kerah jaket bagian belakang masih sedikit bergelombang di 3D.
