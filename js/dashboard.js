/**
 * js/dashboard.js
 * Dashboard peneliti: autentikasi token ke endpoint stats Apps Script,
 * filter sisi klien tanpa request ulang ke server, 5 grafik Chart.js
 * (termasuk Variable-Radius Pie Infographic proporsional),
 * floating sidebar collapsible dengan pop-up label, animasi counter KPI,
 * tabel data anonim horizontal scroll konsisten, & ekspor CSV.
 */

(function () {
  const PAGE_SIZE = 10;

  let activeToken = '';
  let allRecords = [];
  let filteredRecords = [];
  let currentPage = 1;

  const charts = {
    tujuan: null,
    frekuensi: null,
    topik: null,
    kategori: null,
    scatter: null
  };

  // Elemen DOM
  const loginSection = document.getElementById('login-section');
  const loginCardGlass = document.querySelector('.login-card-glass');
  const dashboardSection = document.getElementById('dashboard-section');
  const formLogin = document.getElementById('form-login');
  const inputToken = document.getElementById('input-token');
  const btnToggleToken = document.getElementById('btn-toggle-token');
  const btnLogin = document.getElementById('btn-login');
  const loginError = document.getElementById('login-error');

  // Floating Sidebar Elements
  const floatingRail = document.getElementById('floating-rail');
  const btnToggleRail = document.getElementById('btn-toggle-rail');
  const railLinks = document.querySelectorAll('.rail-btn[data-section]');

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

  const FREKUENSI_NUMERIC = {
    'Jarang': 1,
    'Seminggu sekali': 2,
    'Beberapa kali seminggu': 3,
    'Setiap hari': 4
  };

  /**
   * Interaksi Floating Sidebar:
   * - Klik tombol logo "R" untuk hide/show rail menu (menyisakan logo R saja).
   * - Klik item menu menampilkan pop-up label singkat & memperbarui status aktif.
   */
  if (btnToggleRail && floatingRail) {
    btnToggleRail.addEventListener('click', function () {
      const collapsed = floatingRail.classList.toggle('is-collapsed');
      btnToggleRail.setAttribute('aria-expanded', String(!collapsed));
    });
  }

  railLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      railLinks.forEach(function (item) {
        item.classList.remove('is-active', 'show-popup');
      });
      link.classList.add('is-active', 'show-popup');
      setTimeout(function () {
        link.classList.remove('show-popup');
      }, 1500);
    });
  });

  // Tombol Show/Hide Token di Halaman Login
  if (btnToggleToken && inputToken) {
    btnToggleToken.addEventListener('click', function () {
      const isPwd = inputToken.type === 'password';
      inputToken.type = isPwd ? 'text' : 'password';
      btnToggleToken.textContent = isPwd ? '🙈' : '👁';
    });
  }

  /**
   * Animasi Counter Angka KPI (Smooth Count-Up)
   */
  function animateNumericValue(el, targetVal, formatterFn, durationMs) {
    if (!el) return;
    const duration = durationMs || 650;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = targetVal * eased;
      el.textContent = formatterFn(current);
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = formatterFn(targetVal);
      }
    }
    requestAnimationFrame(step);
  }

  /**
   * Plugin Kustom Chart.js: Membuat Donut/Pie Infographic bertingkat
   * dengan radius luar penuh mengikuti kanvas (tidak menciut), lubang tengah lega,
   * serta persentase & nama kategori bersih di dalam tiap segmen.
   */
  const steppedDonutInfographic = {
    id: 'steppedDonutInfographic',
    beforeDatasetDraw: function (chart, args) {
      const opts = chart.options.plugins.steppedDonutInfographic;
      if (!opts || !opts.enabled) return;

      const meta = args.meta;
      const data = chart.data.datasets[0].data || [];
      const total = data.reduce(function (acc, v) { return acc + (Number(v) || 0); }, 0);
      if (!meta || !meta.data || meta.data.length === 0) return;

      // Hitung radius maksimal berdasarkan area chart penuh agar tidak mengecil
      const area = chart.chartArea;
      const areaHalf = area
        ? Math.min(area.right - area.left, area.bottom - area.top) / 2
        : meta.data[0].outerRadius;
      const maxOuter = Math.max(meta.data[0].outerRadius, areaHalf - 6);
      const innerR = maxOuter * 0.45;

      // Urutkan indeks berdasarkan nilai terbesar -> radius terluar (undakan proporsional)
      const ranked = data
        .map(function (val, idx) { return { val: Number(val) || 0, idx: idx }; })
        .sort(function (a, b) { return b.val - a.val; });

      const stepDrop = Math.min(11, (maxOuter * 0.22) / Math.max(1, data.length));
      const radiusByIdx = {};

      ranked.forEach(function (item, rankPos) {
        radiusByIdx[item.idx] = total === 0
          ? maxOuter * 0.88
          : Math.max(innerR + 34, maxOuter - rankPos * stepDrop);
      });

      meta.data.forEach(function (arc, idx) {
        arc.innerRadius = innerR;
        arc.outerRadius = radiusByIdx[idx];
      });
    },
    afterDatasetsDraw: function (chart) {
      const opts = chart.options.plugins.steppedDonutInfographic;
      if (!opts || !opts.enabled) return;

      const ctx = chart.ctx;
      const meta = chart.getDatasetMeta(0);
      const data = chart.data.datasets[0].data || [];
      const labels = chart.data.labels || [];
      const total = data.reduce(function (acc, v) { return acc + (Number(v) || 0); }, 0);

      if (!meta || !meta.data || meta.data.length === 0) return;

      const centerX = meta.data[0].x;
      const centerY = meta.data[0].y;
      const innerR = meta.data[0].innerRadius;

      ctx.save();

      // 1. Tulis Persentase & Nama Singkat di Dalam Tiap Segmen
      if (total > 0) {
        meta.data.forEach(function (arc, idx) {
          const val = Number(data[idx]) || 0;
          const pct = Math.round((val / total) * 100);
          if (pct < 6) return;

          const midAngle = (arc.startAngle + arc.endAngle) / 2;
          const midR = arc.innerRadius + (arc.outerRadius - arc.innerRadius) * 0.54;
          const tx = centerX + Math.cos(midAngle) * midR;
          const ty = centerY + Math.sin(midAngle) * midR;

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';

          ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
          ctx.fillText(pct + '%', tx, ty - (pct >= 14 ? 7 : 0));

          if (pct >= 14 && labels[idx]) {
            const shortLabel = String(labels[idx]).split(' ')[0].toUpperCase();
            ctx.font = '700 8.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
            ctx.fillText(shortLabel, tx, ty + 8);
          }
        });
      }

      // 2. Cincin Bayangan Dalam
      ctx.beginPath();
      ctx.arc(centerX, centerY, innerR + 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.fill();

      // 3. Lingkaran Pusat Putih dengan Gradasi Halus
      const centerGrad = ctx.createRadialGradient(
        centerX - innerR * 0.2,
        centerY - innerR * 0.2,
        4,
        centerX,
        centerY,
        innerR
      );
      centerGrad.addColorStop(0, '#ffffff');
      centerGrad.addColorStop(1, '#f1f5f9');

      ctx.beginPath();
      ctx.arc(centerX, centerY, innerR - 1, 0, Math.PI * 2);
      ctx.fillStyle = centerGrad;
      ctx.fill();

      // 4. Teks Tengah Infografis (Lega & Tidak Menabrak Tepi)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
      ctx.fillText(opts.centerTitle || String(total), centerX, centerY - 7);

      ctx.fillStyle = '#64748b';
      ctx.font = '600 9px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
      ctx.fillText((opts.centerSub || 'RESPONDEN').toUpperCase(), centerX, centerY + 11);

      ctx.restore();
    }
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
    if (loginCardGlass) {
      loginCardGlass.classList.remove('is-shaking');
      void loginCardGlass.offsetWidth;
      loginCardGlass.classList.add('is-shaking');
    }
  }

  function sembunyikanErrorLogin() {
    loginError.textContent = '';
    loginError.hidden = true;
  }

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

  function isiOpsiFilter() {
    function populateSelect(selectEl, opsiDasar, fieldKey, labelSemua) {
      const nilaiSebelumnya = selectEl.value;
      selectEl.textContent = '';

      const optAll = document.createElement('option');
      optAll.value = 'ALL';
      optAll.textContent = labelSemua || 'Semua';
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

    populateSelect(filterJK, CONFIG.OPSI_JENIS_KELAMIN, 'jenisKelamin', 'Semua Gender');
    populateSelect(filterFrekuensi, CONFIG.OPSI_FREKUENSI, 'frekuensi', 'Semua Frekuensi');
    populateSelect(filterTujuan, CONFIG.OPSI_TUJUAN_UTAMA, 'tujuanUtama', 'Semua Tujuan');
  }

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

  function perbaruiKPI() {
    const total = filteredRecords.length;
    animateNumericValue(kpiTotalEl, total, function (v) {
      return String(Math.round(v));
    }, 550);

    kpiTotalSubEl.textContent =
      total === allRecords.length
        ? 'Dari seluruh data masuk'
        : 'Terfilter dari ' + allRecords.length + ' total data';

    const barRendah = document.getElementById('bar-rendah');
    const barSedang = document.getElementById('bar-sedang');
    const barTinggi = document.getElementById('bar-tinggi');
    const pctRendahEl = document.getElementById('pct-rendah');
    const pctSedangEl = document.getElementById('pct-sedang');
    const pctTinggiEl = document.getElementById('pct-tinggi');

    const rataPctLabel = document.getElementById('rata-pct-label');
    const rataTickFill = document.getElementById('rata-tick-fill');
    const tinggiTickFill = document.getElementById('tinggi-tick-fill');

    const miniHarian = document.getElementById('mini-harian');
    const miniUsia = document.getElementById('mini-usia');
    const miniPercaya = document.getElementById('mini-percaya');
    const miniTopTujuan = document.getElementById('mini-top-tujuan');

    if (total === 0) {
      kpiRataEl.textContent = '0,00';
      kpiTinggiEl.textContent = '0%';
      kpiTinggiSubEl.textContent = '0 responden';
      if (barRendah) barRendah.style.width = '0%';
      if (barSedang) barSedang.style.width = '0%';
      if (barTinggi) barTinggi.style.width = '0%';
      if (pctRendahEl) pctRendahEl.textContent = '0% (0)';
      if (pctSedangEl) pctSedangEl.textContent = '0% (0)';
      if (pctTinggiEl) pctTinggiEl.textContent = '0% (0)';
      if (rataPctLabel) rataPctLabel.textContent = '0% dari skala maks';
      if (rataTickFill) rataTickFill.style.width = '0%';
      if (tinggiTickFill) tinggiTickFill.style.width = '0%';
      if (miniHarian) miniHarian.textContent = '0%';
      if (miniUsia) miniUsia.textContent = '0 th';
      if (miniPercaya) miniPercaya.textContent = '0,0/5';
      if (miniTopTujuan) miniTopTujuan.textContent = '-';
      return;
    }

    let sumSkor = 0;
    let sumUsia = 0;
    let sumPercaya = 0;
    let jmlRendah = 0;
    let jmlSedang = 0;
    let jmlTinggi = 0;
    let jmlHarian = 0;

    const countTujuan = {};
    const countTopik = {};
    const countJenjang = {};

    filteredRecords.forEach(function (r) {
      sumSkor += Number(r.skor) || 0;
      sumUsia += Number(r.usia) || 0;
      sumPercaya += Number(r.kepercayaanAI) || 0;

      if (r.kategori === 'Rendah') jmlRendah++;
      else if (r.kategori === 'Sedang') jmlSedang++;
      else if (r.kategori === 'Tinggi') jmlTinggi++;

      if (r.frekuensi === 'Setiap hari') jmlHarian++;

      if (r.tujuanUtama) countTujuan[r.tujuanUtama] = (countTujuan[r.tujuanUtama] || 0) + 1;
      if (r.jenjang) countJenjang[r.jenjang] = (countJenjang[r.jenjang] || 0) + 1;

      String(r.topikKomunikasi || '').split(',').forEach(function (t) {
        const clean = t.trim();
        if (clean) countTopik[clean] = (countTopik[clean] || 0) + 1;
      });
    });

    const rata = sumSkor / total;
    const persenTinggi = (jmlTinggi / total) * 100;
    const persenSedang = (jmlSedang / total) * 100;
    const persenRendah = (jmlRendah / total) * 100;
    const persenSkala = Math.min(100, Math.max(0, ((rata - 1) / 4) * 100));
    const persenHarian = (jmlHarian / total) * 100;
    const rerataUsia = sumUsia / total;
    const rerataPercaya = sumPercaya / total;

    animateNumericValue(kpiRataEl, rata, function (v) {
      return formatAngkaId(v, 2, 2);
    }, 600);
    animateNumericValue(kpiTinggiEl, persenTinggi, function (v) {
      return formatAngkaId(v, 1, 1) + '%';
    }, 600);
    kpiTinggiSubEl.textContent = jmlTinggi + ' dari ' + total + ' responden';

    if (barRendah) barRendah.style.width = persenRendah + '%';
    if (barSedang) barSedang.style.width = persenSedang + '%';
    if (barTinggi) barTinggi.style.width = persenTinggi + '%';
    if (pctRendahEl) pctRendahEl.textContent = Math.round(persenRendah) + '% (' + jmlRendah + ')';
    if (pctSedangEl) pctSedangEl.textContent = Math.round(persenSedang) + '% (' + jmlSedang + ')';
    if (pctTinggiEl) pctTinggiEl.textContent = Math.round(persenTinggi) + '% (' + jmlTinggi + ')';

    if (rataPctLabel) rataPctLabel.textContent = Math.round(persenSkala) + '% dari skala maks';
    if (rataTickFill) rataTickFill.style.width = persenSkala + '%';
    if (tinggiTickFill) tinggiTickFill.style.width = persenTinggi + '%';

    const topTujuanEntry = Object.entries(countTujuan).sort((a, b) => b[1] - a[1])[0];
    animateNumericValue(miniHarian, persenHarian, function (v) {
      return Math.round(v) + '%';
    }, 550);
    animateNumericValue(miniUsia, rerataUsia, function (v) {
      return formatAngkaId(v, 1, 1) + ' th';
    }, 550);
    animateNumericValue(miniPercaya, rerataPercaya, function (v) {
      return formatAngkaId(v, 1, 1) + '/5';
    }, 550);
    if (miniTopTujuan) miniTopTujuan.textContent = topTujuanEntry ? topTujuanEntry[0] : '-';

    const topTopikEntry = Object.entries(countTopik).sort((a, b) => b[1] - a[1])[0];
    const topJenjangEntry = Object.entries(countJenjang).sort((a, b) => b[1] - a[1])[0];

    const i1Text = document.getElementById('insight-1-text');
    const i1Badge = document.getElementById('insight-1-badge');
    if (i1Text && i1Badge && topTopikEntry) {
      i1Text.textContent = 'Topik dominan: ' + topTopikEntry[0];
      i1Badge.textContent = Math.round((topTopikEntry[1] / total) * 100) + '% Memilih';
    }

    const i2Text = document.getElementById('insight-2-text');
    const i2Badge = document.getElementById('insight-2-badge');
    if (i2Text && i2Badge) {
      i2Text.textContent = jmlHarian + ' dari ' + total + ' remaja berinteraksi dengan AI setiap hari';
      i2Badge.textContent = Math.round(persenHarian) + '% Harian';
    }

    const i3Text = document.getElementById('insight-3-text');
    const i3Badge = document.getElementById('insight-3-badge');
    if (i3Text && i3Badge && topJenjangEntry) {
      i3Text.textContent = 'Kelompok jenjang terbanyak berasal dari ' + topJenjangEntry[0];
      i3Badge.textContent = Math.round((topJenjangEntry[1] / total) * 100) + '% Sampel';
    }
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

  /**
   * Merender legenda pill kustom di bawah donut infographic
   */
  function renderInfographicLegend(containerId, labels, counts, colors) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.textContent = '';

    const total = counts.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);

    labels.forEach(function (lbl, idx) {
      const val = Number(counts[idx]) || 0;
      const pct = total > 0 ? Math.round((val / total) * 100) : 0;

      const pill = document.createElement('span');
      pill.className = 'info-pill';

      const dot = document.createElement('span');
      dot.className = 'info-pill-dot';
      dot.style.backgroundColor = colors[idx % colors.length];

      const text = document.createElement('span');
      text.textContent = lbl;

      const pctSpan = document.createElement('span');
      pctSpan.className = 'info-pill-pct';
      pctSpan.textContent = pct + '%';

      pill.appendChild(dot);
      pill.appendChild(text);
      pill.appendChild(pctSpan);
      container.appendChild(pill);
    });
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

    // 1. Bar Chart Gradasi Pastel: Tujuan Penggunaan AI
    const dataTujuan = hitungFrekuensiPeta(filteredRecords, 'tujuanUtama', CONFIG.OPSI_TUJUAN_UTAMA);
    destroyChart('tujuan');
    const ctxTujuan = document.getElementById('chart-tujuan').getContext('2d');
    const pastelPairs = [
      ['#38bdf8', '#bae6fd'],
      ['#f472b6', '#fbcfe8'],
      ['#fb923c', '#fed7aa'],
      ['#a855f7', '#e9d5ff'],
      ['#34d399', '#a7f3d0'],
      ['#60a5fa', '#dbeafe']
    ];
    const barGradients = dataTujuan.labels.map(function (_, idx) {
      const grad = ctxTujuan.createLinearGradient(0, 0, 0, 240);
      const pair = pastelPairs[idx % pastelPairs.length];
      grad.addColorStop(0, pair[0]);
      grad.addColorStop(1, pair[1]);
      return grad;
    });

    charts.tujuan = new Chart(ctxTujuan, {
      type: 'bar',
      data: {
        labels: dataTujuan.labels,
        datasets: [
          {
            label: 'Jumlah Responden',
            data: dataTujuan.counts,
            backgroundColor: barGradients,
            borderRadius: 14,
            borderSkipped: false,
            maxBarThickness: 46
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 650, easing: 'easeOutQuart' },
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, border: { display: false } },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#f1f5f9' },
            ticks: { precision: 0 }
          }
        }
      }
    });

    // 2. Variable-Radius Pie Infographic: Frekuensi Penggunaan AI
    const dataFrek = hitungFrekuensiPeta(filteredRecords, 'frekuensi', CONFIG.OPSI_FREKUENSI);
    destroyChart('frekuensi');
    const ctxFrek = document.getElementById('chart-frekuensi').getContext('2d');
    const frekPalettePairs = [
      ['#ec4899', '#db2777'],
      ['#fb923c', '#ea580c'],
      ['#facc15', '#eab308'],
      ['#2dd4bf', '#0d9488'],
      ['#818cf8', '#6366f1']
    ];
    const frekGradients = dataFrek.labels.map(function (_, idx) {
      const g = ctxFrek.createLinearGradient(0, 0, 280, 280);
      const p = frekPalettePairs[idx % frekPalettePairs.length];
      g.addColorStop(0, p[0]);
      g.addColorStop(1, p[1]);
      return g;
    });
    const frekSolidColors = dataFrek.labels.map(function (_, idx) {
      return frekPalettePairs[idx % frekPalettePairs.length][0];
    });

    charts.frekuensi = new Chart(ctxFrek, {
      type: 'doughnut',
      plugins: [steppedDonutInfographic],
      data: {
        labels: dataFrek.labels,
        datasets: [
          {
            data: dataFrek.counts,
            backgroundColor: frekGradients,
            borderWidth: 0,
            hoverOffset: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        rotation: -45,
        layout: { padding: 6 },
        animation: { duration: 750, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          steppedDonutInfographic: {
            enabled: true,
            centerTitle: String(filteredRecords.length),
            centerSub: 'FREKUENSI AI'
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                const val = Number(ctx.raw) || 0;
                const tot = filteredRecords.length || 1;
                const pct = Math.round((val / tot) * 100);
                return ' ' + ctx.label + ': ' + val + ' responden (' + pct + '%)';
              }
            }
          }
        }
      }
    });
    renderInfographicLegend('legend-frekuensi', dataFrek.labels, dataFrek.counts, frekSolidColors);

    // 3. Horizontal Bar Chart: Topik Komunikasi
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
            backgroundColor: '#a855f7',
            borderRadius: 10
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 650, easing: 'easeOutQuart' },
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f1f5f9' }, border: { display: false } },
          y: { grid: { display: false }, border: { display: false } }
        }
      }
    });

    // 4. Variable-Radius Pie Infographic: Kategori Ketergantungan Emosional
    const urutanKat = ['Rendah', 'Sedang', 'Tinggi'];
    const dataKat = hitungFrekuensiPeta(filteredRecords, 'kategori', urutanKat);
    destroyChart('kategori');
    const ctxKat = document.getElementById('chart-kategori').getContext('2d');
    const katPalettePairs = [
      ['#2dd4bf', '#0d9488'], // Rendah (Teal Mint)
      ['#facc15', '#f59e0b'], // Sedang (Kuning Amber)
      ['#ec4899', '#e11d48']  // Tinggi (Pink Magenta)
    ];
    const katGradients = katPalettePairs.map(function (p) {
      const g = ctxKat.createLinearGradient(0, 0, 280, 280);
      g.addColorStop(0, p[0]);
      g.addColorStop(1, p[1]);
      return g;
    });
    const katSolidColors = katPalettePairs.map(function (p) { return p[0]; });

    charts.kategori = new Chart(ctxKat, {
      type: 'doughnut',
      plugins: [steppedDonutInfographic],
      data: {
        labels: dataKat.labels,
        datasets: [
          {
            data: dataKat.counts,
            backgroundColor: katGradients,
            borderWidth: 0,
            hoverOffset: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        rotation: -35,
        layout: { padding: 6 },
        animation: { duration: 750, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          steppedDonutInfographic: {
            enabled: true,
            centerTitle: String(filteredRecords.length),
            centerSub: 'KATEGORI'
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                const val = Number(ctx.raw) || 0;
                const tot = filteredRecords.length || 1;
                const pct = Math.round((val / tot) * 100);
                return ' ' + ctx.label + ': ' + val + ' responden (' + pct + '%)';
              }
            }
          }
        }
      }
    });
    renderInfographicLegend('legend-kategori', dataKat.labels, dataKat.counts, katSolidColors);

    // 5. Scatter Plot: Frekuensi (1..4) vs Skor (1..5) + Regresi Linear Sederhana
    const scatterPoints = [];
    const regPoints = [];

    filteredRecords.forEach(function (r, idx) {
      const xBase = FREKUENSI_NUMERIC[r.frekuensi];
      const yVal = Number(r.skor);
      if (xBase && !isNaN(yVal)) {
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
        backgroundColor: 'rgba(168, 85, 247, 0.55)',
        borderColor: '#7e22ce',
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
          borderColor: '#ec4899',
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
        animation: { duration: 650, easing: 'easeOutQuart' },
        scales: {
          x: {
            type: 'linear',
            min: 0.65,
            max: 4.35,
            grid: { display: false },
            border: { display: false },
            afterBuildTicks: function (axis) {
              axis.ticks = [{ value: 1 }, { value: 2 }, { value: 3 }, { value: 4 }];
            },
            ticks: {
              autoSkip: false,
              maxRotation: 25,
              minRotation: 0,
              font: { size: 11 },
              callback: function (val) {
                return labelXMap[val] || '';
              }
            },
            title: { display: true, text: 'Frekuensi Penggunaan AI' }
          },
          y: {
            min: 1,
            max: 5,
            grid: { color: '#f1f5f9' },
            border: { display: false },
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

  function unduhCsv() {
    if (filteredRecords.length === 0) return;

    function amanCsv(val) {
      let str = String(val === null || val === undefined ? '' : val);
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

  async function muatDashboard(token, dariLogin) {
    if (dariLogin) {
      btnLogin.disabled = true;
      btnLogin.querySelector('span').textContent = 'Memverifikasi token...';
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
      btnLogin.querySelector('span').textContent = 'Buka Dashboard';
      btnRefresh.disabled = false;
      btnRefresh.textContent = 'Muat Ulang';
    }
  }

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