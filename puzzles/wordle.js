/**
 * Smartschool Combined — Wordle for the Arcade: window.sscHubGames.wordle(stage, side, api).
 * Rules as in the original: 6 tries, every guess must be a real 5-letter word from the list (puzzles/words.js),
 * green = right letter in the right spot, yellow = in the word elsewhere, grey = not in the word (duplicates handled letter by letter).
 * A short or unknown word shakes the row and costs no try. Hard mode, dark theme, high contrast, Dutch or English, statistics.
 * Own code and own look (rounded tiles, own colours); it is dark or light with the theme until the player picks one. Word lists: OpenTaal (NL) and ENABLE (EN), see puzzles/CREDITS.txt.
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.wordle) return;
  var P = window.sscPz, h = P.h, btn = P.btn;

  /* ---------------------------------------------------------------- logic */
  var lists = {};
  /** { answers: [...], valid: Set } for "nl" or "en". */
  function wordList(lang) {
    if (lists[lang]) return lists[lang];
    var src = (window.sscPuzzleWords || {})[lang] || { answers: "", guesses: "" };
    var answers = src.answers.match(/.{5}/g) || [], valid = new Set(answers);
    (src.guesses.match(/.{5}/g) || []).forEach(function (w) { valid.add(w); });
    return (lists[lang] = { answers: answers, valid: valid });
  }
  /** "g" right spot, "y" elsewhere in the word, "x" not (or no more) in the word. */
  function mark(guess, answer) {
    var res = ["x", "x", "x", "x", "x"], left = {}, i;
    for (i = 0; i < 5; i++) {
      if (guess[i] === answer[i]) res[i] = "g";
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (i = 0; i < 5; i++) if (res[i] !== "g" && left[guess[i]] > 0) { res[i] = "y"; left[guess[i]]--; }
    return res.join("");
  }
  /** Hard mode: "" when the guess uses every hint so far, else the message (like the original). */
  function hardError(guess, rows) {
    for (var r = 0; r < rows.length; r++) {
      var w = rows[r].word, m = rows[r].mark, need = {}, i, k;
      for (i = 0; i < 5; i++) if (m[i] === "g" && guess[i] !== w[i]) return (i + 1) + "e letter moet een " + w[i].toUpperCase() + " zijn";
      for (i = 0; i < 5; i++) if (m[i] !== "x") need[w[i]] = (need[w[i]] || 0) + 1;
      for (k in need) if (guess.split(k).length - 1 < need[k]) return "Gebruik de letter " + k.toUpperCase();
    }
    return "";
  }
  function points(tries, won) { return won ? 20 + (6 - tries) * 16 : 0; }   // 100 for a first-try win, 20 on the last try
  function stats(s, tries, won) {
    s = s || {};
    var d = Array.isArray(s.dist) && s.dist.length === 6 ? s.dist.slice() : [0, 0, 0, 0, 0, 0];
    if (won) d[tries - 1]++;
    var streak = won ? (s.streak || 0) + 1 : 0;
    return { played: (s.played || 0) + 1, won: (s.won || 0) + (won ? 1 : 0), streak: streak, maxStreak: Math.max(s.maxStreak || 0, streak), dist: d };
  }
  function share(rows, won, lang, hard, contrast) {
    var g = contrast ? "🟧" : "🟩", y = contrast ? "🟦" : "🟨";
    return "Wordle " + lang.toUpperCase() + " " + (won ? rows.length : "X") + "/6" + (hard ? "*" : "") + "\n\n" +
      rows.map(function (r) { return r.mark.replace(/g/g, g).replace(/y/g, y).replace(/x/g, "⬜"); }).join("\n");
  }
  var PRAISE = ["Geniaal", "Magnifiek", "Indrukwekkend", "Prachtig", "Goed zo", "Pfoe"];

  /* ---------------------------------------------------------------- look */
  var CSS = [
    ".wd { --bg: #edf0f9; --bg2: #dfe5f5; --ink: #1c2340; --line: #cfd6ea; --fill: #7f8bb3; --tile: #ffffff; --key: #ffffff; --keyink: #1c2340; --keyedge: #c3cbe2; --g: #1fae78; --y: #ffb52e; --yi: #3d2500; --x: #75809f;",
    "  --pzm-bg: #fff; --pzm-ink: #1c2340; position: relative; flex: 1; display: flex; flex-direction: column; min-height: max(480px, calc(100vh - 210px));",
    "  background: radial-gradient(90% 80% at 50% 20%, var(--bg), var(--bg2)); color: var(--ink); border-radius: 18px; overflow: hidden; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; user-select: none; }",
    ".wd[data-dark] { --bg: #2a3157; --bg2: #151930; --ink: #f1f4ff; --line: #3c4470; --fill: #7682bd; --tile: #1f2545; --key: #4a5388; --keyink: #f7f8ff; --keyedge: #2c3360; --g: #1fae78; --y: #ffb52e; --x: #2b3052; --pzm-bg: #20264a; --pzm-ink: #f1f4ff; }",
    ".wd[data-contrast] { --g: #e8661f; --y: #7cc0ff; --yi: #0b2038; }",
    ".wd *, .wd *::before, .wd *::after { box-sizing: border-box; } .wd [hidden] { display: none !important; }",
    ".wd-head { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; height: 58px; padding: 0 12px; }",
    ".wd-try { display: flex; align-items: center; gap: 7px; font-size: 15px; font-weight: 700; } .wd-try i { width: 9px; height: 9px; border-radius: 50%; background: var(--line); transition: background .2s, transform .2s; } .wd-try i[data-on='1'] { background: var(--fill); } .wd-try i[data-on='2'] { background: var(--g); transform: scale(1.45); }",
    ".wd-side { display: flex; gap: 6px; } .wd-side--r { justify-content: flex-end; }",
    ".wd-ic { width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 12px; background: color-mix(in srgb, var(--ink) 7%, transparent); color: var(--ink); cursor: pointer; }",
    ".hub .wd-ic:hover { background: color-mix(in srgb, var(--ink) 14%, transparent); } .wd-ic svg { width: 24px; height: 24px; fill: currentColor; }",
    ".wd-ic:focus-visible, .wd-k:focus-visible, .wd-btn:focus-visible { outline: 2px solid var(--g); outline-offset: 2px; }",
    ".wd-lang { font: 800 14px/1 system-ui, sans-serif; padding: 0 12px; width: auto; }",
    ".hub .wd-head .hg-snd { position: static; width: 40px; height: 40px; border-radius: 12px; } .wd .pzm-box { border-radius: 18px; padding: 22px 26px 26px; } .wd .pzm-head b { font-size: 21px; letter-spacing: 0; text-transform: none; }",
    ".wd-main { flex: 1; display: grid; place-items: center; margin: 2px 10px 12px; min-height: 0; container-type: size; }",
    ".wd-board { --gap: 7px; --t: clamp(34px, min((100cqh - var(--gap) * 5) / 6, (100cqw - var(--gap) * 4) / 5), 78px); display: grid; grid-template-rows: repeat(6, var(--t)); gap: var(--gap); }",
    ".wd-r { display: grid; grid-template-columns: repeat(5, var(--t)); gap: var(--gap, 6px); } .wd-r[data-shake] { animation: wd-shake .5s; }",
    ".wd-t { display: grid; place-items: center; border-radius: calc(var(--t) * .2); background: var(--tile); box-shadow: inset 0 0 0 2px var(--line); font-size: calc(var(--t) * .54); font-weight: 900; line-height: 1; text-transform: uppercase; color: var(--ink); }",
    ".wd-r[data-now] .wd-t { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--fill) 60%, var(--line)); }",
    ".wd-r .wd-t[data-f] { box-shadow: inset 0 0 0 2.5px var(--fill), 0 4px 12px rgb(20 26 60 / .16); animation: wd-pop .13s ease-out; }",
    ".wd-r .wd-t[data-s] { color: #fff; background: var(--c); box-shadow: inset 0 calc(var(--t) * -.06) 0 rgb(0 0 0 / .17); } .wd-t[data-s=g] { --c: var(--g); } .wd-r .wd-t[data-s=y] { --c: var(--y); color: var(--yi); } .wd-t[data-s=x] { --c: var(--x); } .wd[data-dark] .wd-r .wd-t[data-s=x] { color: #a3acd4; box-shadow: none; }",
    ".wd-t[data-flip] { animation: wd-flip .5s ease-in-out; } .wd-t[data-win] { animation: wd-bounce .9s; }",
    "@keyframes wd-pop { 0% { transform: scale(.86); } 60% { transform: scale(1.09); } }",
    "@keyframes wd-flip { 0% { transform: rotateX(0); } 50% { transform: rotateX(-90deg); } 100% { transform: rotateX(0); } }",
    "@keyframes wd-shake { 10%, 90% { transform: translateX(-1px); } 20%, 80% { transform: translateX(2px); } 30%, 50%, 70% { transform: translateX(-4px); } 40%, 60% { transform: translateX(4px); } }",
    "@keyframes wd-bounce { 0%, 20% { transform: translateY(0); } 40% { transform: translateY(-30px); } 50% { transform: translateY(5px); } 60% { transform: translateY(-15px); } 80% { transform: translateY(2px); } 100% { transform: translateY(0); } }",
    ".wd-kb { width: min(640px, 100%); margin: 0 auto; padding: 0 8px 10px; }",
    ".wd-kr { display: flex; gap: 6px; margin-bottom: 9px; } .wd-kr--mid { padding: 0 calc(5% - 3px); }",
    ".wd-k { flex: 1; height: clamp(40px, 6.4vh, 58px); min-width: 0; display: grid; place-items: center; border: 0; border-radius: 11px; background: var(--key); color: var(--keyink); box-shadow: 0 3px 0 var(--keyedge);",
    "  font: 800 17px/1 system-ui, sans-serif; text-transform: uppercase; cursor: pointer; transition: background .2s; -webkit-tap-highlight-color: transparent; }",
    ".wd-k--w { flex: 1.5; font-size: 14px; text-transform: none; } .wd-k svg { width: 24px; height: 24px; fill: currentColor; } .hub .wd-k:active { transform: translateY(3px); box-shadow: none; }",
    ".hub .wd-k[data-s] { color: #fff; box-shadow: 0 3px 0 rgb(0 0 0 / .3); } .hub .wd-k[data-s=g] { background: var(--g); } .hub .wd-k[data-s=y] { background: var(--y); color: var(--yi); } .hub .wd-k[data-s=x] { background: color-mix(in srgb, var(--x) 70%, var(--bg2)); box-shadow: none; }",
    ".wd[data-dark] .wd-k[data-s=x] { color: #8791bf; }",
    ".wd .pz-toast { top: 64px; } .wd[data-dark] .pz-toast { background: #f1f4ff; color: #151930; }",
    /* dialogs */
    ".wd-help p, .wd-help li { font: 400 15px/1.45 system-ui, sans-serif; margin: 6px 0; } .wd-help h3 { font: 700 15px/1.2 system-ui, sans-serif; margin: 16px 0 6px; }",
    ".wd-help .wd-r { --t: 40px; margin: 10px 0 2px; } .wd-help .wd-t { height: var(--t); font-size: 21px; }",
    ".wd-help ul { margin: 6px 0; padding-left: 20px; }",
    ".wd-sts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; text-align: center; margin: 6px 0 18px; }",
    ".wd-sts b { display: block; font: 400 36px/1.1 system-ui, sans-serif; font-variant-numeric: tabular-nums; } .wd-sts span { font: 400 12px/1.2 system-ui, sans-serif; }",
    ".wd-dh { font: 700 14px/1 system-ui, sans-serif; text-align: center; margin: 4px 0 10px; }",
    ".wd-bar { display: flex; align-items: center; gap: 6px; margin: 4px 0; font: 400 14px/1 system-ui, sans-serif; }",
    ".wd-bar i { display: block; min-width: 22px; padding: 5px 9px; border-radius: 7px; text-align: right; color: #fff; background: var(--fill); font-style: normal; font-weight: 700; transition: width .6s cubic-bezier(.2, .8, .2, 1); }",
    ".wd-bar[data-now] i { background: var(--g); }",
    ".wd-acts { display: flex; gap: 10px; justify-content: center; margin-top: 20px; }",
    ".wd-btn { height: 48px; padding: 0 22px; border: 0; border-radius: 24px; font: 700 16px/1 system-ui, sans-serif; cursor: pointer; background: var(--g); color: #fff; display: inline-flex; align-items: center; gap: 8px; }",
    ".wd-btn--o { background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }",
    ".wd-ans { text-align: center; font: 400 15px/1.4 system-ui, sans-serif; margin: -4px 0 14px; } .wd-ans b { letter-spacing: .12em; text-transform: uppercase; }",
    ".wd-set { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 0; border-bottom: 1px solid var(--line); }",
    ".wd-set b { display: block; font: 400 18px/1.2 system-ui, sans-serif; } .wd-set small { display: block; font: 400 12px/1.3 system-ui, sans-serif; opacity: .65; margin-top: 3px; }",
    ".wd-sw { position: relative; flex: none; width: 32px; height: 20px; border: 0; border-radius: 999px; background: var(--x); cursor: pointer; transition: background .2s; }",
    ".wd-sw::after { content: ''; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .2s; }",
    ".wd-sw[aria-checked=true] { background: var(--g); } .wd-sw[aria-checked=true]::after { transform: translateX(12px); } .wd-sw:disabled { opacity: .5; cursor: default; }",
    ".wd-seg { display: flex; border-radius: 8px; overflow: hidden; box-shadow: inset 0 0 0 1px var(--line); }",
    ".wd-seg button { height: 32px; padding: 0 12px; border: 0; background: transparent; color: var(--ink); font: 700 13px/1 system-ui, sans-serif; cursor: pointer; }",
    ".wd-seg button[aria-pressed=true] { background: var(--g); color: #fff; }",
    "@media (max-width: 500px) { .wd-try span { display: none; } .wd-k { height: 50px; } .wd-kr { gap: 4px; } }",
    "@media (prefers-reduced-motion: reduce) { .wd-t[data-win], .wd-r[data-shake] { animation: none; } }",
  ].join("\n");

  var ICON = {
    help: '<svg viewBox="0 0 24 24"><path d="M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z"/></svg>',
    stats: '<svg viewBox="0 0 24 24"><path d="M16 11V3H8v6H2v12h20V11h-6zm-6-6h4v14h-4V5zm-6 6h4v8H4v-8zm16 8h-4v-6h4v6z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>',
    again: '<svg viewBox="0 0 24 24"><path d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H7.07L2.4 12l4.66-7H22v14zm-11.59-2L14 13.41 17.59 17 19 15.59 15.41 12 19 8.41 17.59 7 14 10.59 10.41 7 9 8.41 12.59 12 9 15.59z"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11A2.99 2.99 0 0 0 21 5a3 3 0 1 0-5.91.7L8.04 9.81A2.99 2.99 0 0 0 3 12a3 3 0 0 0 5.04 2.19l7.12 4.16c-.05.21-.08.43-.08.65a2.92 2.92 0 1 0 2.92-2.92z"/></svg>',
  };
  function icon(b, name, label) { b.innerHTML = ICON[name]; b.setAttribute("aria-label", label); b.title = label; return b; }

  /* ---------------------------------------------------------------- game */
  function wordle(stage, side, api) {
    if (side) side.hidden = true;
    var L = P.lifecycle(api);
    P.style(stage, P.BASE + "\n" + CSS);
    var root = h("div", "wd");
    stage.appendChild(root);

    var mem = {}, save = function () {}, cfg = { lang: "nl", hard: false, contrast: false };
    var answer = "", rows = [], cur = "", over = false, busy = false, keyState = {};

    // header
    var head = h("div", "wd-head"), left = h("div", "wd-side"), right = h("div", "wd-side wd-side--r");
    var bHelp = icon(btn("wd-ic"), "help", "Hoe speel je?"), bNew = icon(btn("wd-ic"), "again", "Nieuw woord");
    var bLang = btn("wd-ic wd-lang", "NL"), bStats = icon(btn("wd-ic"), "stats", "Statistieken"), bSet = icon(btn("wd-ic"), "gear", "Instellingen");
    bLang.title = "Taal van de woordenlijst";
    left.append(bHelp, bNew);
    right.append(bLang, bStats, bSet);
    var fx = window.sscHubFx, tries = h("div", "wd-try"), tryTxt = h("span", null, ""), dots = [];
    tries.appendChild(tryTxt);
    for (var d0 = 0; d0 < 6; d0++) { dots.push(h("i")); tries.appendChild(dots[d0]); }
    if (fx) { var snd = fx.button(); snd.classList.add("wd-ic"); right.insertBefore(snd, bLang); }
    head.append(left, tries, right);

    // board
    var main = h("div", "wd-main"), board = h("div", "wd-board"), tiles = [];
    board.setAttribute("role", "group");
    board.setAttribute("aria-label", "Speelveld");
    for (var r = 0; r < 6; r++) {
      var row = h("div", "wd-r"), rt = [];
      for (var c = 0; c < 5; c++) { var t = h("div", "wd-t"); rt.push(t); row.appendChild(t); }
      tiles.push({ row: row, t: rt });
      board.appendChild(row);
    }
    main.appendChild(board);

    // keyboard
    var kb = h("div", "wd-kb"), keyEls = {};
    kb.setAttribute("aria-label", "Toetsenbord");
    ["qwertyuiop", "asdfghjkl", "+zxcvbnm-"].forEach(function (line, li) {
      var kr = h("div", "wd-kr" + (li === 1 ? " wd-kr--mid" : ""));
      line.split("").forEach(function (ch) {
        var wide = ch === "+" || ch === "-", b = btn("wd-k" + (wide ? " wd-k--w" : ""), ch === "+" ? "Enter" : ch === "-" ? "" : ch);
        if (ch === "-") icon(b, "back", "Wissen");
        if (!wide) keyEls[ch] = b;
        b.tabIndex = -1;
        b.addEventListener("mousedown", function (e) { e.preventDefault(); });   // keep focus off the key, so Enter never presses it twice
        b.addEventListener("click", function () { press(ch === "+" ? "Enter" : ch === "-" ? "Backspace" : ch); });
        kr.appendChild(b);
      });
      kb.appendChild(kr);
    });
    root.append(head, main, kb);

    L.on(document, "keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || !root.isConnected || root.querySelector(".pzm")) return;
      var tgt = e.composedPath ? e.composedPath()[0] : e.target, tag = tgt && tgt.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (tgt && tgt.isContentEditable)) return;
      if (e.key === "Enter" && tag === "BUTTON" && root.contains(tgt)) return;   // a focused header button handles its own Enter
      if (e.key === "Enter" || e.key === "Backspace" || /^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        press(e.key);
      }
    });
    bHelp.addEventListener("click", help);
    bStats.addEventListener("click", function () { showStats(false); });
    bSet.addEventListener("click", settings);
    bNew.addEventListener("click", function () {
      if (rows.length && !over) {
        // giving up counts as a loss, like closing the game mid-way would break the streak
        cfg.stats = cfg.stats || {};
        cfg.stats[cfg.lang] = stats(cfg.stats[cfg.lang], 0, false);
        save();
      }
      fresh();
    });
    bLang.addEventListener("click", function () { setLang(cfg.lang === "nl" ? "en" : "nl"); });

    /** Until the player chooses, dark or light comes from the theme of the page. */
    function isDark() {
      if (typeof cfg.dark === "boolean") return cfg.dark;
      var m = /(\d+)\D+(\d+)\D+(\d+)/.exec(getComputedStyle(stage).color);   // light text = a dark theme
      return !!m && m[1] * 0.3 + m[2] * 0.59 + m[3] * 0.11 > 140;
    }
    function paintTry() {
      var n = rows.length;
      tryTxt.textContent = over ? "Klaar" : "Poging " + (n + 1) + " van 6";
      dots.forEach(function (d, i) { d.setAttribute("data-on", i < n ? "1" : i === n && !over ? "2" : "0"); });
      tiles.forEach(function (rw, i) { rw.row.toggleAttribute("data-now", i === n && !over); });
    }
    function applyLook() {
      if (isDark()) root.setAttribute("data-dark", ""); else root.removeAttribute("data-dark");
      if (cfg.contrast) root.setAttribute("data-contrast", ""); else root.removeAttribute("data-contrast");
      bLang.textContent = cfg.lang.toUpperCase();
    }
    function setLang(l) {
      if (l === cfg.lang) return;
      if (rows.length && !over) { P.toast(root, "Maak eerst dit woord af of kies Nieuw woord"); return; }
      cfg.lang = l; save(); applyLook(); fresh();
    }
    function paintRow(i) {
      var word = i === rows.length ? cur : i < rows.length ? rows[i].word : "";
      tiles[i].t.forEach(function (t, k) {
        t.textContent = word[k] || "";
        if (i === rows.length) { if (word[k]) t.setAttribute("data-f", ""); else t.removeAttribute("data-f"); }
      });
    }
    function fresh() {
      var list = wordList(cfg.lang).answers;
      var recent = (cfg.recent && cfg.recent[cfg.lang]) || [], tries = 0;
      do { answer = list[P.pick(list.length)]; } while (recent.indexOf(answer) >= 0 && ++tries < 30);
      rows = []; cur = ""; over = false; busy = false; keyState = {};
      tiles.forEach(function (rw, i) {
        rw.row.removeAttribute("data-shake");
        rw.t.forEach(function (t) { ["data-s", "data-f", "data-flip", "data-win"].forEach(function (a) { t.removeAttribute(a); }); t.removeAttribute("aria-label"); });
        paintRow(i);
      });
      paintTry();
      Object.keys(keyEls).forEach(function (k) { keyEls[k].removeAttribute("data-s"); });
      root.querySelectorAll(".pz-toast").forEach(function (t) { t.remove(); });
    }
    function shake(msg) {
      var rw = tiles[rows.length].row;
      rw.removeAttribute("data-shake");
      void rw.offsetWidth;
      rw.setAttribute("data-shake", "");
      L.later(function () { rw.removeAttribute("data-shake"); }, 600);
      P.toast(root, msg);
      if (fx) fx.tone(190, 0.16, "triangle", 0.05, 120);
    }
    function press(k) {
      if (over || busy) return;
      if (k === "Enter") { submit(); return; }
      if (k === "Backspace") { if (cur && fx) fx.tone(330, 0.04, "sine", 0.03, 240); cur = cur.slice(0, -1); paintRow(rows.length); return; }
      k = k.toLowerCase();
      if (!/^[a-z]$/.test(k) || cur.length >= 5) return;
      cur += k;
      if (fx) fx.tone(420 + cur.length * 30, 0.04, "sine", 0.035);
      paintRow(rows.length);
    }
    function submit() {
      if (cur.length < 5) { shake("Nog niet genoeg letters"); return; }
      if (!wordList(cfg.lang).valid.has(cur)) { shake("Niet in de woordenlijst"); return; }
      if (cfg.hard) { var err = hardError(cur, rows); if (err) { shake(err); return; } }
      var m = mark(cur, answer), i = rows.length, word = cur;
      rows.push({ word: word, mark: m });
      cur = "";
      busy = true;
      var step = 300;
      tiles[i].t.forEach(function (t, k) {
        t.removeAttribute("data-f");
        t.setAttribute("aria-label", word[k].toUpperCase() + " " + ({ g: "goed", y: "elders in het woord", x: "niet in het woord" })[m[k]]);
        L.later(function () { t.setAttribute("data-flip", ""); }, k * step);
        L.later(function () { t.setAttribute("data-s", m[k]); if (fx) fx.tone({ g: 660, y: 495, x: 260 }[m[k]], 0.12, "triangle", 0.05); }, k * step + 250);
      });
      L.later(function () {
        tiles[i].t.forEach(function (t) { t.removeAttribute("data-flip"); });
        for (var k = 0; k < 5; k++) {
          var ch = word[k], s = m[k], old = keyState[ch];
          if (old === "g" || (old === "y" && s === "x")) continue;
          keyState[ch] = s;
          keyEls[ch].setAttribute("data-s", s);
        }
        busy = false;
        paintTry();
        if (m === "ggggg") finish(true);
        else if (rows.length === 6) finish(false);
      }, 4 * step + 520);
    }
    function finish(won) {
      over = true;
      var n = rows.length;
      paintTry();
      if (fx) { if (won) { fx.win(n < 4); fx.confetti(root, 130); } else fx.lose(); }
      cfg.stats = cfg.stats || {};
      cfg.stats[cfg.lang] = stats(cfg.stats[cfg.lang], n, won);
      cfg.recent = cfg.recent || {};
      cfg.recent[cfg.lang] = [answer].concat((cfg.recent[cfg.lang] || []).slice(0, 59));   // no repeat within the last 60 words
      save();
      var pts = points(n, won);
      var coins = P.pay(api, pts, pts / 5);
      if (won) {
        P.toast(root, PRAISE[n - 1], "", 1800);
        if (!P.calm()) tiles[n - 1].t.forEach(function (t, k) { L.later(function () { t.setAttribute("data-win", ""); }, k * 100); });
      } else {
        P.toast(root, answer.toUpperCase(), "", 0);
      }
      L.later(function () { showStats(true, coins, pts); }, won ? 1900 : 1600);
    }

    /* dialogs */
    function help() {
      var d = P.modal(root, "Hoe speel je?", "wd-help");
      var b = d.box;
      b.appendChild(h("p", null, "Raad het woord in 6 pogingen."));
      var ul = h("ul");
      ["Elke poging moet een bestaand woord van 5 letters zijn.", "De kleur van de vakjes toont hoe dicht je poging bij het woord zat."].forEach(function (s) { ul.appendChild(h("li", null, s)); });
      b.appendChild(ul);
      b.appendChild(h("h3", null, "Voorbeelden"));
      [["water", 0, "g", "W staat in het woord, op de juiste plek."], ["piano", 1, "y", "I staat in het woord, maar op een andere plek."], ["vogel", 3, "x", "E staat nergens in het woord."]].forEach(function (ex) {
        var rw = h("div", "wd-r");
        ex[0].split("").forEach(function (ch, k) { var t = h("div", "wd-t", ch); if (k === ex[1]) t.setAttribute("data-s", ex[2]); else t.setAttribute("data-f", ""); rw.appendChild(t); });
        b.append(rw, h("p", null, ex[3]));
      });
      b.appendChild(h("p", null, "Een te kort woord of een woord dat niet in de lijst staat, kost geen poging. Met de knop ↻ krijg je meteen een nieuw woord. Winnen levert munten op: hoe minder pogingen, hoe meer."));
    }
    function showStats(atEnd, coins, pts) {
      var d = P.modal(root, "Statistieken"), b = d.box;
      var s = (cfg.stats && cfg.stats[cfg.lang]) || { played: 0, won: 0, streak: 0, maxStreak: 0, dist: [0, 0, 0, 0, 0, 0] };
      if (atEnd && !(rows.length && rows[rows.length - 1].mark === "ggggg")) {
        var a = h("div", "wd-ans", "Het woord was ");
        a.appendChild(h("b", null, answer));
        b.appendChild(a);
      } else if (atEnd && pts) b.appendChild(h("div", "wd-ans", "+" + pts + " punten" + (coins ? " · +" + coins + " munten" : "")));
      var sts = h("div", "wd-sts");
      [[s.played, "Gespeeld"], [s.played ? Math.round(s.won / s.played * 100) : 0, "Win %"], [s.streak, "Huidige reeks"], [s.maxStreak, "Langste reeks"]].forEach(function (x) {
        var d2 = h("div"); d2.append(h("b", null, x[0]), h("span", null, x[1])); sts.appendChild(d2);
      });
      b.append(sts, h("div", "wd-dh", "Verdeling van pogingen"));
      var max = Math.max.apply(null, s.dist.concat([1])), won = over && rows.length && rows[rows.length - 1].mark === "ggggg";
      s.dist.forEach(function (n, i) {
        var bar = h("div", "wd-bar"), fill = h("i", null, n);
        bar.append(h("span", null, i + 1), fill);
        if (won && rows.length === i + 1) bar.setAttribute("data-now", "");
        fill.style.width = "7%";
        b.appendChild(bar);
        L.later(function () { fill.style.width = Math.max(7, Math.round(n / max * 100)) + "%"; }, 30);
      });
      if (over) {
        var acts = h("div", "wd-acts"), nw = btn("wd-btn wd-btn--o", "Nieuw woord"), sh = btn("wd-btn");
        sh.innerHTML = "Delen " + ICON.share;
        nw.addEventListener("click", function () { d.close(); fresh(); });
        sh.addEventListener("click", function () {
          P.copy(share(rows, won, cfg.lang, cfg.hard, cfg.contrast), function (ok) { P.toast(root, ok ? "Gekopieerd naar het klembord" : "Kopiëren lukte niet"); });
        });
        acts.append(nw, sh);
        b.appendChild(acts);
      }
    }
    function settings() {
      var d = P.modal(root, "Instellingen"), b = d.box;
      function sw(label, sub, key, lockMid) {
        var row = h("div", "wd-set"), txt = h("div"), s = btn("wd-sw");
        txt.appendChild(h("b", null, label));
        if (sub) txt.appendChild(h("small", null, sub));
        s.setAttribute("role", "switch");
        s.setAttribute("aria-label", label);
        s.setAttribute("aria-checked", String(key === "dark" ? isDark() : !!cfg[key]));
        s.addEventListener("click", function () {
          if (lockMid && rows.length && !over) { P.toast(root, "Moeilijke modus kan alleen aan het begin van een ronde aan of uit"); return; }
          cfg[key] = key === "dark" ? !isDark() : !cfg[key];
          s.setAttribute("aria-checked", String(cfg[key]));
          save(); applyLook();
        });
        row.append(txt, s);
        b.appendChild(row);
      }
      sw("Moeilijke modus", "Gevonden hints moeten in elke volgende poging gebruikt worden", "hard", true);
      sw("Donker thema", "", "dark");
      sw("Hoog contrast", "Oranje en blauw, beter zichtbaar bij kleurenblindheid", "contrast");
      var row = h("div", "wd-set"), txt = h("div"), seg = h("div", "wd-seg");
      txt.append(h("b", null, "Woordenlijst"), h("small", null, "Nederlands (OpenTaal) of Engels (ENABLE)"));
      [["nl", "NL"], ["en", "EN"]].forEach(function (x) {
        var sb = btn(null, x[1]);
        sb.setAttribute("aria-pressed", String(cfg.lang === x[0]));
        sb.addEventListener("click", function () {
          setLang(x[0]);
          seg.querySelectorAll("button").forEach(function (o, i) { o.setAttribute("aria-pressed", String(["nl", "en"][i] === cfg.lang)); });
        });
        seg.appendChild(sb);
      });
      row.append(txt, seg);
      b.appendChild(row);
    }

    P.store("wordle", function (m, s) {
      if (L.dead()) return;
      mem = m; save = s; cfg = mem;
      if (cfg.lang !== "en") cfg.lang = "nl";
      applyLook();
      fresh();
      if (!cfg.seenHelp) { cfg.seenHelp = true; save(); help(); }
    });
  }

  window.sscHubGames.wordle = wordle;
  window.sscHubGames.wordleTest = { mark: mark, hardError: hardError, points: points, stats: stats, share: share, wordList: wordList };
})();
