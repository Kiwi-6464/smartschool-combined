/**
 * Smartschool Combined — the 3D view of Oversteek (lazy.js "arcade3d", loaded after "arcade3").
 * The game rules stay in hub-arcade3.js (fladTest / oversteekTest, with their tests); this file only draws them in 3D
 * with three.js (vendor/three.min.js, MIT) and replaces window.sscHubGames.oversteek.
 * Without WebGL the flat canvas views of hub-arcade3.js are used.
 * Cars, trucks and the fox are Kenney models (arcade-models.js, CC0); trees, logs, lily pads, trains and the fallback block hedgehog
 * are our own, built from boxes, cones and cylinders.
 */
(function () {
  "use strict";
  var G = (window.sscHubGames = window.sscHubGames || {});
  if (G.oversteek && G.oversteek.is3d) return;
  var THREE = window.THREE, K = G.arcadeKit, F = G.fladTest, O = G.oversteekTest;
  if (!THREE || !K || !F || !O) return;
  var flat = { oversteek: G.oversteek };

  function webgl() {
    try { var c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; }
  }

  var MATS = {};
  function mat(hex) { return MATS[hex] || (MATS[hex] = new THREE.MeshLambertMaterial({ color: hex, flatShading: true })); }
  var BOX = new THREE.BoxGeometry(1, 1, 1);
  /** A block w x h x d, bottom at y, centred on x and z. */
  function B(w, h, d, col, x, y, z) {
    var m = new THREE.Mesh(BOX, mat(col));
    m.scale.set(w, h, d);
    m.position.set(x || 0, (y || 0) + h / 2, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function M(geo, col, x, y, z) {
    var m = new THREE.Mesh(geo, mat(col));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function group() { var g = new THREE.Group(); for (var i = 0; i < arguments.length; i++) g.add(arguments[i]); return g; }
  function renderer(canvas) {
    var r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    return r;
  }
  /** A layer over the 3D canvas but under the shell's menu card. */
  function layer(area, css, html) {
    var d = document.createElement("div");
    d.style.cssText = "position:absolute;pointer-events:none;" + css;
    if (html) d.innerHTML = html;
    area.insertBefore(d, area.querySelector(".ax-ov"));
    return d;
  }
  var BIG = "font:900 clamp(34px,7vh,64px)/1 system-ui,sans-serif;color:#fff;text-shadow:0 3px 0 #20324a,3px 0 0 #20324a,-3px 0 0 #20324a,0 -3px 0 #20324a,2px 2px 0 #20324a,-2px 2px 0 #20324a,2px -2px 0 #20324a,-2px -2px 0 #20324a;";
  function sun(scene, size) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7fa86a, 0.85));
    var s = new THREE.DirectionalLight(0xffffff, 0.85);
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    var c = s.shadow.camera;
    c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 0.5; c.far = 80;
    s.shadow.bias = -0.0015;
    scene.add(s, s.target);
    return s;
  }
  function hash(a, b) { var v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); }

  /* ====================================================================== */
  /* Oversteek in 3D: an angled camera over blocky lanes. Column c is at     */
  /* world x = c - 4 (centre), row r at world z = -r.                         */
  /* ====================================================================== */
  var CARS = ["#ef5350", "#42a5f5", "#ffca28", "#26c281", "#ab6ff0", "#ff8a3d"];
  var TOP = { grass: 0, road: -0.15, rail: -0.1, logs: -0.06, pads: -0.3 };
  function cx(c) { return c - 4; }

  /* ---- Kenney models (arcade-models.js, CC0): int16 positions in the model box, a palette colour per vertex, triangles */
  var GEO = {}, VCMAT = null;
  function modelGeo(name) {
    if (GEO[name]) return GEO[name];
    var A = window.sscArcadeModels, m = A && A.m[name];
    if (!m) return null;
    function u16(b64) { var bin = atob(b64), a = new Uint16Array(bin.length / 2); for (var i = 0; i < a.length; i++) a[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); return a; }
    var q = u16(m.p), ci = u16(m.c), pos = new Float32Array(m.n * 3), col = new Float32Array(m.n * 3), pal = A.pal.map(function (hx) { return new THREE.Color(hx); });
    for (var i = 0; i < m.n; i++) {
      for (var k = 0; k < 3; k++) pos[i * 3 + k] = m.lo[k] + q[i * 3 + k] / 32767 * (m.hi[k] - m.lo[k]);
      var cc = pal[ci[i]];
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(u16(m.i), 1));
    g.computeVertexNormals();
    g.userData = { lo: m.lo, hi: m.hi };
    return (GEO[name] = g);
  }
  /** A model scaled to fit length (along its own z) and width, bottom at y 0, centred, its front turned to +x (dir 1) or -x (dir -1). */
  var TINTS = {};
  function model(name, length, width, dir, tint) {
    var geo = modelGeo(name);
    if (!geo) return null;
    var lo = geo.userData.lo, hi = geo.userData.hi, s = Math.min(length / (hi[2] - lo[2]), width / (hi[0] - lo[0]));
    var mat = tint ? (TINTS[tint] || (TINTS[tint] = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: tint })))
      : VCMAT || (VCMAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    var m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    m.scale.setScalar(s);
    m.position.set(-(lo[0] + hi[0]) / 2 * s, -lo[1] * s, -(lo[2] + hi[2]) / 2 * s);
    var g = group(m);
    g.rotation.y = dir * Math.PI / 2;
    return g;
  }
  var CAR_MODELS = ["sedan", "taxi", "hatch", "police", "van", "suv"], TRUCK_MODELS = ["truck", "delivery", "garbage"];
  function vehicle3d(len, hue, dir) {
    var g = model(len > 1.6 ? TRUCK_MODELS[hue % 3] : CAR_MODELS[hue % 6], len - 0.08, 0.8, dir);
    if (!g) return carO(len, hue, dir);
    var outer = group(g);
    outer.position.y = 0;
    g.position.y = -0.15;
    return outer;
  }
  /** The player: Kenney's fox (Cube Pets) when the models are there, else the block hedgehog. Faces -z (forward). */
  function playerModel() {
    var fox = model("fox", 1.15, 0.72, 1);
    if (!fox) return hogModel();
    fox.rotation.y = Math.PI;
    var inner = group(fox), g = group(inner);
    g.userData = { inner: inner, eyes: [] };
    return g;
  }
  function hogModel() {
    var inner = new THREE.Group();
    inner.add(B(0.62, 0.42, 0.56, "#a0703f", 0, 0, 0.04), B(0.5, 0.06, 0.46, "#8a5c33", 0, 0.42, 0.06));
    var spike = new THREE.ConeGeometry(0.07, 0.2, 4);
    for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) {
      var s = M(spike, "#3b2414", -0.22 + i * 0.15, 0.5, -0.12 + j * 0.15);
      s.rotation.x = 0.5; inner.add(s);
    }
    for (i = 0; i < 4; i++) { var s2 = M(spike, "#3b2414", -0.22 + i * 0.15, 0.3, 0.33); s2.rotation.x = 1.3; inner.add(s2); }
    // the face looks to -z (forward)
    inner.add(B(0.38, 0.3, 0.16, "#f0d2a8", 0, 0.06, -0.3), B(0.1, 0.1, 0.08, "#1d2230", 0, 0.1, -0.41));
    var eyeL = B(0.06, 0.08, 0.04, "#1d2230", -0.11, 0.22, -0.39), eyeR = B(0.06, 0.08, 0.04, "#1d2230", 0.11, 0.22, -0.39);
    inner.add(eyeL, eyeR, B(0.12, 0.08, 0.12, "#6e4528", -0.2, -0.04, -0.18), B(0.12, 0.08, 0.12, "#6e4528", 0.2, -0.04, -0.18));
    var g = group(inner);
    g.scale.setScalar(1.3);
    g.userData = { inner: inner, eyes: [eyeL, eyeR] };
    return g;
  }
  function treeO(x, tall) {
    var g = group(B(0.24, 0.32, 0.24, "#8a5a33", x, 0, 0), B(0.74, tall ? 0.8 : 0.55, 0.74, "#5cbf4e", x, 0.32, 0));
    if (tall) g.add(B(0.48, 0.3, 0.48, "#76d465", x, 1.12, 0));
    return g;
  }
  /** City Kit props (Kenney, CC0) facing the camera, or the block fallback when the models are missing. */
  var FRONTS = ["cityA", "cityB", "cityC", "cityD", "houseH", "houseK"];
  // soft colours multiplied over the models' own: white, peach, sky, rose, mint, lemon, lilac
  var HUES = ["#ffffff", "#ffd2ad", "#c6dcff", "#ffc4cc", "#cdeec0", "#fff0a0", "#e0cfff"];
  function prop(name, len, wid, x, fallback, tint) {
    var m = model(name, len, wid, 0, tint);
    if (!m) return fallback ? fallback() : null;
    m.position.x = x;
    return m;
  }
  function tree3d(x, tall) { return prop(tall ? "treeL" : "treeS", 0.55, 0.55, x, function () { return treeO(x, tall); }); }
  function rockO(x) { return group(B(0.7, 0.32, 0.6, "#c6ccd4", x, 0, 0), B(0.42, 0.1, 0.34, "#dde2e8", x - 0.06, 0.32, -0.04)); }
  /** Cars and trucks from blocks: body with a lighter hood and trunk, cabin with glass all round, bumpers, wheels with hubs, lights. */
  function carO(len, hue, dir) {
    var g = new THREE.Group(), w = len - 0.15, col = CARS[hue], D = 0.72;
    function wheels(xs) {
      xs.forEach(function (x) {
        [-1, 1].forEach(function (sz) { g.add(B(0.28, 0.28, 0.1, "#1d2129", x, -0.17, sz * (D / 2 + 0.01)), B(0.12, 0.12, 0.02, "#c9ced6", x, -0.09, sz * (D / 2 + 0.065))); });
      });
    }
    function lights(xEnd) {
      [-0.24, 0.24].forEach(function (z) {
        g.add(B(0.04, 0.1, 0.14, "#fff2a8", xEnd * dir, 0.0, z), B(0.04, 0.1, 0.12, "#ff5252", -xEnd * dir, 0.0, z));
      });
    }
    if (len === 3) {
      // truck: a cab with a big windscreen and a grille, a box trailer with a stripe
      var cabX = dir * (w / 2 - 0.45);
      g.add(B(0.9, 0.6, D, col, cabX, -0.08, 0), B(0.9, 0.08, D + 0.02, "#ffffff", cabX, 0.52, 0));
      g.add(B(0.06, 0.28, D - 0.12, "#2c3e5c", cabX + dir * 0.44, 0.2, 0), B(0.5, 0.24, D + 0.02, "#2c3e5c", cabX - dir * 0.1, 0.22, 0));
      g.add(B(0.05, 0.2, D - 0.2, "#9aa3ad", cabX + dir * 0.46, -0.05, 0));
      g.add(B(w - 1, 0.86, D + 0.06, "#f1f2f5", -dir * 0.5, -0.08, 0), B(w - 1.05, 0.1, D + 0.08, col, -dir * 0.5, 0.3, 0), B(w - 1, 0.04, D + 0.06, "#c9ccd4", -dir * 0.5, 0.78, 0));
      wheels([cabX, -dir * 0.2, -dir * (w / 2 - 0.35)]);
      lights(w / 2);
    } else {
      // car: lower body, a lighter strip on the hood, the cabin set back, glass on all four sides, bumpers
      g.add(B(w, 0.3, D, col, 0, -0.08, 0));
      g.add(B(w * 0.55, 0.26, D - 0.08, col, -dir * w * 0.05, 0.22, 0), B(w * 0.5, 0.04, D - 0.14, "#ffffff", -dir * w * 0.05, 0.48, 0));
      g.add(B(w * 0.56, 0.16, D - 0.06, "#2c3e5c", -dir * w * 0.05, 0.27, 0));
      g.add(B(0.08, 0.1, D + 0.02, "#3a3f49", w / 2 + 0.02, -0.08, 0), B(0.08, 0.1, D + 0.02, "#3a3f49", -w / 2 - 0.02, -0.08, 0));
      if (hue === 2) g.add(B(0.26, 0.1, 0.16, "#20232b", -dir * w * 0.05, 0.52, 0), B(0.22, 0.06, 0.12, "#fff3b0", -dir * w * 0.05, 0.62, 0));
      wheels([w / 2 - 0.3, -(w / 2 - 0.3)]);
      lights(w / 2 + 0.03);
    }
    return g;
  }
  function logO(len) {
    var w = len - 0.1;
    return group(B(w, 0.26, 0.7, "#a8743f", 0, -0.32, 0), B(w - 0.25, 0.03, 0.14, "#c48d55", 0, -0.06, -0.14), B(w - 0.5, 0.03, 0.1, "#8b5d30", 0.1, -0.06, 0.16),
      B(0.05, 0.22, 0.6, "#e0b47a", w / 2, -0.3, 0), B(0.05, 0.22, 0.6, "#e0b47a", -w / 2, -0.3, 0));
  }
  var PADG = new THREE.CylinderGeometry(0.38, 0.38, 0.05, 14), FLOWER = new THREE.SphereGeometry(0.07, 8, 6);
  function trainO(dir) {
    var g = new THREE.Group();
    for (var k = 0; k < 4; k++) {
      var lead = k === (dir > 0 ? 3 : 0), x = k * 3 + 1.45;
      g.add(B(2.85, 0.95, 0.82, lead ? "#2b59c3" : "#3f74e0", x, -0.08, 0), B(2.6, 0.24, 0.84, "#dbe9ff", x, 0.4, 0), B(2.9, 0.08, 0.86, "#e9edf3", x, 0.87, 0));
      if (lead) g.add(B(0.1, 0.4, 0.6, "#ffe27a", dir > 0 ? x + 1.45 : x - 1.45, 0.1, 0));
    }
    return g;
  }

  function oversteek3d(stage, side, api) {
    if (!webgl()) return flat.oversteek(stage, side, api);
    if (side) side.hidden = true;
    var g = O.newGame(), alive = true, last = 0, touch = null, overAt = 0, landT = 0, wasHop = false, shake = 0, deadT = 0, reportIn = -1, bits = [], dead = false;
    var sh = K.shell(stage, api, {
      id: "oversteek", title: "Oversteek", logo: "OVERSTEEK", perCoin: 10, sound: true, sub: "Hup over wegen, rivieren en sporen. Blijf niet staan: de rand achter je kruipt mee.",
      stats: ["Score"],
      keys: [[["↑", "W", "Spatie"], "vooruit (of tik)"], [["←", "→", "↓"], "opzij en terug (of veeg)"], [["P"], "pauze"]],
      onStart: function () { clearRows(); g = O.newGame(); vz = null; shake = 0; deadT = 0; reportIn = -1; landT = 0; wasHop = false; dead = false; },
      pads: [["left", "Links", function () { act("left"); }], ["up", "Vooruit", function () { act("up"); }], ["down", "Terug", function () { act("down"); }], ["right", "Rechts", function () { act("right"); }]],
    });
    function act(d) {
      if (sh.state() !== "run" || g.over) return;
      if (O.move(g, d)) K.tone(330, 0.07, "square", 0.03, 520);
      else if (g.bump > 0) K.tone(110, 0.08, "triangle", 0.06, 80);
    }
    var cv = sh.canvas;
    cv.style.background = "#6aa852";
    var R3 = renderer(cv), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-6, 6, 5, -5, 0.1, 100);
    var light = sun(scene, 14);
    var hog = playerModel();
    scene.add(hog);
    var scoreEl = layer(sh.area, "top:12px;left:16px;" + BIG, ""), danger = layer(sh.area, "left:0;right:0;bottom:0;height:35%;opacity:0;background:linear-gradient(rgba(20,24,40,0),rgba(20,24,40,.65));", "");

    var MAP = { ArrowUp: "up", w: "up", W: "up", " ": "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
    var offKeys = K.keys(sh.root, function (k, down, e) {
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
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); touch = [e.clientX, e.clientY]; });
    cv.addEventListener("pointerup", function (e) {
      if (!touch) return;
      var dx = e.clientX - touch[0], dy = e.clientY - touch[1];
      touch = null;
      if (Math.hypot(dx, dy) < 18) act("up");
      else act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy < 0 ? "up" : "down"));
    });

    /* ---- rows: built when they come into view, dropped when they are far behind */
    var rows = {};
    function clearRows() { Object.keys(rows).forEach(function (r) { scene.remove(rows[r].grp); }); rows = {}; }
    function slab(top, field, off, grp) {
      var h = top + 0.6;
      grp.add(B(9, h, 1, field, 0, -0.6, 0), B(17.5, h, 1, off, -13.25, -0.6, 0), B(17.5, h, 1, off, 13.25, -0.6, 0));
    }
    function buildRow(r) {
      var L = O.lane(g, r), grp = new THREE.Group(), row = { grp: grp, L: L, cars: [], logs: [] };
      grp.position.z = -r;
      if (L.kind === "grass" && L.city) {
        slab(0, r % 2 ? "#c9cdd4" : "#c1c5cc", "#a9aeb7", grp);
        grp.add(B(9, 0.04, 0.06, "#e4e7ec", 0, 0, 0.47), B(9, 0.04, 0.06, "#e4e7ec", 0, 0, -0.47));
        // a wall of shops and flats on both sides of the pavement, towers behind them; a pavement two rows deep
        // gets buildings two rows deep (built with its first row, centred between the two)
        var pave = function (k) { var l = O.lane(g, k); return k > 0 && l.city && l.kind === "grass"; };
        if (!pave(r - 1)) {
          var deep = pave(r + 1) ? 1.9 : 0.95, z0 = deep > 1 ? -0.5 : 0;
          [-1, 1].forEach(function (sd) {
            for (var k = 0; k < 3; k++) {
              var front = prop(FRONTS[Math.floor(hash(r + k * 5, sd + 3) * FRONTS.length)], deep, deep, sd * (5.15 + deep / 2 + k * deep * 1.04), null,
                HUES[Math.floor(hash(sd * 3 + k, r + 1) * HUES.length)]);
              if (front) { front.position.z = z0; grp.add(front); }
            }
          });
        }
        L.block.forEach(function (c) { grp.add(prop("planter", 0.6, 0.8, cx(c), function () { return rockO(cx(c)); })); });
      } else if (L.kind === "grass") {
        slab(0, r % 2 ? "#8fd16f" : "#86c867", r % 2 ? "#6aa852" : "#649f4d", grp);
        for (var c = -7; c < 16; c++) if ((c < 0 || c >= 9) && hash(r, c) < 0.55) grp.add(tree3d(cx(c), hash(c, r) < 0.5));
        L.block.forEach(function (c) { grp.add((c + r) % 3 === 0 ? rockO(cx(c)) : tree3d(cx(c), (c * 7 + r) % 2 === 0)); });
        for (c = 0; c < 4; c++) if (hash(r + 3, c) < 0.6) grp.add(B(0.1, 0.06, 0.1, "#b8e08f", cx(Math.floor(hash(c, r + 9) * 9)) + 0.3, 0, hash(r, c + 5) - 0.5));
      } else if (L.kind === "road") {
        slab(TOP.road, "#5a606c", "#4b505a", grp);
        if (O.lane(g, r + 1).kind === "road") for (var x = -12; x < 12; x += 2) grp.add(B(0.9, 0.02, 0.07, "#e9ecf1", x, TOP.road, -0.5));
        L.cars.forEach(function (car) { var m = vehicle3d(car.len, car.hue, L.dir); grp.add(m); row.cars.push(m); });

      } else if (L.kind === "logs" || L.kind === "pads") {
        slab(-0.38, "#4aa3e8", "#3d8bc9", grp);
        if (L.kind === "logs") L.logs.forEach(function (l) { var m = logO(l.len); grp.add(m); row.logs.push(m); });
        else L.pads.forEach(function (c, i) {
          var p = M(PADG, "#4cbf5c", cx(c), -0.33, 0);
          grp.add(p);
          if (hash(r, c) < 0.3) grp.add(M(FLOWER, i % 2 ? "#ffffff" : "#ff9ec4", cx(c) + 0.12, -0.28, -0.1));
        });
      } else {
        slab(TOP.rail, "#a39686", "#8d8274", grp);
        for (x = -12; x < 12; x += 0.6) grp.add(B(0.24, 0.06, 0.82, "#6e5642", x, TOP.rail, 0));
        grp.add(B(24, 0.08, 0.07, "#cfd5de", 0, TOP.rail + 0.04, -0.22), B(24, 0.08, 0.07, "#cfd5de", 0, TOP.rail + 0.04, 0.22));
        grp.add(B(0.1, 1.1, 0.1, "#3a3f49", 4.9, TOP.rail, 0.42), B(0.52, 0.22, 0.12, "#22262d", 4.9, 0.86, 0.42));
        row.lights = [0, 1].map(function (k) {
          var m = new THREE.Mesh(FLOWER, new THREE.MeshBasicMaterial({ color: 0x5b2323 }));
          m.position.set(4.78 + k * 0.24, 0.97, 0.5); grp.add(m); return m;
        });
        row.train = trainO(1); row.train.visible = false; grp.add(row.train);
      }
      scene.add(grp);
      rows[r] = row;
      return row;
    }
    function syncRows(now) {
      var lo = Math.floor(Math.min(g.cam, g.row)) - 5, hi = g.row + 17;
      Object.keys(rows).forEach(function (k) { var r = Number(k); if (r < lo || r > hi) { scene.remove(rows[k].grp); delete rows[k]; } });
      for (var r = lo; r <= hi; r++) {
        var row = rows[r] || buildRow(r), L = row.L;
        if (L.kind === "road") L.cars.forEach(function (c, i) { row.cars[i].position.x = c.x + c.len / 2 - 4.5; });
        else if (L.kind === "logs") L.logs.forEach(function (l, i) { row.logs[i].position.x = l.x + l.len / 2 - 4.5; row.logs[i].position.y = Math.sin(now / 320 + i * 1.7) * 0.025; });
        else if (L.kind === "rail") {
          var warn = L.train || L.wait < 2, on = Math.floor(now / 200) % 2;
          row.lights.forEach(function (m, k) { m.material.color.setHex(warn && on === k ? 0xff3b3b : 0x5b2323); });
          row.train.visible = !!L.train;
          if (L.train) {
            if (row.trainDir !== L.train.dir) { row.grp.remove(row.train); row.train = trainO(L.train.dir); row.grp.add(row.train); row.trainDir = L.train.dir; }
            row.train.position.x = L.train.x - 4.5;
          }
          // the bell when a train is coming close to you, a rumble when it passes
          if (r >= g.row - 2 && r < g.row + 6) {
            if (!L.train && L.wait < 2 && !L.bell) { L.bell = true; for (var q = 0; q < 4; q++) K.tone(1480, 0.12, "triangle", 0.04, 0, q * 0.4); }
            if (L.train && L.bell) { L.bell = false; K.noise(1.2, 0.1, 220); K.tone(330, 0.5, "sawtooth", 0.03, 0, 0.1); }
          }
        }
      }
    }
    function spray(n, x, y, z, cols, spd) {
      if (K.reduced) return;
      for (var q = 0; q < n; q++) {
        var m = B(0.1, 0.1, 0.1, cols[q % cols.length], x, y, z);
        scene.add(m);
        bits.push({ m: m, vx: (Math.random() - 0.5) * spd, vy: 1 + Math.random() * spd, vz: (Math.random() - 0.5) * spd, life: 0.8 });
      }
    }

    var vz = null, vx = 0;
    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        // also when a tap during a hop ended the game (O.move checks the landing): the death must still be played and reported
        if (!g.over || !dead) {
          var steps = Math.ceil(dt / 0.01);
          for (var i = 0; i < steps && !g.over; i++) O.step(g, dt / steps);
          if (wasHop && g.hop <= 0 && !g.over) landT = 0.1;
          wasHop = g.hop > 0;
          sh.setStat(0, g.best);
          if (g.over) {
            dead = true; deadT = 0; reportIn = 0.8; shake = K.reduced ? 0 : 0.25;
            var px = g.x + 0.5 - 4.5;
            if (g.death === "water") { K.noise(0.5, 0.16, 900); K.tone(500, 0.3, "sine", 0.04, 150, 0.05); spray(16, px, -0.3, -g.row, ["#ffffff", "#cfeaff"], 3); }
            else if (g.death === "slow") K.tone(300, 0.5, "sawtooth", 0.04, 90);
            else { K.noise(0.3, 0.2, 400); K.tone(160, 0.25, "square", 0.05, 50); spray(10, px, 0.2, -g.row, ["#3b2414", "#a0703f"], 3); }
          }
        } else if (reportIn > 0) {
          reportIn -= dt;
          if (reportIn <= 0) { overAt = performance.now(); sh.over(g.best, g.why); }
        }
      }
      deadT += dt; landT = Math.max(0, landT - dt); shake = Math.max(0, shake - dt);
      bits = bits.filter(function (b) {
        b.life -= dt; b.vy -= 9 * dt;
        b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt;
        if (b.life <= 0) scene.remove(b.m);
        return b.life > 0;
      });
      draw(now, dt);
    }
    var FACE = { up: 0, down: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
    function draw(now, dt) {
      syncRows(now);
      var fit = K.fitCanvas(cv), aspect = fit.w / fit.h;
      R3.setSize(fit.w, fit.h, false);
      // the hedgehog: 75% of the way in the first half of the hop, lifted in an arc, stretched in the air, squashed on landing
      var p = g.hop > 0 ? 1 - g.hop / O.HOP : 1, e = p < 0.5 ? p * 1.5 : 0.75 + (p - 0.5) * 0.5;
      var hx = g.hop > 0 ? g.fx + (g.x - g.fx) * e : g.x, hr = g.hop > 0 ? g.frow + (g.row - g.frow) * e : g.row;
      var y0 = TOP[O.lane(g, g.hop > 0 ? g.frow : g.row).kind], y1 = TOP[O.lane(g, g.row).kind], y = y0 + (y1 - y0) * e;
      var lift = 0, scX = 1, scY = 1;
      if (g.hop > 0) { var s = Math.sin(p * Math.PI); lift = s * 0.55; scY = 1 + 0.22 * s; scX = 1 - 0.08 * s; }
      else if (g.bump > 0) lift = Math.sin((1 - g.bump / O.HOP) * Math.PI) * 0.2;
      if (landT > 0 && !g.over) { scY = 0.8; scX = 1.12; }
      if (g.over) {
        var k = Math.min(1, deadT / 0.2);
        if (g.death === "flat") { scY = 1 - 0.85 * k; scX = 1 + 0.6 * k; }
        else if (g.death === "train") { scY = 1 - 0.8 * k; scX = 1 + 0.9 * k; }
        else if (g.death === "water") lift = -0.8 * Math.min(1, deadT / 0.6);
      }
      hog.position.set(hx + 0.5 - 4.5, y + lift, -hr);
      // on the start screen the fox turns to look at you (the camera stands left in front)
      var want = sh.state() === "menu" ? Math.atan2(2.4, -7.6) : FACE[g.face] || 0, cur = hog.rotation.y, diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
      hog.rotation.y = cur + diff * Math.min(1, dt * 20);
      hog.userData.inner.scale.set(scX, scY, scX);
      hog.visible = !(g.over && g.death === "water" && deadT > 0.6);
      // the camera follows smoothly, a little ahead of you, never behind the creeping edge
      var tz = Math.max(g.cam + 3.2, hr + 1.6);
      vz = vz === null ? tz : vz + (tz - vz) * Math.min(1, dt * 5);
      var halfH = 4.9, halfW = halfH * aspect;
      if (halfW < 5.6) { halfW = 5.6; halfH = halfW / aspect; }
      cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH;
      cam.updateProjectionMatrix();
      var sx = shake > 0 ? (Math.random() - 0.5) * 0.25 : 0, sz = shake > 0 ? (Math.random() - 0.5) * 0.25 : 0;
      cam.position.set(vx - 2.4 + sx, 8.3, -vz + 7.6 + sz);
      cam.lookAt(vx, 0, -vz);
      light.position.set(vx - 4, 12, -vz + 6);
      light.target.position.set(vx, 0, -vz);
      var d = g.row - g.cam;
      danger.style.opacity = sh.state() === "run" ? String(Math.max(0, Math.min(1, 1 - (d - 0.6) / 3))) : "0";
      scoreEl.textContent = sh.state() === "run" ? String(g.best) : "";
      R3.render(scene, cam);
    }
    api.onDispose(function () { alive = false; offKeys(); R3.dispose(); try { R3.forceContextLoss(); } catch (e) { /* fine */ } });
    requestAnimationFrame(frame);
  }

  oversteek3d.is3d = true;
  G.oversteek = oversteek3d;
})();
