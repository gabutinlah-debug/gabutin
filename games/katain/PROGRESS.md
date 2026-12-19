# Katain — Progress

## Selesai
- [x] **Tahap 0 — Ganti nama `games/puzzle/` -> `games/pazelin/` & perbaiki rujukan**
  - Folder `games/puzzle/` dipindahkan ke `games/pazelin/` (`games/puzzle/` tidak tersisa).
  - Rujukan jalur diperbaiki: `firebase.json`, `index.html` (root -> `games/`), `games/pazelin/PROGRESS.md`.
  - Teks tampilan `"Gabutin Puzzle"` -> `"Pazelin"` di `games/pazelin/index.html`, `games/pazelin/app.js` (kartu story & share), `games/pazelin/DESIGN.md`, `games/pazelin/PROGRESS.md`.
  - `fotobox/` tidak diubah.
- [x] **Tahap 1 — Menu Games, font lokal, dan struktur dasar**
  - Membaca `games/pazelin/DESIGN.md` sebagai acuan tunggal.
  - Menyalin 5 file `.woff2` dari `games/pazelin/fonts/` ke `games/fonts/` dan `games/katain/fonts/`.
  - Membuat `games/index.html` (menu Pazelin `./pazelin/` dan Katain `./katain/`, tautan kembali `../`).

- [x] **Tahap 2 — `game.js` + pengujian Node**
  - Logika murni tanpa DOM (`VALIDASI_KAMUS = false`, `HARI_PERTAMA = "2026-12-19"`, WIB UTC+7, evaluasi dua tahap huruf ganda, prioritas status keyboard, statistik & streak, format bagikan).
  - Pengujian Node (`scratch/test-katain.js`) lulus untuk 4 kasus huruf ganda, batas tengah malam WIB, kata harian deterministik + wraparound, dan statistik/streak.

- [x] **Tahap 3 — `words.js` (draf 365 kata)**
  - Tepat 365 kata unik 5 huruf A-Z bertema kampus dan keseharian mahasiswa.
  - Disimpan tersamar ringan (Caesar shift + Base64) dan didekode saat dijalankan.
  - Divalidasi otomatis di `scratch/test-katain.js`. Kata perbatasan (akronim/serapan/ragam santai) dicatat untuk diperiksa pemilik proyek.

- [x] **Tahap 4 — Papan & keyboard layar (`index.html`, `style.css`, `app.js`)**
  - Papan 6×5 + keyboard QWERTY buatan sendiri (`ENTER` + `⌫`), tanpa kolom input sistem.
  - Token warna/tipografi/radius/shadow persis dari `games/pazelin/DESIGN.md`, penanda non-warna (`●`, `–`, `×`) dan `aria-label` di tiap petak.
  - Tata letak `100dvh` tanpa scroll di `360×640`, target sentuh ≥ 44px, animasi balik petak & getar baris dengan `prefers-reduced-motion`.
- [x] **Tahap 5 — Simpanan lokal & statistik**
  - Pembungkus `localStorage` dengan `try/catch` + fallback memori jika diblokir.
  - Kunci hari dikunci di awal sesi; muat ulang hari yang sama memulihkan papan dan hasil tanpa ulang/klaim ulang.
- [x] **Tahap 6 — Layar hasil, kartu Story 1080×1920, salin/bagikan**
  - Skor `X/6`, nomor penyelesai (`Penyelesai Pertama!` / `Top 10`), tombol retry klaim, statistik & sebaran 1–6, hitung mundur WIB satu timer bersih.
  - Kartu Story PNG 1080×1920 via `toBlob` setelah `document.fonts.load()` & `document.fonts.ready` (tanpa huruf / anti-spoiler).
  - Salin hasil dengan fallback dan Web Share API file dengan fallback unduh PNG + `AbortError` diam.

- [x] **Tahap 7 — `claim.js`, `firebase-config.js`, `database.rules.json`, `SETUP-FIREBASE.md`**
  - `claim.js`: satu-satunya file menyentuh Firebase, `import()` dinamis gstatic pinned `10.14.1`, timeout 8s, retry atomik multi-path maks 5x, `goOffline()`, antarmuka `setAdapter` untuk uji tiruan.
  - `firebase-config.js`: kerangka kosong dengan placeholder jelas.
  - `database.rules.json`: validasi format tanggal, auth, kenaikan tepat +1 bersamaan klaim `$uid`, tebakan 1–6, tanpa timpa, tolak field asing.
  - `SETUP-FIREBASE.md`: panduan setup singkat + keterbatasan keamanan.

- [x] **Tahap 8 — Pengujian akhir, optimasi, commit & push**
  - Bug ditemukan saat E2E & diperbaiki: `getKunciHariWIB()` dan `getMsMenujuBesokWIB()` tanpa argumen sempat menghasilkan `NaN` (`new Date(undefined)`).
  - Node unit test (`scratch/test-katain.js`) lulus: 4 kasus huruf ganda, batas tengah malam WIB + panggilan tanpa argumen, kata harian deterministik & wraparound, statistik/streak, 365 kata unik `words.js`, tiruan memori `claim.js` + retry bentrok + validasi JSON `database.rules.json`.
  - `node --check` lulus pada semua file JS Katain dan `games/pazelin/app.js`.
  - Server lokal `python -m http.server`: 14 rute/aset HTTP 200.
  - Headless Chrome CDP (`360×640`): bebas scroll/overflow (`360×640`), `0` `<input>`/`<textarea>`, semua tombol/key ≥ 44px, font lokal Fredoka & Nunito termuat, alur `<5` huruf / menang / kalah / muat ulang tanpa ulang / `localStorage` terblokir / kartu PNG `1080×1920` via `toBlob` + fallback unduh / halaman Pazelin (`Pazelin`) semuanya lulus tanpa uncaught error.
  - Belum diuji nyata (menunggu proyek Firebase pemilik & perangkat fisik): Anonymous Auth, aturan RTDB di server Firebase, keunikan nomor antar 2 perangkat, HP fisik, Safari iOS, dan Web Share API sungguhan.

## Belum
- (Tidak ada — seluruh tahap kode selesai; tinggal setup Firebase pemilik proyek bila ingin mengaktifkan nomor penyelesai.)

## Pembaruan Terakhir
- [x] Menghapus duplikat `games/fonts/` dan `games/katain/fonts/`; `@font-face` di `games/index.html` (`../fotobox/fonts/`) dan `games/katain/style.css` (`../../fotobox/fonts/`) kini berbagi cache bersama dari `fotobox/fonts/`.
- [x] Meredesain Kartu Story 1080×1920 (`🎉 SELAMAT!`, kotak urutan penyelesaian `#1.247` / `Penakluk ke-1.247!`, dua kotak ringkasan `X/6 Percobaan` & `#025 Katain hari ini`, label `Hasil tebakanmu` + petak anti-spoiler + `gabutin.pages.dev`).
- [x] Mengganti teks fallback `"Firebase belum diisi..."` menjadi pesan ramah non-teknis `"Nomor penyelesai belum tersedia saat ini — kamu tetap bisa bagikan hasil!"`.
- [x] Proyek Firebase terpisah `gabutin-katain` dan Web App `"Katain Web"` sudah dibuat via CLI; `firebase-config.js` sudah diisi dan menunggu aktivasi Realtime Database (`asia-southeast1`), Anonymous Auth, Authorized Domains, dan deploy rules di Console.

## Keputusan Penting
- Acuan desain tunggal: `games/pazelin/DESIGN.md` (Fredoka & Nunito lokal, palet pink/yellow/mint/blue/cream/dark).
- `HARI_PERTAMA = "2026-12-19"` (tanggal hari ini WIB), `VALIDASI_KAMUS = false`.
- `const SITE_URL = "gabutin.pages.dev";` di atas `app.js`.
- Tanpa framework/library kecuali Firebase web modular ESM (gstatic pinned) yang di-`import()` dinamis hanya saat klaim nomor.
