"use strict";

(function attachGabutinOnline(global) {
  const APP_ID = "gabutin-fotobox-online-v1";
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const CODE_LENGTH = 6;
  const JOIN_TIMEOUT_MS = 45000;
  const JOIN_POLL_INTERVAL_MS = 2000;
  const LEAVE_FLUSH_DELAY_MS = 80;

  const MQTT_RELAY_URLS = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
  ];

  const RTC_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
    ],
  };

  let trysteroModulePromise = null;

  async function loadTrystero() {
    if (!trysteroModulePromise) {
      trysteroModulePromise = (async () => {
        const sources = [
          "https://cdn.jsdelivr.net/npm/trystero@0.21.8/mqtt/+esm",
          "https://esm.sh/trystero@0.21.8/mqtt",
        ];

        for (const url of sources) {
          try {
            const mod = await import(url);
            if (mod && typeof mod.joinRoom === "function" && typeof mod.selfId === "string") {
              return mod;
            }
          } catch (_) {
            // Try next CDN source.
          }
        }

        throw new Error(
          "Gagal memuat modul koneksi online. Cek koneksi internet kamu lalu coba lagi."
        );
      })().catch((err) => {
        trysteroModulePromise = null;
        throw err;
      });
    }
    return trysteroModulePromise;
  }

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

  function createCancelledError() {
    const err = new Error("Dibatalkan.");
    err.cancelled = true;
    return err;
  }

  class OnlineRoomController {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this._trystero = null;
      this.room = null;
      this._sendCtrl = null;
      this._sendShot = null;
      this.localStream = null;
      this.isHost = false;
      this.roomSize = 2;
      this.roomCode = "";
      this.playerIndex = 0;
      this.myPeerId = "";
      this.hostPeerId = "";
      this.participants = [];
      this.connectedPeers = new Set();
      this._sharedStreamPeers = new Set();
      this.collectedShots = [];
      this.receivedFinalShots = [];
      this.currentFrameId = "";
      this.isCapturing = false;
      this.destroyed = false;
      this._joinTimeoutId = null;
      this._joinPollId = null;
      this._pendingCancelReject = null;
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

    _clearJoinTimers() {
      if (this._joinTimeoutId) {
        clearTimeout(this._joinTimeoutId);
        this._joinTimeoutId = null;
      }
      if (this._joinPollId) {
        clearInterval(this._joinPollId);
        this._joinPollId = null;
      }
    }

    _sendCtrlSafe(payload, targetPeerId) {
      if (!this._sendCtrl || this.destroyed) return;
      try {
        if (targetPeerId) {
          this._sendCtrl(payload, targetPeerId);
        } else {
          this._sendCtrl(payload);
        }
      } catch (_) {}
    }

    _sendShotSafe(payload, targetPeerId) {
      if (!this._sendShot || this.destroyed) return;
      try {
        if (targetPeerId) {
          this._sendShot(payload, targetPeerId);
        } else {
          this._sendShot(payload);
        }
      } catch (_) {}
    }

    _shareStreamWithPeer(room, peerId) {
      if (!room || !this.localStream || this.destroyed) return;
      const targets = peerId ? [peerId] : Array.from(this.connectedPeers);
      targets.forEach((id) => {
        if (!id || this._sharedStreamPeers.has(id)) return;
        this._sharedStreamPeers.add(id);
        try {
          const pending = room.addStream(this.localStream, id);
          if (Array.isArray(pending)) {
            Promise.allSettled(pending);
          } else if (pending && typeof pending.catch === "function") {
            pending.catch(() => {});
          }
        } catch (_) {}
      });
    }

    _broadcastRoster() {
      const list = this.participants.slice().sort((a, b) => a.playerIndex - b.playerIndex);
      this._sendCtrlSafe({ type: "roster", participants: list });
      this._emitRoster();
    }

    _nextFreePlayerIndex() {
      const used = new Set(this.participants.map((p) => p.playerIndex));
      for (let i = 1; i < this.roomSize; i += 1) {
        if (!used.has(i)) return i;
      }
      return -1;
    }

    updateLocalStream(newStream) {
      const prevStream = this.localStream;
      if (this.room && prevStream && prevStream !== newStream) {
        try {
          this.room.removeStream(prevStream);
        } catch (_) {}
        this._sharedStreamPeers.clear();
      }
      this.localStream = newStream || null;
      if (this.room && this.localStream && !this.destroyed) {
        this._shareStreamWithPeer(this.room);
      }
    }

    ensureConnected() {
      // mqtt@5 handles WebSocket auto-reconnect internally on visibility resume.
    }

    _openHostRoom(trystero, code) {
      const room = trystero.joinRoom(
        { appId: APP_ID, rtcConfig: RTC_CONFIG, relayUrls: MQTT_RELAY_URLS },
        `room-${code}`
      );
      const [sendCtrl, onCtrl] = room.makeAction("ctrl");
      const [sendShot, onShot] = room.makeAction("shot");

      this.room = room;
      this._sendCtrl = sendCtrl;
      this._sendShot = sendShot;

      room.onPeerJoin((peerId) => {
        if (this.destroyed || this.room !== room) return;
        this.connectedPeers.add(peerId);
        this._shareStreamWithPeer(room, peerId);
        this._sendCtrlSafe(
          {
            type: "host_here",
            roomCode: this.roomCode,
            roomSize: this.roomSize,
          },
          peerId
        );
      });

      room.onPeerLeave((peerId) => {
        if (this.destroyed || this.room !== room) return;
        this.connectedPeers.delete(peerId);
        this._sharedStreamPeers.delete(peerId);
        const beforeLen = this.participants.length;
        this.participants = this.participants.filter((p) => p.peerId !== peerId);

        if (this.participants.length !== beforeLen) {
          if (this.isCapturing) {
            this.isCapturing = false;
            this.collectedShots = [];
            this.participants.forEach((p) => {
              if (!p.isHost) p.ready = false;
            });
            this._sendCtrlSafe({
              type: "capture_aborted",
              reason: "Salah satu teman keluar saat sesi foto berlangsung.",
            });
            if (this.cb.onError) {
              this.cb.onError("Salah satu teman terputus saat sesi foto berlangsung.");
            }
          }
          this._broadcastRoster();
        }
      });

      room.onPeerStream((stream, peerId) => {
        if (!this.destroyed && this.room === room && this.cb.onRemoteStream) {
          this.cb.onRemoteStream(peerId, stream);
        }
      });

      onCtrl((msg, peerId) => {
        if (!msg || typeof msg !== "object" || this.destroyed || this.room !== room) return;

        if (msg.type === "join") {
          const existing = this.participants.find((p) => p.peerId === peerId);
          if (existing) {
            this._sendCtrlSafe(
              {
                type: "welcome",
                hostPeerId: this.myPeerId,
                roomCode: this.roomCode,
                roomSize: this.roomSize,
                playerIndex: existing.playerIndex,
                peerId,
                participants: this.participants.slice().sort((a, b) => a.playerIndex - b.playerIndex),
              },
              peerId
            );
            this._broadcastRoster();
            this._shareStreamWithPeer(room, peerId);
            return;
          }

          if (this.isCapturing) {
            this._sendCtrlSafe({ type: "reject", reason: "Sesi foto sedang berlangsung." }, peerId);
            return;
          }

          const freeIndex = this._nextFreePlayerIndex();
          if (freeIndex === -1) {
            this._sendCtrlSafe({ type: "reject", reason: "Room sudah penuh." }, peerId);
            return;
          }

          const guestName = String(msg.name || "").trim() || `Teman ${freeIndex}`;
          const participant = {
            peerId,
            playerIndex: freeIndex,
            name: guestName,
            isHost: false,
            ready: false,
          };
          this.participants.push(participant);

          this._sendCtrlSafe(
            {
              type: "welcome",
              hostPeerId: this.myPeerId,
              roomCode: this.roomCode,
              roomSize: this.roomSize,
              playerIndex: freeIndex,
              peerId,
              participants: this.participants.slice().sort((a, b) => a.playerIndex - b.playerIndex),
            },
            peerId
          );
          this._broadcastRoster();
          this._shareStreamWithPeer(room, peerId);
          return;
        }

        if (msg.type === "ready") {
          const p = this.participants.find((item) => item.peerId === peerId);
          if (p) {
            p.ready = Boolean(msg.ready);
            this._broadcastRoster();
          }
        }
      });

      onShot((msg) => {
        if (!msg || typeof msg !== "object" || this.destroyed || this.room !== room) return;
        if (msg.kind === "guest_shot") {
          this._recordShot(msg.slotIndex, msg.dataUrl);
        }
      });
    }

    async createRoom(roomSize, playerName, localStream) {
      let rejectPending = null;
      const cancelPromise = new Promise((_, reject) => {
        rejectPending = reject;
      });
      this._pendingCancelReject = rejectPending;

      try {
        const trystero = await Promise.race([loadTrystero(), cancelPromise]);
        if (this.destroyed) {
          throw createCancelledError();
        }

        this._trystero = trystero;
        this.isHost = true;
        this.roomSize = roomSize;
        this.localStream = localStream || null;
        this.playerIndex = 0;

        const code = generateRoomCode();
        const cleanName = String(playerName || "").trim() || "Host";

        this.roomCode = code;
        this.myPeerId = trystero.selfId;
        this.hostPeerId = trystero.selfId;
        this.participants = [
          {
            peerId: trystero.selfId,
            playerIndex: 0,
            name: cleanName,
            isHost: true,
            ready: true,
          },
        ];

        this._openHostRoom(trystero, code);
        this._emitRoster();
        return { roomCode: code, roomSize: this.roomSize, playerIndex: 0 };
      } finally {
        if (this._pendingCancelReject === rejectPending) {
          this._pendingCancelReject = null;
        }
      }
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
        if (this.currentFrameId) {
          this._sendCtrlSafe({ type: "frame_change", frameId: this.currentFrameId });
        }
        for (let i = 0; i < 4; i += 1) {
          this._sendShotSafe({
            kind: "final_shot",
            slotIndex: i,
            dataUrl: finalPhotos[i],
          });
        }
        if (this.cb.onAllPhotos) {
          this.cb.onAllPhotos(finalPhotos);
        }
      }
    }

    hostSetFrame(frameId) {
      if (!this.isHost || !frameId || this.destroyed) return;
      this.currentFrameId = frameId;
      this._sendCtrlSafe({ type: "frame_change", frameId });
    }

    hostStartCapture() {
      if (!this.isHost || this.isCapturing) return false;
      if (this.participants.length < this.roomSize) return false;
      if (!this.participants.every((p) => p.isHost || p.ready)) return false;

      const shotsPerPerson = 4 / this.roomSize;
      const startAtOffsetMs = 450;
      this.isCapturing = true;
      this.collectedShots = [null, null, null, null];

      this._sendCtrlSafe({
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
      this._sendCtrlSafe({ type: "retake_ready" });
      this._broadcastRoster();
      if (this.cb.onRetake) {
        this.cb.onRetake();
      }
    }

    async joinRoom(roomCode, playerName, localStream) {
      const code = extractRoomCode(roomCode);
      if (!code) {
        throw new Error("Kode room harus 6 huruf/angka yang valid.");
      }

      let rejectPending = null;
      const cancelPreload = new Promise((_, reject) => {
        rejectPending = reject;
      });
      this._pendingCancelReject = rejectPending;

      let trystero;
      try {
        trystero = await Promise.race([loadTrystero(), cancelPreload]);
      } finally {
        if (this._pendingCancelReject === rejectPending) {
          this._pendingCancelReject = null;
        }
      }

      if (this.destroyed) {
        throw createCancelledError();
      }

      this._trystero = trystero;
      this.isHost = false;
      this.roomCode = code;
      this.hostPeerId = "";
      this.localStream = localStream || null;
      this.myPeerId = trystero.selfId;
      this.receivedFinalShots = [null, null, null, null];
      const cleanName = String(playerName || "").trim() || "Teman";

      return new Promise((resolve, reject) => {
        let settled = false;
        const startedAt = Date.now();
        this._pendingCancelReject = (err) => {
          if (!settled) {
            settled = true;
            this._clearJoinTimers();
            reject(err);
          }
        };

        const cleanupAndFail = (message) => {
          if (settled) return;
          settled = true;
          this._clearJoinTimers();
          this._pendingCancelReject = null;
          this.destroy(false);
          reject(new Error(message));
        };

        const room = trystero.joinRoom(
          { appId: APP_ID, rtcConfig: RTC_CONFIG, relayUrls: MQTT_RELAY_URLS },
          `room-${code}`
        );
        const [sendCtrl, onCtrl] = room.makeAction("ctrl");
        const [sendShot, onShot] = room.makeAction("shot");

        this.room = room;
        this._sendCtrl = sendCtrl;
        this._sendShot = sendShot;

        const sendJoinToPeers = () => {
          if (settled || this.destroyed) return;
          if (this.hostPeerId) {
            this._sendCtrlSafe({ type: "join", name: cleanName }, this.hostPeerId);
            return;
          }
          this.connectedPeers.forEach((peerId) => {
            this._sendCtrlSafe({ type: "join", name: cleanName }, peerId);
          });
        };

        this._emitStatus(`Mencari room ${code}...`);

        this._joinPollId = setInterval(() => {
          if (settled || this.destroyed) return;
          sendJoinToPeers();
          const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          this._emitStatus(
            `Mencari room ${code}... (${elapsedSec} dtk) — pastikan halaman Host masih terbuka.`
          );
        }, JOIN_POLL_INTERVAL_MS);

        this._joinTimeoutId = setTimeout(() => {
          cleanupAndFail(
            `Room ${code} tidak ditemukan atau Host belum aktif. Pastikan kode benar dan halaman Host masih terbuka di perangkat/tab lain.`
          );
        }, JOIN_TIMEOUT_MS);

        room.onPeerJoin((peerId) => {
          if (this.destroyed || this.room !== room) return;
          this.connectedPeers.add(peerId);
          this._shareStreamWithPeer(room, peerId);
          if (!settled) {
            this._sendCtrlSafe({ type: "join", name: cleanName }, peerId);
          }
        });

        room.onPeerLeave((peerId) => {
          if (this.room !== room) return;
          this.connectedPeers.delete(peerId);
          this._sharedStreamPeers.delete(peerId);
          if (settled && peerId === this.hostPeerId && !this.destroyed) {
            if (this.cb.onRoomClosed) {
              this.cb.onRoomClosed("Koneksi ke host terputus.");
            }
          }
        });

        room.onPeerStream((stream, peerId) => {
          if (!this.destroyed && this.room === room && this.cb.onRemoteStream) {
            this.cb.onRemoteStream(peerId, stream);
          }
        });

        onCtrl((msg, peerId) => {
          if (!msg || typeof msg !== "object" || this.destroyed || this.room !== room) return;

          if (msg.type === "host_here") {
            this.hostPeerId = peerId;
            if (!settled) {
              this._sendCtrlSafe({ type: "join", name: cleanName }, peerId);
            }
            return;
          }

          if (msg.type === "reject") {
            if (!settled && (!this.hostPeerId || peerId === this.hostPeerId)) {
              cleanupAndFail(msg.reason || "Tidak bisa masuk ke room.");
            }
            return;
          }

          if (msg.type === "welcome") {
            if (!settled) {
              settled = true;
              this._clearJoinTimers();
              this._pendingCancelReject = null;
              this.hostPeerId = msg.hostPeerId || peerId;
              this.roomCode = msg.roomCode || code;
              this.roomSize = msg.roomSize || 2;
              this.playerIndex = msg.playerIndex;
              this.participants = Array.isArray(msg.participants) ? msg.participants : [];
              this._shareStreamWithPeer(room);
              this._emitRoster();
              resolve({
                roomCode: this.roomCode,
                roomSize: this.roomSize,
                playerIndex: this.playerIndex,
              });
            }
            return;
          }

          if (!settled || peerId !== this.hostPeerId) return;

          if (msg.type === "frame_change" && typeof msg.frameId === "string") {
            this.currentFrameId = msg.frameId;
            if (this.cb.onFrameChange) {
              this.cb.onFrameChange(msg.frameId);
            }
            return;
          }

          if (msg.type === "roster") {
            this.participants = Array.isArray(msg.participants) ? msg.participants : [];
            this._emitRoster();
            return;
          }

          if (msg.type === "start_capture") {
            this.isCapturing = true;
            this.receivedFinalShots = [null, null, null, null];
            if (this.cb.onCaptureStart) {
              this.cb.onCaptureStart({
                shotsPerPerson: msg.shotsPerPerson || 4 / this.roomSize,
                startAtOffsetMs: msg.startAtOffsetMs || 450,
              });
            }
            return;
          }

          if (msg.type === "retake_ready") {
            this.isCapturing = false;
            this.receivedFinalShots = [null, null, null, null];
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

        onShot((msg, peerId) => {
          if (!msg || typeof msg !== "object" || this.destroyed || this.room !== room) return;
          if (!settled || peerId !== this.hostPeerId) return;

          if (
            msg.kind === "final_shot" &&
            typeof msg.slotIndex === "number" &&
            msg.slotIndex >= 0 &&
            msg.slotIndex <= 3 &&
            msg.dataUrl
          ) {
            this.receivedFinalShots[msg.slotIndex] = msg.dataUrl;
            const allReceived =
              this.receivedFinalShots.length === 4 &&
              this.receivedFinalShots.every((item) => typeof item === "string" && item.length > 0);
            if (allReceived) {
              const finalPhotos = this.receivedFinalShots.slice();
              this.isCapturing = false;
              if (this.cb.onAllPhotos) {
                this.cb.onAllPhotos(finalPhotos);
              }
            }
          }
        });
      });
    }

    setReady(ready) {
      if (this.isHost || !this.hostPeerId) return;
      this._sendCtrlSafe({ type: "ready", ready: Boolean(ready) }, this.hostPeerId);
    }

    sendShot(slotIndex, dataUrl) {
      if (this.isHost) {
        this.hostSubmitLocalShot(slotIndex, dataUrl);
        return;
      }
      if (this.hostPeerId) {
        this._sendShotSafe({ kind: "guest_shot", slotIndex, dataUrl }, this.hostPeerId);
      }
    }

    destroy(notifyClosed) {
      if (this.destroyed) return;
      this._clearJoinTimers();

      const pendingReject = this._pendingCancelReject;
      this._pendingCancelReject = null;

      const roomToLeave = this.room;
      const shouldFlushRoomClosed = Boolean(this.isHost && notifyClosed && this._sendCtrl);

      if (shouldFlushRoomClosed) {
        this._sendCtrlSafe({ type: "room_closed", reason: "Host menutup room." });
      }

      this.destroyed = true;
      this.isCapturing = false;
      this.room = null;
      this._sendCtrl = null;
      this._sendShot = null;
      this.connectedPeers.clear();
      this._sharedStreamPeers.clear();

      if (pendingReject) {
        try {
          pendingReject(createCancelledError());
        } catch (_) {}
      }

      if (roomToLeave) {
        if (shouldFlushRoomClosed) {
          setTimeout(() => {
            try {
              roomToLeave.leave();
            } catch (_) {}
          }, LEAVE_FLUSH_DELAY_MS);
        } else {
          try {
            roomToLeave.leave();
          } catch (_) {}
        }
      }
    }
  }

  global.GabutinOnline = {
    extractRoomCode,
    buildInviteUrl,
    OnlineRoomController,
  };
})(window);
