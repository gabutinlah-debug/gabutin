"use strict";

const SITE_URL = "gabutin.pages.dev";
const SHOT_DELAY_SECONDS = 3;

const STRIP = {
  width: 600,
  height: 1800,
  slotW: 520,
  slotH: 390,
  slotX: 40,
  slotYs: [40, 454, 868, 1282],
  footerTop: 1672,
};

const STORY = {
  width: 1080,
  height: 1920,
};

const FRAMES = [
  {
    id: "pejuang-skripsi",
    name: "Pejuang Skripsi",
    src: "frames/pejuang-skripsi.webp",
    storyBg: "story-bg/pejuang-skripsi.webp",
  },
  {
    id: "tanggal-tua",
    name: "Tanggal Tua",
    src: "frames/tanggal-tua.webp",
  },
  {
    id: "uinsuska-panam",
    name: "UIN Suska Panam",
    src: "frames/uinsuska-panam.webp",
  },
  {
    id: "unilak-rumbai",
    name: "Unilak Rumbai",
    src: "frames/unilak-rumbai.webp",
  },
  {
    id: "unri-binawidya",
    name: "UNRI Bina Widya",
    src: "frames/unri-binawidya.webp",
  },
  {
    id: "umri-resmi",
    name: "UMRI Pekanbaru",
    src: "frames/umri-resmi-1200x3600.webp",
  },
];

const INAPP_BROWSER_RE = /FBAN|FBAV|Instagram|BytedanceWebview|musical_ly|TikTok/i;

const dom = {
  inappBanner: document.getElementById("inapp-banner"),
  btnCopyLink: document.getElementById("btn-copy-link"),
  screens: {
    home: document.getElementById("screen-home"),
    roomSetup: document.getElementById("screen-room-setup"),
    online: document.getElementById("screen-online"),
    camera: document.getElementById("screen-camera"),
    result: document.getElementById("screen-result"),
  },
  btnModeSolo: document.getElementById("btn-mode-solo"),
  btnModeDuo: document.getElementById("btn-mode-duo"),
  btnModeQuad: document.getElementById("btn-mode-quad"),
  btnSetupBack: document.getElementById("btn-setup-back"),
  setupModePill: document.getElementById("setup-mode-pill"),
  inputPlayerName: document.getElementById("input-player-name"),
  setupCreateBox: document.getElementById("setup-create-box"),
  btnCreateRoom: document.getElementById("btn-create-room"),
  inputRoomCode: document.getElementById("input-room-code"),
  btnJoinRoom: document.getElementById("btn-join-room"),
  roomSetupFeedback: document.getElementById("room-setup-feedback"),
  btnLeaveRoom: document.getElementById("btn-leave-room"),
  onlineRoomStatus: document.getElementById("online-room-status"),
  onlineRoomCode: document.getElementById("online-room-code"),
  btnShareRoomLink: document.getElementById("btn-share-room-link"),
  btnCopyRoomLink: document.getElementById("btn-copy-room-link"),
  btnCopyRoomCode: document.getElementById("btn-copy-room-code"),
  onlineCopyFeedback: document.getElementById("online-copy-feedback"),
  onlineShotDots: document.getElementById("online-shot-dots"),
  onlineGrid: document.getElementById("online-grid"),
  onlineCountdown: document.getElementById("online-countdown"),
  onlineCountdownLabel: document.getElementById("online-countdown-label"),
  onlineCountdownNum: document.getElementById("online-countdown-num"),
  onlineFlash: document.getElementById("online-flash"),
  onlineCameraError: document.getElementById("online-camera-error"),
  onlineCameraErrorTitle: document.getElementById("online-camera-error-title"),
  onlineCameraErrorDetail: document.getElementById("online-camera-error-detail"),
  btnOnlineRetryCamera: document.getElementById("btn-online-retry-camera"),
  btnOnlineStart: document.getElementById("btn-online-start"),
  btnOnlineReady: document.getElementById("btn-online-ready"),
  onlineHint: document.getElementById("online-hint"),
  btnBackHome: document.getElementById("btn-back-home"),
  shotStatus: document.getElementById("shot-status"),
  shotDots: Array.from(document.querySelectorAll("#shot-dots .shot-dot")),
  video: document.getElementById("camera-video"),
  countdown: document.getElementById("countdown"),
  countdownLabel: document.getElementById("countdown-label"),
  countdownNum: document.getElementById("countdown-num"),
  flash: document.getElementById("flash"),
  cameraError: document.getElementById("camera-error"),
  cameraErrorTitle: document.getElementById("camera-error-title"),
  cameraErrorDetail: document.getElementById("camera-error-detail"),
  btnRetryCamera: document.getElementById("btn-retry-camera"),
  btnCapture: document.getElementById("btn-capture"),
  btnResultHome: document.getElementById("btn-result-home"),
  stripPreview: document.getElementById("strip-preview"),
  framePickerNote: document.getElementById("frame-picker-note"),
  framePicker: document.getElementById("frame-picker"),
  btnSaveStrip: document.getElementById("btn-save-strip"),
  btnSaveStory: document.getElementById("btn-save-story"),
  btnShareStory: document.getElementById("btn-share-story"),
  btnShareStrip: document.getElementById("btn-share-strip"),
  btnRetake: document.getElementById("btn-retake"),
  resultFeedback: document.getElementById("result-feedback"),
};

const state = {
  activeScreen: "home",
  mode: "solo",
  pendingRoomSize: 2,
  stream: null,
  isCapturing: false,
  sessionToken: 0,
  renderToken: 0,
  photos: [],
  selectedFrameId: FRAMES[0].id,
  stripBlob: null,
  previewUrl: null,
  frameCache: new Map(),
  storyThemeCache: new Map(),
  online: {
    controller: null,
    roomSize: 2,
    roomCode: "",
    isHost: false,
    playerIndex: 0,
    participants: [],
    ready: false,
    remoteStreams: new Map(),
    tiles: [],
    gridRoomSize: 0,
  },
};

let idleWatcher = null;

function showScreen(name) {
  state.activeScreen = name;
  Object.entries(dom.screens).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
  if (idleWatcher && name !== "home") {
    idleWatcher.touch();
  }
}

function setResultFeedback(message) {
  dom.resultFeedback.textContent = message;
}

function setRoomSetupFeedback(message) {
  dom.roomSetupFeedback.textContent = message;
}

function revokePreviewUrl() {
  if (state.previewUrl) {
    URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = null;
  }
}

function resetShotDots() {
  dom.shotDots.forEach((dot) => {
    dot.classList.remove("is-active", "is-done");
  });
}

function updateShotDots(activeIndex, doneCount) {
  dom.shotDots.forEach((dot, idx) => {
    dot.classList.toggle("is-done", idx < doneCount);
    dot.classList.toggle("is-active", idx === activeIndex);
  });
}

function renderOnlineShotDots(count) {
  dom.onlineShotDots.innerHTML = "";
  for (let i = 0; i < count; i += 1) {
    const dot = document.createElement("span");
    dot.className = "shot-dot";
    dot.textContent = String(i + 1);
    dom.onlineShotDots.appendChild(dot);
  }
}

function updateOnlineShotDots(activeIndex, doneCount) {
  Array.from(dom.onlineShotDots.children).forEach((dot, idx) => {
    dot.classList.toggle("is-done", idx < doneCount);
    dot.classList.toggle("is-active", idx === activeIndex);
  });
}

function clearCapturedPhotos() {
  state.photos.forEach((canvas) => {
    canvas.width = 0;
    canvas.height = 0;
  });
  state.photos = [];
  state.stripBlob = null;
  revokePreviewUrl();
  dom.stripPreview.removeAttribute("src");
  resetShotDots();
}

function stopCamera() {
  // Bump sessionToken so any running countdown aborts immediately.
  state.sessionToken += 1;
  state.isCapturing = false;
  dom.countdown.hidden = true;
  dom.onlineCountdown.hidden = true;
  dom.btnCapture.disabled = false;
  resetShotDots();

  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }
  dom.video.srcObject = null;
  state.online.tiles.forEach((tile) => {
    if (tile.video && tile.isSelf) {
      tile.video.srcObject = null;
    }
  });
}

function showCameraError(title, detail) {
  dom.cameraErrorTitle.textContent = title;
  dom.cameraErrorDetail.textContent = detail;
  dom.cameraError.hidden = false;
  dom.btnCapture.disabled = true;
}

function hideCameraError() {
  dom.cameraError.hidden = true;
}

function showOnlineCameraError(title, detail) {
  dom.onlineCameraErrorTitle.textContent = title;
  dom.onlineCameraErrorDetail.textContent = detail;
  dom.onlineCameraError.hidden = false;
}

function hideOnlineCameraError() {
  dom.onlineCameraError.hidden = true;
}

function getCameraErrorMessage(err) {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      title: "Halaman belum aman untuk kamera",
      detail: "Browser hanya mengizinkan kamera di HTTPS atau localhost. Pastikan alamat diawali https:// atau dibuka lewat localhost.",
    };
  }
  const name = err && err.name ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return {
      title: "Izin kamera ditolak",
      detail: "Buka ikon gembok/pengaturan situs di browser kamu, ubah izin Kamera ke Izinkan, lalu tekan Coba Lagi.",
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      title: "Kamera tidak ditemukan",
      detail: "Pastikan perangkat kamu punya kamera depan/webcam yang aktif, lalu coba lagi.",
    };
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      title: "Kamera lagi dipakai aplikasi lain",
      detail: "Tutup dulu aplikasi lain yang memakai kamera (misal Zoom, WhatsApp, atau kamera bawaan), lalu tekan Coba Lagi.",
    };
  }
  return {
    title: "Kamera gagal dibuka",
    detail: "Coba muat ulang halaman atau cek izin kamera di pengaturan browser kamu.",
  };
}

async function requestCameraStream() {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("INSECURE_CONTEXT");
  }
  return navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: "user",
      width: { ideal: 1280 },
      height: { ideal: 960 },
    },
    audio: false,
  });
}

async function startCamera() {
  stopCamera();
  hideCameraError();
  dom.shotStatus.textContent = "Membuka kamera...";
  dom.btnCapture.disabled = true;

  try {
    const stream = await requestCameraStream();

    // If user left the camera screen while permission dialog was open, clean up immediately.
    if (state.activeScreen !== "camera") {
      stream.getTracks().forEach((track) => track.stop());
      return false;
    }

    state.stream = stream;
    dom.video.srcObject = stream;
    await dom.video.play();
    dom.shotStatus.textContent = "Siap foto (4 pose)";
    dom.btnCapture.disabled = false;
    return true;
  } catch (err) {
    const msg = getCameraErrorMessage(err && err.message === "INSECURE_CONTEXT" ? null : err);
    showCameraError(msg.title, msg.detail);
    dom.shotStatus.textContent =
      err && err.message === "INSECURE_CONTEXT" ? "Kamera butuh HTTPS" : "Kamera bermasalah";
    return false;
  }
}

async function ensureOnlineCameraStream() {
  if (state.stream && state.stream.getTracks().some((t) => t.readyState === "live")) {
    hideOnlineCameraError();
    return state.stream;
  }
  stopCamera();
  hideOnlineCameraError();

  try {
    const stream = await requestCameraStream();
    state.stream = stream;
    return stream;
  } catch (err) {
    const msg = getCameraErrorMessage(err && err.message === "INSECURE_CONTEXT" ? null : err);
    throw new Error(`${msg.title}: ${msg.detail}`);
  }
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function triggerFlash(flashEl) {
  const target = flashEl || dom.flash;
  target.classList.remove("is-flashing");
  void target.offsetWidth;
  target.classList.add("is-flashing");
}

function computeCenterCrop(srcW, srcH, targetW, targetH) {
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  if (srcRatio > targetRatio) {
    const cropW = srcH * targetRatio;
    return { sx: (srcW - cropW) / 2, sy: 0, sw: cropW, sh: srcH };
  }
  const cropH = srcW / targetRatio;
  return { sx: 0, sy: (srcH - cropH) / 2, sw: srcW, sh: cropH };
}

function captureUnmirroredShot(videoEl) {
  const sourceVideo = videoEl || dom.video;
  const vw = sourceVideo.videoWidth;
  const vh = sourceVideo.videoHeight;
  if (!vw || !vh) {
    throw new Error("Video belum siap.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = STRIP.slotW;
  canvas.height = STRIP.slotH;
  const ctx = canvas.getContext("2d");
  const crop = computeCenterCrop(vw, vh, STRIP.slotW, STRIP.slotH);

  // Draw directly without scaleX(-1) so saved photos are never mirrored.
  ctx.drawImage(sourceVideo, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, STRIP.slotW, STRIP.slotH);
  return canvas;
}

async function runCountdown(seconds, shotNumber, totalShots, token, elements) {
  const overlay = elements ? elements.overlay : dom.countdown;
  const label = elements ? elements.label : dom.countdownLabel;
  const num = elements ? elements.num : dom.countdownNum;

  label.textContent = `Pose ${shotNumber} / ${totalShots}`;
  overlay.hidden = false;
  for (let n = seconds; n >= 1; n -= 1) {
    if (token !== state.sessionToken) {
      overlay.hidden = true;
      return false;
    }
    num.textContent = String(n);
    num.classList.remove("is-ticking");
    void num.offsetWidth;
    num.classList.add("is-ticking");
    await waitMs(1000);
  }
  overlay.hidden = true;
  return token === state.sessionToken;
}

async function startCaptureSequence() {
  if (state.isCapturing || !state.stream) return;

  clearCapturedPhotos();
  state.isCapturing = true;
  const token = state.sessionToken;
  dom.btnCapture.disabled = true;

  for (let i = 0; i < 4; i += 1) {
    dom.shotStatus.textContent = `Foto ${i + 1} dari 4`;
    updateShotDots(i, i);

    const ok = await runCountdown(SHOT_DELAY_SECONDS, i + 1, 4, token);
    if (!ok) return;

    try {
      const shot = captureUnmirroredShot(dom.video);
      state.photos.push(shot);
      updateShotDots(-1, i + 1);
      triggerFlash(dom.flash);
      if (i < 3) {
        // Brief beat so the flash feedback stays visible before the next 3s countdown starts.
        await waitMs(250);
        if (token !== state.sessionToken) return;
      }
    } catch (_) {
      showCameraError("Gagal mengambil foto", "Stream kamera belum siap. Tekan Coba Lagi.");
      stopCamera();
      return;
    }
  }

  stopCamera();
  updateResultActionVisibility();
  showScreen("result");
  await renderStrip();
}

function getSlotLabel(roomSize, playerIndex) {
  if (roomSize === 2) {
    return playerIndex === 0 ? "Kotak 1 & 3" : "Kotak 2 & 4";
  }
  return `Kotak ${playerIndex + 1}`;
}

function ensureOnlineGridBuilt(roomSize) {
  if (state.online.gridRoomSize === roomSize && state.online.tiles.length === roomSize) {
    return;
  }
  dom.onlineGrid.innerHTML = "";
  dom.onlineGrid.classList.toggle("is-duo", roomSize === 2);
  dom.onlineGrid.classList.toggle("is-quad", roomSize === 4);
  state.online.gridRoomSize = roomSize;
  state.online.tiles = [];

  for (let idx = 0; idx < roomSize; idx += 1) {
    const tileEl = document.createElement("div");
    tileEl.className = "online-tile";

    const videoEl = document.createElement("video");
    videoEl.autoplay = true;
    videoEl.playsInline = true;
    videoEl.muted = true;

    const placeholderEl = document.createElement("div");
    placeholderEl.className = "online-tile-placeholder";
    placeholderEl.textContent = "Menunggu teman masuk...";

    const metaEl = document.createElement("div");
    metaEl.className = "online-tile-meta";

    const nameTagEl = document.createElement("span");
    nameTagEl.className = "tile-tag";
    nameTagEl.textContent = getSlotLabel(roomSize, idx);

    const readyBadgeEl = document.createElement("span");
    readyBadgeEl.className = "ready-badge";
    readyBadgeEl.hidden = true;

    metaEl.append(nameTagEl, readyBadgeEl);
    tileEl.append(videoEl, placeholderEl, metaEl);
    dom.onlineGrid.appendChild(tileEl);

    state.online.tiles.push({
      tileEl,
      video: videoEl,
      placeholderEl,
      nameTagEl,
      readyBadgeEl,
      isSelf: false,
      boundStream: null,
    });
  }
}

function renderOnlineGrid() {
  const { roomSize, playerIndex, participants, remoteStreams } = state.online;
  ensureOnlineGridBuilt(roomSize);

  const byIndex = new Map();
  participants.forEach((p) => byIndex.set(p.playerIndex, p));

  state.online.tiles.forEach((tile, idx) => {
    const p = byIndex.get(idx);
    const isSelf = idx === playerIndex;
    tile.isSelf = isSelf;
    tile.tileEl.classList.toggle("is-self", isSelf);

    if (!p) {
      if (tile.boundStream) {
        tile.video.srcObject = null;
        tile.boundStream = null;
      }
      tile.placeholderEl.hidden = false;
      tile.placeholderEl.textContent = `Slot ${idx + 1} kosong\nMenunggu teman...`;
      tile.nameTagEl.textContent = getSlotLabel(roomSize, idx);
      tile.readyBadgeEl.hidden = true;
      return;
    }

    const slotLabel = getSlotLabel(roomSize, idx);
    tile.nameTagEl.textContent = `${p.name}${isSelf ? " (Kamu)" : ""} • ${slotLabel}`;
    tile.readyBadgeEl.hidden = false;
    if (p.isHost) {
      tile.readyBadgeEl.textContent = "Host";
      tile.readyBadgeEl.classList.add("is-ready");
    } else if (p.ready) {
      tile.readyBadgeEl.textContent = "Siap ✓";
      tile.readyBadgeEl.classList.add("is-ready");
    } else {
      tile.readyBadgeEl.textContent = "Belum siap";
      tile.readyBadgeEl.classList.remove("is-ready");
    }

    const targetStream = isSelf ? state.stream : remoteStreams.get(p.peerId) || null;
    if (targetStream) {
      tile.placeholderEl.hidden = true;
      if (tile.boundStream !== targetStream) {
        tile.video.srcObject = targetStream;
        tile.boundStream = targetStream;
        tile.video.play().catch(() => {});
      }
    } else {
      if (tile.boundStream) {
        tile.video.srcObject = null;
        tile.boundStream = null;
      }
      tile.placeholderEl.hidden = false;
      tile.placeholderEl.textContent = `Menghubungkan kamera ${p.name}...`;
    }
  });
}

function updateOnlineControls() {
  const { roomSize, isHost, participants, ready } = state.online;
  const count = participants.length;
  const isFull = count >= roomSize;
  const allGuestsReady = participants.every((p) => p.isHost || p.ready);
  const hasCam = Boolean(state.stream);

  dom.onlineRoomStatus.textContent = `Peserta ${count}/${roomSize}`;
  dom.btnOnlineStart.hidden = !isHost;
  dom.btnOnlineReady.hidden = isHost;

  if (isHost) {
    dom.btnOnlineStart.disabled = state.isCapturing || !hasCam || !isFull || !allGuestsReady;
    if (state.isCapturing) {
      dom.onlineHint.textContent = "Sesi foto sedang berlangsung serentak...";
    } else if (!hasCam) {
      dom.onlineHint.textContent = "Aktifkan kamera dulu untuk mulai.";
    } else if (!isFull) {
      dom.onlineHint.textContent = `Bagikan link atau kode ke teman (${count}/${roomSize} bergabung).`;
    } else if (!allGuestsReady) {
      dom.onlineHint.textContent = "Semua teman sudah masuk! Tunggu mereka klik 'Siap Foto'.";
    } else {
      dom.onlineHint.textContent = "Semua peserta siap! Tekan 'Mulai Foto' untuk countdown bareng.";
    }
  } else {
    dom.btnOnlineReady.disabled = state.isCapturing || !hasCam;
    dom.btnOnlineReady.textContent = ready ? "Sudah Siap ✓ (Klik untuk batal)" : "Siap Foto";
    dom.btnOnlineReady.classList.toggle("btn-mint", !ready);
    dom.btnOnlineReady.classList.toggle("btn-yellow", ready);

    if (state.isCapturing) {
      dom.onlineHint.textContent = "Sesi foto sedang berlangsung serentak...";
    } else if (!hasCam) {
      dom.onlineHint.textContent = "Aktifkan kamera dulu untuk siap foto.";
    } else if (!ready) {
      dom.onlineHint.textContent = "Klik 'Siap Foto' kalau posisimu sudah oke.";
    } else {
      dom.onlineHint.textContent = "Kamu sudah siap! Tunggu Host menekan 'Mulai Foto'.";
    }
  }
}

async function runOnlineCaptureSequence({ shotsPerPerson, startAtOffsetMs }) {
  if (state.isCapturing) return;
  const selfTile = state.online.tiles[state.online.playerIndex];
  if (!selfTile || !selfTile.video || !state.stream) return;

  clearCapturedPhotos();
  state.isCapturing = true;
  const token = state.sessionToken;
  updateOnlineControls();
  renderOnlineShotDots(shotsPerPerson);

  if (startAtOffsetMs > 0) {
    await waitMs(startAtOffsetMs);
    if (token !== state.sessionToken) return;
  }

  const countdownEls = {
    overlay: dom.onlineCountdown,
    label: dom.onlineCountdownLabel,
    num: dom.onlineCountdownNum,
  };

  for (let i = 0; i < shotsPerPerson; i += 1) {
    dom.onlineRoomStatus.textContent = `Pose ${i + 1} / ${shotsPerPerson}`;
    updateOnlineShotDots(i, i);

    const ok = await runCountdown(SHOT_DELAY_SECONDS, i + 1, shotsPerPerson, token, countdownEls);
    if (!ok) return;

    try {
      const shotCanvas = captureUnmirroredShot(selfTile.video);
      const dataUrl = shotCanvas.toDataURL("image/jpeg", 0.9);
      shotCanvas.width = 0;
      shotCanvas.height = 0;

      const slotIndex = i * state.online.roomSize + state.online.playerIndex;
      if (state.online.controller) {
        state.online.controller.sendShot(slotIndex, dataUrl);
      }

      updateOnlineShotDots(-1, i + 1);
      triggerFlash(dom.onlineFlash);
      if (i < shotsPerPerson - 1) {
        await waitMs(350);
        if (token !== state.sessionToken) return;
      }
    } catch (_) {
      showOnlineCameraError("Gagal mengambil foto", "Kamera belum siap. Coba muat ulang kamera.");
      state.isCapturing = false;
      updateOnlineControls();
      return;
    }
  }

  dom.onlineRoomStatus.textContent = "Menggabungkan foto...";
  dom.onlineHint.textContent = "Menunggu foto semua peserta terkumpul...";
}

function dataUrlToSlotCanvas(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = STRIP.slotW;
      canvas.height = STRIP.slotH;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, STRIP.slotW, STRIP.slotH);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error("Gagal membaca foto peserta."));
    img.src = dataUrl;
  });
}

async function handleOnlineAllPhotos(dataUrls) {
  state.isCapturing = false;
  clearCapturedPhotos();
  try {
    const canvases = await Promise.all(dataUrls.slice(0, 4).map(dataUrlToSlotCanvas));
    state.photos = canvases;
    stopCamera();
    updateResultActionVisibility();
    showScreen("result");
    await renderStrip();
  } catch (_) {
    dom.onlineHint.textContent = "Gagal menggabungkan foto peserta. Coba foto ulang.";
    updateOnlineControls();
  }
}

function updateResultActionVisibility() {
  const isGuestOnline = state.mode === "online" && !state.online.isHost;
  dom.framePickerNote.hidden = !isGuestOnline;
  dom.framePicker.querySelectorAll(".frame-option").forEach((btn) => {
    btn.disabled = isGuestOnline;
  });

  if (state.mode === "online") {
    dom.btnResultHome.textContent = "Keluar Room";
    if (state.online.isHost) {
      dom.btnRetake.hidden = false;
      dom.btnRetake.disabled = false;
      dom.btnRetake.textContent = "Foto Lagi Bareng";
    } else {
      dom.btnRetake.hidden = true;
    }
  } else {
    dom.btnResultHome.textContent = "Beranda";
    dom.btnRetake.hidden = false;
    dom.btnRetake.disabled = false;
    dom.btnRetake.textContent = "Foto Lagi";
  }
}

function cleanupOnlineRoom(notifyClosed) {
  if (state.online.controller) {
    state.online.controller.destroy(notifyClosed);
    state.online.controller = null;
  }
  state.online.remoteStreams.clear();
  state.online.participants = [];
  state.online.ready = false;
  state.online.roomCode = "";
  state.online.tiles = [];
  state.online.gridRoomSize = 0;
  dom.onlineGrid.innerHTML = "";
  dom.onlineShotDots.innerHTML = "";
  dom.onlineCopyFeedback.textContent = "";
}

function createRoomController() {
  return new window.GabutinOnline.OnlineRoomController({
    onRosterChange(participants, info) {
      state.online.participants = participants;
      state.online.roomCode = info.roomCode;
      state.online.roomSize = info.roomSize;
      state.online.isHost = info.isHost;
      state.online.playerIndex = info.playerIndex;
      const self = participants.find((p) => p.playerIndex === info.playerIndex);
      state.online.ready = self ? Boolean(self.ready) : state.online.ready;

      dom.onlineRoomCode.textContent = info.roomCode || "------";
      renderOnlineGrid();
      updateOnlineControls();
    },
    onRemoteStream(peerId, stream) {
      state.online.remoteStreams.set(peerId, stream);
      renderOnlineGrid();
    },
    onCaptureStart(payload) {
      runOnlineCaptureSequence(payload);
    },
    onAllPhotos(dataUrls) {
      handleOnlineAllPhotos(dataUrls);
    },
    onFrameChange(frameId) {
      if (state.mode !== "online" || state.online.isHost) return;
      setSelectedFrame(frameId, state.activeScreen === "result");
    },
    async onRetake() {
      clearCapturedPhotos();
      setResultFeedback("");
      state.online.ready = state.online.isHost;
      showScreen("online");
      try {
        await ensureOnlineCameraStream();
        // Update outgoing stream references on controller for newly created tracks.
        if (state.online.controller) {
          state.online.controller.updateLocalStream(state.stream);
        }
      } catch (err) {
        showOnlineCameraError("Kamera bermasalah", err.message);
      }
      renderOnlineGrid();
      updateOnlineControls();
    },
    onError(message) {
      state.isCapturing = false;
      dom.onlineCountdown.hidden = true;
      dom.onlineHint.textContent = message;
      updateOnlineControls();
    },
    onStatus(message) {
      if (state.activeScreen === "roomSetup") {
        setRoomSetupFeedback(message);
      } else if (state.activeScreen === "online") {
        dom.onlineHint.textContent = message;
      }
    },
    onRoomClosed(reason) {
      stopCamera();
      clearCapturedPhotos();
      cleanupOnlineRoom(false);
      state.mode = "solo";
      setRoomSetupFeedback(reason || "Room telah ditutup oleh Host.");
      showScreen("roomSetup");
    },
  });
}

function loadImage(src) {
  if (state.frameCache.has(src)) {
    return state.frameCache.get(src);
  }
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat ${src}`));
    img.src = src;
  });
  state.frameCache.set(src, promise);
  return promise;
}

async function ensureFontsLoaded() {
  await Promise.all([
    document.fonts.load('700 40px "Fredoka"'),
    document.fonts.load('600 24px "Nunito"'),
  ]);
  await document.fonts.ready;
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Gagal membuat gambar PNG."));
    }, "image/png");
  });
}

async function renderStrip() {
  if (state.photos.length !== 4) return;

  const token = ++state.renderToken;
  const frameConfig = FRAMES.find((f) => f.id === state.selectedFrameId) || FRAMES[0];
  setResultFeedback("Menyusun photo strip...");

  try {
    const [frameImg] = await Promise.all([loadImage(frameConfig.src), ensureFontsLoaded()]);
    if (token !== state.renderToken) return;

    const canvas = document.createElement("canvas");
    canvas.width = STRIP.width;
    canvas.height = STRIP.height;
    const ctx = canvas.getContext("2d");

    // Layer order: white background -> 4 photos -> frame overlay -> bottom watermark.
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, STRIP.width, STRIP.height);

    state.photos.forEach((photoCanvas, idx) => {
      ctx.drawImage(photoCanvas, STRIP.slotX, STRIP.slotYs[idx], STRIP.slotW, STRIP.slotH);
    });

    ctx.drawImage(frameImg, 0, 0, STRIP.width, STRIP.height);

    const footerCenterY = STRIP.footerTop + (STRIP.height - STRIP.footerTop) / 2;
    ctx.font = '700 42px "Fredoka", sans-serif';
    ctx.fillStyle = "#302B35";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("gabutin", STRIP.width / 2, footerCenterY);

    const blob = await canvasToPngBlob(canvas);
    canvas.width = 0;
    canvas.height = 0;

    if (token !== state.renderToken) return;

    state.stripBlob = blob;
    revokePreviewUrl();
    state.previewUrl = URL.createObjectURL(blob);
    dom.stripPreview.src = state.previewUrl;
    if (state.mode === "online" && !state.online.isHost) {
      setResultFeedback("Frame mengikuti pilihan Host. Kamu bisa langsung simpan atau bagikan!");
    } else {
      setResultFeedback("");
    }
  } catch (_) {
    setResultFeedback("Gagal menyusun gambar. Coba pilih ulang frame.");
  }
}

const DEFAULT_STORY_THEME = {
  bgTop: "#FFF6E9",
  bgBottom: "#FFEBD2",
  glow: "rgba(255, 209, 102, 0.16)",
  accents: ["#FFD166", "#75D5C8", "#FF6B8A", "#8E9BFF"],
  ink: "#302B35",
  shadow: "rgba(48, 43, 53, 0.22)",
};

function clampUnit(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return { h, s, l };
}

function hslCss(h, s, l, alpha) {
  const hue = ((Math.round(h) % 360) + 360) % 360;
  const sat = Math.round(clampUnit(s, 0, 1) * 100);
  const light = Math.round(clampUnit(l, 0, 1) * 100);
  if (typeof alpha === "number") {
    return `hsla(${hue}, ${sat}%, ${light}%, ${alpha})`;
  }
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

function colorDistance(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function extractStoryThemeFromImage(frameImg, cacheKey) {
  if (state.storyThemeCache.has(cacheKey)) {
    return state.storyThemeCache.get(cacheKey);
  }

  const sampleW = 60;
  const sampleH = 180;
  const canvas = document.createElement("canvas");
  canvas.width = sampleW;
  canvas.height = sampleH;
  let imageData;

  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(frameImg, 0, 0, sampleW, sampleH);
    imageData = ctx.getImageData(0, 0, sampleW, sampleH).data;
  } catch (_) {
    return DEFAULT_STORY_THEME;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }

  const buckets = new Map();
  for (let i = 0; i < imageData.length; i += 4) {
    const a = imageData[i + 3];
    if (a < 200) continue;
    const r = imageData[i];
    const g = imageData[i + 1];
    const b = imageData[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let entry = buckets.get(key);
    if (!entry) {
      entry = { count: 0, rSum: 0, gSum: 0, bSum: 0 };
      buckets.set(key, entry);
    }
    entry.count += 1;
    entry.rSum += r;
    entry.gSum += g;
    entry.bSum += b;
  }

  const ranked = Array.from(buckets.values())
    .map((entry) => {
      const r = entry.rSum / entry.count;
      const g = entry.gSum / entry.count;
      const b = entry.bSum / entry.count;
      const hsl = rgbToHsl(r, g, b);
      return { count: entry.count, r, g, b, h: hsl.h, s: hsl.s, l: hsl.l };
    })
    .sort((a, b) => b.count - a.count);

  if (ranked.length === 0) {
    state.storyThemeCache.set(cacheKey, DEFAULT_STORY_THEME);
    return DEFAULT_STORY_THEME;
  }

  const chromatic = ranked.filter((c) => c.s >= 0.18 && c.l >= 0.12 && c.l <= 0.9);
  const c1 = chromatic[0] || ranked[0];
  const isMono = c1.s < 0.12;

  const c2 =
    chromatic.find((c) => c !== c1 && colorDistance(c, c1) >= 70) ||
    { h: c1.h + 32, s: isMono ? 0.16 : c1.s, l: c1.l };
  const c3 =
    chromatic.find(
      (c) => c !== c1 && c !== c2 && colorDistance(c, c1) >= 70 && colorDistance(c, c2) >= 70
    ) ||
    { h: c1.h - 32, s: isMono ? 0.18 : c1.s, l: c1.l };

  const bgSat1 = isMono ? 0.14 : clampUnit(c1.s, 0.3, 0.65);
  const bgSat2 = isMono ? 0.16 : clampUnit(c2.s, 0.32, 0.68);
  const accentSat = (base) => (isMono ? 0.18 : clampUnit(base.s, 0.55, 0.85));
  const accentLight = (base, fallback) => (isMono ? fallback : clampUnit(base.l, 0.62, 0.74));

  const theme = {
    bgTop: hslCss(c1.h, bgSat1, 0.94),
    bgBottom: hslCss(c2.h, bgSat2, 0.87),
    glow: hslCss(c1.h, bgSat1, 0.62, 0.16),
    accents: [
      hslCss(c1.h, accentSat(c1), accentLight(c1, 0.7)),
      hslCss(c2.h, accentSat(c2), accentLight(c2, 0.74)),
      hslCss(c3.h, accentSat(c3), accentLight(c3, 0.68)),
      hslCss(c1.h + 18, accentSat(c1), accentLight(c1, 0.76)),
    ],
    ink: hslCss(c1.h, isMono ? 0.08 : Math.min(c1.s, 0.42), 0.18),
    shadow: hslCss(c1.h, isMono ? 0.1 : Math.min(c1.s, 0.45), 0.18, 0.24),
  };

  state.storyThemeCache.set(cacheKey, theme);
  return theme;
}

async function resolveStoryTheme(frameConfig) {
  if (frameConfig && frameConfig.storyTheme) {
    return {
      ...DEFAULT_STORY_THEME,
      ...frameConfig.storyTheme,
    };
  }
  if (!frameConfig || !frameConfig.src) {
    return DEFAULT_STORY_THEME;
  }
  try {
    const frameImg = await loadImage(frameConfig.src);
    return extractStoryThemeFromImage(frameImg, frameConfig.src);
  } catch (_) {
    return DEFAULT_STORY_THEME;
  }
}

async function loadOptionalStoryBg(frameConfig) {
  if (!frameConfig || !frameConfig.storyBg) return null;
  try {
    return await loadImage(frameConfig.storyBg);
  } catch (_) {
    return null;
  }
}

function drawImageCover(ctx, img, w, h) {
  const imgW = img.naturalWidth || img.width || w;
  const imgH = img.naturalHeight || img.height || h;
  const scale = Math.max(w / imgW, h / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const dx = (w - drawW) / 2;
  const dy = (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

async function renderStoryCardBlob() {
  if (!state.stripBlob) return null;

  const frameConfig = FRAMES.find((f) => f.id === state.selectedFrameId) || FRAMES[0];
  const [, theme, customBgImg] = await Promise.all([
    ensureFontsLoaded(),
    resolveStoryTheme(frameConfig),
    loadOptionalStoryBg(frameConfig),
  ]);
  const ink = (frameConfig && frameConfig.storyInk) || theme.ink;
  const shadow = (frameConfig && frameConfig.storyShadow) || theme.shadow;
  const stripBitmapUrl = URL.createObjectURL(state.stripBlob);
  try {
    const stripImg = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Gagal memuat strip."));
      img.src = stripBitmapUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = STORY.width;
    canvas.height = STORY.height;
    const ctx = canvas.getContext("2d");

    if (customBgImg) {
      drawImageCover(ctx, customBgImg, STORY.width, STORY.height);
    } else {
      // Gradient background derived from active frame palette
      const bgGrad = ctx.createLinearGradient(0, 0, STORY.width, STORY.height);
      bgGrad.addColorStop(0, theme.bgTop);
      bgGrad.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, STORY.width, STORY.height);

      // Subtle radial glow behind center strip
      const glowGrad = ctx.createRadialGradient(
        STORY.width / 2,
        STORY.height / 2,
        120,
        STORY.width / 2,
        STORY.height / 2,
        680
      );
      glowGrad.addColorStop(0, theme.glow);
      glowGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, STORY.width, STORY.height);

      // Corner accent circles & decorative rings (kept outside strip safe area)
      const accents = theme.accents || DEFAULT_STORY_THEME.accents;
      const cornerDots = [
        { x: 140, y: 210, r: 95, color: accents[0] },
        { x: 935, y: 310, r: 72, color: accents[1] },
        { x: 160, y: 1660, r: 82, color: accents[2] },
        { x: 930, y: 1590, r: 96, color: accents[3] || accents[0] },
      ];
      cornerDots.forEach((dot) => {
        ctx.fillStyle = dot.color;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.save();
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(140, 210, 126, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(930, 1590, 128, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const sideDots = [
        { x: 120, y: 760, r: 22, color: accents[1] },
        { x: 195, y: 1180, r: 16, color: accents[3] || accents[0] },
        { x: 950, y: 840, r: 18, color: accents[2] },
        { x: 895, y: 1240, r: 24, color: accents[0] },
      ];
      ctx.save();
      ctx.globalAlpha = 0.65;
      sideDots.forEach((dot) => {
        ctx.fillStyle = dot.color;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // Header "gabutin"
    ctx.font = '700 68px "Fredoka", sans-serif';
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("gabutin", STORY.width / 2, 130);

    // Centered photo strip keeping exact 1:3 aspect ratio
    const targetStripH = 1440;
    const targetStripW = targetStripH * (STRIP.width / STRIP.height);
    const sx = (STORY.width - targetStripW) / 2;
    const sy = 230;

    ctx.save();
    ctx.shadowColor = shadow;
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 16;
    ctx.drawImage(stripImg, sx, sy, targetStripW, targetStripH);
    ctx.restore();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(sx, sy, targetStripW, targetStripH);

    // Footer URL
    ctx.font = '700 34px "Nunito", sans-serif';
    ctx.fillStyle = ink;
    ctx.fillText(SITE_URL, STORY.width / 2, 1795);

    const blob = await canvasToPngBlob(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return blob;
  } finally {
    URL.revokeObjectURL(stripBitmapUrl);
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function shareOrDownloadImage(blob, filename, label) {
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: "Gabutin Fotobox",
        text: `Foto seru dari Gabutin Fotobox (${SITE_URL})`,
      });
      setResultFeedback(`${label} berhasil dibagikan!`);
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
  setResultFeedback(`Browser belum dukung share langsung, ${label.toLowerCase()} diunduh saja ya!`);
}

async function copyTextWithFallback(text, promptMsg) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    window.prompt(promptMsg, text);
    return false;
  }
}

function setSelectedFrame(frameId, shouldRender) {
  if (!FRAMES.some((f) => f.id === frameId)) return;
  state.selectedFrameId = frameId;
  dom.framePicker.querySelectorAll(".frame-option").forEach((el) => {
    el.setAttribute("aria-pressed", String(el.dataset.frameId === frameId));
  });
  if (shouldRender && state.photos.length === 4) {
    renderStrip();
  }
}

function initFramePicker() {
  FRAMES.forEach((frame) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "frame-option";
    btn.dataset.frameId = frame.id;
    btn.setAttribute("aria-pressed", String(frame.id === state.selectedFrameId));

    const thumb = document.createElement("img");
    thumb.src = frame.src;
    thumb.alt = `Frame ${frame.name}`;

    const label = document.createElement("span");
    label.textContent = frame.name;

    btn.append(thumb, label);
    btn.addEventListener("click", () => {
      if (state.mode === "online" && !state.online.isHost) return;
      if (state.selectedFrameId === frame.id) return;
      setSelectedFrame(frame.id, true);
      if (state.mode === "online" && state.online.isHost && state.online.controller) {
        state.online.controller.hostSetFrame(frame.id);
      }
    });

    dom.framePicker.appendChild(btn);
  });
}

function initInAppBanner() {
  if (!INAPP_BROWSER_RE.test(navigator.userAgent || "")) return;
  dom.inappBanner.hidden = false;

  dom.btnCopyLink.addEventListener("click", async () => {
    const url = window.location.href;
    const copied = await copyTextWithFallback(url, "Salin link ini lalu buka di Chrome atau Safari:");
    if (copied) {
      dom.btnCopyLink.textContent = "Tersalin!";
    }
  });
}

function openRoomSetup(roomSize) {
  state.pendingRoomSize = roomSize;
  dom.setupModePill.textContent = roomSize === 4 ? "Mode Ber4 (Online)" : "Mode Berdua (Online)";
  setRoomSetupFeedback("");
  showScreen("roomSetup");
}

function returnToHome() {
  stopCamera();
  clearCapturedPhotos();
  cleanupOnlineRoom(true);
  state.mode = "solo";
  setResultFeedback("");
  showScreen("home");
}

function wireEvents() {
  dom.btnModeSolo.addEventListener("click", async () => {
    cleanupOnlineRoom(false);
    state.mode = "solo";
    showScreen("camera");
    await startCamera();
  });

  dom.btnModeDuo.addEventListener("click", () => {
    openRoomSetup(2);
  });

  dom.btnModeQuad.addEventListener("click", () => {
    openRoomSetup(4);
  });

  dom.btnSetupBack.addEventListener("click", () => {
    stopCamera();
    cleanupOnlineRoom(false);
    dom.btnCreateRoom.disabled = false;
    dom.btnJoinRoom.disabled = false;
    setRoomSetupFeedback("");
    showScreen("home");
  });

  dom.btnCreateRoom.addEventListener("click", async () => {
    setRoomSetupFeedback("Membuka kamera & membuat room...");
    dom.btnCreateRoom.disabled = true;
    dom.btnJoinRoom.disabled = true;

    try {
      const stream = await ensureOnlineCameraStream();
      cleanupOnlineRoom(false);
      state.mode = "online";
      state.online.roomSize = state.pendingRoomSize;
      state.online.isHost = true;
      state.online.playerIndex = 0;
      state.online.ready = true;
      state.online.controller = createRoomController();
      state.online.controller.currentFrameId = state.selectedFrameId;

      const info = await state.online.controller.createRoom(
        state.pendingRoomSize,
        dom.inputPlayerName.value,
        stream
      );
      renderOnlineShotDots(4 / info.roomSize);
      showScreen("online");
      renderOnlineGrid();
      updateOnlineControls();
      setRoomSetupFeedback("");
    } catch (err) {
      stopCamera();
      cleanupOnlineRoom(false);
      if (err && err.cancelled) return;
      setRoomSetupFeedback(err && err.message ? err.message : "Gagal membuat room.");
    } finally {
      dom.btnCreateRoom.disabled = false;
      dom.btnJoinRoom.disabled = false;
    }
  });

  dom.btnJoinRoom.addEventListener("click", async () => {
    const code = window.GabutinOnline.extractRoomCode(dom.inputRoomCode.value);
    if (!code) {
      setRoomSetupFeedback("Masukkan kode room 6 huruf atau link undangan yang valid.");
      return;
    }

    setRoomSetupFeedback(`Membuka kamera & masuk ke room ${code}...`);
    dom.btnCreateRoom.disabled = true;
    dom.btnJoinRoom.disabled = true;

    try {
      const stream = await ensureOnlineCameraStream();
      cleanupOnlineRoom(false);
      state.mode = "online";
      state.online.isHost = false;
      state.online.ready = false;
      state.online.controller = createRoomController();

      const info = await state.online.controller.joinRoom(
        code,
        dom.inputPlayerName.value,
        stream
      );
      renderOnlineShotDots(4 / info.roomSize);
      showScreen("online");
      renderOnlineGrid();
      updateOnlineControls();
      setRoomSetupFeedback("");
    } catch (err) {
      stopCamera();
      cleanupOnlineRoom(false);
      if (err && err.cancelled) return;
      setRoomSetupFeedback(err && err.message ? err.message : "Gagal bergabung ke room.");
    } finally {
      dom.btnCreateRoom.disabled = false;
      dom.btnJoinRoom.disabled = false;
    }
  });

  dom.btnLeaveRoom.addEventListener("click", () => {
    returnToHome();
  });

  dom.btnCopyRoomLink.addEventListener("click", async () => {
    if (!state.online.roomCode) return;
    const link = window.GabutinOnline.buildInviteUrl(state.online.roomCode);
    const copied = await copyTextWithFallback(link, "Salin link room ini untuk temanmu:");
    dom.onlineCopyFeedback.textContent = copied ? "Link room tersalin! Kirim ke temanmu." : "";
  });

  dom.btnShareRoomLink.addEventListener("click", async () => {
    if (!state.online.roomCode) return;
    const code = state.online.roomCode;
    const link = window.GabutinOnline.buildInviteUrl(code);
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Gabutin Fotobox",
          text: `Yuk foto bareng di Gabutin Fotobox! Kode room: ${code}`,
          url: link,
        });
        dom.onlineCopyFeedback.textContent = "Undangan room dibagikan!";
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    const copied = await copyTextWithFallback(link, "Salin link room ini untuk temanmu:");
    dom.onlineCopyFeedback.textContent = copied ? "Link room tersalin! Kirim ke temanmu." : "";
  });

  dom.btnCopyRoomCode.addEventListener("click", async () => {
    if (!state.online.roomCode) return;
    const copied = await copyTextWithFallback(state.online.roomCode, "Salin kode room ini:");
    dom.onlineCopyFeedback.textContent = copied ? `Kode ${state.online.roomCode} tersalin!` : "";
  });

  dom.btnOnlineRetryCamera.addEventListener("click", async () => {
    try {
      const stream = await ensureOnlineCameraStream();
      if (state.online.controller) {
        state.online.controller.updateLocalStream(stream);
      }
      renderOnlineGrid();
      updateOnlineControls();
    } catch (err) {
      showOnlineCameraError("Kamera bermasalah", err.message);
    }
  });

  dom.btnOnlineReady.addEventListener("click", () => {
    if (!state.online.controller || state.online.isHost || state.isCapturing) return;
    state.online.ready = !state.online.ready;
    state.online.controller.setReady(state.online.ready);
    updateOnlineControls();
  });

  dom.btnOnlineStart.addEventListener("click", () => {
    if (!state.online.controller || !state.online.isHost || state.isCapturing) return;
    state.online.controller.hostStartCapture();
  });

  dom.btnBackHome.addEventListener("click", () => {
    returnToHome();
  });

  dom.btnResultHome.addEventListener("click", () => {
    returnToHome();
  });

  dom.btnRetryCamera.addEventListener("click", () => {
    startCamera();
  });

  dom.btnCapture.addEventListener("click", () => {
    startCaptureSequence();
  });

  dom.btnSaveStrip.addEventListener("click", () => {
    if (!state.stripBlob) return;
    downloadBlob(state.stripBlob, "gabutin-fotobox-strip.png");
    setResultFeedback("Strip berhasil disimpan!");
  });

  dom.btnSaveStory.addEventListener("click", async () => {
    if (!state.stripBlob) return;
    dom.btnSaveStory.disabled = true;
    setResultFeedback("Membuat Kartu Story 1080x1920...");
    try {
      const storyBlob = await renderStoryCardBlob();
      if (storyBlob) {
        downloadBlob(storyBlob, "gabutin-fotobox-story.png");
        setResultFeedback("Kartu Story berhasil disimpan!");
      }
    } catch (_) {
      setResultFeedback("Gagal membuat Kartu Story.");
    } finally {
      dom.btnSaveStory.disabled = false;
    }
  });

  dom.btnShareStory.addEventListener("click", async () => {
    if (!state.stripBlob) return;
    dom.btnShareStory.disabled = true;
    setResultFeedback("Menyiapkan Kartu Story untuk dibagikan...");
    try {
      const storyBlob = await renderStoryCardBlob();
      if (storyBlob) {
        await shareOrDownloadImage(storyBlob, "gabutin-fotobox-story.png", "Kartu Story");
      }
    } catch (_) {
      setResultFeedback("Gagal membagikan Kartu Story.");
    } finally {
      dom.btnShareStory.disabled = false;
    }
  });

  dom.btnShareStrip.addEventListener("click", async () => {
    if (!state.stripBlob) return;
    dom.btnShareStrip.disabled = true;
    try {
      await shareOrDownloadImage(state.stripBlob, "gabutin-fotobox-strip.png", "Strip Foto");
    } catch (_) {
      setResultFeedback("Gagal membagikan Strip Foto.");
    } finally {
      dom.btnShareStrip.disabled = false;
    }
  });

  dom.btnRetake.addEventListener("click", async () => {
    if (state.mode === "online") {
      if (state.online.controller && state.online.isHost) {
        state.online.controller.hostRequestRetake();
      }
      return;
    }
    clearCapturedPhotos();
    setResultFeedback("");
    showScreen("camera");
    await startCamera();
  });

  window.addEventListener("pagehide", () => {
    stopCamera();
    cleanupOnlineRoom(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (state.mode === "online") {
      if (!document.hidden && state.online.controller) {
        state.online.controller.ensureConnected();
      }
      return;
    }
    if (state.mode !== "solo") return;
    if (document.hidden) {
      stopCamera();
    } else if (state.activeScreen === "camera" && !state.stream && dom.cameraError.hidden) {
      showCameraError(
        "Kamera dijeda",
        "Tab sempat disembunyikan, jadi kamera dimatikan otomatis. Tekan Coba Lagi untuk melanjutkan."
      );
      dom.shotStatus.textContent = "Kamera dijeda";
    }
  });
}

function checkInviteQueryOnBoot() {
  const params = new URLSearchParams(window.location.search);
  const rawRoom = params.get("room");
  if (!rawRoom || !window.GabutinOnline) return false;
  const code = window.GabutinOnline.extractRoomCode(rawRoom);
  if (!code) return false;

  dom.inputRoomCode.value = code;
  dom.setupModePill.textContent = "Gabung Room";
  setRoomSetupFeedback(`Kamu diundang ke room ${code}. Klik Gabung Room untuk masuk!`);
  showScreen("roomSetup");
  return true;
}

initInAppBanner();
initFramePicker();
wireEvents();
if (window.GabutinIdle) {
  idleWatcher = window.GabutinIdle.create({
    isActive: () =>
      state.activeScreen !== "home" ||
      Boolean(state.stream) ||
      Boolean(state.online.controller),
    onTimeout: () => {
      returnToHome();
      window.GabutinIdle.showNotice(
        "Sesi Fotobox diakhiri otomatis karena tidak ada aktivitas selama 15 menit."
      );
    },
  });
  idleWatcher.start();
}
if (!checkInviteQueryOnBoot()) {
  showScreen("home");
}
