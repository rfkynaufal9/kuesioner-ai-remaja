/**
 * Scoring.gs
 * Perhitungan skor skala ketergantungan emosional (12 butir Likert 1-5)
 * dan penentuan kategori dilakukan sepenuhnya di server.
 */

/**
 * Mengambil peta konfigurasi dari sheet "Config".
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @returns {Object} Objek key-value konfigurasi
 */
function bacaConfigSheet_(ss) {
  var sheet = ss.getSheetByName('Config');
  var config = {
    REVERSE_ITEMS: [9, 10],
    BATAS_RENDAH_MAX: 2.33,
    BATAS_SEDANG_MAX: 3.66,
    BATAS_TINGGI_MAX: 5.0,
    JUMLAH_ITEM: 12,
    USIA_MIN: 10,
    USIA_MAX: 21
  };

  if (!sheet) {
    return config;
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return config;
  }

  var rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0] || '').trim();
    var rawVal = rows[i][1];
    if (!key) continue;

    if (key === 'REVERSE_ITEMS') {
      // Parse daftar nomor item 1-based, misal "9,10"
      var parts = String(rawVal || '').split(',');
      var parsed = [];
      for (var j = 0; j < parts.length; j++) {
        var num = parseInt(parts[j].trim(), 10);
        if (!isNaN(num) && num >= 1) {
          parsed.push(num);
        }
      }
      if (parsed.length > 0) {
        config.REVERSE_ITEMS = parsed;
      }
    } else if (
      key === 'BATAS_RENDAH_MAX' ||
      key === 'BATAS_SEDANG_MAX' ||
      key === 'BATAS_TINGGI_MAX'
    ) {
      var floatVal = parseFloat(String(rawVal).replace(',', '.'));
      if (!isNaN(floatVal)) {
        config[key] = floatVal;
      }
    } else if (key === 'JUMLAH_ITEM' || key === 'USIA_MIN' || key === 'USIA_MAX') {
      var intVal = parseInt(rawVal, 10);
      if (!isNaN(intVal)) {
        config[key] = intVal;
      }
    } else {
      config[key] = String(rawVal || '').trim();
    }
  }

  return config;
}

/**
 * Menghitung rata-rata skor ketergantungan emosional (1.00 - 5.00)
 * dengan membalik skor item reverse (6 - jawaban).
 *
 * @param {number[]} q Array berisi 12 bilangan bulat 1-5
 * @param {Object=} configOpsional Konfigurasi dari sheet Config
 * @returns {number} Skor rata-rata dibulatkan 2 angka di belakang koma
 */
function hitungSkor(q, configOpsional) {
  var config = configOpsional;
  if (!config) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    config = bacaConfigSheet_(ss);
  }

  var reverseItems = config.REVERSE_ITEMS || [9, 10];
  var total = 0;

  for (var i = 0; i < q.length; i++) {
    var nomorItem = i + 1;
    var nilai = Number(q[i]);
    // Jika termasuk item reverse [R], balik skor dengan rumus 6 - jawaban
    if (reverseItems.indexOf(nomorItem) !== -1) {
      nilai = 6 - nilai;
    }
    total += nilai;
  }

  var rataRata = total / q.length;
  return Math.round(rataRata * 100) / 100;
}

/**
 * Menentukan kategori ketergantungan emosional berdasarkan skor.
 * Rentang default: Rendah (1.00-2.33), Sedang (2.34-3.66), Tinggi (3.67-5.00).
 *
 * @param {number} skor
 * @param {Object=} configOpsional
 * @returns {string} 'Rendah' | 'Sedang' | 'Tinggi'
 */
function tentukanKategori(skor, configOpsional) {
  var config = configOpsional;
  if (!config) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    config = bacaConfigSheet_(ss);
  }

  var batasRendah = Number(config.BATAS_RENDAH_MAX || 2.33);
  var batasSedang = Number(config.BATAS_SEDANG_MAX || 3.66);

  if (skor <= batasRendah) {
    return 'Rendah';
  }
  if (skor <= batasSedang) {
    return 'Sedang';
  }
  return 'Tinggi';
}
