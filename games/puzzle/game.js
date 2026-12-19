(function (root) {
  "use strict";

  var DIFFICULTIES = [
    {
      id: "easy",
      name: "Mudah",
      gridSize: 3,
      pieceCount: 9,
      targetSeconds: 180,
      targetLabel: "3 menit"
    },
    {
      id: "medium",
      name: "Sedang",
      gridSize: 4,
      pieceCount: 16,
      targetSeconds: 300,
      targetLabel: "5 menit"
    },
    {
      id: "hard",
      name: "Susah",
      gridSize: 5,
      pieceCount: 25,
      targetSeconds: 600,
      targetLabel: "10 menit"
    }
  ];

  var SNAP_RATIO = 0.3;
  var MIN_VISIBLE_RATIO = 0.4;

  function isEdgePiece(piece, gridSize) {
    return (
      piece.row === 0 ||
      piece.row === gridSize - 1 ||
      piece.col === 0 ||
      piece.col === gridSize - 1
    );
  }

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

  function getTrayZones(layout) {
    if (layout.trayZones && layout.trayZones.length) {
      return layout.trayZones;
    }
    return layout.tray ? [layout.tray] : [];
  }

  // Ensures unlocked pieces are distributed across one or more perimeter tray zones
  // (left + right on landscape flanking centered board, or bottom zone on portrait).
  function scatterZonePieces(pieces, zone, cell, rng, state, layout) {
    if (!pieces.length) return;
    var padX = Math.min(zone.w * 0.42, cell * 0.66);
    var padY = Math.min(zone.h * 0.42, cell * 0.66);
    var minX = zone.x + padX;
    var maxX = zone.x + zone.w - padX;
    var minY = zone.y + padY;
    var maxY = zone.y + zone.h - padY;
    var usableW = Math.max(1, maxX - minX);
    var usableH = Math.max(1, maxY - minY);

    var count = pieces.length;
    var aspect = usableW / usableH;
    var cols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
    var rows = Math.max(1, Math.ceil(count / cols));
    while (cols * rows < count) cols++;

    var slotW = usableW / cols;
    var slotH = usableH / rows;
    var placed = [];
    var minDist = cell * (1 - MIN_VISIBLE_RATIO) * 0.92;

    for (var i = 0; i < count; i++) {
      var piece = pieces[i];
      var col = i % cols;
      var row = Math.floor(i / cols);
      var baseX = cols === 1 ? (minX + maxX) / 2 : minX + (col + 0.5) * slotW;
      var baseY = rows === 1 ? (minY + maxY) / 2 : minY + (row + 0.5) * slotH;
      var bestX = clamp(baseX + (rng() - 0.5) * slotW * 0.45, minX, maxX);
      var bestY = clamp(baseY + (rng() - 0.5) * slotH * 0.45, minY, maxY);

      for (var attempt = 0; attempt < 8; attempt++) {
        var cx = clamp(baseX + (rng() - 0.5) * slotW * 0.55, minX, maxX);
        var cy = clamp(baseY + (rng() - 0.5) * slotH * 0.55, minY, maxY);
        var ok = true;
        for (var j = 0; j < placed.length; j++) {
          if (Math.hypot(cx - placed[j].x, cy - placed[j].y) < minDist) {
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

  function scatterTrayPieces(state, layout, seed, options) {
    var rng = createRng(seed);
    var edgesOnly = options && options.edgesOnly;
    var unlocked = [];
    var i;
    for (i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (p.locked) continue;
      if (edgesOnly && !isEdgePiece(p, state.gridSize)) continue;
      unlocked.push(p);
    }
    if (!unlocked.length) return;

    shuffleArray(unlocked, rng);

    var zones = getTrayZones(layout);
    if (!zones.length) return;

    var buckets = zones.map(function () { return []; });
    for (i = 0; i < unlocked.length; i++) {
      buckets[i % zones.length].push(unlocked[i]);
    }
    for (i = 0; i < zones.length; i++) {
      scatterZonePieces(buckets[i], zones[i], layout.cellSize, rng, state, layout);
    }
  }

  function recomputePositionsOnResize(state, layout, prevLayout) {
    var half = layout.cellSize * 0.45;
    var orientationChanged = prevLayout && prevLayout.isLandscape !== layout.isLandscape;
    var newZones = getTrayZones(layout);
    var prevZones = prevLayout ? getTrayZones(prevLayout) : [];
    var looseIdx = 0;

    for (var i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (p.locked) {
        var target = getPieceBoardCenter(layout.board, state.gridSize, p.row, p.col);
        p.x = target.x;
        p.y = target.y;
      } else if (orientationChanged) {
        var pb = prevLayout.board;
        var onPrevBoard = p.x >= pb.x && p.x <= pb.x + pb.size && p.y >= pb.y && p.y <= pb.y + pb.size;
        if (onPrevBoard) {
          var bnx = pb.size > 0 ? (p.x - pb.x) / pb.size : 0.5;
          var bny = pb.size > 0 ? (p.y - pb.y) / pb.size : 0.5;
          p.x = clamp(layout.board.x + bnx * layout.board.size, layout.board.x + half * 0.5, layout.board.x + layout.board.size - half * 0.5);
          p.y = clamp(layout.board.y + bny * layout.board.size, layout.board.y + half * 0.5, layout.board.y + layout.board.size - half * 0.5);
        } else if (newZones.length) {
          var srcZone = prevZones[0] || { x: 0, y: 0, w: prevLayout.width, h: prevLayout.height };
          if (prevZones.length > 1 && p.x >= prevZones[1].x) {
            srcZone = prevZones[1];
          }
          var dstZone = newZones.length === 1
            ? newZones[0]
            : newZones[looseIdx % newZones.length];
          looseIdx++;
          var tnx = srcZone.w > 0 ? (p.x - srcZone.x) / srcZone.w : 0.5;
          var tny = srcZone.h > 0 ? (p.y - srcZone.y) / srcZone.h : 0.5;
          var padX = Math.min(dstZone.w * 0.42, layout.cellSize * 0.65);
          var padY = Math.min(dstZone.h * 0.42, layout.cellSize * 0.65);
          p.x = clamp(dstZone.x + tnx * dstZone.w, dstZone.x + padX, dstZone.x + dstZone.w - padX);
          p.y = clamp(dstZone.y + tny * dstZone.h, dstZone.y + padY, dstZone.y + dstZone.h - padY);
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
    return (
      String(minutes).padStart(2, "0") + ":" +
      String(seconds).padStart(2, "0")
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
    isEdgePiece: isEdgePiece,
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
