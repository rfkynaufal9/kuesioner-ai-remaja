/**
 * js/kuesioner.js
 * Mengelola alur kuesioner 3 langkah: cek informed consent, render opsi dari config.js,
 * backup/pulihkan draft di sessionStorage, validasi per bagian, fingerprint SHA-256,
 * dan pengiriman aman ke Google Apps Script.
 */

(function () {
  const CONSENT_KEY = 'kuesioner_ai_consent';
  const DRAFT_KEY = 'kuesioner_ai_draft';
  const STEP_KEY = 'kuesioner_ai_step';
  const RESULT_KEY = 'kuesioner_ai_result';
  const FP_STORAGE_KEY = 'kuesioner_ai_device_uuid';

  // Penjaga informed consent: jika belum setuju, arahkan kembali ke beranda
  if (sessionStorage.getItem(CONSENT_KEY) !== 'true') {
    window.location.replace('index.html');
    return;
  }

  const jumlahItem = CONFIG.PERNYATAAN_SKALA.length;

  // State utama jawaban sementara (dicadangkan ke sessionStorage)
  const state = {
    usia: '',
    jenisKelamin: '',
    jenjang: '',
    frekuensi: '',
    durasi: '',
    waktuPenggunaan: '',
    tujuanUtama: '',
    topikKomunikasi: [],
    kepercayaanAI: null,
    jawabanSkala: new Array(jumlahItem).fill(null)
  };

  let langkahAktif = 1;
  let sedangMengirim = false;

  // Elemen DOM utama
  const form = document.getElementById('form-kuesioner');
  const progressBar = document.getElementById('progress-bar');
  const progressFill = document.getElementById('progress-fill');
  const progressLabel = document.getElementById('progress-label');
  const progressSubtitle = document.getElementById('progress-subtitle');

  const steps = {
    1: document.getElementById('step-1'),
    2: document.getElementById('step-2'),
    3: document.getElementById('step-3')
  };

  const judulLangkah = {
    1: 'Data Demografis',
    2: 'Pola Penggunaan AI',
    3: 'Pengalaman Emosional dengan AI'
  };

  const inputUsia = document.getElementById('input-usia');
  const btnKirim = document.getElementById('btn-kirim');
  const btnPrev3 = document.getElementById('btn-prev-3');
  const feedbackBox = document.getElementById('submit-feedback');
  const feedbackTitle = document.getElementById('submit-feedback-title');
  const feedbackMsg = document.getElementById('submit-feedback-msg');
  const retryWrap = document.getElementById('submit-retry-wrap');
  const btnCobaLagi = document.getElementById('btn-coba-lagi');

  // Set batas usia dari config.js
  inputUsia.min = String(CONFIG.USIA_MIN);
  inputUsia.max = String(CONFIG.USIA_MAX);
  document.getElementById('hint-usia-min').textContent = String(CONFIG.USIA_MIN);
  document.getElementById('hint-usia-max').textContent = String(CONFIG.USIA_MAX);

  /**
   * Menyimpan cadangan jawaban dan langkah ke sessionStorage.
   */
  function simpanDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state));
      sessionStorage.setItem(STEP_KEY, String(langkahAktif));
    } catch (e) {
      // Abaikan jika penyimpanan sesi penuh/dibatasi
    }
  }

  /**
   * Memulihkan draft jawaban dari sessionStorage jika halaman ter-refresh.
   */
  function pulihkanDraft() {
    try {
      const rawDraft = sessionStorage.getItem(DRAFT_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && typeof parsed === 'object') {
          state.usia = parsed.usia || '';
          state.jenisKelamin = parsed.jenisKelamin || '';
          state.jenjang = parsed.jenjang || '';
          state.frekuensi = parsed.frekuensi || '';
          state.durasi = parsed.durasi || '';
          state.waktuPenggunaan = parsed.waktuPenggunaan || '';
          state.tujuanUtama = parsed.tujuanUtama || '';
          state.topikKomunikasi = Array.isArray(parsed.topikKomunikasi) ? parsed.topikKomunikasi : [];
          state.kepercayaanAI = parsed.kepercayaanAI || null;
          if (Array.isArray(parsed.jawabanSkala) && parsed.jawabanSkala.length === jumlahItem) {
            state.jawabanSkala = parsed.jawabanSkala;
          }
        }
      }

      const savedStep = parseInt(sessionStorage.getItem(STEP_KEY) || '1', 10);
      if (savedStep >= 1 && savedStep <= 3) {
        langkahAktif = savedStep;
      }
    } catch (e) {
      // Jika draft rusak, mulai dengan state bersih
    }
  }

  /**
   * Helper merender daftar radio button ke dalam container.
   */
  function renderRadioList(containerId, namaField, opsiArray, stateKey, onChangeCallback) {
    const container = document.getElementById(containerId);
    container.textContent = '';

    opsiArray.forEach(function (opsi, idx) {
      const label = document.createElement('label');
      label.className = 'option-card';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = namaField;
      input.value = opsi;
      input.id = namaField + '-' + idx;

      if (state[stateKey] === opsi) {
        input.checked = true;
        label.classList.add('is-selected');
      }

      const span = document.createElement('span');
      span.className = 'option-text';
      span.textContent = opsi;

      input.addEventListener('change', function () {
        state[stateKey] = opsi;
        Array.from(container.querySelectorAll('.option-card')).forEach(function (el) {
          el.classList.remove('is-selected');
        });
        label.classList.add('is-selected');
        simpanDraft();
        if (onChangeCallback) onChangeCallback();
      });

      label.appendChild(input);
      label.appendChild(span);
      container.appendChild(label);
    });
  }

  /**
   * Merender checkbox multi-pilihan topik komunikasi.
   */
  function renderTopikCheckboxes() {
    const container = document.getElementById('container-topik');
    container.textContent = '';

    CONFIG.OPSI_TOPIK_KOMUNIKASI.forEach(function (topik, idx) {
      const label = document.createElement('label');
      label.className = 'option-card';

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.name = 'topikKomunikasi';
      input.value = topik;
      input.id = 'topik-' + idx;

      if (state.topikKomunikasi.indexOf(topik) !== -1) {
        input.checked = true;
        label.classList.add('is-selected');
      }

      const span = document.createElement('span');
      span.className = 'option-text';
      span.textContent = topik;

      input.addEventListener('change', function () {
        if (input.checked) {
          if (state.topikKomunikasi.indexOf(topik) === -1) {
            state.topikKomunikasi.push(topik);
          }
          label.classList.add('is-selected');
        } else {
          state.topikKomunikasi = state.topikKomunikasi.filter(function (item) {
            return item !== topik;
          });
          label.classList.remove('is-selected');
        }
        sembunyikanError('err-topik');
        simpanDraft();
      });

      label.appendChild(input);
      label.appendChild(span);
      container.appendChild(label);
    });
  }

  /**
   * Merender skala kepercayaan AI 1-5.
   */
  function renderSkalaKepercayaan() {
    const container = document.getElementById('container-kepercayaan');
    container.textContent = '';

    for (let nilai = 1; nilai <= 5; nilai++) {
      const label = document.createElement('label');
      label.className = 'scale-pill';

      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'kepercayaanAI';
      input.value = String(nilai);
      input.setAttribute('aria-label', 'Tingkat kepercayaan ' + nilai + ' dari 5');

      if (Number(state.kepercayaanAI) === nilai) {
        input.checked = true;
        label.classList.add('is-selected');
      }

      const textNode = document.createElement('span');
      textNode.textContent = String(nilai);

      input.addEventListener('change', function () {
        state.kepercayaanAI = nilai;
        Array.from(container.querySelectorAll('.scale-pill')).forEach(function (el) {
          el.classList.remove('is-selected');
        });
        label.classList.add('is-selected');
        sembunyikanError('err-kepercayaan');
        simpanDraft();
      });

      label.appendChild(input);
      label.appendChild(textNode);
      container.appendChild(label);
    }
  }

  /**
   * Merender 12 pernyataan skala ketergantungan emosional dari config.js.
   * Penanda [R] tidak ditampilkan ke responden agar tidak memengaruhi jawaban.
   */
  function renderSkalaLikert() {
    const container = document.getElementById('container-skala');
    container.textContent = '';

    CONFIG.PERNYATAAN_SKALA.forEach(function (item, index) {
      const fieldset = document.createElement('fieldset');
      fieldset.className = 'likert-item';
      fieldset.id = 'likert-card-' + index;

      const legend = document.createElement('legend');
      legend.className = 'likert-statement';
      legend.textContent = (index + 1) + '. ' + item.teks;

      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'likert-options';
      optionsWrap.setAttribute('aria-describedby', 'err-q-' + index);

      CONFIG.LABEL_LIKERT.forEach(function (pilihan) {
        const label = document.createElement('label');
        label.className = 'likert-option';

        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'q_' + index;
        input.value = String(pilihan.nilai);

        if (Number(state.jawabanSkala[index]) === pilihan.nilai) {
          input.checked = true;
          label.classList.add('is-selected');
        }

        const span = document.createElement('span');
        span.textContent = pilihan.nilai + ' — ' + pilihan.label;

        input.addEventListener('change', function () {
          state.jawabanSkala[index] = pilihan.nilai;
          Array.from(optionsWrap.querySelectorAll('.likert-option')).forEach(function (el) {
            el.classList.remove('is-selected');
          });
          label.classList.add('is-selected');
          fieldset.classList.remove('is-invalid');
          sembunyikanError('err-q-' + index);
          simpanDraft();
        });

        label.appendChild(input);
        label.appendChild(span);
        optionsWrap.appendChild(label);
      });

      const errEl = document.createElement('p');
      errEl.id = 'err-q-' + index;
      errEl.className = 'field-error';
      errEl.setAttribute('role', 'alert');
      errEl.hidden = true;

      fieldset.appendChild(legend);
      fieldset.appendChild(optionsWrap);
      fieldset.appendChild(errEl);
      container.appendChild(fieldset);
    });
  }

  function tampilkanError(errId, pesan, inputOpsional) {
    const el = document.getElementById(errId);
    if (el) {
      el.textContent = pesan;
      el.hidden = false;
    }
    if (inputOpsional) {
      inputOpsional.classList.add('is-invalid');
      inputOpsional.setAttribute('aria-invalid', 'true');
    }
  }

  function sembunyikanError(errId, inputOpsional) {
    const el = document.getElementById(errId);
    if (el) {
      el.textContent = '';
      el.hidden = true;
    }
    if (inputOpsional) {
      inputOpsional.classList.remove('is-invalid');
      inputOpsional.removeAttribute('aria-invalid');
    }
  }

  /**
   * Validasi Bagian 1 (Demografis).
   */
  function validasiBagian1() {
    let valid = true;
    let targetFokus = null;

    const rawUsia = inputUsia.value.trim();
    const usiaAngka = Number(rawUsia);
    if (
      !rawUsia ||
      !Number.isInteger(usiaAngka) ||
      usiaAngka < CONFIG.USIA_MIN ||
      usiaAngka > CONFIG.USIA_MAX
    ) {
      tampilkanError(
        'err-usia',
        'Masukkan usia berupa angka bulat antara ' + CONFIG.USIA_MIN + ' sampai ' + CONFIG.USIA_MAX + ' tahun.',
        inputUsia
      );
      valid = false;
      targetFokus = targetFokus || inputUsia;
    } else {
      sembunyikanError('err-usia', inputUsia);
      state.usia = usiaAngka;
    }

    if (!state.jenisKelamin) {
      tampilkanError('err-jenis-kelamin', 'Pilih salah satu opsi jenis kelamin.');
      valid = false;
      targetFokus = targetFokus || document.getElementById('container-jenis-kelamin');
    } else {
      sembunyikanError('err-jenis-kelamin');
    }

    if (!state.jenjang) {
      tampilkanError('err-jenjang', 'Pilih jenjang pendidikanmu saat ini.');
      valid = false;
      targetFokus = targetFokus || document.getElementById('container-jenjang');
    } else {
      sembunyikanError('err-jenjang');
    }

    if (!valid && targetFokus) {
      targetFokus.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return valid;
  }

  /**
   * Validasi Bagian 2 (Pola Penggunaan AI).
   */
  function validasiBagian2() {
    let valid = true;
    let targetFokus = null;

    const cekField = [
      { val: state.frekuensi, errId: 'err-frekuensi', containerId: 'container-frekuensi', msg: 'Pilih seberapa sering kamu menggunakan AI.' },
      { val: state.durasi, errId: 'err-durasi', containerId: 'container-durasi', msg: 'Pilih rata-rata durasi penggunaan AI per hari.' },
      { val: state.waktuPenggunaan, errId: 'err-waktu', containerId: 'container-waktu', msg: 'Pilih waktu yang paling sering kamu gunakan.' },
      { val: state.tujuanUtama, errId: 'err-tujuan', containerId: 'container-tujuan', msg: 'Pilih tujuan utama kamu menggunakan AI.' }
    ];

    cekField.forEach(function (item) {
      if (!item.val) {
        tampilkanError(item.errId, item.msg);
        valid = false;
        targetFokus = targetFokus || document.getElementById(item.containerId);
      } else {
        sembunyikanError(item.errId);
      }
    });

    if (!state.topikKomunikasi || state.topikKomunikasi.length === 0) {
      tampilkanError('err-topik', 'Pilih minimal satu topik komunikasi yang pernah dibahas.');
      valid = false;
      targetFokus = targetFokus || document.getElementById('container-topik');
    } else {
      sembunyikanError('err-topik');
    }

    if (!state.kepercayaanAI || state.kepercayaanAI < 1 || state.kepercayaanAI > 5) {
      tampilkanError('err-kepercayaan', 'Pilih tingkat kepercayaan antara 1 sampai 5.');
      valid = false;
      targetFokus = targetFokus || document.getElementById('container-kepercayaan');
    } else {
      sembunyikanError('err-kepercayaan');
    }

    if (!valid && targetFokus) {
      targetFokus.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return valid;
  }

  /**
   * Validasi Bagian 3 (12 pernyataan Likert).
   */
  function validasiBagian3() {
    let valid = true;
    let targetFokus = null;

    for (let i = 0; i < jumlahItem; i++) {
      const nilai = Number(state.jawabanSkala[i]);
      const card = document.getElementById('likert-card-' + i);
      if (!Number.isInteger(nilai) || nilai < 1 || nilai > 5) {
        tampilkanError('err-q-' + i, 'Pilih salah satu jawaban (1–5) untuk pernyataan ini.');
        if (card) card.classList.add('is-invalid');
        valid = false;
        targetFokus = targetFokus || card;
      } else {
        sembunyikanError('err-q-' + i);
        if (card) card.classList.remove('is-invalid');
      }
    }

    if (!valid && targetFokus) {
      targetFokus.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return valid;
  }

  /**
   * Berpindah antar langkah dan memperbarui atribut ARIA progress bar.
   */
  function tampilkanLangkah(nomor, pindahkanFokus) {
    langkahAktif = nomor;
    [1, 2, 3].forEach(function (n) {
      steps[n].hidden = n !== nomor;
    });

    const persen = (nomor / 3) * 100;
    const labelTeks = 'Bagian ' + nomor + ' dari 3';
    progressLabel.textContent = labelTeks;
    progressSubtitle.textContent = judulLangkah[nomor];
    progressFill.style.width = persen.toFixed(2) + '%';
    progressBar.setAttribute('aria-valuenow', String(nomor));
    progressBar.setAttribute('aria-valuetext', labelTeks + ': ' + judulLangkah[nomor]);

    simpanDraft();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (pindahkanFokus) {
      const heading = document.getElementById('judul-step-' + nomor);
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
  }

  /**
   * Membuat atau mengambil UUID acak di localStorage lalu meng-hash dengan SHA-256.
   */
  async function buatFingerprintHash() {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error(
        'Browser membutuhkan akses https:// atau http://localhost untuk fitur keamanan pengiriman.'
      );
    }

    let rawUuid = localStorage.getItem(FP_STORAGE_KEY);
    if (!rawUuid) {
      rawUuid =
        typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
      localStorage.setItem(FP_STORAGE_KEY, rawUuid);
    }

    const encoded = new TextEncoder().encode(rawUuid);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map(function (b) {
        return b.toString(16).padStart(2, '0');
      })
      .join('');
  }

  function tampilkanFeedbackSubmit(tipe, judul, pesan, tampilkanRetry) {
    feedbackBox.hidden = false;
    feedbackBox.className = 'alert alert-' + tipe;
    feedbackTitle.textContent = judul;
    feedbackMsg.textContent = pesan;
    retryWrap.hidden = false;
    btnCobaLagi.hidden = !tampilkanRetry;
  }

  function setStatusLoading(loading) {
    sedangMengirim = loading;
    btnKirim.disabled = loading;
    btnPrev3.disabled = loading;
    btnKirim.textContent = loading ? 'Mengirim jawaban...' : 'Kirim Jawaban';
  }

  /**
   * Mengirim payload lengkap ke Apps Script dan mengarahkan ke hasil.html jika sukses.
   */
  async function kirimKuesioner() {
    if (sedangMengirim) return;
    if (!validasiBagian3()) return;

    feedbackBox.hidden = true;
    setStatusLoading(true);

    try {
      const fingerprint = await buatFingerprintHash();

      const payload = {
        consent: true,
        usia: Number(state.usia),
        jenisKelamin: state.jenisKelamin,
        jenjang: state.jenjang,
        frekuensi: state.frekuensi,
        durasi: state.durasi,
        waktuPenggunaan: state.waktuPenggunaan,
        tujuanUtama: state.tujuanUtama,
        topikKomunikasi: state.topikKomunikasi,
        kepercayaanAI: Number(state.kepercayaanAI),
        jawabanSkala: state.jawabanSkala.map(Number),
        fingerprint: fingerprint
      };

      const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error('Server merespons status HTTP ' + response.status);
      }

      const data = await response.json();

      if (data && data.ok) {
        // Simpan hasil dari server + ringkasan pola penggunaan pribadi untuk ditampilkan di hasil.html
        const hasilResponden = {
          id: data.id,
          skor: data.skor,
          kategori: data.kategori,
          ringkasan: {
            frekuensi: state.frekuensi,
            durasi: state.durasi,
            waktuPenggunaan: state.waktuPenggunaan,
            tujuanUtama: state.tujuanUtama,
            topikKomunikasi: state.topikKomunikasi.slice(),
            kepercayaanAI: Number(state.kepercayaanAI)
          }
        };

        sessionStorage.setItem(RESULT_KEY, JSON.stringify(hasilResponden));
        sessionStorage.removeItem(DRAFT_KEY);
        sessionStorage.removeItem(STEP_KEY);

        window.location.href = 'hasil.html';
        return;
      }

      if (data && data.duplicate) {
        tampilkanFeedbackSubmit(
          'warning',
          'Partisipasi Sudah Tercatat',
          'Terima kasih banyak! Perangkat ini sebelumnya sudah pernah mengirimkan jawaban kuesioner, sehingga satu perangkat hanya dapat mengisi satu kali untuk menjaga keakuratan data penelitian.',
          false
        );
        return;
      }

      tampilkanFeedbackSubmit(
        'danger',
        'Kiriman Belum Dapat Diproses',
        (data && data.error) || 'Mohon periksa kembali jawabanmu dan coba kirim ulang.',
        true
      );
    } catch (err) {
      tampilkanFeedbackSubmit(
        'danger',
        'Gangguan Koneksi Jaringan',
        'Jawabanmu masih tersimpan aman di layar ini dan belum hilang. Pastikan koneksi internet stabil lalu tekan tombol Coba Lagi.',
        true
      );
    } finally {
      setStatusLoading(false);
    }
  }

  // Inisialisasi awal halaman
  pulihkanDraft();

  if (state.usia) {
    inputUsia.value = String(state.usia);
  }

  inputUsia.addEventListener('input', function () {
    state.usia = inputUsia.value.trim();
    sembunyikanError('err-usia', inputUsia);
    simpanDraft();
  });

  renderRadioList('container-jenis-kelamin', 'jenisKelamin', CONFIG.OPSI_JENIS_KELAMIN, 'jenisKelamin', function () {
    sembunyikanError('err-jenis-kelamin');
  });
  renderRadioList('container-jenjang', 'jenjang', CONFIG.OPSI_JENJANG, 'jenjang', function () {
    sembunyikanError('err-jenjang');
  });
  renderRadioList('container-frekuensi', 'frekuensi', CONFIG.OPSI_FREKUENSI, 'frekuensi', function () {
    sembunyikanError('err-frekuensi');
  });
  renderRadioList('container-durasi', 'durasi', CONFIG.OPSI_DURASI, 'durasi', function () {
    sembunyikanError('err-durasi');
  });
  renderRadioList('container-waktu', 'waktuPenggunaan', CONFIG.OPSI_WAKTU_PENGGUNAAN, 'waktuPenggunaan', function () {
    sembunyikanError('err-waktu');
  });
  renderRadioList('container-tujuan', 'tujuanUtama', CONFIG.OPSI_TUJUAN_UTAMA, 'tujuanUtama', function () {
    sembunyikanError('err-tujuan');
  });
  renderTopikCheckboxes();
  renderSkalaKepercayaan();
  renderSkalaLikert();

  // Navigasi antar bagian
  document.getElementById('btn-next-1').addEventListener('click', function () {
    if (validasiBagian1()) {
      tampilkanLangkah(2, true);
    }
  });

  document.getElementById('btn-prev-2').addEventListener('click', function () {
    tampilkanLangkah(1, true);
  });

  document.getElementById('btn-next-2').addEventListener('click', function () {
    if (validasiBagian2()) {
      tampilkanLangkah(3, true);
    }
  });

  btnPrev3.addEventListener('click', function () {
    tampilkanLangkah(2, true);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    kirimKuesioner();
  });

  btnCobaLagi.addEventListener('click', function () {
    kirimKuesioner();
  });

  // Pulihkan tampilan ke langkah terakhir sebelum refresh (jika valid)
  tampilkanLangkah(langkahAktif);
})();
