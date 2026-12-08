# Kuesioner & Dashboard Analisis Pola Komunikasi serta Ketergantungan Emosional Remaja terhadap AI

Aplikasi web survei penelitian ilmiah berbasis **HTML/CSS/JavaScript vanilla** (mobile-first), **Google Apps Script** (Web App), **Google Sheets** (database), dan **Chart.js** (CDN). Dirancang untuk responden remaja (usia 10–21 tahun) dengan perlindungan privasi penuh (tanpa nama, NISN, nomor telepon, alamat, maupun alamat IP; hanya ID anonim `R001`, `R002`, dst.).

---

## Struktur Folder

```text
kuesioner-ai-remaja/
├── index.html              # Beranda + informed consent
├── kuesioner.html          # Form kuesioner 3 langkah
├── hasil.html              # Ringkasan hasil individu + layanan konseling
├── dashboard.html          # Dashboard analisis khusus peneliti (dilindungi token + noindex)
├── uji-koneksi.html        # Utilitas uji koneksi Fase 1 (opsional, boleh dihapus sebelum rilis)
├── css/
│   └── style.css           # Desain mobile-first (mulai 360px), WCAG AA, target sentuh >= 44px
├── js/
│   ├── config.js           # Konfigurasi URL, opsi, 12 pernyataan skala, kontak & layanan konseling
│   ├── kuesioner.js        # Logika form 3 langkah, validasi, draft sessionStorage, SHA-256 fingerprint
│   ├── hasil.js            # Penampil skor server, kategori, rekomendasi, disclaimer, konseling
│   └── dashboard.js        # Login token, filter sisi klien, 5 grafik Chart.js, tabel & ekspor CSV
├── apps-script/
│   ├── Code.gs             # setupSheets(), doPost(), doGet(), seedDummyData(), clearDummyData()
│   ├── Scoring.gs          # Perhitungan skor server-side & item reverse [9, 10]
│   └── Auth.gs             # Verifikasi token peneliti secara aman dari sheet Config
└── README.md               # Panduan setup & operasional
```

---

## 1. Membuat Google Sheet & Menempel Kode Apps Script

1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru (misalnya: `Data Penelitian AI Remaja`).
2. Buka menu **Ekstensi (Extensions) → Apps Script**.
3. Beri nama proyek di kiri atas (misalnya `Backend Kuesioner AI Remaja`).
4. Siapkan 3 file script di editor Apps Script:
   - Buka `Code.gs` (atau `Kode.gs`), hapus isinya, lalu tempel seluruh isi `apps-script/Code.gs`.
   - Klik ikon **`+` → Skrip**, beri nama `Scoring`, lalu tempel isi `apps-script/Scoring.gs`.
   - Klik ikon **`+` → Skrip**, beri nama `Auth`, lalu tempel isi `apps-script/Auth.gs`.
5. Simpan semua file (**Ctrl + S**).

---

## 2. Menjalankan `setupSheets()` & Mengisi Token di Sheet `Config`

1. Di toolbar atas Apps Script, pilih fungsi **`setupSheets`** pada dropdown pemilih fungsi, lalu klik **Jalankan** (*Run*).
2. Saat diminta otorisasi, klik **Tinjau izin → pilih akun Google → Lanjutan → Buka ... → Izinkan**.
3. Periksa Google Sheets Anda; sekarang akan muncul 3 tab sheet:
   - **`Responses`**: menyimpan jawaban anonim (`ID Responden`, `Timestamp`, `Usia`, ..., `Q1`–`Q12`, `Skor`, `Kategori`, `Fingerprint`, `Tipe`).
   - **`Config`**: menyimpan konfigurasi backend (`DASHBOARD_TOKEN`, `REVERSE_ITEMS`, batas kategori, dll.).
   - **`Log`**: mencatat log sistem dan error tanpa membocorkan detail internal ke pengguna.
4. Buka tab **`Config`**, lalu **ganti** nilai `GANTI_TOKEN_RAHASIA_PENELITI` pada baris **`DASHBOARD_TOKEN`** dengan token rahasia Anda sendiri (minimal 12–16 karakter acak yang kuat).

> **Penting:** Token dashboard **tidak pernah** boleh ditulis di file frontend (`js/config.js` atau HTML). Simpan hanya di sheet `Config`.

---

## 3. Deploy Web App Apps Script

1. Di editor Apps Script, klik **Terapkan (Deploy) → Deployment baru (New deployment)**.
2. Klik ikon roda gigi pada *Pilih jenis* → pilih **Aplikasi web (Web app)**.
3. Atur konfigurasi berikut:
   - **Deskripsi:** `Produksi v1`
   - **Jalankan sebagai (Execute as):** `Me` (Saya)
   - **Yang memiliki akses (Who has access):** `Anyone` (Siapa saja)
4. Klik **Terapkan**, lalu salin **URL Aplikasi web** (berakhiran `/exec`).

> **Catatan pembaruan kode:** Jika suatu saat Anda mengubah kode di `.gs`, lakukan **Terapkan → Kelola deployment → ikon pensil (Edit) → Versi: Versi baru → Terapkan** agar URL `/exec` tetap sama.

---

## 4. Menghubungkan URL ke `js/config.js`

1. Buka `js/config.js`.
2. Ganti nilai `APPS_SCRIPT_URL` dengan URL `/exec` hasil deploy Anda.
3. Sesuaikan juga:
   - `KONTAK_PENELITI` dengan nama dan kontak resmi peneliti.
   - `LAYANAN_KONSELING` dengan kontak konselor sekolah/kampus atau layanan dukungan psikologis yang relevan.
   - `PERNYATAAN_SKALA` (saat ini berisi **12 butir placeholder** — tinjau dan validasi sebelum penyebaran resmi).

---

## 5. Menguji dengan Data Dummy (`seedDummyData`)

1. Di editor Apps Script, pilih fungsi **`seedDummyData`** pada dropdown toolbar, lalu klik **Jalankan**.
2. Secara default, fungsi ini mengisi **40 baris data palsu realistis** bertanda `Tipe = dummy` (`DUMMY-001` s.d. `DUMMY-040`) ke tab `Responses`.
3. Buka `dashboard.html` (lihat langkah uji lokal di bawah) untuk memeriksa KPI, 5 grafik Chart.js, filter sisi klien, tabel pagination, dan ekspor CSV.

---

## 6. Menguji Secara Lokal

> Gunakan server HTTP lokal (`http://localhost`) dan **jangan** membuka file HTML langsung lewat `file://`, karena Web Crypto API (`crypto.subtle` untuk hash SHA-256 fingerprint) hanya aktif di konteks aman (`http://localhost` atau `https://`).

Jalankan perintah berikut di terminal dari dalam folder `kuesioner-ai-remaja/`:

```powershell
python -m http.server 8000
```

Lalu uji halaman berikut di browser:
- `http://localhost:8000/index.html` — Beranda & informed consent.
- `http://localhost:8000/kuesioner.html` — Uji redirect jika belum consent, uji validasi per bagian, refresh halaman (draft harus pulih), submit, serta anti-duplikasi pada submit kedua.
- `http://localhost:8000/hasil.html` — Uji hasil skor (koma desimal), kategori, ringkasan, disclaimer non-diagnosis, dan kotak layanan konseling.
- `http://localhost:8000/dashboard.html` — Uji penolakan token salah, login dengan `DASHBOARD_TOKEN`, semua filter, 5 grafik, pagination, dan unduh CSV.

---

## 7. Deploy Frontend ke GitHub Pages atau Netlify

Karena frontend seluruhnya berupa file statis (HTML/CSS/JS tanpa build step), Anda bisa langsung melakukan hosting gratis via HTTPS:

### Opsi A: GitHub Pages
1. Buat repositori baru di GitHub dan unggah isi folder `kuesioner-ai-remaja/` ke branch `main` (pastikan `index.html` berada di root repositori atau folder `/docs`).
2. Masuk ke **Settings → Pages**.
3. Pada **Source**, pilih **Deploy from a branch** → branch `main` → folder `/ (root)` → **Save**.
4. Tunggu 1–2 menit hingga URL HTTPS aktif (`https://username.github.io/nama-repo/`).

### Opsi B: Netlify
1. Masuk ke [Netlify](https://app.netlify.com).
2. Pilih **Add new site → Deploy manually** (drag & drop folder `kuesioner-ai-remaja/`), atau hubungkan dengan repositori GitHub Anda (Build command dikosongkan, Publish directory `.`).
3. Netlify otomatis menyediakan domain HTTPS yang siap dibagikan ke responden.

*(Opsional: Anda dapat menghapus file `uji-koneksi.html` sebelum deploy produksi agar hanya halaman penelitian yang dipublikasikan.)*

---

## 8. Checklist Sebelum Penyebaran Resmi

Pastikan seluruh poin berikut sudah dipenuhi sebelum link kuesioner disebarkan ke responden sebenarnya:

- [ ] **Hapus data dummy:** Jalankan fungsi **`clearDummyData()`** di editor Apps Script agar seluruh baris bertanda `dummy` terhapus bersih (hanya menyisakan header atau data uji asli yang ingin dipertahankan).
- [ ] **Hapus data uji coba pribadi:** Jika ada baris uji `R001` dari pengujian Anda sendiri di tab `Responses`, hapus baris tersebut secara manual agar penomoran resmi dimulai lagi dari `R001`.
- [ ] **Pastikan `DASHBOARD_TOKEN` kuat:** Cek tab `Config` bahwa token sudah diganti dengan kombinasi rahasia yang panjang dan tidak mudah ditebak.
- [ ] **Finalisasi kontak & layanan konseling:** Pastikan `KONTAK_PENELITI` dan `LAYANAN_KONSELING` di `js/config.js` sudah berisi kontak nyata.
- [ ] **Validasi butir & uji coba terbatas (10–15 orang):**
  - Mintalah 10–15 responden uji coba mengisi kuesioner di ponsel masing-masing (termasuk mengecek kejelasan bahasa dan tampilan di layar 360px).
  - Unduh data uji coba melalui tombol **Unduh CSV** di `dashboard.html` (file CSV sudah menyertakan kolom `Q1`–`Q12`).
  - **Hitung reliabilitas (*Cronbach's alpha*):** Sebelum menghitung di SPSS, JASP, Jamovi, R, atau Excel, pastikan item reverse (**Q9** dan **Q10**) sudah dibalik dengan rumus `6 - nilai_asli` (atau sesuaikan jika `REVERSE_ITEMS` diubah di sheet `Config`). Target umumnya $\alpha \ge 0{,}70$ sebelum instrumen disebar ke sampel utama.
- [ ] **Uji ulang pasca-revisi:** Jika ada butir yang direvisi atau jumlah item berubah, sinkronkan `PERNYATAAN_SKALA` di `js/config.js` dengan `JUMLAH_ITEM` dan `REVERSE_ITEMS` di sheet `Config`.
