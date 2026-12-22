/**
 * Smartschool Combined — two small arcade games for the Hub, loaded lazily (lazy.js "arcade3"):
 *   window.sscHubGames.dino(stage, side, api)     an endless runner: jump over cacti, duck under birds, it gets faster
 *   window.sscHubGames.blocks(stage, side, api)   "Blokken": a falling-blocks stacker (7-bag, rotation with wall kicks, hold, next 3, ghost)
 *   window.sscHubGames.sweeper(stage, side, api)  "Mijnenveger": open every cell without a mine; numbers count the mines around
 *   window.sscHubGames.fladder(stage, side, api)  "Fladderuil": tap to flap an owl between pencils (own take on the flap genre)
 *   window.sscHubGames.oversteek(stage, side, api) "Oversteek": hop a hedgehog over roads, rivers and rails (own take on the road-crossing genre)
 *   window.sscHubGames.dinoTest / blocksTest / sweeperTest / fladTest / oversteekTest   the pure game logic, for the tests
 * Same contract as the other Hub games (see hub-games.js). Both draw their own original shapes on a canvas; no outside assets.
 * The player picks "Venster" (the game inside the Hub) or "Volledig scherm" (the browser's fullscreen) on the start screen.
 * Coins: at game over the score is turned into coins (Dino 1 per 50 points, Blokken 1 per 150 points, at most 40 per game).
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.dino && window.sscHubGames.blocks && window.sscHubGames.sweeper && window.sscHubGames.fladder && window.sscHubGames.oversteek) return;

  /** Small seeded random generator, so the tests can replay a game. */
  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ====================================================================== */
  /* Dino: pure logic. World units: 600 wide, the ground line at y = 130.   */
  /* ====================================================================== */
  var DW = 600, GROUND = 130, GRAV = 2400, JUMP_V = 720, SHORT_V = 380, MAX_SPEED = 780;

  function dinoNew(seed) {
    return { t: 0, speed: 360, score: 0, y: 0, vy: 0, duck: false, prevJump: false, ground: true, obs: [], next: 320, over: false, jumps: 0, r: rng(seed || Date.now()) };
  }
  /** The runner's hit box; ducking on the ground makes it long and flat. */
  function dinoBox(g) {
    var low = g.duck && g.ground, w = low ? 56 : 40, hh = low ? 26 : 44;
    return { x: 40, y: GROUND - g.y - hh, w: w, h: hh };
  }
  function hit(a, b, pad) {
    pad = pad || 0;
    return a.x + pad < b.x + b.w - pad && a.x + a.w - pad > b.x + pad && a.y + pad < b.y + b.h - pad && a.y + a.h - pad > b.y + pad;
  }
  /** Birds fly in three lanes: low (jump), middle (duck or jump high), high (just keep running). */
  var BIRD_LANES = [GROUND - 30, GROUND - 58, GROUND - 82];
  function dinoSpawn(g) {
    var r = g.r, o;
    if (g.score > 250 && r() < 0.28) o = { k: "bird", x: DW + 10, y: BIRD_LANES[Math.floor(r() * 3)], w: 44, h: 28 };
    else {
      var n = 1 + Math.floor(r() * (g.speed > 520 ? 3 : 2)), big = r() < 0.4, w = big ? 24 : 17, hh = big ? 48 : 34;
      o = { k: "cactus", x: DW + 10, y: GROUND - hh, w: w * n + (n - 1) * 2, h: hh, n: n, big: big };
    }
    g.obs.push(o);
    g.next = g.speed * (0.62 + r() * 0.7) + o.w;   // never closer than ~0.6 s of running, so there is always time to land and jump again
  }
  /** One step of dt seconds. inp = { jump: held, duck: held }. */
  function dinoStep(g, dt, inp) {
    if (g.over) return g;
    g.t += dt;
    g.speed = Math.min(MAX_SPEED, 360 + g.t * 9);
    var dx = g.speed * dt, i;
    g.score += dx / 10;
    var press = !!inp.jump && !g.prevJump;
    g.prevJump = !!inp.jump;
    g.duck = !!inp.duck;
    if (g.ground && press && !g.duck) { g.vy = JUMP_V; g.ground = false; g.jumps++; }
    if (!g.ground) {
      if (!inp.jump && g.vy > SHORT_V) g.vy = SHORT_V;     // let go early = a short hop
      g.vy -= GRAV * (g.duck ? 2.6 : 1) * dt;             // duck in the air = drop fast
      g.y += g.vy * dt;
      if (g.y <= 0) { g.y = 0; g.vy = 0; g.ground = true; }
    }
    for (i = g.obs.length - 1; i >= 0; i--) {
      var o = g.obs[i];
      o.x -= dx * (o.k === "bird" ? 1.08 : 1);
      if (o.x + o.w < -20) g.obs.splice(i, 1);
    }
    g.next -= dx;
    if (g.next <= 0) dinoSpawn(g);
    var box = dinoBox(g);
    for (i = 0; i < g.obs.length; i++) if (hit(box, g.obs[i], 5)) { g.over = true; break; }
    return g;
  }
  window.sscHubGames.dinoTest = { newGame: dinoNew, step: dinoStep, box: dinoBox, hit: hit, GROUND: GROUND, LANES: BIRD_LANES };

  /* ====================================================================== */
  /* Blokken: pure logic. 10 x 22 board (the top 2 rows are hidden).        */
  /* ====================================================================== */
  var COLS = 10, ROWS = 22, HIDDEN = 2, KINDS = "IOTSZJL";
  var SHAPES = {
    I: { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]] }, O: { n: 4, c: [[1, 0], [2, 0], [1, 1], [2, 1]] },
    T: { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]] }, S: { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    Z: { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] }, J: { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    L: { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  };
  /** Cells of piece k in rotation r (0..3, clockwise), relative to its box. */
  function cells(k, r) {
    var s = SHAPES[k], out = s.c.map(function (p) { return [p[0], p[1]]; });
    if (k === "O") return out;
    for (var i = 0; i < (r & 3); i++) out = out.map(function (p) { return [s.n - 1 - p[1], p[0]]; });
    return out;
  }
  // Wall kicks (the usual tables for this kind of game): tests per rotation, x right and y UP as written; fits() turns y around.
  var KICK = {
    "01": "0,0 -1,0 -1,1 0,-2 -1,-2", "10": "0,0 1,0 1,-1 0,2 1,2", "12": "0,0 1,0 1,-1 0,2 1,2", "21": "0,0 -1,0 -1,1 0,-2 -1,-2",
    "23": "0,0 1,0 1,1 0,-2 1,-2", "32": "0,0 -1,0 -1,-1 0,2 -1,2", "30": "0,0 -1,0 -1,-1 0,2 -1,2", "03": "0,0 1,0 1,1 0,-2 1,-2",
  };
  var KICK_I = {
    "01": "0,0 -2,0 1,0 -2,-1 1,2", "10": "0,0 2,0 -1,0 2,1 -1,-2", "12": "0,0 -1,0 2,0 -1,2 2,-1", "21": "0,0 1,0 -2,0 1,-2 -2,1",
    "23": "0,0 2,0 -1,0 2,1 -1,-2", "32": "0,0 -2,0 1,0 -2,-1 1,2", "30": "0,0 1,0 -2,0 1,-2 -2,1", "03": "0,0 -1,0 2,0 -1,2 2,-1",
  };
  function kicks(k, from, to) {
    if (k === "O") return [[0, 0]];
    return (k === "I" ? KICK_I : KICK)[String(from) + to].split(" ").map(function (p) { var v = p.split(","); return [+v[0], -v[1]]; });
  }
  function fits(st, k, r, x, y) {
    var cs = cells(k, r);
    for (var i = 0; i < cs.length; i++) {
      var cx = x + cs[i][0], cy = y + cs[i][1];
      if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS || st.board[cy * COLS + cx]) return false;
    }
    return true;
  }
  function refill(st) {
    while (st.queue.length < 7) {
      var bag = KINDS.split("");
      for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(st.r() * (i + 1)), t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
      st.queue = st.queue.concat(bag);
    }
  }
  function blocksNew(seed) {
    var st = { board: new Array(COLS * ROWS).fill(0), queue: [], hold: null, canHold: true, cur: null, score: 0, lines: 0, level: 1, over: false,
      fallT: 0, lockT: 0, lockMoves: 0, cleared: [], r: rng(seed || Date.now()) };
    refill(st);
    spawnPiece(st);
    return st;
  }
  function spawnPiece(st, k) {
    k = k || st.queue.shift();
    refill(st);
    st.cur = { k: k, r: 0, x: 3, y: 0 };
    st.fallT = 0; st.lockT = 0; st.lockMoves = 0;
    if (!fits(st, k, 0, 3, 0)) st.over = true;
  }
  function grounded(st) { var c = st.cur; return !fits(st, c.k, c.r, c.x, c.y + 1); }
  function touched(st) { if (grounded(st) && st.lockMoves < 15) { st.lockT = 0; st.lockMoves++; } }
  function move(st, dx) {
    var c = st.cur;
    if (st.over || !fits(st, c.k, c.r, c.x + dx, c.y)) return false;
    c.x += dx; touched(st);
    return true;
  }
  function rotate(st, dir) {
    var c = st.cur, to = (c.r + (dir > 0 ? 1 : 3)) % 4, ks = kicks(c.k, c.r, to);
    if (st.over) return false;
    for (var i = 0; i < ks.length; i++) {
      if (fits(st, c.k, to, c.x + ks[i][0], c.y + ks[i][1])) { c.x += ks[i][0]; c.y += ks[i][1]; c.r = to; touched(st); return true; }
    }
    return false;
  }
  function ghostY(st) { var c = st.cur, y = c.y; while (fits(st, c.k, c.r, c.x, y + 1)) y++; return y; }
  var LINE_PTS = [0, 100, 300, 500, 800];
  function lock(st) {
    var c = st.cur;
    cells(c.k, c.r).forEach(function (p) { st.board[(c.y + p[1]) * COLS + c.x + p[0]] = KINDS.indexOf(c.k) + 1; });
    var full = [];
    for (var y = 0; y < ROWS; y++) {
      var n = 0;
      for (var x = 0; x < COLS; x++) if (st.board[y * COLS + x]) n++;
      if (n === COLS) full.push(y);
    }
    full.forEach(function (y) { st.board.splice(y * COLS, COLS); st.board.unshift.apply(st.board, new Array(COLS).fill(0)); });
    st.cleared = full;
    if (full.length) {
      st.score += LINE_PTS[full.length] * st.level;
      st.lines += full.length;
      st.level = 1 + Math.floor(st.lines / 10);
    }
    st.canHold = true;
    spawnPiece(st);
    return full.length;
  }
  function softDrop(st) {
    var c = st.cur;
    if (st.over || !fits(st, c.k, c.r, c.x, c.y + 1)) return false;
    c.y++; st.score += 1; st.fallT = 0;
    return true;
  }
  function hardDrop(st) {
    if (st.over) return 0;
    var g = ghostY(st), d = g - st.cur.y;
    st.cur.y = g; st.score += 2 * d;
    return lock(st);
  }
  function hold(st) {
    if (st.over || !st.canHold) return false;
    var k = st.cur.k, h = st.hold;
    st.hold = k;
    spawnPiece(st, h || undefined);
    st.canHold = false;
    return true;
  }
  /** Seconds per row for a level (the usual curve: level 1 = 1 s, level 15 about 0.007 s). */
  function gravity(level) { return Math.pow(0.8 - (level - 1) * 0.007, level - 1); }
  /** Time passes: the piece falls, and after half a second on the ground it locks. Returns lines cleared by a lock, or -1. */
  function tick(st, dt, soft) {
    if (st.over) return -1;
    st.cleared = [];
    var per = gravity(st.level);
    if (soft) per = Math.min(per, 0.05);
    st.fallT += dt;
    while (st.fallT >= per) {
      st.fallT -= per;
      if (!grounded(st)) { st.cur.y++; if (soft) st.score += 1; }
      else break;
    }
    if (grounded(st)) { st.lockT += dt; if (st.lockT >= 0.5) return lock(st); }
    else st.lockT = 0;
    return -1;
  }
  window.sscHubGames.blocksTest = { newGame: blocksNew, cells: cells, fits: fits, move: move, rotate: rotate, softDrop: softDrop, hardDrop: hardDrop,
    hold: hold, tick: tick, ghostY: ghostY, lock: lock, gravity: gravity, COLS: COLS, ROWS: ROWS, HIDDEN: HIDDEN };

  /* ====================================================================== */
  /* Shared shell: start screen, windowed or fullscreen, pause, game over   */
  /* ====================================================================== */
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  var SVGNS = "http://www.w3.org/2000/svg";
  var ICON = {
    play: "M7 5l12 7-12 7z", pause: "M8 5v14M16 5v14", retry: "M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4",
    full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", win: "M4 6h16v12H4zM4 10h16",
    left: "M15 18l-6-6 6-6", right: "M9 6l6 6-6 6", down: "M6 9l6 6 6-6", drop: "M12 4v12M7 11l5 5 5-5M5 20h14",
    rot: "M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4", hold: "M6 4h12v16H6zM9 9h6M9 13h6", up: "M6 15l6-6 6 6", duck: "M4 16h16M8 12h8",
    snd: "M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12", mute: "M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6",
  };
  function ico(name, size) {
    var s = document.createElementNS(SVGNS, "svg"), fill = name === "play";
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", String(size || 20));
    s.setAttribute("height", String(size || 20));
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(SVGNS, "path");
    p.setAttribute("d", ICON[name]);
    p.setAttribute("fill", fill ? "currentColor" : "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }
  var actx = null, soundOn = true;
  function audio() {
    if (!soundOn) return null;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  /** One synth beep: frequency f (sliding to f2), length dur, wave type, volume, start delay. */
  function tone(f, dur, type, vol, f2, delay) {
    var a = audio();
    if (!a) return;
    var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  /** A burst of filtered noise: splashes, rumbles, whooshes. */
  function noise(dur, vol, freq, delay) {
    var a = audio();
    if (!a) return;
    var n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + (delay || 0);
    src.buffer = buf; f.type = "lowpass"; f.frequency.value = freq || 1200; g.gain.value = vol || 0.08;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start(t);
  }

  function ibtn(cls, icon, label, text) {
    var b = h("button", cls);
    b.type = "button";
    b.appendChild(ico(icon));
    if (text) b.appendChild(h("span", null, text));
    b.setAttribute("aria-label", label);
    b.title = label;
    return b;
  }

  var CSS = [
    ".ax { --ax-bg: var(--ssc-base01, #ffffff); --ax-ink: var(--ssc-text, #1b2430); --ax-mute: color-mix(in srgb, var(--ax-ink) 60%, transparent);",
    "  --ax-line: color-mix(in srgb, var(--ax-ink) 14%, transparent); --ax-acc: var(--ssc-accent, #2f6fd6); --ax-on: var(--ssc-accent-ink, #ffffff);",
    "  position: relative; flex: 1; display: flex; flex-direction: column; min-height: max(520px, calc(100vh - 190px)); border-radius: 18px; overflow: hidden;",
    "  background: var(--ax-bg); color: var(--ax-ink); box-shadow: inset 0 0 0 1px var(--ax-line); font: 600 14px/1.35 system-ui, -apple-system, 'Segoe UI', sans-serif;",
    "  user-select: none; -webkit-user-select: none; }",
    ".ax *, .ax *::before { box-sizing: border-box; }",
    ".ax [hidden] { display: none !important; }",
    ".ax svg { display: block; flex: none; }",
    ".ax:fullscreen { border-radius: 0; min-height: 100vh; }",
    ".ax-bar { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--ax-line); }",
    ".ax-stat { display: flex; flex-direction: column; min-width: 64px; } .ax-stat small { font-size: 11px; color: var(--ax-mute); font-weight: 600; } .ax-stat b { font-size: 18px; font-variant-numeric: tabular-nums; }",
    ".ax-sp { flex: 1; }",
    ".ax-b { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; min-width: 38px; padding: 0 12px; border: 0; border-radius: 10px; font: inherit; cursor: pointer;",
    "  color: var(--ax-ink); background: color-mix(in srgb, var(--ax-ink) 7%, transparent); transition: background .15s, transform .12s cubic-bezier(.3, 1.6, .5, 1); }",
    ".ax-b:hover { background: color-mix(in srgb, var(--ax-ink) 13%, transparent); } .ax-b:active { transform: scale(.94); }",
    ".ax-b:focus-visible { outline: 2px solid var(--ax-acc); outline-offset: 2px; }",
    ".ax-b--go { background: var(--ax-acc); color: var(--ax-on); padding: 0 22px; height: 44px; font-weight: 800; } .ax-b--go:hover { background: color-mix(in srgb, var(--ax-acc) 85%, black); }",
    ".ax-b--ico { width: 38px; padding: 0; }",
    ".ax-stage { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }",
    ".ax-stage canvas { display: block; width: 100%; height: 100%; touch-action: none; }",
    ".ax-ov { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px;",
    "  background: color-mix(in srgb, var(--ax-bg) 72%, transparent); animation: ax-in .22s ease both; }",
    "@keyframes ax-in { from { opacity: 0; } }",
    ".ax-card { width: min(380px, 100%); display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 24px; border-radius: 18px; text-align: center;",
    "  background: var(--ax-bg); box-shadow: 0 0 0 1px var(--ax-line), 0 20px 50px -24px rgb(0 0 0 / .45); animation: ax-up .32s cubic-bezier(.2, .9, .3, 1.15) both; }",
    "@keyframes ax-up { from { opacity: 0; transform: translateY(14px) scale(.97); } }",
    ".ax-title { font-size: 28px; font-weight: 900; letter-spacing: -.01em; line-height: 1.1; }",
    ".ax-sub { font-size: 13px; color: var(--ax-mute); }",
    ".ax-card--over .ax-title { font-size: 32px; } .ax-score { display: flex; flex-direction: column; align-items: center; line-height: 1; margin: 4px 0 0; }",
    ".ax-score small { font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--ax-mute); }",
    ".ax-score b { font-size: 56px; font-weight: 900; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 4px; }",
    ".ax-meta { display: flex; gap: 8px; justify-content: center; align-items: center; font-size: 13px; color: var(--ax-mute); margin-bottom: 4px; }",
    ".ax-coin { font-weight: 800; color: #b7791f; padding: 2px 9px; border-radius: 99px; background: color-mix(in srgb, #f5c542 22%, transparent); }",
    ".ax-seg { display: flex; padding: 3px; gap: 3px; border-radius: 11px; background: color-mix(in srgb, var(--ax-ink) 7%, transparent); }",
    ".ax-seg button { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; color: var(--ax-mute); background: transparent; cursor: pointer; }",
    ".ax-seg button[aria-pressed='true'] { background: var(--ax-bg); color: var(--ax-ink); box-shadow: 0 1px 3px rgb(0 0 0 / .15); }",
    ".ax-keys { font-size: 12px; color: var(--ax-mute); line-height: 1.7; } .ax-keys kbd { font: inherit; font-weight: 800; padding: 1px 6px; border-radius: 6px; background: color-mix(in srgb, var(--ax-ink) 9%, transparent); color: var(--ax-ink); }",
    ".ax-pads { display: none; gap: 8px; padding: 10px; justify-content: center; border-top: 1px solid var(--ax-line); }",
    ".ax-pads .ax-b { height: 52px; min-width: 56px; }",
    "@media (pointer: coarse) { .ax-pads { display: flex; } }",
    ".ax-win { max-width: 980px; width: 100%; margin: 0 auto; }",
    ".ax-ov--world { background: none; flex-direction: column; justify-content: space-between; padding: 5% 16px 16px; }",
    ".ax-ov--world .ax-card { width: auto; flex-direction: row; flex-wrap: wrap; justify-content: center; padding: 10px 12px; gap: 10px; background: color-mix(in srgb, var(--ax-bg) 90%, transparent); }",
    ".ax-ov--world .ax-sub, .ax-ov--world .ax-keys { display: none; }",
    ".ax-stage .ax-logo { flex: none; width: min(540px, 82%); height: auto; image-rendering: pixelated; filter: drop-shadow(0 10px 12px rgb(0 0 0 / .28)); animation: ax-bob 2.8s ease-in-out infinite; }",
    "@keyframes ax-bob { 0%, 100% { transform: translateY(0) rotate(-5deg); } 50% { transform: translateY(-9px) rotate(-5deg); } }",
    "@media (prefers-reduced-motion: reduce) { .ax-ov, .ax-card, .ax-logo { animation: none; } .ax-b { transition: none; } }",
  ].join("\n");

  /* A 5x7 pixel font (own bitmaps) for game logos. The same letters are in hub.js for the covers. */
  var PXF = {
    O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"], V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"], R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"], T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  };
  /** A chunky pixel logo on a canvas: white blocks with a dark outline and a deep dark side, like a block of stone. */
  function pixelLogo(text) {
    var cell = 10, depth = 5, pad = 6, cols = text.length * 6 - 1;
    var c = document.createElement("canvas");
    c.width = cols * cell + pad * 2 + depth * 2; c.height = 7 * cell + pad * 2 + depth * 2;
    var x = c.getContext("2d");
    function each(f) {
      text.split("").forEach(function (ch, i) {
        (PXF[ch] || []).forEach(function (row, r) { row.split("").forEach(function (b, k) { if (b === "1") f(pad + (i * 6 + k) * cell, pad + r * cell); }); });
      });
    }
    x.fillStyle = "#16213a";
    for (var d = depth; d >= 1; d--) each(function (px, py) { x.fillRect(px - 3 + d * 2, py - 3 + d * 2, cell + 6, cell + 6); });
    each(function (px, py) { x.fillRect(px - 3, py - 3, cell + 6, cell + 6); });
    x.fillStyle = "#ffffff";
    each(function (px, py) { x.fillRect(px, py, cell, cell); });
    c.className = "ax-logo";
    c.style.aspectRatio = c.width + " / " + c.height;
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", text);
    return c;
  }

  /**
   * The frame both games live in. o = { id, title, keys: [[keys, text]], stats: [labels], onStart(), onPause(bool), pads: [[icon, label, down, up]] }.
   * Returns { root, stage, canvas, setStat(i, v), menu(kind, data), running(), paused() }.
   */
  function shell(stage, api, o) {
    var st = h("style");
    st.textContent = CSS + "\n" + (o.css || "");
    stage.appendChild(st);
    var root = h("div", "ax ax--" + o.id);
    stage.appendChild(root);
    var bar = h("div", "ax-bar"), statEls = [];
    o.stats.forEach(function (lab) {
      var d = h("div", "ax-stat"), b = h("b", null, "0");
      d.append(h("small", null, lab), b);
      statEls.push(b);
      bar.appendChild(d);
    });
    bar.appendChild(h("div", "ax-sp"));
    var pauseB = ibtn("ax-b ax-b--ico", "pause", "Pauze (P)"), fullB = ibtn("ax-b ax-b--ico", "full", "Volledig scherm aan of uit");
    bar.append(pauseB, fullB);
    if (o.sound) {
      var sndB = ibtn("ax-b ax-b--ico", soundOn ? "snd" : "mute", "Geluid aan of uit");
      var paintSnd = function () { sndB.replaceChild(ico(soundOn ? "snd" : "mute"), sndB.firstChild); sndB.setAttribute("aria-pressed", String(soundOn)); };
      sndB.addEventListener("click", function () { soundOn = !soundOn; paintSnd(); saveBest(); });
      bar.insertBefore(sndB, pauseB);
      paintSnd();
    }
    var area = h("div", "ax-stage"), canvas = h("canvas");
    area.appendChild(canvas);
    var ov = h("div", "ax-ov");
    area.appendChild(ov);
    var pads = h("div", "ax-pads");
    (o.pads || []).forEach(function (p) {
      var b = ibtn("ax-b", p[0], p[1]);
      b.addEventListener("pointerdown", function (e) { e.preventDefault(); if (state === "run") p[2](); });
      b.addEventListener("pointerup", function () { if (p[3]) p[3](); });
      b.addEventListener("pointercancel", function () { if (p[3]) p[3](); });
      pads.appendChild(b);
    });
    root.append(bar, area, pads);
    var state = "menu", full = false, best = 0;

    function isFull() { return document.fullscreenElement === root; }
    function setFull(on) {
      full = on;
      try {
        if (on && !isFull() && root.requestFullscreen) root.requestFullscreen().catch(function () { full = false; paintSeg(); });
        else if (!on && isFull()) document.exitFullscreen();
      } catch (e) { full = false; }
      paintSeg();
    }
    var segBtns = [];
    function paintSeg() { segBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", (i === 1) === full ? "true" : "false"); }); }
    function onFs() { full = isFull(); paintSeg(); if (!full && state === "run") pause(true); }
    document.addEventListener("fullscreenchange", onFs);

    function card() {
      ov.textContent = "";
      ov.hidden = false;
      var c = h("div", "ax-card");
      ov.appendChild(c);
      return c;
    }
    /** kind: "start" | "pause" | "over" */
    function menu(kind, data) {
      var c = card(), world = kind === "start" && o.logo;
      ov.className = world ? "ax-ov ax-ov--world" : "ax-ov";
      if (world) ov.insertBefore(pixelLogo(o.logo), c);
      else c.appendChild(h("div", "ax-title", kind === "pause" ? "Pauze" : kind === "over" ? (data && data.record ? "Nieuw record!" : (data && data.title) || "Game over") : o.title));
      if (kind === "over") {
        // the game over card: why you lost, then the score big, then record and coins; no mode toggle or key list in the way
        c.classList.add("ax-card--over");
        if (data && data.record && data.title) c.appendChild(h("div", "ax-sub", data.title));
        var sc = h("div", "ax-score");
        sc.appendChild(h("small", null, "Score"));
        sc.appendChild(h("b", null, String(data.score)));
        c.appendChild(sc);
        var meta = h("div", "ax-meta");
        meta.appendChild(h("span", null, data.record ? "Nieuw record" : "Record " + best));
        if (data.coins) meta.appendChild(h("span", "ax-coin", "+" + data.coins + " munten"));
        c.appendChild(meta);
      } else if (kind === "start") c.appendChild(h("div", "ax-sub", best ? "Je record: " + best : o.sub));
      if (kind === "start") {
        var seg = h("div", "ax-seg");
        seg.setAttribute("role", "group");
        seg.setAttribute("aria-label", "Hoe wil je spelen?");
        segBtns = [];
        [["win", "Venster"], ["full", "Volledig scherm"]].forEach(function (d, i) {
          var b = h("button");
          b.type = "button";
          b.append(ico(d[0], 16), document.createTextNode(d[1]));
          b.addEventListener("click", function () { setFull(i === 1); });
          segBtns.push(b);
          seg.appendChild(b);
        });
        paintSeg();
        c.appendChild(seg);
      }
      var go = ibtn("ax-b ax-b--go", kind === "pause" ? "play" : kind === "over" ? "retry" : "play", kind === "pause" ? "Doorgaan" : "Spelen", kind === "pause" ? "Doorgaan" : kind === "over" ? "Opnieuw" : "Spelen");
      go.addEventListener("click", function () { if (kind === "pause") pause(false); else start(); });
      c.appendChild(go);
      var keys = h("div", "ax-keys");
      o.keys.forEach(function (k) {
        var line = h("div");
        k[0].forEach(function (key, i) { if (i) line.appendChild(document.createTextNode(" ")); line.appendChild(h("kbd", null, key)); });
        line.appendChild(document.createTextNode(" " + k[1]));
        keys.appendChild(line);
      });
      if (kind !== "over") c.appendChild(keys);
    }
    function start() {
      ov.hidden = true;
      state = "run";
      o.onStart();
    }
    function pause(on) {
      if (on && state === "run") { state = "pause"; menu("pause"); }
      else if (!on && state === "pause") { state = "run"; ov.hidden = true; o.onPause && o.onPause(false); }
    }
    function gameOver(score, title) {
      state = "over";
      var record = score > best, coins = Math.min(40, Math.floor(score / o.perCoin));
      if (record) { best = score; api.record(score); saveBest(); }
      if (coins > 0 && api.give) api.give(coins);
      menu("over", { score: score, record: record, coins: coins, title: title });
    }
    pauseB.addEventListener("click", function () { pause(state === "run"); });
    fullB.addEventListener("click", function () { setFull(!isFull()); });

    var KEY = "sscArcade3";
    function saveBest() {
      try { chrome.storage.local.get(KEY, function (r) { var v = (r && r[KEY]) || {}; v[o.id] = best; v._sound = soundOn; var w = {}; w[KEY] = v; chrome.storage.local.set(w); }); } catch (e) { /* a record is a bonus */ }
    }
    try {
      chrome.storage.local.get(KEY, function (r) { var v = r && r[KEY]; best = (v && Number(v[o.id])) || 0; if (v && v._sound === false) { soundOn = false; if (o.sound) paintSnd(); } if (state === "menu") menu("start"); });
    } catch (e) { /* ignore */ }
    menu("start");
    api.onDispose(function () {
      document.removeEventListener("fullscreenchange", onFs);
      if (isFull()) try { document.exitFullscreen(); } catch (e) { /* fine */ }
    });
    return {
      root: root, area: area, canvas: canvas,
      setStat: function (i, v) { if (statEls[i].textContent !== String(v)) statEls[i].textContent = String(v); },
      state: function () { return state; }, start: start, pause: pause, over: gameOver,
    };
  }

  /** Keyboard for a game: only while its root is on the page and nobody types in a field. */
  function keys(root, fn) {
    function on(e) {
      if (!root.isConnected) return;
      var tg = (e.composedPath && e.composedPath()[0]) || e.target;
      if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
      if (fn(e.key, e.type === "keydown", e)) { e.preventDefault(); e.stopPropagation(); }
    }
    document.addEventListener("keydown", on, true);
    document.addEventListener("keyup", on, true);
    return function () { document.removeEventListener("keydown", on, true); document.removeEventListener("keyup", on, true); };
  }

  function fitCanvas(cv) {
    var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(200, Math.round(r.width * dpr)), hh = Math.max(120, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    return { w: w, h: hh, dpr: dpr };
  }
  var reduced = false;
  try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }
  function css(el, name, fb) { var v = getComputedStyle(el).getPropertyValue(name).trim(); return v || fb; }

  /* ====================================================================== */
  /* Dino: the view                                                          */
  /* ====================================================================== */
  function dino(stage, side, api) {
    if (side) side.hidden = true;
    var g = dinoNew(), held = { jump: false, duck: false }, alive = true, last = 0, flash = 0, night = 0, milestone = 0, dust = [];
    var sh = shell(stage, api, {
      id: "dino", title: "Dino", perCoin: 50, sub: "Spring over de cactussen, duik onder de vogels. Het wordt steeds sneller.",
      stats: ["Score", "Record"],
      keys: [[["Spatie", "↑"], "springen (lang drukken = hoger)"], [["↓"], "duiken"], [["P"], "pauze"]],
      onStart: function () { g = dinoNew(); held = { jump: false, duck: false }; dust = []; milestone = 0; },
      pads: [["up", "Springen", function () { held.jump = true; }, function () { held.jump = false; }], ["duck", "Duiken", function () { held.duck = true; }, function () { held.duck = false; }]],
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    var offKeys = keys(sh.root, function (k, down, e) {
      if (k === " " || k === "ArrowUp" || k === "w" || k === "W") {
        if (down && !e.repeat && sh.state() !== "run" && sh.state() !== "pause") { sh.start(); held.jump = true; return true; }
        if (down && sh.state() === "pause") { sh.pause(false); return true; }
        held.jump = down;
        return true;
      }
      if (k === "ArrowDown" || k === "s" || k === "S") { held.duck = down; return true; }
      if (down && (k === "p" || k === "P")) { sh.pause(sh.state() === "run"); return true; }
      return false;
    });
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); if (sh.state() === "run") held.jump = true; });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { cv.addEventListener(t, function () { held.jump = false; }); });

    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        var wasGround = g.ground, steps = Math.ceil(dt / 0.008);
        for (var i = 0; i < steps && !g.over; i++) dinoStep(g, dt / steps, held);
        if (!wasGround && g.ground) for (var d = 0; d < 6; d++) dust.push({ x: 52 + Math.random() * 20, y: GROUND, vx: -40 - Math.random() * 80, vy: -20 - Math.random() * 50, life: 0.4 });
        var sc = Math.floor(g.score);
        if (Math.floor(sc / 100) > milestone) { milestone = Math.floor(sc / 100); flash = 0.6; }
        sh.setStat(0, sc);
        if (g.over) { sh.over(sc); flash = 0; }
      }
      // day and night swap every 700 points, with a slow fade
      var want = (Math.floor(g.score / 700) % 2) ^ (darkUi() ? 1 : 0);   // a dark theme starts at night
      night += (want - night) * Math.min(1, dt * (reduced ? 20 : 1.5));
      dust = dust.filter(function (p) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; return p.life > 0; });
      if (flash > 0) flash = Math.max(0, flash - dt);
      draw(now);
    }

    var darkCache = { t: 0, v: false };
    function darkUi() {
      if (performance.now() - darkCache.t > 1000) {
        var m = /(\d+)\D+(\d+)\D+(\d+)/.exec(getComputedStyle(sh.root).backgroundColor) || [0, 255, 255, 255];
        darkCache = { t: performance.now(), v: (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) < 128 };
      }
      return darkCache.v;
    }
    function mix(a, b, t) {
      var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), o = "#";
      for (var s = 16; s >= 0; s -= 8) o += ("0" + Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t).toString(16)).slice(-2);
      return o;
    }
    function draw(now) {
      var f = fitCanvas(cv), W = f.w, H = f.h;
      var k = Math.min(W / DW, H / 170), ox = (W - DW * k) / 2, oy = (H - 170 * k) / 2 + 10 * k;
      var sky = mix("#f4f6f9", "#151a26", night), ink = mix("#2b3340", "#e7ecf4", night), soft = mix("#c9d1dc", "#3a4356", night);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.setTransform(k, 0, 0, k, ox, oy);
      var t = g.t, scroll = g.score * 10;
      // clouds (or stars at night), far and slow
      for (var i = 0; i < 6; i++) {
        var cx = ((i * 137 - scroll * 0.12) % 760 + 760) % 760 - 80, cy = 20 + (i * 53 % 50);
        ctx.fillStyle = soft;
        if (night > 0.5) { ctx.globalAlpha = night; ctx.fillRect(cx + 30, cy, 2, 2); ctx.fillRect(cx + 70, cy + 18, 1.5, 1.5); ctx.globalAlpha = 1; }
        else { ctx.globalAlpha = 1 - night; roundRect(ctx, cx, cy, 46, 12, 6); ctx.fill(); roundRect(ctx, cx + 12, cy - 7, 24, 12, 6); ctx.fill(); ctx.globalAlpha = 1; }
      }
      if (night > 0.05) { ctx.globalAlpha = night; ctx.fillStyle = "#f4f1df"; ctx.beginPath(); ctx.arc(520, 34, 12, 0, 7); ctx.fill(); ctx.fillStyle = sky; ctx.beginPath(); ctx.arc(526, 30, 10, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      // ground: a line with pebbles that scroll
      ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-ox / k, GROUND + 0.5); ctx.lineTo((W - ox) / k, GROUND + 0.5); ctx.stroke();
      ctx.fillStyle = soft;
      for (i = 0; i < 40; i++) { var px = ((i * 47 - scroll) % 640 + 640) % 640 - 20; ctx.fillRect(px, GROUND + 5 + (i * 7 % 9), 2 + (i % 3), 1.5); }
      // obstacles
      g.obs.forEach(function (o) { if (o.k === "cactus") cactus(o, ink); else bird(o, ink, now); });
      dust.forEach(function (p) { ctx.globalAlpha = Math.max(0, p.life / 0.4); ctx.fillStyle = soft; ctx.fillRect(p.x, p.y - 3, 3, 3); });
      ctx.globalAlpha = 1;
      runner(ink, sky, now);
      if (flash > 0 && !reduced) { ctx.globalAlpha = flash; ctx.fillStyle = ink; ctx.font = "800 14px system-ui, sans-serif"; ctx.textAlign = "right"; ctx.fillText(String(Math.floor(g.score / 100) * 100), DW - 6, 18); ctx.globalAlpha = 1; ctx.textAlign = "left"; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    function roundRect(c, x, y, w, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    function cactus(o, ink) {
      ctx.fillStyle = ink;
      var w = o.big ? 24 : 17;
      for (var i = 0; i < o.n; i++) {
        var x = o.x + i * (w + 2), stem = w * 0.4, sx = x + (w - stem) / 2;
        roundRect(ctx, sx, o.y, stem, o.h, stem / 2); ctx.fill();
        roundRect(ctx, x, o.y + o.h * 0.28, stem * 0.8, o.h * 0.3, stem * 0.4); ctx.fill();          // left arm
        roundRect(ctx, x + w - stem * 0.8, o.y + o.h * 0.18, stem * 0.8, o.h * 0.32, stem * 0.4); ctx.fill(); // right arm
        ctx.fillRect(x + stem * 0.4, o.y + o.h * 0.5, sx - x, stem * 0.5);
        ctx.fillRect(sx + stem, o.y + o.h * 0.42, x + w - stem * 0.4 - sx - stem, stem * 0.5);
      }
    }
    function bird(o, ink, now) {
      var up = Math.floor(now / 140) % 2 === 0;
      ctx.fillStyle = ink;
      roundRect(ctx, o.x + 8, o.y + 10, 30, 10, 5); ctx.fill();                  // body
      ctx.beginPath(); ctx.moveTo(o.x + 8, o.y + 13); ctx.lineTo(o.x, o.y + 15); ctx.lineTo(o.x + 8, o.y + 17); ctx.fill(); // beak
      ctx.beginPath(); ctx.moveTo(o.x + 36, o.y + 12); ctx.lineTo(o.x + 44, o.y + 8); ctx.lineTo(o.x + 42, o.y + 16); ctx.fill(); // tail
      ctx.beginPath();                                                              // wing, two frames
      if (up) { ctx.moveTo(o.x + 16, o.y + 12); ctx.lineTo(o.x + 26, o.y); ctx.lineTo(o.x + 30, o.y + 12); }
      else { ctx.moveTo(o.x + 16, o.y + 18); ctx.lineTo(o.x + 26, o.y + 28); ctx.lineTo(o.x + 30, o.y + 18); }
      ctx.fill();
    }
    /** The runner: a small round dinosaur with a school bag. Own drawing, squashes a little when it lands. */
    function runner(ink, sky, now) {
      var b = dinoBox(g), low = g.duck && g.ground, step = Math.floor(now / 90) % 2;
      var squash = reduced ? 0 : Math.max(0, Math.min(1, -g.vy / 900)) * (g.ground ? 0 : 0.12);
      ctx.save();
      ctx.translate(b.x, b.y + b.h);
      ctx.scale(1 + squash, 1 - squash);
      ctx.fillStyle = ink;
      if (low) {
        roundRect(ctx, 0, -22, 44, 16, 8); ctx.fill();                       // body
        roundRect(ctx, 34, -26, 22, 14, 7); ctx.fill();                      // head
        ctx.fillStyle = sky; ctx.fillRect(48, -22, 3, 3); ctx.fillStyle = ink;
        ctx.fillRect(8 + step * 10, -6, 6, 6); ctx.fillRect(24 - step * 10, -6, 6, 6);
      } else {
        roundRect(ctx, 4, -34, 26, 24, 10); ctx.fill();                      // body
        roundRect(ctx, 18, -46, 22, 18, 8); ctx.fill();                      // head
        ctx.beginPath(); ctx.moveTo(6, -24); ctx.lineTo(-6, -18); ctx.lineTo(6, -14); ctx.fill(); // tail
        ctx.fillStyle = sky; ctx.fillRect(31, -41, 3.5, 3.5);                // eye
        ctx.fillStyle = ink; ctx.fillRect(32.5, -40, 1.6, 1.6);
        ctx.fillRect(28, -26, 6, 3);                                         // arm
        roundRect(ctx, 0, -36, 10, 16, 3); ctx.fill();                       // school bag
        ctx.fillStyle = sky; ctx.fillRect(2, -31, 6, 1.5); ctx.fillStyle = ink;
        var air = !g.ground;
        ctx.fillRect(10, -10, 6, air ? 8 : step ? 10 : 6);                    // legs
        ctx.fillRect(20, -10, 6, air ? 8 : step ? 6 : 10);
      }
      ctx.restore();
    }
    api.onDispose(function () { alive = false; offKeys(); });
    requestAnimationFrame(frame);
  }

  /* ====================================================================== */
  /* Blokken: the view                                                       */
  /* ====================================================================== */
  // own colours per piece (index = KINDS order + 1)
  var PCOL = [null, "#ef6f6c", "#2bb3a3", "#f2b134", "#5b6ee1", "#8cc63f", "#e05fa8", "#3fa7e0"];

  function blocks(stage, side, api) {
    if (side) side.hidden = true;
    var st = blocksNew(), alive = true, last = 0, soft = false, das = { dir: 0, t: 0, rep: 0 }, flashRows = [], flashT = 0, pop = 0, landT = 0;
    var sh = shell(stage, api, {
      id: "blocks", title: "Blokken", perCoin: 150, sub: "Schuif en draai de blokken. Een volle rij verdwijnt.",
      stats: ["Score", "Rijen", "Level"],
      keys: [[["←", "→"], "schuiven"], [["↑", "X"], "draaien"], [["Z"], "andersom draaien"], [["↓"], "sneller"], [["Spatie"], "meteen neerzetten"], [["C"], "bewaren"], [["P"], "pauze"]],
      onStart: function () { st = blocksNew(); flashRows = []; pop = 0; },
      pads: [["left", "Links", function () { act("left"); }], ["rot", "Draaien", function () { act("rot"); }], ["right", "Rechts", function () { act("right"); }],
        ["down", "Sneller", function () { soft = true; }, function () { soft = false; }], ["drop", "Neerzetten", function () { act("drop"); }], ["hold", "Bewaren", function () { act("hold"); }]],
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    function after(n) {
      if (n > 0) { flashRows = st.cleared.slice(); flashT = 0.28; pop = n; }
      else if (n === 0) landT = 0.12;
    }
    function act(a) {
      if (sh.state() !== "run") return;
      if (a === "left") move(st, -1);
      else if (a === "right") move(st, 1);
      else if (a === "rot") rotate(st, 1);
      else if (a === "ccw") rotate(st, -1);
      else if (a === "drop") after(hardDrop(st));
      else if (a === "hold") hold(st);
    }
    var offKeys = keys(sh.root, function (k, down, e) {
      var run = sh.state() === "run";
      if (down && (k === "p" || k === "P" || k === "Escape") && (run || sh.state() === "pause")) { if (k !== "Escape" || run) sh.pause(run); return true; }
      if (!run) {
        if (down && (k === " " || k === "Enter") && sh.state() !== "pause") { sh.start(); return true; }
        if (down && k === " " && sh.state() === "pause") { sh.pause(false); return true; }
        return false;
      }
      if (k === "ArrowLeft" || k === "ArrowRight") {
        var d = k === "ArrowLeft" ? -1 : 1;
        if (down) { if (!e.repeat) { act(d < 0 ? "left" : "right"); das = { dir: d, t: 0, rep: 0 }; } }
        else if (das.dir === d) das.dir = 0;
        return true;
      }
      if (k === "ArrowDown") { soft = down; return true; }
      if (!down) return k === " " || k === "ArrowUp";
      if (e.repeat && k !== "ArrowUp") return true;
      if (k === "ArrowUp" || k === "x" || k === "X") act("rot");
      else if (k === "z" || k === "Z" || k === "Control") act("ccw");
      else if (k === " ") act("drop");
      else if (k === "c" || k === "C" || k === "Shift") act("hold");
      else return false;
      return true;
    });

    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        if (das.dir) {                                       // hold a direction: wait 0.16 s, then repeat every 0.05 s
          das.t += dt;
          if (das.t > 0.16) { das.rep += dt; while (das.rep >= 0.05) { das.rep -= 0.05; move(st, das.dir); } }
        }
        after(tick(st, dt, soft));
        sh.setStat(0, st.score); sh.setStat(1, st.lines); sh.setStat(2, st.level);
        if (st.over) sh.over(st.score);
      }
      if (flashT > 0) flashT = Math.max(0, flashT - dt);
      if (landT > 0) landT = Math.max(0, landT - dt);
      if (pop > 0 && flashT === 0) pop = 0;
      draw();
    }

    function tile(c, x, y, s, col, ghost) {
      var r = s * 0.18;
      c.beginPath();
      c.moveTo(x + r, y); c.arcTo(x + s, y, x + s, y + s, r); c.arcTo(x + s, y + s, x, y + s, r); c.arcTo(x, y + s, x, y, r); c.arcTo(x, y, x + s, y, r); c.closePath();
      if (ghost) { c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = Math.max(1, s * 0.08); c.stroke(); c.globalAlpha = 1; return; }
      c.fillStyle = col; c.fill();
      c.fillStyle = "rgba(255,255,255,.28)"; c.fillRect(x + s * 0.18, y + s * 0.14, s * 0.64, s * 0.12);   // highlight
      c.fillStyle = "rgba(0,0,0,.14)"; c.fillRect(x + s * 0.12, y + s * 0.8, s * 0.76, s * 0.08);          // shade
    }
    function mini(c, k, cx, cy, s) {
      var cs = cells(k, 0), minx = 9, maxx = -9, miny = 9, maxy = -9;
      cs.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
      var w = (maxx - minx + 1) * s, hh = (maxy - miny + 1) * s;
      cs.forEach(function (p) { tile(c, cx - w / 2 + (p[0] - minx) * s, cy - hh / 2 + (p[1] - miny) * s, s - 1, PCOL[KINDS.indexOf(k) + 1]); });
    }
    function draw() {
      var f = fitCanvas(cv), W = f.w, H = f.h, root = sh.root;
      var ink = css(root, "--ax-ink", "#1b2430"), bg = css(root, "--ax-bg", "#ffffff");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var vis = ROWS - HIDDEN, s = Math.floor(Math.min((H - 24 * f.dpr) / vis, (W - 24 * f.dpr) / (COLS + 10))), bw = s * COLS, bh = s * vis;
      var bx = Math.round((W - bw) / 2), by = Math.round((H - bh) / 2);
      if (landT > 0 && !reduced) by += Math.round(landT * 14 * f.dpr);   // the board dips a little when a piece lands
      // well
      ctx.fillStyle = ink; ctx.globalAlpha = 0.05; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1;
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.07; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var x = 1; x < COLS; x++) { ctx.moveTo(bx + x * s + 0.5, by); ctx.lineTo(bx + x * s + 0.5, by + bh); }
      for (var y = 1; y < vis; y++) { ctx.moveTo(bx, by + y * s + 0.5); ctx.lineTo(bx + bw, by + y * s + 0.5); }
      ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.25; ctx.lineWidth = 2 * f.dpr; ctx.strokeRect(bx - f.dpr, by - f.dpr, bw + 2 * f.dpr, bh + 2 * f.dpr); ctx.globalAlpha = 1;
      for (y = HIDDEN; y < ROWS; y++) for (x = 0; x < COLS; x++) {
        var v = st.board[y * COLS + x];
        if (v) tile(ctx, bx + x * s + 1, by + (y - HIDDEN) * s + 1, s - 2, PCOL[v]);
      }
      if (!st.over && st.cur) {
        var c = st.cur, gy = ghostY(st), col = PCOL[KINDS.indexOf(c.k) + 1];
        cells(c.k, c.r).forEach(function (p) { var yy = gy + p[1] - HIDDEN; if (yy >= 0) tile(ctx, bx + (c.x + p[0]) * s + 2, by + yy * s + 2, s - 4, col, true); });
        cells(c.k, c.r).forEach(function (p) { var yy = c.y + p[1] - HIDDEN; if (yy >= 0) tile(ctx, bx + (c.x + p[0]) * s + 1, by + yy * s + 1, s - 2, col); });
      }
      // cleared rows flash white and shrink
      if (flashT > 0) {
        var a = flashT / 0.28;
        flashRows.forEach(function (r) {
          var yy = r - HIDDEN;                                 // where the full row was on screen
          if (yy < 0) return;
          ctx.globalAlpha = a; ctx.fillStyle = bg;
          var shrink = reduced ? 0 : (1 - a) * bw / 2;
          ctx.fillRect(bx + shrink, by + yy * s, bw - shrink * 2, s);
          ctx.globalAlpha = 1;
        });
        if (pop >= 2) {
          ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = ink; ctx.textAlign = "center";
          ctx.font = "900 " + Math.round(s * (1 + (1 - a) * 0.3)) + "px system-ui, sans-serif";
          ctx.fillText(["", "", "Dubbel!", "Driedubbel!", "Viervoudig!"][pop], bx + bw / 2, by + bh * 0.42);
          ctx.globalAlpha = 1; ctx.textAlign = "left";
        }
      }
      // hold (left) and next 3 (right)
      var ps = Math.round(s * 0.62), lab = Math.round(s * 0.5);
      ctx.fillStyle = ink; ctx.globalAlpha = 0.6; ctx.font = "700 " + lab + "px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("Bewaard", bx - s * 2.6, by + lab); ctx.fillText("Volgende", bx + bw + s * 2.6, by + lab); ctx.globalAlpha = 1; ctx.textAlign = "left";
      if (st.hold) { ctx.globalAlpha = st.canHold ? 1 : 0.35; mini(ctx, st.hold, bx - s * 2.6, by + s * 2, ps); ctx.globalAlpha = 1; }
      for (var i = 0; i < 3; i++) mini(ctx, st.queue[i], bx + bw + s * 2.6, by + s * 2 + i * s * 2.6, ps);
    }
    api.onDispose(function () { alive = false; offKeys(); });
    requestAnimationFrame(frame);
  }

  /* ====================================================================== */
  /* Mijnenveger: the logic (pure, tested in tests/sweeper.js)              */
  /* ====================================================================== */
  var SWEEP_LEVELS = [
    { id: "easy", label: "Makkelijk", cols: 9, rows: 9, mines: 10 },
    { id: "mid", label: "Normaal", cols: 16, rows: 16, mines: 40 },
    { id: "hard", label: "Moeilijk", cols: 30, rows: 16, mines: 99 },
  ];
  /** A new field; the mines are laid on the first open, never on or next to that cell. */
  function sweepNew(cols, rows, mines, seed) {
    var n = cols * rows;
    return { cols: cols, rows: rows, mines: Math.min(mines, n - 9), rnd: rng(seed || 1), laid: false, over: false, won: false,
      mine: new Uint8Array(n), near: new Uint8Array(n), open: new Uint8Array(n), flag: new Uint8Array(n), opened: 0, boom: -1 };
  }
  function sweepAround(g, i, fn) {
    var x = i % g.cols, y = (i / g.cols) | 0;
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      var nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g.cols && ny < g.rows) fn(ny * g.cols + nx);
    }
  }
  function sweepLay(g, first) {
    var keep = {}, cells = [], i;
    keep[first] = 1;
    sweepAround(g, first, function (j) { keep[j] = 1; });
    for (i = 0; i < g.cols * g.rows; i++) if (!keep[i]) cells.push(i);
    for (i = 0; i < g.mines; i++) {                                  // partial Fisher-Yates
      var k = i + Math.floor(g.rnd() * (cells.length - i)), t = cells[i];
      cells[i] = cells[k]; cells[k] = t;
      g.mine[cells[i]] = 1;
    }
    for (i = 0; i < g.cols * g.rows; i++) { var c = 0; sweepAround(g, i, function (j) { c += g.mine[j]; }); g.near[i] = c; }
    g.laid = true;
  }
  /** Open a cell (flood-fills zeros). Opening an opened number whose flags match opens its neighbours ("chord"). */
  function sweepOpen(g, i) {
    if (g.over || i < 0 || i >= g.cols * g.rows || g.flag[i]) return;
    if (!g.laid) sweepLay(g, i);
    if (g.open[i]) {
      var flags = 0;
      sweepAround(g, i, function (j) { flags += g.flag[j]; });
      if (flags === g.near[i] && g.near[i] > 0) sweepAround(g, i, function (j) { if (!g.open[j] && !g.flag[j]) reveal(j); });
    } else reveal(i);
    if (!g.over && g.opened === g.cols * g.rows - g.mines) { g.over = true; g.won = true; }
    function reveal(start) {
      if (g.over) return;
      if (g.mine[start]) { g.over = true; g.boom = start; return; }
      var stack = [start];
      while (stack.length) {
        var c = stack.pop();
        if (g.open[c] || g.flag[c]) continue;
        g.open[c] = 1; g.opened++;
        if (!g.near[c]) sweepAround(g, c, function (j) { if (!g.open[j] && !g.mine[j]) stack.push(j); });
      }
    }
  }
  function sweepFlag(g, i) { if (!g.over && !g.open[i]) g.flag[i] ^= 1; }
  function sweepFlags(g) { var f = 0; for (var i = 0; i < g.flag.length; i++) f += g.flag[i]; return f; }
  /** Points: every safe cell opened counts 1, a cleared field adds 10 per mine. */
  function sweepScore(g) { return g.opened + (g.won ? g.mines * 10 : 0); }
  window.sscHubGames.sweeperTest = { newGame: sweepNew, open: sweepOpen, flag: sweepFlag, flags: sweepFlags, score: sweepScore, around: sweepAround, LEVELS: SWEEP_LEVELS };

  /* ====================================================================== */
  /* Mijnenveger: the view                                                  */
  /* ====================================================================== */
  var NUM_COL = [null, "#2f6fd6", "#2e9d4f", "#d93f3f", "#3b3fa8", "#9b2c2c", "#1f8f8f", "#1b2430", "#7a8290"];
  function sweeper(stage, side, api) {
    if (side) side.hidden = true;
    var lvl = SWEEP_LEVELS[0], g = sweepNew(lvl.cols, lvl.rows, lvl.mines, 1), t0 = 0, elapsed = 0, cursor = -1, flagMode = false, raf = 0, dead = false, lastPaint = "";
    try { chrome.storage.local.get("sscSweeperLevel", function (r) { var id = r && r.sscSweeperLevel; SWEEP_LEVELS.forEach(function (l) { if (l.id === id) lvl = l; }); paintLevels(); fresh(); }); } catch (e) { /* default level */ }
    var sh = shell(stage, api, {
      id: "sweeper", title: "Mijnenveger", perCoin: 25, sub: "Open elk vakje zonder mijn. Een cijfer zegt hoeveel mijnen eromheen liggen.",
      stats: ["Mijnen", "Tijd"],
      keys: [[["Klik"], "openen"], [["Rechtsklik"], "vlag"], [["Pijlen", "Spatie", "F"], "met het toetsenbord"]],
      pads: [["hold", "Vlag-modus aan of uit", function () { flagMode = !flagMode; flagB.setAttribute("aria-pressed", String(flagMode)); }]],
      onStart: function () { fresh(); },
      css: [
        ".ax--sweeper .ax-stage canvas { cursor: pointer; }",
        ".ax-lv { display: flex; padding: 3px; gap: 3px; border-radius: 10px; background: color-mix(in srgb, var(--ax-ink) 7%, transparent); }",
        ".ax-lv button { height: 32px; padding: 0 10px; border: 0; border-radius: 8px; font: inherit; font-size: 12.5px; color: var(--ax-mute); background: transparent; cursor: pointer; }",
        ".ax-lv button[aria-pressed='true'] { background: var(--ax-bg); color: var(--ax-ink); box-shadow: 0 1px 3px rgb(0 0 0 / .15); }",
        ".ax-flag[aria-pressed='true'] { background: var(--ax-acc); color: var(--ax-on); }",
      ].join("\n"),
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    var bar = sh.root.querySelector(".ax-bar"), spacer = bar.querySelector(".ax-sp");
    var lvBox = h("div", "ax-lv"), lvBtns = [];
    lvBox.setAttribute("role", "group");
    lvBox.setAttribute("aria-label", "Moeilijkheid");
    SWEEP_LEVELS.forEach(function (l) {
      var b = h("button", null, l.label);
      b.type = "button";
      b.addEventListener("click", function () {
        lvl = l; paintLevels();
        try { chrome.storage.local.set({ sscSweeperLevel: l.id }); } catch (e) { /* fine */ }
        fresh();
        if (sh.state() !== "run") sh.start();
      });
      lvBtns.push(b);
      lvBox.appendChild(b);
    });
    var flagB = ibtn("ax-b ax-b--ico ax-flag", "hold", "Vlag-modus (voor aanraakschermen)");
    flagB.setAttribute("aria-pressed", "false");
    flagB.addEventListener("click", function () { flagMode = !flagMode; flagB.setAttribute("aria-pressed", String(flagMode)); });
    bar.insertBefore(lvBox, spacer.nextSibling);
    bar.insertBefore(flagB, lvBox.nextSibling);
    function paintLevels() { lvBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", String(SWEEP_LEVELS[i] === lvl)); }); }
    paintLevels();

    function fresh() {
      g = sweepNew(lvl.cols, lvl.rows, lvl.mines, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
      t0 = 0; elapsed = 0; cursor = -1; lastPaint = "";
      paint(true);
    }
    function layout() {
      var f = fitCanvas(cv), pad = 14 * f.dpr;
      var cell = Math.floor(Math.min((f.w - pad * 2) / g.cols, (f.h - pad * 2) / g.rows));
      cell = Math.max(10, Math.min(cell, 56 * f.dpr));
      return { f: f, cell: cell, ox: Math.floor((f.w - cell * g.cols) / 2), oy: Math.floor((f.h - cell * g.rows) / 2) };
    }
    function cellAt(e) {
      var L = layout(), r = cv.getBoundingClientRect();
      var x = Math.floor(((e.clientX - r.left) * L.f.dpr - L.ox) / L.cell), y = Math.floor(((e.clientY - r.top) * L.f.dpr - L.oy) / L.cell);
      return x >= 0 && y >= 0 && x < g.cols && y < g.rows ? y * g.cols + x : -1;
    }
    function act(i, flag) {
      if (i < 0 || sh.state() !== "run") return;
      if (flag) sweepFlag(g, i);
      else { if (!g.laid) t0 = performance.now(); sweepOpen(g, i); }
      if (g.over) finish();
      paint(true);
    }
    function finish() {
      elapsed = t0 ? (performance.now() - t0) / 1000 : 0;
      var score = sweepScore(g);
      setTimeout(function () { if (!dead) sh.over(score, g.won ? "Gewonnen!" : "Boem!"); }, g.won ? 500 : 900);
    }
    var press = null;
    cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    cv.addEventListener("pointerdown", function (e) {
      if (sh.state() !== "run") return;
      var i = cellAt(e);
      press = { i: i, right: e.button === 2, t: setTimeout(function () { if (press && press.i === i) { act(i, true); press.done = true; } }, 420) };
    });
    cv.addEventListener("pointerup", function (e) {
      if (!press) return;
      clearTimeout(press.t);
      var p = press; press = null;
      if (p.done || cellAt(e) !== p.i) return;
      act(p.i, p.right || flagMode);
    });
    cv.addEventListener("pointercancel", function () { if (press) clearTimeout(press.t); press = null; });
    var unkey = keys(sh.root, function (k, down) {
      if (!down || sh.state() !== "run") return false;
      if (cursor < 0) cursor = ((g.rows / 2) | 0) * g.cols + ((g.cols / 2) | 0);
      var x = cursor % g.cols, y = (cursor / g.cols) | 0;
      if (k === "ArrowLeft") x = Math.max(0, x - 1);
      else if (k === "ArrowRight") x = Math.min(g.cols - 1, x + 1);
      else if (k === "ArrowUp") y = Math.max(0, y - 1);
      else if (k === "ArrowDown") y = Math.min(g.rows - 1, y + 1);
      else if (k === " " || k === "Enter") { act(cursor, false); return true; }
      else if (k === "f" || k === "F") { act(cursor, true); return true; }
      else if (k === "p" || k === "P") { sh.pause(true); return true; }
      else return false;
      cursor = y * g.cols + x;
      paint(true);
      return true;
    });

    function tile(x, y, s, raised, colTop, colSide) {
      ctx.fillStyle = colSide; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = colTop; ctx.fillRect(x + 1, y + 1, s - 2, s - (raised ? 4 : 2));
    }
    function paint(force) {
      var L = layout(), c = L.cell, ink = css(sh.root, "--ax-ink", "#1b2430"), acc = css(sh.root, "--ax-acc", "#2f6fd6");
      var key = L.f.w + "x" + L.f.h + ":" + g.opened + ":" + sweepFlags(g) + ":" + cursor + ":" + g.over;
      if (!force && key === lastPaint) return;
      lastPaint = key;
      ctx.clearRect(0, 0, L.f.w, L.f.h);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "800 " + Math.round(c * 0.58) + "px system-ui, sans-serif";
      for (var i = 0; i < g.cols * g.rows; i++) {
        var x = L.ox + (i % g.cols) * c, y = L.oy + ((i / g.cols) | 0) * c, show = g.open[i] || (g.over && g.mine[i]);
        if (!show) {
          tile(x, y, c, true, "#cfd8e8", "#93a0b8");
          if (g.flag[i] || (g.won && g.mine[i])) {
            ctx.fillStyle = "#d93f3f";
            ctx.beginPath(); ctx.moveTo(x + c * 0.36, y + c * 0.2); ctx.lineTo(x + c * 0.74, y + c * 0.36); ctx.lineTo(x + c * 0.36, y + c * 0.52); ctx.fill();
            ctx.fillStyle = ink; ctx.fillRect(x + c * 0.33, y + c * 0.2, Math.max(1, c * 0.07), c * 0.58); ctx.fillRect(x + c * 0.24, y + c * 0.74, c * 0.5, Math.max(1, c * 0.07));
          }
          if (g.over && g.flag[i] && !g.mine[i]) { ctx.strokeStyle = "#d93f3f"; ctx.lineWidth = Math.max(1.5, c * 0.08); ctx.beginPath(); ctx.moveTo(x + c * 0.2, y + c * 0.2); ctx.lineTo(x + c * 0.8, y + c * 0.8); ctx.stroke(); }
        } else {
          tile(x, y, c, false, i === g.boom ? "#f26a6a" : "#f7f8fb", "#d7dce5");
          if (g.mine[i]) {
            ctx.fillStyle = "#1b2430";
            ctx.beginPath(); ctx.arc(x + c / 2, y + c / 2, c * 0.24, 0, 7); ctx.fill();
            ctx.strokeStyle = "#1b2430"; ctx.lineWidth = Math.max(1, c * 0.07);
            ctx.beginPath(); ctx.moveTo(x + c * 0.18, y + c / 2); ctx.lineTo(x + c * 0.82, y + c / 2); ctx.moveTo(x + c / 2, y + c * 0.18); ctx.lineTo(x + c / 2, y + c * 0.82); ctx.stroke();
            ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + c * 0.42, y + c * 0.42, c * 0.06, 0, 7); ctx.fill();
          } else if (g.near[i]) {
            ctx.fillStyle = NUM_COL[g.near[i]];
            ctx.fillText(String(g.near[i]), x + c / 2, y + c / 2 + c * 0.03);
          }
        }
        if (i === cursor) { ctx.strokeStyle = acc; ctx.lineWidth = Math.max(2, c * 0.08); ctx.strokeRect(x + 1.5, y + 1.5, c - 3, c - 3); }
      }
    }
    (function loop() {
      if (dead) return;
      if (sh.state() === "run" && t0 && !g.over) elapsed = (performance.now() - t0) / 1000;
      sh.setStat(0, Math.max(0, g.mines - sweepFlags(g)));
      sh.setStat(1, Math.floor(elapsed));
      paint(false);
      raf = requestAnimationFrame(loop);
    })();
    api.onDispose(function () { dead = true; cancelAnimationFrame(raf); unkey(); });
  }

  /* ====================================================================== */
  /* Fladderuil: tap to flap between pencils. Own idea of the genre: an owl,  */
  /* pencils instead of pipes, a schoolyard behind. World 400 x 600.         */
  /* ====================================================================== */
  var FW = 400, FH = 600, FGROUND = 540, FX = 110, FR = 15, FGRAV = 1500, FLAP = -430, FMAXFALL = 720, PENCIL_W = 64, PENCIL_GAP_X = 215, FVIEW = 1400;

  function fladNew(seed) {
    return { t: 0, y: FH * 0.42, vy: 0, started: false, over: false, dead: false, score: 0, pens: [], next: FW + 80, flaps: 0, r: rng(seed || Date.now()) };
  }
  function fladSpeed(g) { return Math.min(205, 150 + g.score * 1.5); }
  function fladGap(g) { return Math.max(138, 168 - g.score * 0.8); }
  /** One step. `flap` is true for the step a tap happened in. Before the first tap the owl hovers. */
  function fladStep(g, dt, flap) {
    if (g.over) return;
    g.t += dt;
    if (!g.started) {
      if (!flap) { g.y = FH * 0.42 + Math.sin(g.t * 4) * 8; return; }
      g.started = true;
    }
    if (flap && !g.dead) { g.vy = FLAP; g.flaps++; }
    g.vy = Math.min(FMAXFALL, g.vy + FGRAV * dt);
    g.y += g.vy * dt;
    if (g.y < -40) { g.y = -40; g.vy = 0; }
    if (!g.dead) {
      var sp = fladSpeed(g);
      g.pens.forEach(function (p) { p.x -= sp * dt; });
      g.next -= sp * dt;
      // the view can be much wider than FW (a wide window or full screen): make pipes well before the right edge and
      // keep them until they are well past the left edge, so they always slide in and out
      if (g.next <= FW + FVIEW) {
        var gap = fladGap(g), mid = 110 + gap / 2 + g.r() * (FGROUND - 220 - gap);
        g.pens.push({ x: g.next, top: mid - gap / 2, bot: mid + gap / 2, passed: false });
        g.next += PENCIL_GAP_X;
      }
      g.pens = g.pens.filter(function (p) { return p.x + PENCIL_W > -FVIEW; });
      for (var i = 0; i < g.pens.length; i++) {
        var p = g.pens[i];
        if (!p.passed && p.x + PENCIL_W / 2 < FX) { p.passed = true; g.score++; }
        if (fladHit(g.y, p)) { g.dead = true; g.vy = Math.max(g.vy, 0); }
      }
    }
    if (g.y + FR >= FGROUND) { g.y = FGROUND - FR; g.dead = true; g.over = true; }
  }
  /** Circle (the owl) against the two pencils of a pair. */
  function fladHit(y, p) {
    function box(x0, y0, x1, y1) {
      var cx = Math.max(x0, Math.min(FX, x1)), cy = Math.max(y0, Math.min(y, y1));
      return (FX - cx) * (FX - cx) + (y - cy) * (y - cy) < (FR - 2) * (FR - 2);
    }
    return box(p.x, -999, p.x + PENCIL_W, p.top) || box(p.x, p.bot, p.x + PENCIL_W, FGROUND);
  }

  function fladder(stage, side, api) {
    if (side) side.hidden = true;
    var g = fladNew(), tap = false, alive = true, last = 0, feathers = [], scroll = 0, overAt = 0, flash = 0, shake = 0, pulse = 0, shown = 0;
    var sh = shell(stage, api, {
      id: "fladder", title: "Fladderuil", perCoin: 2, sound: true, sub: "Tik om te fladderen en vlieg tussen de buizen door. Raak niets!",
      stats: ["Score"],
      keys: [[["Spatie", "↑", "klik"], "fladderen"], [["P"], "pauze"]],
      onStart: function () { g = fladNew(); tap = false; feathers = []; flash = 0; shake = 0; pulse = 0; shown = 0; },
      pads: [["up", "Fladderen", function () { tap = true; }]],
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    var offKeys = keys(sh.root, function (k, down, e) {
      if (k === " " || k === "ArrowUp" || k === "w" || k === "W") {
        if (!down) return true;
        if (sh.state() === "pause") { sh.pause(false); return true; }
        if (sh.state() !== "run") { if (!e.repeat && performance.now() - overAt > 600) sh.start(); return true; }
        if (!e.repeat) tap = true;
        return true;
      }
      if (down && (k === "p" || k === "P")) { sh.pause(sh.state() === "run"); return true; }
      return false;
    });
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); if (sh.state() === "run") tap = true; });

    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        var wasDead = g.dead, wasOver = g.over, flapped = tap, steps = Math.ceil(dt / 0.008);
        for (var i = 0; i < steps; i++) { fladStep(g, dt / steps, tap && i === 0); }
        if (tap && !g.dead && !reduced) for (var f = 0; f < 2; f++) feathers.push({ x: FX - 10, y: g.y + 4, vx: -60 - Math.random() * 60, vy: 30 + Math.random() * 40, life: 0.6, a: Math.random() * 6 });
        tap = false;
        if (flapped && !wasDead && !g.dead) { noise(0.12, 0.05, 2400); tone(520, 0.08, "triangle", 0.03, 760); }
        if (!wasDead && g.dead) { flash = reduced ? 0 : 0.4; shake = reduced ? 0 : 0.25; noise(0.25, 0.14, 500); if (!g.over) tone(700, 0.6, "sine", 0.05, 160, 0.15); }
        if (g.over && !wasOver) noise(0.18, 0.12, 300);
        if (!wasDead && g.dead && !reduced) for (var d = 0; d < 10; d++) feathers.push({ x: FX, y: g.y, vx: (Math.random() - 0.5) * 240, vy: (Math.random() - 0.8) * 240, life: 0.9, a: Math.random() * 6 });
        if (!g.dead) scroll += fladSpeed(g) * dt;
        if (g.score !== shown) { shown = g.score; pulse = 0.2; if (g.score) { tone(988, 0.08, "square", 0.035); tone(1319, 0.16, "square", 0.035, 0, 0.08); } }
        sh.setStat(0, g.score);
        if (g.over) { overAt = performance.now(); sh.over(g.score, g.score >= 40 ? "Gouden veer!" : g.score >= 20 ? "Zilveren veer!" : g.score >= 10 ? "Bronzen veer!" : "Au!"); }
      } else if (sh.state() !== "pause") { g.t += dt; g.y = FH * 0.42 + Math.sin(g.t * 4) * 8; scroll += 60 * dt; }
      feathers = feathers.filter(function (p) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.a += dt * 5; return p.life > 0; });
      flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt); pulse = Math.max(0, pulse - dt);
      draw(now);
    }
    function draw(now) {
      var fit = fitCanvas(cv), W = fit.w, H = fit.h, k = H / FH, ox = (W - FW * k) / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (!drawArt(W, H, k)) backdrop(k).forEach(function (L) {
        var w = L.c.width, off = -(((scroll * L.speed * k) % w) + w) % w;
        for (var x = off; x < W; x += w) ctx.drawImage(L.c, Math.round(x), 0);
      });
      ctx.setTransform(k, 0, 0, k, ox + (shake > 0 ? (Math.random() - 0.5) * 10 * k : 0), shake > 0 ? (Math.random() - 0.5) * 10 * k : 0);
      var left = -ox / k, right = (W - ox) / k, i;
      g.pens.forEach(pencilPair);
      // the ground: grass on a schoolyard, scrolling stripes
      ctx.fillStyle = "#25bf75"; ctx.fillRect(left, FGROUND, right - left, 14);
      ctx.fillStyle = "#38d689"; ctx.fillRect(left, FGROUND, right - left, 4);
      ctx.fillStyle = "#1ea566";
      for (var gx = Math.floor((left + scroll) / 24) * 24 - scroll - 24; gx < right + 24; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, FGROUND + 14); ctx.lineTo(gx + 12, FGROUND); ctx.lineTo(gx + 18, FGROUND + 14); ctx.fill(); }
      ctx.fillStyle = "#e0ad74"; ctx.fillRect(left, FGROUND + 14, right - left, FH - FGROUND);
      ctx.fillStyle = "#cf9660";
      for (var sx2 = Math.floor((left + scroll) / 36) * 36 - scroll - 36; sx2 < right + 36; sx2 += 36) { var j = Math.round((sx2 + scroll) / 36); ctx.fillRect(sx2, FGROUND + 26 + (((j % 3) + 3) % 3) * 10, 18, 3); }
      feathers.forEach(function (p) {
        ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 2); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = "#c98b4f"; ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.5, 0, 0, 7); ctx.fill(); ctx.restore();
      });
      owl(now);
      // score, big and outlined, in the sky
      if (sh.state() === "run" && g.started) {
        var ps = 1 + 0.5 * (pulse / 0.2);
        ctx.save(); ctx.translate(FW / 2, 74); ctx.scale(ps, ps);
        ctx.font = "900 54px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 8; ctx.lineJoin = "round"; ctx.strokeStyle = "#20324a"; ctx.strokeText(String(g.score), 0, 0);
        ctx.fillStyle = "#fff"; ctx.fillText(String(g.score), 0, 0); ctx.restore();
      } else if (sh.state() === "run") {
        ctx.font = "800 22px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#20324a"; ctx.fillText("Tik om te vliegen", FW / 2, FH * 0.42 + 70);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // the hit: the screen flickers white and red a few times
      if (flash > 0) { ctx.fillStyle = Math.floor(flash / 0.05) % 2 ? "rgba(255,255,255,.55)" : "rgba(255,80,80,.3)"; ctx.fillRect(0, 0, W, H); }
    }
    /* The backdrop from Kenney's Background Elements (arcade-art.js, CC0): sky, sun, far clouds, clouds, hills and a town strip,
       each layer scrolling at its own speed. Until the images are decoded (or without the file) the painted backdrop below is used. */
    var ART = null;
    function artReady() {
      if (ART) return ART.every(function (l) { return l.img.complete && l.img.naturalWidth; });
      var A = window.sscArcadeArt;
      if (!A) return false;
      // [image, top y in world px, scale, scroll speed]
      ART = [["cloudsFar", 70, 1, 0.04], ["clouds", 120, 1, 0.1], ["hills", 170, 1, 0.22], ["town", 330, 0.75, 0.5]].map(function (d) {
        var im = new Image(); im.src = A[d[0]]; return { img: im, y: d[1], s: d[2], speed: d[3] };
      });
      ART.sun = new Image(); ART.sun.src = A.sun;
      return false;
    }
    function drawArt(W, H, k) {
      if (!artReady()) return false;
      var sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#bfe8fa"); sky.addColorStop(0.6, "#d6f1fc"); sky.addColorStop(1, "#eaf8fd");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      if (ART.sun.complete && ART.sun.naturalWidth) ctx.drawImage(ART.sun, Math.round(W * 0.78), Math.round(60 * k), Math.round(84 * k), Math.round(84 * k));
      ART.forEach(function (l) {
        var w = l.img.naturalWidth * l.s * k, hh = l.img.naturalHeight * l.s * k, off = -(((scroll * l.speed * k) % w) + w) % w;
        for (var x = off; x < W; x += w) ctx.drawImage(l.img, Math.floor(x), Math.round(l.y * k), Math.ceil(w) + 1, Math.round(hh));
      });
      return true;
    }
    var bgK = 0, bgLayers = null;
    /** The painted backdrop: sky with sun and far hills, clouds, the school town on green hills, a hedge. Tiles repeat seamlessly. */
    function backdrop(k) {
      if (bgK === k && bgLayers) return bgLayers;
      function layer(tw, speed, paint) {
        var c = document.createElement("canvas");
        c.width = Math.round(tw * k); c.height = Math.round(600 * k);
        var x = c.getContext("2d");
        x.scale(c.width / tw, k);
        paint(x, tw);
        return { c: c, speed: speed };
      }
      // draws f at x and once more a tile to the left and right, so shapes over the seam match up
      function wrap(tw, x, f) { f(x); f(x - tw); f(x + tw); }
      function blob(x, list) { list.forEach(function (p) { x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill(); }); }
      bgK = k;
      bgLayers = [
        layer(1200, 0.03, function (x, tw) {
          var sky = x.createLinearGradient(0, 0, 0, 600);
          sky.addColorStop(0, "#5bb6ee"); sky.addColorStop(0.55, "#a9dcf5"); sky.addColorStop(0.8, "#d9f0f2"); sky.addColorStop(1, "#f3f7df");
          x.fillStyle = sky; x.fillRect(0, 0, tw, 600);
          var glow = x.createRadialGradient(880, 120, 10, 880, 120, 150);
          glow.addColorStop(0, "rgba(255,250,210,.95)"); glow.addColorStop(0.25, "rgba(255,240,170,.6)"); glow.addColorStop(1, "rgba(255,240,170,0)");
          x.fillStyle = glow; x.fillRect(700, 0, 360, 300);
          x.fillStyle = "#fff6c8"; x.beginPath(); x.arc(880, 120, 34, 0, 7); x.fill();
          // far hills, two shades, periods that divide the tile so the seam is invisible
          [["#b4dccf", 420, 34, 600], ["#9fd0bd", 450, 24, 400]].forEach(function (h) {
            x.fillStyle = h[0]; x.beginPath(); x.moveTo(0, 600);
            for (var px = 0; px <= tw; px += 10) x.lineTo(px, h[1] - h[2] * Math.sin(px / h[3] * Math.PI * 2) - h[2] * 0.4 * Math.sin(px / (h[3] / 3) * Math.PI * 2 + 1));
            x.lineTo(tw, 600); x.fill();
          });
        }),
        layer(900, 0.1, function (x, tw) {
          [[80, 90, 1], [330, 150, 0.8], [560, 70, 1.1], [760, 200, 0.7]].forEach(function (cl) {
            wrap(tw, cl[0], function (cx) {
              var s = cl[2], cy = cl[1];
              x.fillStyle = "#d6ecf7"; blob(x, [[cx, cy + 8 * s, 26 * s], [cx + 30 * s, cy + 6 * s, 30 * s], [cx + 62 * s, cy + 9 * s, 22 * s]]);
              x.fillStyle = "#ffffff"; blob(x, [[cx, cy, 24 * s], [cx + 28 * s, cy - 12 * s, 30 * s], [cx + 60 * s, cy, 21 * s], [cx + 42 * s, cy + 4 * s, 22 * s]]);
              x.fillStyle = "#d6ecf7"; x.fillRect(cx - 24 * s, cy + 12 * s, 108 * s, 14 * s);
            });
          });
        }),
        layer(800, 0.25, function (x, tw) {
          x.fillStyle = "#8fcf8a"; x.beginPath(); x.moveTo(0, 600);
          for (var px = 0; px <= tw; px += 10) x.lineTo(px, 478 - 14 * Math.sin(px / 400 * Math.PI * 2) - 6 * Math.sin(px / 100 * Math.PI * 2));
          x.lineTo(tw, 600); x.fill();
          function house(bx, w, hh, wall, roof, rows) {
            var top = 500 - hh;
            x.fillStyle = wall; x.fillRect(bx, top, w, hh);
            x.strokeStyle = "rgba(60,40,30,.6)"; x.lineWidth = 2; x.strokeRect(bx, top, w, hh);
            x.fillStyle = "rgba(0,0,0,.08)"; x.fillRect(bx + w - 8, top, 8, hh);
            x.fillStyle = roof; x.beginPath(); x.moveTo(bx - 6, top + 2); x.lineTo(bx + w / 2, top - 26); x.lineTo(bx + w + 6, top + 2); x.closePath(); x.fill(); x.stroke();
            x.fillStyle = "#eef6fb";
            for (var r = 0; r < rows; r++) for (var wx = bx + 8; wx + 12 < bx + w - 6; wx += 20) x.fillRect(wx, top + 10 + r * 24, 12, 14);
          }
          wrap(tw, 30, function (bx) {
            // the school: a long brick building with a clock tower and a flag
            x.fillStyle = "#d98b6a"; x.fillRect(bx, 420, 190, 80); x.fillStyle = "#c97a5a"; x.fillRect(bx, 420, 190, 8); x.strokeStyle = "rgba(60,30,20,.65)"; x.lineWidth = 2; x.strokeRect(bx, 420, 190, 80); x.strokeRect(bx + 75, 370, 40, 52);
            x.fillStyle = "#f4ead8";
            for (var wx = bx + 10; wx < bx + 180; wx += 22) { x.fillRect(wx, 436, 14, 18); x.fillRect(wx, 466, 14, 18); }
            x.fillStyle = "#d98b6a"; x.fillRect(bx + 75, 370, 40, 52); x.fillStyle = "#a6503c"; x.beginPath(); x.moveTo(bx + 70, 372); x.lineTo(bx + 95, 344); x.lineTo(bx + 120, 372); x.fill();
            x.fillStyle = "#fff"; x.beginPath(); x.arc(bx + 95, 392, 11, 0, 7); x.fill(); x.strokeStyle = "#5a3a2e"; x.lineWidth = 2; x.beginPath(); x.moveTo(bx + 95, 392); x.lineTo(bx + 95, 384); x.moveTo(bx + 95, 392); x.lineTo(bx + 101, 394); x.stroke();
            x.fillStyle = "#6b4a3a"; x.fillRect(bx + 86, 474, 18, 26);
            x.fillStyle = "#8a8f99"; x.fillRect(bx + 205, 380, 3, 120); x.fillStyle = "#e5484d"; x.fillRect(bx + 208, 382, 22, 14);
          });
          wrap(tw, 300, function (bx) { house(bx, 70, 60, "#f2e3b8", "#c96a4e", 2); });
          wrap(tw, 420, function (bx) { house(bx, 110, 74, "#bcd6e6", "#5d7f9a", 3); });
          wrap(tw, 600, function (bx) { house(bx, 80, 52, "#e9c9d6", "#a0566e", 2); });
          // round trees in between
          [[260, 476, 20], [395, 470, 24], [560, 474, 22], [700, 468, 26], [760, 478, 18]].forEach(function (t) {
            wrap(tw, t[0], function (tx) {
              x.fillStyle = "#7a5236"; x.fillRect(tx - 3, t[1], 6, 500 - t[1] + 2);
              x.fillStyle = "#4fa64a"; blob(x, [[tx, t[1] - t[2] * 0.6, t[2]]]);
              x.fillStyle = "#6cc160"; blob(x, [[tx - t[2] * 0.3, t[1] - t[2] * 0.85, t[2] * 0.55]]);
            });
          });
          x.fillStyle = "#7cc46a"; x.fillRect(0, 500, tw, 100);
        }),
        layer(600, 0.55, function (x, tw) {
          // a hedge with a little fence in front of it
          for (var hx = 0; hx < tw; hx += 30) {
            x.fillStyle = "#3f8f3c"; blob(x, [[hx + 15, 522, 22]]);
            x.fillStyle = "#58a94f"; blob(x, [[hx + 10, 516, 12]]);
          }
          x.fillStyle = "#3f8f3c"; x.fillRect(0, 522, tw, 30);
          x.fillStyle = "#f1e6cf";
          for (hx = 6; hx < tw; hx += 24) { x.fillRect(hx, 518, 5, 26); x.beginPath(); x.moveTo(hx - 1, 518); x.lineTo(hx + 2.5, 512); x.lineTo(hx + 6, 518); x.fill(); }
          x.fillRect(0, 524, tw, 3); x.fillRect(0, 534, tw, 3);
        }),
      ];
      return bgLayers;
    }
    /** A pipe pair: a pipe from the top and one from the ground, a wider cap at each end facing the gap. Drawn inside the hit box. */
    function pencilPair(p) {
      pipe(p.x, p.top, true);
      pipe(p.x, p.bot, false);
    }
    function pipeFill(x0, w, dark, mid, light) {
      var gr = ctx.createLinearGradient(x0, 0, x0 + w, 0);
      gr.addColorStop(0, dark); gr.addColorStop(0.12, mid); gr.addColorStop(0.3, light); gr.addColorStop(0.42, mid); gr.addColorStop(0.85, mid); gr.addColorStop(1, dark);
      return gr;
    }
    function pipe(x, edge, fromTop) {
      var w = PENCIL_W, capH = 30, far = fromTop ? -30 : FGROUND + 10, capY = fromTop ? edge - capH : edge, bodyY0 = fromTop ? far : edge + capH, bodyY1 = fromTop ? edge - capH : far;
      ctx.lineWidth = 3; ctx.strokeStyle = "#1f4d1a";
      // body, a bit narrower than the cap
      ctx.fillStyle = pipeFill(x + 5, w - 10, "#3b8a2a", "#5fbf3a", "#c6f08a");
      ctx.fillRect(x + 5, bodyY0, w - 10, bodyY1 - bodyY0); ctx.strokeRect(x + 5, bodyY0, w - 10, bodyY1 - bodyY0);
      // a soft shadow under the cap
      ctx.fillStyle = "rgba(20,60,15,.35)"; ctx.fillRect(x + 6, fromTop ? capY - 6 : capY + capH, w - 12, 6);
      // the cap with a rounded rim
      ctx.fillStyle = pipeFill(x, w, "#3b8a2a", "#68c83f", "#d4f79b");
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, capY, w, capH, 5) : ctx.rect(x, capY, w, capH); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x + 8, capY + 4, 6, capH - 8);
      ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(x + 2, fromTop ? capY + capH - 6 : capY + 2, w - 4, 4);
    }
    /** The owl: round, two big eyes, a flapping wing, tilts with its speed. */
    function owl(now) {
      var tilt = g.started ? (g.vy < 0 ? Math.max(-0.5, g.vy * 0.0012) : Math.min(1.4, g.vy * 0.0028)) : 0, up = g.dead ? 0 : Math.floor(now / (g.vy < 0 ? 70 : 140)) % 2;
      ctx.save(); ctx.translate(FX, g.y); ctx.rotate(tilt);
      ctx.fillStyle = "#8a5a32"; ctx.beginPath(); ctx.ellipse(0, 0, 19, 17, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#e8cfa4"; ctx.beginPath(); ctx.ellipse(3, 6, 11, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#8a5a32"; ctx.beginPath(); ctx.moveTo(-6, -15); ctx.lineTo(-2, -24); ctx.lineTo(2, -15); ctx.fill(); ctx.beginPath(); ctx.moveTo(6, -15); ctx.lineTo(11, -23); ctx.lineTo(13, -13); ctx.fill();
      [[-1, -4], [10, -4]].forEach(function (e) {
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(e[0], e[1], 6.5, 0, 7); ctx.fill();
        ctx.fillStyle = g.dead ? "#fff" : "#1d2230"; ctx.beginPath(); ctx.arc(e[0] + 1.5, e[1], 3.2, 0, 7); ctx.fill();
        if (g.dead) { ctx.strokeStyle = "#1d2230"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(e[0] - 3, e[1] - 3); ctx.lineTo(e[0] + 3, e[1] + 3); ctx.moveTo(e[0] + 3, e[1] - 3); ctx.lineTo(e[0] - 3, e[1] + 3); ctx.stroke(); }
      });
      ctx.fillStyle = "#f2a516"; ctx.beginPath(); ctx.moveTo(3, 1); ctx.lineTo(9, 1); ctx.lineTo(6, 8); ctx.fill();
      ctx.fillStyle = "#6b4325"; ctx.beginPath(); ctx.ellipse(-12, up ? -6 : 6, 10, 6, up ? -0.6 : 0.5, 0, 7); ctx.fill();
      ctx.restore();
    }
    api.onDispose(function () { alive = false; offKeys(); });
    requestAnimationFrame(frame);
  }

  /* ====================================================================== */
  /* Oversteek: hop forward across roads, rivers and rails. Own idea of the  */
  /* genre: a hedgehog in a blocky 2.5D look, the edge behind you creeps.    */
  /* ====================================================================== */
  var OCOLS = 9, OHOP = 0.16;

  /** Zones one after another, their own random generator: the country (a bit of everything), river land (mostly water) and
      the city (short: wide roads, rails, pavement, no rivers). The first stretch is always the country, the city never twice in a row. */
  function osZone(g, r) {
    var Z = g.zones, Rz = g.zr;
    while (Z[Z.length - 1].end <= r) {
      var last = Z[Z.length - 1], p = Rz(), kind;
      if (last.kind === "city") kind = p < 0.65 ? "country" : "river";
      else if (last.kind === "river") kind = p < 0.55 ? "country" : "city";
      else kind = p < 0.5 ? "city" : "river";
      var len = kind === "city" ? 14 + Math.floor(Rz() * 9) : kind === "river" ? 12 + Math.floor(Rz() * 10) : 20 + Math.floor(Rz() * 16);
      Z.push({ kind: kind, start: last.end, end: last.end + len });
    }
    for (var i = Z.length - 1; i > 0 && Z[i].start > r; i--);
    return Z[i];
  }
  /** The lane at row r (0 = start). Generated once per row from the game's own random generator. */
  function osLane(g, r) {
    if (g.lanes[r]) return g.lanes[r];
    var R = g.r, lane;
    if (r < 5) lane = { kind: "grass", block: r === 0 ? [0, 8] : [] };
    else {
      if (r === 5) g.plan = ["road", "road", "grass"];
      var zone = osZone(g, r), city = zone.kind === "city";
      // a new zone starts fresh: no river spilling into the city
      if (g.planZone !== zone.start) { g.plan = []; g.planZone = zone.start; }
      if (zone.kind === "river" && !g.plan.length) {
        pick = R();
        if (pick < 0.72) { n = 2 + Math.floor(R() * 3); for (i = 0; i < n; i++) g.plan.push("water"); }
        else if (pick < 0.88) { n = 1 + Math.floor(R() * 2); for (i = 0; i < n; i++) g.plan.push("road"); }
        else g.plan.push("rail");
        g.plan.push("grass");
      }
      if (city && !g.plan.length) {
        var pick = R(), n;
        if (pick < 0.72) { n = 2 + Math.floor(R() * Math.min(4, 2 + r / 60)); for (var i = 0; i < n; i++) g.plan.push("road"); }
        else { g.plan.push("rail"); if (R() < 0.5) g.plan.push("road", "road"); }
        // pavement two rows deep, so the buildings along it can be big
        g.plan.push("grass", "grass");
      }
      if (!g.plan.length) {
        pick = R();
        if (pick < 0.42) { n = 1 + Math.floor(R() * Math.min(5, 1 + r / 25)); for (var i = 0; i < n; i++) g.plan.push("road"); }
        else if (pick < 0.68) { n = 1 + Math.floor(R() * 3); for (i = 0; i < n; i++) g.plan.push("water"); }
        else if (pick < 0.8) g.plan.push("rail");
        g.plan.push("grass");
        if (R() < 0.5) g.plan.push("grass");
      }
      var kind = g.plan.shift(), dir = R() < 0.5 ? -1 : 1, speedUp = Math.min(1.8, 1 + r / 150);
      if (kind === "grass") {
        var block = [];
        for (var c = 0; c < OCOLS; c++) if (c !== g.path && R() < (city ? 0.05 : 0.22)) block.push(c);
        lane = { kind: "grass", block: block };
      } else if (kind === "road") {
        var big = R() < 0.25, len = big ? 1.8 : 1.4, sp = (big ? 1.4 : 1.8 + R() * 2.2) * speedUp, cars = [], gap = len + 2 + Math.floor(R() * 3);
        for (var x = R() * gap; x < OCOLS + 12; x += len + gap + Math.floor(R() * 3)) cars.push({ x: x - 6, len: len, hue: Math.floor(R() * 6) });
        lane = { kind: "road", dir: dir, speed: sp, cars: cars, span: OCOLS + 12 };
      } else if (kind === "water") {
        if (R() < 0.3) {
          // lily pads that do not move: at least the column you can reach from the last row
          var pads = [];
          for (c = 0; c < OCOLS; c++) if (c === g.path || R() < 0.35) pads.push(c);
          lane = { kind: "pads", pads: pads };
        } else {
          var logs = [], ll, lx = R() * 2;
          while (lx < OCOLS + 12) { ll = 2 + Math.floor(R() * 3); logs.push({ x: lx - 6, len: ll }); lx += ll + 1.5 + R() * 2; }
          lane = { kind: "logs", dir: dir, speed: (0.9 + R() * 1.1) * Math.min(1.5, speedUp), logs: logs, span: OCOLS + 12 };
        }
      } else lane = { kind: "rail", wait: 2 + R() * 5, train: null };
      if (lane.kind === "pads") g.path = lane.pads[Math.floor(R() * lane.pads.length)];
      lane.city = city;
    }
    return (g.lanes[r] = lane);
  }
  function osNew(seed) {
    var g = { zones: null, planZone: 0, x: 4, row: 0, fx: 4, frow: 0, hop: 0, bump: 0, face: "up", best: 0, cam: -2.5, over: false, why: "", death: "", t: 0, lanes: {}, plan: [], path: 4, r: rng(seed || Date.now()) };
    g.zr = rng(((seed || Date.now()) * 7 + 3) >>> 0);
    g.zones = [{ kind: "country", start: 0, end: 30 + Math.floor(g.zr() * 15) }];
    for (var r = 0; r < 30; r++) osLane(g, r);
    return g;
  }
  function osBlocked(g, col, row) {
    if (col < 0 || col >= OCOLS || row < 0) return true;
    var L = osLane(g, row);
    return L.kind === "grass" && L.block.indexOf(col) >= 0;
  }
  /** dir: "up" | "down" | "left" | "right". Returns true when the hop happened; a tree or the edge only gives a little bump. */
  function osMove(g, dir) {
    if (g.over) return false;
    // no input queue: a new move lands the running hop at once (and checks where you landed, so you cannot skip a river)
    if (g.hop > 0) { g.hop = 0; osCheck(g, 0); if (g.over) return false; }
    g.face = dir;
    // sideways on a log goes from the stud you are registered on (not from where you happen to stand), one stud over:
    // past the end of the log that is the water
    var onLog = g.ride && osLane(g, g.row).kind === "logs" && (dir === "left" || dir === "right");
    var col = onLog ? g.ride.x + g.stud : Math.round(g.x), row = g.row;
    if (dir === "up") row++; else if (dir === "down") row--; else if (dir === "left") col--; else if (dir === "right") col++;
    if (osBlocked(g, Math.round(col), row)) { g.bump = OHOP; return false; }
    g.fx = g.x; g.frow = g.row; g.x = col; g.row = row; g.hop = OHOP; g.bump = 0; g.ride = null;
    if (row > g.best) g.best = row;
    for (var r = row; r < row + 30; r++) osLane(g, r);
    return true;
  }
  // lanes run 6 cells past each side of the field, so things wrap round out of sight (also in the wide 3D view)
  function wrapX(x, span) { return ((x + 6) % span + span) % span - 6; }
  function osStep(g, dt) {
    if (g.over) return;
    g.t += dt;
    if (g.bump > 0) g.bump = Math.max(0, g.bump - dt);
    if (g.hop > 0) g.hop = Math.max(0, g.hop - dt);
    for (var r = Math.max(0, g.row - 8); r < g.row + 20; r++) {
      var L = osLane(g, r);
      if (L.kind === "road") L.cars.forEach(function (c) { c.x = wrapX(c.x + L.dir * L.speed * dt, L.span); });
      else if (L.kind === "logs") L.logs.forEach(function (l) { l.x = wrapX(l.x + L.dir * L.speed * dt, L.span); });
      else if (L.kind === "rail") {
        if (L.train) { L.train.x += L.train.dir * 22 * dt; if (Math.abs(L.train.x) > 40) { L.train = null; L.wait = 3 + g.r() * 6; } }
        else { L.wait -= dt; if (L.wait <= 0) { var d = g.r() < 0.5 ? -1 : 1; L.train = { dir: d, x: d > 0 ? -30 : OCOLS + 18 }; } }
      }
    }
    // the edge behind creeps forward, faster the further you are
    var creep = 0.45 + Math.min(0.6, g.best / 300);
    g.cam = Math.max(g.cam + creep * dt, g.row - 4.5);
    if (g.hop > 0) return;
    osCheck(g, dt);
  }
  /** What happens on the square you stand on: carried by a log, sunk, run over, or caught by the edge. */
  function osCheck(g, dt) {
    var me = osLane(g, g.row), x = g.x;
    if (me.kind === "logs") {
      var log = null;
      me.logs.forEach(function (l) { if (!log && x + 0.5 > l.x - 0.3 && x + 0.5 < l.x + l.len + 0.3) log = l; });
      if (g.ride && me.logs.indexOf(g.ride) >= 0) log = g.ride;
      if (!log) return osDie(g, "Plons!", "water");
      if (g.ride !== log) {
        // just landed: you stay where you landed (no snap), you are only registered on a stud of the log
        g.ride = log; g.off = x - log.x; g.stud = osStud(g.off, log.len);
      }
      // the log already moved this step: it carries you along at the same spot
      g.x = log.x + g.off;
      if (g.x < -0.45 || g.x > OCOLS - 0.55) return osDie(g, "Meegesleurd!", "water");
    } else if (me.kind === "pads") {
      if (me.pads.indexOf(Math.round(x)) < 0) return osDie(g, "Plons!", "water");
    } else if (me.kind === "road") {
      if (me.cars.some(function (c) { return x + 0.8 > c.x && x + 0.2 < c.x + c.len; })) return osDie(g, "Aangereden!", "flat");
    } else if (me.kind === "rail" && me.train) {
      if (x + 0.8 > me.train.x && x + 0.2 < me.train.x + 12) return osDie(g, "De trein!", "train");
    }
    if (g.row < g.cam - 0.6) osDie(g, "Te traag!", "slow");
  }
  /** The stud (cell) of a log you count as standing on, for offset off from its start. Right between two studs you get the
      safer one: the one with more log on its outer side, so a step that way does not drop you in the water. */
  function osStud(off, len) {
    var k0 = Math.floor(off), f = off - k0, k;
    if (f < 0.4) k = k0;
    else if (f > 0.6) k = k0 + 1;
    else k = Math.min(k0, len - 1 - k0) > Math.min(k0 + 1, len - 2 - k0) ? k0 : k0 + 1;
    return Math.max(0, Math.min(len - 1, k));
  }
  function osDie(g, why, kind) { g.over = true; g.why = why; g.death = kind; }

  function oversteek(stage, side, api) {
    if (side) side.hidden = true;
    var g = osNew(), alive = true, last = 0, splash = [], touch = null, overAt = 0, vb = null, landT = 0, wasHop = false, shake = 0, deadT = 0, reportIn = -1, dead = false;
    var sh = shell(stage, api, {
      id: "oversteek", title: "Oversteek", perCoin: 10, sound: true, sub: "Hup over wegen, rivieren en sporen. Blijf niet staan: de rand achter je kruipt mee.",
      stats: ["Score"],
      keys: [[["↑", "W", "Spatie"], "vooruit (of tik)"], [["←", "→", "↓"], "opzij en terug (of veeg)"], [["P"], "pauze"]],
      onStart: function () { g = osNew(); splash = []; vb = null; shake = 0; deadT = 0; reportIn = -1; landT = 0; wasHop = false; dead = false; },
      pads: [["left", "Links", function () { act("left"); }], ["up", "Vooruit", function () { act("up"); }], ["down", "Terug", function () { act("down"); }], ["right", "Rechts", function () { act("right"); }]],
    });
    function act(d) {
      if (sh.state() !== "run" || g.over) return;
      if (osMove(g, d)) tone(330, 0.07, "square", 0.03, 520);
      else if (g.bump > 0) tone(110, 0.08, "triangle", 0.06, 80);
    }
    var cv = sh.canvas, ctx = cv.getContext("2d");
    var MAP = { ArrowUp: "up", w: "up", W: "up", " ": "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
    var offKeys = keys(sh.root, function (k, down, e) {
      if (MAP[k]) {
        if (!down) return true;
        if (sh.state() === "pause") { sh.pause(false); return true; }
        if (sh.state() !== "run") { if (!e.repeat && MAP[k] === "up" && performance.now() - overAt > 600) sh.start(); return true; }
        if (!e.repeat) act(MAP[k]);
        return true;
      }
      if (down && (k === "p" || k === "P")) { sh.pause(sh.state() === "run"); return true; }
      return false;
    });
    // tap = forward, swipe = that way
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); touch = [e.clientX, e.clientY]; });
    cv.addEventListener("pointerup", function (e) {
      if (!touch) return;
      var dx = e.clientX - touch[0], dy = e.clientY - touch[1];
      touch = null;
      if (Math.hypot(dx, dy) < 18) act("up");
      else act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy < 0 ? "up" : "down"));
    });

    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        // also when a tap during a hop ended the game (osMove checks the landing): the death must still be played and reported
        if (!g.over || !dead) {
          var steps = Math.ceil(dt / 0.01);
          for (var i = 0; i < steps && !g.over; i++) osStep(g, dt / steps);
          if (wasHop && g.hop <= 0 && !g.over) landT = 0.1;
          for (var br = g.row - 2; br < g.row + 6; br++) {
            var BL = br >= 0 && osLane(g, br);
            if (!BL || BL.kind !== "rail") continue;
            if (!BL.train && BL.wait < 2 && !BL.bell) { BL.bell = true; for (var q = 0; q < 4; q++) tone(1480, 0.12, "triangle", 0.04, 0, q * 0.4); }
            if (BL.train && BL.bell) { BL.bell = false; noise(1.2, 0.1, 220); tone(330, 0.5, "sawtooth", 0.03, 0, 0.1); }
          }
          wasHop = g.hop > 0;
          sh.setStat(0, g.best);
          if (g.over) {
            dead = true; deadT = 0; reportIn = 0.75; shake = reduced ? 0 : 0.25;
            if (g.death === "water") { noise(0.5, 0.16, 900); tone(500, 0.3, "sine", 0.04, 150, 0.05); }
            else if (g.death === "slow") tone(300, 0.5, "sawtooth", 0.04, 90);
            else { noise(0.3, 0.2, 400); tone(160, 0.25, "square", 0.05, 50); }
            if (g.death === "water" && !reduced) for (var s = 0; s < 16; s++) splash.push({ x: g.x + 0.5, y: g.row + 0.5, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3, life: 0.8 });
          }
        } else if (reportIn > 0) {
          // let the fall be seen before the card comes
          reportIn -= dt;
          if (reportIn <= 0) { overAt = performance.now(); sh.over(g.best, g.why); }
        }
      }
      deadT += dt; landT = Math.max(0, landT - dt); shake = Math.max(0, shake - dt);
      splash = splash.filter(function (p) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 9 * dt; return p.life > 0; });
      draw(now, dt);
    }

    // colours: [top, front]
    var CARS = [["#ef5350", "#b83a38"], ["#42a5f5", "#2f78b5"], ["#ffca28", "#c99a17"], ["#26c281", "#1b8c5d"], ["#ab6ff0", "#7b4cb3"], ["#ff8a3d", "#c7652a"]];
    function hash(a, b) { var v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); }
    /** A block: footprint x..x+w, y..y+d on the ground, lifted z, h high. Top face shifted up by its height, front face below it. */
    function box(x, y, w, d, z, hh, top, front) {
      ctx.fillStyle = front; ctx.fillRect(x, y + d - z - hh, w, hh);
      ctx.fillStyle = top; ctx.fillRect(x, y - z - hh, w, d);
    }
    function shadow(x, y, w, d) { ctx.fillStyle = "rgba(20,30,20,.2)"; ctx.fillRect(x + w * 0.12, y + d * 0.18, w, d); }

    function draw(now, dt) {
      var fit = fitCanvas(cv), W = fit.w, H = fit.h, cs = Math.min(W / OCOLS, H / 10), rows = H / cs, PW = OCOLS * cs, ox = Math.round((W - PW) / 2);
      var target = Math.max(g.cam, g.row - rows * 0.33) - 0.4;
      vb = vb === null ? target : vb + (target - vb) * Math.min(1, dt * 6);
      function sy(row) { return H - (row - vb) * cs; }
      var shx = shake > 0 ? (Math.random() - 0.5) * cs * 0.16 : 0, shy = shake > 0 ? (Math.random() - 0.5) * cs * 0.16 : 0;
      ctx.setTransform(1, 0, 0, 1, shx, shy);
      ctx.fillStyle = "#86c867"; ctx.fillRect(-30, -30, W + 60, H + 60);
      var r0 = Math.max(0, Math.floor(vb) - 1), r1 = Math.ceil(vb + rows) + 2, r;
      for (r = r1; r >= r0; r--) ground(osLane(g, r), r, sy(r) - cs, cs, W, now);
      // grass lies higher than road, water and rails: its edge shows
      for (r = r1; r >= r0; r--) {
        var L = osLane(g, r), below = r > 0 ? osLane(g, r - 1) : L;
        if (L.kind === "grass" && below.kind !== "grass") { ctx.fillStyle = "#5f9e48"; ctx.fillRect(-30, sy(r), W + 60, cs * 0.14); }
      }
      // the hedgehog's place: mid-hop it moves 75% of the way in the first half (a snappy hop), lifted in an arc
      var p = g.hop > 0 ? 1 - g.hop / OHOP : 1, e = p < 0.5 ? p * 1.5 : 0.75 + (p - 0.5) * 0.5;
      var hx = g.hop > 0 ? g.fx + (g.x - g.fx) * e : g.x, hr = g.hop > 0 ? g.frow + (g.row - g.frow) * e : g.row, hogRow = Math.round(hr);
      for (r = r1; r >= r0; r--) {
        things(osLane(g, r), r, sy(r) - cs, cs, ox, PW, now);
        if (r === hogRow) drawHog(ox + hx * cs, sy(hr) - cs, cs, p);
      }
      splash.forEach(function (s) { ctx.globalAlpha = Math.min(1, s.life * 1.5); ctx.fillStyle = "#eaf7ff"; var q = cs * 0.09; ctx.fillRect(ox + s.x * cs - q / 2, sy(s.y) - cs * 0.4 - q / 2, q, q); });
      ctx.globalAlpha = 1;
      // outside the nine play columns: darker
      ctx.fillStyle = "rgba(10,25,45,.3)"; ctx.fillRect(-30, -30, ox + 30, H + 60); ctx.fillRect(ox + PW, -30, W - ox - PW + 30, H + 60);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // the creeping edge: a dark band at the bottom
      var edge = sy(g.cam - 0.6);
      if (edge < H + cs) { var gr = ctx.createLinearGradient(0, edge - cs * 1.5, 0, edge + cs * 0.5); gr.addColorStop(0, "rgba(20,24,40,0)"); gr.addColorStop(1, "rgba(20,24,40,.6)"); ctx.fillStyle = gr; ctx.fillRect(0, edge - cs * 1.5, W, H - edge + cs * 1.5); }
      if (sh.state() === "run") {
        ctx.font = "900 " + Math.round(cs * 0.75) + "px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.lineWidth = Math.max(4, cs * 0.08); ctx.lineJoin = "round"; ctx.strokeStyle = "#20324a";
        ctx.strokeText(String(g.best), ox + cs * 0.3, cs * 0.9); ctx.fillStyle = "#fff"; ctx.fillText(String(g.best), ox + cs * 0.3, cs * 0.9);
      }
    }
    function ground(L, r, y, cs, W, now) {
      var x;
      if (L.kind === "grass") {
        ctx.fillStyle = r % 2 ? "#8fd16f" : "#86c867"; ctx.fillRect(-30, y, W + 60, cs + 1);
        ctx.fillStyle = "rgba(60,120,40,.25)";
        for (x = 0; x < 12; x++) if (hash(r, x) < 0.35) ctx.fillRect(((hash(x, r) * W) | 0), y + cs * (0.2 + hash(r + 1, x) * 0.6), cs * 0.08, cs * 0.06);
      } else if (L.kind === "road") {
        ctx.fillStyle = "#585e6b"; ctx.fillRect(-30, y, W + 60, cs + 1);
        var up = osLane(g, r + 1);
        if (up.kind === "road") { ctx.fillStyle = "rgba(255,255,255,.6)"; for (x = cs * 0.2; x < W; x += cs) ctx.fillRect(x, y - cs * 0.025, cs * 0.5, cs * 0.05); }
      } else if (L.kind === "logs" || L.kind === "pads") {
        ctx.fillStyle = "#4aa3e8"; ctx.fillRect(-30, y, W + 60, cs + 1);
        ctx.fillStyle = "rgba(255,255,255,.28)";
        for (x = 0; x < 8; x++) { var wx = ((x * cs * 1.9 + now * 0.025 * (r % 2 ? 1 : -1)) % (W + cs) + W + cs) % (W + cs) - cs; ctx.fillRect(wx, y + cs * (0.25 + (x % 3) * 0.22), cs * 0.35, cs * 0.04); }
      } else {
        ctx.fillStyle = "#a39686"; ctx.fillRect(-30, y, W + 60, cs + 1);
        ctx.fillStyle = "#6e5642";
        for (x = 0; x < W; x += cs * 0.5) ctx.fillRect(x, y + cs * 0.14, cs * 0.18, cs * 0.72);
        ctx.fillStyle = "#cfd5de"; ctx.fillRect(-30, y + cs * 0.28, W + 60, cs * 0.07); ctx.fillRect(-30, y + cs * 0.62, W + 60, cs * 0.07);
        ctx.fillStyle = "#8b929c"; ctx.fillRect(-30, y + cs * 0.35, W + 60, cs * 0.025); ctx.fillRect(-30, y + cs * 0.69, W + 60, cs * 0.025);
      }
    }
    function tree(x, y, cs, tall) {
      shadow(x + cs * 0.15, y + cs * 0.2, cs * 0.72, cs * 0.62);
      box(x + cs * 0.4, y + cs * 0.42, cs * 0.2, cs * 0.2, 0, cs * 0.28, "#8a5a33", "#6b4426");
      box(x + cs * 0.14, y + cs * 0.18, cs * 0.72, cs * 0.62, cs * 0.28, cs * (tall ? 0.7 : 0.45), "#62c552", "#3f9a3a");
      if (tall) box(x + cs * 0.26, y + cs * 0.3, cs * 0.48, cs * 0.4, cs * 0.98, cs * 0.22, "#7fd96c", "#4fae45");
    }
    function rock(x, y, cs) {
      shadow(x + cs * 0.16, y + cs * 0.3, cs * 0.68, cs * 0.5);
      box(x + cs * 0.16, y + cs * 0.3, cs * 0.68, cs * 0.5, 0, cs * 0.26, "#c6ccd4", "#949ca8");
      ctx.fillStyle = "#dde2e8"; ctx.fillRect(x + cs * 0.24, y + cs * 0.08, cs * 0.26, cs * 0.12);
    }
    function things(L, r, y, cs, ox, PW, now) {
      var c;
      if (L.kind === "grass") {
        // trees past the edges of the field, then the obstacles on it
        for (c = -5; c < OCOLS + 5; c++) if ((c < 0 || c >= OCOLS) && hash(r, c) < 0.6) tree(ox + c * cs, y, cs, hash(c, r) < 0.5);
        L.block.forEach(function (c) { if ((c + r) % 3 === 0) rock(ox + c * cs, y, cs); else tree(ox + c * cs, y, cs, (c * 7 + r) % 2 === 0); });
      } else if (L.kind === "road") L.cars.forEach(function (car) { vehicle(car, L, y, cs, ox); });
      else if (L.kind === "logs") L.logs.forEach(function (l) {
        var x = ox + l.x * cs + cs * 0.04, w = l.len * cs - cs * 0.08, bob = Math.sin(now / 300 + l.len) * cs * 0.015;
        box(x, y + cs * 0.2 + bob, w, cs * 0.6, -cs * 0.02, cs * 0.16, "#a8743f", "#7a4f27");
        ctx.fillStyle = "#c48d55"; ctx.fillRect(x + cs * 0.1, y + cs * 0.22 + bob, w - cs * 0.2, cs * 0.06);
        ctx.fillStyle = "#e0b47a"; ctx.fillRect(x, y + cs * 0.66 + bob, cs * 0.1, cs * 0.16); ctx.fillRect(x + w - cs * 0.1, y + cs * 0.66 + bob, cs * 0.1, cs * 0.16);
      });
      else if (L.kind === "pads") L.pads.forEach(function (c) {
        var cx = ox + c * cs + cs / 2, cy = y + cs * 0.52;
        ctx.fillStyle = "#2f8a3e"; ctx.beginPath(); ctx.ellipse(cx, cy + cs * 0.05, cs * 0.38, cs * 0.3, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#4cbf5c"; ctx.beginPath(); ctx.ellipse(cx, cy, cs * 0.38, cs * 0.3, 0, 0.35, Math.PI * 2 - 0.15); ctx.lineTo(cx, cy); ctx.fill();
      });
      else if (L.kind === "rail") {
        var warn = L.train || L.wait < 2, on = Math.floor(now / 200) % 2, sx = ox + PW + cs * 0.2;
        box(sx, y + cs * 0.55, cs * 0.12, cs * 0.12, 0, cs * 0.85, "#3a3f49", "#2a2e36");
        box(sx - cs * 0.16, y + cs * 0.5, cs * 0.44, cs * 0.12, cs * 0.6, cs * 0.2, "#2a2e36", "#1c1f25");
        [0, 1].forEach(function (k) { ctx.fillStyle = warn && (on === k) ? "#ff3b3b" : "#5b2323"; ctx.beginPath(); ctx.arc(sx - cs * 0.06 + k * cs * 0.24, y + cs * 0.5, cs * 0.075, 0, 7); ctx.fill(); });
        if (L.train) {
          var tx = ox + L.train.x * cs;
          for (var k = 0; k < 4; k++) {
            var bx = tx + k * cs * 3, lead = k === (L.train.dir > 0 ? 3 : 0);
            shadow(bx, y + cs * 0.14, cs * 2.9, cs * 0.72);
            box(bx, y + cs * 0.14, cs * 2.9, cs * 0.72, cs * 0.04, cs * 0.7, lead ? "#e9edf3" : "#f4f6f9", lead ? "#2b59c3" : "#3f74e0");
            ctx.fillStyle = "rgba(220,235,255,.85)";
            for (var wdw = 0; wdw < 3; wdw++) ctx.fillRect(bx + cs * (0.3 + wdw * 0.85), y + cs * 0.86 - cs * 0.04 - cs * 0.55, cs * 0.5, cs * 0.24);
          }
        }
      }
    }
    function vehicle(c, L, y, cs, ox) {
      var x = ox + c.x * cs + cs * 0.05, w = c.len * cs - cs * 0.1, col = CARS[c.hue], dir = L.dir, gy = y + cs * 0.18, d = cs * 0.64;
      shadow(x, gy, w, d);
      // wheels peek out under the body
      ctx.fillStyle = "#1d2129"; ctx.fillRect(x + cs * 0.1, gy + d - cs * 0.1, cs * 0.2, cs * 0.12); ctx.fillRect(x + w - cs * 0.3, gy + d - cs * 0.1, cs * 0.2, cs * 0.12);
      if (c.len === 3) {
        var cabW = cs * 0.78, cabX = dir > 0 ? x + w - cabW : x, boxX = dir > 0 ? x : x + cabW + cs * 0.05;
        box(boxX, gy - cs * 0.02, w - cabW - cs * 0.05, d + cs * 0.04, cs * 0.06, cs * 0.6, "#f1f2f5", "#c9ccd4");
        box(cabX, gy, cabW, d, cs * 0.06, cs * 0.42, col[0], col[1]);
        ctx.fillStyle = "rgba(30,45,70,.8)"; ctx.fillRect(dir > 0 ? cabX + cabW - cs * 0.22 : cabX + cs * 0.06, gy - cs * 0.48 + cs * 0.08, cs * 0.16, d - cs * 0.16);
      } else {
        box(x, gy, w, d, cs * 0.06, cs * 0.24, col[0], col[1]);
        var cw = w * 0.5, cx = x + (dir > 0 ? w * 0.18 : w * 0.32);
        box(cx, gy + cs * 0.08, cw, d - cs * 0.16, cs * 0.3, cs * 0.18, "#eef2f8", "rgba(40,60,90,.85)");
        ctx.fillStyle = "rgba(40,60,90,.85)"; ctx.fillRect(dir > 0 ? cx + cw - cs * 0.12 : cx, gy + cs * 0.08 - cs * 0.48, cs * 0.12, d - cs * 0.16);
      }
      ctx.fillStyle = "#fff2a8"; var hx = dir > 0 ? x + w - cs * 0.08 : x;
      ctx.fillRect(hx, gy + d - cs * 0.3, cs * 0.08, cs * 0.08);
    }
    /** The hedgehog as blocks: a spiky brown back, a light face on the side it looks to; squashes and stretches on the hop. */
    function drawHog(px, py, cs, p) {
      var lift = 0, scX = 1, scY = 1, alpha = 1;
      if (g.hop > 0) { var s = Math.sin(p * Math.PI); lift = s * cs * 0.38; scY = 1 + 0.22 * s; scX = 1 - 0.08 * s; }
      else if (g.bump > 0) { lift = Math.sin((1 - g.bump / OHOP) * Math.PI) * cs * 0.14; }
      if (landT > 0 && !g.over) { scY = 0.8; scX = 1.12; }
      if (g.over) {
        var k = Math.min(1, deadT / 0.2);
        if (g.death === "flat") { scY = 1 - 0.85 * k; scX = 1 + 0.6 * k; }
        else if (g.death === "train") { scY = 1 - 0.8 * k; scX = 1 + 0.8 * k; }
        else if (g.death === "water") { lift = -cs * 0.3 * Math.min(1, deadT / 0.5); alpha = Math.max(0, 1 - deadT / 0.6); }
      }
      var w = cs * 0.62 * scX, d = cs * 0.48, hh = cs * 0.4 * scY, x = px + (cs - w) / 2, y = py + cs * 0.3;
      ctx.fillStyle = "rgba(20,30,20,.25)"; ctx.beginPath(); ctx.ellipse(px + cs / 2, py + cs * 0.62, w * 0.5, d * 0.4, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.globalAlpha = alpha;
      var F = "#f0d2a8", FF = "#d9b383";
      if (g.face === "up") box(x + w * 0.25, y - cs * 0.1, w * 0.5, cs * 0.12, lift, hh * 0.6, F, FF);
      if (g.face === "left") box(x - cs * 0.12, y + d * 0.2, cs * 0.14, d * 0.6, lift, hh * 0.65, F, FF);
      if (g.face === "right") box(x + w - cs * 0.02, y + d * 0.2, cs * 0.14, d * 0.6, lift, hh * 0.65, F, FF);
      box(x, y, w, d, lift, hh, "#a0703f", "#6e4528");
      // spikes: little dark peaks over the back
      ctx.fillStyle = "#3b2414";
      for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) {
        var sx = x + w * (0.12 + i * 0.22), syy = y - lift - hh + d * (0.2 + j * 0.3);
        ctx.beginPath(); ctx.moveTo(sx, syy + cs * 0.05); ctx.lineTo(sx + w * 0.08, syy - cs * 0.06); ctx.lineTo(sx + w * 0.16, syy + cs * 0.05); ctx.fill();
      }
      var dead = g.over && g.death !== "slow";
      if (g.face === "down") {
        box(x + w * 0.2, y + d - cs * 0.04, w * 0.6, cs * 0.12, lift, hh * 0.7, F, FF);
        var fy = y + d + cs * 0.08 - lift - hh * 0.7;
        eye(x + w * 0.36, fy + hh * 0.22, cs, dead); eye(x + w * 0.64, fy + hh * 0.22, cs, dead);
        ctx.fillStyle = "#1d2230"; ctx.fillRect(x + w * 0.46, fy + hh * 0.5, w * 0.08, w * 0.08);
      } else if (g.face === "left" || g.face === "right") {
        var lx = g.face === "left" ? x - cs * 0.1 : x + w + cs * 0.06, top = y + d * 0.2 - lift - hh * 0.65;
        eye(g.face === "left" ? x + cs * 0.02 : x + w - cs * 0.02, top + d * 0.2, cs, dead);
        ctx.fillStyle = "#1d2230"; ctx.fillRect(lx - (g.face === "left" ? cs * 0.04 : 0), top + d * 0.3, cs * 0.06, cs * 0.06);
      }
      ctx.restore();
    }
    function eye(x, y, cs, dead) {
      ctx.fillStyle = "#1d2230";
      if (dead) { ctx.fillRect(x - cs * 0.04, y - cs * 0.01, cs * 0.08, cs * 0.02); return; }
      ctx.fillRect(x - cs * 0.025, y - cs * 0.03, cs * 0.05, cs * 0.06);
    }
    api.onDispose(function () { alive = false; offKeys(); });
    requestAnimationFrame(frame);
  }

  window.sscHubGames.fladTest = { newGame: fladNew, step: fladStep, hit: fladHit, speed: fladSpeed, gap: fladGap, GROUND: FGROUND, X: FX, R: FR };
  // for the 3D views in hub-arcade3d.js
  window.sscHubGames.arcadeKit = { shell: shell, keys: keys, fitCanvas: fitCanvas, tone: tone, noise: noise, reduced: reduced, ico: ico };
  window.sscHubGames.oversteekTest = { newGame: osNew, lane: osLane, zone: osZone, move: osMove, step: osStep, check: osCheck, blocked: osBlocked, stud: osStud, COLS: OCOLS, HOP: OHOP };
  window.sscHubGames.dino = dino;
  window.sscHubGames.blocks = blocks;
  window.sscHubGames.sweeper = sweeper;
  window.sscHubGames.fladder = fladder;
  window.sscHubGames.oversteek = oversteek;
})();
