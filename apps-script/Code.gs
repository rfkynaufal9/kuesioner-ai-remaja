/**
 * Code.gs
 * Backend Google Apps Script untuk instrumen penelitian:
 * "Perancangan Website Kuesioner dan Dashboard Analisis Pola Komunikasi
 *  serta Ketergantungan Emosional Remaja terhadap Kecerdasan Buatan"
 */

var NAMA_SHEET_RESPONSES = 'Responses';
var NAMA_SHEET_CONFIG = 'Config';
var NAMA_SHEET_LOG = 'Log';

/**
 * Membuat respons JSON standar menggunakan ContentService.
 * @param {Object} payload
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function buatJsonOutput_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Mencatat log aktivitas atau error ke sheet "Log" tanpa membocorkan detail ke klien.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {string} level 'INFO' | 'WARN' | 'ERROR'
 * @param {string} konteks
 * @param {string} pesan
 * @param {string=} detail
 */
function tulisLog_(ss, level, konteks, pesan, detail) {
  try {
    var sheetLog = ss.getSheetByName(NAMA_SHEET_LOG);
    if (!sheetLog) return;
    sheetLog.appendRow([
      new Date(),
      level || 'INFO',
      konteks || '-',
      String(pesan || ''),
      String(detail || '')
    ]);
  } catch (err) {
    // Hindari kegagalan berantai saat logging
    Logger.log('Gagal menulis ke sheet Log: ' + err.message);
  }
}

/**
 * Menyiapkan sheet Responses, Config, dan Log beserta header dan nilai default.
 * Jalankan fungsi ini satu kali secara manual dari editor Apps Script.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Setup sheet Responses
  var sheetResponses = ss.getSheetByName(NAMA_SHEET_RESPONSES);
  if (!sheetResponses) {
    sheetResponses = ss.insertSheet(NAMA_SHEET_RESPONSES);
  }

  var headerResponses = [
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
    'Q1',
    'Q2',
    'Q3',
    'Q4',
    'Q5',
    'Q6',
    'Q7',
    'Q8',
    'Q9',
    'Q10',
    'Q11',
    'Q12',
    'Skor',
    'Kategori',
    'Fingerprint',
    'Tipe'
  ];

  sheetResponses.getRange(1, 1, 1, headerResponses.length).setValues([headerResponses]);

  var rangeHeaderResp = sheetResponses.getRange(1, 1, 1, headerResponses.length);
  rangeHeaderResp
    .setFontWeight('bold')
    .setBackground('#2A6F68')
    .setFontColor('#FFFFFF')
    .setHorizontalAlignment('center');
  sheetResponses.setFrozenRows(1);

  // 2. Setup sheet Config
  var sheetConfig = ss.getSheetByName(NAMA_SHEET_CONFIG);
  if (!sheetConfig) {
    sheetConfig = ss.insertSheet(NAMA_SHEET_CONFIG);
  }

  var headerConfig = ['Kunci', 'Nilai', 'Keterangan'];
  sheetConfig.getRange(1, 1, 1, headerConfig.length).setValues([headerConfig]);
  sheetConfig
    .getRange(1, 1, 1, headerConfig.length)
    .setFontWeight('bold')
    .setBackground('#2A6F68')
    .setFontColor('#FFFFFF');
  sheetConfig.setFrozenRows(1);

  // Isi nilai default Config hanya jika belum ada datanya
  if (sheetConfig.getLastRow() < 2) {
    var defaultConfig = [
      [
        'DASHBOARD_TOKEN',
        'GANTI_TOKEN_RAHASIA_PENELITI',
        'Wajib diganti dengan token rahasia unik peneliti sebelum dashboard digunakan'
      ],
      [
        'REVERSE_ITEMS',
        '9,10',
        'Nomor butir pernyataan reverse-scored (1-based, dipisah koma)'
      ],
      ['BATAS_RENDAH_MAX', '2.33', 'Batas atas kategori Rendah (1.00 - 2.33)'],
      ['BATAS_SEDANG_MAX', '3.66', 'Batas atas kategori Sedang (2.34 - 3.66)'],
      ['BATAS_TINGGI_MAX', '5.00', 'Batas atas kategori Tinggi (3.67 - 5.00)'],
      ['JUMLAH_ITEM', '12', 'Jumlah pernyataan skala Likert'],
      ['USIA_MIN', '10', 'Batas bawah usia responden yang valid'],
      ['USIA_MAX', '21', 'Batas atas usia responden yang valid']
    ];
    sheetConfig.getRange(2, 1, defaultConfig.length, 3).setValues(defaultConfig);
  }
  sheetConfig.setColumnWidth(1, 180);
  sheetConfig.setColumnWidth(2, 260);
  sheetConfig.setColumnWidth(3, 420);

  // 3. Setup sheet Log
  var sheetLog = ss.getSheetByName(NAMA_SHEET_LOG);
  if (!sheetLog) {
    sheetLog = ss.insertSheet(NAMA_SHEET_LOG);
  }

  var headerLog = ['Timestamp', 'Level', 'Konteks', 'Pesan', 'Detail'];
  sheetLog.getRange(1, 1, 1, headerLog.length).setValues([headerLog]);
  sheetLog
    .getRange(1, 1, 1, headerLog.length)
    .setFontWeight('bold')
    .setBackground('#334E68')
    .setFontColor('#FFFFFF');
  sheetLog.setFrozenRows(1);
  sheetLog.setColumnWidth(1, 160);
  sheetLog.setColumnWidth(4, 320);
  sheetLog.setColumnWidth(5, 360);

  tulisLog_(ss, 'INFO', 'setupSheets', 'Inisialisasi sheet selesai.', '');
}

/**
 * Validasi payload kuesioner di sisi server sebagai penjaga akhir.
 * @param {Object} data
 * @param {Object} config
 * @returns {{valid: boolean, message: string, normalized: Object}}
 */
function validasiPayload_(data, config) {
  if (!data || typeof data !== 'object') {
    return { valid: false, message: 'Format data tidak valid.' };
  }

  if (data.consent !== true) {
    return { valid: false, message: 'Persetujuan (informed consent) wajib dicentang.' };
  }

  var usiaMin = Number(config.USIA_MIN || 10);
  var usiaMax = Number(config.USIA_MAX || 21);
  var usia = Number(data.usia);
  if (!Number.isInteger(usia) || usia < usiaMin || usia > usiaMax) {
    return {
      valid: false,
      message: 'Usia harus berupa bilangan bulat antara ' + usiaMin + ' sampai ' + usiaMax + ' tahun.'
    };
  }

  var fieldTeksWajib = [
    'jenisKelamin',
    'jenjang',
    'frekuensi',
    'durasi',
    'waktuPenggunaan',
    'tujuanUtama'
  ];

  for (var i = 0; i < fieldTeksWajib.length; i++) {
    var key = fieldTeksWajib[i];
    if (!data[key] || typeof data[key] !== 'string' || !data[key].trim()) {
      return { valid: false, message: 'Field wajib belum diisi: ' + key };
    }
  }

  // Topik komunikasi bisa dikirim sebagai array atau string dipisah koma
  var topikStr = '';
  if (Array.isArray(data.topikKomunikasi)) {
    var topikBersih = [];
    for (var t = 0; t < data.topikKomunikasi.length; t++) {
      var itemTopik = String(data.topikKomunikasi[t] || '').trim();
      if (itemTopik) topikBersih.push(itemTopik);
    }
    if (topikBersih.length === 0) {
      return { valid: false, message: 'Pilih minimal satu topik komunikasi.' };
    }
    topikStr = topikBersih.join(', ');
  } else if (typeof data.topikKomunikasi === 'string' && data.topikKomunikasi.trim()) {
    topikStr = data.topikKomunikasi.trim();
  } else {
    return { valid: false, message: 'Topik komunikasi wajib dipilih.' };
  }

  var kepercayaan = Number(data.kepercayaanAI);
  if (!Number.isInteger(kepercayaan) || kepercayaan < 1 || kepercayaan > 5) {
    return { valid: false, message: 'Tingkat kepercayaan terhadap AI harus bilangan bulat 1-5.' };
  }

  var jumlahItem = Number(config.JUMLAH_ITEM || 12);
  if (!Array.isArray(data.jawabanSkala) || data.jawabanSkala.length !== jumlahItem) {
    return {
      valid: false,
      message: 'Jawaban skala harus berjumlah tepat ' + jumlahItem + ' butir.'
    };
  }

  var qBersih = [];
  for (var j = 0; j < jumlahItem; j++) {
    var nilai = Number(data.jawabanSkala[j]);
    if (!Number.isInteger(nilai) || nilai < 1 || nilai > 5) {
      return {
        valid: false,
        message: 'Nilai Likert pada butir Q' + (j + 1) + ' harus bilangan bulat 1-5.'
      };
    }
    qBersih.push(nilai);
  }

  var fingerprint = String(data.fingerprint || '').trim();
  if (!fingerprint || fingerprint.length < 16 || fingerprint.length > 128) {
    return { valid: false, message: 'Identifikasi sesi perangkat tidak valid.' };
  }

  return {
    valid: true,
    normalized: {
      usia: usia,
      jenisKelamin: data.jenisKelamin.trim(),
      jenjang: data.jenjang.trim(),
      frekuensi: data.frekuensi.trim(),
      durasi: data.durasi.trim(),
      waktuPenggunaan: data.waktuPenggunaan.trim(),
      tujuanUtama: data.tujuanUtama.trim(),
      topikKomunikasi: topikStr,
      kepercayaanAI: kepercayaan,
      jawabanSkala: qBersih,
      fingerprint: fingerprint
    }
  };
}

/**
 * Memeriksa apakah fingerprint sudah ada di sheet Responses.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @param {string} fingerprint
 * @returns {boolean}
 */
function cekDuplikatFingerprint_(sheet, fingerprint) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  // Kolom ke-26 adalah kolom Fingerprint
  var fingerprints = sheet.getRange(2, 26, lastRow - 1, 1).getValues();
  for (var i = 0; i < fingerprints.length; i++) {
    if (String(fingerprints[i][0] || '').trim() === fingerprint) {
      return true;
    }
  }
  return false;
}

/**
 * Menghasilkan ID anonim berurutan dengan format R001, R002, dst.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @returns {string}
 */
function buatIdResponden_(sheet) {
  var lastRow = sheet.getLastRow();
  var maxNomor = 0;

  if (lastRow >= 2) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      var idStr = String(ids[i][0] || '').trim();
      var match = idStr.match(/^R(\d+)$/i);
      if (match) {
        var num = parseInt(match[1], 10);
        if (num > maxNomor) {
          maxNomor = num;
        }
      }
    }
  }

  var berikutnya = maxNomor + 1;
  var padded = String(berikutnya);
  while (padded.length < 3) {
    padded = '0' + padded;
  }
  return 'R' + padded;
}

/**
 * Endpoint HTTP GET untuk mengecek status Web App atau mengambil data statistik dashboard.
 * Parameter: ?action=stats&token=...
 * Fingerprint TIDAK pernah dikembalikan ke dashboard demi privasi responden.
 * @param {GoogleAppsScript.Events.DoGet} e
 */
function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  try {
    var params = (e && e.parameter) || {};
    var action = String(params.action || '').trim();

    if (!action) {
      return buatJsonOutput_({
        ok: true,
        status: 'aktif',
        pesan: 'Layanan Web App Kuesioner AI Remaja aktif.'
      });
    }

    if (action !== 'stats') {
      return buatJsonOutput_({
        ok: false,
        error: 'Aksi tidak dikenali.'
      });
    }

    var token = String(params.token || '');
    if (!verifikasiToken(token)) {
      tulisLog_(ss, 'WARN', 'doGet', 'Percobaan akses dashboard dengan token tidak valid.', '');
      return buatJsonOutput_({
        ok: false,
        unauthorized: true,
        error: 'Token peneliti salah atau DASHBOARD_TOKEN di sheet Config belum diganti dari nilai default.'
      });
    }

    var sheet = ss.getSheetByName(NAMA_SHEET_RESPONSES);
    if (!sheet) {
      return buatJsonOutput_({
        ok: false,
        error: 'Sheet Responses belum tersedia. Jalankan setupSheets() terlebih dahulu.'
      });
    }

    var lastRow = sheet.getLastRow();
    var records = [];

    if (lastRow >= 2) {
      // Baca kolom 1..27 lalu keluarkan tanpa kolom 26 (Fingerprint)
      var values = sheet.getRange(2, 1, lastRow - 1, 27).getValues();
      for (var i = 0; i < values.length; i++) {
        var row = values[i];
        var idResp = String(row[0] || '').trim();
        if (!idResp) continue;

        var ts = row[1] instanceof Date ? row[1].toISOString() : String(row[1] || '');
        var qList = [];
        for (var qIdx = 11; qIdx <= 22; qIdx++) {
          qList.push(Number(row[qIdx]) || 0);
        }

        records.push({
          id: idResp,
          timestamp: ts,
          usia: Number(row[2]) || 0,
          jenisKelamin: String(row[3] || ''),
          jenjang: String(row[4] || ''),
          frekuensi: String(row[5] || ''),
          durasi: String(row[6] || ''),
          waktuPenggunaan: String(row[7] || ''),
          tujuanUtama: String(row[8] || ''),
          topikKomunikasi: String(row[9] || ''),
          kepercayaanAI: Number(row[10]) || 0,
          q: qList,
          skor: Number(row[23]) || 0,
          kategori: String(row[24] || ''),
          tipe: String(row[26] || 'responden')
        });
      }
    }

    return buatJsonOutput_({
      ok: true,
      generatedAt: new Date().toISOString(),
      total: records.length,
      data: records
    });
  } catch (err) {
    tulisLog_(ss, 'ERROR', 'doGet', 'Gagal mengambil data statistik dashboard.', err.stack || err.message);
    return buatJsonOutput_({
      ok: false,
      error: 'Terjadi gangguan pada server saat memuat data dashboard.'
    });
  }
}

/**
 * Endpoint HTTP POST untuk menyimpan respons kuesioner secara aman.
 * Menerima body JSON yang dikirim dengan Content-Type text/plain;charset=utf-8.
 * @param {GoogleAppsScript.Events.DoPost} e
 */
function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getScriptLock();

  try {
    // Mencegah tabrakan penulisan saat banyak responden submit bersamaan
    lock.waitLock(10000);
  } catch (lockErr) {
    tulisLog_(ss, 'WARN', 'doPost', 'Gagal memperoleh ScriptLock.', lockErr.message);
    return buatJsonOutput_({
      ok: false,
      error: 'Server sedang sibuk menerima banyak kiriman. Silakan coba beberapa detik lagi.'
    });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buatJsonOutput_({
        ok: false,
        error: 'Data kiriman kosong.'
      });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      tulisLog_(ss, 'WARN', 'doPost', 'Payload bukan JSON valid.', parseErr.message);
      return buatJsonOutput_({
        ok: false,
        error: 'Format data tidak dapat dibaca.'
      });
    }

    var sheet = ss.getSheetByName(NAMA_SHEET_RESPONSES);
    if (!sheet) {
      tulisLog_(ss, 'ERROR', 'doPost', 'Sheet Responses belum tersedia.', '');
      return buatJsonOutput_({
        ok: false,
        error: 'Penyimpanan penelitian belum siap. Hubungi peneliti.'
      });
    }

    var config = bacaConfigSheet_(ss);
    var hasilValidasi = validasiPayload_(payload, config);
    if (!hasilValidasi.valid) {
      return buatJsonOutput_({
        ok: false,
        error: hasilValidasi.message
      });
    }

    var d = hasilValidasi.normalized;

    // Cek anti-duplikasi sederhana via fingerprint SHA-256
    if (cekDuplikatFingerprint_(sheet, d.fingerprint)) {
      return buatJsonOutput_({
        ok: false,
        duplicate: true,
        error: 'Perangkat ini sudah pernah mengirimkan jawaban sebelumnya. Terima kasih atas partisipasinya!'
      });
    }

    // Hitung skor dan kategori sepenuhnya di server
    var skor = hitungSkor(d.jawabanSkala, config);
    var kategori = tentukanKategori(skor, config);
    var idResponden = buatIdResponden_(sheet);
    var timestamp = new Date();

    var barisBaru = [
      idResponden,
      timestamp,
      d.usia,
      d.jenisKelamin,
      d.jenjang,
      d.frekuensi,
      d.durasi,
      d.waktuPenggunaan,
      d.tujuanUtama,
      d.topikKomunikasi,
      d.kepercayaanAI,
      d.jawabanSkala[0],
      d.jawabanSkala[1],
      d.jawabanSkala[2],
      d.jawabanSkala[3],
      d.jawabanSkala[4],
      d.jawabanSkala[5],
      d.jawabanSkala[6],
      d.jawabanSkala[7],
      d.jawabanSkala[8],
      d.jawabanSkala[9],
      d.jawabanSkala[10],
      d.jawabanSkala[11],
      skor,
      kategori,
      d.fingerprint,
      'responden'
    ];

    sheet.appendRow(barisBaru);

    return buatJsonOutput_({
      ok: true,
      id: idResponden,
      skor: skor,
      kategori: kategori
    });
  } catch (err) {
    tulisLog_(ss, 'ERROR', 'doPost', 'Kesalahan tak terduga saat memproses kiriman.', err.stack || err.message);
    return buatJsonOutput_({
      ok: false,
      error: 'Terjadi gangguan pada server saat menyimpan jawaban. Silakan coba lagi.'
    });
  } finally {
    lock.releaseLock();
  }
}


/**
 * Mengisi sejumlah baris data dummy realistis (default 40 baris) bertanda 'dummy'
 * agar dashboard dan grafik dapat diuji sebelum penyebaran resmi.
 * Jalankan dari editor Apps Script sebelum penyebaran, lalu hapus dengan clearDummyData().
 * @param {number=} n Jumlah baris dummy (default 40)
 */
function seedDummyData(n) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(NAMA_SHEET_RESPONSES);
  if (!sheet) {
    throw new Error('Sheet Responses belum ada. Jalankan setupSheets() terlebih dahulu.');
  }

  var jumlah = typeof n === 'number' && n > 0 ? Math.floor(n) : 40;
  var config = bacaConfigSheet_(ss);

  var opsiJK = ['Laki-laki', 'Perempuan', 'Memilih tidak menyebutkan'];
  var bobotJK = [0.42, 0.53, 0.05];
  var opsiFrekuensi = ['Jarang', 'Seminggu sekali', 'Beberapa kali seminggu', 'Setiap hari'];
  var opsiDurasi = ['< 1 jam', '1–2 jam', '2–4 jam', '> 4 jam'];
  var opsiWaktu = ['Pagi', 'Siang', 'Sore', 'Malam', 'Larut malam'];
  var opsiTujuan = [
    'Tugas sekolah / belajar',
    'Hiburan',
    'Mencari informasi',
    'Curhat atau dukungan emosional',
    'Lainnya'
  ];
  var opsiTopik = [
    'Pelajaran',
    'Hobi',
    'Masalah pribadi',
    'Hubungan / pertemanan',
    'Keluarga',
    'Kesehatan mental',
    'Karier',
    'Lainnya'
  ];

  function pilihAcak_(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pilihBerbobot_(arr, bobot) {
    var r = Math.random();
    var acc = 0;
    for (var i = 0; i < arr.length; i++) {
      acc += bobot[i];
      if (r <= acc) return arr[i];
    }
    return arr[arr.length - 1];
  }

  function clampInt_(val, min, max) {
    return Math.max(min, Math.min(max, Math.round(val)));
  }

  var barisBaru = [];
  var sekarang = new Date().getTime();

  for (var i = 1; i <= jumlah; i++) {
    var usia = 12 + Math.floor(Math.random() * 10); // 12 - 21 tahun
    var jenjang =
      usia <= 14
        ? 'SMP / Sederajat'
        : usia <= 17
        ? 'SMA / SMK / Sederajat'
        : Math.random() < 0.85
        ? 'Perguruan Tinggi'
        : 'Lainnya';

    var jk = pilihBerbobot_(opsiJK, bobotJK);
    var freqIdx = Math.floor(Math.random() * opsiFrekuensi.length); // 0..3
    var frekuensi = opsiFrekuensi[freqIdx];

    // Durasi & waktu berkorelasi wajar dengan frekuensi
    var durasiIdx = clampInt_(freqIdx + (Math.random() < 0.4 ? -1 : Math.random() < 0.4 ? 1 : 0), 0, 3);
    var durasi = opsiDurasi[durasiIdx];
    var waktu = freqIdx >= 2 && Math.random() < 0.65 ? (Math.random() < 0.55 ? 'Malam' : 'Larut malam') : pilihAcak_(opsiWaktu);

    // Tujuan lebih sering tugas/informasi, namun ada proporsi curhat pada frekuensi tinggi
    var tujuan;
    if (freqIdx >= 2 && Math.random() < 0.35) {
      tujuan = 'Curhat atau dukungan emosional';
    } else {
      tujuan = pilihBerbobot_(opsiTujuan, [0.42, 0.18, 0.22, 0.12, 0.06]);
    }

    // Pilih 1-3 topik komunikasi
    var jumlahTopik = 1 + Math.floor(Math.random() * 3);
    var topikTerpilih = [];
    if (tujuan === 'Curhat atau dukungan emosional') {
      topikTerpilih.push(Math.random() < 0.6 ? 'Masalah pribadi' : 'Kesehatan mental');
    } else if (tujuan === 'Tugas sekolah / belajar') {
      topikTerpilih.push('Pelajaran');
    }
    while (topikTerpilih.length < jumlahTopik) {
      var kandidat = pilihAcak_(opsiTopik);
      if (topikTerpilih.indexOf(kandidat) === -1) {
        topikTerpilih.push(kandidat);
      }
    }

    // Tingkat kecenderungan ketergantungan laten (1.4 - 4.4) mengikuti frekuensi & tujuan
    var basisSkor = 1.6 + freqIdx * 0.65 + (tujuan === 'Curhat atau dukungan emosional' ? 0.75 : 0) + (Math.random() - 0.5) * 1.1;
    var kepercayaanAI = clampInt_(basisSkor + (Math.random() - 0.5) * 1.2, 1, 5);

    var q = [];
    var reverseItems = config.REVERSE_ITEMS || [9, 10];
    for (var qNum = 1; qNum <= 12; qNum++) {
      var rawTendency = basisSkor + (Math.random() - 0.5) * 1.6;
      var val;
      if (reverseItems.indexOf(qNum) !== -1) {
        // Item reverse: skor ketergantungan tinggi -> jawaban asli rendah
        val = clampInt_(6 - rawTendency, 1, 5);
      } else {
        val = clampInt_(rawTendency, 1, 5);
      }
      q.push(val);
    }

    var skor = hitungSkor(q, config);
    var kategori = tentukanKategori(skor, config);

    var numStr = String(i);
    while (numStr.length < 3) numStr = '0' + numStr;
    var idDummy = 'DUMMY-' + numStr;
    var tsDummy = new Date(sekarang - (jumlah - i) * 3600 * 1000 * 4);

    barisBaru.push([
      idDummy,
      tsDummy,
      usia,
      jk,
      jenjang,
      frekuensi,
      durasi,
      waktu,
      tujuan,
      topikTerpilih.join(', '),
      kepercayaanAI,
      q[0],
      q[1],
      q[2],
      q[3],
      q[4],
      q[5],
      q[6],
      q[7],
      q[8],
      q[9],
      q[10],
      q[11],
      skor,
      kategori,
      'dummy-fp-' + numStr,
      'dummy'
    ]);
  }

  var startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, barisBaru.length, 27).setValues(barisBaru);
  tulisLog_(ss, 'INFO', 'seedDummyData', 'Menambahkan ' + jumlah + ' baris data dummy.', '');
}

/**
 * Menghapus HANYA baris yang bertanda dummy (Tipe = 'dummy' atau ID diawali 'DUMMY-').
 * Data responden asli (R001, R002, dst.) tetap aman dan tidak tersentuh.
 */
function clearDummyData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(NAMA_SHEET_RESPONSES);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var values = sheet.getRange(2, 1, lastRow - 1, 27).getValues();
  var terhapus = 0;

  // Iterasi dari bawah ke atas agar indeks baris tidak bergeser saat deleteRow
  for (var i = values.length - 1; i >= 0; i--) {
    var idStr = String(values[i][0] || '').trim();
    var tipeStr = String(values[i][26] || '').trim().toLowerCase();
    if (tipeStr === 'dummy' || idStr.indexOf('DUMMY-') === 0) {
      sheet.deleteRow(i + 2);
      terhapus++;
    }
  }

  tulisLog_(ss, 'INFO', 'clearDummyData', 'Menghapus ' + terhapus + ' baris data dummy.', '');
}
