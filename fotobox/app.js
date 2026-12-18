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
    src: "frames/pejuang-skripsi.png",
  },
  {
    id: "tanggal-tua",
    name: "Tanggal Tua",
    src: "frames/tanggal-tua.png",
  },
];

const INAPP_BROWSER_RE = /FBAN|FBAV|Instagram|BytedanceWebview|musical_ly|TikTok/i;

const dom = {
  inappBanner: document.getElementById("inapp-banner"),
  btnCopyLink: document.getElementById("btn-copy-link"),
  screens: {
    home: document.getElementById("screen-home"),
    camera: document.getElementById("screen-camera"),
    result: document.getElementById("screen-result"),
  },
  btnStart: document.getElementById("btn-start"),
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
  stripPreview: document.getElementById("strip-preview"),
  framePicker: document.getElementById("frame-picker"),
  btnSaveStrip: document.getElementById("btn-save-strip"),
  btnSaveStory: document.getElementById("btn-save-story"),
  btnShare: document.getElementById("btn-share"),
  btnRetake: document.getElementById("btn-retake"),
  resultFeedback: document.getElementById("result-feedback"),
};

const state = {
  activeScreen: "home",
  stream: null,
  isCapturing: false,
  sessionToken: 0,
  renderToken: 0,
  photos: [],
  selectedFrameId: FRAMES[0].id,
  stripBlob: null,
  previewUrl: null,
  frameCache: new Map(),
};

function showScreen(name) {
  state.activeScreen = name;
  Object.entries(dom.screens).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
}

function setResultFeedback(message) {
  dom.resultFeedback.textContent = message;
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
  dom.btnCapture.disabled = false;
  resetShotDots();

  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }
  dom.video.srcObject = null;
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

async function startCamera() {
  stopCamera();
  hideCameraError();
  dom.shotStatus.textContent = "Membuka kamera...";
  dom.btnCapture.disabled = true;

  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const msg = getCameraErrorMessage(null);
    showCameraError(msg.title, msg.detail);
    dom.shotStatus.textContent = "Kamera butuh HTTPS";
    return false;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 960 },
      },
      audio: false,
    });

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
    const msg = getCameraErrorMessage(err);
    showCameraError(msg.title, msg.detail);
    dom.shotStatus.textContent = "Kamera bermasalah";
    return false;
  }
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function triggerFlash() {
  dom.flash.classList.remove("is-flashing");
  void dom.flash.offsetWidth;
  dom.flash.classList.add("is-flashing");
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

function captureUnmirroredShot() {
  const vw = dom.video.videoWidth;
  const vh = dom.video.videoHeight;
  if (!vw || !vh) {
    throw new Error("Video belum siap.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = STRIP.slotW;
  canvas.height = STRIP.slotH;
  const ctx = canvas.getContext("2d");
  const crop = computeCenterCrop(vw, vh, STRIP.slotW, STRIP.slotH);

  // Draw directly without scaleX(-1) so saved photos are never mirrored.
  ctx.drawImage(dom.video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, STRIP.slotW, STRIP.slotH);
  return canvas;
}

async function runCountdown(seconds, shotNumber, token) {
  dom.countdownLabel.textContent = `Pose ${shotNumber} / 4`;
  dom.countdown.hidden = false;
  for (let n = seconds; n >= 1; n -= 1) {
    if (token !== state.sessionToken) {
      dom.countdown.hidden = true;
      return false;
    }
    dom.countdownNum.textContent = String(n);
    dom.countdownNum.classList.remove("is-ticking");
    void dom.countdownNum.offsetWidth;
    dom.countdownNum.classList.add("is-ticking");
    await waitMs(1000);
  }
  dom.countdown.hidden = true;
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

    const ok = await runCountdown(SHOT_DELAY_SECONDS, i + 1, token);
    if (!ok) return;

    try {
      const shot = captureUnmirroredShot();
      state.photos.push(shot);
      updateShotDots(-1, i + 1);
      triggerFlash();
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
  showScreen("result");
  await renderStrip();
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
    setResultFeedback("");
  } catch (_) {
    setResultFeedback("Gagal menyusun gambar. Coba pilih ulang frame.");
  }
}

async function renderStoryCardBlob() {
  if (!state.stripBlob) return null;

  await ensureFontsLoaded();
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

    // Background & playful pastel accents
    ctx.fillStyle = "#FFF6E9";
    ctx.fillRect(0, 0, STORY.width, STORY.height);

    ctx.fillStyle = "#FFD166";
    ctx.beginPath();
    ctx.arc(140, 210, 95, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#75D5C8";
    ctx.beginPath();
    ctx.arc(935, 310, 72, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FF6B8A";
    ctx.beginPath();
    ctx.arc(160, 1660, 82, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#8E9BFF";
    ctx.beginPath();
    ctx.arc(930, 1590, 96, 0, Math.PI * 2);
    ctx.fill();

    // Header "gabutin"
    ctx.font = '700 68px "Fredoka", sans-serif';
    ctx.fillStyle = "#302B35";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("gabutin", STORY.width / 2, 130);

    // Centered photo strip keeping exact 1:3 aspect ratio
    const targetStripH = 1440;
    const targetStripW = targetStripH * (STRIP.width / STRIP.height);
    const sx = (STORY.width - targetStripW) / 2;
    const sy = 230;

    ctx.save();
    ctx.shadowColor = "rgba(48, 43, 53, 0.22)";
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 16;
    ctx.drawImage(stripImg, sx, sy, targetStripW, targetStripH);
    ctx.restore();

    ctx.strokeStyle = "#302B35";
    ctx.lineWidth = 6;
    ctx.strokeRect(sx, sy, targetStripW, targetStripH);

    // Footer URL
    ctx.font = '700 34px "Nunito", sans-serif';
    ctx.fillStyle = "#302B35";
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
      if (state.selectedFrameId === frame.id) return;
      state.selectedFrameId = frame.id;
      dom.framePicker.querySelectorAll(".frame-option").forEach((el) => {
        el.setAttribute("aria-pressed", String(el.dataset.frameId === frame.id));
      });
      renderStrip();
    });

    dom.framePicker.appendChild(btn);
  });
}

function initInAppBanner() {
  if (!INAPP_BROWSER_RE.test(navigator.userAgent || "")) return;
  dom.inappBanner.hidden = false;

  dom.btnCopyLink.addEventListener("click", async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      dom.btnCopyLink.textContent = "Tersalin!";
    } catch (_) {
      window.prompt("Salin link ini lalu buka di Chrome atau Safari:", url);
    }
  });
}

function wireEvents() {
  dom.btnStart.addEventListener("click", async () => {
    showScreen("camera");
    await startCamera();
  });

  dom.btnBackHome.addEventListener("click", () => {
    stopCamera();
    clearCapturedPhotos();
    showScreen("home");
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

  dom.btnShare.addEventListener("click", async () => {
    if (!state.stripBlob) return;
    const file = new File([state.stripBlob], "gabutin-fotobox-strip.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: "Gabutin Fotobox",
          text: `Foto seru dari Gabutin Fotobox (${SITE_URL})`,
        });
        setResultFeedback("Berhasil dibagikan!");
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    downloadBlob(state.stripBlob, "gabutin-fotobox-strip.png");
    setResultFeedback("Browser belum dukung share langsung, strip diunduh saja ya!");
  });

  dom.btnRetake.addEventListener("click", async () => {
    clearCapturedPhotos();
    setResultFeedback("");
    showScreen("camera");
    await startCamera();
  });

  window.addEventListener("pagehide", stopCamera);

  document.addEventListener("visibilitychange", () => {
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

initInAppBanner();
initFramePicker();
wireEvents();
showScreen("home");
