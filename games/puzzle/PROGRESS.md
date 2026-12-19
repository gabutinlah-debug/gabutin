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

## Keputusan Penting
- Hanya bekerja di `gabutin/games/puzzle/`; `fotobox/` hanya dibaca.
- `const SITE_URL = "gabutin.pages.dev";` berada di bagian atas `app.js`.
- Tanpa framework, library, CDN, backend, database, atau kode debug tersisa.
