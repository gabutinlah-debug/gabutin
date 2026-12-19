# Gabutin Puzzle — Progress

## Status Tahap
- [x] **Tahap 1 — Struktur, font lokal, dan DESIGN.md**
- [x] **Tahap 2 — Enam ilustrasi SVG (`images/`)**
  - `kantin.svg`, `perpustakaan.svg`, `skripsi.svg`, `warkop.svg`, `parkiran-motor.svg`, `ruang-kelas.svg` (8.5–12.8 KB, `viewBox="0 0 1000 1000"`, valid XML, warna brand, tanpa script/bitmap/URL eksternal).
  - Visual polish selesai pada `kantin.svg` dan `warkop.svg` setelah inspeksi screenshot.
- [x] **Tahap 3 — `shapes.js`, `game.js`, `index.html`, `style.css`, render awal**
- [x] **Tahap 4 — Drag, snap, Rapikan, resize**
  - Bug rotasi portrait ↔ landscape ditemukan lewat screenshot headless Chrome dan langsung diperbaiki di `game.js` (`recomputePositionsOnResize` memetakan ulang kepingan tray ke tray baru & kepingan papan ke papan baru).
- [x] **Tahap 5 — Timer, target, progres, langkah**
- [x] **Tahap 6 — Layar hasil & rekor `localStorage`**
- [x] **Tahap 7 — Upload foto sendiri**
- [x] **Tahap 8 — Kartu Story 1080×1920 & Web Share / unduh fallback**
- [x] **Tahap 9 — Pengujian & optimasi akhir**
  - Node self-check (`shapes.js`, `game.js`) & `node --check` (`app.js`) lulus.
  - Server lokal `python -m http.server`: semua 16 aset HTTP 200.
  - Headless Chrome CDP: setup & play 360×640 dan 1280×800 bebas overflow, font lokal termuat, Rapikan menjaga timer/langkah/progres, rotasi memetakan kepingan dengan rapi, uji sambungan 5×5 menghasilkan `0` piksel celah dari 250.000 piksel, `toBlob` PNG 1080×1920 berhasil, dan fallback `localStorage` terblokir berjalan mulus.

## Pembaruan v2 (gaya Jigsaw Explorer)
- [x] Target tingkat diubah: **Mudah** `3×3` (3 menit), **Sedang** `4×4` (5 menit), **Susah** `5×5` (10 menit).
- [x] Format timer diubah menjadi `MM:SS` (tanpa milidetik/seperseratus detik).
- [x] Layar setup diringkas (hapus subtitle, hint, deskripsi panjang, catatan panjang, dan pill "Belum ada rekor").
- [x] Layar main diubah ke tata letak meja ala Jigsaw Explorer: toolbar atas tipis (`←`, `MM:SS`, target, `0/N`, tombol **Tepi**, **Acuan**, **Rapikan**), tanpa footer bawah, alas meja hangat `#EDE6DC`, papan di tengah dengan kepingan tersebar di kiri & kanan pada desktop/landscape (dan di bawah pada portrait), plus gambar acuan mengambang yang bisa dibuka-tutup/diperbesar.
- [x] Diverifikasi ulang dengan Node check, `node --check`, dan headless Chrome CDP di `360×640` & `1280×800` (uji `Tepi`, `Rapikan`, rotasi, dan `0` celah pada sambungan 5×5).

## Pembaruan v3 (freeform tabletop tanpa kotak grid)
- [x] Kotak grid papan dihapus total; seluruh kanvas menjadi alas meja terbuka `#EDE6DC`.
- [x] `game.js` diubah ke sistem grup: kepingan menempel langsung antar-kepingan/antar-grup (dengan chain-merge), seluruh grup bisa digeser bareng, dan selesai otomatis ketika semua menyatu menjadi 1 grup.
- [x] `Rapikan` hanya menyebar ulang kepingan tunggal (tidak mengganggu grup yang sudah tergabung) dan menghindari area thumbnail acuan mengambang.
- [x] `Tepi` menampilkan kepingan tepi + grup yang sudah tergabung (otomatis mati saat semua kepingan tepi sudah bergabung).
- [x] `recomputePositionsOnResize` menjaga jarak presisi antar-kepingan dalam tiap grup saat resize/rotasi.

## Keputusan Penting
- Hanya bekerja di `gabutin/games/puzzle/`; `fotobox/` hanya dibaca.
- `const SITE_URL = "gabutin.pages.dev";` berada di bagian atas `app.js`.
- Tanpa framework, library, CDN, backend, database, atau kode debug tersisa.
