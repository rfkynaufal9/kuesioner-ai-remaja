/**
 * Auth.gs
 * Verifikasi token peneliti terhadap nilai yang tersimpan di sheet "Config".
 * Token tidak pernah disimpan di kode frontend.
 */

/**
 * Membandingkan dua string dalam waktu konstan untuk mencegah timing attack sederhana.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function bandingkanAman_(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  if (!strA || !strB) {
    return false;
  }

  var maxLen = Math.max(strA.length, strB.length);
  var diff = strA.length ^ strB.length;

  for (var i = 0; i < maxLen; i++) {
    var charA = i < strA.length ? strA.charCodeAt(i) : 0;
    var charB = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= charA ^ charB;
  }

  return diff === 0;
}

/**
 * Memverifikasi apakah token peneliti valid terhadap DASHBOARD_TOKEN di sheet Config.
 * @param {string} token
 * @returns {boolean}
 */
function verifikasiToken(token) {
  if (!token || typeof token !== 'string') {
    return false;
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var config = bacaConfigSheet_(ss);
  var tokenTersimpan = String(config.DASHBOARD_TOKEN || '').trim();

  // Tolak jika token masih kosong atau belum diganti dari placeholder awal
  if (!tokenTersimpan || tokenTersimpan === 'GANTI_TOKEN_RAHASIA_PENELITI') {
    return false;
  }

  return bandingkanAman_(token.trim(), tokenTersimpan);
}
