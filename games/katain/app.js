const SITE_URL = "gabutin.pages.dev";

(function () {
  "use strict";

  var Game = window.KatainGame;
  var Words = window.KatainWords;
  var Claim = window.KatainClaim;

  var STORAGE_STATE_KEY = "gabutin-katain-state-v1";
  var STORAGE_STATS_KEY = "gabutin-katain-stats-v1";

  var KB_ROWS = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "HAPUS"]
  ];

  var LABEL_STATUS = {
    benar: "benar",
    ada: "ada tapi salah posisi",
    tidak: "tidak ada"
  };

  var memStorage = Object.create(null);

  function bacaSimpanan(key) {
    try {
      var raw = window.localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw);
    } catch (_) {
      // Fallback ke memori saat localStorage diblokir.
    }
    return key in memStorage ? memStorage[key] : null;
  }

  function tulisSimpanan(key, val) {
    memStorage[key] = val;
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {
      // Tetap berjalan di memori sesi.
    }
  }

  var els = {
    title: document.getElementById("game-title"),
    toast: document.getElementById("status-toast"),
    board: document.getElementById("board"),
    keyboard: document.getElementById("keyboard"),
    btnHelp: document.getElementById("btn-help"),
    btnStats: document.getElementById("btn-stats"),
    modalHelp: document.getElementById("modal-help"),
    btnCloseHelp: document.getElementById("btn-close-help"),
    btnOkHelp: document.getElementById("btn-ok-help"),
    modalResult: document.getElementById("modal-result"),
    btnCloseResult: document.getElementById("btn-close-result"),
    resultHeading: document.getElementById("result-heading"),
    resultSub: document.getElementById("result-sub"),
    claimBox: document.getElementById("claim-box"),
    claimBadge: document.getElementById("claim-badge"),
    claimText: document.getElementById("claim-text"),
    btnRetryClaim: document.getElementById("btn-retry-claim"),
    statMain: document.getElementById("stat-main"),
    statWin: document.getElementById("stat-win"),
    statStreak: document.getElementById("stat-streak"),
    statBest: document.getElementById("stat-best"),
    distBars: document.getElementById("dist-bars"),
    countdown: document.getElementById("countdown-text"),
    shareActions: document.getElementById("share-actions"),
    btnSaveCard: document.getElementById("btn-save-card"),
    btnCopy: document.getElementById("btn-copy"),
    btnShare: document.getElementById("btn-share"),
    shareFeedback: document.getElementById("share-feedback")
  };

  var tiles = [];
  var rowEls = [];
  var keyEls = Object.create(null);
  var toastTimer = null;
  var revealTimers = [];
  var countdownTimer = null;
  var lastFocused = null;
  var sedangAnimasi = false;
  var sedangKlaim = false;

  // Kunci hari awal dikunci untuk sesi ini agar ganti hari di tengah permainan tetap tercatat ke hari awal.
  var hariSesi = Game.getKunciHariWIB();
  var infoHarian = Game.getKataHarian(hariSesi, Words);

  var state = muatState();
  var stats = muatStats();

  function muatState() {
    var saved = bacaSimpanan(STORAGE_STATE_KEY);
    if (
      saved &&
      saved.kunciHari === hariSesi &&
      Array.isArray(saved.tebakan) &&
      Array.isArray(saved.penilaian)
    ) {
      return {
        kunciHari: saved.kunciHari,
        tebakan: saved.tebakan.slice(0, Game.MAKS_TEBAKAN),
        penilaian: saved.penilaian.slice(0, Game.MAKS_TEBAKAN),
        status: saved.status === "menang" || saved.status === "kalah" ? saved.status : "bermain",
        urutan: typeof saved.urutan === "number" && saved.urutan >= 1 ? saved.urutan : null,
        draft: ""
      };
    }
    return {
      kunciHari: hariSesi,
      tebakan: [],
      penilaian: [],
      status: "bermain",
      urutan: null,
      draft: ""
    };
  }

  function simpanState() {
    tulisSimpanan(STORAGE_STATE_KEY, {
      kunciHari: state.kunciHari,
      tebakan: state.tebakan,
      penilaian: state.penilaian,
      status: state.status,
      urutan: state.urutan
    });
  }

  function muatStats() {
    var saved = bacaSimpanan(STORAGE_STATS_KEY);
    if (!saved || typeof saved !== "object") {
      return Game.buatStatistikAwal();
    }
    return saved;
  }

  function simpanStats() {
    tulisSimpanan(STORAGE_STATS_KEY, stats);
  }

  function tampilkanPesan(teks, durasiMs) {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    els.toast.textContent = teks;
    els.toast.classList.add("is-visible");
    if (durasiMs !== 0) {
      toastTimer = setTimeout(function () {
        els.toast.classList.remove("is-visible");
        toastTimer = null;
      }, durasiMs || 2200);
    }
  }

  function bangunPapan() {
    els.board.innerHTML = "";
    tiles = [];
    rowEls = [];
    for (var r = 0; r < Game.MAKS_TEBAKAN; r++) {
      var row = document.createElement("div");
      row.className = "board-row";
      row.setAttribute("role", "row");
      var rowTiles = [];
      for (var c = 0; c < Game.PANJANG_KATA; c++) {
        var tile = document.createElement("div");
        tile.className = "tile";
        tile.setAttribute("role", "gridcell");
        tile.setAttribute("aria-label", "Baris " + (r + 1) + ", kotak " + (c + 1) + ", kosong");
        row.appendChild(tile);
        rowTiles.push(tile);
      }
      els.board.appendChild(row);
      rowEls.push(row);
      tiles.push(rowTiles);
    }
  }

  function bangunKeyboard() {
    els.keyboard.innerHTML = "";
    keyEls = Object.create(null);

    KB_ROWS.forEach(function (rowKeys, rowIdx) {
      var rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      if (rowIdx === 1) {
        var leftSpacer = document.createElement("div");
        leftSpacer.className = "kb-spacer";
        rowEl.appendChild(leftSpacer);
      }

      rowKeys.forEach(function (k) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "key" + (k.length > 1 ? " key-wide" : "");
        btn.dataset.key = k;
        if (k === "HAPUS") {
          btn.textContent = "⌫";
          btn.setAttribute("aria-label", "Hapus huruf");
        } else if (k === "ENTER") {
          btn.textContent = "ENTER";
          btn.setAttribute("aria-label", "Kirim tebakan");
        } else {
          btn.textContent = k;
          btn.setAttribute("aria-label", "Huruf " + k);
        }
        rowEl.appendChild(btn);
        keyEls[k] = btn;
      });

      if (rowIdx === 1) {
        var rightSpacer = document.createElement("div");
        rightSpacer.className = "kb-spacer";
        rowEl.appendChild(rightSpacer);
      }

      els.keyboard.appendChild(rowEl);
    });
  }

  function renderPapan() {
    for (var r = 0; r < Game.MAKS_TEBAKAN; r++) {
      var kata = state.tebakan[r] || (r === state.tebakan.length ? state.draft : "");
      var nilai = state.penilaian[r] || null;
      for (var c = 0; c < Game.PANJANG_KATA; c++) {
        var tile = tiles[r][c];
        var ch = kata[c] || "";
        tile.textContent = ch;
        tile.classList.toggle("is-filled", Boolean(ch) && !nilai);
        if (nilai && nilai[c]) {
          tile.dataset.status = nilai[c];
          tile.setAttribute("aria-label", "Huruf " + ch + ", " + LABEL_STATUS[nilai[c]]);
        } else {
          tile.removeAttribute("data-status");
          tile.setAttribute(
            "aria-label",
            ch ? "Huruf " + ch : "Baris " + (r + 1) + ", kotak " + (c + 1) + ", kosong"
          );
        }
      }
    }
  }

  function renderKeyboard() {
    var statusMap = Game.gabungStatusKeyboard(state.tebakan, state.penilaian);
    Object.keys(keyEls).forEach(function (k) {
      if (k.length !== 1) return;
      var btn = keyEls[k];
      var st = statusMap[k];
      if (st) {
        btn.dataset.status = st;
        btn.setAttribute("aria-label", "Huruf " + k + ", " + LABEL_STATUS[st]);
      } else {
        btn.removeAttribute("data-status");
        btn.setAttribute("aria-label", "Huruf " + k);
      }
    });
  }

  function getarBaris(rowIdx) {
    var row = rowEls[rowIdx];
    if (!row) return;
    row.classList.remove("is-shake");
    void row.offsetWidth;
    row.classList.add("is-shake");
  }

  function bersihkanTimerReveal() {
    for (var i = 0; i < revealTimers.length; i++) {
      clearTimeout(revealTimers[i]);
    }
    revealTimers = [];
  }

  function prosesInput(key) {
    if (!els.modalHelp.hidden || !els.modalResult.hidden) return;
    if (state.status !== "bermain" || sedangAnimasi) return;

    if (key === "HAPUS" || key === "BACKSPACE") {
      if (state.draft.length > 0) {
        state.draft = state.draft.slice(0, -1);
        renderPapan();
      }
      return;
    }

    if (key === "ENTER") {
      kirimTebakan();
      return;
    }

    if (/^[A-Z]$/.test(key) && state.draft.length < Game.PANJANG_KATA) {
      state.draft += key;
      renderPapan();
    }
  }

  function kirimTebakan() {
    if (state.draft.length < Game.PANJANG_KATA) {
      getarBaris(state.tebakan.length);
      tampilkanPesan("Kurang huruf nih — isi 5 huruf dulu ya!");
      return;
    }

    var tebakan = state.draft;
    var rowIdx = state.tebakan.length;
    var nilai = Game.nilaiTebakan(tebakan, infoHarian.kata);
    var menang = nilai.every(function (s) {
      return s === "benar";
    });

    state.tebakan.push(tebakan);
    state.penilaian.push(nilai);
    state.draft = "";

    if (menang) {
      state.status = "menang";
    } else if (state.tebakan.length >= Game.MAKS_TEBAKAN) {
      state.status = "kalah";
    }

    simpanState();

    if (state.status !== "bermain") {
      stats = Game.perbaruiStatistik(stats, {
        menang: menang,
        jumlahTebakan: state.tebakan.length,
        kunciHari: state.kunciHari
      });
      simpanStats();
    }

    sedangAnimasi = true;
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var stepMs = reduceMotion ? 0 : 120;

    for (var c = 0; c < Game.PANJANG_KATA; c++) {
      (function (colIdx) {
        var tile = tiles[rowIdx][colIdx];
        var t = setTimeout(function () {
          if (!reduceMotion) {
            tile.classList.remove("is-flipping");
            void tile.offsetWidth;
            tile.classList.add("is-flipping");
          }
          tile.dataset.status = nilai[colIdx];
          tile.classList.remove("is-filled");
          tile.setAttribute("aria-label", "Huruf " + tebakan[colIdx] + ", " + LABEL_STATUS[nilai[colIdx]]);
        }, colIdx * stepMs);
        revealTimers.push(t);
      })(c);
    }

    var finishDelay = reduceMotion ? 40 : Game.PANJANG_KATA * stepMs + 340;
    var endTimer = setTimeout(function () {
      sedangAnimasi = false;
      renderKeyboard();
      if (state.status === "menang") {
        tampilkanPesan("Mantap, ketebak!", 2000);
        bukaModalHasil();
        jalankanKlaimJikaPerlu();
      } else if (state.status === "kalah") {
        tampilkanPesan("Jawabannya: " + infoHarian.kata, 3500);
        bukaModalHasil();
      }
    }, finishDelay);
    revealTimers.push(endTimer);
  }

  function formatHitungMundur(ms) {
    var totalDetik = Math.max(0, Math.floor(ms / 1000));
    var jam = Math.floor(totalDetik / 3600);
    var menit = Math.floor((totalDetik % 3600) / 60);
    var detik = totalDetik % 60;
    function p(n) {
      return n < 10 ? "0" + n : String(n);
    }
    return p(jam) + ":" + p(menit) + ":" + p(detik);
  }

  function mulaiCountdown() {
    hentikanCountdown();
    function tick() {
      els.countdown.textContent = formatHitungMundur(Game.getMsMenujuBesokWIB());
    }
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  function hentikanCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function renderKotakKlaim(pesanFallback) {
    if (state.status !== "menang") {
      els.claimBox.hidden = true;
      return;
    }

    els.claimBox.hidden = false;
    if (state.urutan !== null) {
      els.claimText.textContent = "Penyelesai ke-" + state.urutan + " hari ini";
      if (state.urutan === 1) {
        els.claimBadge.textContent = "Penyelesai Pertama!";
        els.claimBadge.hidden = false;
      } else if (state.urutan <= 10) {
        els.claimBadge.textContent = "Top 10";
        els.claimBadge.hidden = false;
      } else {
        els.claimBadge.hidden = true;
      }
      els.btnRetryClaim.hidden = true;
      return;
    }

    els.claimBadge.hidden = true;
    if (sedangKlaim) {
      els.claimText.textContent = "Mengambil nomor penyelesai...";
      els.btnRetryClaim.hidden = true;
    } else {
      els.claimText.textContent = pesanFallback || "Nomor penyelesai belum berhasil diambil.";
      els.btnRetryClaim.hidden = false;
    }
  }

  function jalankanKlaimJikaPerlu() {
    if (state.status !== "menang" || state.urutan !== null || sedangKlaim) return;
    if (!Claim || typeof Claim.klaimNomor !== "function") {
      renderKotakKlaim("Nomor penyelesai belum tersedia.");
      return;
    }

    sedangKlaim = true;
    renderKotakKlaim();

    Claim.klaimNomor(state.kunciHari, state.tebakan.length)
      .then(function (res) {
        sedangKlaim = false;
        if (res && res.ok && typeof res.urutan === "number") {
          state.urutan = res.urutan;
          simpanState();
          renderKotakKlaim();
        } else if (res && res.reason === "unconfigured") {
          renderKotakKlaim("Nomor penyelesai belum tersedia saat ini — kamu tetap bisa bagikan hasil!");
        } else {
          renderKotakKlaim("Gagal mengambil nomor (cek koneksi atau coba lagi).");
        }
      })
      .catch(function () {
        sedangKlaim = false;
        renderKotakKlaim("Gagal mengambil nomor — coba lagi sebentar.");
      });
  }

  function renderStatistik() {
    var main = stats.main || 0;
    var menang = stats.menang || 0;
    var persen = main > 0 ? Math.round((menang / main) * 100) : 0;
    var streakAktif = Game.cekStreakAktif(stats, state.kunciHari);

    els.statMain.textContent = String(main);
    els.statWin.textContent = persen + "%";
    els.statStreak.textContent = String(streakAktif);
    els.statBest.textContent = String(stats.streakTerbaik || 0);

    var sebaran = Array.isArray(stats.sebaran) ? stats.sebaran : [0, 0, 0, 0, 0, 0];
    var maks = Math.max.apply(null, sebaran.concat([1]));
    els.distBars.innerHTML = "";
    for (var i = 0; i < Game.MAKS_TEBAKAN; i++) {
      var val = sebaran[i] || 0;
      var row = document.createElement("div");
      row.className = "dist-row";
      var label = document.createElement("span");
      label.textContent = String(i + 1);
      var track = document.createElement("div");
      track.className = "dist-track";
      var bar = document.createElement("div");
      bar.className = "dist-bar" + (state.status === "menang" && state.tebakan.length === i + 1 ? " is-current" : "");
      bar.style.width = Math.max(10, Math.round((val / maks) * 100)) + "%";
      bar.textContent = String(val);
      track.appendChild(bar);
      row.appendChild(label);
      row.appendChild(track);
      els.distBars.appendChild(row);
    }
  }

  function renderModalHasil() {
    if (state.status === "menang") {
      els.resultHeading.textContent = "Mantap, Ketebak!";
      els.resultSub.textContent = "Katain #" + infoHarian.nomorHari + " selesai dalam " + state.tebakan.length + "/6 tebakan.";
      els.shareActions.hidden = false;
    } else if (state.status === "kalah") {
      els.resultHeading.textContent = "Yah, Hampir Kena!";
      els.resultSub.textContent = "Jawabannya adalah " + infoHarian.kata + ". Coba lagi besok ya!";
      els.shareActions.hidden = false;
    } else {
      els.resultHeading.textContent = "Statistik Katain";
      els.resultSub.textContent = "Katain #" + infoHarian.nomorHari + " sedang berjalan.";
      els.shareActions.hidden = true;
    }
    els.shareFeedback.textContent = "";
    renderKotakKlaim();
    renderStatistik();
  }

  function bukaModal(modalEl, fokusEl) {
    lastFocused = document.activeElement;
    modalEl.hidden = false;
    if (fokusEl) fokusEl.focus();
  }

  function tutupModal(modalEl) {
    modalEl.hidden = true;
    if (modalEl === els.modalResult) {
      hentikanCountdown();
    }
    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus();
      lastFocused = null;
    }
  }

  function bukaModalHasil() {
    renderModalHasil();
    mulaiCountdown();
    bukaModal(els.modalResult, els.btnCloseResult);
  }

  function gambarKotakBulat(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function sesuaikanUkuranFont(ctx, teks, weight, family, maksPx, maksLebar) {
    var size = maksPx;
    while (size > 18) {
      ctx.font = weight + " " + size + 'px "' + family + '", sans-serif';
      if (ctx.measureText(teks).width <= maksLebar) return size;
      size -= 2;
    }
    return size;
  }

  function muatFontKartu() {
    if (!document.fonts || typeof document.fonts.load !== "function") {
      return Promise.resolve();
    }
    return Promise.all([
      document.fonts.load('700 64px "Fredoka"'),
      document.fonts.load('600 36px "Fredoka"'),
      document.fonts.load('700 34px "Nunito"'),
      document.fonts.load('600 30px "Nunito"')
    ]).then(function () {
      return document.fonts.ready;
    });
  }

  function formatRibuan(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function formatNomorHari(n) {
    var s = String(n);
    while (s.length < 3) s = "0" + s;
    return "#" + s;
  }

  // Kartu Story 1080x1920 PNG via Canvas toBlob (tanpa huruf — anti-spoiler).
  function buatBlobKartuStory() {
    return muatFontKartu().then(function () {
      var W = 1080;
      var H = 1920;
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var g = canvas.getContext("2d");

      // Latar cream + pola titik sesuai DESIGN.md
      g.fillStyle = "#FFF6E9";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(142, 155, 255, 0.2)";
      for (var dy = 24; dy < H; dy += 48) {
        for (var dx = 24; dx < W; dx += 48) {
          g.beginPath();
          g.arc(dx, dy, 4, 0, Math.PI * 2);
          g.fill();
        }
      }

      // Kartu utama
      var cardX = 96;
      var cardY = 110;
      var cardW = W - 192;
      var cardH = 1700;

      // Bayangan kuning
      g.fillStyle = "#FFD166";
      gambarKotakBulat(g, cardX, cardY + 24, cardW, cardH, 52);
      g.fill();

      g.fillStyle = "#FFFFFF";
      gambarKotakBulat(g, cardX, cardY, cardW, cardH, 52);
      g.fill();
      g.lineWidth = 8;
      g.strokeStyle = "#302B35";
      g.stroke();

      // Pill brand "gabutin"
      var pillW = 240;
      var pillH = 68;
      var pillX = (W - pillW) / 2;
      var pillY = cardY + 52;
      g.fillStyle = "#FFD166";
      gambarKotakBulat(g, pillX, pillY, pillW, pillH, 34);
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = "#302B35";
      g.stroke();

      g.fillStyle = "#302B35";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = '700 38px "Fredoka", sans-serif';
      g.fillText("gabutin", W / 2, pillY + pillH / 2 + 1);

      var isMenang = state.status === "menang";
      var hasUrutan = isMenang && state.urutan !== null;

      // Judul utama & subjudul
      var judul = isMenang ? "🎉 SELAMAT!" : "YAH, HAMPIR KENA!";
      var judulPx = sesuaikanUkuranFont(g, judul, "700", "Fredoka", 78, cardW - 100);
      g.font = "700 " + judulPx + 'px "Fredoka", sans-serif';
      g.fillStyle = "#302B35";
      g.fillText(judul, W / 2, cardY + 190);

      var sub = isMenang
        ? "Kamu berhasil menaklukkan kata hari ini."
        : "Coba lagi di kata berikutnya ya.";
      var subPx = sesuaikanUkuranFont(g, sub, "600", "Nunito", 34, cardW - 110);
      g.font = "600 " + subPx + 'px "Nunito", sans-serif';
      g.fillStyle = "#302B35";
      g.fillText(sub, W / 2, cardY + 258);

      var statTop = cardY + 336;
      if (hasUrutan) {
        var urutanFmt = formatRibuan(state.urutan);
        var boxX = cardX + 64;
        var boxY = cardY + 310;
        var boxW = cardW - 128;
        var boxH = 234;

        g.fillStyle = state.urutan <= 10 ? "#FFD166" : "#75D5C8";
        gambarKotakBulat(g, boxX, boxY, boxW, boxH, 32);
        g.fill();
        g.lineWidth = 6;
        g.strokeStyle = "#302B35";
        g.stroke();

        var lblAtas = "URUTAN PENYELESAIANMU HARI INI";
        var lblPx = sesuaikanUkuranFont(g, lblAtas, "700", "Nunito", 24, boxW - 56);
        g.font = "700 " + lblPx + 'px "Nunito", sans-serif';
        g.fillStyle = "#302B35";
        g.fillText(lblAtas, W / 2, boxY + 48);

        var rankStr = "#" + urutanFmt;
        var rankPx = sesuaikanUkuranFont(g, rankStr, "700", "Fredoka", 96, boxW - 60);
        g.font = "700 " + rankPx + 'px "Fredoka", sans-serif';
        g.fillText(rankStr, W / 2, boxY + 124);

        var penakluk = "Penakluk ke-" + urutanFmt + "!";
        var penPx = sesuaikanUkuranFont(g, penakluk, "700", "Nunito", 34, boxW - 60);
        g.font = "700 " + penPx + 'px "Nunito", sans-serif';
        g.fillText(penakluk, W / 2, boxY + 194);

        statTop = boxY + boxH + 34;
      }

      // Dua kotak ringkasan: Percobaan & Katain hari ini
      var statGap = 32;
      var statW = (cardW - 128 - statGap) / 2;
      var statH = 150;
      var leftX = cardX + 64;
      var rightX = leftX + statW + statGap;

      var statItems = [
        {
          x: leftX,
          val: isMenang ? state.tebakan.length + "/6" : "X/6",
          lbl: "Percobaan",
          color: isMenang ? "#302B35" : "#FF6B8A"
        },
        {
          x: rightX,
          val: formatNomorHari(infoHarian.nomorHari),
          lbl: "Katain hari ini",
          color: "#302B35"
        }
      ];

      for (var i = 0; i < statItems.length; i++) {
        var item = statItems[i];
        g.fillStyle = "#FFF6E9";
        gambarKotakBulat(g, item.x, statTop, statW, statH, 28);
        g.fill();
        g.lineWidth = 6;
        g.strokeStyle = "#302B35";
        g.stroke();

        var valPx = sesuaikanUkuranFont(g, item.val, "700", "Fredoka", 64, statW - 36);
        g.font = "700 " + valPx + 'px "Fredoka", sans-serif';
        g.fillStyle = item.color;
        g.fillText(item.val, item.x + statW / 2, statTop + 60);

        g.font = '700 26px "Nunito", sans-serif';
        g.fillStyle = "#302B35";
        g.fillText(item.lbl, item.x + statW / 2, statTop + 114);
      }

      // Label hasil tebakan
      var gridLabelY = statTop + statH + (hasUrutan ? 60 : 72);
      g.font = '700 32px "Fredoka", sans-serif';
      g.fillStyle = "#302B35";
      g.fillText("Hasil tebakanmu", W / 2, gridLabelY);

      // Susunan petak berwarna tanpa huruf (anti-spoiler)
      var rows = state.penilaian.length;
      var tile = hasUrutan ? 100 : 112;
      var gap = hasUrutan ? 18 : 22;
      var gridTop = gridLabelY + (hasUrutan ? 36 : 52);
      var gridW = 5 * tile + 4 * gap;
      var startX = (W - gridW) / 2;
      var warna = {
        benar: "#75D5C8",
        ada: "#FFD166",
        tidak: "#6B6374"
      };
      var simbol = {
        benar: "●",
        ada: "–",
        tidak: "×"
      };

      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < Game.PANJANG_KATA; c++) {
          var st = state.penilaian[r][c] || "tidak";
          var tx = startX + c * (tile + gap);
          var ty = gridTop + r * (tile + gap);
          g.fillStyle = warna[st];
          gambarKotakBulat(g, tx, ty, tile, tile, 22);
          g.fill();
          g.lineWidth = 6;
          g.strokeStyle = "#302B35";
          g.stroke();

          g.fillStyle = st === "tidak" ? "#FFFFFF" : "#302B35";
          g.font = '700 28px "Nunito", sans-serif';
          g.fillText(simbol[st], tx + tile - 22, ty + tile - 20);
        }
      }

      // Footer situs
      var footPx = sesuaikanUkuranFont(g, SITE_URL, "700", "Fredoka", 42, cardW - 100);
      g.font = "700 " + footPx + 'px "Fredoka", sans-serif';
      g.fillStyle = "#302B35";
      g.fillText(SITE_URL, W / 2, cardY + cardH - 90);

      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error("Gagal membuat gambar kartu."));
        }, "image/png");
      });
    });
  }

  function unduhBlob(blob, namaFile) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = namaFile;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function salinTeks(teks) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(teks).catch(function () {
        return salinFallback(teks);
      });
    }
    return salinFallback(teks);
  }

  function salinFallback(teks) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = teks;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error("Salin gagal"));
      } catch (err) {
        document.body.removeChild(ta);
        reject(err);
      }
    });
  }

  function tanganiSimpanKartu() {
    els.btnSaveCard.disabled = true;
    els.shareFeedback.textContent = "Menyiapkan kartu...";
    buatBlobKartuStory()
      .then(function (blob) {
        unduhBlob(blob, "katain-" + infoHarian.nomorHari + "-story.png");
        els.shareFeedback.textContent = "Kartu story berhasil diunduh!";
      })
      .catch(function () {
        els.shareFeedback.textContent = "Gagal membuat kartu story.";
      })
      .finally(function () {
        els.btnSaveCard.disabled = false;
      });
  }

  function tanganiSalinHasil() {
    var teks = Game.formatTeksBagikan({
      nomorHari: infoHarian.nomorHari,
      menang: state.status === "menang",
      jumlahTebakan: state.tebakan.length,
      penilaian: state.penilaian,
      siteUrl: SITE_URL
    });
    salinTeks(teks)
      .then(function () {
        els.shareFeedback.textContent = "Hasil disalin ke clipboard!";
      })
      .catch(function () {
        els.shareFeedback.textContent = "Tidak bisa menyalin otomatis di browser ini.";
      });
  }

  function tanganiBagikan() {
    els.btnShare.disabled = true;
    els.shareFeedback.textContent = "Menyiapkan kartu...";
    buatBlobKartuStory()
      .then(function (blob) {
        var namaFile = "katain-" + infoHarian.nomorHari + "-story.png";
        var file = new File([blob], namaFile, { type: "image/png" });
        var teks = Game.formatTeksBagikan({
          nomorHari: infoHarian.nomorHari,
          menang: state.status === "menang",
          jumlahTebakan: state.tebakan.length,
          penilaian: state.penilaian,
          siteUrl: SITE_URL
        });

        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          return navigator
            .share({
              files: [file],
              title: "Katain #" + infoHarian.nomorHari,
              text: teks
            })
            .then(function () {
              els.shareFeedback.textContent = "";
            })
            .catch(function (err) {
              if (err && err.name === "AbortError") {
                els.shareFeedback.textContent = "";
                return;
              }
              unduhBlob(blob, namaFile);
              els.shareFeedback.textContent = "Share tidak tersedia — kartu diunduh!";
            });
        }

        unduhBlob(blob, namaFile);
        els.shareFeedback.textContent = "Perangkat belum dukung share file — kartu diunduh!";
      })
      .catch(function () {
        els.shareFeedback.textContent = "Gagal menyiapkan kartu.";
      })
      .finally(function () {
        els.btnShare.disabled = false;
      });
  }

  function onKeyboardClick(e) {
    var btn = e.target.closest("button[data-key]");
    if (!btn) return;
    prosesInput(btn.dataset.key);
  }

  function onPhysicalKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") {
      if (!els.modalHelp.hidden) tutupModal(els.modalHelp);
      else if (!els.modalResult.hidden) tutupModal(els.modalResult);
      return;
    }
    if (e.key === "Enter") {
      if (!els.modalHelp.hidden || !els.modalResult.hidden) return;
      e.preventDefault();
      prosesInput("ENTER");
      return;
    }
    if (e.key === "Backspace") {
      prosesInput("HAPUS");
      return;
    }
    if (/^[a-zA-Z]$/.test(e.key)) {
      prosesInput(e.key.toUpperCase());
    }
  }

  function onBackdropClick(modalEl, e) {
    if (e.target === modalEl) tutupModal(modalEl);
  }

  function init() {
    els.title.textContent = "Katain #" + infoHarian.nomorHari;
    bangunPapan();
    bangunKeyboard();
    renderPapan();
    renderKeyboard();

    els.keyboard.addEventListener("click", onKeyboardClick);
    document.addEventListener("keydown", onPhysicalKey);

    els.btnHelp.addEventListener("click", function () {
      bukaModal(els.modalHelp, els.btnCloseHelp);
    });
    els.btnCloseHelp.addEventListener("click", function () {
      tutupModal(els.modalHelp);
    });
    els.btnOkHelp.addEventListener("click", function () {
      tutupModal(els.modalHelp);
    });
    els.modalHelp.addEventListener("click", function (e) {
      onBackdropClick(els.modalHelp, e);
    });

    els.btnStats.addEventListener("click", bukaModalHasil);
    els.btnCloseResult.addEventListener("click", function () {
      tutupModal(els.modalResult);
    });
    els.modalResult.addEventListener("click", function (e) {
      onBackdropClick(els.modalResult, e);
    });

    els.btnRetryClaim.addEventListener("click", jalankanKlaimJikaPerlu);
    els.btnSaveCard.addEventListener("click", tanganiSimpanKartu);
    els.btnCopy.addEventListener("click", tanganiSalinHasil);
    els.btnShare.addEventListener("click", tanganiBagikan);

    window.addEventListener("pagehide", function () {
      hentikanCountdown();
      bersihkanTimerReveal();
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
    });

    // Jika hari ini sudah selesai saat dimuat ulang, langsung tampilkan hasil tanpa klaim ulang.
    if (state.status !== "bermain") {
      bukaModalHasil();
    }
  }

  init();
})();
