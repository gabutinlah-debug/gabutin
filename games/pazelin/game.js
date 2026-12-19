(function (root) {
  "use strict";

  var DIFFICULTIES = [
    {
      id: "easy",
      name: "Mudah",
      gridSize: 3,
      pieceCount: 9,
      targetSeconds: 180,
      targetLabel: "3 menit",
      mpLimitSeconds: 90,
      mpLimitLabel: "1:30"
    },
    {
      id: "medium",
      name: "Sedang",
      gridSize: 4,
      pieceCount: 16,
      targetSeconds: 300,
      targetLabel: "5 menit",
      mpLimitSeconds: 180,
      mpLimitLabel: "3:00"
    },
    {
      id: "hard",
      name: "Susah",
      gridSize: 5,
      pieceCount: 25,
      targetSeconds: 600,
      targetLabel: "10 menit",
      mpLimitSeconds: 360,
      mpLimitLabel: "6:00"
    }
  ];

  var SNAP_RATIO = 0.32;
  var MIN_VISIBLE_RATIO = 0.4;
  var DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function isEdgePiece(piece, rows, cols) {
    var cCount = cols === undefined ? rows : cols;
    return (
      piece.row === 0 ||
      piece.row === rows - 1 ||
      piece.col === 0 ||
      piece.col === cCount - 1
    );
  }

  function getDifficulty(id) {
    for (var i = 0; i < DIFFICULTIES.length; i++) {
      if (DIFFICULTIES[i].id === id) return DIFFICULTIES[i];
    }
    return DIFFICULTIES[0];
  }

  function computeGridDims(difficultyId, imgWidth, imgHeight) {
    var diff = getDifficulty(difficultyId);
    var target = diff.pieceCount;
    if (!imgWidth || !imgHeight) {
      return { cols: diff.gridSize, rows: diff.gridSize };
    }
    var aspect = imgWidth / imgHeight;
    if (Math.abs(aspect - 1) <= 0.08) {
      return { cols: diff.gridSize, rows: diff.gridSize };
    }

    var minCount = Math.max(4, Math.floor(target * 0.6));
    var maxCount = Math.ceil(target * 1.45);
    var maxDim = Math.min(10, Math.max(diff.gridSize + 4, 8));
    var bestCols = diff.gridSize;
    var bestRows = diff.gridSize;
    var bestScore = Infinity;

    for (var r = 2; r <= maxDim; r++) {
      for (var c = 2; c <= maxDim; c++) {
        var count = c * r;
        if (count < minCount || count > maxCount) continue;
        var ratioErr = Math.abs(Math.log((aspect * r) / c));
        var countErr = Math.abs(count - target) / target;
        var score = ratioErr * 1.6 + countErr * 1.4;
        if (score < bestScore) {
          bestScore = score;
          bestCols = c;
          bestRows = r;
        }
      }
    }

    return { cols: bestCols, rows: bestRows };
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

  function createGameState(difficultyId, seed, gridDims) {
    var diff = getDifficulty(difficultyId);
    var cols = (gridDims && gridDims.cols) || diff.gridSize;
    var rows = (gridDims && gridDims.rows) || diff.gridSize;
    var actualSeed = seed === undefined || seed === null
      ? (Math.floor(Math.random() * 0xffffffff) >>> 0)
      : (seed >>> 0);
    var pieces = [];
    var idx = 0;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        pieces.push({
          id: idx,
          row: r,
          col: c,
          groupId: idx,
          x: 0,
          y: 0,
          nx: 0.5,
          ny: 0.5,
          z: idx,
          snapAnim: null,
          snapFlashAt: 0
        });
        idx++;
      }
    }

    return {
      difficulty: diff,
      cols: cols,
      rows: rows,
      gridSize: Math.max(cols, rows),
      totalPieces: cols * rows,
      seed: actualSeed,
      pieces: pieces,
      moves: 0,
      started: false,
      completed: false,
      elapsedMs: 0,
      nextZ: pieces.length + 1
    };
  }

  function getPieceAt(state, row, col) {
    if (row < 0 || col < 0 || row >= state.rows || col >= state.cols) return null;
    return state.pieces[row * state.cols + col];
  }

  function getGroupPieces(state, groupId) {
    var out = [];
    for (var i = 0; i < state.pieces.length; i++) {
      if (state.pieces[i].groupId === groupId) out.push(state.pieces[i]);
    }
    return out;
  }

  function getGroupSizes(state) {
    var sizes = {};
    for (var i = 0; i < state.pieces.length; i++) {
      var gid = state.pieces[i].groupId;
      sizes[gid] = (sizes[gid] || 0) + 1;
    }
    return sizes;
  }

  function getGroupCount(state) {
    return Object.keys(getGroupSizes(state)).length;
  }

  function getJoinedPieceCount(state) {
    var sizes = getGroupSizes(state);
    var joined = 0;
    for (var gid in sizes) {
      if (sizes[gid] >= 2) joined += sizes[gid];
    }
    return joined;
  }

  function isPieceInJoinedGroup(state, piece) {
    var count = 0;
    for (var i = 0; i < state.pieces.length; i++) {
      if (state.pieces[i].groupId === piece.groupId) {
        count++;
        if (count >= 2) return true;
      }
    }
    return false;
  }

  function getGroupBounds(pieces, cellW, cellH) {
    var h = cellH === undefined ? cellW : cellH;
    var halfW = cellW * 0.5;
    var halfH = h * 0.5;
    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p.x - halfW < minX) minX = p.x - halfW;
      if (p.x + halfW > maxX) maxX = p.x + halfW;
      if (p.y - halfH < minY) minY = p.y - halfH;
      if (p.y + halfH > maxY) maxY = p.y + halfH;
    }
    return {
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      w: maxX - minX,
      h: maxY - minY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2
    };
  }

  function syncPieceNormalized(piece, layout) {
    piece.nx = layout.width > 0 ? piece.x / layout.width : 0.5;
    piece.ny = layout.height > 0 ? piece.y / layout.height : 0.5;
  }

  function clampGroupInsideLayout(state, groupId, layout) {
    var pieces = getGroupPieces(state, groupId);
    if (!pieces.length) return;
    var pad = 8;
    var cellW = layout.cellW || layout.cellSize;
    var cellH = layout.cellH || layout.cellSize;
    var bounds = getGroupBounds(pieces, cellW, cellH);
    var dx = 0;
    var dy = 0;

    if (bounds.w <= layout.width - pad * 2) {
      if (bounds.minX < pad) dx = pad - bounds.minX;
      else if (bounds.maxX > layout.width - pad) dx = (layout.width - pad) - bounds.maxX;
    } else {
      dx = layout.width / 2 - bounds.cx;
    }

    if (bounds.h <= layout.height - pad * 2) {
      if (bounds.minY < pad) dy = pad - bounds.minY;
      else if (bounds.maxY > layout.height - pad) dy = (layout.height - pad) - bounds.maxY;
    } else {
      dy = layout.height / 2 - bounds.cy;
    }

    if (dx !== 0 || dy !== 0) {
      for (var i = 0; i < pieces.length; i++) {
        pieces[i].x += dx;
        pieces[i].y += dy;
        syncPieceNormalized(pieces[i], layout);
      }
    }
  }

  function moveGroupBy(state, groupId, dx, dy, layout) {
    var pieces = getGroupPieces(state, groupId);
    if (!pieces.length) return;
    for (var i = 0; i < pieces.length; i++) {
      pieces[i].x += dx;
      pieces[i].y += dy;
      pieces[i].snapAnim = null;
    }
    clampGroupInsideLayout(state, groupId, layout);
    for (var j = 0; j < pieces.length; j++) {
      syncPieceNormalized(pieces[j], layout);
    }
  }

  function bringGroupToFront(state, groupId) {
    var z = state.nextZ++;
    for (var i = 0; i < state.pieces.length; i++) {
      if (state.pieces[i].groupId === groupId) {
        state.pieces[i].z = z;
      }
    }
  }

  // Piece-to-piece & group-to-group snap with chain-merge support.
  function trySnapGroup(state, groupId, layout, nowMs) {
    var cellW = layout.cellW || layout.cellSize;
    var cellH = layout.cellH || layout.cellSize;
    var threshold = Math.min(cellW, cellH) * SNAP_RATIO;
    var currentGid = groupId;
    var mergedAny = false;
    var safety = state.totalPieces;

    while (safety-- > 0) {
      var groupPieces = getGroupPieces(state, currentGid);
      var match = null;
      var bestDist = threshold + 0.001;

      for (var i = 0; i < groupPieces.length; i++) {
        var p = groupPieces[i];
        for (var d = 0; d < DIRS.length; d++) {
          var dr = DIRS[d][0];
          var dc = DIRS[d][1];
          var neighbor = getPieceAt(state, p.row + dr, p.col + dc);
          if (!neighbor || neighbor.groupId === currentGid) continue;

          var targetX = neighbor.x - dc * cellW;
          var targetY = neighbor.y - dr * cellH;
          var dist = Math.hypot(p.x - targetX, p.y - targetY);
          if (dist <= threshold && dist < bestDist) {
            bestDist = dist;
            match = {
              shiftX: targetX - p.x,
              shiftY: targetY - p.y,
              targetGid: neighbor.groupId
            };
          }
        }
      }

      if (!match) break;

      mergedAny = true;
      var targetGid = match.targetGid;
      var flashTime = nowMs || 0;

      for (var k = 0; k < groupPieces.length; k++) {
        var mp = groupPieces[k];
        mp.x += match.shiftX;
        mp.y += match.shiftY;
        mp.groupId = targetGid;
        mp.snapAnim = {
          ox: -match.shiftX,
          oy: -match.shiftY,
          startMs: flashTime,
          durationMs: 140
        };
        mp.snapFlashAt = flashTime;
      }

      var targetPieces = getGroupPieces(state, targetGid);
      for (var t = 0; t < targetPieces.length; t++) {
        targetPieces[t].snapFlashAt = flashTime;
      }

      // Keep merged group below unjoined singletons when it gets large so nothing gets buried.
      var targetSize = targetPieces.length;
      if (targetSize >= 2) {
        var zBase = state.nextZ++;
        for (var z = 0; z < targetPieces.length; z++) {
          targetPieces[z].z = zBase;
        }
      }

      currentGid = targetGid;
      clampGroupInsideLayout(state, currentGid, layout);
    }

    if (mergedAny) {
      var finalPieces = getGroupPieces(state, currentGid);
      for (var f = 0; f < finalPieces.length; f++) {
        syncPieceNormalized(finalPieces[f], layout);
      }
      if (getGroupCount(state) === 1) {
        state.completed = true;
      }
    }

    return {
      merged: mergedAny,
      targetGroupId: currentGid
    };
  }

  function isInsideRect(x, y, rect) {
    if (!rect) return false;
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  // Scatters ONLY singleton pieces (group size === 1) across the open tabletop mat,
  // avoiding the floating reference corner so no piece starts hidden behind it.
  function scatterTrayPieces(state, layout, seed, options) {
    var rng = createRng(seed);
    var edgesOnly = options && options.edgesOnly;
    var sizes = getGroupSizes(state);
    var singletons = [];
    var i;

    for (i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (sizes[p.groupId] > 1) continue;
      if (edgesOnly && !isEdgePiece(p, state.rows, state.cols)) continue;
      singletons.push(p);
    }
    if (!singletons.length) return;

    shuffleArray(singletons, rng);

    var mat = layout.mat || { x: 10, y: 10, w: layout.width - 20, h: layout.height - 20 };
    var cellW = layout.cellW || layout.cellSize;
    var cellH = layout.cellH || layout.cellSize;
    var padX = Math.min(mat.w * 0.4, cellW * 0.72);
    var padY = Math.min(mat.h * 0.4, cellH * 0.72);
    var minX = mat.x + padX;
    var maxX = mat.x + mat.w - padX;
    var minY = mat.y + padY;
    var maxY = mat.y + mat.h - padY;
    var usableW = Math.max(1, maxX - minX);
    var usableH = Math.max(1, maxY - minY);
    var exclude = layout.refExclude || null;

    var count = singletons.length;
    var aspect = usableW / usableH;
    var cols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
    var rows = Math.max(1, Math.ceil(count / cols));
    var slots = [];

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var sx = cols === 1 ? (minX + maxX) / 2 : minX + ((c + 0.5) / cols) * usableW;
        var sy = rows === 1 ? (minY + maxY) / 2 : minY + ((r + 0.5) / rows) * usableH;
        if (!isInsideRect(sx, sy, exclude)) {
          slots.push({ x: sx, y: sy });
        }
      }
    }

    // If excluding the reference corner left fewer slots than pieces, add extra slots around bottom/right.
    while (slots.length < count) {
      var rx = minX + rng() * usableW;
      var ry = minY + rng() * usableH;
      if (!isInsideRect(rx, ry, exclude)) {
        slots.push({ x: rx, y: ry });
      }
    }

    shuffleArray(slots, rng);
    var slotW = usableW / cols;
    var slotH = usableH / rows;
    var minDist = Math.min(cellW, cellH) * (1 - MIN_VISIBLE_RATIO) * 0.9;
    var placed = [];

    for (i = 0; i < count; i++) {
      var piece = singletons[i];
      var base = slots[i];
      var bestX = clamp(base.x, minX, maxX);
      var bestY = clamp(base.y, minY, maxY);

      for (var attempt = 0; attempt < 8; attempt++) {
        var cx = clamp(base.x + (rng() - 0.5) * slotW * 0.42, minX, maxX);
        var cy = clamp(base.y + (rng() - 0.5) * slotH * 0.42, minY, maxY);
        if (isInsideRect(cx, cy, exclude)) continue;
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

  // Preserves exact piece-to-piece alignment within every assembled group on resize/rotation.
  function recomputePositionsOnResize(state, layout) {
    var groups = {};
    var i, p;
    for (i = 0; i < state.pieces.length; i++) {
      p = state.pieces[i];
      if (!groups[p.groupId]) groups[p.groupId] = [];
      groups[p.groupId].push(p);
    }

    var cellW = layout.cellW || layout.cellSize;
    var cellH = layout.cellH || layout.cellSize;
    for (var gid in groups) {
      var members = groups[gid];
      // Use normalized center of the group to reposition smoothly inside the new viewport.
      var avgNx = 0;
      var avgNy = 0;
      var avgRow = 0;
      var avgCol = 0;
      for (i = 0; i < members.length; i++) {
        avgNx += members[i].nx;
        avgNy += members[i].ny;
        avgRow += members[i].row;
        avgCol += members[i].col;
      }
      avgNx /= members.length;
      avgNy /= members.length;
      avgRow /= members.length;
      avgCol /= members.length;

      var centerX = avgNx * layout.width;
      var centerY = avgNy * layout.height;

      for (i = 0; i < members.length; i++) {
        p = members[i];
        p.x = centerX + (p.col - avgCol) * cellW;
        p.y = centerY + (p.row - avgRow) * cellH;
        p.snapAnim = null;
      }
      clampGroupInsideLayout(state, Number(gid), layout);
      for (i = 0; i < members.length; i++) {
        syncPieceNormalized(members[i], layout);
      }
    }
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
    computeGridDims: computeGridDims,
    createGameState: createGameState,
    getPieceAt: getPieceAt,
    getGroupPieces: getGroupPieces,
    getGroupSizes: getGroupSizes,
    getGroupCount: getGroupCount,
    getJoinedPieceCount: getJoinedPieceCount,
    isPieceInJoinedGroup: isPieceInJoinedGroup,
    getGroupBounds: getGroupBounds,
    syncPieceNormalized: syncPieceNormalized,
    moveGroupBy: moveGroupBy,
    bringGroupToFront: bringGroupToFront,
    trySnapGroup: trySnapGroup,
    scatterTrayPieces: scatterTrayPieces,
    recomputePositionsOnResize: recomputePositionsOnResize,
    isTargetMet: isTargetMet,
    formatTime: formatTime,
    formatTarget: formatTarget
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.PuzzleGame = api;
})(typeof window !== "undefined" ? window : globalThis);
