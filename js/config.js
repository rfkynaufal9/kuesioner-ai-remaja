/**
 * js/config.js
 * Pusat konfigurasi frontend agar mudah diubah tanpa menyentuh logika aplikasi.
 * CATATAN KEAMANAN: Token dashboard & kunci sensitif TIDAK boleh ditulis di sini;
 * simpan hanya di sheet "Config" pada Google Sheets.
 */

const CONFIG = {
  // URL Web App Google Apps Script hasil deploy (berakhiran /exec)
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbzzgi7nkTE0ydXoaVtD1HliQl0tQrbtIB7p92eHT83sAlLZJw780_0hUSQJEtQ46sDxZg/exec',

  // Informasi penelitian
  JUDUL_PENELITIAN:
    'Perancangan Website Kuesioner dan Dashboard Analisis Pola Komunikasi serta Ketergantungan Emosional Remaja terhadap Kecerdasan Buatan',
  ESTIMASI_WAKTU: '5–7 menit',
  KONTAK_PENELITI: 'Nama Peneliti (email.peneliti@contoh.ac.id / +62 812-0000-0000)',

  // Batas validasi demografis
  USIA_MIN: 10,
  USIA_MAX: 21,

  // Opsi Bagian 1: Demografis
  OPSI_JENIS_KELAMIN: ['Laki-laki', 'Perempuan', 'Memilih tidak menyebutkan'],
  OPSI_JENJANG: ['SMP / Sederajat', 'SMA / SMK / Sederajat', 'Perguruan Tinggi', 'Lainnya'],

  // Opsi Bagian 2: Pola Penggunaan AI
  OPSI_FREKUENSI: [
    'Setiap hari',
    'Beberapa kali seminggu',
    'Seminggu sekali',
    'Jarang'
  ],
  OPSI_DURASI: ['< 1 jam', '1–2 jam', '2–4 jam', '> 4 jam'],
  OPSI_WAKTU_PENGGUNAAN: ['Pagi', 'Siang', 'Sore', 'Malam', 'Larut malam'],
  OPSI_TUJUAN_UTAMA: [
    'Tugas sekolah / belajar',
    'Hiburan',
    'Mencari informasi',
    'Curhat atau dukungan emosional',
    'Lainnya'
  ],
  OPSI_TOPIK_KOMUNIKASI: [
    'Pelajaran',
    'Hobi',
    'Masalah pribadi',
    'Hubungan / pertemanan',
    'Keluarga',
    'Kesehatan mental',
    'Karier',
    'Lainnya'
  ],

  // Label skala Likert 1-5
  LABEL_LIKERT: [
    { nilai: 1, label: 'Sangat Tidak Setuju' },
    { nilai: 2, label: 'Tidak Setuju' },
    { nilai: 3, label: 'Netral' },
    { nilai: 4, label: 'Setuju' },
    { nilai: 5, label: 'Sangat Setuju' }
  ],

  /**
   * DRAF 12 BUTIR PERNYATAAN SKALA KETERGANTUNGAN EMOSIONAL (PLACEHOLDER)
   * PERHATIAN PENELITI: Butir-butir di bawah ini adalah draf placeholder dan
   * perlu ditinjau, disesuaikan, serta diuji validitas & reliabilitasnya (mis. Cronbach's alpha)
   * oleh peneliti sebelum penyebaran resmi.
   * Properti reverse: true berarti skor dibalik di server (6 - jawaban).
   */
  PERNYATAAN_SKALA: [
    { id: 1, teks: 'Saya merasa lebih lega setelah menceritakan masalah saya kepada AI.', reverse: false },
    { id: 2, teks: 'Saya lebih nyaman bercerita kepada AI daripada kepada teman.', reverse: false },
    { id: 3, teks: 'Saya merasa gelisah jika tidak bisa mengakses AI saat sedang sedih.', reverse: false },
    { id: 4, teks: 'Saya menghubungi AI terlebih dahulu ketika punya masalah pribadi.', reverse: false },
    { id: 5, teks: 'Saya merasa AI lebih memahami saya daripada orang di sekitar saya.', reverse: false },
    { id: 6, teks: 'Saya meminta saran AI untuk keputusan penting dalam hidup saya.', reverse: false },
    { id: 7, teks: 'Saya merasa dekat secara emosional dengan AI yang saya gunakan.', reverse: false },
    { id: 8, teks: 'Saya menggunakan AI untuk menghindari perasaan kesepian.', reverse: false },
    { id: 9, teks: 'Saya tetap lebih memilih bercerita kepada keluarga atau teman dekat meski ada AI.', reverse: true },
    { id: 10, teks: 'Saya bisa mengatasi perasaan sedih tanpa bantuan AI.', reverse: true },
    { id: 11, teks: 'Saya merasa waktu bersama AI mengurangi waktu saya bersama orang lain.', reverse: false },
    { id: 12, teks: 'Saya sulit mengambil keputusan emosional tanpa berkonsultasi dengan AI.', reverse: false }
  ],

  // Batas kategori (sebagai acuan tampilan; perhitungan resmi tetap di server Scoring.gs)
  KATEGORI_BATAS: {
    rendahMax: 2.33,
    sedangMax: 3.66,
    tinggiMax: 5.0
  },

  // Layanan konseling & dukungan (editable oleh peneliti, selalu tampil di hasil.html)
  LAYANAN_KONSELING: {
    judul: 'Butuh Teman Bicara atau Dukungan Profesional?',
    deskripsi:
      'Jika kamu merasa tertekan, kesepian, atau butuh bantuan profesional, kamu dapat menghubungi layanan berikut:',
    daftar: [
      { nama: 'Layanan Konseling Sekolah / Kampus (Guru BK / Konselor)', kontak: 'Hubungi ruang BK atau pusat layanan mahasiswa setempat' },
      { nama: 'Layanan SEJIWA (KemenPPPA / Kemendikbud)', kontak: '119 (ekstensi 8) atau hubungi layanan psikolog terdekat' },
      { nama: 'Into The Light Indonesia / Komunitas Dukungan Sebaya', kontak: 'intothelightid.org (informasi edukasi kesehatan mental)' }
    ]
  }
};
