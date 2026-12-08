/**
 * js/hasil.js
 * Menampilkan hasil skor yang dihitung server dari sessionStorage,
 * ringkasan pola penggunaan pribadi, rekomendasi sesuai kategori,
 * disclaimer non-diagnosis, serta informasi layanan konseling.
 */

(function () {
  const RESULT_KEY = 'kuesioner_ai_result';
  const rawResult = sessionStorage.getItem(RESULT_KEY);

  // Jika dibuka tanpa data hasil dari server, arahkan ke beranda
  if (!rawResult) {
    window.location.replace('index.html');
    return;
  }

  let data;
  try {
    data = JSON.parse(rawResult);
  } catch (e) {
    window.location.replace('index.html');
    return;
  }

  if (!data || !data.id || typeof data.skor !== 'number' || !data.kategori) {
    window.location.replace('index.html');
    return;
  }

  // Format angka desimal memakai koma Indonesia (misal 3,8/5 atau 3,58/5)
  function formatSkorIndonesia(skor) {
    return Number(skor).toLocaleString('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2
    }) + '/5';
  }

  const elId = document.getElementById('hasil-id');
  const elSkor = document.getElementById('hasil-skor');
  const elBadge = document.getElementById('hasil-kategori-badge');
  const elMarker = document.getElementById('meter-marker');
  const elRekomendasiJudul = document.getElementById('rekomendasi-judul');
  const elRekomendasiTeks = document.getElementById('rekomendasi-teks');
  const elRingkasanGrid = document.getElementById('ringkasan-grid');

  elId.textContent = data.id;
  elSkor.textContent = formatSkorIndonesia(data.skor);

  const kategori = String(data.kategori);
  elBadge.textContent = 'Kategori: ' + kategori;

  // Atur posisi marker pada skala 1.00 - 5.00 (0% - 100%)
  const clampedSkor = Math.max(1, Math.min(5, Number(data.skor)));
  const persenPosisi = ((clampedSkor - 1) / 4) * 100;
  elMarker.style.left = persenPosisi.toFixed(1) + '%';

  // Indikator visual & rekomendasi sesuai kategori
  const rekomendasiMap = {
    Rendah: {
      badgeClass: 'badge badge-success',
      judul: 'Kategori Rendah — Penggunaan Seimbang',
      teks:
        'Kamu cenderung memanfaatkan AI sebagai alat bantu praktis tanpa menggantungkan kebutuhan emosionalmu pada AI. Pertahankan kebiasaan baik ini dengan tetap menjaga komunikasi hangat bersama teman, keluarga, atau orang yang kamu percaya.'
    },
    Sedang: {
      badgeClass: 'badge badge-warning',
      judul: 'Kategori Sedang — Perlu Menjaga Keseimbangan',
      teks:
        'Kamu sesekali merasa nyaman mencari dukungan atau tempat bercerita lewat AI. Hal itu wajar sebagai teman refleksi ringan, namun cobalah tetap menyeimbangkannya dengan berbagi cerita dan aktivitas nyata bersama keluarga, sahabat, atau guru/konselor.'
    },
    Tinggi: {
      badgeClass: 'badge badge-danger',
      judul: 'Kategori Tinggi — Utamakan Dukungan Nyata',
      teks:
        'Saat ini kamu cenderung cukup sering mengandalkan AI saat menghadapi perasaan sedih, kesepian, atau masalah pribadi. Ingatlah bahwa AI tidak dapat menggantikan empati manusia yang nyata. Pertimbangkan untuk mulai berbagi cerita dengan orang terpercaya, guru BK, atau tenaga konseling di sekitarmu.'
    }
  };

  const infoKategori = rekomendasiMap[kategori] || rekomendasiMap.Sedang;
  elBadge.className = infoKategori.badgeClass;
  elRekomendasiJudul.textContent = infoKategori.judul;
  elRekomendasiTeks.textContent = infoKategori.teks;

  // Render ringkasan pola penggunaan milik responden memakai textContent (anti-XSS)
  const ringkasan = data.ringkasan || {};
  const itemRingkasan = [
    { label: 'Frekuensi Penggunaan AI', nilai: ringkasan.frekuensi || '-' },
    { label: 'Durasi per Hari', nilai: ringkasan.durasi || '-' },
    { label: 'Waktu Paling Sering', nilai: ringkasan.waktuPenggunaan || '-' },
    { label: 'Tujuan Utama', nilai: ringkasan.tujuanUtama || '-' },
    {
      label: 'Topik Komunikasi',
      nilai: Array.isArray(ringkasan.topikKomunikasi) && ringkasan.topikKomunikasi.length > 0
        ? ringkasan.topikKomunikasi.join(', ')
        : '-'
    },
    {
      label: 'Tingkat Kepercayaan pada AI',
      nilai: ringkasan.kepercayaanAI ? ringkasan.kepercayaanAI + ' dari 5' : '-'
    }
  ];

  elRingkasanGrid.textContent = '';
  itemRingkasan.forEach(function (item) {
    const card = document.createElement('div');
    card.className = 'summary-item';

    const labelEl = document.createElement('span');
    labelEl.className = 'summary-label';
    labelEl.textContent = item.label;

    const valEl = document.createElement('span');
    valEl.className = 'summary-val';
    valEl.textContent = item.nilai;

    card.appendChild(labelEl);
    card.appendChild(valEl);
    elRingkasanGrid.appendChild(card);
  });

  // Render kotak layanan konseling dari config.js (selalu tampil untuk semua kategori)
  const konseling = CONFIG.LAYANAN_KONSELING;
  document.getElementById('judul-konseling').textContent = konseling.judul;
  document.getElementById('deskripsi-konseling').textContent = konseling.deskripsi;

  const ulKonseling = document.getElementById('daftar-konseling');
  ulKonseling.textContent = '';
  konseling.daftar.forEach(function (layanan) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = layanan.nama + ': ';
    const span = document.createElement('span');
    span.textContent = layanan.kontak;

    li.appendChild(strong);
    li.appendChild(span);
    ulKonseling.appendChild(li);
  });
})();
