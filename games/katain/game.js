(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KatainGame = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var VALIDASI_KAMUS = false;
  var HARI_PERTAMA = "2026-12-19";
  var PANJANG_KATA = 5;
  var MAKS_TEBAKAN = 6;
  var WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  var DAY_MS = 24 * 60 * 60 * 1000;

  var PRIORITAS_STATUS = {
    tidak: 1,
    ada: 2,
    benar: 3
  };

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function getKunciHariWIB(date) {
    var d = date === undefined ? new Date() : (date instanceof Date ? date : new Date(date));
    var wib = new Date(d.getTime() + WIB_OFFSET_MS);
    return (
      wib.getUTCFullYear() +
      "-" +
      pad2(wib.getUTCMonth() + 1) +
      "-" +
      pad2(wib.getUTCDate())
    );
  }

  function getMsMenujuBesokWIB(date) {
    var d = date === undefined ? new Date() : (date instanceof Date ? date : new Date(date));
    var wibMs = d.getTime() + WIB_OFFSET_MS;
    var sisaHariIni = ((wibMs % DAY_MS) + DAY_MS) % DAY_MS;
    var sisa = DAY_MS - sisaHariIni;
    return sisa > 0 ? sisa : DAY_MS;
  }

  function parseKunciUTC(kunci) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(kunci || ""));
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function hitungSelisihHari(kunciA, kunciB) {
    var a = parseKunciUTC(kunciA);
    var b = parseKunciUTC(kunciB);
    if (!isFinite(a) || !isFinite(b)) return 0;
    return Math.round((b - a) / DAY_MS);
  }

  function getNomorHari(kunciHari, hariPertama) {
    return hitungSelisihHari(hariPertama || HARI_PERTAMA, kunciHari) + 1;
  }

  function getKataHarian(kunciHari, daftarKata, hariPertama) {
    if (!Array.isArray(daftarKata) || daftarKata.length === 0) {
      throw new Error("Daftar kata kosong.");
    }
    var nomorHari = getNomorHari(kunciHari, hariPertama);
    var len = daftarKata.length;
    var idx = ((nomorHari - 1) % len + len) % len;
    return {
      nomorHari: nomorHari,
      kata: String(daftarKata[idx]).toUpperCase()
    };
  }

  // Penilaian dua tahap agar huruf ganda tidak kelebihan ditandai kuning.
  function nilaiTebakan(tebakan, jawaban) {
    var t = String(tebakan || "").toUpperCase();
    var j = String(jawaban || "").toUpperCase();
    if (t.length !== j.length) {
      throw new Error("Panjang tebakan dan jawaban harus sama.");
    }
    var n = j.length;
    var hasil = new Array(n);
    var sisaHuruf = Object.create(null);

    for (var i = 0; i < n; i++) {
      if (t[i] === j[i]) {
        hasil[i] = "benar";
      } else {
        hasil[i] = "tidak";
        sisaHuruf[j[i]] = (sisaHuruf[j[i]] || 0) + 1;
      }
    }

    for (var k = 0; k < n; k++) {
      if (hasil[k] === "benar") continue;
      var ch = t[k];
      if (sisaHuruf[ch] > 0) {
        hasil[k] = "ada";
        sisaHuruf[ch] -= 1;
      }
    }

    return hasil;
  }

  function gabungStatusKeyboard(daftarTebakan, daftarPenilaian) {
    var status = Object.create(null);
    for (var r = 0; r < daftarTebakan.length; r++) {
      var kata = daftarTebakan[r];
      var nilai = daftarPenilaian[r];
      if (!kata || !nilai) continue;
      for (var c = 0; c < kata.length; c++) {
        var huruf = kata[c];
        var st = nilai[c];
        if (!status[huruf] || PRIORITAS_STATUS[st] > PRIORITAS_STATUS[status[huruf]]) {
          status[huruf] = st;
        }
      }
    }
    return status;
  }

  function buatStatistikAwal() {
    return {
      main: 0,
      menang: 0,
      streak: 0,
      streakTerbaik: 0,
      sebaran: [0, 0, 0, 0, 0, 0],
      hariTerakhirMain: null,
      hariTerakhirMenang: null
    };
  }

  function cekStreakAktif(stats, kunciHariSekarang) {
    if (!stats || !stats.streak || !stats.hariTerakhirMenang) return 0;
    var selisih = hitungSelisihHari(stats.hariTerakhirMenang, kunciHariSekarang);
    return selisih === 0 || selisih === 1 ? stats.streak : 0;
  }

  function perbaruiStatistik(statsInput, hasil) {
    var s = statsInput
      ? {
          main: statsInput.main || 0,
          menang: statsInput.menang || 0,
          streak: statsInput.streak || 0,
          streakTerbaik: statsInput.streakTerbaik || 0,
          sebaran: Array.isArray(statsInput.sebaran) && statsInput.sebaran.length === MAKS_TEBAKAN
            ? statsInput.sebaran.slice()
            : [0, 0, 0, 0, 0, 0],
          hariTerakhirMain: statsInput.hariTerakhirMain || null,
          hariTerakhirMenang: statsInput.hariTerakhirMenang || null
        }
      : buatStatistikAwal();

    var kunciHari = hasil.kunciHari;
    if (s.hariTerakhirMain === kunciHari) {
      return s;
    }

    s.main += 1;
    s.hariTerakhirMain = kunciHari;

    if (hasil.menang) {
      s.menang += 1;
      var lanjut =
        s.hariTerakhirMenang !== null &&
        hitungSelisihHari(s.hariTerakhirMenang, kunciHari) === 1;
      s.streak = lanjut ? s.streak + 1 : 1;
      if (s.streak > s.streakTerbaik) {
        s.streakTerbaik = s.streak;
      }
      s.hariTerakhirMenang = kunciHari;
      var idx = Number(hasil.jumlahTebakan) - 1;
      if (idx >= 0 && idx < MAKS_TEBAKAN) {
        s.sebaran[idx] += 1;
      }
    } else {
      s.streak = 0;
    }

    return s;
  }

  function formatTeksBagikan(opsi) {
    var skor = opsi.menang ? opsi.jumlahTebakan + "/" + MAKS_TEBAKAN : "X/" + MAKS_TEBAKAN;
    var baris = ["Katain #" + opsi.nomorHari + " " + skor, ""];
    var peta = {
      benar: "🟩",
      ada: "🟨",
      tidak: "⬛"
    };
    for (var r = 0; r < opsi.penilaian.length; r++) {
      var row = opsi.penilaian[r];
      var str = "";
      for (var c = 0; c < row.length; c++) {
        str += peta[row[c]] || "⬛";
      }
      baris.push(str);
    }
    if (opsi.siteUrl) {
      baris.push("");
      baris.push(opsi.siteUrl);
    }
    return baris.join("\n");
  }

  return {
    VALIDASI_KAMUS: VALIDASI_KAMUS,
    HARI_PERTAMA: HARI_PERTAMA,
    PANJANG_KATA: PANJANG_KATA,
    MAKS_TEBAKAN: MAKS_TEBAKAN,
    getKunciHariWIB: getKunciHariWIB,
    getMsMenujuBesokWIB: getMsMenujuBesokWIB,
    hitungSelisihHari: hitungSelisihHari,
    getNomorHari: getNomorHari,
    getKataHarian: getKataHarian,
    nilaiTebakan: nilaiTebakan,
    gabungStatusKeyboard: gabungStatusKeyboard,
    buatStatistikAwal: buatStatistikAwal,
    cekStreakAktif: cekStreakAktif,
    perbaruiStatistik: perbaruiStatistik,
    formatTeksBagikan: formatTeksBagikan
  };
});
