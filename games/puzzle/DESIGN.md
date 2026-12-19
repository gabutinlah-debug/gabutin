# Gabutin Puzzle — Ringkasan Identitas Visual

Disarikan dari `gabutin/fotobox/index.html` dan `gabutin/fotobox/style.css` agar satu brand dengan Gabutin.

## Warna (CSS Variables)
| Variabel | Hex | Penggunaan |
| --- | --- | --- |
| `--pink` | `#FF6B8A` | Tombol utama (`btn-primary`), aksen ceria |
| `--yellow` | `#FFD166` | Badge brand (`brand-pill`), shadow kartu utama, tombol sekunder (`btn-yellow`) |
| `--mint` | `#75D5C8` | Status selesai / aktif positif, tombol `btn-mint` |
| `--blue` | `#8E9BFF` | Focus ring (`outline: 3px solid var(--blue)`), aksen titik latar, tombol `btn-blue` |
| `--cream` | `#FFF6E9` | Latar halaman + pola titik halus (`radial-gradient(rgba(142,155,255,0.18) 2px, transparent 2px)`, `24px 24px`) |
| `--dark` | `#302B35` | Teks utama, border tebal, hard drop shadow tombol |

## Tipografi
- **Heading / Judul / Tombol / Pill**: `"Fredoka", sans-serif` (weight `600`, `700`)
- **Body / Deskripsi / Label**: `"Nunito", sans-serif` (weight `400`, `600`, `700`)
- Semua `@font-face` lokal dari `fonts/*.woff2`, `font-display: swap`, tanpa Google Fonts/CDN.

## Radius, Border, Bayangan
- Kartu besar: `border: 3px solid var(--dark)`, `border-radius: 26px` (`--radius-lg`), `box-shadow: 0 12px 0 var(--yellow), 0 10px 26px rgba(48, 43, 53, 0.12)`
- Kotak/panel sedang: `border: 3px solid var(--dark)`, `border-radius: 18px` (`--radius-md`), `box-shadow: 0 10px 26px rgba(48, 43, 53, 0.12)`
- Tombol: `border: 3px solid var(--dark)`, `border-radius: 16px`, `box-shadow: 0 4px 0 var(--dark)`, pressed `translateY(3px)` + `0 1px 0 var(--dark)`, minimal tinggi sentuh `44px`
- Pill / badge status: `border-radius: 999px`, `border: 2.5px solid var(--dark)`

## Aturan Dekorasi & Tata Letak
- Nada bahasa: Indonesia santai, ramah, playful, tidak menghukum.
- **Layar Setup & Hasil**: boleh memakai kartu putih beraksen kuning dan pill `gabutin` khas Fotobox.
- **Layar Main**: bersih dari stiker/doodle dekoratif supaya papan puzzle dan kepingan di tray tetap fokus dan mudah dibedakan.
- Mobile-first, tinggi layar main memakai `100dvh` (bukan `vh`), tanpa overflow horizontal.
