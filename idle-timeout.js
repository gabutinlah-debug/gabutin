(function (root) {
  "use strict";

  var DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
  var DEFAULT_CHECK_MS = 15 * 1000;
  var NOTICE_ID = "gabutin-idle-notice";
  var noticeTimerId = 0;

  function showNotice(message) {
    if (!root.document || !root.document.body || !message) return;

    var el = root.document.getElementById(NOTICE_ID);
    if (!el) {
      el = root.document.createElement("div");
      el.id = NOTICE_ID;
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.style.position = "fixed";
      el.style.top = "16px";
      el.style.left = "50%";
      el.style.transform = "translateX(-50%)";
      el.style.zIndex = "9999";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.gap = "10px";
      el.style.maxWidth = "min(92vw, 440px)";
      el.style.padding = "10px 14px";
      el.style.background = "#FFD166";
      el.style.color = "#302B35";
      el.style.border = "3px solid #302B35";
      el.style.borderRadius = "16px";
      el.style.boxShadow = "0 4px 0 #302B35";
      el.style.fontFamily = '"Nunito", sans-serif';
      el.style.fontSize = "0.92rem";
      el.style.fontWeight = "700";
      el.style.lineHeight = "1.35";

      var textEl = root.document.createElement("span");
      textEl.setAttribute("data-idle-text", "1");
      textEl.style.flex = "1";

      var closeBtn = root.document.createElement("button");
      closeBtn.type = "button";
      closeBtn.setAttribute("aria-label", "Tutup pemberitahuan");
      closeBtn.textContent = "×";
      closeBtn.style.background = "#FFF6E9";
      closeBtn.style.color = "#302B35";
      closeBtn.style.border = "2px solid #302B35";
      closeBtn.style.borderRadius = "999px";
      closeBtn.style.width = "26px";
      closeBtn.style.height = "26px";
      closeBtn.style.padding = "0";
      closeBtn.style.fontSize = "1.05rem";
      closeBtn.style.fontWeight = "700";
      closeBtn.style.lineHeight = "1";
      closeBtn.style.cursor = "pointer";
      closeBtn.style.flexShrink = "0";
      closeBtn.addEventListener("click", function () {
        el.hidden = true;
        if (noticeTimerId) {
          clearTimeout(noticeTimerId);
          noticeTimerId = 0;
        }
      });

      el.appendChild(textEl);
      el.appendChild(closeBtn);
      root.document.body.appendChild(el);
    }

    var msgSpan = el.querySelector("[data-idle-text]");
    if (msgSpan) msgSpan.textContent = String(message);
    el.hidden = false;

    if (noticeTimerId) clearTimeout(noticeTimerId);
    noticeTimerId = setTimeout(function () {
      noticeTimerId = 0;
      el.hidden = true;
    }, 10000);
  }

  function create(opts) {
    var cfg = opts || {};
    var timeoutMs = typeof cfg.timeoutMs === "number" && cfg.timeoutMs > 0
      ? cfg.timeoutMs
      : DEFAULT_TIMEOUT_MS;
    var checkMs = typeof cfg.checkMs === "number" && cfg.checkMs > 0
      ? cfg.checkMs
      : DEFAULT_CHECK_MS;
    var isActiveFn = typeof cfg.isActive === "function" ? cfg.isActive : null;
    var onTimeoutFn = typeof cfg.onTimeout === "function" ? cfg.onTimeout : function () {};

    var lastActivityMs = Date.now();
    var timerId = 0;
    var running = false;
    var listenersBound = false;

    function touch() {
      lastActivityMs = Date.now();
    }

    function checkNow() {
      if (!running) return;
      if (isActiveFn && !isActiveFn()) {
        lastActivityMs = Date.now();
        return;
      }
      if (Date.now() - lastActivityMs >= timeoutMs) {
        lastActivityMs = Date.now();
        onTimeoutFn();
      }
    }

    function onVisibilityChange() {
      if (root.document && root.document.visibilityState === "visible") {
        checkNow();
      }
    }

    function bindListeners() {
      if (listenersBound || !root.addEventListener) return;
      listenersBound = true;
      ["pointerdown", "keydown", "touchstart", "wheel"].forEach(function (evName) {
        root.addEventListener(evName, touch, { passive: true });
      });
      if (root.document && root.document.addEventListener) {
        root.document.addEventListener("visibilitychange", onVisibilityChange);
      }
    }

    function start() {
      bindListeners();
      running = true;
      lastActivityMs = Date.now();
      if (timerId) clearInterval(timerId);
      timerId = setInterval(checkNow, checkMs);
    }

    function stop() {
      running = false;
      if (timerId) {
        clearInterval(timerId);
        timerId = 0;
      }
    }

    function isRunning() {
      return running;
    }

    return {
      start: start,
      stop: stop,
      touch: touch,
      checkNow: checkNow,
      isRunning: isRunning
    };
  }

  root.GabutinIdle = {
    DEFAULT_TIMEOUT_MS: DEFAULT_TIMEOUT_MS,
    DEFAULT_CHECK_MS: DEFAULT_CHECK_MS,
    create: create,
    showNotice: showNotice
  };
})(typeof window !== "undefined" ? window : globalThis);
