(function () {
  "use strict";

  var SITE_URL = "gabutin.pages.dev";
  var STORAGE_KEY = "gabutin-puzzle-records-v1";
  var NICKNAME_KEY = "gabutin-puzzle-nickname-v1";
  var MAX_IMAGE_DIM = 1000;
  var MP_PHOTO_MAX_DIM = 720;
  var DRAG_START_PX = 4;
  var CELEBRATE_MS = 950;
  var OUTLINE_FADE_MS = 520;
  var SNAP_GLOW_MS = 380;
  var LOCK_TTL_MS = 10000;
  var DRAG_THROTTLE_MS = 75;

  var BUILTIN_IMAGES = [
    { id: "kantin", name: "Kantin Kampus", src: "images/kantin.svg" },
    { id: "perpustakaan", name: "Perpustakaan", src: "images/perpustakaan.svg" },
    { id: "skripsi", name: "Meja Skripsi", src: "images/skripsi.svg" },
    { id: "warkop", name: "Warkop Malam", src: "images/warkop.svg" },
    { id: "parkiran-motor", name: "Parkiran Motor", src: "images/parkiran-motor.svg" },
    { id: "ruang-kelas", name: "Ruang Kelas", src: "images/ruang-kelas.svg" }
  ];

  var Game = window.PuzzleGame;
  var Shapes = window.PuzzleShapes;
  var MP = window.PuzzleMultiplayer;

  var els = {
    screenSetup: document.getElementById("screen-setup"),
    screenLobby: document.getElementById("screen-lobby"),
    screenPlay: document.getElementById("screen-play"),
    screenResult: document.getElementById("screen-result"),
    modeSoloBtn: document.getElementById("mode-solo-btn"),
    modeMpBtn: document.getElementById("mode-mp-btn"),
    soloSetupWrap: document.getElementById("solo-setup-wrap"),
    mpSetupWrap: document.getElementById("mp-setup-wrap"),
    mpConfigBanner: document.getElementById("mp-config-banner"),
    mpSubmodeGrid: document.getElementById("mp-submode-grid"),
    mpPlayerName: document.getElementById("mp-player-name"),
    btnCreateRoom: document.getElementById("btn-create-room"),
    mpRoomCode: document.getElementById("mp-room-code"),
    btnJoinRoom: document.getElementById("btn-join-room"),
    mpSetupFeedback: document.getElementById("mp-setup-feedback"),
    btnLobbyLeave: document.getElementById("btn-lobby-leave"),
    lobbyModePill: document.getElementById("lobby-mode-pill"),
    lobbyCodeText: document.getElementById("lobby-code-text"),
    btnCopyLink: document.getElementById("btn-copy-link"),
    lobbyFeedback: document.getElementById("lobby-feedback"),
    lobbyPlayers: document.getElementById("lobby-players"),
    lobbyUploadWrap: document.getElementById("lobby-upload-wrap"),
    inputLobbyPhoto: document.getElementById("input-lobby-photo"),
    btnLobbyUpload: document.getElementById("btn-lobby-upload"),
    lobbyHostControls: document.getElementById("lobby-host-controls"),
    lobbySubmodeGrid: document.getElementById("lobby-submode-grid"),
    lobbyImageGrid: document.getElementById("lobby-image-grid"),
    lobbyLevelGrid: document.getElementById("lobby-level-grid"),
    lobbyGuestSummary: document.getElementById("lobby-guest-summary"),
    btnLobbyReady: document.getElementById("btn-lobby-ready"),
    btnLobbyStart: document.getElementById("btn-lobby-start"),
    imageGrid: document.getElementById("image-grid"),
    levelGrid: document.getElementById("level-grid"),
    inputPhoto: document.getElementById("input-photo"),
    btnUploadPhoto: document.getElementById("btn-upload-photo"),
    photoFeedback: document.getElementById("photo-feedback"),
    btnStart: document.getElementById("btn-start"),
    btnPlayBack: document.getElementById("btn-play-back"),
    btnEdges: document.getElementById("btn-edges"),
    btnRefToggle: document.getElementById("btn-ref-toggle"),
    btnRefPreview: document.getElementById("btn-ref-preview"),
    refThumbImg: document.getElementById("ref-thumb-img"),
    timerWrap: document.getElementById("timer-wrap"),
    hudTimer: document.getElementById("hud-timer"),
    hudTarget: document.getElementById("hud-target"),
    hudProgress: document.getElementById("hud-progress"),
    btnTidy: document.getElementById("btn-tidy"),
    mpVersusBar: document.getElementById("mp-versus-bar"),
    mpCoopBar: document.getElementById("mp-coop-bar"),
    canvasWrap: document.getElementById("canvas-wrap"),
    canvas: document.getElementById("puzzle-canvas"),
    mpCountdown: document.getElementById("mp-countdown"),
    mpCountdownNum: document.getElementById("mp-countdown-num"),
    resultTargetPill: document.getElementById("result-target-pill"),
    resultHeading: document.getElementById("result-heading"),
    mpVerdictBanner: document.getElementById("mp-verdict-banner"),
    mpVerdictBadge: document.getElementById("mp-verdict-badge"),
    mpVerdictSub: document.getElementById("mp-verdict-sub"),
    resultImage: document.getElementById("result-image"),
    resLevel: document.getElementById("res-level"),
    resPieces: document.getElementById("res-pieces"),
    resTime: document.getElementById("res-time"),
    resTarget: document.getElementById("res-target"),
    resMoves: document.getElementById("res-moves"),
    resBest: document.getElementById("res-best"),
    resultRecordBanner: document.getElementById("result-record-banner"),
    mpResultBoard: document.getElementById("mp-result-board"),
    btnSaveStory: document.getElementById("btn-save-story"),
    btnShareStory: document.getElementById("btn-share-story"),
    shareFeedback: document.getElementById("share-feedback"),
    soloResultActions: document.getElementById("solo-result-actions"),
    mpResultActions: document.getElementById("mp-result-actions"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnChangeLevel: document.getElementById("btn-change-level"),
    btnChangeImage: document.getElementById("btn-change-image"),
    btnBackLobby: document.getElementById("btn-back-lobby"),
    btnLeaveRoomResult: document.getElementById("btn-leave-room-result"),
    refModal: document.getElementById("ref-modal"),
    refModalImg: document.getElementById("ref-modal-img"),
    btnCloseRef: document.getElementById("btn-close-ref")
  };

  var ctx = els.canvas.getContext("2d");

  var app = {
    selectedImageId: BUILTIN_IMAGES[0].id,
    selectedDifficultyId: Game.DIFFICULTIES[0].id,
    customPhoto: null, // { canvas, previewUrl, name } — memory only
    sourceCanvas: null,
    activePreviewSrc: "",
    activeImageName: BUILTIN_IMAGES[0].name,
    isCustomActive: false,
    edgeMap: null,
    pieceBitmaps: [],
    state: null,
    layout: null,
    dpr: 1,
    dirty: false,
    rafId: 0,
    resizeTimer: 0,
    timerStartMs: 0,
    lastTimerText: "",
    edgesOnly: false,
    refVisible: true,
    completeStartMs: 0,
    completeFrom: null,
    celebrating: false,
    resultTimeout: 0,
    lastResult: null,
    drag: {
      pointerId: null,
      piece: null,
      groupId: null,
      lastX: 0,
      lastY: 0,
      startX: 0,
      startY: 0,
      moved: false
    },
    mp: {
      tab: "solo",
      selectedSubmode: "coop",
      active: false,
      code: "",
      role: "",
      mode: "coop",
      room: null,
      unsubscribe: null,
      countdownTimer: 0,
      inCountdown: false,
      startedMatchId: "",
      lastDragSentMs: 0,
      coopVersion: 0,
      lastRemoteBoardTs: 0,
      lobbyCustomPhoto: null,
      leaving: false,
      matchStartAt: 0,
      timedOut: false
    }
  };

  var globalIdleWatcher = null;

  /* ---------------- Storage Helpers ---------------- */

  function readRecords() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function writeRecords(records) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (err) {
      // Storage blocked or full: game keeps running normally without records.
    }
  }

  function getRecordKey(imageId, diffId) {
    return imageId + ":" + diffId;
  }

  function getBestRecord(imageId, diffId) {
    if (!imageId || imageId === "custom") return null;
    var records = readRecords();
    var rec = records[getRecordKey(imageId, diffId)];
    if (!rec || typeof rec.ms !== "number") return null;
    return rec;
  }

  function saveBestRecord(imageId, diffId, ms, moves) {
    if (!imageId || imageId === "custom") return { isNew: false, best: null };
    var records = readRecords();
    var key = getRecordKey(imageId, diffId);
    var prev = records[key];
    var isNew = !prev || ms < prev.ms || (ms === prev.ms && moves < prev.moves);
    if (isNew) {
      records[key] = { ms: Math.round(ms), moves: moves };
      writeRecords(records);
    }
    return { isNew: isNew, best: records[key] || { ms: Math.round(ms), moves: moves } };
  }

  /* ---------------- Resource Cleanup ---------------- */

  function disposeCanvas(c) {
    if (c) {
      c.width = 0;
      c.height = 0;
    }
  }

  function clearPieceBitmaps() {
    for (var i = 0; i < app.pieceBitmaps.length; i++) {
      if (app.pieceBitmaps[i]) {
        disposeCanvas(app.pieceBitmaps[i].canvas);
      }
    }
    app.pieceBitmaps = [];
  }

  function revokeCustomPhoto() {
    if (app.customPhoto) {
      if (app.customPhoto.previewUrl) {
        URL.revokeObjectURL(app.customPhoto.previewUrl);
      }
      disposeCanvas(app.customPhoto.canvas);
      app.customPhoto = null;
    }
  }

  function clearSourceCanvas() {
    if (app.sourceCanvas && (!app.customPhoto || app.sourceCanvas !== app.customPhoto.canvas)) {
      disposeCanvas(app.sourceCanvas);
    }
    app.sourceCanvas = null;
  }

  function stopLoopAndTimers() {
    if (app.rafId) {
      cancelAnimationFrame(app.rafId);
      app.rafId = 0;
    }
    if (app.resultTimeout) {
      clearTimeout(app.resultTimeout);
      app.resultTimeout = 0;
    }
    if (app.resizeTimer) {
      clearTimeout(app.resizeTimer);
      app.resizeTimer = 0;
    }
  }

  function resetDrag() {
    if (app.drag.pointerId !== null) {
      try {
        els.canvas.releasePointerCapture(app.drag.pointerId);
      } catch (err) {
        // Ignore if capture was already released by browser.
      }
    }
    app.drag.pointerId = null;
    app.drag.piece = null;
    app.drag.groupId = null;
    app.drag.moved = false;
    els.canvas.classList.remove("is-dragging");
  }

  /* ---------------- Screens ---------------- */

  function showScreen(name) {
    els.screenSetup.hidden = name !== "setup";
    els.screenLobby.hidden = name !== "lobby";
    els.screenPlay.hidden = name !== "play";
    els.screenResult.hidden = name !== "result";
    if (name !== "play") {
      els.refModal.hidden = true;
      els.mpCountdown.hidden = true;
    }
    if (name === "setup") {
      renderLevelCards();
      renderImageCards();
    }
  }

  /* ---------------- Multiplayer Helpers ---------------- */

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadNickname() {
    try {
      return window.localStorage.getItem(NICKNAME_KEY) || "";
    } catch (err) {
      return "";
    }
  }

  function saveNickname(name) {
    try {
      window.localStorage.setItem(NICKNAME_KEY, name);
    } catch (err) {
      // Ignore storage errors.
    }
  }

  function setMpSetupFeedback(text, isOk) {
    els.mpSetupFeedback.textContent = text || "";
    els.mpSetupFeedback.hidden = !text;
    els.mpSetupFeedback.classList.toggle("is-ok", Boolean(isOk));
  }

  function setLobbyFeedback(text, isOk) {
    els.lobbyFeedback.textContent = text || "";
    els.lobbyFeedback.hidden = !text;
    els.lobbyFeedback.classList.toggle("is-ok", Boolean(isOk));
  }

  function setSetupTab(tab) {
    app.mp.tab = tab === "mp" ? "mp" : "solo";
    var isMp = app.mp.tab === "mp";
    els.modeSoloBtn.classList.toggle("is-active", !isMp);
    els.modeSoloBtn.setAttribute("aria-selected", !isMp ? "true" : "false");
    els.modeMpBtn.classList.toggle("is-active", isMp);
    els.modeMpBtn.setAttribute("aria-selected", isMp ? "true" : "false");
    els.soloSetupWrap.hidden = isMp;
    els.mpSetupWrap.hidden = !isMp;
    if (isMp && MP) {
      els.mpConfigBanner.hidden = !MP.isDemoMode();
    }
    setMpSetupFeedback("", true);
  }

  function syncMpSubmodeCards() {
    var cards = els.mpSubmodeGrid.querySelectorAll("[data-mp-mode]");
    for (var i = 0; i < cards.length; i++) {
      var mode = cards[i].getAttribute("data-mp-mode");
      var sel = mode === app.mp.selectedSubmode;
      cards[i].classList.toggle("is-selected", sel);
      cards[i].setAttribute("aria-checked", sel ? "true" : "false");
    }
  }

  function getBuiltinById(id) {
    for (var i = 0; i < BUILTIN_IMAGES.length; i++) {
      if (BUILTIN_IMAGES[i].id === id) return BUILTIN_IMAGES[i];
    }
    return BUILTIN_IMAGES[0];
  }

  function getOpponentRole() {
    return app.mp.role === "p1" ? "p2" : "p1";
  }

  function getOpponentLock() {
    if (!app.mp.active || app.mp.mode !== "coop" || !app.mp.room || !app.mp.room.coop) return null;
    var locks = app.mp.room.coop.locks;
    if (!locks) return null;
    var opp = locks[getOpponentRole()];
    if (!opp || !Array.isArray(opp.pieceIds)) return null;
    if (MP && MP.getServerNow() - (opp.ts || 0) > LOCK_TTL_MS) return null;
    return opp;
  }

  function isGroupLockedByOpponent(groupId) {
    var lock = getOpponentLock();
    if (!lock || !app.state) return false;
    for (var i = 0; i < app.state.pieces.length; i++) {
      var p = app.state.pieces[i];
      if (p.groupId === groupId && lock.pieceIds.indexOf(p.id) >= 0) return true;
    }
    return false;
  }

  function clearCountdownTimer() {
    if (app.mp.countdownTimer) {
      clearInterval(app.mp.countdownTimer);
      app.mp.countdownTimer = 0;
    }
    app.mp.inCountdown = false;
    els.mpCountdown.hidden = true;
  }

  function getMpLimitMs() {
    var secs = app.state && app.state.difficulty ? app.state.difficulty.mpLimitSeconds : 180;
    return secs * 1000;
  }

  function getSoloLimitMs() {
    var secs = app.state && app.state.difficulty ? app.state.difficulty.targetSeconds : 180;
    return secs * 1000;
  }

  function getActiveLimitMs() {
    return app.mp.active ? getMpLimitMs() : getSoloLimitMs();
  }

  function resetMpState(keepTab) {
    clearCountdownTimer();
    if (app.mp.unsubscribe) {
      app.mp.unsubscribe();
      app.mp.unsubscribe = null;
    }
    app.mp.active = false;
    app.mp.code = "";
    app.mp.role = "";
    app.mp.room = null;
    app.mp.startedMatchId = "";
    app.mp.coopVersion = 0;
    app.mp.lobbyCustomPhoto = null;
    app.mp.leaving = false;
    app.mp.matchStartAt = 0;
    app.mp.timedOut = false;
    els.mpVersusBar.hidden = true;
    els.mpCoopBar.hidden = true;
    els.timerWrap.classList.remove("is-countdown", "is-urgent", "is-critical");
    els.canvasWrap.classList.remove("is-time-critical");
    els.soloResultActions.hidden = false;
    els.mpResultActions.hidden = true;
    els.mpResultBoard.hidden = true;
    els.mpVerdictBanner.hidden = true;
    els.btnEdges.hidden = false;
    if (!keepTab) setSetupTab("solo");
  }

  function exitMpRoom(reasonMsg) {
    if (!app.mp.active || app.mp.leaving) {
      resetMpState(true);
      showScreen("setup");
      return;
    }
    app.mp.leaving = true;
    var code = app.mp.code;
    var role = app.mp.role;
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();
    app.state = null;
    app.celebrating = false;
    resetMpState(true);
    if (MP && code && role) {
      MP.leaveRoom(code, role);
    }
    setSetupTab("mp");
    showScreen("setup");
    if (reasonMsg) setMpSetupFeedback(reasonMsg, false);
  }

  function compressCanvasForRoom(sourceCanvas) {
    var scaled = drawFullImageScaled(sourceCanvas, sourceCanvas.width, sourceCanvas.height, MP_PHOTO_MAX_DIM);
    var quality = 0.72;
    var dataUrl = scaled.toDataURL("image/jpeg", quality);
    if (dataUrl.length > 420000) {
      quality = 0.52;
      dataUrl = scaled.toDataURL("image/jpeg", quality);
    }
    var outW = scaled.width;
    var outH = scaled.height;
    disposeCanvas(scaled);
    if (dataUrl.length > 445000) {
      throw new Error("Foto terlalu besar untuk room. Coba foto lain yang lebih ringan.");
    }
    return { dataUrl: dataUrl, width: outW, height: outH };
  }

  function loadDataUrlToCanvas(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement("canvas");
        c.width = img.naturalWidth || 1;
        c.height = img.naturalHeight || 1;
        var cctx = c.getContext("2d");
        cctx.drawImage(img, 0, 0);
        resolve(c);
      };
      img.onerror = function () {
        reject(new Error("Gagal memuat foto room."));
      };
      img.src = dataUrl;
    });
  }

  function renderLobby(room) {
    if (!room || !room.meta || !room.settings || !room.players) return;
    var isHost = app.mp.role === "p1";
    var mode = room.meta.mode === "coop" ? "coop" : "versus";
    var modeLabel = mode === "coop" ? "Barengan" : "Versus";

    els.lobbyModePill.textContent = modeLabel;
    els.lobbyCodeText.textContent = app.mp.code;

    // Roster (2 players max)
    var slotsHtml = "";
    var roles = ["p1", "p2"];
    for (var i = 0; i < roles.length; i++) {
      var rk = roles[i];
      var pl = room.players[rk];
      if (!pl) {
        slotsHtml +=
          '<div class="player-slot is-empty">' +
          '<div class="player-id">' +
          '<span class="player-dot" style="background:#FFFFFF"></span>' +
          '<div><div class="player-name">Menunggu teman...</div><div class="player-role">Slot 2</div></div>' +
          "</div>" +
          '<span class="player-status">Kosong</span>' +
          "</div>";
      } else {
        var isMe = rk === app.mp.role;
        var roleTxt = rk === "p1" ? "Host" : "Tamu";
        var statusTxt = rk === "p1" ? "Host" : (pl.ready ? "Siap!" : "Belum siap");
        var statusCls = (rk === "p1" || pl.ready) ? " is-ready" : "";
        slotsHtml +=
          '<div class="player-slot">' +
          '<div class="player-id">' +
          '<span class="player-dot" style="background:' + escapeHtml(pl.color || MP.PLAYER_COLORS[rk]) + '"></span>' +
          '<div><div class="player-name">' + escapeHtml(pl.name) + (isMe ? " (Kamu)" : "") + '</div>' +
          '<div class="player-role">' + roleTxt + "</div></div>" +
          "</div>" +
          '<span class="player-status' + statusCls + '">' + statusTxt + "</span>" +
          "</div>";
      }
    }
    els.lobbyPlayers.innerHTML = slotsHtml;

    // Settings
    var settings = room.settings;
    var hasCustom = settings.imageId === "custom" && Boolean(settings.customPhotoData);
    els.lobbyHostControls.hidden = !isHost;
    els.lobbyUploadWrap.hidden = !isHost;
    els.lobbyGuestSummary.hidden = isHost;

    if (isHost) {
      var mCards = els.lobbySubmodeGrid.querySelectorAll("[data-lobby-mode]");
      for (var m = 0; m < mCards.length; m++) {
        var mv = mCards[m].getAttribute("data-lobby-mode");
        var mSel = mv === mode;
        mCards[m].classList.toggle("is-selected", mSel);
        mCards[m].setAttribute("aria-checked", mSel ? "true" : "false");
      }

      var imgHtml = "";
      for (var j = 0; j < BUILTIN_IMAGES.length; j++) {
        var bi = BUILTIN_IMAGES[j];
        var sel = settings.imageId === bi.id;
        imgHtml +=
          '<button type="button" class="img-card' + (sel ? " is-selected" : "") + '"' +
          ' role="radio" aria-checked="' + (sel ? "true" : "false") + '"' +
          ' data-lobby-img="' + bi.id + '">' +
          '<span class="img-thumb" style="background-image:url(\'' + bi.src + '\')"></span>' +
          '<span class="img-card-meta"><span class="img-card-title">' + bi.name + '</span>' +
          '<span class="img-badge" aria-hidden="true">' + (sel ? "✓" : "") + "</span></span></button>";
      }
      if (hasCustom) {
        var cSel = settings.imageId === "custom";
        imgHtml +=
          '<button type="button" class="img-card' + (cSel ? " is-selected" : "") + '"' +
          ' role="radio" aria-checked="' + (cSel ? "true" : "false") + '"' +
          ' data-lobby-img="custom">' +
          '<span class="img-thumb is-custom" style="background-image:url(\'' + settings.customPhotoData + '\')"></span>' +
          '<span class="img-card-meta"><span class="img-card-title">Foto Kamu</span>' +
          '<span class="img-badge" aria-hidden="true">' + (cSel ? "✓" : "") + "</span></span></button>";
      }
      els.lobbyImageGrid.innerHTML = imgHtml;

      var lvlHtml = "";
      for (var l = 0; l < Game.DIFFICULTIES.length; l++) {
        var d = Game.DIFFICULTIES[l];
        var dSel = settings.difficultyId === d.id;
        var dims = hasCustom
          ? Game.computeGridDims(d.id, settings.customPhotoW, settings.customPhotoH)
          : { cols: d.gridSize, rows: d.gridSize };
        lvlHtml +=
          '<button type="button" class="level-card' + (dSel ? " is-selected" : "") + '"' +
          ' role="radio" aria-checked="' + (dSel ? "true" : "false") + '"' +
          ' data-lobby-diff="' + d.id + '">' +
          '<span class="level-name">' + d.name + "</span>" +
          '<span class="level-sub">' + dims.cols + "×" + dims.rows + " • ⏱ " + d.mpLimitLabel + "</span>" +
          "</button>";
      }
      els.lobbyLevelGrid.innerHTML = lvlHtml;
    } else {
      var diffObj = Game.getDifficulty(settings.difficultyId);
      var imgObj = getBuiltinById(settings.imageId);
      var thumbSrc = hasCustom ? settings.customPhotoData : imgObj.src;
      var imgName = hasCustom ? "Foto Host" : imgObj.name;
      var gDims = hasCustom
        ? Game.computeGridDims(diffObj.id, settings.customPhotoW, settings.customPhotoH)
        : { cols: diffObj.gridSize, rows: diffObj.gridSize };
      els.lobbyGuestSummary.innerHTML =
        '<img class="lobby-guest-thumb" src="' + thumbSrc + '" alt="Pratinjau puzzle">' +
        '<div class="lobby-guest-meta">' +
        "<span>" + escapeHtml(imgName) + "</span>" +
        "<span>" + modeLabel + " • " + diffObj.name + " (" + gDims.cols + "×" + gDims.rows + ") • ⏱ " + diffObj.mpLimitLabel + "</span>" +
        "</div>";
    }

    // Bottom CTA
    var p2 = room.players.p2;
    if (isHost) {
      els.btnLobbyReady.hidden = true;
      els.btnLobbyStart.hidden = false;
      var canStart = Boolean(p2 && p2.ready);
      els.btnLobbyStart.disabled = !canStart;
      if (!p2) {
        els.btnLobbyStart.textContent = "Menunggu teman bergabung...";
      } else if (!p2.ready) {
        els.btnLobbyStart.textContent = "Menunggu teman siap...";
      } else {
        els.btnLobbyStart.textContent = mode === "coop" ? "Mulai Bareng" : "Mulai Versus!";
      }
    } else {
      els.btnLobbyStart.hidden = true;
      els.btnLobbyReady.hidden = false;
      var isReady = Boolean(p2 && p2.ready);
      els.btnLobbyReady.textContent = isReady ? "Batal Siap" : "Siap Main";
      els.btnLobbyReady.classList.toggle("btn-mint", !isReady);
      els.btnLobbyReady.classList.toggle("btn-yellow", isReady);
    }
  }

  function renderMpHudBars(room) {
    if (!app.mp.active || !room || !room.players) {
      els.mpVersusBar.hidden = true;
      els.mpCoopBar.hidden = true;
      return;
    }
    var mode = room.meta && room.meta.mode === "coop" ? "coop" : "versus";
    if (mode === "versus") {
      els.mpCoopBar.hidden = true;
      els.mpVersusBar.hidden = false;
      var html = "";
      var roles = ["p1", "p2"];
      for (var i = 0; i < roles.length; i++) {
        var rk = roles[i];
        var pl = room.players[rk];
        if (!pl) continue;
        var total = pl.total || (app.state ? app.state.totalPieces : 9);
        var joined = pl.finished ? total : (pl.joined || 0);
        var pct = total > 0 ? Math.min(100, Math.round((joined / total) * 100)) : 0;
        var label = pl.finished ? "Selesai!" : (joined + "/" + total);
        var color = pl.color || MP.PLAYER_COLORS[rk];
        html +=
          '<div class="mp-player-progress">' +
          '<div class="mp-progress-head">' +
          '<span class="mp-progress-name"><span class="player-dot" style="background:' + escapeHtml(color) + '"></span>' +
          escapeHtml(pl.name) + (rk === app.mp.role ? " (Kamu)" : "") + "</span>" +
          '<span class="mp-progress-count">' + label + "</span>" +
          "</div>" +
          '<div class="mp-progress-track"><div class="mp-progress-fill" style="width:' + pct + "%;background:" + escapeHtml(color) + '"></div></div>' +
          "</div>";
      }
      els.mpVersusBar.innerHTML = html;
    } else {
      els.mpVersusBar.hidden = true;
      els.mpCoopBar.hidden = false;
      var chips = "";
      ["p1", "p2"].forEach(function (rk) {
        var pl = room.players[rk];
        if (!pl) return;
        chips +=
          '<span class="mp-coop-chip">' +
          '<span class="player-dot" style="background:' + escapeHtml(pl.color || MP.PLAYER_COLORS[rk]) + '"></span>' +
          "<span>" + escapeHtml(pl.name) + (rk === app.mp.role ? " (Kamu)" : "") + "</span>" +
          "</span>";
      });
      els.mpCoopBar.innerHTML = chips;
    }
  }

  function setMpVerdict(kind, badge, sub, heading) {
    els.mpVerdictBanner.hidden = false;
    els.mpVerdictBanner.classList.remove("is-victory", "is-defeat", "is-draw");
    els.mpVerdictBanner.classList.add(kind);
    els.mpVerdictBadge.textContent = badge;
    els.mpVerdictSub.textContent = sub;
    els.resultHeading.textContent = heading;
  }

  function computeMpResultSummary(room) {
    if (!app.mp.active || !room || !room.players) return null;
    var mode = room.meta && room.meta.mode === "coop" ? "coop" : "versus";
    var isTimedOut = Boolean(app.lastResult && app.lastResult.timedOut);
    var fallbackTotal = app.lastResult ? app.lastResult.pieceCount : 0;

    if (mode === "coop") {
      var p1 = room.players.p1;
      var p2 = room.players.p2;
      var teamNames = [p1 ? p1.name : "Host", p2 ? p2.name : "Teman"].join(" & ");
      var coopMoves = app.lastResult ? app.lastResult.moves : 0;
      if (isTimedOut) {
        var coopJoined = app.lastResult && typeof app.lastResult.joinedCount === "number"
          ? app.lastResult.joinedCount
          : 0;
        return {
          mode: "coop",
          isTimedOut: true,
          isTie: false,
          effectiveWinner: "",
          kind: "is-draw",
          badge: "⏱️ WAKTU HABIS",
          sub: "Waktu tim habis, coba lagi di ronde berikutnya!",
          heading: "Waktu Habis!",
          pillText: "Waktu Habis!",
          pillHit: false,
          rows: [{
            name: "Tim: " + teamNames,
            isMe: false,
            isWin: false,
            tag: "Habis",
            color: "",
            joined: coopJoined,
            total: fallbackTotal,
            moves: coopMoves,
            finished: false,
            elapsedMs: app.lastResult ? app.lastResult.elapsedMs : 0,
            meta: coopJoined + "/" + fallbackTotal + " keping",
            statusText: "Waktu habis"
          }]
        };
      }
      var coopElapsed = app.lastResult ? app.lastResult.elapsedMs : 0;
      return {
        mode: "coop",
        isTimedOut: false,
        isTie: false,
        effectiveWinner: "team",
        kind: "is-victory",
        badge: "🏆 VICTORY",
        sub: "Selamat, tim kalian kompak menyelesaikan puzzle!",
        heading: "Kompak Selesai!",
        pillText: "Kompak Selesai!",
        pillHit: true,
        rows: [{
          name: "Tim: " + teamNames,
          isMe: false,
          isWin: true,
          tag: "Menang",
          color: "",
          joined: fallbackTotal,
          total: fallbackTotal,
          moves: coopMoves,
          finished: true,
          elapsedMs: coopElapsed,
          meta: Game.formatTime(coopElapsed),
          statusText: "Selesai"
        }]
      };
    }

    var winnerRole = room.match && room.match.winnerRole;
    var rawRows = ["p1", "p2"]
      .map(function (rk) { return { role: rk, pl: room.players[rk] }; })
      .filter(function (item) { return Boolean(item.pl); });
    rawRows.sort(function (a, b) {
      if (winnerRole) {
        if (a.role === winnerRole) return -1;
        if (b.role === winnerRole) return 1;
      }
      if (a.pl.finished && !b.pl.finished) return -1;
      if (!a.pl.finished && b.pl.finished) return 1;
      if (a.pl.finished && b.pl.finished) {
        return (a.pl.elapsedMs || Infinity) - (b.pl.elapsedMs || Infinity);
      }
      var joinedDiff = (b.pl.joined || 0) - (a.pl.joined || 0);
      if (joinedDiff !== 0) return joinedDiff;
      return (a.pl.moves || 0) - (b.pl.moves || 0);
    });

    var effectiveWinner = winnerRole || "";
    var isTie = false;
    if (!effectiveWinner && isTimedOut && rawRows.length > 0) {
      if (
        rawRows.length >= 2 &&
        !rawRows[0].pl.finished &&
        !rawRows[1].pl.finished &&
        (rawRows[0].pl.joined || 0) === (rawRows[1].pl.joined || 0) &&
        (rawRows[0].pl.moves || 0) === (rawRows[1].pl.moves || 0)
      ) {
        isTie = true;
      } else {
        effectiveWinner = rawRows[0].role;
      }
    }

    var kind = "is-draw";
    var badge = "⏱️ SERI";
    var sub = "Waktu habis dengan skor imbang!";
    var heading = "Pertandingan Seri!";
    var pillText = "Waktu Habis — Seri!";
    var pillHit = false;
    if (isTie) {
      kind = "is-draw";
      badge = "⏱️ SERI";
      sub = "Waktu habis dengan skor imbang!";
      heading = "Pertandingan Seri!";
      pillText = "Waktu Habis — Seri!";
      pillHit = false;
    } else if (effectiveWinner === app.mp.role) {
      kind = "is-victory";
      badge = "🏆 VICTORY";
      sub = "Selamat, kamu menang!";
      heading = "Selamat, Kamu Menang!";
      pillText = "Kamu Menang!";
      pillHit = true;
    } else if (effectiveWinner) {
      kind = "is-defeat";
      badge = "😔 DEFEAT";
      sub = isTimedOut
        ? "Kamu kalah — keping lawan lebih banyak!"
        : "Kamu kalah — lawan selesai lebih dulu!";
      heading = "Kamu Kalah!";
      pillText = "Kamu Kalah";
      pillHit = false;
    }

    var rows = rawRows.map(function (item) {
      var isWin = Boolean(effectiveWinner && item.role === effectiveWinner);
      var tag = isTie ? "Seri" : (isWin ? "Menang" : "Kalah");
      var plTotal = item.pl.total || fallbackTotal;
      var plJoined = item.pl.finished ? plTotal : (item.pl.joined || 0);
      var plMoves = item.pl.moves || 0;
      var meta = item.pl.finished
        ? Game.formatTime(item.pl.elapsedMs)
        : (plJoined + "/" + plTotal + " keping");
      var statusText = item.pl.finished ? "Selesai" : "Belum selesai";
      return {
        name: item.pl.name,
        isMe: item.role === app.mp.role,
        isWin: isWin,
        tag: tag,
        color: item.pl.color || MP.PLAYER_COLORS[item.role],
        joined: plJoined,
        total: plTotal,
        moves: plMoves,
        finished: Boolean(item.pl.finished),
        elapsedMs: item.pl.elapsedMs || 0,
        meta: meta,
        statusText: statusText
      };
    });

    return {
      mode: "versus",
      isTimedOut: isTimedOut,
      isTie: isTie,
      effectiveWinner: effectiveWinner,
      kind: kind,
      badge: badge,
      sub: sub,
      heading: heading,
      pillText: pillText,
      pillHit: pillHit,
      rows: rows
    };
  }

  function renderMpResultBoard(room) {
    var summary = computeMpResultSummary(room);
    if (!summary) {
      els.mpResultBoard.hidden = true;
      els.mpVerdictBanner.hidden = true;
      return;
    }
    els.mpResultBoard.hidden = false;
    els.soloResultActions.hidden = true;
    els.mpResultActions.hidden = false;

    setMpVerdict(summary.kind, summary.badge, summary.sub, summary.heading);
    els.resultTargetPill.textContent = summary.pillText;
    els.resultTargetPill.classList.toggle("is-hit", summary.pillHit);
    els.resultTargetPill.classList.toggle("is-miss", !summary.pillHit);

    var html = '<div class="mp-summary-title">Ringkasan Pertandingan</div>';
    for (var i = 0; i < summary.rows.length; i++) {
      var row = summary.rows[i];
      var dotHtml = row.color
        ? '<span class="player-dot" style="background:' + escapeHtml(row.color) + '"></span>'
        : "";
      var tagHtml = summary.mode === "versus"
        ? '<span class="mp-result-tag">' + escapeHtml(row.tag) + "</span>"
        : "";
      var displayName = (summary.mode === "versus" && row.isWin ? "🏆 " : "") +
        escapeHtml(row.name) +
        (row.isMe ? " (Kamu)" : "");
      html +=
        '<div class="mp-result-row' + (row.isWin ? " is-winner" : "") + '">' +
        '<div class="mp-result-row-top">' +
        '<div class="mp-result-row-left">' +
        dotHtml +
        '<span class="mp-result-row-name">' + displayName + "</span>" +
        tagHtml +
        "</div>" +
        '<span class="mp-result-row-meta">' + escapeHtml(row.meta) + "</span>" +
        "</div>" +
        '<div class="mp-result-row-stats">' +
        "<span>" + row.joined + "/" + row.total + " keping • " + row.moves + " langkah</span>" +
        "<span>" + escapeHtml(row.statusText) + "</span>" +
        "</div>" +
        "</div>";
    }
    els.mpResultBoard.innerHTML = html;
  }

  function startMpCountdown(startAt) {
    clearCountdownTimer();
    app.mp.inCountdown = true;
    els.mpCountdown.hidden = false;

    function updateTick() {
      var rem = startAt - MP.getServerNow();
      if (rem <= 0) {
        els.mpCountdownNum.textContent = "Mulai!";
        clearInterval(app.mp.countdownTimer);
        app.mp.countdownTimer = 0;
        setTimeout(function () {
          app.mp.inCountdown = false;
          els.mpCountdown.hidden = true;
          if (app.state && !app.state.started) {
            app.state.started = true;
            app.timerStartMs = performance.now();
            app.lastTimerText = "";
          }
          if (app.mp.role === "p1" && app.mp.active) {
            MP.markPlaying(app.mp.code);
          }
          markDirty();
        }, 380);
        return;
      }
      var secs = Math.max(1, Math.ceil(rem / 1000));
      els.mpCountdownNum.textContent = String(secs);
    }

    updateTick();
    app.mp.countdownTimer = setInterval(updateTick, 120);
  }

  function serializeCoopBoard(completed) {
    var piecesArr = new Array(app.state.pieces.length);
    for (var i = 0; i < app.state.pieces.length; i++) {
      var p = app.state.pieces[i];
      piecesArr[i] = [
        Math.round(p.nx * 10000) / 10000,
        Math.round(p.ny * 10000) / 10000,
        p.groupId,
        p.z
      ];
    }
    app.mp.coopVersion++;
    return {
      version: app.mp.coopVersion,
      updatedBy: app.mp.role,
      moves: app.state.moves,
      completed: Boolean(completed),
      elapsedMs: Math.round(app.state.elapsedMs || 0),
      pieces: piecesArr
    };
  }

  function applyRemoteCoopBoard(board) {
    if (!app.state || !app.layout || !board || !Array.isArray(board.pieces)) return;
    if (board.updatedBy === app.mp.role) return;
    if ((board.version || 0) <= app.mp.coopVersion) return;

    app.mp.coopVersion = board.version;
    app.state.moves = board.moves || app.state.moves;

    var groups = {};
    var cellW = app.layout.cellW;
    var cellH = app.layout.cellH;
    var draggedGid = app.drag.groupId;

    for (var i = 0; i < app.state.pieces.length; i++) {
      var p = app.state.pieces[i];
      var rowData = board.pieces[i];
      if (!rowData) continue;
      if (draggedGid !== null && p.groupId === draggedGid) continue;
      p.nx = rowData[0];
      p.ny = rowData[1];
      p.groupId = rowData[2];
      p.z = rowData[3];
      p.snapAnim = null;
      if (p.z >= app.state.nextZ) app.state.nextZ = p.z + 1;
      if (!groups[p.groupId]) groups[p.groupId] = [];
      groups[p.groupId].push(p);
    }

    // Reconstruct every group's positions using local cellW/cellH anchored at the group's first piece
    // so joined pieces never gap across different mobile/desktop screen sizes.
    for (var gid in groups) {
      var members = groups[gid];
      var anchor = members[0];
      var ax = anchor.nx * app.layout.width;
      var ay = anchor.ny * app.layout.height;
      for (var j = 0; j < members.length; j++) {
        var mp = members[j];
        mp.x = ax + (mp.col - anchor.col) * cellW;
        mp.y = ay + (mp.row - anchor.row) * cellH;
      }
    }

    updatePlayHud();
    if (board.completed && !app.state.completed) {
      app.state.completed = true;
      app.state.elapsedMs = board.elapsedMs || app.state.elapsedMs;
      triggerCompletion(performance.now(), true);
    } else {
      markDirty();
    }
  }

  function applyRemoteCoopDrag(room) {
    if (!app.state || !app.layout || app.mp.mode !== "coop" || !room.coop || !room.coop.drags) return;
    var dragData = room.coop.drags[getOpponentRole()];
    if (!dragData || !Array.isArray(dragData.pieceIds)) return;
    if ((dragData.ts || 0) <= app.mp.lastRemoteBoardTs) return;
    if (MP && MP.getServerNow() - (dragData.ts || 0) > LOCK_TTL_MS) return;
    app.mp.lastRemoteBoardTs = dragData.ts || 0;

    var anchor = app.state.pieces[dragData.anchorId];
    if (!anchor) return;
    var ax = dragData.nx * app.layout.width;
    var ay = dragData.ny * app.layout.height;
    var cellW = app.layout.cellW;
    var cellH = app.layout.cellH;
    var topZ = app.state.nextZ++;

    for (var i = 0; i < dragData.pieceIds.length; i++) {
      var pid = dragData.pieceIds[i];
      var p = app.state.pieces[pid];
      if (!p) continue;
      if (app.drag.groupId !== null && p.groupId === app.drag.groupId) continue;
      p.x = ax + (p.col - anchor.col) * cellW;
      p.y = ay + (p.row - anchor.row) * cellH;
      p.z = topZ;
      p.snapAnim = null;
      Game.syncPieceNormalized(p, app.layout);
    }
    markDirty();
  }

  function startMpMatch(room) {
    var settings = room.settings || {};
    var match = room.match || {};
    var matchId = String(match.seed) + ":" + String(match.startAt);
    if (app.mp.startedMatchId === matchId) return;
    app.mp.startedMatchId = matchId;
    app.mp.mode = room.meta && room.meta.mode === "coop" ? "coop" : "versus";
    app.mp.coopVersion = 0;
    app.mp.lastRemoteBoardTs = 0;
    app.mp.timedOut = false;
    var matchStartRef = match.startAt || (MP.getServerNow() + 2500);
    app.mp.matchStartAt = matchStartRef + 380;

    var hasCustom = settings.imageId === "custom" && Boolean(settings.customPhotoData);
    var assetPromise;
    if (hasCustom) {
      assetPromise = loadDataUrlToCanvas(settings.customPhotoData).then(function (c) {
        return {
          canvas: c,
          previewSrc: settings.customPhotoData,
          name: "Foto Room",
          isCustom: true,
          imageId: "custom"
        };
      });
    } else {
      var bi = getBuiltinById(settings.imageId);
      assetPromise = loadSvgToCanvas(bi.src).then(function (c) {
        return {
          canvas: c,
          previewSrc: bi.src,
          name: bi.name,
          isCustom: false,
          imageId: bi.id
        };
      });
    }

    assetPromise
      .then(function (asset) {
        if (!app.mp.active) return;
        startSessionWithSource(
          asset.canvas,
          asset.previewSrc,
          asset.name,
          asset.isCustom,
          asset.imageId,
          {
            difficultyId: settings.difficultyId || "easy",
            seed: match.seed
          }
        );
        renderMpHudBars(room);
        startMpCountdown(matchStartRef);
        if (app.mp.mode === "versus") {
          MP.sendVersusProgress(app.mp.code, app.mp.role, 0, app.state.totalPieces, 0);
        }
      })
      .catch(function (err) {
        setLobbyFeedback(err && err.message ? err.message : "Gagal memuat gambar room.", false);
      });
  }

  function handleRoomSnapshot(room) {
    if (!app.mp.active) return;
    if (!room || !room.meta || !room.players || !room.players.p1) {
      if (!app.mp.leaving) {
        exitMpRoom("Room ditutup oleh host.");
      }
      return;
    }

    app.mp.room = room;
    app.mp.mode = room.meta.mode === "coop" ? "coop" : "versus";
    var status = room.meta.status;

    if (status === "lobby") {
      if (!els.screenLobby.hidden) {
        renderLobby(room);
      } else {
        stopLoopAndTimers();
        resetDrag();
        clearCountdownTimer();
        clearPieceBitmaps();
        app.state = null;
        app.celebrating = false;
        app.mp.startedMatchId = "";
        els.mpVersusBar.hidden = true;
        els.mpCoopBar.hidden = true;
        renderLobby(room);
        showScreen("lobby");
      }
      return;
    }

    if (status === "countdown" || status === "playing") {
      if (room.match && String(room.match.seed) + ":" + String(room.match.startAt) !== app.mp.startedMatchId) {
        startMpMatch(room);
        return;
      }
      if (
        app.mp.mode === "versus" &&
        room.match &&
        room.match.winnerRole &&
        room.match.winnerRole !== app.mp.role &&
        app.state &&
        !app.state.completed &&
        !els.screenPlay.hidden
      ) {
        handleMpVersusDefeat(room);
        return;
      }
      if (!els.screenPlay.hidden) {
        renderMpHudBars(room);
        if (app.mp.mode === "coop" && room.coop) {
          if (room.coop.board) applyRemoteCoopBoard(room.coop.board);
          applyRemoteCoopDrag(room);
          markDirty();
        }
      } else if (!els.screenResult.hidden) {
        renderMpResultBoard(room);
      }
      return;
    }

    if (status === "finished") {
      if (app.mp.mode === "coop" && room.coop && room.coop.board && !els.screenPlay.hidden) {
        if (room.coop.board.completed) {
          applyRemoteCoopBoard(room.coop.board);
        }
      }
      if (
        app.mp.mode === "versus" &&
        room.match &&
        room.match.winnerRole &&
        room.match.winnerRole !== app.mp.role &&
        app.state &&
        !app.state.completed &&
        !els.screenPlay.hidden
      ) {
        handleMpVersusDefeat(room);
      } else if (app.state && !app.state.completed && !els.screenPlay.hidden && !app.mp.timedOut) {
        handleMpTimeUp();
      } else if (!els.screenResult.hidden) {
        renderMpResultBoard(room);
      }
    }
  }

  function enterRoom(res) {
    app.mp.active = true;
    app.mp.code = res.code;
    app.mp.role = res.role;
    app.mp.mode = res.room.meta.mode === "coop" ? "coop" : "versus";
    app.mp.room = res.room;
    app.mp.startedMatchId = "";
    app.mp.leaving = false;
    app.mp.matchStartAt = 0;
    app.mp.timedOut = false;
    setLobbyFeedback("", true);
    renderLobby(res.room);
    showScreen("lobby");
    if (app.mp.unsubscribe) app.mp.unsubscribe();
    app.mp.unsubscribe = MP.subscribeRoom(res.code, handleRoomSnapshot);
    if (globalIdleWatcher) globalIdleWatcher.touch();
  }

  /* ---------------- Setup UI ---------------- */

  function setPhotoFeedback(text, isOk) {
    els.photoFeedback.textContent = text || "";
    els.photoFeedback.hidden = !text;
    els.photoFeedback.classList.toggle("is-ok", Boolean(isOk));
  }

  function renderImageCards() {
    var html = "";
    for (var i = 0; i < BUILTIN_IMAGES.length; i++) {
      var img = BUILTIN_IMAGES[i];
      var selected = app.selectedImageId === img.id;
      html +=
        '<button type="button" class="img-card' + (selected ? " is-selected" : "") + '"' +
        ' role="radio" aria-checked="' + (selected ? "true" : "false") + '"' +
        ' data-image-id="' + img.id + '">' +
        '<span class="img-thumb" style="background-image:url(\'' + img.src + '\')"></span>' +
        '<span class="img-card-meta">' +
        '<span class="img-card-title">' + img.name + "</span>" +
        '<span class="img-badge" aria-hidden="true">' + (selected ? "✓" : "") + "</span>" +
        "</span></button>";
    }

    if (app.customPhoto) {
      var customSel = app.selectedImageId === "custom";
      html +=
        '<button type="button" class="img-card' + (customSel ? " is-selected" : "") + '"' +
        ' role="radio" aria-checked="' + (customSel ? "true" : "false") + '"' +
        ' data-image-id="custom">' +
        '<span class="img-thumb is-custom" style="background-image:url(\'' + app.customPhoto.previewUrl + '\')"></span>' +
        '<span class="img-card-meta">' +
        '<span class="img-card-title">Foto Kamu</span>' +
        '<span class="img-badge" aria-hidden="true">' + (customSel ? "✓" : "") + "</span>" +
        "</span></button>";
    }

    els.imageGrid.innerHTML = html;
  }

  function renderLevelCards() {
    var html = "";
    for (var i = 0; i < Game.DIFFICULTIES.length; i++) {
      var d = Game.DIFFICULTIES[i];
      var selected = app.selectedDifficultyId === d.id;
      var best = getBestRecord(app.selectedImageId, d.id);
      var bestHtml = best
        ? '<span class="level-best">Rekor ' + Game.formatTime(best.ms) + "</span>"
        : "";
      var dims = (app.selectedImageId === "custom" && app.customPhoto)
        ? Game.computeGridDims(d.id, app.customPhoto.width, app.customPhoto.height)
        : { cols: d.gridSize, rows: d.gridSize };

      html +=
        '<button type="button" class="level-card' + (selected ? " is-selected" : "") + '"' +
        ' role="radio" aria-checked="' + (selected ? "true" : "false") + '"' +
        ' data-diff-id="' + d.id + '">' +
        '<span class="level-name">' + d.name + "</span>" +
        '<span class="level-sub">' + dims.cols + "×" + dims.rows + " • " + d.targetLabel + "</span>" +
        bestHtml +
        "</button>";
    }

    els.levelGrid.innerHTML = html;
  }

  function getSelectedBuiltin() {
    for (var i = 0; i < BUILTIN_IMAGES.length; i++) {
      if (BUILTIN_IMAGES[i].id === app.selectedImageId) return BUILTIN_IMAGES[i];
    }
    return BUILTIN_IMAGES[0];
  }

  /* ---------------- Image Loading & EXIF-aware Full Ratio Scaling ---------------- */

  function drawFullImageScaled(source, srcW, srcH, maxDim) {
    var scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    var outW = Math.max(1, Math.round(srcW * scale));
    var outH = Math.max(1, Math.round(srcH * scale));
    var c = document.createElement("canvas");
    c.width = outW;
    c.height = outH;
    var cctx = c.getContext("2d");
    cctx.drawImage(source, 0, 0, srcW, srcH, 0, 0, outW, outH);
    return c;
  }

  function loadSvgToCanvas(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement("canvas");
        c.width = MAX_IMAGE_DIM;
        c.height = MAX_IMAGE_DIM;
        var cctx = c.getContext("2d");
        cctx.fillStyle = "#FFFFFF";
        cctx.fillRect(0, 0, MAX_IMAGE_DIM, MAX_IMAGE_DIM);
        cctx.drawImage(img, 0, 0, MAX_IMAGE_DIM, MAX_IMAGE_DIM);
        resolve(c);
      };
      img.onerror = function () {
        reject(new Error("Gagal memuat ilustrasi bawaan."));
      };
      img.src = src;
    });
  }

  function decodeFileWithImgFallback(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          if (!img.naturalWidth || !img.naturalHeight) {
            throw new Error("Dimensi gambar tidak valid.");
          }
          var scaled = drawFullImageScaled(img, img.naturalWidth, img.naturalHeight, MAX_IMAGE_DIM);
          URL.revokeObjectURL(url);
          resolve(scaled);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("File gambar rusak atau tidak bisa dibaca."));
      };
      img.src = url;
    });
  }

  function loadCustomPhotoFile(file) {
    if (!file) return Promise.reject(new Error("Tidak ada file yang dipilih."));
    if (file.type && file.type.indexOf("image/") !== 0) {
      return Promise.reject(new Error("Pilih file gambar ya (JPG, PNG, WebP, dll)."));
    }

    var decodePromise;
    if (typeof window.createImageBitmap === "function") {
      decodePromise = window.createImageBitmap(file, { imageOrientation: "from-image" })
        .then(function (bitmap) {
          try {
            if (!bitmap.width || !bitmap.height) {
              throw new Error("Dimensi gambar tidak valid.");
            }
            return drawFullImageScaled(bitmap, bitmap.width, bitmap.height, MAX_IMAGE_DIM);
          } finally {
            if (bitmap && typeof bitmap.close === "function") {
              bitmap.close();
            }
          }
        })
        .catch(function () {
          return decodeFileWithImgFallback(file);
        });
    } else {
      decodePromise = decodeFileWithImgFallback(file);
    }

    return decodePromise.then(function (sqCanvas) {
      return new Promise(function (resolve, reject) {
        sqCanvas.toBlob(function (blob) {
          if (!blob) {
            disposeCanvas(sqCanvas);
            reject(new Error("Gagal menyiapkan pratinjau foto."));
            return;
          }
          resolve({
            canvas: sqCanvas,
            previewUrl: URL.createObjectURL(blob),
            width: sqCanvas.width,
            height: sqCanvas.height,
            name: "Foto Sendiri"
          });
        }, "image/jpeg", 0.9);
      });
    });
  }

  function handlePhotoInputChange() {
    var file = els.inputPhoto.files && els.inputPhoto.files[0];
    els.inputPhoto.value = "";
    if (!file) return;

    setPhotoFeedback("Memproses foto...", true);
    els.btnUploadPhoto.disabled = true;

    loadCustomPhotoFile(file)
      .then(function (photo) {
        revokeCustomPhoto();
        app.customPhoto = photo;
        app.selectedImageId = "custom";
        setPhotoFeedback("Foto siap dipakai!", true);
        renderImageCards();
        renderLevelCards();
      })
      .catch(function (err) {
        setPhotoFeedback(err && err.message ? err.message : "File tidak bisa dibaca.", false);
      })
      .finally(function () {
        els.btnUploadPhoto.disabled = false;
      });
  }

  /* ---------------- Layout & Piece Bitmaps ---------------- */

  function computeLayout(width, height, cols, rows, imgW, imgH) {
    var pad = 10;
    var isLandscape = width >= height * 1.15;
    var safeW = imgW && imgW > 0 ? imgW : 1;
    var safeH = imgH && imgH > 0 ? imgH : 1;
    var aspect = safeW / safeH;
    var puzzleW, puzzleH;

    // Keep full assembled puzzle comfortable with generous open tabletop space around pieces.
    if (Math.abs(aspect - 1) <= 0.01) {
      var sq = isLandscape
        ? Math.floor(Math.min(width * 0.46, height * 0.66, 440))
        : Math.floor(Math.min(width * 0.7, height * 0.44, 320));
      sq = Math.max(140, sq);
      puzzleW = sq;
      puzzleH = sq;
    } else {
      var maxW = isLandscape ? Math.min(width * 0.5, 480) : Math.min(width * 0.74, 340);
      var maxH = isLandscape ? Math.min(height * 0.66, 440) : Math.min(height * 0.48, 340);
      var fitScale = Math.min(maxW / safeW, maxH / safeH);
      puzzleW = Math.max(100, Math.round(safeW * fitScale));
      puzzleH = Math.max(100, Math.round(safeH * fitScale));
    }

    var cellW = puzzleW / cols;
    var cellH = puzzleH / rows;
    var refMax = width >= 720 ? 112 : 84;
    var refPad = width >= 720 ? 12 : 10;
    var refScale = Math.min(refMax / safeW, refMax / safeH);
    var refW = Math.max(36, Math.round(safeW * refScale));
    var refH = Math.max(36, Math.round(safeH * refScale));

    return {
      width: width,
      height: height,
      isLandscape: isLandscape,
      puzzleW: puzzleW,
      puzzleH: puzzleH,
      puzzleSize: Math.max(puzzleW, puzzleH),
      cellW: cellW,
      cellH: cellH,
      cellSize: Math.min(cellW, cellH),
      mat: {
        x: pad,
        y: pad,
        w: Math.max(100, width - pad * 2),
        h: Math.max(100, height - pad * 2)
      },
      refW: refW,
      refH: refH,
      refExclude: {
        x: 0,
        y: 0,
        w: refW + refPad * 2 + 10,
        h: refH + refPad * 2 + 10
      }
    };
  }

  function applyRefPreviewSize(layout) {
    if (!layout || !els.btnRefPreview) return;
    if (layout.refW && layout.refH) {
      els.btnRefPreview.style.width = layout.refW + "px";
      els.btnRefPreview.style.height = layout.refH + "px";
    }
  }

  function resizeCanvasToContainer() {
    var rect = els.canvasWrap.getBoundingClientRect();
    var w = Math.max(200, Math.floor(rect.width));
    var h = Math.max(200, Math.floor(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    app.dpr = dpr;
    els.canvas.width = Math.round(w * dpr);
    els.canvas.height = Math.round(h * dpr);
    return { width: w, height: h };
  }

  function rebuildPieceBitmaps() {
    clearPieceBitmaps();
    if (!app.sourceCanvas || !app.edgeMap || !app.layout || !app.state) return;

    var rows = app.state.rows;
    var cols = app.state.cols;
    var cellW = app.layout.cellW;
    var cellH = app.layout.cellH;
    var bitmaps = new Array(app.state.totalPieces);
    var idx = 0;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var edges = Shapes.getPieceEdges(app.edgeMap, r, c);
        bitmaps[idx] = Shapes.renderPieceCanvas(
          app.sourceCanvas,
          cols,
          rows,
          r,
          c,
          cellW,
          cellH,
          app.dpr,
          edges,
          false
        );
        idx++;
      }
    }

    app.pieceBitmaps = bitmaps;
  }

  /* ---------------- Game Lifecycle ---------------- */

  function isPieceVisible(p, groupSizes) {
    if (!app.edgesOnly || !app.state) return true;
    var size = groupSizes ? groupSizes[p.groupId] : (Game.isPieceInJoinedGroup(app.state, p) ? 2 : 1);
    if (size >= 2) return true;
    return Game.isEdgePiece(p, app.state.rows, app.state.cols);
  }

  function hasUnjoinedEdgePieces() {
    if (!app.state) return false;
    var sizes = Game.getGroupSizes(app.state);
    for (var i = 0; i < app.state.pieces.length; i++) {
      var p = app.state.pieces[i];
      if (sizes[p.groupId] === 1 && Game.isEdgePiece(p, app.state.rows, app.state.cols)) return true;
    }
    return false;
  }

  function syncToolbarButtons() {
    if (app.mp.active) {
      app.edgesOnly = false;
    }
    els.btnEdges.hidden = Boolean(app.mp.active);
    els.btnEdges.classList.toggle("is-active", app.edgesOnly);
    els.btnEdges.setAttribute("aria-pressed", app.edgesOnly ? "true" : "false");
    els.btnRefToggle.classList.toggle("is-active", app.refVisible);
    els.btnRefToggle.setAttribute("aria-pressed", app.refVisible ? "true" : "false");
    els.btnRefPreview.hidden = !app.refVisible;
  }

  function updatePlayHud() {
    if (!app.state) return;
    var joined = Game.getJoinedPieceCount(app.state);
    els.hudProgress.textContent = joined + "/" + app.state.totalPieces;

    var limitMs = getActiveLimitMs();
    var elapsed = app.state.started ? app.state.elapsedMs : 0;
    var remainingMs = Math.max(0, limitMs - elapsed);
    var displayMs = Math.ceil(remainingMs / 1000) * 1000;
    var timeText = "⏱ " + Game.formatTime(displayMs);
    els.hudTarget.textContent = app.mp.active
      ? app.state.difficulty.mpLimitLabel
      : Game.formatTarget(app.state.difficulty.targetSeconds);
    if (timeText !== app.lastTimerText || app.state.completed) {
      els.hudTimer.textContent = timeText;
      app.lastTimerText = timeText;
    }

    var isUrgent = app.state.started && !app.state.completed && remainingMs > 15000 && remainingMs <= 30000;
    var isCritical = app.state.started && !app.state.completed && remainingMs <= 15000;
    els.timerWrap.classList.remove("is-over");
    els.timerWrap.classList.add("is-countdown");
    els.timerWrap.classList.toggle("is-urgent", isUrgent);
    els.timerWrap.classList.toggle("is-critical", isCritical);
    els.canvasWrap.classList.toggle("is-time-critical", isCritical);
  }

  function startSessionWithSource(sourceCanvas, previewSrc, imageName, isCustom, imageId, opts) {
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();
    if (globalIdleWatcher) globalIdleWatcher.touch();

    if (sourceCanvas !== app.sourceCanvas) {
      clearSourceCanvas();
      app.sourceCanvas = sourceCanvas;
    }

    app.activePreviewSrc = previewSrc;
    app.activeImageName = imageName;
    app.isCustomActive = isCustom;
    app.activeImageId = imageId;
    app.celebrating = false;
    app.completeStartMs = 0;
    app.completeFrom = null;
    app.timerStartMs = 0;
    app.lastTimerText = "";
    app.edgesOnly = false;
    app.refVisible = true;
    app.lastResult = null;
    els.shareFeedback.textContent = "";

    els.refThumbImg.src = previewSrc;
    els.refModalImg.src = previewSrc;

    var diffId = (opts && opts.difficultyId) || app.selectedDifficultyId;
    var seed = opts && opts.seed;
    var diff = Game.getDifficulty(diffId);
    var dims = Game.computeGridDims(diff.id, sourceCanvas.width, sourceCanvas.height);
    app.state = Game.createGameState(diff.id, seed, dims);
    app.edgeMap = Shapes.createEdgeMap(dims.rows, dims.cols, seed);

    if (!app.mp.active) {
      els.mpVersusBar.hidden = true;
      els.mpCoopBar.hidden = true;
      els.soloResultActions.hidden = false;
      els.mpResultActions.hidden = true;
      els.mpResultBoard.hidden = true;
    }

    showScreen("play");
    syncToolbarButtons();

    var size = resizeCanvasToContainer();
    app.layout = computeLayout(size.width, size.height, dims.cols, dims.rows, sourceCanvas.width, sourceCanvas.height);
    applyRefPreviewSize(app.layout);
    rebuildPieceBitmaps();
    Game.scatterTrayPieces(app.state, app.layout, seed);
    updatePlayHud();
    markDirty();
  }

  function launchGame() {
    els.btnStart.disabled = true;
    setPhotoFeedback("", true);

    var useCustom = app.selectedImageId === "custom" && app.customPhoto;
    var promise;

    if (useCustom) {
      promise = Promise.resolve({
        canvas: app.customPhoto.canvas,
        previewSrc: app.customPhoto.previewUrl,
        name: app.customPhoto.name,
        isCustom: true,
        imageId: "custom"
      });
    } else {
      var img = getSelectedBuiltin();
      promise = loadSvgToCanvas(img.src).then(function (c) {
        return {
          canvas: c,
          previewSrc: img.src,
          name: img.name,
          isCustom: false,
          imageId: img.id
        };
      });
    }

    promise
      .then(function (asset) {
        startSessionWithSource(asset.canvas, asset.previewSrc, asset.name, asset.isCustom, asset.imageId);
      })
      .catch(function (err) {
        setPhotoFeedback(err && err.message ? err.message : "Gagal memulai puzzle.", false);
      })
      .finally(function () {
        els.btnStart.disabled = false;
      });
  }

  function handleResize() {
    if (els.screenPlay.hidden || !app.state) return;
    if (app.resizeTimer) clearTimeout(app.resizeTimer);
    app.resizeTimer = setTimeout(function () {
      app.resizeTimer = 0;
      if (els.screenPlay.hidden || !app.state) return;
      var prevLayout = app.layout;
      var size = resizeCanvasToContainer();
      app.layout = computeLayout(
        size.width,
        size.height,
        app.state.cols,
        app.state.rows,
        app.sourceCanvas ? app.sourceCanvas.width : 1,
        app.sourceCanvas ? app.sourceCanvas.height : 1
      );
      applyRefPreviewSize(app.layout);
      rebuildPieceBitmaps();
      Game.recomputePositionsOnResize(app.state, app.layout, prevLayout);
      markDirty();
    }, 60);
  }

  /* ---------------- Rendering ---------------- */

  function drawRoundedRect(targetCtx, x, y, w, h, r) {
    targetCtx.beginPath();
    targetCtx.roundRect(x, y, w, h, r);
  }

  function drawFrame(nowMs) {
    if (!app.layout || !app.state) return false;

    var dpr = app.dpr;
    var w = app.layout.width;
    var h = app.layout.height;
    var puzzleW = app.layout.puzzleW;
    var puzzleH = app.layout.puzzleH;
    var cellW = app.layout.cellW;
    var cellH = app.layout.cellH;

    // Freeform tabletop mat: zero board box, zero grid lines.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var hasActiveAnim = false;

    if (app.celebrating && app.sourceCanvas) {
      var cElapsed = nowMs - app.completeStartMs;
      var moveT = Math.min(1, cElapsed / 380);
      var ease = 1 - Math.pow(1 - moveT, 3);
      var from = app.completeFrom || { cx: w / 2, cy: h / 2 };
      var cx = from.cx + (w / 2 - from.cx) * ease;
      var cy = from.cy + (h / 2 - from.cy) * ease;
      var outlineFade = Math.max(0, 1 - cElapsed / OUTLINE_FADE_MS);
      var pulse = cElapsed < 360 ? 1 + Math.sin((cElapsed / 360) * Math.PI) * 0.03 : 1;

      if (cElapsed < CELEBRATE_MS) hasActiveAnim = true;

      if (outlineFade <= 0.01) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(pulse, pulse);
        drawRoundedRect(ctx, -puzzleW / 2, -puzzleH / 2, puzzleW, puzzleH, 12);
        ctx.shadowColor = "rgba(48, 43, 53, 0.22)";
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.clip();
        ctx.drawImage(app.sourceCanvas, -puzzleW / 2, -puzzleH / 2, puzzleW, puzzleH);
        ctx.restore();
        drawCelebrationSparkles(cElapsed, { x: cx - puzzleW / 2, y: cy - puzzleH / 2, w: puzzleW, h: puzzleH });
        return hasActiveAnim;
      }

      // Cross-fade completed pieces into the seamless artwork centered on mat.
      var dx = cx - from.cx;
      var dy = cy - from.cy;
      var allPieces = app.state.pieces;
      ctx.save();
      ctx.translate(dx, dy);
      for (var cp = 0; cp < allPieces.length; cp++) {
        var pieceDone = allPieces[cp];
        var bmpDone = app.pieceBitmaps[pieceDone.id];
        if (!bmpDone) continue;
        ctx.drawImage(
          bmpDone.canvas,
          pieceDone.x - bmpDone.totalW / 2,
          pieceDone.y - bmpDone.totalH / 2,
          bmpDone.totalW,
          bmpDone.totalH
        );
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 1 - outlineFade;
      ctx.drawImage(app.sourceCanvas, cx - puzzleW / 2, cy - puzzleH / 2, puzzleW, puzzleH);
      ctx.restore();
      drawCelebrationSparkles(cElapsed, { x: cx - puzzleW / 2, y: cy - puzzleH / 2, w: puzzleW, h: puzzleH });
      return true;
    }

    var groupSizes = Game.getGroupSizes(app.state);
    var sorted = app.state.pieces.slice().sort(function (a, b) {
      return a.z - b.z;
    });

    for (var k = 0; k < sorted.length; k++) {
      var p = sorted[k];
      if (!isPieceVisible(p, groupSizes)) continue;
      var bmp = app.pieceBitmaps[p.id];
      if (!bmp) continue;

      var drawX = p.x;
      var drawY = p.y;
      if (p.snapAnim) {
        var t = Math.min(1, (nowMs - p.snapAnim.startMs) / p.snapAnim.durationMs);
        var sEase = 1 - Math.pow(1 - t, 3);
        drawX += p.snapAnim.ox * (1 - sEase);
        drawY += p.snapAnim.oy * (1 - sEase);
        if (t >= 1) {
          p.snapAnim = null;
        } else {
          hasActiveAnim = true;
        }
      }

      var isDragged = app.drag.groupId !== null && p.groupId === app.drag.groupId;
      var oppLock = getOpponentLock();
      var isOppLocked = Boolean(oppLock && oppLock.pieceIds.indexOf(p.id) >= 0);
      ctx.save();
      ctx.translate(drawX, drawY);
      if (isDragged) {
        ctx.shadowColor = "rgba(48, 43, 53, 0.34)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 8;
      } else if (isOppLocked) {
        ctx.shadowColor = oppLock.color || "#8E9BFF";
        ctx.shadowBlur = 14;
      } else if (groupSizes[p.groupId] === 1) {
        ctx.shadowColor = "rgba(48, 43, 53, 0.16)";
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 3;
      }

      ctx.drawImage(bmp.canvas, -bmp.totalW / 2, -bmp.totalH / 2, bmp.totalW, bmp.totalH);
      if (isOppLocked) {
        ctx.strokeStyle = oppLock.color || "#8E9BFF";
        ctx.lineWidth = 3;
        ctx.strokeRect(-cellW * 0.48, -cellH * 0.48, cellW * 0.96, cellH * 0.96);
      }
      ctx.restore();

      // Subtle mint pulse right after snapping to a neighbor.
      if (p.snapFlashAt > 0 && nowMs - p.snapFlashAt < SNAP_GLOW_MS) {
        var gt = (nowMs - p.snapFlashAt) / SNAP_GLOW_MS;
        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.strokeStyle = "rgba(117, 213, 200, " + (1 - gt) * 0.85 + ")";
        ctx.lineWidth = 3.5;
        ctx.strokeRect(-cellW * 0.48, -cellH * 0.48, cellW * 0.96, cellH * 0.96);
        ctx.restore();
        hasActiveAnim = true;
      }
    }

    return hasActiveAnim;
  }

  function drawCelebrationSparkles(elapsed, board) {
    var colors = ["#FF6B8A", "#FFD166", "#75D5C8", "#8E9BFF"];
    var progress = Math.min(1, elapsed / CELEBRATE_MS);
    var alpha = 1 - Math.pow(progress, 2);
    var cx = board.x + board.w / 2;
    var cy = board.y + board.h / 2;
    var baseSize = Math.max(board.w, board.h);

    ctx.save();
    ctx.globalAlpha = alpha;
    for (var i = 0; i < 16; i++) {
      var angle = (i / 16) * Math.PI * 2;
      var dist = baseSize * (0.28 + progress * 0.34);
      var sx = cx + Math.cos(angle) * dist;
      var sy = cy + Math.sin(angle) * dist;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(sx, sy, 6 * (1 - progress * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function tick(nowMs) {
    app.rafId = 0;
    var keepLooping = false;

    if (app.state && app.state.started && !app.state.completed && !els.screenPlay.hidden) {
      if (app.mp.active && app.mp.matchStartAt > 0) {
        app.state.elapsedMs = Math.max(0, MP.getServerNow() - app.mp.matchStartAt);
        if (app.state.elapsedMs >= getMpLimitMs()) {
          handleMpTimeUp();
          return;
        }
      } else {
        app.state.elapsedMs = nowMs - app.timerStartMs;
        if (app.state.elapsedMs >= getSoloLimitMs()) {
          handleSoloTimeUp();
          return;
        }
      }
      updatePlayHud();
      keepLooping = true;
    }

    if (app.dirty || app.celebrating) {
      app.dirty = false;
      var hasAnim = drawFrame(nowMs);
      if (hasAnim) {
        app.dirty = true;
        keepLooping = true;
      }
    }

    if (keepLooping) {
      app.rafId = requestAnimationFrame(tick);
    }
  }

  function markDirty() {
    app.dirty = true;
    if (!app.rafId) {
      app.rafId = requestAnimationFrame(tick);
    }
  }

  /* ---------------- Pointer Hit-Testing & Drag ---------------- */

  function getCanvasPoint(e) {
    var rect = els.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function hitTestPiece(px, py) {
    if (!app.state) return null;
    var groupSizes = Game.getGroupSizes(app.state);
    var candidates = [];
    for (var i = 0; i < app.state.pieces.length; i++) {
      var candidate = app.state.pieces[i];
      if (isPieceVisible(candidate, groupSizes)) candidates.push(candidate);
    }
    candidates.sort(function (a, b) {
      return b.z - a.z;
    });

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Exact path hit first (topmost piece wins).
    for (var j = 0; j < candidates.length; j++) {
      var p = candidates[j];
      var bmp = app.pieceBitmaps[p.id];
      if (!bmp) continue;
      var lx = px - (p.x - bmp.totalW / 2);
      var ly = py - (p.y - bmp.totalH / 2);
      if (lx >= 0 && ly >= 0 && lx <= bmp.totalW && ly <= bmp.totalH) {
        if (ctx.isPointInPath(bmp.path, lx, ly)) {
          ctx.restore();
          return p;
        }
      }
    }

    // Finger-tolerance pass using widened stroke around piece outline.
    ctx.lineWidth = 18;
    for (var k = 0; k < candidates.length; k++) {
      var p2 = candidates[k];
      var bmp2 = app.pieceBitmaps[p2.id];
      if (!bmp2) continue;
      var lx2 = px - (p2.x - bmp2.totalW / 2);
      var ly2 = py - (p2.y - bmp2.totalH / 2);
      if (lx2 >= -10 && ly2 >= -10 && lx2 <= bmp2.totalW + 10 && ly2 <= bmp2.totalH + 10) {
        if (ctx.isPointInStroke(bmp2.path, lx2, ly2)) {
          ctx.restore();
          return p2;
        }
      }
    }

    ctx.restore();
    return null;
  }

  function onPointerDown(e) {
    if (!app.state || app.state.completed || app.celebrating || app.mp.inCountdown) return;
    if (app.drag.pointerId !== null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    var pt = getCanvasPoint(e);
    var hit = hitTestPiece(pt.x, pt.y);
    if (!hit) return;
    if (isGroupLockedByOpponent(hit.groupId)) return;

    e.preventDefault();
    app.drag.pointerId = e.pointerId;
    app.drag.piece = hit;
    app.drag.groupId = hit.groupId;
    app.drag.startX = pt.x;
    app.drag.startY = pt.y;
    app.drag.lastX = pt.x;
    app.drag.lastY = pt.y;
    app.drag.moved = false;

    Game.bringGroupToFront(app.state, hit.groupId);
    if (app.mp.active && app.mp.mode === "coop") {
      var lockedIds = Game.getGroupPieces(app.state, hit.groupId).map(function (p) { return p.id; });
      var myPl = app.mp.room && app.mp.room.players && app.mp.room.players[app.mp.role];
      MP.setCoopLock(
        app.mp.code,
        app.mp.role,
        lockedIds,
        myPl ? myPl.name : "Pemain",
        myPl ? myPl.color : MP.PLAYER_COLORS[app.mp.role]
      );
    }
    els.canvas.classList.add("is-dragging");
    try {
      els.canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      // Some environments throw if pointer is not active; drag still cleans up on pointerup.
    }
    markDirty();
  }

  function onPointerMove(e) {
    if (e.pointerId !== app.drag.pointerId || app.drag.groupId === null || !app.layout) return;
    e.preventDefault();

    var pt = getCanvasPoint(e);
    if (!app.drag.moved) {
      if (Math.hypot(pt.x - app.drag.startX, pt.y - app.drag.startY) < DRAG_START_PX) {
        return;
      }
      app.drag.moved = true;
      if (!app.state.started) {
        app.state.started = true;
        app.timerStartMs = performance.now();
        app.lastTimerText = "";
      }
    }

    var dx = pt.x - app.drag.lastX;
    var dy = pt.y - app.drag.lastY;
    app.drag.lastX = pt.x;
    app.drag.lastY = pt.y;
    Game.moveGroupBy(app.state, app.drag.groupId, dx, dy, app.layout);

    if (app.mp.active && app.mp.mode === "coop" && app.drag.piece) {
      var now = performance.now();
      if (now - app.mp.lastDragSentMs >= DRAG_THROTTLE_MS) {
        app.mp.lastDragSentMs = now;
        var gp = Game.getGroupPieces(app.state, app.drag.groupId);
        MP.sendCoopDrag(app.mp.code, app.mp.role, {
          pieceIds: gp.map(function (p) { return p.id; }),
          anchorId: app.drag.piece.id,
          nx: app.drag.piece.nx,
          ny: app.drag.piece.ny
        });
      }
    }
    markDirty();
  }

  function finishDrag(e, cancelled) {
    if (e.pointerId !== app.drag.pointerId || app.drag.groupId === null) return;

    var gid = app.drag.groupId;
    var didMove = app.drag.moved;
    resetDrag();

    if (app.mp.active && app.mp.mode === "coop") {
      MP.clearCoopLock(app.mp.code, app.mp.role);
    }

    if (!cancelled && didMove && app.state && !app.state.completed) {
      var now = performance.now();
      app.state.moves++;
      var snap = Game.trySnapGroup(app.state, gid, app.layout, now);
      if (snap.merged && app.edgesOnly && !hasUnjoinedEdgePieces()) {
        app.edgesOnly = false;
        syncToolbarButtons();
      }
      updatePlayHud();

      if (app.mp.active && app.mp.mode === "versus" && snap.merged) {
        MP.sendVersusProgress(
          app.mp.code,
          app.mp.role,
          Game.getJoinedPieceCount(app.state),
          app.state.totalPieces,
          app.state.moves
        );
      }

      if (app.mp.active && app.mp.mode === "coop") {
        MP.sendCoopBoard(app.mp.code, serializeCoopBoard(app.state.completed));
      }

      if (app.state.completed) {
        triggerCompletion(now, false);
      }
    }

    markDirty();
  }

  /* ---------------- Completion & Result ---------------- */

  function triggerCompletion(nowMs, fromRemote) {
    if (app.state.started && !fromRemote) {
      app.state.elapsedMs = Math.max(0, nowMs - app.timerStartMs);
    }
    updatePlayHud();
    var bounds = Game.getGroupBounds(app.state.pieces, app.layout.cellW, app.layout.cellH);
    app.completeFrom = { cx: bounds.cx, cy: bounds.cy };
    app.celebrating = true;
    app.completeStartMs = nowMs;
    markDirty();

    var recResult = app.mp.active
      ? { isNew: false, best: null }
      : saveBestRecord(
        app.activeImageId,
        app.state.difficulty.id,
        app.state.elapsedMs,
        app.state.moves
      );

    if (app.mp.active && app.mp.mode === "versus") {
      MP.sendVersusFinish(
        app.mp.code,
        app.mp.role,
        app.state.elapsedMs,
        app.state.moves,
        app.state.totalPieces
      );
    }

    var targetHit = Game.isTargetMet(app.state.elapsedMs, app.state.difficulty);
    app.lastResult = {
      imageId: app.activeImageId,
      imageName: app.activeImageName,
      isCustom: app.isCustomActive,
      previewSrc: app.activePreviewSrc,
      difficulty: app.state.difficulty,
      pieceCount: app.state.totalPieces,
      elapsedMs: app.state.elapsedMs,
      moves: app.state.moves,
      targetHit: targetHit,
      isNewRecord: recResult.isNew,
      best: recResult.best
    };

    app.resultTimeout = setTimeout(function () {
      app.resultTimeout = 0;
      showResultScreen();
    }, CELEBRATE_MS);
  }

  function handleSoloTimeUp() {
    if (app.mp.active || !app.state || app.state.completed) return;
    app.state.completed = true;
    app.state.elapsedMs = getSoloLimitMs();
    resetDrag();
    updatePlayHud();
    var joined = Game.getJoinedPieceCount(app.state);
    app.lastResult = {
      imageId: app.activeImageId,
      imageName: app.activeImageName,
      isCustom: app.isCustomActive,
      previewSrc: app.activePreviewSrc,
      difficulty: app.state.difficulty,
      pieceCount: app.state.totalPieces,
      joinedCount: joined,
      elapsedMs: app.state.elapsedMs,
      moves: app.state.moves,
      targetHit: false,
      timedOut: true,
      isNewRecord: false,
      best: null
    };
    showResultScreen();
  }

  function handleMpTimeUp() {
    if (!app.mp.active || app.mp.timedOut || !app.state || app.state.completed) return;
    app.mp.timedOut = true;
    app.state.completed = true;
    app.state.elapsedMs = getMpLimitMs();
    resetDrag();
    if (app.mp.mode === "coop") {
      MP.clearCoopLock(app.mp.code, app.mp.role);
    }
    var joined = Game.getJoinedPieceCount(app.state);
    if (app.mp.mode === "versus") {
      MP.sendVersusProgress(app.mp.code, app.mp.role, joined, app.state.totalPieces, app.state.moves);
    }
    if (app.mp.role === "p1") {
      MP.markFinished(app.mp.code);
    }
    updatePlayHud();
    app.lastResult = {
      imageId: app.activeImageId,
      imageName: app.activeImageName,
      isCustom: app.isCustomActive,
      previewSrc: app.activePreviewSrc,
      difficulty: app.state.difficulty,
      pieceCount: app.state.totalPieces,
      joinedCount: joined,
      elapsedMs: app.state.elapsedMs,
      moves: app.state.moves,
      targetHit: false,
      timedOut: true,
      isNewRecord: false,
      best: null
    };
    showResultScreen();
  }

  function handleMpVersusDefeat(room) {
    if (!app.mp.active || !app.state || app.state.completed) return;
    app.state.completed = true;
    var elapsedMs = app.mp.matchStartAt > 0
      ? Math.max(0, MP.getServerNow() - app.mp.matchStartAt)
      : Math.max(0, performance.now() - app.timerStartMs);
    app.state.elapsedMs = elapsedMs;
    resetDrag();
    updatePlayHud();
    var joined = Game.getJoinedPieceCount(app.state);
    MP.sendVersusProgress(app.mp.code, app.mp.role, joined, app.state.totalPieces, app.state.moves);
    app.lastResult = {
      imageId: app.activeImageId,
      imageName: app.activeImageName,
      isCustom: app.isCustomActive,
      previewSrc: app.activePreviewSrc,
      difficulty: app.state.difficulty,
      pieceCount: app.state.totalPieces,
      joinedCount: joined,
      elapsedMs: elapsedMs,
      moves: app.state.moves,
      targetHit: false,
      timedOut: false,
      defeated: true,
      winnerRole: room.match && room.match.winnerRole,
      isNewRecord: false,
      best: null
    };
    showResultScreen();
  }

  function showResultScreen() {
    var r = app.lastResult;
    if (!r) return;

    els.resultHeading.textContent = (!app.mp.active && r.timedOut) ? "Waktu Habis!" : "Puzzle Utuh!";
    els.mpVerdictBanner.hidden = true;
    els.resultImage.src = r.previewSrc;
    els.resLevel.textContent = r.difficulty.name;
    els.resPieces.textContent = (r.defeated || r.timedOut)
      ? (r.joinedCount + "/" + r.pieceCount + " keping")
      : (r.pieceCount + " keping");
    els.resTime.textContent = r.timedOut
      ? ("Habis (" + (app.mp.active ? r.difficulty.mpLimitLabel : r.difficulty.targetLabel) + ")")
      : Game.formatTime(r.elapsedMs);
    els.resTarget.textContent = app.mp.active
      ? r.difficulty.mpLimitLabel
      : r.difficulty.targetLabel;
    els.resMoves.textContent = String(r.moves);

    if (r.isCustom) {
      els.resBest.textContent = "Tanpa rekor";
    } else if (r.best) {
      els.resBest.textContent = Game.formatTime(r.best.ms);
    } else {
      els.resBest.textContent = "-";
    }

    els.resultTargetPill.textContent = r.timedOut
      ? "Waktu habis, coba lagi ya!"
      : (r.targetHit ? "Target tercapai!" : "Target terlewati, tetap semangat!");
    els.resultTargetPill.classList.toggle("is-hit", r.targetHit);
    els.resultTargetPill.classList.toggle("is-miss", !r.targetHit);

    if (r.isCustom) {
      els.resultRecordBanner.hidden = true;
    } else if (r.isNewRecord) {
      els.resultRecordBanner.textContent = "Rekor terbaik baru untuk gambar & tingkat ini!";
      els.resultRecordBanner.hidden = false;
    } else {
      els.resultRecordBanner.hidden = true;
    }

    els.shareFeedback.textContent = "";
    if (app.mp.active) {
      renderMpResultBoard(app.mp.room);
    } else {
      els.mpResultBoard.hidden = true;
      els.soloResultActions.hidden = false;
      els.mpResultActions.hidden = true;
    }
    showScreen("result");
  }

  /* ---------------- Story Card 1080x1920 & Share ---------------- */

  function fitFont(targetCtx, text, fontWeight, family, maxSize, maxWidth) {
    var size = maxSize;
    while (size > 20) {
      targetCtx.font = fontWeight + " " + size + 'px "' + family + '", sans-serif';
      if (targetCtx.measureText(text).width <= maxWidth) {
        return size;
      }
      size -= 2;
    }
    return size;
  }

  function loadStoryFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('700 68px "Fredoka"'),
      document.fonts.load('600 34px "Fredoka"'),
      document.fonts.load('700 32px "Nunito"'),
      document.fonts.load('600 28px "Nunito"')
    ]).catch(function () {
      // Proceed with fallback fonts if browser font API rejects.
    }).then(function () {
      return document.fonts.ready;
    });
  }

  function createStoryCardBlob() {
    var r = app.lastResult;
    if (!r || !app.sourceCanvas) {
      return Promise.reject(new Error("Hasil puzzle belum siap."));
    }

    return loadStoryFonts().then(function () {
      var W = 1080;
      var H = 1920;
      var c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      var g = c.getContext("2d");

      // Background cream + dotted pattern matching brand
      g.fillStyle = "#FFF6E9";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(142, 155, 255, 0.22)";
      for (var dy = 36; dy < H; dy += 56) {
        for (var dx = 36; dx < W; dx += 56) {
          g.beginPath();
          g.arc(dx, dy, 6, 0, Math.PI * 2);
          g.fill();
        }
      }

      var mpSummary = app.mp.active && app.mp.room ? computeMpResultSummary(app.mp.room) : null;
      if (mpSummary) {
        // Multiplayer Victory / Defeat + Post-Match Summary Story Card
        var mpCardX = 64;
        var mpCardY = 76;
        var mpCardW = W - 128;
        var mpCardH = H - 210;
        g.fillStyle = "#FFD166";
        drawRoundedRect(g, mpCardX, mpCardY + 18, mpCardW, mpCardH, 48);
        g.fill();
        g.fillStyle = "#FFFFFF";
        drawRoundedRect(g, mpCardX, mpCardY, mpCardW, mpCardH, 48);
        g.fill();
        g.lineWidth = 8;
        g.strokeStyle = "#302B35";
        g.stroke();

        // Brand pill
        g.fillStyle = "#FFD166";
        drawRoundedRect(g, W / 2 - 110, mpCardY + 38, 220, 58, 29);
        g.fill();
        g.lineWidth = 5;
        g.strokeStyle = "#302B35";
        g.stroke();
        g.fillStyle = "#302B35";
        g.font = '700 32px "Fredoka", sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("gabutin", W / 2, mpCardY + 68);

        // Victory / Defeat / Draw Banner
        var bannerX = mpCardX + 56;
        var bannerY = mpCardY + 118;
        var bannerW = mpCardW - 112;
        var bannerH = 148;
        var bannerFill = mpSummary.kind === "is-victory"
          ? "#75D5C8"
          : (mpSummary.kind === "is-defeat" ? "#FFD3DC" : "#FFD166");
        g.fillStyle = "#302B35";
        drawRoundedRect(g, bannerX, bannerY + 8, bannerW, bannerH, 30);
        g.fill();
        g.fillStyle = bannerFill;
        drawRoundedRect(g, bannerX, bannerY, bannerW, bannerH, 30);
        g.fill();
        g.lineWidth = 6;
        g.strokeStyle = "#302B35";
        g.stroke();

        g.fillStyle = "#302B35";
        var hSize = fitFont(g, mpSummary.heading, "700", "Fredoka", 52, bannerW - 48);
        g.font = "700 " + hSize + 'px "Fredoka", sans-serif';
        g.fillText(mpSummary.heading, W / 2, bannerY + 56);

        var sSize = fitFont(g, mpSummary.sub, "700", "Nunito", 28, bannerW - 48);
        g.font = "700 " + sSize + 'px "Nunito", sans-serif';
        g.fillText(mpSummary.sub, W / 2, bannerY + 108);

        // Artwork fitted cleanly inside 520x520 slot
        var mpSlotSize = 520;
        var mpSlotX = (W - mpSlotSize) / 2;
        var mpSlotY = mpCardY + 292;
        var mpSrcW = app.sourceCanvas.width || 1;
        var mpSrcH = app.sourceCanvas.height || 1;
        var mpArtScale = Math.min(mpSlotSize / mpSrcW, mpSlotSize / mpSrcH);
        var mpDrawW = Math.round(mpSrcW * mpArtScale);
        var mpDrawH = Math.round(mpSrcH * mpArtScale);
        var mpImgX = Math.round(mpSlotX + (mpSlotSize - mpDrawW) / 2);
        var mpImgY = Math.round(mpSlotY + (mpSlotSize - mpDrawH) / 2);
        g.save();
        drawRoundedRect(g, mpImgX, mpImgY, mpDrawW, mpDrawH, 30);
        g.clip();
        g.drawImage(app.sourceCanvas, mpImgX, mpImgY, mpDrawW, mpDrawH);
        g.restore();
        g.lineWidth = 8;
        g.strokeStyle = "#302B35";
        drawRoundedRect(g, mpImgX, mpImgY, mpDrawW, mpDrawH, 30);
        g.stroke();

        // Mode & Difficulty pill
        var modePillText = (mpSummary.mode === "coop" ? "Mode Barengan" : "Mode Versus") +
          " • " + r.difficulty.name + " (" + r.pieceCount + " keping) • Batas " + r.difficulty.mpLimitLabel;
        var mpPillSize = fitFont(g, modePillText, "700", "Fredoka", 28, bannerW - 36);
        g.font = "700 " + mpPillSize + 'px "Fredoka", sans-serif';
        var mpPillW = Math.min(bannerW, g.measureText(modePillText).width + 64);
        var mpPillY = mpCardY + 838;
        g.fillStyle = "#FFF6E9";
        drawRoundedRect(g, W / 2 - mpPillW / 2, mpPillY, mpPillW, 58, 29);
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = "#302B35";
        g.stroke();
        g.fillStyle = "#302B35";
        g.fillText(modePillText, W / 2, mpPillY + 30);

        // Post-Match Summary header & rows
        var sumX = mpCardX + 56;
        var sumW = mpCardW - 112;
        var sumTitleY = mpCardY + 926;
        g.textAlign = "left";
        g.globalAlpha = 0.72;
        g.font = '700 24px "Fredoka", sans-serif';
        g.fillStyle = "#302B35";
        g.fillText("RINGKASAN PERTANDINGAN", sumX + 6, sumTitleY + 12);
        g.globalAlpha = 1;

        var rowStartY = sumTitleY + 38;
        var rowH = 144;
        var rowGap = 20;
        for (var mr = 0; mr < mpSummary.rows.length; mr++) {
          var mRow = mpSummary.rows[mr];
          var ry = rowStartY + mr * (rowH + rowGap);

          if (mRow.isWin) {
            g.fillStyle = "#302B35";
            drawRoundedRect(g, sumX, ry + 6, sumW, rowH, 26);
            g.fill();
          }
          g.fillStyle = mRow.isWin ? "#75D5C8" : "#FFF6E9";
          drawRoundedRect(g, sumX, ry, sumW, rowH, 26);
          g.fill();
          g.lineWidth = 5;
          g.strokeStyle = "#302B35";
          g.stroke();

          // Top row: dot + name + status tag | right meta
          var cursorX = sumX + 26;
          if (mRow.color) {
            g.beginPath();
            g.arc(cursorX + 12, ry + 48, 12, 0, Math.PI * 2);
            g.fillStyle = mRow.color;
            g.fill();
            g.lineWidth = 3;
            g.strokeStyle = "#302B35";
            g.stroke();
            cursorX += 38;
          }

          g.textAlign = "right";
          g.fillStyle = "#302B35";
          var metaSize = fitFont(g, mRow.meta, "700", "Fredoka", 32, 220);
          g.font = "700 " + metaSize + 'px "Fredoka", sans-serif';
          var metaW = g.measureText(mRow.meta).width;
          g.fillText(mRow.meta, sumX + sumW - 26, ry + 48);

          var tagPad = 24;
          var hasTag = mpSummary.mode === "versus" && mRow.tag;
          var tagW = 0;
          if (hasTag) {
            g.font = '700 22px "Fredoka", sans-serif';
            tagW = g.measureText(mRow.tag).width + tagPad;
          }

          var rowLabel = mRow.name + (mRow.isMe ? " (Kamu)" : "");
          var maxNameW = Math.max(120, (sumX + sumW - 26 - metaW - 24) - cursorX - (hasTag ? tagW + 14 : 0));
          var nSize = fitFont(g, rowLabel, "700", "Fredoka", 34, maxNameW);
          g.font = "700 " + nSize + 'px "Fredoka", sans-serif';
          g.textAlign = "left";
          g.fillText(rowLabel, cursorX, ry + 48);
          var drawnNameW = Math.min(maxNameW, g.measureText(rowLabel).width);

          if (hasTag) {
            var tx = cursorX + drawnNameW + 14;
            var ty = ry + 30;
            g.fillStyle = "#FFFFFF";
            drawRoundedRect(g, tx, ty, tagW, 36, 18);
            g.fill();
            g.lineWidth = 3;
            g.strokeStyle = "#302B35";
            g.stroke();
            g.fillStyle = "#302B35";
            g.textAlign = "center";
            g.font = '700 22px "Fredoka", sans-serif';
            g.fillText(mRow.tag, tx + tagW / 2, ty + 19);
          }

          // Bottom row: keping + langkah | status
          g.globalAlpha = 0.78;
          g.fillStyle = "#302B35";
          g.textAlign = "left";
          g.font = '700 26px "Nunito", sans-serif';
          g.fillText(mRow.joined + "/" + mRow.total + " keping • " + mRow.moves + " langkah", sumX + 26, ry + 102);
          g.textAlign = "right";
          g.fillText(mRow.statusText, sumX + sumW - 26, ry + 102);
          g.globalAlpha = 1;
        }

        // 3-column Match Stat Boxes
        var mpStats = [
          { label: "Tingkat", val: r.difficulty.name },
          { label: "Waktu", val: r.timedOut ? "Habis" : Game.formatTime(r.elapsedMs) },
          { label: "Langkah", val: r.moves + " langkah" }
        ];
        var mGridY = mpCardY + 1320;
        var mBoxGap = 20;
        var mBoxW = (sumW - mBoxGap * 2) / 3;
        var mBoxH = 120;
        g.textAlign = "center";
        for (var ms = 0; ms < mpStats.length; ms++) {
          var mbx = sumX + ms * (mBoxW + mBoxGap);
          g.fillStyle = "#FFF6E9";
          drawRoundedRect(g, mbx, mGridY, mBoxW, mBoxH, 24);
          g.fill();
          g.lineWidth = 5;
          g.strokeStyle = "#302B35";
          g.stroke();

          g.fillStyle = "#302B35";
          g.globalAlpha = 0.72;
          g.font = '700 22px "Nunito", sans-serif';
          g.fillText(mpStats[ms].label.toUpperCase(), mbx + mBoxW / 2, mGridY + 38);
          g.globalAlpha = 1;

          var mvSize = fitFont(g, mpStats[ms].val, "700", "Fredoka", 34, mBoxW - 28);
          g.font = "700 " + mvSize + 'px "Fredoka", sans-serif';
          g.fillText(mpStats[ms].val, mbx + mBoxW / 2, mGridY + 80);
        }

        // Footer site label outside card
        g.fillStyle = "#302B35";
        g.font = '700 32px "Fredoka", sans-serif';
        g.fillText("gabutin  •  " + SITE_URL, W / 2, H - 64);

        return new Promise(function (resolve, reject) {
          c.toBlob(function (blob) {
            disposeCanvas(c);
            if (!blob) {
              reject(new Error("Gagal membuat gambar PNG."));
              return;
            }
            resolve(blob);
          }, "image/png");
        });
      }

      // Main card container
      var cardX = 64;
      var cardY = 86;
      var cardW = W - 128;
      var cardH = H - 230;
      g.fillStyle = "#FFD166";
      drawRoundedRect(g, cardX, cardY + 18, cardW, cardH, 48);
      g.fill();
      g.fillStyle = "#FFFFFF";
      drawRoundedRect(g, cardX, cardY, cardW, cardH, 48);
      g.fill();
      g.lineWidth = 8;
      g.strokeStyle = "#302B35";
      g.stroke();

      // Brand pill
      g.fillStyle = "#FFD166";
      drawRoundedRect(g, W / 2 - 116, cardY + 46, 232, 62, 31);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = "#302B35";
      g.stroke();
      g.fillStyle = "#302B35";
      g.font = '700 34px "Fredoka", sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("gabutin", W / 2, cardY + 78);

      // Title
      var titleSize = fitFont(g, "Gabutin Puzzle", "700", "Fredoka", 76, cardW - 100);
      g.font = "700 " + titleSize + 'px "Fredoka", sans-serif';
      g.fillStyle = "#302B35";
      g.fillText("Gabutin Puzzle", W / 2, cardY + 178);

      // Completed artwork fitted cleanly inside 780x780 slot without distortion or cropping
      var slotSize = 780;
      var slotX = (W - slotSize) / 2;
      var slotY = cardY + 240;
      var srcW = app.sourceCanvas.width || 1;
      var srcH = app.sourceCanvas.height || 1;
      var artScale = Math.min(slotSize / srcW, slotSize / srcH);
      var drawW = Math.round(srcW * artScale);
      var drawH = Math.round(srcH * artScale);
      var imgX = Math.round(slotX + (slotSize - drawW) / 2);
      var imgY = Math.round(slotY + (slotSize - drawH) / 2);
      g.save();
      drawRoundedRect(g, imgX, imgY, drawW, drawH, 34);
      g.clip();
      g.drawImage(app.sourceCanvas, imgX, imgY, drawW, drawH);
      g.restore();
      g.lineWidth = 8;
      g.strokeStyle = "#302B35";
      drawRoundedRect(g, imgX, imgY, drawW, drawH, 34);
      g.stroke();

      // Target status pill
      var statusText = r.timedOut
        ? "Waktu habis, coba lagi ya!"
        : (r.targetHit ? "Target tercapai!" : "Target terlewati, tetap semangat!");
      var statusSize = fitFont(g, statusText, "600", "Fredoka", 36, cardW - 180);
      g.font = "600 " + statusSize + 'px "Fredoka", sans-serif';
      var pillW = Math.min(cardW - 110, g.measureText(statusText).width + 88);
      var pillY = slotY + slotSize + 44;
      g.fillStyle = r.timedOut ? "#FF6B8A" : (r.targetHit ? "#75D5C8" : "#FFD166");
      drawRoundedRect(g, W / 2 - pillW / 2, pillY, pillW, 74, 37);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = "#302B35";
      g.stroke();
      g.fillStyle = "#302B35";
      g.fillText(statusText, W / 2, pillY + 38);

      // Big finish time
      var timeText = r.timedOut ? "Waktu Habis" : Game.formatTime(r.elapsedMs);
      var timeSize = fitFont(g, timeText, "700", "Fredoka", 92, cardW - 120);
      g.font = "700 " + timeSize + 'px "Fredoka", sans-serif';
      g.fillStyle = "#FF6B8A";
      g.fillText(timeText, W / 2, pillY + 148);

      // 2x2 Stats Grid
      var stats = [
        { label: "Tingkat", val: r.difficulty.name },
        {
          label: "Keping",
          val: r.timedOut ? (r.joinedCount + "/" + r.pieceCount + " keping") : (r.pieceCount + " keping")
        },
        { label: "Target", val: r.difficulty.targetLabel },
        { label: "Langkah", val: r.moves + " langkah" }
      ];
      var gridX = cardX + 64;
      var gridY = pillY + 216;
      var boxGap = 26;
      var boxW = (cardW - 128 - boxGap) / 2;
      var boxH = 112;

      for (var i = 0; i < stats.length; i++) {
        var col = i % 2;
        var row = Math.floor(i / 2);
        var bx = gridX + col * (boxW + boxGap);
        var by = gridY + row * (boxH + boxGap);

        g.fillStyle = "#FFF6E9";
        drawRoundedRect(g, bx, by, boxW, boxH, 24);
        g.fill();
        g.lineWidth = 5;
        g.strokeStyle = "#302B35";
        g.stroke();

        g.fillStyle = "#302B35";
        g.globalAlpha = 0.72;
        g.font = '700 24px "Nunito", sans-serif';
        g.fillText(stats[i].label.toUpperCase(), bx + boxW / 2, by + 34);
        g.globalAlpha = 1;

        var vSize = fitFont(g, stats[i].val, "700", "Fredoka", 38, boxW - 36);
        g.font = "700 " + vSize + 'px "Fredoka", sans-serif';
        g.fillText(stats[i].val, bx + boxW / 2, by + 76);
      }

      // Footer site label outside card
      g.fillStyle = "#302B35";
      g.font = '700 32px "Fredoka", sans-serif';
      g.fillText("gabutin  •  " + SITE_URL, W / 2, H - 72);

      return new Promise(function (resolve, reject) {
        c.toBlob(function (blob) {
          disposeCanvas(c);
          if (!blob) {
            reject(new Error("Gagal membuat gambar PNG."));
            return;
          }
          resolve(blob);
        }, "image/png");
      });
    });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function setShareFeedback(text, isOk) {
    els.shareFeedback.textContent = text || "";
    els.shareFeedback.classList.toggle("is-ok", Boolean(isOk));
  }

  function handleSaveStory() {
    els.btnSaveStory.disabled = true;
    setShareFeedback("Menyiapkan kartu story...", true);

    createStoryCardBlob()
      .then(function (blob) {
        downloadBlob(blob, "gabutin-puzzle-story.png");
        setShareFeedback("Kartu story tersimpan!", true);
      })
      .catch(function (err) {
        setShareFeedback(err && err.message ? err.message : "Gagal menyimpan kartu.", false);
      })
      .finally(function () {
        els.btnSaveStory.disabled = false;
      });
  }

  function handleShareStory() {
    els.btnShareStory.disabled = true;
    setShareFeedback("Menyiapkan kartu story...", true);

    createStoryCardBlob()
      .then(function (blob) {
        var file = new File([blob], "gabutin-puzzle-story.png", { type: "image/png" });
        var shareText = "Aku baru nyelesain Gabutin Puzzle!";
        var shareSummary = app.mp.active && app.mp.room ? computeMpResultSummary(app.mp.room) : null;
        if (shareSummary) {
          shareText = shareSummary.heading + " — " + shareSummary.sub +
            " (" + (shareSummary.mode === "coop" ? "Barengan" : "Versus") +
            ", " + app.lastResult.difficulty.name + ")";
        }
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          return navigator.share({
            files: [file],
            title: "Gabutin Puzzle",
            text: shareText
          }).then(function () {
            setShareFeedback("", true);
          }).catch(function (err) {
            if (err && err.name === "AbortError") {
              setShareFeedback("", true);
              return;
            }
            downloadBlob(blob, "gabutin-puzzle-story.png");
            setShareFeedback("Kartu story diunduh karena share tidak tersedia.", true);
          });
        }
        downloadBlob(blob, "gabutin-puzzle-story.png");
        setShareFeedback("Perangkat belum dukung share file — kartu diunduh!", true);
      })
      .catch(function (err) {
        setShareFeedback(err && err.message ? err.message : "Gagal membagikan kartu.", false);
      })
      .finally(function () {
        els.btnShareStory.disabled = false;
      });
  }

  /* ---------------- Event Binding ---------------- */

  els.imageGrid.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-image-id]");
    if (!btn) return;
    app.selectedImageId = btn.getAttribute("data-image-id");
    setPhotoFeedback("", true);
    renderImageCards();
    renderLevelCards();
  });

  els.levelGrid.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-diff-id]");
    if (!btn) return;
    app.selectedDifficultyId = btn.getAttribute("data-diff-id");
    renderLevelCards();
  });

  els.btnUploadPhoto.addEventListener("click", function () {
    els.inputPhoto.click();
  });

  els.inputPhoto.addEventListener("change", handlePhotoInputChange);
  els.btnStart.addEventListener("click", launchGame);

  els.btnPlayBack.addEventListener("click", function () {
    if (app.mp.active) {
      exitMpRoom("");
      return;
    }
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();
    app.state = null;
    app.celebrating = false;
    showScreen("setup");
  });

  els.btnEdges.addEventListener("click", function () {
    if (app.mp.active || !app.state || app.state.completed || app.celebrating) return;
    resetDrag();
    app.edgesOnly = !app.edgesOnly;
    syncToolbarButtons();
    markDirty();
  });

  els.btnRefToggle.addEventListener("click", function () {
    app.refVisible = !app.refVisible;
    syncToolbarButtons();
  });

  els.btnTidy.addEventListener("click", function () {
    if (!app.state || !app.layout || app.state.completed || app.celebrating || app.mp.inCountdown) return;
    resetDrag();
    Game.scatterTrayPieces(app.state, app.layout, undefined, { edgesOnly: app.edgesOnly });
    if (app.mp.active && app.mp.mode === "coop") {
      MP.sendCoopBoard(app.mp.code, serializeCoopBoard(false));
    }
    markDirty();
  });

  els.btnRefPreview.addEventListener("click", function () {
    els.refModal.hidden = false;
  });

  els.btnCloseRef.addEventListener("click", function () {
    els.refModal.hidden = true;
  });

  els.refModal.addEventListener("click", function (e) {
    if (e.target === els.refModal) els.refModal.hidden = true;
  });

  els.canvas.addEventListener("pointerdown", onPointerDown);
  els.canvas.addEventListener("pointermove", onPointerMove);
  els.canvas.addEventListener("pointerup", function (e) { finishDrag(e, false); });
  els.canvas.addEventListener("pointercancel", function (e) { finishDrag(e, true); });
  els.canvas.addEventListener("lostpointercapture", function (e) { finishDrag(e, true); });

  window.addEventListener("resize", handleResize);
  window.addEventListener("orientationchange", handleResize);

  els.btnPlayAgain.addEventListener("click", function () {
    if (!app.sourceCanvas) {
      launchGame();
      return;
    }
    startSessionWithSource(
      app.sourceCanvas,
      app.activePreviewSrc,
      app.activeImageName,
      app.isCustomActive,
      app.activeImageId
    );
  });

  els.btnChangeLevel.addEventListener("click", function () {
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();
    app.state = null;
    app.celebrating = false;
    showScreen("setup");
  });

  els.btnChangeImage.addEventListener("click", function () {
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();
    clearSourceCanvas();
    revokeCustomPhoto();
    els.refThumbImg.removeAttribute("src");
    els.refModalImg.removeAttribute("src");
    els.resultImage.removeAttribute("src");
    if (app.selectedImageId === "custom") {
      app.selectedImageId = BUILTIN_IMAGES[0].id;
    }
    app.state = null;
    app.lastResult = null;
    app.celebrating = false;
    setPhotoFeedback("", true);
    showScreen("setup");
  });

  els.btnSaveStory.addEventListener("click", handleSaveStory);
  els.btnShareStory.addEventListener("click", handleShareStory);

  /* ---------------- Multiplayer Events ---------------- */

  els.modeSoloBtn.addEventListener("click", function () { setSetupTab("solo"); });
  els.modeMpBtn.addEventListener("click", function () { setSetupTab("mp"); });

  els.mpSubmodeGrid.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-mp-mode]");
    if (!btn) return;
    app.mp.selectedSubmode = btn.getAttribute("data-mp-mode");
    syncMpSubmodeCards();
  });

  els.mpRoomCode.addEventListener("input", function () {
    els.mpRoomCode.value = MP.normalizeCode(els.mpRoomCode.value);
  });

  els.btnCreateRoom.addEventListener("click", function () {
    if (!MP) return;
    var name = MP.sanitizeName(els.mpPlayerName.value, "Host");
    saveNickname(name);
    els.btnCreateRoom.disabled = true;
    setMpSetupFeedback("Membuat room...", true);
    MP.createRoom({
      playerName: name,
      mode: app.mp.selectedSubmode,
      imageId: app.selectedImageId === "custom" ? BUILTIN_IMAGES[0].id : app.selectedImageId,
      difficultyId: app.selectedDifficultyId
    }).then(function (res) {
      setMpSetupFeedback("", true);
      enterRoom(res);
    }).catch(function (err) {
      setMpSetupFeedback(err && err.message ? err.message : "Gagal membuat room.", false);
    }).finally(function () {
      els.btnCreateRoom.disabled = false;
    });
  });

  els.btnJoinRoom.addEventListener("click", function () {
    if (!MP) return;
    var code = MP.normalizeCode(els.mpRoomCode.value);
    var name = MP.sanitizeName(els.mpPlayerName.value, "Teman");
    saveNickname(name);
    els.btnJoinRoom.disabled = true;
    setMpSetupFeedback("Bergabung ke room...", true);
    MP.joinRoom({ code: code, playerName: name })
      .then(function (res) {
        setMpSetupFeedback("", true);
        enterRoom(res);
      })
      .catch(function (err) {
        setMpSetupFeedback(err && err.message ? err.message : "Gagal bergabung ke room.", false);
      })
      .finally(function () {
        els.btnJoinRoom.disabled = false;
      });
  });

  els.btnLobbyLeave.addEventListener("click", function () {
    exitMpRoom("");
  });

  els.btnCopyLink.addEventListener("click", function () {
    if (!app.mp.code || !MP) return;
    var url = MP.getShareUrl(app.mp.code);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        setLobbyFeedback("Link room tersalin! Kirim ke temanmu.", true);
      }).catch(function () {
        setLobbyFeedback("Salin kode: " + app.mp.code, true);
      });
    } else {
      setLobbyFeedback("Salin kode: " + app.mp.code, true);
    }
  });

  els.lobbySubmodeGrid.addEventListener("click", function (e) {
    if (app.mp.role !== "p1" || !app.mp.active) return;
    var btn = e.target.closest("[data-lobby-mode]");
    if (!btn) return;
    MP.updateSettings(app.mp.code, { mode: btn.getAttribute("data-lobby-mode") });
  });

  els.lobbyImageGrid.addEventListener("click", function (e) {
    if (app.mp.role !== "p1" || !app.mp.active) return;
    var btn = e.target.closest("[data-lobby-img]");
    if (!btn) return;
    var imgId = btn.getAttribute("data-lobby-img");
    if (imgId === "custom") {
      MP.updateSettings(app.mp.code, { imageId: "custom" });
    } else {
      MP.updateSettings(app.mp.code, { imageId: imgId });
    }
  });

  els.lobbyLevelGrid.addEventListener("click", function (e) {
    if (app.mp.role !== "p1" || !app.mp.active) return;
    var btn = e.target.closest("[data-lobby-diff]");
    if (!btn) return;
    MP.updateSettings(app.mp.code, { difficultyId: btn.getAttribute("data-lobby-diff") });
  });

  els.btnLobbyUpload.addEventListener("click", function () {
    if (app.mp.role !== "p1" || !app.mp.active) return;
    els.inputLobbyPhoto.click();
  });

  els.inputLobbyPhoto.addEventListener("change", function () {
    var file = els.inputLobbyPhoto.files && els.inputLobbyPhoto.files[0];
    els.inputLobbyPhoto.value = "";
    if (!file || app.mp.role !== "p1" || !app.mp.active) return;
    setLobbyFeedback("Memproses foto untuk room...", true);
    els.btnLobbyUpload.disabled = true;
    loadCustomPhotoFile(file)
      .then(function (photo) {
        var compressed = compressCanvasForRoom(photo.canvas);
        URL.revokeObjectURL(photo.previewUrl);
        disposeCanvas(photo.canvas);
        return MP.updateSettings(app.mp.code, {
          imageId: "custom",
          customPhoto: compressed
        });
      })
      .then(function () {
        setLobbyFeedback("Foto room siap!", true);
      })
      .catch(function (err) {
        setLobbyFeedback(err && err.message ? err.message : "Gagal memuat foto.", false);
      })
      .finally(function () {
        els.btnLobbyUpload.disabled = false;
      });
  });

  els.btnLobbyReady.addEventListener("click", function () {
    if (!app.mp.active || app.mp.role !== "p2" || !app.mp.room) return;
    var cur = Boolean(app.mp.room.players.p2 && app.mp.room.players.p2.ready);
    MP.setReady(app.mp.code, "p2", !cur);
  });

  els.btnLobbyStart.addEventListener("click", function () {
    if (!app.mp.active || app.mp.role !== "p1" || !app.mp.room) return;
    var p2 = app.mp.room.players.p2;
    if (!p2 || !p2.ready) return;
    els.btnLobbyStart.disabled = true;
    MP.startMatch(app.mp.code).catch(function (err) {
      setLobbyFeedback(err && err.message ? err.message : "Gagal memulai match.", false);
      els.btnLobbyStart.disabled = false;
    });
  });

  els.btnBackLobby.addEventListener("click", function () {
    if (!app.mp.active) {
      showScreen("setup");
      return;
    }
    MP.returnToLobby(app.mp.code);
  });

  els.btnLeaveRoomResult.addEventListener("click", function () {
    exitMpRoom("");
  });

  window.addEventListener("beforeunload", function () {
    if (app.mp.active && MP) {
      MP.leaveRoom(app.mp.code, app.mp.role);
    }
    stopLoopAndTimers();
    clearPieceBitmaps();
    clearSourceCanvas();
    revokeCustomPhoto();
  });

  // Init
  els.mpPlayerName.value = loadNickname();
  syncMpSubmodeCards();
  renderImageCards();
  renderLevelCards();

  if (window.GabutinIdle) {
    globalIdleWatcher = window.GabutinIdle.create({
      isActive: function () {
        return app.mp.active || !els.screenPlay.hidden || !els.screenResult.hidden;
      },
      onTimeout: function () {
        if (app.mp.active) {
          exitMpRoom("Koneksi diputus otomatis karena tidak ada aktivitas selama 15 menit.");
          window.GabutinIdle.showNotice("Sesi multiplayer diputus karena tidak aktif selama 15 menit.");
        } else {
          stopLoopAndTimers();
          resetDrag();
          clearPieceBitmaps();
          app.state = null;
          app.celebrating = false;
          showScreen("setup");
          window.GabutinIdle.showNotice("Sesi puzzle dijeda otomatis karena tidak aktif selama 15 menit.");
        }
      }
    });
    globalIdleWatcher.start();
  }

  try {
    var params = new URLSearchParams(window.location.search);
    var urlRoom = MP ? MP.normalizeCode(params.get("room")) : "";
    if (urlRoom.length === 5) {
      setSetupTab("mp");
      els.mpRoomCode.value = urlRoom;
      setMpSetupFeedback("Kode room terdeteksi! Isi namamu lalu ketuk Gabung.", true);
    }
  } catch (err) {
    // Ignore malformed query string.
  }
})();
