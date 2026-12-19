# Setup Firebase untuk Katain (Nomor Penyelesai Harian)

Tanpa Firebase, Katain tetap berjalan penuh — pemain hanya belum mendapat nomor "Penyelesai ke-N hari ini". Ikuti langkah berikut bila ingin mengaktifkannya:

1. **Aktifkan Anonymous Auth**
   - Buka Firebase Console -> proyekmu -> **Authentication** -> **Sign-in method**.
   - Aktifkan **Anonymous** lalu simpan.

2. **Buat Realtime Database**
   - Buka **Build** -> **Realtime Database** -> **Create Database**.
   - Pilih region terdekat (mis. `asia-southeast1`) dan mulai dalam mode terkunci (*locked mode*).

3. **Isi `firebase-config.js`**
   - Buka **Project Settings** -> **General** -> **Your apps** (Web App).
   - Salin `apiKey`, `authDomain`, `databaseURL`, `projectId`, dan `appId` ke `games/katain/firebase-config.js` menggantikan placeholder `ISI_...`.

4. **Tempel Aturan Keamanan**
   - Buka tab **Rules** di Realtime Database.
   - Tempel isi `games/katain/database.rules.json` lalu klik **Publish**.
   - *(Jika memakai proyek Firebase yang sama dengan Pazelin, gabungkan blok `"katain"` ke dalam `"rules"` yang sudah ada di Pazelin agar aturan Pazelin tidak tertimpa.)*

5. **Authorized Domains**
   - Di **Authentication** -> **Settings** -> **Authorized domains**, pastikan domain produksi (mis. `gabutin.pages.dev`) dan `localhost` terdaftar.

6. **Uji dengan Dua Perangkat**
   - Menangkan Katain di perangkat A -> catat nomor penyelesai (mis. `ke-1`).
   - Muat ulang di perangkat A -> pastikan nomor tetap sama (tidak naik jadi `ke-2`).
   - Menangkan Katain di perangkat B (atau browser berbeda) -> pastikan mendapat nomor berikutnya (`ke-2`).

## Keterbatasan yang Perlu Diketahui
- Aturan Realtime Database **tidak bisa memverifikasi** bahwa pemain benar-benar menebak kata dengan benar (karena permainan berjalan di sisi klien).
- Nomor "Penyelesai ke-N" bersifat **seru-seruan/hiburan**, bukan kompetisi berhadiah.
- Pemain tetap bisa mengklaim ulang dengan membuka **mode penyamaran (incognito)** atau menghapus data browser karena itu menghasilkan `uid` anonim baru.
