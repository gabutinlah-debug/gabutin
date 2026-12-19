/*
 * Satu-satunya berkas yang menyentuh Firebase (modular ESM via import() dinamis saat menang).
 * Antarmuka publik: KatainClaim.klaimNomor(tanggal, tebakanKe) & KatainClaim.setAdapter(mock).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KatainClaim = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var FIREBASE_VERSION = "10.14.1";
  var TIMEOUT_MS = 8000;
  var MAKS_PERCOBAAN = 5;

  var customAdapter = null;
  var firebaseCache = null;

  function configSiap(cfg) {
    if (!cfg || typeof cfg !== "object") return false;
    var wajib = ["apiKey", "authDomain", "databaseURL", "projectId", "appId"];
    for (var i = 0; i < wajib.length; i++) {
      var v = cfg[wajib[i]];
      if (typeof v !== "string" || v.trim() === "" || v.indexOf("ISI_") !== -1) {
        return false;
      }
    }
    return true;
  }

  function denganTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error("timeout"));
      }, ms);
      promise.then(
        function (val) {
          clearTimeout(timer);
          resolve(val);
        },
        function (err) {
          clearTimeout(timer);
          reject(err);
        }
      );
    });
  }

  function buatAdapterFirebase(cfg) {
    if (firebaseCache) return Promise.resolve(firebaseCache);
    var base = "https://www.gstatic.com/firebasejs/" + FIREBASE_VERSION + "/";
    return Promise.all([
      import(base + "firebase-app.js"),
      import(base + "firebase-auth.js"),
      import(base + "firebase-database.js")
    ]).then(function (mods) {
      var appMod = mods[0];
      var authMod = mods[1];
      var dbMod = mods[2];

      var appName = "gabutin-katain";
      var apps = appMod.getApps();
      var app = apps.find(function (a) { return a.name === appName; }) || appMod.initializeApp(cfg, appName);
      var auth = authMod.getAuth(app);
      var db = dbMod.getDatabase(app);

      firebaseCache = {
        connect: function () {
          dbMod.goOnline(db);
        },
        signInAnon: function () {
          if (auth.currentUser) return Promise.resolve(auth.currentUser.uid);
          return authMod.signInAnonymously(auth).then(function (cred) {
            return cred.user.uid;
          });
        },
        getValue: function (path) {
          return dbMod.get(dbMod.ref(db, path)).then(function (snap) {
            return snap.exists() ? snap.val() : null;
          });
        },
        updateMultiPath: function (updates) {
          return dbMod.update(dbMod.ref(db), updates);
        },
        serverTimestamp: function () {
          return dbMod.serverTimestamp();
        },
        disconnect: function () {
          dbMod.goOffline(db);
        }
      };
      return firebaseCache;
    });
  }

  function jalankanKlaim(adapter, tanggal, tebakanKe) {
    if (adapter.connect) adapter.connect();
    return adapter.signInAnon().then(function (uid) {
      var basePath = "katain/" + tanggal;
      var claimPath = basePath + "/penyelesai/" + uid;
      var countPath = basePath + "/jumlahSelesai";

      function coba(percobaan) {
        return adapter.getValue(claimPath).then(function (existing) {
          if (existing && typeof existing.urutan === "number") {
            return { ok: true, urutan: existing.urutan, existing: true };
          }
          return adapter.getValue(countPath).then(function (current) {
            var next = (typeof current === "number" && current >= 0 ? current : 0) + 1;
            var updates = {};
            updates[countPath] = next;
            updates[claimPath] = {
              urutan: next,
              tebakan: tebakanKe,
              ts: adapter.serverTimestamp()
            };
            return adapter.updateMultiPath(updates).then(
              function () {
                return { ok: true, urutan: next, existing: false };
              },
              function (err) {
                if (percobaan + 1 < MAKS_PERCOBAAN) {
                  return coba(percobaan + 1);
                }
                throw err;
              }
            );
          });
        });
      }

      return coba(0);
    });
  }

  function setAdapter(adapter) {
    customAdapter = adapter || null;
  }

  function klaimNomor(tanggal, tebakanKe) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal || ""))) {
      return Promise.resolve({ ok: false, reason: "invalid_date" });
    }
    var tebakan = Number(tebakanKe);
    if (!Number.isInteger(tebakan) || tebakan < 1 || tebakan > 6) {
      return Promise.resolve({ ok: false, reason: "invalid_guess" });
    }

    var adapterPromise;
    if (customAdapter) {
      adapterPromise = Promise.resolve(customAdapter);
    } else {
      var cfg = root.KATAIN_FIREBASE_CONFIG;
      if (!configSiap(cfg)) {
        return Promise.resolve({ ok: false, reason: "unconfigured" });
      }
      adapterPromise = buatAdapterFirebase(cfg);
    }

    var aktifAdapter = null;
    var pekerjaan = adapterPromise.then(function (adapter) {
      aktifAdapter = adapter;
      return jalankanKlaim(adapter, tanggal, tebakan);
    });

    return denganTimeout(pekerjaan, TIMEOUT_MS)
      .catch(function (err) {
        return { ok: false, reason: err && err.message === "timeout" ? "timeout" : "error" };
      })
      .finally(function () {
        if (aktifAdapter && typeof aktifAdapter.disconnect === "function") {
          try {
            aktifAdapter.disconnect();
          } catch (_) {
            // Abaikan error saat menutup koneksi.
          }
        }
      });
  }

  return {
    klaimNomor: klaimNomor,
    setAdapter: setAdapter,
    configSiap: configSiap,
    FIREBASE_VERSION: FIREBASE_VERSION,
    TIMEOUT_MS: TIMEOUT_MS,
    MAKS_PERCOBAAN: MAKS_PERCOBAAN
  };
});
