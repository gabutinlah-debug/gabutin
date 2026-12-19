(function (root) {
  "use strict";

  var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var LOCAL_PREFIX = "gabutin-puzzle-local-room-";
  var CHANNEL_NAME = "gabutin-puzzle-mp-v1";
  var FIREBASE_APP_CDN = "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js";
  var FIREBASE_DB_CDN = "https://www.gstatic.com/firebasejs/10.14.1/firebase-database-compat.js";
  var PLAYER_COLORS = {
    p1: "#FF6B8A",
    p2: "#8E9BFF"
  };

  var firebaseReadyPromise = null;
  var fbDb = null;
  var serverTimeOffset = 0;
  var localChannel = null;
  var localListeners = {}; // code -> [callbacks]

  function isFirebaseConfigured() {
    var cfg = root.PUZZLE_FIREBASE_CONFIG;
    return Boolean(cfg && typeof cfg.databaseURL === "string" && cfg.databaseURL.trim().length > 0);
  }

  function isDemoMode() {
    return !isFirebaseConfigured();
  }

  function generateRoomCode() {
    var out = "";
    for (var i = 0; i < 5; i++) {
      out += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    }
    return out;
  }

  function normalizeCode(raw) {
    return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  }

  function sanitizeName(raw, fallback) {
    var clean = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 16);
    return clean || fallback;
  }

  function getShareUrl(code) {
    var url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("room", normalizeCode(code));
    return url.toString();
  }

  function getServerNow() {
    return Date.now() + serverTimeOffset;
  }

  function clone(obj) {
    return obj === undefined || obj === null ? null : JSON.parse(JSON.stringify(obj));
  }

  function deepSet(obj, pathParts, val) {
    if (!pathParts.length) return;
    var cur = obj;
    for (var i = 0; i < pathParts.length - 1; i++) {
      var k = pathParts[i];
      if (!cur[k] || typeof cur[k] !== "object") cur[k] = {};
      cur = cur[k];
    }
    var last = pathParts[pathParts.length - 1];
    if (val === null || val === undefined) {
      delete cur[last];
    } else {
      cur[last] = clone(val);
    }
  }

  /* ---------------- Dynamic Firebase Loader ---------------- */

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.getAttribute("data-loaded") === "1") {
          resolve();
          return;
        }
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", function () {
          reject(new Error("Gagal memuat Firebase SDK."));
        }, { once: true });
        return;
      }
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.addEventListener("load", function () {
        s.setAttribute("data-loaded", "1");
        resolve();
      }, { once: true });
      s.addEventListener("error", function () {
        reject(new Error("Gagal memuat Firebase SDK. Cek koneksi internet."));
      }, { once: true });
      document.head.appendChild(s);
    });
  }

  function ensureFirebase() {
    if (firebaseReadyPromise) {
      return firebaseReadyPromise.then(function (db) {
        if (db && typeof db.goOnline === "function") db.goOnline();
        return db;
      });
    }
    firebaseReadyPromise = loadScript(FIREBASE_APP_CDN)
      .then(function () {
        return loadScript(FIREBASE_DB_CDN);
      })
      .then(function () {
        if (!root.firebase || typeof root.firebase.initializeApp !== "function") {
          throw new Error("Firebase tidak tersedia.");
        }
        var app = root.firebase.apps && root.firebase.apps.length
          ? root.firebase.app()
          : root.firebase.initializeApp(root.PUZZLE_FIREBASE_CONFIG);
        fbDb = root.firebase.database(app);
        try {
          fbDb.ref(".info/serverTimeOffset").on("value", function (snap) {
            var val = snap.val();
            if (typeof val === "number") serverTimeOffset = val;
          });
        } catch (err) {
          // Fallback to local clock if offset listener fails.
        }
        return fbDb;
      })
      .catch(function (err) {
        firebaseReadyPromise = null;
        throw err;
      });
    return firebaseReadyPromise;
  }

  /* ---------------- Local 2-Tab Demo Storage ---------------- */

  function ensureLocalChannel() {
    if (localChannel || typeof BroadcastChannel !== "function") return localChannel;
    localChannel = new BroadcastChannel(CHANNEL_NAME);
    localChannel.addEventListener("message", function (ev) {
      var data = ev.data;
      if (!data || !data.code) return;
      notifyLocal(data.code, readLocalRoom(data.code));
    });
    window.addEventListener("storage", function (ev) {
      if (!ev.key || ev.key.indexOf(LOCAL_PREFIX) !== 0) return;
      var code = ev.key.slice(LOCAL_PREFIX.length);
      notifyLocal(code, readLocalRoom(code));
    });
    return localChannel;
  }

  function readLocalRoom(code) {
    try {
      var raw = window.localStorage.getItem(LOCAL_PREFIX + code);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function writeLocalRoom(code, room) {
    try {
      if (room === null) {
        window.localStorage.removeItem(LOCAL_PREFIX + code);
      } else {
        window.localStorage.setItem(LOCAL_PREFIX + code, JSON.stringify(room));
      }
    } catch (err) {
      throw new Error("Penyimpanan lokal penuh atau diblokir.");
    }
    ensureLocalChannel();
    if (localChannel) {
      localChannel.postMessage({ code: code, ts: Date.now() });
    }
    notifyLocal(code, clone(room));
  }

  function patchLocalRoom(code, updater) {
    var room = readLocalRoom(code);
    if (!room) return null;
    var next = updater(room);
    writeLocalRoom(code, next);
    return next;
  }

  function notifyLocal(code, room) {
    var list = localListeners[code];
    if (!list || !list.length) return;
    for (var i = 0; i < list.length; i++) {
      list[i](clone(room));
    }
  }

  /* ---------------- Room Schema Builders ---------------- */

  function makePlayer(name, role) {
    return {
      name: sanitizeName(name, role === "p1" ? "Host" : "Teman"),
      color: PLAYER_COLORS[role],
      ready: role === "p1",
      joined: 0,
      total: 0,
      moves: 0,
      finished: false,
      elapsedMs: 0,
      joinedAt: getServerNow()
    };
  }

  function makeInitialRoom(opts) {
    return {
      meta: {
        mode: opts.mode === "coop" ? "coop" : "versus",
        status: "lobby",
        hostId: "p1",
        createdAt: getServerNow()
      },
      settings: {
        imageId: opts.imageId || "kantin",
        difficultyId: opts.difficultyId || "easy"
      },
      players: {
        p1: makePlayer(opts.playerName, "p1")
      }
    };
  }

  /* ---------------- Public API ---------------- */

  function createRoom(opts) {
    var roomData = makeInitialRoom(opts || {});

    if (isDemoMode()) {
      ensureLocalChannel();
      var code = generateRoomCode();
      var guard = 0;
      while (readLocalRoom(code) && guard++ < 15) {
        code = generateRoomCode();
      }
      writeLocalRoom(code, roomData);
      return Promise.resolve({ code: code, role: "p1", room: clone(roomData) });
    }

    return ensureFirebase().then(function (db) {
      function tryCreate(attempts) {
        var code = generateRoomCode();
        var ref = db.ref("rooms/" + code);
        return ref.once("value").then(function (snap) {
          if (snap.exists()) {
            if (attempts > 1) return tryCreate(attempts - 1);
            throw new Error("Gagal membuat kode room unik. Coba lagi.");
          }
          return ref.set(roomData).then(function () {
            try {
              ref.onDisconnect().remove();
            } catch (err) {
              // Ignore disconnect hook failures.
            }
            return { code: code, role: "p1", room: clone(roomData) };
          });
        });
      }
      return tryCreate(8);
    });
  }

  function joinRoom(opts) {
    var code = normalizeCode(opts && opts.code);
    if (code.length !== 5) {
      return Promise.reject(new Error("Kode room harus 5 huruf/angka."));
    }
    var playerObj = makePlayer(opts && opts.playerName, "p2");

    if (isDemoMode()) {
      ensureLocalChannel();
      var room = readLocalRoom(code);
      if (!room || !room.meta || !room.players || !room.players.p1) {
        return Promise.reject(new Error("Room tidak ditemukan. Cek kode room ya."));
      }
      if (room.players.p2) {
        return Promise.reject(new Error("Room sudah penuh (maks 2 pemain)."));
      }
      if (room.meta.status !== "lobby") {
        return Promise.reject(new Error("Permainan di room ini sudah dimulai."));
      }
      room.players.p2 = playerObj;
      writeLocalRoom(code, room);
      return Promise.resolve({ code: code, role: "p2", room: clone(room) });
    }

    return ensureFirebase().then(function (db) {
      var ref = db.ref("rooms/" + code);
      return ref.once("value").then(function (snap) {
        var room = snap.val();
        if (!room || !room.meta || !room.players || !room.players.p1) {
          throw new Error("Room tidak ditemukan. Cek kode room ya.");
        }
        if (room.players.p2) {
          throw new Error("Room sudah penuh (maks 2 pemain).");
        }
        if (room.meta.status !== "lobby") {
          throw new Error("Permainan di room ini sudah dimulai.");
        }
        return ref.child("players/p2").set(playerObj).then(function () {
          try {
            ref.child("players/p2").onDisconnect().remove();
            ref.child("coop/locks/p2").onDisconnect().remove();
            ref.child("coop/drags/p2").onDisconnect().remove();
          } catch (err) {
            // Ignore disconnect hook failures.
          }
          room.players.p2 = playerObj;
          return { code: code, role: "p2", room: clone(room) };
        });
      });
    });
  }

  function subscribeRoom(code, callback) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      ensureLocalChannel();
      if (!localListeners[safeCode]) localListeners[safeCode] = [];
      localListeners[safeCode].push(callback);
      callback(readLocalRoom(safeCode));
      return function unsubscribe() {
        var list = localListeners[safeCode];
        if (!list) return;
        var idx = list.indexOf(callback);
        if (idx >= 0) list.splice(idx, 1);
      };
    }

    var active = true;
    var ref = null;
    var handler = function (snap) {
      if (!active) return;
      callback(snap.val());
    };

    ensureFirebase().then(function (db) {
      if (!active) return;
      ref = db.ref("rooms/" + safeCode);
      ref.on("value", handler);
    });

    return function unsubscribe() {
      active = false;
      if (ref) {
        ref.off("value", handler);
      }
    };
  }

  function leaveRoom(code, role) {
    var safeCode = normalizeCode(code);
    if (!safeCode || !role) return Promise.resolve();

    if (isDemoMode()) {
      var room = readLocalRoom(safeCode);
      if (!room) return Promise.resolve();
      if (role === "p1") {
        writeLocalRoom(safeCode, null);
      } else {
        patchLocalRoom(safeCode, function (r) {
          if (r.players) delete r.players[role];
          if (r.coop && r.coop.locks) delete r.coop.locks[role];
          if (r.coop && r.coop.drags) delete r.coop.drags[role];
          if (r.meta && r.meta.status !== "lobby") {
            r.meta.status = "lobby";
          }
          return r;
        });
      }
      return Promise.resolve();
    }

    return ensureFirebase().then(function (db) {
      var ref = db.ref("rooms/" + safeCode);
      var goOffline = function () {
        if (typeof db.goOffline === "function") db.goOffline();
      };
      if (role === "p1") {
        try {
          ref.onDisconnect().cancel();
        } catch (err) {
          // Ignore.
        }
        return ref.remove().then(goOffline, function (err) {
          goOffline();
          throw err;
        });
      }
      try {
        ref.child("players/" + role).onDisconnect().cancel();
        ref.child("coop/locks/" + role).onDisconnect().cancel();
        ref.child("coop/drags/" + role).onDisconnect().cancel();
      } catch (err) {
        // Ignore.
      }
      var updates = {};
      updates["players/" + role] = null;
      updates["coop/locks/" + role] = null;
      updates["coop/drags/" + role] = null;
      return ref.update(updates).then(goOffline, function (err) {
        goOffline();
        throw err;
      });
    }).catch(function () {
      if (fbDb && typeof fbDb.goOffline === "function") fbDb.goOffline();
      // Ignore cleanup errors on unload.
    });
  }

  function updateSettings(code, patch) {
    var safeCode = normalizeCode(code);
    if (!safeCode || !patch) return Promise.resolve();

    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        if (!r.meta) r.meta = {};
        if (!r.settings) r.settings = {};
        if (patch.mode === "coop" || patch.mode === "versus") {
          r.meta.mode = patch.mode;
        }
        if (typeof patch.imageId === "string") {
          r.settings.imageId = patch.imageId;
        }
        if (typeof patch.difficultyId === "string") {
          r.settings.difficultyId = patch.difficultyId;
        }
        if (patch.customPhoto === null) {
          delete r.settings.customPhotoData;
          delete r.settings.customPhotoW;
          delete r.settings.customPhotoH;
        } else if (patch.customPhoto && patch.customPhoto.dataUrl) {
          r.settings.customPhotoData = patch.customPhoto.dataUrl;
          r.settings.customPhotoW = patch.customPhoto.width;
          r.settings.customPhotoH = patch.customPhoto.height;
        }
        return r;
      });
      return Promise.resolve();
    }

    return ensureFirebase().then(function (db) {
      var updates = {};
      if (patch.mode === "coop" || patch.mode === "versus") {
        updates["meta/mode"] = patch.mode;
      }
      if (typeof patch.imageId === "string") {
        updates["settings/imageId"] = patch.imageId;
      }
      if (typeof patch.difficultyId === "string") {
        updates["settings/difficultyId"] = patch.difficultyId;
      }
      if (patch.customPhoto === null) {
        updates["settings/customPhotoData"] = null;
        updates["settings/customPhotoW"] = null;
        updates["settings/customPhotoH"] = null;
      } else if (patch.customPhoto && patch.customPhoto.dataUrl) {
        updates["settings/customPhotoData"] = patch.customPhoto.dataUrl;
        updates["settings/customPhotoW"] = patch.customPhoto.width;
        updates["settings/customPhotoH"] = patch.customPhoto.height;
      }
      return db.ref("rooms/" + safeCode).update(updates);
    });
  }

  function setReady(code, role, ready) {
    var safeCode = normalizeCode(code);
    var flag = Boolean(ready);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        deepSet(r, ["players", role, "ready"], flag);
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      return db.ref("rooms/" + safeCode + "/players/" + role + "/ready").set(flag);
    });
  }

  function startMatch(code, seed) {
    var safeCode = normalizeCode(code);
    var actualSeed = seed === undefined || seed === null
      ? (Math.floor(Math.random() * 0xffffffff) >>> 0)
      : (seed >>> 0);
    var startAt = getServerNow() + 3200;

    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        r.meta.status = "countdown";
        r.match = { seed: actualSeed, startAt: startAt };
        delete r.coop;
        ["p1", "p2"].forEach(function (k) {
          if (r.players && r.players[k]) {
            r.players[k].joined = 0;
            r.players[k].total = 0;
            r.players[k].moves = 0;
            r.players[k].finished = false;
            r.players[k].elapsedMs = 0;
          }
        });
        return r;
      });
      return Promise.resolve({ seed: actualSeed, startAt: startAt });
    }

    return ensureFirebase().then(function (db) {
      var updates = {
        "meta/status": "countdown",
        "match": { seed: actualSeed, startAt: startAt },
        "coop": null
      };
      ["p1", "p2"].forEach(function (k) {
        updates["players/" + k + "/joined"] = 0;
        updates["players/" + k + "/total"] = 0;
        updates["players/" + k + "/moves"] = 0;
        updates["players/" + k + "/finished"] = false;
        updates["players/" + k + "/elapsedMs"] = 0;
      });
      return db.ref("rooms/" + safeCode).update(updates).then(function () {
        return { seed: actualSeed, startAt: startAt };
      });
    });
  }

  function markPlaying(code) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        if (r.meta && r.meta.status === "countdown") r.meta.status = "playing";
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      return db.ref("rooms/" + safeCode + "/meta/status").set("playing");
    });
  }

  function markFinished(code) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        if (r.meta) r.meta.status = "finished";
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      return db.ref("rooms/" + safeCode + "/meta/status").set("finished");
    });
  }

  function returnToLobby(code) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        r.meta.status = "lobby";
        delete r.match;
        delete r.coop;
        if (r.players && r.players.p2) r.players.p2.ready = false;
        ["p1", "p2"].forEach(function (k) {
          if (r.players && r.players[k]) {
            r.players[k].joined = 0;
            r.players[k].total = 0;
            r.players[k].moves = 0;
            r.players[k].finished = false;
            r.players[k].elapsedMs = 0;
          }
        });
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      var updates = {
        "meta/status": "lobby",
        "match": null,
        "coop": null
      };
      ["p1", "p2"].forEach(function (k) {
        updates["players/" + k + "/joined"] = 0;
        updates["players/" + k + "/total"] = 0;
        updates["players/" + k + "/moves"] = 0;
        updates["players/" + k + "/finished"] = false;
        updates["players/" + k + "/elapsedMs"] = 0;
      });
      updates["players/p2/ready"] = false;
      return db.ref("rooms/" + safeCode).update(updates);
    });
  }

  function sendVersusProgress(code, role, joined, total, moves) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        if (!r.players || !r.players[role]) return r;
        r.players[role].joined = joined;
        r.players[role].total = total;
        r.players[role].moves = moves;
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      var updates = {};
      updates["players/" + role + "/joined"] = joined;
      updates["players/" + role + "/total"] = total;
      updates["players/" + role + "/moves"] = moves;
      return db.ref("rooms/" + safeCode).update(updates);
    });
  }

  function sendVersusFinish(code, role, elapsedMs, moves, total) {
    var safeCode = normalizeCode(code);
    var safeMs = Math.max(0, Math.round(elapsedMs));

    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        if (!r.players || !r.players[role]) return r;
        r.players[role].joined = total;
        r.players[role].total = total;
        r.players[role].moves = moves;
        r.players[role].finished = true;
        r.players[role].elapsedMs = safeMs;
        if (!r.match) r.match = {};
        if (!r.match.winnerRole) r.match.winnerRole = role;
        var allDone = (!r.players.p1 || r.players.p1.finished) && (!r.players.p2 || r.players.p2.finished);
        if (allDone && r.meta) r.meta.status = "finished";
        return r;
      });
      return Promise.resolve();
    }

    return ensureFirebase().then(function (db) {
      var ref = db.ref("rooms/" + safeCode);
      var updates = {};
      updates["players/" + role + "/joined"] = total;
      updates["players/" + role + "/total"] = total;
      updates["players/" + role + "/moves"] = moves;
      updates["players/" + role + "/finished"] = true;
      updates["players/" + role + "/elapsedMs"] = safeMs;
      return ref.update(updates).then(function () {
        return ref.child("match/winnerRole").transaction(function (current) {
          return current || role;
        });
      });
    });
  }

  function setCoopLock(code, role, pieceIds, name, color) {
    var safeCode = normalizeCode(code);
    var payload = {
      pieceIds: pieceIds,
      name: sanitizeName(name, role === "p1" ? "Host" : "Teman"),
      color: color || PLAYER_COLORS[role],
      ts: getServerNow()
    };
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        deepSet(r, ["coop", "locks", role], payload);
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      return db.ref("rooms/" + safeCode + "/coop/locks/" + role).set(payload);
    });
  }

  function clearCoopLock(code, role) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        if (r.coop && r.coop.locks) delete r.coop.locks[role];
        if (r.coop && r.coop.drags) delete r.coop.drags[role];
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      var updates = {};
      updates["coop/locks/" + role] = null;
      updates["coop/drags/" + role] = null;
      return db.ref("rooms/" + safeCode).update(updates);
    });
  }

  function sendCoopDrag(code, role, payload) {
    var safeCode = normalizeCode(code);
    var body = {
      pieceIds: payload.pieceIds,
      anchorId: payload.anchorId,
      nx: Math.round(payload.nx * 10000) / 10000,
      ny: Math.round(payload.ny * 10000) / 10000,
      ts: getServerNow()
    };
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        deepSet(r, ["coop", "drags", role], body);
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      return db.ref("rooms/" + safeCode + "/coop/drags/" + role).set(body);
    });
  }

  function sendCoopBoard(code, boardState) {
    var safeCode = normalizeCode(code);
    if (isDemoMode()) {
      patchLocalRoom(safeCode, function (r) {
        deepSet(r, ["coop", "version"], boardState.version);
        deepSet(r, ["coop", "board"], boardState);
        if (boardState.completed && r.meta) {
          r.meta.status = "finished";
        }
        return r;
      });
      return Promise.resolve();
    }
    return ensureFirebase().then(function (db) {
      var updates = {
        "coop/version": boardState.version,
        "coop/board": boardState
      };
      if (boardState.completed) {
        updates["meta/status"] = "finished";
      }
      return db.ref("rooms/" + safeCode).update(updates);
    });
  }

  var api = {
    PLAYER_COLORS: PLAYER_COLORS,
    isFirebaseConfigured: isFirebaseConfigured,
    isDemoMode: isDemoMode,
    generateRoomCode: generateRoomCode,
    normalizeCode: normalizeCode,
    sanitizeName: sanitizeName,
    getShareUrl: getShareUrl,
    getServerNow: getServerNow,
    createRoom: createRoom,
    joinRoom: joinRoom,
    subscribeRoom: subscribeRoom,
    leaveRoom: leaveRoom,
    updateSettings: updateSettings,
    setReady: setReady,
    startMatch: startMatch,
    markPlaying: markPlaying,
    markFinished: markFinished,
    returnToLobby: returnToLobby,
    sendVersusProgress: sendVersusProgress,
    sendVersusFinish: sendVersusFinish,
    setCoopLock: setCoopLock,
    clearCoopLock: clearCoopLock,
    sendCoopDrag: sendCoopDrag,
    sendCoopBoard: sendCoopBoard
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.PuzzleMultiplayer = api;
})(typeof window !== "undefined" ? window : globalThis);
