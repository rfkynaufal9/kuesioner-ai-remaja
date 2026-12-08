/**
 * js/dashboard.js
 * Dashboard peneliti: autentikasi token ke endpoint stats Apps Script,
 * filter sisi klien tanpa request ulang ke server, 5 grafik Chart.js,
 * tabel data anonim dengan pagination, serta ekspor CSV.
 */

(function () {
  const PAGE_SIZE = 10;

  let activeToken = '';
  let allRecords = [];
  let filteredRecords = [];
  let currentPage = 1;

  // Referensi instance Chart.js agar bisa di-destroy/update rapi saat filter berubah
  const charts = {
    tujuan: null,
    frekuensi: null,
    topik: null,
    kategori: null,
    scatter: null
  };

  // Elemen DOM
  const loginSection = document.getElementById('login-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const formLogin = document.getElementById('form-login');
  const inputToken = document.getElementById('input-token');
  const btnLogin = document.getElementById('btn-login');
  const loginError = document.getElementById('login-error');

  const lastUpdatedEl = document.getElementById('last-updated');
  const btnRefresh = document.getElementById('btn-refresh');
  const btnLogout = document.getElementById('btn-logout');
  const dummyBanner = document.getElementById('dummy-banner');
  const dummyCountEl = document.getElementById('dummy-count');

  const kpiTotalEl = document.getElementById('kpi-total');
  const kpiTotalSubEl = document.getElementById('kpi-total-sub');
  const kpiRataEl = document.getElementById('kpi-rata');
  const kpiTinggiEl = document.getElementById('kpi-tinggi');
  const kpiTinggiSubEl = document.getElementById('kpi-tinggi-sub');

  const filterJK = document.getElementById('filter-jk');
  const filterUsia = document.getElementById('filter-usia');
  const filterFrekuensi = document.getElementById('filter-frekuensi');
  const filterTujuan = document.getElementById('filter-tujuan');
  const btnResetFilter = document.getElementById('btn-reset-filter');

  const scatterStatsEl = document.getElementById('scatter-stats');
  const tableBody = document.getElementById('table-body');
  const paginationInfo = document.getElementById('pagination-info');
  const pageIndicator = document.getElementById('page-indicator');
  const btnPrevPage = document.getElementById('btn-prev-page');
  const btnNextPage = document.getElementById('btn-next-page');
  const btnExportCsv = document.getElementById('btn-export-csv');

  // Urutan skala numerik frekuensi untuk scatter plot & regresi linear
  const FREKUENSI_NUMERIC = {
    'Jarang': 1,
    'Seminggu sekali': 2,
    'Beberapa kali seminggu': 3,
    'Setiap hari': 4
  };

  function formatAngkaId(val, minDec, maxDec) {
    return Number(val).toLocaleString('id-ID', {
      minimumFractionDigits: minDec,
      maximumFractionDigits: maxDec
    });
  }

  function formatTanggalId(isoString) {
    if (!isoString) return '-';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function tampilkanErrorLogin(pesan) {
    loginError.textContent = pesan;
    loginError.hidden = false;
  }

  function sembunyikanErrorLogin() {
    loginError.textContent = '';
    loginError.hidden = true;
  }

  /**
   * Mengambil data anonim dari endpoint GET ?action=stats&token=...
   */
  async function ambilStatsDariServer(token) {
    const url =
      CONFIG.APPS_SCRIPT_URL +
      '?action=stats&token=' +
      encodeURIComponent(token);

    const response = await fetch(url, { method: 'GET' });
    if (!response.ok) {
      throw new Error('Server mengembalikan status HTTP ' + response.status);
    }
    return response.json();
  }

  /**
   * Mengisi dropdown filter berdasarkan opsi di config.js dan nilai aktual dataset.
   */
  function isiOpsiFilter() {
    function populateSelect(selectEl, opsiDasar, fieldKey) {
      const nilaiSebelumnya = selectEl.value;
      selectEl.textContent = '';

      const optAll = document.createElement('option');
      optAll.value = 'ALL';
      optAll.textContent = 'Semua';
      selectEl.appendChild(optAll);

      const unik = new Set(opsiDasar || []);
      allRecords.forEach(function (r) {
        if (r[fieldKey]) unik.add(r[fieldKey]);
      });

      unik.forEach(function (val) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = val;
        selectEl.appendChild(opt);
      });

      if (Array.from(selectEl.options).some((o) => o.value === nilaiSebelumnya)) {
        selectEl.value = nilaiSebelumnya;
      }
    }

    populateSelect(filterJK, CONFIG.OPSI_JENIS_KELAMIN, 'jenisKelamin');
    populateSelect(filterFrekuensi, CONFIG.OPSI_FREKUENSI, 'frekuensi');
    populateSelect(filterTujuan, CONFIG.OPSI_TUJUAN_UTAMA, 'tujuanUtama');
  }

  /**
   * Menerapkan filter sisi klien dan menggambar ulang KPI, grafik, serta tabel.
   */
  function terapkanFilter() {
    const jk = filterJK.value;
    const usiaRange = filterUsia.value;
    const frek = filterFrekuensi.value;
    const tujuan = filterTujuan.value;

    filteredRecords = allRecords.filter(function (r) {
      if (jk !== 'ALL' && r.jenisKelamin !== jk) return false;
      if (frek !== 'ALL' && r.frekuensi !== frek) return false;
      if (tujuan !== 'ALL' && r.tujuanUtama !== tujuan) return false;

      if (usiaRange !== 'ALL') {
        const parts = usiaRange.split('-');
        const minU = Number(parts[0]);
        const maxU = Number(parts[1]);
        if (r.usia < minU || r.usia > maxU) return false;
      }
      return true;
    });

    currentPage = 1;
    perbaruiKPI();
    perbaruiSemuaGrafik();
    renderTabel();
  }

  /**
   * Menghitung dan memperbarui 3 KPI utama.
   */
  function perbaruiKPI() {
    const total = filteredRecords.length;
    kpiTotalEl.textContent = String(total);
    kpiTotalSubEl.textContent =
      total === allRecords.length
        ? 'Dari seluruh data masuk'
        : 'Terfilter dari ' + allRecords.length + ' total data';

    if (total === 0) {
      kpiRataEl.textContent = '0,00';
      kpiTinggiEl.textContent = '0%';
      kpiTinggiSubEl.textContent = '0 responden';
      return;
    }

    let sumSkor = 0;
    let jumlahTinggi = 0;

    filteredRecords.forEach(function (r) {
      sumSkor += Number(r.skor) || 0;
      if (r.kategori === 'Tinggi') jumlahTinggi++;
    });

    const rata = sumSkor / total;
    const persenTinggi = (jumlahTinggi / total) * 100;

    kpiRataEl.textContent = formatAngkaId(rata, 2, 2);
    kpiTinggiEl.textContent = formatAngkaId(persenTinggi, 1, 1) + '%';
    kpiTinggiSubEl.textContent = jumlahTinggi + ' dari ' + total + ' responden';
  }

  function hitungFrekuensiPeta(records, fieldKey, urutanTetap) {
    const peta = {};
    (urutanTetap || []).forEach(function (k) {
      peta[k] = 0;
    });

    records.forEach(function (r) {
      const val = r[fieldKey] || 'Tidak diketahui';
      peta[val] = (peta[val] || 0) + 1;
    });

    return {
      labels: Object.keys(peta),
      counts: Object.values(peta)
    };
  }

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  /**
   * Menggambar ulang seluruh 5 grafik Chart.js berdasarkan filteredRecords.
   */
  function perbaruiSemuaGrafik() {
    if (typeof Chart === 'undefined') return;

    const palette = ['#2a6f68', '#4f9d92', '#e09f3e', '#c95d63', '#5c7aea', '#7a6f9b', '#8d99ae', '#b5838d'];

    // 1. Bar Chart: Tujuan Penggunaan AI
    const dataTujuan = hitungFrekuensiPeta(filteredRecords, 'tujuanUtama', CONFIG.OPSI_TUJUAN_UTAMA);
    destroyChart('tujuan');
    charts.tujuan = new Chart(document.getElementById('chart-tujuan'), {
      type: 'bar',
      data: {
        labels: dataTujuan.labels,
        datasets: [
          {
            label: 'Jumlah Responden',
            data: dataTujuan.counts,
            backgroundColor: '#2a6f68',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    // 2. Donut Chart: Frekuensi Penggunaan AI
    const dataFrek = hitungFrekuensiPeta(filteredRecords, 'frekuensi', CONFIG.OPSI_FREKUENSI);
    destroyChart('frekuensi');
    charts.frekuensi = new Chart(document.getElementById('chart-frekuensi'), {
      type: 'doughnut',
      data: {
        labels: dataFrek.labels,
        datasets: [
          {
            data: dataFrek.counts,
            backgroundColor: palette.slice(0, dataFrek.labels.length)
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } }
      }
    });

    // 3. Horizontal Bar Chart: Topik Komunikasi (pecah nilai dipisah koma)
    const petaTopik = {};
    filteredRecords.forEach(function (r) {
      const raw = String(r.topikKomunikasi || '');
      raw.split(',').forEach(function (part) {
        const clean = part.trim();
        if (clean) {
          petaTopik[clean] = (petaTopik[clean] || 0) + 1;
        }
      });
    });

    const topikSorted = Object.entries(petaTopik).sort(function (a, b) {
      return b[1] - a[1];
    });

    destroyChart('topik');
    charts.topik = new Chart(document.getElementById('chart-topik'), {
      type: 'bar',
      data: {
        labels: topikSorted.map((x) => x[0]),
        datasets: [
          {
            label: 'Frekuensi Dipilih',
            data: topikSorted.map((x) => x[1]),
            backgroundColor: '#4f9d92',
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    // 4. Donut Chart: Kategori Ketergantungan
    const urutanKat = ['Rendah', 'Sedang', 'Tinggi'];
    const dataKat = hitungFrekuensiPeta(filteredRecords, 'kategori', urutanKat);
    destroyChart('kategori');
    charts.kategori = new Chart(document.getElementById('chart-kategori'), {
      type: 'doughnut',
      data: {
        labels: dataKat.labels,
        datasets: [
          {
            data: dataKat.counts,
            backgroundColor: ['#2e8b57', '#e09f3e', '#c94c4c']
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } }
      }
    });

    // 5. Scatter Plot: Frekuensi (1..4) vs Skor (1..5) + Regresi Linear Sederhana
    const scatterPoints = [];
    const regPoints = [];

    filteredRecords.forEach(function (r, idx) {
      const xBase = FREKUENSI_NUMERIC[r.frekuensi];
      const yVal = Number(r.skor);
      if (xBase && !isNaN(yVal)) {
        // Jitter deterministik kecil untuk keterbacaan visual tanpa mengubah hitungan regresi asli
        const jitter = (((idx % 7) - 3) * 0.035);
        scatterPoints.push({
          x: xBase + jitter,
          y: yVal,
          id: r.id,
          frekuensi: r.frekuensi
        });
        regPoints.push({ x: xBase, y: yVal });
      }
    });

    const datasetsScatter = [
      {
        type: 'scatter',
        label: 'Responden',
        data: scatterPoints,
        backgroundColor: 'rgba(42, 111, 104, 0.55)',
        borderColor: '#2a6f68',
        pointRadius: 5,
        pointHoverRadius: 7
      }
    ];

    if (regPoints.length >= 2) {
      const n = regPoints.length;
      let sumX = 0;
      let sumY = 0;
      let sumXY = 0;
      let sumXX = 0;
      let sumYY = 0;

      regPoints.forEach(function (pt) {
        sumX += pt.x;
        sumY += pt.y;
        sumXY += pt.x * pt.y;
        sumXX += pt.x * pt.x;
        sumYY += pt.y * pt.y;
      });

      const denomX = n * sumXX - sumX * sumX;
      const denomY = n * sumYY - sumY * sumY;

      if (denomX !== 0) {
        const slope = (n * sumXY - sumX * sumY) / denomX;
        const intercept = (sumY - slope * sumX) / n;
        const rPearson = denomY > 0 ? (n * sumXY - sumX * sumY) / Math.sqrt(denomX * denomY) : 0;

        datasetsScatter.push({
          type: 'line',
          label: 'Garis Tren Regresi Linear',
          data: [
            { x: 1, y: Math.max(1, Math.min(5, intercept + slope * 1)) },
            { x: 4, y: Math.max(1, Math.min(5, intercept + slope * 4)) }
          ],
          borderColor: '#c94c4c',
          borderWidth: 2,
          borderDash: [6, 4],
          pointRadius: 0,
          fill: false
        });

        scatterStatsEl.textContent =
          'Persamaan tren: y = ' +
          formatAngkaId(intercept, 2, 2) +
          (slope >= 0 ? ' + ' : ' − ') +
          formatAngkaId(Math.abs(slope), 2, 2) +
          'x | Korelasi Pearson r = ' +
          formatAngkaId(rPearson, 2, 2);
      } else {
        scatterStatsEl.textContent =
          'Garis tren tidak dapat dihitung karena seluruh data berada pada satu level frekuensi yang sama.';
      }
    } else {
      scatterStatsEl.textContent =
        'Minimal 2 data diperlukan untuk menampilkan garis tren regresi linear.';
    }

    const labelXMap = {
      1: '1: Jarang',
      2: '2: Seminggu 1x',
      3: '3: Beberapa x/mgg',
      4: '4: Setiap hari'
    };

    destroyChart('scatter');
    charts.scatter = new Chart(document.getElementById('chart-scatter'), {
      data: { datasets: datasetsScatter },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            type: 'linear',
            min: 0.7,
            max: 4.3,
            ticks: {
              stepSize: 1,
              callback: function (val) {
                return labelXMap[val] || '';
              }
            },
            title: { display: true, text: 'Frekuensi Penggunaan AI' }
          },
          y: {
            min: 1,
            max: 5,
            title: { display: true, text: 'Skor Ketergantungan (1–5)' }
          }
        },
        plugins: {
          tooltip: {
            callbacks: {
              label: function (ctx) {
                const raw = ctx.raw;
                if (raw && raw.id) {
                  return raw.id + ' (' + raw.frekuensi + ') — Skor: ' + formatAngkaId(raw.y, 2, 2);
                }
                return 'Tren: ' + formatAngkaId(ctx.parsed.y, 2, 2);
              }
            }
          }
        }
      }
    });
  }

  /**
   * Merender tabel data anonim dengan pagination menggunakan textContent (anti-XSS).
   */
  function renderTabel() {
    tableBody.textContent = '';

    const total = filteredRecords.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (total === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 13;
      td.textContent = 'Tidak ada data yang sesuai dengan filter saat ini.';
      td.className = 'text-muted';
      tr.appendChild(td);
      tableBody.appendChild(tr);

      paginationInfo.textContent = 'Menampilkan 0 dari 0 data';
      pageIndicator.textContent = 'Hal 1 / 1';
      btnPrevPage.disabled = true;
      btnNextPage.disabled = true;
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(startIdx + PAGE_SIZE, total);
    const slice = filteredRecords.slice(startIdx, endIdx);

    slice.forEach(function (r) {
      const tr = document.createElement('tr');
      const cells = [
        r.id,
        formatTanggalId(r.timestamp),
        String(r.usia),
        r.jenisKelamin,
        r.jenjang,
        r.frekuensi,
        r.durasi,
        r.tujuanUtama,
        r.topikKomunikasi,
        String(r.kepercayaanAI),
        formatAngkaId(r.skor, 2, 2),
        r.kategori,
        r.tipe
      ];

      cells.forEach(function (val) {
        const td = document.createElement('td');
        td.textContent = val;
        tr.appendChild(td);
      });

      tableBody.appendChild(tr);
    });

    paginationInfo.textContent =
      'Menampilkan ' + (startIdx + 1) + '–' + endIdx + ' dari ' + total + ' data';
    pageIndicator.textContent = 'Hal ' + currentPage + ' / ' + totalPages;
    btnPrevPage.disabled = currentPage <= 1;
    btnNextPage.disabled = currentPage >= totalPages;
  }

  /**
   * Mengekspor data terfilter ke file CSV (tanpa fingerprint),
   * lengkap dengan kolom Q1-Q12 dan proteksi formula injection.
   */
  function unduhCsv() {
    if (filteredRecords.length === 0) return;

    function amanCsv(val) {
      let str = String(val === null || val === undefined ? '' : val);
      // Cegah CSV formula injection pada Excel
      if (/^[=+\-@\t\r]/.test(str)) {
        str = "'" + str;
      }
      return '"' + str.replace(/"/g, '""') + '"';
    }

    const header = [
      'ID Responden',
      'Timestamp',
      'Usia',
      'Jenis Kelamin',
      'Jenjang',
      'Frekuensi AI',
      'Durasi',
      'Waktu Penggunaan',
      'Tujuan Utama',
      'Topik Komunikasi',
      'Kepercayaan AI',
      'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10', 'Q11', 'Q12',
      'Skor',
      'Kategori',
      'Tipe'
    ];

    const lines = [header.map(amanCsv).join(',')];

    filteredRecords.forEach(function (r) {
      const q = Array.isArray(r.q) ? r.q : new Array(12).fill('');
      const row = [
        r.id,
        r.timestamp,
        r.usia,
        r.jenisKelamin,
        r.jenjang,
        r.frekuensi,
        r.durasi,
        r.waktuPenggunaan,
        r.tujuanUtama,
        r.topikKomunikasi,
        r.kepercayaanAI,
        q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[9], q[10], q[11],
        r.skor,
        r.kategori,
        r.tipe
      ];
      lines.push(row.map(amanCsv).join(','));
    });

    // Tambahkan BOM UTF-8 agar karakter Indonesia terbaca rapi di Excel
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const tanggal = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = 'data-kuesioner-ai-remaja-' + tanggal + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Memuat data dashboard dari server dan merender tampilan.
   */
  async function muatDashboard(token, dariLogin) {
    if (dariLogin) {
      btnLogin.disabled = true;
      btnLogin.textContent = 'Memverifikasi token...';
      sembunyikanErrorLogin();
    } else {
      btnRefresh.disabled = true;
      btnRefresh.textContent = 'Memuat...';
    }

    try {
      const res = await ambilStatsDariServer(token);
      if (!res || !res.ok || !Array.isArray(res.data)) {
        const msg =
          (res && res.error) ||
          (res && res.ok
            ? 'Deployment Apps Script masih memakai versi Fase 1. Perbarui deployment ke Versi baru terlebih dahulu.'
            : 'Token tidak valid atau gagal memuat data.');
        if (dariLogin) {
          tampilkanErrorLogin(msg);
        } else {
          // Jika sesi token menjadi tidak valid saat refresh, kembali ke login
          activeToken = '';
          dashboardSection.hidden = true;
          loginSection.hidden = false;
          tampilkanErrorLogin(msg);
        }
        return;
      }

      activeToken = token;
      allRecords = Array.isArray(res.data) ? res.data : [];

      const jumlahDummy = allRecords.filter(function (r) {
        return String(r.tipe).toLowerCase() === 'dummy' || String(r.id).indexOf('DUMMY-') === 0;
      }).length;

      if (jumlahDummy > 0) {
        dummyCountEl.textContent = String(jumlahDummy);
        dummyBanner.hidden = false;
      } else {
        dummyBanner.hidden = true;
      }

      lastUpdatedEl.textContent = 'Terakhir diperbarui: ' + formatTanggalId(res.generatedAt || new Date().toISOString());

      loginSection.hidden = true;
      dashboardSection.hidden = false;

      if (dariLogin) {
        const judulDash = document.getElementById('judul-dashboard');
        if (judulDash) {
          judulDash.setAttribute('tabindex', '-1');
          judulDash.focus();
        }
      }

      isiOpsiFilter();
      terapkanFilter();
    } catch (err) {
      const msg = 'Gagal terhubung ke server Apps Script. Periksa URL di config.js atau koneksi internet.';
      if (dariLogin) {
        tampilkanErrorLogin(msg);
      } else {
        lastUpdatedEl.textContent = msg;
      }
    } finally {
      btnLogin.disabled = false;
      btnLogin.textContent = 'Buka Dashboard';
      btnRefresh.disabled = false;
      btnRefresh.textContent = 'Muat Ulang Data';
    }
  }

  // Event Listeners
  formLogin.addEventListener('submit', function (e) {
    e.preventDefault();
    const token = inputToken.value.trim();
    if (!token) {
      tampilkanErrorLogin('Masukkan token peneliti terlebih dahulu.');
      inputToken.focus();
      return;
    }
    muatDashboard(token, true);
  });

  btnRefresh.addEventListener('click', function () {
    if (!activeToken) return;
    muatDashboard(activeToken, false);
  });

  btnLogout.addEventListener('click', function () {
    activeToken = '';
    allRecords = [];
    filteredRecords = [];
    inputToken.value = '';
    dashboardSection.hidden = true;
    loginSection.hidden = false;
  });

  [filterJK, filterUsia, filterFrekuensi, filterTujuan].forEach(function (el) {
    el.addEventListener('change', terapkanFilter);
  });

  btnResetFilter.addEventListener('click', function () {
    filterJK.value = 'ALL';
    filterUsia.value = 'ALL';
    filterFrekuensi.value = 'ALL';
    filterTujuan.value = 'ALL';
    terapkanFilter();
  });

  btnPrevPage.addEventListener('click', function () {
    if (currentPage > 1) {
      currentPage--;
      renderTabel();
    }
  });

  btnNextPage.addEventListener('click', function () {
    const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
    if (currentPage < totalPages) {
      currentPage++;
      renderTabel();
    }
  });

  btnExportCsv.addEventListener('click', unduhCsv);
})();
