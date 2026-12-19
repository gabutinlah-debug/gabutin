(function (root) {
  "use strict";

  var PAD_RATIO = 0.3;

  function mulberry32(seed) {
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

  function randRange(rng, min, max) {
    return min + rng() * (max - min);
  }

  function makeEdgeSpec(rng) {
    var dir = rng() < 0.5 ? 1 : -1;
    var size = randRange(rng, 0.18, 0.25);
    var pos = randRange(rng, 0.4, 0.6);
    var neck = randRange(rng, 0.06, 0.085);
    var head = randRange(rng, 0.105, 0.13);
    return { dir: dir, pos: pos, size: size, neck: neck, head: head };
  }

  // Build every interior edge once so adjacent pieces always share the exact reverse curve.
  function createEdgeMap(rows, cols, seed) {
    if (cols === undefined || cols === null) {
      cols = rows;
    }
    var actualSeed = seed === undefined || seed === null
      ? (Math.floor(Math.random() * 0xffffffff) >>> 0)
      : (seed >>> 0);
    var rng = mulberry32(actualSeed);
    var horizontal = [];
    var vertical = [];
    var r, c;

    for (r = 0; r <= rows; r++) {
      horizontal[r] = [];
      for (c = 0; c < cols; c++) {
        horizontal[r][c] = (r === 0 || r === rows) ? null : makeEdgeSpec(rng);
      }
    }

    for (r = 0; r < rows; r++) {
      vertical[r] = [];
      for (c = 0; c <= cols; c++) {
        vertical[r][c] = (c === 0 || c === cols) ? null : makeEdgeSpec(rng);
      }
    }

    return {
      seed: actualSeed,
      rows: rows,
      cols: cols,
      gridSize: Math.max(rows, cols),
      horizontal: horizontal,
      vertical: vertical
    };
  }

  function getPieceEdges(edgeMap, row, col) {
    return {
      top: edgeMap.horizontal[row][col],
      right: edgeMap.vertical[row][col + 1],
      bottom: edgeMap.horizontal[row + 1][col],
      left: edgeMap.vertical[row][col]
    };
  }

  // Four cubic Bezier segments defining a classic narrow-neck, rounded-head tab in (t, n).
  function getCanonicalSegments(spec) {
    var p = spec.pos;
    var d = spec.dir * spec.size;
    var nk = spec.neck;
    var hd = spec.head;
    var tL = p - nk * 1.45;
    var tR = p + nk * 1.45;

    return [
      {
        p0: [tL, 0],
        c1: [p - nk * 0.6, 0],
        c2: [p - nk * 0.3, d * 0.28],
        p1: [p - hd * 0.72, d * 0.44]
      },
      {
        p0: [p - hd * 0.72, d * 0.44],
        c1: [p - hd * 1.18, d * 0.66],
        c2: [p - hd * 0.72, d],
        p1: [p, d]
      },
      {
        p0: [p, d],
        c1: [p + hd * 0.72, d],
        c2: [p + hd * 1.18, d * 0.66],
        p1: [p + hd * 0.72, d * 0.44]
      },
      {
        p0: [p + hd * 0.72, d * 0.44],
        c1: [p + nk * 0.3, d * 0.28],
        c2: [p + nk * 0.6, 0],
        p1: [tR, 0]
      }
    ];
  }

  function traceEdge(ctx, spec, mapPoint, reverse) {
    if (!spec) {
      var end = mapPoint(reverse ? 0 : 1, 0);
      ctx.lineTo(end[0], end[1]);
      return;
    }

    var segs = getCanonicalSegments(spec);
    var i, s, c1, c2, p1, entry;

    if (!reverse) {
      entry = mapPoint(segs[0].p0[0], segs[0].p0[1]);
      ctx.lineTo(entry[0], entry[1]);
      for (i = 0; i < segs.length; i++) {
        s = segs[i];
        c1 = mapPoint(s.c1[0], s.c1[1]);
        c2 = mapPoint(s.c2[0], s.c2[1]);
        p1 = mapPoint(s.p1[0], s.p1[1]);
        ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p1[0], p1[1]);
      }
      var endFwd = mapPoint(1, 0);
      ctx.lineTo(endFwd[0], endFwd[1]);
    } else {
      entry = mapPoint(segs[segs.length - 1].p1[0], segs[segs.length - 1].p1[1]);
      ctx.lineTo(entry[0], entry[1]);
      for (i = segs.length - 1; i >= 0; i--) {
        s = segs[i];
        c1 = mapPoint(s.c2[0], s.c2[1]);
        c2 = mapPoint(s.c1[0], s.c1[1]);
        p1 = mapPoint(s.p0[0], s.p0[1]);
        ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p1[0], p1[1]);
      }
      var endRev = mapPoint(0, 0);
      ctx.lineTo(endRev[0], endRev[1]);
    }
  }

  function getPiecePad(cellW, cellH) {
    var h = cellH === undefined ? cellW : cellH;
    return Math.ceil(Math.min(cellW, h) * PAD_RATIO);
  }

  // Returns a Path2D in local piece coordinates where the cell occupies [pad..pad+cellW, pad..pad+cellH].
  function buildPiecePath(cellW, cellH, edges, pad) {
    var path = new Path2D();
    var h = cellH;
    var tabS = Math.min(cellW, h);
    var p = pad === undefined ? getPiecePad(cellW, h) : pad;

    path.moveTo(p, p);
    // Top edge: canonical left->right, normal points up (-y).
    traceEdge(path, edges.top, function (t, n) {
      return [p + t * cellW, p - n * tabS];
    }, false);
    // Right edge: canonical top->bottom, normal points right (+x).
    traceEdge(path, edges.right, function (t, n) {
      return [p + cellW + n * tabS, p + t * h];
    }, false);
    // Bottom edge: reversed canonical right->left, normal stays up (-y).
    traceEdge(path, edges.bottom, function (t, n) {
      return [p + t * cellW, p + h - n * tabS];
    }, true);
    // Left edge: reversed canonical bottom->top, normal stays right (+x).
    traceEdge(path, edges.left, function (t, n) {
      return [p + n * tabS, p + t * h];
    }, true);
    path.closePath();
    return path;
  }

  function renderPieceCanvas(sourceImage, cols, rows, row, col, cellW, cellH, dpr, edges, strokeOnly) {
    var pad = getPiecePad(cellW, cellH);
    var totalW = cellW + pad * 2;
    var totalH = cellH + pad * 2;
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(totalW * dpr));
    canvas.height = Math.max(1, Math.round(totalH * dpr));

    var ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    var path = buildPiecePath(cellW, cellH, edges, pad);
    var boardW = cellW * cols;
    var boardH = cellH * rows;

    ctx.save();
    ctx.clip(path);
    ctx.drawImage(
      sourceImage,
      pad - col * cellW,
      pad - row * cellH,
      boardW,
      boardH
    );
    ctx.restore();

    if (!strokeOnly) {
      // Subtle dark outline + faint bright inner bevel so pieces separate cleanly without hiding art.
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(48, 43, 53, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.stroke(path);
      ctx.restore();

      ctx.save();
      ctx.clip(path);
      ctx.strokeStyle = "rgba(255, 246, 233, 0.42)";
      ctx.lineWidth = 2;
      ctx.stroke(path);
      ctx.restore();
    }

    return {
      canvas: canvas,
      path: path,
      pad: pad,
      totalW: totalW,
      totalH: totalH,
      totalSize: Math.max(totalW, totalH)
    };
  }

  var api = {
    PAD_RATIO: PAD_RATIO,
    mulberry32: mulberry32,
    createEdgeMap: createEdgeMap,
    getPieceEdges: getPieceEdges,
    getCanonicalSegments: getCanonicalSegments,
    getPiecePad: getPiecePad,
    buildPiecePath: buildPiecePath,
    renderPieceCanvas: renderPieceCanvas
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.PuzzleShapes = api;
})(typeof window !== "undefined" ? window : globalThis);
