/**
 * Smartschool Combined — shared helpers for the puzzle games (Wordle, Krillion, Farflung, Perceptle, Fermi).
 * Loaded first by every puzzle module (lazy.js); the games themselves live in puzzles/<game>.js.
 *   window.sscPz = { h, btn, pick, shuffle, clamp01, norm, lifecycle, pay, store, style, modal, toast, copy, beep, calm, fmt }
 * Storage: one chrome.storage.local key "sscPuzzles", one object per game (settings, stats, history). Nothing leaves the device.
 */
(function () {
  "use strict";
  if (window.sscPz) return;

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function btn(cls, text) {
    var b = h("button", cls, text);
    b.type = "button";
    return b;
  }
  function pick(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = pick(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  /** Lower case, no accents, only a-z 0-9 and single spaces. */
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  /** Timers, frames and listeners of one game; all stopped when the player leaves (api.onDispose). */
  function lifecycle(api) {
    var timers = [], offs = [], raf = [], dead = false;
    api.onDispose(function () {
      dead = true;
      timers.forEach(function (t) { clearInterval(t); clearTimeout(t); });
      raf.forEach(function (r) { cancelAnimationFrame(r); });
      offs.forEach(function (f) { f(); });
    });
    return {
      dead: function () { return dead; },
      every: function (fn, ms) { var t = setInterval(function () { if (!dead) fn(); }, ms); timers.push(t); return t; },
      later: function (fn, ms) { var t = setTimeout(function () { if (!dead) fn(); }, ms); timers.push(t); return t; },
      frame: function (fn) { var r = requestAnimationFrame(function (ts) { if (!dead) fn(ts); }); raf.push(r); if (raf.length > 50) raf.splice(0, 25); return r; },
      on: function (target, ev, fn, opt) { target.addEventListener(ev, fn, opt); offs.push(function () { target.removeEventListener(ev, fn, opt); }); },
      off: function (fn) { offs.push(fn); },
    };
  }
  /** The game's score becomes coins (at most 40) and, when `rec` > 0, the Arcade record. */
  function pay(api, rec, coins) {
    coins = Math.max(0, Math.min(40, Math.floor(coins)));
    if (rec > 0 && api.record) api.record(rec);
    if (coins > 0 && api.give) api.give(coins);
    return coins;
  }

  var SKEY = "sscPuzzles";
  /** store(id, cb): cb(mem, save) with this game's object; save() writes it back. */
  function store(id, cb) {
    function done(all) {
      all = all && typeof all === "object" ? all : {};
      var mem = all[id] && typeof all[id] === "object" ? all[id] : {};
      cb(mem, function () {
        try {
          chrome.storage.local.get(SKEY, function (r) {
            var cur = (r && r[SKEY]) || {};
            cur[id] = mem;
            delete cur.best; delete cur.lang;   // 6.2.0 kept these at the top level
            var w = {}; w[SKEY] = cur;
            chrome.storage.local.set(w);
          });
        } catch (e) { /* stats are a bonus */ }
      });
    }
    try { chrome.storage.local.get(SKEY, function (r) { done(r && r[SKEY]); }); } catch (e) { done({}); }
  }
  /** Adds the game's CSS to the stage (inside the Hub's shadow root). */
  function style(stage, css) {
    var st = h("style");
    st.textContent = css;
    stage.appendChild(st);
  }
  /** A dialog over `root`: returns { box, close }. Closes on the X, a click outside, or Escape. */
  function modal(root, title, cls, onClose) {
    var back = h("div", "pzm" + (cls ? " " + cls : "")), box = h("div", "pzm-box"), head = h("div", "pzm-head"), x = btn("pzm-x", "×");
    x.setAttribute("aria-label", "Sluiten");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    head.append(h("b", null, title), x);
    box.appendChild(head);
    back.appendChild(box);
    root.appendChild(back);
    function close() {
      if (!back.isConnected) return;
      back.remove();
      document.removeEventListener("keydown", esc, true);
      if (onClose) onClose();
    }
    function esc(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    x.addEventListener("click", close);
    back.addEventListener("pointerdown", function (e) { if (e.target === back) close(); });
    document.addEventListener("keydown", esc, true);
    setTimeout(function () { x.focus({ preventScroll: true }); }, 0);
    return { box: box, close: close, back: back };
  }
  /** A short message in `host` (class pz-toast + extra); stays when ms is 0. */
  function toast(host, text, cls, ms) {
    var t = h("div", "pz-toast" + (cls ? " " + cls : ""), text);
    t.setAttribute("role", "status");
    host.appendChild(t);
    if (ms !== 0) setTimeout(function () { t.classList.add("pz-toast--out"); setTimeout(function () { t.remove(); }, 300); }, ms || 1300);
    return t;
  }
  function copy(text, done) {
    try {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } catch (e) { done(false); }
  }
  var actx = null;
  /** A short tone (WebAudio, no files). type: "sine" | "square" | "triangle". */
  function beep(freq, ms, vol, type, when) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      var t = actx.currentTime + (when || 0), o = actx.createOscillator(), g = actx.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(g); g.connect(actx.destination);
      o.start(t); o.stop(t + ms / 1000 + 0.02);
    } catch (e) { /* no sound */ }
  }
  function audioTime() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); return actx.currentTime; } catch (e) { return performance.now() / 1000; } }
  /** How late scheduled sound reaches the ear, in ms (0 when unknown). */
  function latency() {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); return Math.max(0, ((actx.outputLatency || 0) + (actx.baseLatency || 0)) * 1000); } catch (e) { return 0; }
  }
  function calm() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function fmt(n, d) { return Number(n).toLocaleString("nl-BE", { maximumFractionDigits: d == null ? 0 : d }); }

  /** Shared dialog + toast look; each game sets --pzm-bg / --pzm-ink / --pzm-line on its root. */
  var BASE = [
    ".pzm { position: absolute; inset: 0; z-index: 50; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / .45); animation: pzm-in .18s ease both; }",
    "@keyframes pzm-in { from { opacity: 0; } }",
    ".pzm-box { position: relative; width: min(520px, 100%); max-height: calc(100% - 8px); overflow: auto; padding: 18px 20px 22px; border-radius: 12px;",
    "  background: var(--pzm-bg, #fff); color: var(--pzm-ink, #121213); box-shadow: 0 18px 50px rgb(0 0 0 / .35); animation: pzm-up .22s cubic-bezier(.2, .9, .3, 1.1) both; }",
    "@keyframes pzm-up { from { transform: translateY(24px); opacity: 0; } }",
    ".pzm-head { display: flex; align-items: center; justify-content: center; position: relative; margin-bottom: 12px; min-height: 28px; }",
    ".pzm-head b { font-size: 16px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }",
    ".pzm-x { position: absolute; right: -6px; top: -4px; width: 34px; height: 34px; border: 0; border-radius: 8px; background: transparent; color: inherit; font-size: 26px; line-height: 1; cursor: pointer; }",
    ".pzm-x:hover { background: color-mix(in srgb, currentColor 10%, transparent); }",
    ".pz-toast { position: absolute; left: 50%; top: 70px; z-index: 60; transform: translateX(-50%); padding: 12px 16px; border-radius: 6px; background: #121213; color: #fff;",
    "  font: 700 14px/1.2 system-ui, sans-serif; white-space: nowrap; pointer-events: none; transition: opacity .3s; }",
    ".pz-toast--out { opacity: 0; }",
    "@media (prefers-reduced-motion: reduce) { .pzm, .pzm-box { animation: none; } }",
  ].join("\n");

  window.sscPz = {
    h: h, btn: btn, pick: pick, shuffle: shuffle, clamp01: clamp01, norm: norm, lifecycle: lifecycle, pay: pay, store: store,
    style: style, modal: modal, toast: toast, copy: copy, beep: beep, audioTime: audioTime, latency: latency, calm: calm, fmt: fmt, BASE: BASE,
  };
})();
