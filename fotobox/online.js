"use strict";

(function attachGabutinOnline(global) {
  const PEER_PREFIX = "gabutin-fb-";
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const CODE_LENGTH = 6;
  const JOIN_TIMEOUT_MS = 20000;
  const MAX_JOIN_ATTEMPTS = 3;
  const JOIN_RETRY_DELAY_MS = 2500;
  const RECONNECT_DELAY_MS = 1200;

  const PEER_OPTIONS = {
    debug: 1,
    pingInterval: 5000,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" },
      ],
    },
  };

  function generateRoomCode() {
    let code = "";
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      code += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    }
    return code;
  }

  function extractRoomCode(rawInput) {
    const trimmed = String(rawInput || "").trim();
    if (!trimmed) return null;

    try {
      const maybeUrl = new URL(trimmed);
      const fromParam = maybeUrl.searchParams.get("room");
      if (fromParam) {
        const cleanedParam = fromParam.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        return cleanedParam.length === CODE_LENGTH ? cleanedParam : null;
      }
    } catch (_) {
      // Not a full URL; check query pattern or bare code below.
    }

    const queryMatch = trimmed.match(/[?&]room=([a-zA-Z0-9]{6})/i);
    if (queryMatch) {
      return queryMatch[1].toUpperCase();
    }

    const cleaned = trimmed.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    return cleaned.length === CODE_LENGTH ? cleaned : null;
  }

  function buildInviteUrl(code) {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("room", code);
    return url.toString();
  }

  class OnlineRoomController {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.peer = null;
      this.localStream = null;
      this.isHost = false;
      this.roomSize = 2;
      this.roomCode = "";
      this.playerIndex = 0;
      this.myPeerId = "";
      this.hostPeerId = "";
      this.participants = [];
      this.guestConns = new Map();
      this.mediaCalls = new Map();
      this.hostConn = null;
      this.collectedShots = [];
      this.isCapturing = false;
      this.destroyed = false;
      this._reconnectTimer = null;
      this._joinRetryTimer = null;
    }

    _ensurePeerAvailable() {
      if (typeof global.Peer === "undefined") {
        throw new Error("Koneksi online (PeerJS) belum termuat. Cek koneksi internet kamu lalu muat ulang halaman.");
      }
    }

    _emitStatus(message) {
      if (!this.destroyed && this.cb.onStatus) {
        this.cb.onStatus(message);
      }
    }

    _emitRoster() {
      const list = this.participants.slice().sort((a, b) => a.playerIndex - b.playerIndex);
      if (this.cb.onRosterChange) {
        this.cb.onRosterChange(list, {
          roomCode: this.roomCode,
          roomSize: this.roomSize,
          isHost: this.isHost,
          playerIndex: this.playerIndex,
        });
      }
    }

    _setupAutoReconnect(peer) {
      peer.on("disconnected", () => {
        if (this.destroyed || peer.destroyed) return;
        this._emitStatus("Menyambung ulang ke server room...");
        if (this._reconnectTimer) return;
        this._reconnectTimer = setTimeout(() => {
          this._reconnectTimer = null;
          if (!this.destroyed && !peer.destroyed && peer.disconnected) {
            try {
              peer.reconnect();
            } catch (_) {}
          }
        }, RECONNECT_DELAY_MS);
      });
    }

    ensureConnected() {
      if (this.destroyed || !this.peer || this.peer.destroyed) return;
      if (this.peer.disconnected) {
        this._emitStatus("Menyambung ulang ke server room...");
        try {
          this.peer.reconnect();
        } catch (_) {}
      }
    }

    _broadcast(payload) {
      this.guestConns.forEach((conn) => {
        if (conn && conn.open) {
          conn.send(payload);
        }
      });
    }

    _broadcastRoster() {
      const list = this.participants.slice().sort((a, b) => a.playerIndex - b.playerIndex);
      this._broadcast({ type: "roster", participants: list });
      this._emitRoster();
    }

    _nextFreePlayerIndex() {
      const used = new Set(this.participants.map((p) => p.playerIndex));
      for (let i = 1; i < this.roomSize; i += 1) {
        if (!used.has(i)) return i;
      }
      return -1;
    }

    _registerMediaCall(call) {
      if (!call) return;
      const peerId = call.peer;
      const existing = this.mediaCalls.get(peerId);
      if (existing && existing !== call) {
        try {
          existing.close();
        } catch (_) {}
      }
      this.mediaCalls.set(peerId, call);

      call.on("stream", (remoteStream) => {
        if (!this.destroyed && this.cb.onRemoteStream) {
          this.cb.onRemoteStream(peerId, remoteStream);
        }
      });
      call.on("close", () => {
        if (this.mediaCalls.get(peerId) === call) {
          this.mediaCalls.delete(peerId);
        }
      });
      call.on("error", () => {
        if (this.mediaCalls.get(peerId) === call) {
          this.mediaCalls.delete(peerId);
        }
      });
    }

    _callPeerWithStream(targetPeerId) {
      if (!this.peer || !this.localStream || !targetPeerId || targetPeerId === this.myPeerId) return;
      if (this.mediaCalls.has(targetPeerId)) return;
      try {
        const call = this.peer.call(targetPeerId, this.localStream);
        this._registerMediaCall(call);
      } catch (_) {}
    }

    _closeMediaCall(peerId) {
      const call = this.mediaCalls.get(peerId);
      if (call) {
        try {
          call.close();
        } catch (_) {}
        this.mediaCalls.delete(peerId);
      }
    }

    _attachCommonPeerHandlers(peer) {
      peer.on("call", (call) => {
        if (this.destroyed) {
          try {
            call.close();
          } catch (_) {}
          return;
        }
        try {
          call.answer(this.localStream || undefined);
          this._registerMediaCall(call);
        } catch (_) {}
      });
    }

    createRoom(roomSize, playerName, localStream) {
      this._ensurePeerAvailable();
      this.isHost = true;
      this.roomSize = roomSize;
      this.localStream = localStream;
      this.playerIndex = 0;

      const cleanName = String(playerName || "").trim() || "Host";
      let attempts = 0;

      return new Promise((resolve, reject) => {
        const tryCreate = () => {
          if (this.destroyed) {
            reject(new Error("Room dibatalkan."));
            return;
          }
          const code = generateRoomCode();
          const peer = new global.Peer(PEER_PREFIX + code, PEER_OPTIONS);
          let opened = false;

          peer.on("open", (id) => {
            if (this.destroyed) {
              peer.destroy();
              reject(new Error("Room dibatalkan."));
              return;
            }
            if (opened) {
              this._emitStatus("Terhubung ke server room.");
              this._emitRoster();
              return;
            }
            opened = true;
            this.peer = peer;
            this.roomCode = code;
            this.myPeerId = id;
            this.hostPeerId = id;
            this.participants = [
              {
                peerId: id,
                playerIndex: 0,
                name: cleanName,
                isHost: true,
                ready: true,
              },
            ];
            this._setupAutoReconnect(peer);
            this._attachCommonPeerHandlers(peer);
            this._wireHostPeer(peer);
            this._emitRoster();
            resolve({ roomCode: code, roomSize: this.roomSize, playerIndex: 0 });
          });

          peer.on("error", (err) => {
            if (!opened && err && err.type === "unavailable-id" && attempts < 3) {
              attempts += 1;
              try {
                peer.destroy();
              } catch (_) {}
              tryCreate();
              return;
            }
            if (!opened) {
              try {
                peer.destroy();
              } catch (_) {}
              reject(new Error("Gagal membuat room online. Coba lagi sebentar."));
              return;
            }
            if (!this.destroyed && this.cb.onError) {
              this.cb.onError("Gangguan koneksi room. Coba buat ulang jika teman terputus.");
            }
          });
        };

        tryCreate();
      });
    }

    _wireHostPeer(peer) {
      peer.on("connection", (conn) => {
        if (this.destroyed) {
          conn.close();
          return;
        }

        let joined = false;

        conn.on("data", (msg) => {
          if (!msg || typeof msg !== "object" || this.destroyed) return;

          if (msg.type === "join") {
            if (joined) return;
            if (this.isCapturing) {
              conn.send({ type: "reject", reason: "Sesi foto sedang berlangsung." });
              setTimeout(() => conn.close(), 150);
              return;
            }
            const freeIndex = this._nextFreePlayerIndex();
            if (freeIndex === -1) {
              conn.send({ type: "reject", reason: "Room sudah penuh." });
              setTimeout(() => conn.close(), 150);
              return;
            }

            joined = true;
            const guestName = String(msg.name || "").trim() || `Teman ${freeIndex}`;
            const participant = {
              peerId: conn.peer,
              playerIndex: freeIndex,
              name: guestName,
              isHost: false,
              ready: false,
            };
            this.participants.push(participant);
            this.guestConns.set(conn.peer, conn);

            conn.send({
              type: "welcome",
              roomCode: this.roomCode,
              roomSize: this.roomSize,
              playerIndex: freeIndex,
              peerId: conn.peer,
              participants: this.participants.slice().sort((a, b) => a.playerIndex - b.playerIndex),
            });
            this._broadcastRoster();
            return;
          }

          if (!joined) return;

          if (msg.type === "ready") {
            const p = this.participants.find((item) => item.peerId === conn.peer);
            if (p) {
              p.ready = Boolean(msg.ready);
              this._broadcastRoster();
            }
            return;
          }

          if (msg.type === "shot") {
            this._recordShot(msg.slotIndex, msg.dataUrl);
          }
        });

        const handleDisconnect = () => {
          if (!joined) return;
          joined = false;
          this.guestConns.delete(conn.peer);
          this._closeMediaCall(conn.peer);
          const beforeLen = this.participants.length;
          this.participants = this.participants.filter((p) => p.peerId !== conn.peer);

          if (this.participants.length !== beforeLen) {
            if (this.isCapturing) {
              this.isCapturing = false;
              this.collectedShots = [];
              this.participants.forEach((p) => {
                if (!p.isHost) p.ready = false;
              });
              this._broadcast({
                type: "capture_aborted",
                reason: "Salah satu teman keluar saat sesi foto berlangsung.",
              });
              if (this.cb.onError) {
                this.cb.onError("Salah satu teman terputus saat sesi foto berlangsung.");
              }
            }
            this._broadcastRoster();
          }
        };

        conn.on("close", handleDisconnect);
        conn.on("error", handleDisconnect);
      });
    }

    _recordShot(slotIndex, dataUrl) {
      if (!this.isCapturing) return;
      if (typeof slotIndex !== "number" || slotIndex < 0 || slotIndex > 3 || !dataUrl) return;
      this.collectedShots[slotIndex] = dataUrl;

      const allDone =
        this.collectedShots.length === 4 &&
        this.collectedShots.every((item) => typeof item === "string" && item.length > 0);

      if (allDone) {
        const finalPhotos = this.collectedShots.slice();
        this.isCapturing = false;
        this._broadcast({ type: "all_photos", photos: finalPhotos });
        if (this.cb.onAllPhotos) {
          this.cb.onAllPhotos(finalPhotos);
        }
      }
    }

    hostStartCapture() {
      if (!this.isHost || this.isCapturing) return false;
      if (this.participants.length < this.roomSize) return false;
      if (!this.participants.every((p) => p.isHost || p.ready)) return false;

      const shotsPerPerson = 4 / this.roomSize;
      const startAtOffsetMs = 450;
      this.isCapturing = true;
      this.collectedShots = [null, null, null, null];

      this._broadcast({
        type: "start_capture",
        shotsPerPerson,
        startAtOffsetMs,
      });

      if (this.cb.onCaptureStart) {
        this.cb.onCaptureStart({ shotsPerPerson, startAtOffsetMs });
      }
      return true;
    }

    hostSubmitLocalShot(slotIndex, dataUrl) {
      if (!this.isHost) return;
      this._recordShot(slotIndex, dataUrl);
    }

    hostRequestRetake() {
      if (!this.isHost) return;
      this.isCapturing = false;
      this.collectedShots = [];
      this.participants.forEach((p) => {
        if (!p.isHost) p.ready = false;
      });
      this._broadcast({ type: "retake_ready" });
      this._broadcastRoster();
      if (this.cb.onRetake) {
        this.cb.onRetake();
      }
    }

    joinRoom(roomCode, playerName, localStream) {
      this._ensurePeerAvailable();
      const code = extractRoomCode(roomCode);
      if (!code) {
        return Promise.reject(new Error("Kode room harus 6 huruf/angka yang valid."));
      }

      this.isHost = false;
      this.roomCode = code;
      this.hostPeerId = PEER_PREFIX + code;
      this.localStream = localStream;
      const cleanName = String(playerName || "").trim() || "Teman";

      return new Promise((resolve, reject) => {
        let settled = false;
        let peerOpened = false;
        let connectAttempts = 0;
        let activeConn = null;

        const peer = new global.Peer(PEER_OPTIONS);
        const timeoutId = setTimeout(() => {
          if (!settled) {
            settled = true;
            if (this._joinRetryTimer) {
              clearTimeout(this._joinRetryTimer);
              this._joinRetryTimer = null;
            }
            this.destroy(false);
            reject(
              new Error(
                `Room ${code} tidak ditemukan. Pastikan Host membuat room di perangkat/tab lain dan halaman Host masih terbuka.`
              )
            );
          }
        }, JOIN_TIMEOUT_MS);

        const fail = (message) => {
          if (!settled) {
            settled = true;
            clearTimeout(timeoutId);
            if (this._joinRetryTimer) {
              clearTimeout(this._joinRetryTimer);
              this._joinRetryTimer = null;
            }
            this.destroy(false);
            reject(new Error(message));
          }
        };

        const attemptConnect = () => {
          if (settled || this.destroyed || peer.destroyed) return;
          connectAttempts += 1;

          if (activeConn) {
            try {
              activeConn.close();
            } catch (_) {}
          }

          const conn = peer.connect(this.hostPeerId, { reliable: true });
          activeConn = conn;
          this.hostConn = conn;

          conn.on("open", () => {
            if (settled || activeConn !== conn) return;
            conn.send({ type: "join", name: cleanName });
          });

          conn.on("data", (msg) => {
            if (!msg || typeof msg !== "object" || this.destroyed || activeConn !== conn) return;

            if (msg.type === "reject") {
              fail(msg.reason || "Tidak bisa masuk ke room.");
              return;
            }

            if (msg.type === "welcome") {
              if (!settled) {
                settled = true;
                clearTimeout(timeoutId);
                if (this._joinRetryTimer) {
                  clearTimeout(this._joinRetryTimer);
                  this._joinRetryTimer = null;
                }
                this.roomCode = msg.roomCode || code;
                this.roomSize = msg.roomSize || 2;
                this.playerIndex = msg.playerIndex;
                this.participants = Array.isArray(msg.participants) ? msg.participants : [];
                this._setupAutoReconnect(peer);
                this._callPeerWithStream(this.hostPeerId);
                this._syncMeshCalls();
                this._emitRoster();
                resolve({
                  roomCode: this.roomCode,
                  roomSize: this.roomSize,
                  playerIndex: this.playerIndex,
                });
              }
              return;
            }

            if (msg.type === "roster") {
              this.participants = Array.isArray(msg.participants) ? msg.participants : [];
              this._syncMeshCalls();
              this._emitRoster();
              return;
            }

            if (msg.type === "start_capture") {
              this.isCapturing = true;
              if (this.cb.onCaptureStart) {
                this.cb.onCaptureStart({
                  shotsPerPerson: msg.shotsPerPerson || 4 / this.roomSize,
                  startAtOffsetMs: msg.startAtOffsetMs || 450,
                });
              }
              return;
            }

            if (msg.type === "all_photos") {
              this.isCapturing = false;
              if (this.cb.onAllPhotos && Array.isArray(msg.photos)) {
                this.cb.onAllPhotos(msg.photos);
              }
              return;
            }

            if (msg.type === "retake_ready") {
              this.isCapturing = false;
              if (this.cb.onRetake) {
                this.cb.onRetake();
              }
              return;
            }

            if (msg.type === "capture_aborted") {
              this.isCapturing = false;
              if (this.cb.onError) {
                this.cb.onError(msg.reason || "Sesi foto dibatalkan.");
              }
              return;
            }

            if (msg.type === "room_closed") {
              if (!this.destroyed && this.cb.onRoomClosed) {
                this.cb.onRoomClosed(msg.reason || "Host menutup room.");
              }
            }
          });

          conn.on("close", () => {
            if (activeConn !== conn) return;
            if (!settled) return;
            if (!this.destroyed && this.cb.onRoomClosed) {
              this.cb.onRoomClosed("Koneksi ke host terputus.");
            }
          });

          conn.on("error", () => {
            if (activeConn !== conn) return;
            if (!settled && connectAttempts >= MAX_JOIN_ATTEMPTS) {
              fail("Gagal menghubungi host room.");
            }
          });
        };

        peer.on("open", (id) => {
          if (this.destroyed) {
            fail("Dibatalkan.");
            return;
          }
          if (peerOpened) {
            this._emitStatus("Terhubung ke server room.");
            return;
          }
          peerOpened = true;
          this.peer = peer;
          this.myPeerId = id;
          this._attachCommonPeerHandlers(peer);
          attemptConnect();
        });

        peer.on("error", (err) => {
          if (!settled) {
            if (err && err.type === "peer-unavailable" && connectAttempts < MAX_JOIN_ATTEMPTS) {
              if (activeConn) {
                try {
                  activeConn.close();
                } catch (_) {}
                activeConn = null;
              }
              this._emitStatus(`Mencari room ${code}... (percobaan ${connectAttempts + 1}/${MAX_JOIN_ATTEMPTS})`);
              if (!this._joinRetryTimer) {
                this._joinRetryTimer = setTimeout(() => {
                  this._joinRetryTimer = null;
                  attemptConnect();
                }, JOIN_RETRY_DELAY_MS);
              }
              return;
            }

            const msg =
              err && err.type === "peer-unavailable"
                ? `Room ${code} tidak ditemukan. Pastikan Host membuat room di perangkat/tab lain dan halaman Host masih terbuka.`
                : "Gagal menyambung ke server room.";
            fail(msg);
          } else if (!this.destroyed && this.cb.onError) {
            this.cb.onError("Gangguan koneksi dengan room.");
          }
        });
      });
    }

    _syncMeshCalls() {
      if (this.isHost || !this.myPeerId || !this.localStream) return;
      this.participants.forEach((p) => {
        if (!p.isHost && p.peerId !== this.myPeerId && p.peerId > this.myPeerId) {
          this._callPeerWithStream(p.peerId);
        }
      });
    }

    setReady(ready) {
      if (this.isHost || !this.hostConn || !this.hostConn.open) return;
      this.hostConn.send({ type: "ready", ready: Boolean(ready) });
    }

    sendShot(slotIndex, dataUrl) {
      if (this.isHost) {
        this.hostSubmitLocalShot(slotIndex, dataUrl);
        return;
      }
      if (this.hostConn && this.hostConn.open) {
        this.hostConn.send({ type: "shot", slotIndex, dataUrl });
      }
    }

    destroy(notifyClosed) {
      if (this.destroyed) return;
      if (this._reconnectTimer) {
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
      }
      if (this._joinRetryTimer) {
        clearTimeout(this._joinRetryTimer);
        this._joinRetryTimer = null;
      }
      if (this.isHost && notifyClosed) {
        try {
          this._broadcast({ type: "room_closed", reason: "Host menutup room." });
        } catch (_) {}
      }
      this.destroyed = true;
      this.isCapturing = false;

      this.mediaCalls.forEach((call) => {
        try {
          call.close();
        } catch (_) {}
      });
      this.mediaCalls.clear();

      this.guestConns.forEach((conn) => {
        try {
          conn.close();
        } catch (_) {}
      });
      this.guestConns.clear();

      if (this.hostConn) {
        try {
          this.hostConn.close();
        } catch (_) {}
        this.hostConn = null;
      }

      if (this.peer) {
        try {
          this.peer.destroy();
        } catch (_) {}
        this.peer = null;
      }
    }
  }

  global.GabutinOnline = {
    extractRoomCode,
    buildInviteUrl,
    OnlineRoomController,
  };
})(window);
