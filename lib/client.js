/**
 * dsh-meow-cat — browser half.
 *
 * Polls the node half's status endpoint; whenever the finished-turn count
 * increases, a cat 🐈 runs across the bottom of the window with a "喵~"
 * speech bubble and a synthesized meow.
 *
 * The meow is a WAV synthesized at runtime (pitch-gliding "mi-aa-ou" contour
 * with vibrato and a nasal harmonic stack) — no audio assets, no network, no
 * CORS. Playback is primed on the first user gesture to satisfy browser
 * autoplay policies.
 *
 * Config resolution, highest priority first:
 *   1. localStorage "dsh-meow-cat.config" (JSON; re-read every poll, live)
 *   2. built-in DEFAULT_CONFIG below
 */
window.__ModuleLoader__.load({
  id: "dsh-meow-cat",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    /** Cordis plugin name (matches the `id` used in cordis.patch.yml). */
    const name = "meow-cat";
    /** Pure DOM/polling plugin, no ctx service dependencies. */
    const inject = [];

    const DEFAULT_CONFIG = {
      /** master switch */
      enabled: true,
      /** status poll interval (ms) */
      pollMs: 1500,
      /** meow volume 0~1 */
      volume: 1.0,
      /** console diagnostics */
      debug: false,
    };
    const CONFIG_KEY = "dsh-meow-cat.config";
    const STATUS_URL = "/plugins/dsh-meow-cat/status";
    const STYLE_ID = "dsh-meow-cat-style";

    const CSS = `
      .dsh-meow-cat-stage {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        height: 130px;
        overflow: hidden;
        pointer-events: none;
        z-index: 999999;
      }
      .dsh-meow-cat-track {
        position: absolute;
        left: 0;
        bottom: 14px;
        display: flex;
        align-items: flex-end;
        gap: 8px;
        animation: dsh-meow-cat-run 2.8s linear forwards;
        will-change: transform;
      }
      @keyframes dsh-meow-cat-run {
        from { transform: translateX(-140px); }
        to { transform: translateX(calc(100vw + 60px)); }
      }
      .dsh-meow-cat-body {
        display: inline-block;
        font-size: 44px;
        line-height: 1;
        animation: dsh-meow-cat-bounce 0.3s ease-in-out infinite;
      }
      @keyframes dsh-meow-cat-bounce {
        0%, 100% { transform: scaleX(-1) translateY(0); }
        50% { transform: scaleX(-1) translateY(-8px); }
      }
      .dsh-meow-cat-bubble {
        font-size: 14px;
        font-weight: 600;
        color: #fff;
        background: var(--dsw-accent, #f59e0b);
        border-radius: 14px 14px 14px 3px;
        padding: 5px 11px;
        margin-bottom: 30px;
        white-space: nowrap;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
        animation: dsh-meow-cat-bubble-pop 0.3s ease-out;
      }
      @keyframes dsh-meow-cat-bubble-pop {
        from { transform: scale(0.4); opacity: 0; }
        to { transform: scale(1); opacity: 1; }
      }
    `;

    // ── meow synthesis: 16-bit mono PCM WAV → base64 data URI ─────────────

    let cachedMeowUri = null;

    function toBase64(bytes) {
      var binary = "";
      var CHUNK = 0x8000;
      for (var i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      return btoa(binary);
    }

    function getMeowUri() {
      if (cachedMeowUri !== null) return cachedMeowUri;
      var rate = 16000;
      var seconds = 0.65;
      var n = Math.floor(rate * seconds);
      var bytes = new Uint8Array(44 + n * 2);

      function writeStr(offset, s) {
        for (var i = 0; i < s.length; i += 1) bytes[offset + i] = s.charCodeAt(i);
      }
      function writeU32(offset, v) {
        bytes[offset] = v & 255;
        bytes[offset + 1] = (v >> 8) & 255;
        bytes[offset + 2] = (v >> 16) & 255;
        bytes[offset + 3] = (v >> 24) & 255;
      }
      function writeU16(offset, v) {
        bytes[offset] = v & 255;
        bytes[offset + 1] = (v >> 8) & 255;
      }

      writeStr(0, "RIFF");
      writeU32(4, 36 + n * 2);
      writeStr(8, "WAVE");
      writeStr(12, "fmt ");
      writeU32(16, 16);
      writeU16(20, 1); // PCM
      writeU16(22, 1); // mono
      writeU32(24, rate);
      writeU32(28, rate * 2);
      writeU16(32, 2);
      writeU16(34, 16);
      writeStr(36, "data");
      writeU32(40, n * 2);

      var phase = 0;
      for (var i = 0; i < n; i += 1) {
        var t = i / rate;
        var x = t / seconds;
        // "mi-aa-ou" pitch contour: 520Hz → 760Hz → 430Hz
        var f0;
        if (x < 0.25) f0 = 520 + (760 - 520) * (x / 0.25);
        else f0 = 760 + (430 - 760) * ((x - 0.25) / 0.75);
        // gentle vibrato that swells mid-note
        var vib = Math.sin(2 * Math.PI * 28 * t) * 0.035 * Math.sin(Math.PI * x);
        var f = f0 * (1 + vib);
        phase += (2 * Math.PI * f) / rate;
        // harmonic stack for a nasal cat timbre
        var s =
          Math.sin(phase) * 0.55 +
          Math.sin(phase * 2) * 0.28 +
          Math.sin(phase * 3) * 0.14 +
          Math.sin(phase * 4) * 0.05;
        var attack = Math.min(1, t / 0.025);
        var release = Math.min(1, (seconds - t) / 0.14);
        var v = Math.max(-1, Math.min(1, s * attack * release * 0.8));
        var int16 = Math.round(v * 32767);
        var o = 44 + i * 2;
        bytes[o] = int16 & 255;
        bytes[o + 1] = (int16 >> 8) & 255;
      }

      cachedMeowUri = "data:audio/wav;base64," + toBase64(bytes);
      return cachedMeowUri;
    }

    // ── config ────────────────────────────────────────────────────────────

    /** Validate a config fragment; keep only well-typed keys. */
    function normalizeConfig(raw) {
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
      var out = {};
      if (typeof raw.enabled === "boolean") out.enabled = raw.enabled;
      if (typeof raw.pollMs === "number" && raw.pollMs >= 250) out.pollMs = raw.pollMs;
      if (typeof raw.volume === "number" && isFinite(raw.volume)) {
        out.volume = Math.min(1, Math.max(0, raw.volume));
      }
      if (typeof raw.debug === "boolean") out.debug = raw.debug;
      return Object.keys(out).length > 0 ? out : null;
    }

    function loadConfig() {
      try {
        var raw = window.localStorage.getItem(CONFIG_KEY);
        if (raw !== null) {
          var over = normalizeConfig(JSON.parse(raw));
          if (over) return Object.assign({}, DEFAULT_CONFIG, over);
        }
      } catch (error) {
        // malformed localStorage config → fall back to defaults
      }
      return Object.assign({}, DEFAULT_CONFIG);
    }

    // ── the cat ───────────────────────────────────────────────────────────

    function runCat(config, log) {
      var stage = document.createElement("div");
      stage.className = "dsh-meow-cat-stage";
      var track = document.createElement("div");
      track.className = "dsh-meow-cat-track";
      var cat = document.createElement("span");
      cat.className = "dsh-meow-cat-body";
      cat.textContent = "🐈";
      var bubble = document.createElement("span");
      bubble.className = "dsh-meow-cat-bubble";
      bubble.textContent = "喵~";
      track.append(cat, bubble);
      stage.append(track);
      document.body.append(stage);

      track.addEventListener("animationend", (event) => {
        if (event.target === track && event.animationName === "dsh-meow-cat-run") {
          stage.remove();
        }
      });
      // safety net: remove even if animation events never fire
      setTimeout(() => {
        if (stage.isConnected) stage.remove();
      }, 3600);

      var audio = new Audio(getMeowUri());
      audio.volume = config.volume;
      audio.play().catch((error) => log("meow blocked by autoplay policy:", error));
    }

    // ── plugin lifecycle ──────────────────────────────────────────────────

    function apply(ctx) {
      var config = loadConfig();
      var log = (...args) => {
        if (config.debug) console.log("[meow-cat]", ...args);
      };

      var styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      styleEl.textContent = CSS;

      var timer = null;
      var seen = -1; // -1 = no baseline yet; first response sets it without firing

      function poll() {
        config = loadConfig(); // live localStorage override every tick
        if (!config.enabled) return;
        fetch(STATUS_URL, { cache: "no-store" })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (!data || typeof data.count !== "number") return;
            if (seen === -1) {
              seen = data.count;
              log("baseline:", seen);
              return;
            }
            if (data.count > seen) {
              seen = data.count;
              log("turn ended — cat runs (total", seen + ")");
              runCat(config, log);
            }
          })
          .catch(() => {
            // endpoint not reachable (plugin not mounted host-side, offline, …)
          });
      }

      function start() {
        document.head.append(styleEl);
        poll();
        timer = setInterval(poll, config.pollMs);
        log("armed — polling", STATUS_URL, "every", config.pollMs + "ms");
      }

      if (document.head !== null) start();
      else document.addEventListener("DOMContentLoaded", start, { once: true });

      // dsh 的 ctx.effect 会「立即执行」回调,并把回调的返回值当作卸载时的清理函数。
      ctx.effect(() => {
        return () => {
          if (timer !== null) clearInterval(timer);
          if (styleEl !== null && styleEl.isConnected) styleEl.remove();
          var stages = document.querySelectorAll(".dsh-meow-cat-stage");
          stages.forEach((stage) => stage.remove());
        };
      }, "meow-cat: poll loop");
    }

    exports.apply = apply;
    exports.inject = inject;
    exports.name = name;
    return module.exports;
  },
});
