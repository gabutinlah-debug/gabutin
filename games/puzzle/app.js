(function () {
  "use strict";

  var SITE_URL = "gabutin.pages.dev";
  var STORAGE_KEY = "gabutin-puzzle-records-v1";
  var MAX_IMAGE_DIM = 1000;
  var DRAG_START_PX = 4;
  var CELEBRATE_MS = 950;
  var OUTLINE_FADE_MS = 520;
  var SNAP_GLOW_MS = 380;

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

  var els = {
    screenSetup: document.getElementById("screen-setup"),
    screenPlay: document.getElementById("screen-play"),
    screenResult: document.getElementById("screen-result"),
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
    canvasWrap: document.getElementById("canvas-wrap"),
    canvas: document.getElementById("puzzle-canvas"),
    resultTargetPill: document.getElementById("result-target-pill"),
    resultImage: document.getElementById("result-image"),
    resLevel: document.getElementById("res-level"),
    resPieces: document.getElementById("res-pieces"),
    resTime: document.getElementById("res-time"),
    resTarget: document.getElementById("res-target"),
    resMoves: document.getElementById("res-moves"),
    resBest: document.getElementById("res-best"),
    resultRecordBanner: document.getElementById("result-record-banner"),
    btnSaveStory: document.getElementById("btn-save-story"),
    btnShareStory: document.getElementById("btn-share-story"),
    shareFeedback: document.getElementById("share-feedback"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnChangeLevel: document.getElementById("btn-change-level"),
    btnChangeImage: document.getElementById("btn-change-image"),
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
    }
  };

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
    els.screenPlay.hidden = name !== "play";
    els.screenResult.hidden = name !== "result";
    if (name !== "play") {
      els.refModal.hidden = true;
    }
    if (name === "setup") {
      renderLevelCards();
      renderImageCards();
    }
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
      refExclude: {
        x: 0,
        y: 0,
        w: refW + refPad * 2 + 10,
        h: refH + refPad * 2 + 10
      }
    };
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
    els.btnEdges.classList.toggle("is-active", app.edgesOnly);
    els.btnEdges.setAttribute("aria-pressed", app.edgesOnly ? "true" : "false");
    els.btnRefToggle.classList.toggle("is-active", app.refVisible);
    els.btnRefToggle.setAttribute("aria-pressed", app.refVisible ? "true" : "false");
    els.btnRefPreview.hidden = !app.refVisible;
  }

  function updatePlayHud() {
    if (!app.state) return;
    els.hudTarget.textContent = Game.formatTarget(app.state.difficulty.targetSeconds);
    var joined = Game.getJoinedPieceCount(app.state);
    els.hudProgress.textContent = joined + "/" + app.state.totalPieces;

    var timeText = Game.formatTime(app.state.elapsedMs);
    if (timeText !== app.lastTimerText || app.state.completed) {
      els.hudTimer.textContent = timeText;
      app.lastTimerText = timeText;
    }

    var isOver = app.state.elapsedMs > app.state.difficulty.targetSeconds * 1000;
    els.timerWrap.classList.toggle("is-over", isOver);
  }

  function startSessionWithSource(sourceCanvas, previewSrc, imageName, isCustom, imageId) {
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();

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

    var diff = Game.getDifficulty(app.selectedDifficultyId);
    var dims = Game.computeGridDims(diff.id, sourceCanvas.width, sourceCanvas.height);
    app.state = Game.createGameState(diff.id, undefined, dims);
    app.edgeMap = Shapes.createEdgeMap(dims.rows, dims.cols);

    showScreen("play");
    syncToolbarButtons();

    var size = resizeCanvasToContainer();
    app.layout = computeLayout(size.width, size.height, dims.cols, dims.rows, sourceCanvas.width, sourceCanvas.height);
    rebuildPieceBitmaps();
    Game.scatterTrayPieces(app.state, app.layout);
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
      ctx.save();
      ctx.translate(drawX, drawY);
      if (isDragged) {
        ctx.shadowColor = "rgba(48, 43, 53, 0.34)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 8;
      } else if (groupSizes[p.groupId] === 1) {
        ctx.shadowColor = "rgba(48, 43, 53, 0.16)";
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 3;
      }

      ctx.drawImage(bmp.canvas, -bmp.totalW / 2, -bmp.totalH / 2, bmp.totalW, bmp.totalH);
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
      app.state.elapsedMs = nowMs - app.timerStartMs;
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
    if (!app.state || app.state.completed || app.celebrating) return;
    if (app.drag.pointerId !== null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    var pt = getCanvasPoint(e);
    var hit = hitTestPiece(pt.x, pt.y);
    if (!hit) return;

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
    markDirty();
  }

  function finishDrag(e, cancelled) {
    if (e.pointerId !== app.drag.pointerId || app.drag.groupId === null) return;

    var gid = app.drag.groupId;
    var didMove = app.drag.moved;
    resetDrag();

    if (!cancelled && didMove && app.state && !app.state.completed) {
      var now = performance.now();
      app.state.moves++;
      var snap = Game.trySnapGroup(app.state, gid, app.layout, now);
      if (snap.merged && app.edgesOnly && !hasUnjoinedEdgePieces()) {
        app.edgesOnly = false;
        syncToolbarButtons();
      }
      updatePlayHud();

      if (app.state.completed) {
        triggerCompletion(now);
      }
    }

    markDirty();
  }

  /* ---------------- Completion & Result ---------------- */

  function triggerCompletion(nowMs) {
    if (app.state.started) {
      app.state.elapsedMs = Math.max(0, nowMs - app.timerStartMs);
    }
    updatePlayHud();
    var bounds = Game.getGroupBounds(app.state.pieces, app.layout.cellW, app.layout.cellH);
    app.completeFrom = { cx: bounds.cx, cy: bounds.cy };
    app.celebrating = true;
    app.completeStartMs = nowMs;
    markDirty();

    var recResult = saveBestRecord(
      app.activeImageId,
      app.state.difficulty.id,
      app.state.elapsedMs,
      app.state.moves
    );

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

  function showResultScreen() {
    var r = app.lastResult;
    if (!r) return;

    els.resultImage.src = r.previewSrc;
    els.resLevel.textContent = r.difficulty.name;
    els.resPieces.textContent = r.pieceCount + " keping";
    els.resTime.textContent = Game.formatTime(r.elapsedMs);
    els.resTarget.textContent = r.difficulty.targetLabel;
    els.resMoves.textContent = String(r.moves);

    if (r.isCustom) {
      els.resBest.textContent = "Tanpa rekor";
    } else if (r.best) {
      els.resBest.textContent = Game.formatTime(r.best.ms);
    } else {
      els.resBest.textContent = "-";
    }

    els.resultTargetPill.textContent = r.targetHit
      ? "Target tercapai!"
      : "Target terlewati, tetap semangat!";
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
      var statusText = r.targetHit ? "Target tercapai!" : "Target terlewati, tetap semangat!";
      var statusSize = fitFont(g, statusText, "600", "Fredoka", 36, cardW - 180);
      g.font = "600 " + statusSize + 'px "Fredoka", sans-serif';
      var pillW = Math.min(cardW - 110, g.measureText(statusText).width + 88);
      var pillY = slotY + slotSize + 44;
      g.fillStyle = r.targetHit ? "#75D5C8" : "#FFD166";
      drawRoundedRect(g, W / 2 - pillW / 2, pillY, pillW, 74, 37);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = "#302B35";
      g.stroke();
      g.fillStyle = "#302B35";
      g.fillText(statusText, W / 2, pillY + 38);

      // Big finish time
      var timeText = Game.formatTime(r.elapsedMs);
      var timeSize = fitFont(g, timeText, "700", "Fredoka", 92, cardW - 120);
      g.font = "700 " + timeSize + 'px "Fredoka", sans-serif';
      g.fillStyle = "#FF6B8A";
      g.fillText(timeText, W / 2, pillY + 148);

      // 2x2 Stats Grid
      var stats = [
        { label: "Tingkat", val: r.difficulty.name },
        { label: "Keping", val: r.pieceCount + " keping" },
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
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          return navigator.share({
            files: [file],
            title: "Gabutin Puzzle",
            text: "Aku baru nyelesain Gabutin Puzzle!"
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
    stopLoopAndTimers();
    resetDrag();
    clearPieceBitmaps();
    app.state = null;
    app.celebrating = false;
    showScreen("setup");
  });

  els.btnEdges.addEventListener("click", function () {
    if (!app.state || app.state.completed || app.celebrating) return;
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
    if (!app.state || !app.layout || app.state.completed || app.celebrating) return;
    resetDrag();
    Game.scatterTrayPieces(app.state, app.layout, undefined, { edgesOnly: app.edgesOnly });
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

  window.addEventListener("beforeunload", function () {
    stopLoopAndTimers();
    clearPieceBitmaps();
    clearSourceCanvas();
    revokeCustomPhoto();
  });

  // Init
  renderImageCards();
  renderLevelCards();
})();
