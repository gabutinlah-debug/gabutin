(function (root) {
  "use strict";

  var DIFFICULTIES = [
    {
      id: "easy",
      name: "Gampang",
      gridSize: 3,
      pieceCount: 9,
      targetSeconds: 180,
      targetLabel: "3 menit",
      desc: "Pemanasan santai biar tangan lemas."
    },
    {
      id: "medium",
      name: "Sedang",
      gridSize: 4,
      pieceCount: 16,
      targetSeconds: 420,
      targetLabel: "7 menit",
      desc: "Pas buat nunggu dosen masuk kelas."
    },
    {
      id: "hard",
      name: "Susah",
      gridSize: 5,
      pieceCount: 25,
      targetSeconds: 720,
      targetLabel: "12 menit",
      desc: "Tantangan serius, perhatikan detailnya!"
    }
  ];

  var SNAP_RATIO = 0.3;
  var MIN_VISIBLE_RATIO = 0.4;

  function getDifficulty(id) {
    for (var i = 0; i < DIFFICULTIES.length; i++) {
      if (DIFFICULTIES[i].id === id) return DIFFICULTIES[i];
    }
    return DIFFICULTIES[0];
  }

  function createRng(seed) {
    var s = seed === undefined || seed === null
      ? (Math.floor(Math.random() * 0xffffffff) >>> 0)
      : (seed >>> 0);
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, min, max) {
    if (max < min) return (min + max) / 2;
    return Math.max(min, Math.min(max, v));
  }

  function shuffleArray(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function createGameState(difficultyId, seed) {
    var diff = getDifficulty(difficultyId);
    var actualSeed = seed === undefined || seed === null
      ? (Math.floor(Math.random() * 0xffffffff) >>> 0)
      : (seed >>> 0);
    var pieces = [];
    var idx = 0;

    for (var r = 0; r < diff.gridSize; r++) {
      for (var c = 0; c < diff.gridSize; c++) {
        pieces.push({
          id: idx,
          row: r,
          col: c,
          x: 0,
          y: 0,
          // Normalized position within the whole canvas so resize/rotate preserves progress.
          nx: 0.5,
          ny: 0.5,
          locked: false,
          z: idx,
          snapAnim: null,
          placedAt: 0
        });
        idx++;
      }
    }

    return {
      difficulty: diff,
      gridSize: diff.gridSize,
      totalPieces: diff.pieceCount,
      seed: actualSeed,
      pieces: pieces,
      lockedCount: 0,
      moves: 0,
      started: false,
      completed: false,
      elapsedMs: 0,
      nextZ: pieces.length + 1
    };
  }

  function getPieceBoardCenter(board, gridSize, row, col) {
    var cellSize = board.size / gridSize;
    return {
      x: board.x + (col + 0.5) * cellSize,
      y: board.y + (row + 0.5) * cellSize
    };
  }

  function syncPieceNormalized(piece, layout) {
    piece.nx = layout.width > 0 ? piece.x / layout.width : 0.5;
    piece.ny = layout.height > 0 ? piece.y / layout.height : 0.5;
  }

  // Ensures unlocked pieces are randomly distributed inside tray with generous spacing
  // so every piece keeps roughly >= 40% area visible and grabbable.
  function scatterTrayPieces(state, layout, seed) {
    var rng = createRng(seed);
    var unlocked = [];
    var i;
    for (i = 0; i < state.pieces.length; i++) {
      if (!state.pieces[i].locked) unlocked.push(state.pieces[i]);
    }
    if (!unlocked.length) return;

    shuffleArray(unlocked, rng);

    var tray = layout.tray;
    var cell = layout.cellSize;
    var padX = Math.min(tray.w * 0.42, cell * 0.66);
    var padY = Math.min(tray.h * 0.42, cell * 0.66);
    var minX = tray.x + padX;
    var maxX = tray.x + tray.w - padX;
    var minY = tray.y + padY;
    var maxY = tray.y + tray.h - padY;
    var usableW = Math.max(1, maxX - minX);
    var usableH = Math.max(1, maxY - minY);

    var count = unlocked.length;
    var aspect = usableW / usableH;
    var cols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
    var rows = Math.max(1, Math.ceil(count / cols));
    while (cols * rows < count) cols++;

    var slotW = usableW / cols;
    var slotH = usableH / rows;
    var placed = [];
    var minDist = cell * (1 - MIN_VISIBLE_RATIO) * 0.92;

    for (i = 0; i < count; i++) {
      var piece = unlocked[i];
      var col = i % cols;
      var row = Math.floor(i / cols);
      var baseX = cols === 1 ? (minX + maxX) / 2 : minX + (col + 0.5) * slotW;
      var baseY = rows === 1 ? (minY + maxY) / 2 : minY + (row + 0.5) * slotH;
      var jitterX = (rng() - 0.5) * slotW * 0.48;
      var jitterY = (rng() - 0.5) * slotH * 0.48;
      var bestX = clamp(baseX + jitterX, minX, maxX);
      var bestY = clamp(baseY + jitterY, minY, maxY);

      for (var attempt = 0; attempt < 8; attempt++) {
        var cx = clamp(baseX + (rng() - 0.5) * slotW * 0.58, minX, maxX);
        var cy = clamp(baseY + (rng() - 0.5) * slotH * 0.58, minY, maxY);
        var ok = true;
        for (var j = 0; j < placed.length; j++) {
          var dx = cx - placed[j].x;
          var dy = cy - placed[j].y;
          if (Math.hypot(dx, dy) < minDist) {
            ok = false;
            break;
          }
        }
        if (ok) {
          bestX = cx;
          bestY = cy;
          break;
        }
      }

      piece.x = bestX;
      piece.y = bestY;
      piece.z = state.nextZ++;
      piece.snapAnim = null;
      syncPieceNormalized(piece, layout);
      placed.push({ x: bestX, y: bestY });
    }
  }

  function recomputePositionsOnResize(state, layout, prevLayout) {
    var half = layout.cellSize * 0.45;
    var orientationChanged = prevLayout && prevLayout.isLandscape !== layout.isLandscape;

    for (var i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (p.locked) {
        var target = getPieceBoardCenter(layout.board, state.gridSize, p.row, p.col);
        p.x = target.x;
        p.y = target.y;
      } else if (orientationChanged) {
        var pb = prevLayout.board;
        var pt = prevLayout.tray;
        var onPrevBoard = p.x >= pb.x && p.x <= pb.x + pb.size && p.y >= pb.y && p.y <= pb.y + pb.size;
        if (onPrevBoard) {
          var bnx = pb.size > 0 ? (p.x - pb.x) / pb.size : 0.5;
          var bny = pb.size > 0 ? (p.y - pb.y) / pb.size : 0.5;
          p.x = clamp(layout.board.x + bnx * layout.board.size, layout.board.x + half * 0.5, layout.board.x + layout.board.size - half * 0.5);
          p.y = clamp(layout.board.y + bny * layout.board.size, layout.board.y + half * 0.5, layout.board.y + layout.board.size - half * 0.5);
        } else {
          var tnx = pt.w > 0 ? (p.x - pt.x) / pt.w : 0.5;
          var tny = pt.h > 0 ? (p.y - pt.y) / pt.h : 0.5;
          var padX = Math.min(layout.tray.w * 0.42, layout.cellSize * 0.65);
          var padY = Math.min(layout.tray.h * 0.42, layout.cellSize * 0.65);
          p.x = clamp(layout.tray.x + tnx * layout.tray.w, layout.tray.x + padX, layout.tray.x + layout.tray.w - padX);
          p.y = clamp(layout.tray.y + tny * layout.tray.h, layout.tray.y + padY, layout.tray.y + layout.tray.h - padY);
        }
      } else {
        p.x = clamp(p.nx * layout.width, half, layout.width - half);
        p.y = clamp(p.ny * layout.height, half, layout.height - half);
      }
      syncPieceNormalized(p, layout);
    }
  }

  function bringToFront(state, piece) {
    piece.z = state.nextZ++;
  }

  function trySnapPiece(state, piece, layout, nowMs) {
    if (piece.locked) return false;
    var target = getPieceBoardCenter(layout.board, state.gridSize, piece.row, piece.col);
    var dist = Math.hypot(piece.x - target.x, piece.y - target.y);
    var threshold = layout.cellSize * SNAP_RATIO;

    if (dist <= threshold) {
      piece.snapAnim = {
        fromX: piece.x,
        fromY: piece.y,
        toX: target.x,
        toY: target.y,
        startMs: nowMs || 0,
        durationMs: 140
      };
      piece.x = target.x;
      piece.y = target.y;
      piece.locked = true;
      piece.placedAt = nowMs || 0;
      // Put locked pieces on the bottom layer so they never cover movable pieces.
      piece.z = -1000 + piece.id;
      syncPieceNormalized(piece, layout);
      state.lockedCount++;
      if (state.lockedCount >= state.totalPieces) {
        state.completed = true;
      }
      return true;
    }

    syncPieceNormalized(piece, layout);
    return false;
  }

  function isTargetMet(elapsedMs, difficulty) {
    return elapsedMs <= difficulty.targetSeconds * 1000;
  }

  function formatTime(ms) {
    var safe = Math.max(0, Math.floor(ms || 0));
    var totalSeconds = Math.floor(safe / 1000);
    var minutes = Math.floor(totalSeconds / 60);
    var seconds = totalSeconds % 60;
    var hundredths = Math.floor((safe % 1000) / 10);
    return (
      String(minutes).padStart(2, "0") + ":" +
      String(seconds).padStart(2, "0") + "." +
      String(hundredths).padStart(2, "0")
    );
  }

  function formatTarget(seconds) {
    var mins = Math.floor(seconds / 60);
    var secs = seconds % 60;
    return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
  }

  var api = {
    DIFFICULTIES: DIFFICULTIES,
    SNAP_RATIO: SNAP_RATIO,
    MIN_VISIBLE_RATIO: MIN_VISIBLE_RATIO,
    getDifficulty: getDifficulty,
    createGameState: createGameState,
    getPieceBoardCenter: getPieceBoardCenter,
    syncPieceNormalized: syncPieceNormalized,
    scatterTrayPieces: scatterTrayPieces,
    recomputePositionsOnResize: recomputePositionsOnResize,
    bringToFront: bringToFront,
    trySnapPiece: trySnapPiece,
    isTargetMet: isTargetMet,
    formatTime: formatTime,
    formatTarget: formatTarget
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.PuzzleGame = api;
})(typeof window !== "undefined" ? window : globalThis);
