/**
 * Smartschool Combined — the Hub's home: one small 3D planet per place, each in its own theme (lazy.js module "world").
 *
 *   window.sscHubWorld.supported()            false without WebGL: the Hub then keeps its list of islands
 *   window.sscHubWorld.mount(holder, opts)    -> { bar, corner, dispose }
 *     opts.places  [{ id, title, sub }]       which planets to show, in this order (ids: arcade, school, stadion, farm, chess, calc)
 *     opts.onOpen  function (id)              called when a planet (or its label) is chosen
 *
 * The camera does not move: every planet is in view at once, laid out in rows that fit the screen. The planets
 * turn slowly; hovering one lifts it and lights its halo. The planets, their drawn surfaces, rings, moons, the
 * stadium, school, arcade hall, rides, chess pieces and calculator are our own, built in three.js
 * (vendor/three.min.js, MIT). The farm buildings, crops, animals, trees and cars are CC0 models from Kenney and
 * Quaternius (world-models.js). Every planet's buildings are merged into one mesh; only moving parts are separate.
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  if (window.sscHubWorld) return;
  var THREE = window.THREE;
  if (!THREE) return;

  var RP = 1;                 // planet radius
  var KL = 1.0;               // a landmark is built at full size, then scaled by this onto the planet's top
  var SAGR = RP / KL;         // in a landmark's own units, the planet's radius
  var WEAK = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  var REDUCED = false;
  try { REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }

  function supported() {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) {
      return false;
    }
  }
  function hash3(x, y, z) { var v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); }

  /* ---------- models (world-models.js): normalised to height 1, bottom centre at the origin ---------- */
  var GEO = {}, VCMAT = null;
  function u16(b64) { var bin = atob(b64), a = new Uint16Array(bin.length / 2); for (var i = 0; i < a.length; i++) a[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); return a; }
  function raw(name) {
    var A = window.sscWorldModels, m = A && A.m[name];
    if (!m) { try { console.warn("[Smartschool Combined] world model missing: " + name); } catch (e) { /* fine */ } }
    return m || null;
  }
  function unitGeo(name) {
    if (GEO[name]) return GEO[name];
    var A = window.sscWorldModels, m = raw(name);
    if (!m) return null;
    var q = u16(m.p), ci = u16(m.c), pos = new Float32Array(m.n * 3), col = new Float32Array(m.n * 3);
    var pal = A._pal || (A._pal = A.pal.map(function (hx) { return new THREE.Color(hx); }));
    var h = (m.hi[1] - m.lo[1]) || 1, cx = (m.lo[0] + m.hi[0]) / 2, cz = (m.lo[2] + m.hi[2]) / 2;
    for (var i = 0; i < m.n; i++) {
      var x = m.lo[0] + q[i * 3] / 32767 * (m.hi[0] - m.lo[0]), y = m.lo[1] + q[i * 3 + 1] / 32767 * (m.hi[1] - m.lo[1]), z = m.lo[2] + q[i * 3 + 2] / 32767 * (m.hi[2] - m.lo[2]);
      pos[i * 3] = (x - cx) / h; pos[i * 3 + 1] = (y - m.lo[1]) / h; pos[i * 3 + 2] = (z - cz) / h;
      var c = pal[ci[i]];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(u16(m.i), 1));
    return (GEO[name] = g);
  }
  /** Scale that turns one model unit into s world units (unitGeo is normalised to height 1). */
  function kScale(name, s) { var m = raw(name); return m ? s * (m.hi[1] - m.lo[1]) : 0; }
  function vcMat() { return VCMAT || (VCMAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })); }
  var MATS = {};
  function mat(hex) { return MATS[hex] || (MATS[hex] = new THREE.MeshLambertMaterial({ color: hex, flatShading: true })); }

  /* A landmark is built in a local frame: y is up, x/z along the ground. Every vertex sinks by sag(x, z), so the
     whole landmark lies on the planet's curved top instead of on a flat table. */
  function sag(x, z) { var r2 = x * x + z * z; return SAGR - Math.sqrt(Math.max(0, SAGR * SAGR - r2)); }
  function seeded(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function pick(rnd, list) { return list[Math.floor(rnd() * list.length) % list.length]; }

  /** Collects geometry with a transform and an optional colour (tint for coloured models), then merges it. */
  var DUMMY = new THREE.Object3D();
  function Batch(flat) { this.parts = []; this.n = 0; this.flat = !!flat; }
  Batch.prototype.add = function (geo, color, x, y, z, ry, sx, sy, sz, rx, rz) {
    if (!geo) return;
    DUMMY.position.set(x || 0, y || 0, z || 0);
    DUMMY.rotation.set(rx || 0, ry || 0, rz || 0);
    DUMMY.scale.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz);
    DUMMY.updateMatrix();
    this.parts.push({ g: geo, c: color ? new THREE.Color(color) : null, m: DUMMY.matrix.clone() });
    this.n += geo.getAttribute("position").count;
  };
  Batch.prototype.addMatrix = function (geo, color, matrix) {
    if (!geo) return;
    this.parts.push({ g: geo, c: color ? new THREE.Color(color) : null, m: matrix });
    this.n += geo.getAttribute("position").count;
  };
  Batch.prototype.geometry = function () {
    var n = this.n, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [], o = 0, v = new THREE.Vector3(), flat = this.flat;
    this.parts.forEach(function (it) {
      var P = it.g.getAttribute("position"), C = it.g.getAttribute("color"), I = it.g.getIndex(), k, c = it.c;
      for (k = 0; k < P.count; k++) {
        v.fromBufferAttribute(P, k).applyMatrix4(it.m);
        if (!flat) v.y -= sag(v.x, v.z);
        var j = (o + k) * 3;
        pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
        var r = C ? C.getX(k) : 1, g = C ? C.getY(k) : 1, b = C ? C.getZ(k) : 1;
        if (c) { r *= c.r; g *= c.g; b *= c.b; }
        col[j] = r; col[j + 1] = g; col[j + 2] = b;
      }
      if (I) for (k = 0; k < I.count; k++) idx.push(I.getX(k) + o);
      else for (k = 0; k < P.count; k++) idx.push(k + o);
      o += P.count;
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(o > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    geo.computeVertexNormals();
    return geo;
  };
  Batch.prototype.mesh = function () {
    var m = new THREE.Mesh(this.geometry(), vcMat());
    m.castShadow = m.receiveShadow = !WEAK;
    return m;
  };

  // shared shapes
  var BOXB = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  var PLANES = {};
  function planeGeo(w, d) {
    var key = w.toFixed(3) + "x" + d.toFixed(3);
    return PLANES[key] || (PLANES[key] = new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / 0.08)), Math.max(1, Math.ceil(d / 0.08))).rotateX(-Math.PI / 2));
  }
  function box(B, w, h, d, col, x, y, z, ry, rx, rz) { B.add(BOXB, col, x, y, z, ry, w, h, d, rx, rz); }
  function flatRect(B, w, d, col, x, y, z, ry) { B.add(planeGeo(w, d), col, x, y, z, ry); }
  function disc(B, r0, r1, col, x, y, z, segs, rings) { B.add(new THREE.RingGeometry(Math.max(r0, 0.0005), r1, segs || 48, rings || Math.max(1, Math.ceil((r1 - r0) / 0.1))).rotateX(-Math.PI / 2), col, x, y, z); }
  function model(B, name, s, x, z, ry, y, tint) { var k = kScale(name, s); if (k) B.add(unitGeo(name), tint || null, x, y || 0, z, ry || 0, k, k, k); }
  function rotXZ(x, z, ry) { var c = Math.cos(ry), s = Math.sin(ry); return [x * c + z * s, -x * s + z * c]; }
  function geoFrom(pos, col) {
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  function colorFaces(geo, fn) {   // one colour per triangle (non-indexed)
    var g = geo.index ? geo.toNonIndexed() : geo, n = g.getAttribute("position").count, col = new Float32Array(n * 3), c = new THREE.Color();
    for (var t = 0; t < n / 3; t++) {
      c.set(fn(t, g));
      for (var k = 0; k < 3; k++) { col[(t * 3 + k) * 3] = c.r; col[(t * 3 + k) * 3 + 1] = c.g; col[(t * 3 + k) * 3 + 2] = c.b; }
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }

  /* superellipse (n = 2 is an ellipse, higher is a rounded rectangle): the shape of the stadium and the track */
  function seP(a, b, n, th) {
    var c = Math.cos(th), s = Math.sin(th);
    return [a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)];
  }
  function seRing(a, b, n, segs) {
    var out = [];
    for (var j = 0; j <= segs; j++) {
      var th = j / segs * Math.PI * 2, e = seP(a, b, n, th), e1 = seP(a, b, n, th - 1e-3), e2 = seP(a, b, n, th + 1e-3);
      var tx = e2[0] - e1[0], tz = e2[1] - e1[1], L = Math.hypot(tx, tz) || 1;
      out.push([e[0], e[1], tz / L, -tx / L]);
    }
    return out;
  }
  /** A profile [[offset, y], ...] swept around a superellipse; colorAt(profileSegment, thetaSegment). */
  function sweep(a, b, n, prof, segs, colorAt) {
    var ring = seRing(a, b, n, segs), pos = [], col = [], C = new THREE.Color();
    for (var j = 0; j < segs; j++) for (var k = 0; k < prof.length - 1; k++) {
      var A0 = ring[j], A1 = ring[j + 1], p0 = prof[k], p1 = prof[k + 1];
      var q = [[A0, p0], [A1, p0], [A1, p1], [A0, p1]].map(function (t) { return [t[0][0] + t[0][2] * t[1][0], t[1][1], t[0][1] + t[0][3] * t[1][0]]; });
      C.set(colorAt(k, j));
      [0, 1, 2, 0, 2, 3].forEach(function (i) { pos.push(q[i][0], q[i][1], q[i][2]); col.push(C.r, C.g, C.b); });
    }
    return geoFrom(pos, col);
  }
  /** A filled superellipse, in rings so it bends with the ground. */
  function seFill(a, b, n, y, colorAt, rings, segs) {
    var ring = seRing(a, b, n, segs), pos = [], col = [], C = new THREE.Color();
    for (var r = 0; r < rings; r++) {
      var f0 = r / rings, f1 = (r + 1) / rings;
      for (var j = 0; j < segs; j++) {
        var A0 = ring[j], A1 = ring[j + 1];
        var q = [[A0[0] * f0, A0[1] * f0], [A1[0] * f0, A1[1] * f0], [A1[0] * f1, A1[1] * f1], [A0[0] * f1, A0[1] * f1]];
        C.set(colorAt(r, j));
        [0, 1, 2, 0, 2, 3].forEach(function (i) { pos.push(q[i][0], y, q[i][1]); col.push(C.r, C.g, C.b); });
      }
    }
    return geoFrom(pos, col);
  }

  /* ---------- drawn textures (own drawings on a canvas) ---------- */
  function canvasTex(w, h, draw) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace || t.colorSpace;
    t.anisotropy = 4;
    return t;
  }
  function sign(text, w, bg, fg) {
    var tex = canvasTex(512, 128, function (x) {
      x.fillStyle = bg; x.beginPath();
      if (x.roundRect) x.roundRect(6, 6, 500, 116, 28); else x.rect(6, 6, 500, 116);
      x.fill();
      x.lineWidth = 8; x.strokeStyle = fg; x.stroke();
      x.font = "900 74px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
      x.shadowColor = fg; x.shadowBlur = 24; x.fillStyle = "#ffffff";
      x.fillText(text, 256, 68);
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
  }
  var GLOW = null;
  function glowSprite(color, size) {
    GLOW = GLOW || canvasTex(64, 64, function (x) {
      var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    });
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(size);
    return s;
  }
  function pitchTex() {
    return canvasTex(512, 336, function (x, w, h) {
      for (var i = 0; i < 12; i++) { x.fillStyle = i % 2 ? "#3c9a48" : "#47ad52"; x.fillRect(i * w / 12, 0, w / 12 + 1, h); }
      x.strokeStyle = "rgba(255,255,255,.95)"; x.lineWidth = 4;
      var m = 18, W = w - 2 * m, H = h - 2 * m;
      x.strokeRect(m, m, W, H);
      x.beginPath(); x.moveTo(w / 2, m); x.lineTo(w / 2, h - m); x.stroke();
      x.beginPath(); x.arc(w / 2, h / 2, 44, 0, Math.PI * 2); x.stroke();
      x.fillStyle = "#fff"; x.beginPath(); x.arc(w / 2, h / 2, 4, 0, Math.PI * 2); x.fill();
      [0, 1].forEach(function (s) {
        var x0 = s ? w - m - 78 : m, gx = s ? w - m - 28 : m;
        x.strokeRect(x0, h / 2 - 92, 78, 184);
        x.strokeRect(gx, h / 2 - 40, 28, 80);
        var px = s ? w - m - 56 : m + 56;
        x.beginPath(); x.arc(px, h / 2, 3, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.arc(px, h / 2, 40, s ? Math.PI * 0.62 : -Math.PI * 0.38, s ? Math.PI * 1.38 : Math.PI * 0.38); x.stroke();
      });
    });
  }
  /** A separate flat mesh in a place's frame, bent with the ground like the batched ones. */
  function bentPlane(w, d, material, x, y, z, ry) {
    var g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 0.06), Math.ceil(d / 0.06)).rotateX(-Math.PI / 2).rotateY(ry || 0).translate(x, y, z);
    var p = g.getAttribute("position");
    for (var i = 0; i < p.count; i++) p.setY(i, p.getY(i) - sag(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, material);
    m.receiveShadow = !WEAK;
    return m;
  }
  function onGround(obj, x, y, z) { obj.position.set(x, y - sag(x, z), z); return obj; }
  function vcMesh(name, s) {
    var g = unitGeo(name), k = kScale(name, s);
    if (!g) return null;
    var m = new THREE.Mesh(g, vcMat());
    m.scale.setScalar(k);
    m.castShadow = !WEAK;
    return m;
  }

  var ROAD = "#3c4049", PAVE = "#d4d7dc", LINE = "#f2eee2", LAWN = "#7cc65a";
  function lot() { /* no ground plate on a planet */ }
  // soft colour washes for buildings (multiplied, a bit above 1 so grey walls turn pastel instead of darker)
  var WASH = ["#ffd8c4", "#d6e8ff", "#fff0c2", "#d8f5dc", "#ecdcff", "#ffe0ea", "#f4f4f4"].map(function (h) { return new THREE.Color(h).multiplyScalar(1.22); });
  var TREES = ["treeA", "treeB", "treeC", "treeA", "treeB"];

  var KIDS = ["girlA", "girlB", "girlC", "girlD", "boyA", "boyB", "boyC", "boyD"];
  function person(B, rnd, x, z, ry) { model(B, pick(rnd, KIDS), 0.042, x, z, ry, 0.004); }
  function bench(B, x, z, ry) {
    var p = rotXZ(0, -0.012, ry);
    box(B, 0.08, 0.005, 0.024, "#8a5a32", x, 0.02, z, ry);
    box(B, 0.08, 0.022, 0.004, "#8a5a32", x + p[0], 0.024, z + p[1], ry);
    box(B, 0.005, 0.018, 0.022, "#3e4148", x, 0.004, z, ry);
  }
  /** The arcade screen: our own little pixel game (a hopping block hero, coins, platforms). */
  function screenTex() {
    return canvasTex(256, 192, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#1b0f4a"); g.addColorStop(1, "#4a1670");
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = "#ffd36b"; x.beginPath(); x.arc(w * 0.72, h * 0.42, 34, 0, 7); x.fill();
      x.fillStyle = "#4a1670"; for (var i = 0; i < 5; i++) x.fillRect(w * 0.72 - 40, h * 0.42 + 6 + i * 7, 80, 3);
      x.strokeStyle = "rgba(55,230,255,.8)"; x.lineWidth = 2;
      for (i = 0; i < 7; i++) { x.beginPath(); x.moveTo(0, h * 0.72 + i * i * 2.2); x.lineTo(w, h * 0.72 + i * i * 2.2); x.stroke(); }
      for (i = -8; i <= 8; i++) { x.beginPath(); x.moveTo(w / 2 + i * 10, h * 0.72); x.lineTo(w / 2 + i * 44, h); x.stroke(); }
      function px(cx, cy, rows, cols, size) { rows.forEach(function (r, j) { for (var k = 0; k < r.length; k++) if (r[k] !== ".") { x.fillStyle = cols[r[k]]; x.fillRect(cx + k * size, cy + j * size, size, size); } }); }
      px(40, 92, ["..oo..", ".owwo.", "oowwoo", "oooooo", ".o..o."], { o: "#4fd17a", w: "#ffffff" }, 6);   // the hero
      [[120, 60], [150, 48], [180, 60]].forEach(function (c) { px(c[0], c[1], [".yy.", "yyyy", "yyyy", ".yy."], { y: "#ffe066" }, 4); });
      x.fillStyle = "#ff4fd8"; x.fillRect(100, 128, 110, 8); x.fillRect(20, 122, 70, 8);
      x.fillStyle = "#ffffff"; x.font = "700 16px ui-monospace, monospace"; x.fillText("SCORE 04200", 10, 22);
      x.fillStyle = "#37e6ff"; x.fillText("x3", w - 34, 22);
      x.fillStyle = "rgba(0,0,0,.18)"; for (i = 0; i < h; i += 3) x.fillRect(0, i, w, 1);
    });
  }

  /* ---------- low-poly planets: a faceted ball, flat under the landmark, gently hilly around it ---------- */
  function hills(x, y, z) {
    return Math.sin(x * 4.1 + 1.3) * Math.sin(y * 3.7 + 0.4) * Math.sin(z * 4.4 + 2.2) * 0.6 + Math.sin(x * 9.3 + z * 7.1 + 0.7) * Math.sin(y * 8.2 + 1.9) * 0.4;
  }
  var LOWPOLY = {
    arcade: { pal: ["#2a1858", "#311c66", "#251350", "#3a2178", "#2e1a60"], glow: ["#ff4fd8", "#37e6ff"], glowP: 0.012, amp: 0.035 },
    stadion: { pal: ["#4fae4f", "#59b957", "#479f49", "#63c25e", "#55b452"], low: "#3f8f45", amp: 0.04 },
    school: { pal: ["#6bbf5a", "#78c862", "#5fb052", "#83cf6a", "#70c25d"], low: "#4f9a49", amp: 0.04 },
  };
  /** The ground's distance from the centre along the unit direction n (flat under the landmark, hills further down). */
  function lowPolyR(id) {
    var o = LOWPOLY[id];
    return function (n) {
      var ang = Math.acos(Math.max(-1, Math.min(1, n.y))), t = Math.max(0, Math.min(1, (ang - 1.08) / 0.3));
      return RP * (1 + t * t * (3 - 2 * t) * o.amp * hills(n.x, n.y, n.z));
    };
  }
  function lowPolyBall(id) {
    var o = LOWPOLY[id], R = lowPolyR(id), geo = new THREE.IcosahedronGeometry(RP, WEAK ? 8 : 12), P = geo.getAttribute("position"), v = new THREE.Vector3(), i, k;
    // displace by position, so the shared corners of neighbouring faces move together (no gaps)
    for (i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).normalize();
      v.multiplyScalar(R(v));
      P.setXYZ(i, v.x, v.y, v.z);
    }
    var base = [], glow = [], c = new THREE.Color(), q = new THREE.Vector3();
    for (i = 0; i < P.count; i += 3) {
      q.set(0, 0, 0);
      for (k = 0; k < 3; k++) q.add(v.fromBufferAttribute(P, i + k));
      q.multiplyScalar(1 / 3);
      var h = hash3(q.x * 13.1, q.y * 17.3, q.z * 11.7), len = q.length(), top = q.y / len > Math.cos(1.08);
      var lit = !top && o.glow && h < o.glowP, list = lit ? glow : base;
      if (lit) c.set(o.glow[Math.floor(h / o.glowP * o.glow.length) % o.glow.length]);
      else if (o.low && len < RP * 0.995 && !top) c.set(o.low);
      else c.set(o.pal[Math.floor(h * o.pal.length) % o.pal.length]);
      for (k = 0; k < 3; k++) { v.fromBufferAttribute(P, i + k); list.push(v.x, v.y, v.z, c.r, c.g, c.b); }
    }
    function part(arr, material) {
      var n = arr.length / 6, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      for (var j = 0; j < n; j++) { pos.set(arr.slice(j * 6, j * 6 + 3), j * 3); col.set(arr.slice(j * 6 + 3, j * 6 + 6), j * 3); }
      var g2 = new THREE.BufferGeometry();
      g2.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g2.setAttribute("color", new THREE.BufferAttribute(col, 3));
      g2.computeVertexNormals();
      var m = new THREE.Mesh(g2, material);
      m.receiveShadow = !WEAK;
      return m;
    }
    var grp = new THREE.Group();
    grp.add(part(base, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: id === "arcade" ? 0x170b36 : 0x000000 })));
    if (glow.length) grp.add(part(glow, new THREE.MeshBasicMaterial({ vertexColors: true })));
    return grp;
  }

  /* ---------- the places ---------- */
  var BUILD = {
    /* A football stadium of our own: tiered stands around a striped pitch with a running track, a roof ring on
       columns, four floodlight masts, a scoreboard, goals and players, and parking around it. */
    stadion: function (B, g, anim) {
      var a = 0.4, b = 0.29, n = 4, SEG = WEAK ? 64 : 96, rnd = seeded(5);
      lot(B);
      disc(B, 0, 0.86, "#cdd1d7", 0, 0.004, 0, 72, 10);
      B.add(seFill(a, b, n, 0.008, function (r) { return r < 5 ? "#3d9a47" : "#c4573f"; }, 6, SEG));
      // stands: a front wall, ten rows of seats (tread + riser), a walkway in the middle, a rail and the outer facade
      var prof = [[0, 0.008], [0, 0.03]], kinds = ["wall"], o = 0, y = 0.03;
      for (var r = 0; r < 10; r++) {
        o += 0.026; prof.push([o, y]); kinds.push(r === 4 ? "walk" : "seat" + r);
        y += 0.02; prof.push([o, y]); kinds.push("riser" + r);
      }
      prof.push([o, y + 0.018]); kinds.push("rail");
      prof.push([o + 0.02, y + 0.018]); kinds.push("top");
      prof.push([o + 0.02, y * 0.5]); kinds.push("facade");
      prof.push([o + 0.02, 0.003]); kinds.push("glass");
      var OUT = o + 0.02, TOP = y + 0.018;
      B.add(sweep(a, b, n, prof, SEG, function (k, j) {
        var kind = kinds[k], away = j > SEG * 0.42 && j < SEG * 0.58, aisle = j % 8 === 0, alt = j % 2 ? 0.92 : 1;
        if (kind === "wall") return "#253354";
        if (kind === "walk") return "#aeb5bf";
        if (kind === "rail") return "#e9edf2";
        if (kind === "top") return "#c9ced6";
        if (kind === "facade") return "#eef1f5";
        if (kind === "glass") return "#5b6e88";
        var riser = kind.indexOf("riser") === 0;
        if (aisle) return riser ? "#7d8592" : "#9aa2ad";
        var base = new THREE.Color(away ? "#2f6fd6" : "#d63b3b");
        if (!away && (kind === "seat2" || kind === "seat7")) base.set("#f3f4f6");
        base.multiplyScalar(riser ? 0.62 : alt);
        return base;
      }));
      // roof ring over the back rows, on columns behind the facade
      B.add(sweep(a, b, n, [[0.15, TOP + 0.075], [OUT + 0.012, TOP + 0.04], [OUT + 0.012, TOP + 0.028], [0.15, TOP + 0.063], [0.15, TOP + 0.075]], SEG, function (k) {
        return k === 0 ? "#f4f6f9" : k === 3 ? "#d84a4a" : "#c8ced6";
      }));
      var ring = seRing(a, b, n, SEG);
      for (var j = 0; j < SEG; j += 6) {
        var e = ring[j];
        box(B, 0.012, TOP + 0.04, 0.012, "#dfe3e8", e[0] + e[2] * (OUT + 0.006), 0, e[1] + e[3] * (OUT + 0.006));
      }
      // floodlights
      var lights = [];
      [0.125, 0.375, 0.625, 0.875].forEach(function (f) {
        var e = ring[Math.round(f * SEG)], px = e[0] + e[2] * (OUT + 0.06), pz = e[1] + e[3] * (OUT + 0.06), ry = Math.atan2(-px, -pz);
        box(B, 0.016, 0.5, 0.016, "#9aa3b0", px, 0, pz);
        box(B, 0.1, 0.06, 0.016, "#3f4652", px, 0.48, pz, ry, -0.5);
        box(B, 0.09, 0.05, 0.004, "#fffbe3", px - Math.sin(ry) * 0.01, 0.485, pz - Math.cos(ry) * 0.01, ry, -0.5);
        var s = glowSprite(0xfff2c0, 0.22);
        onGround(s, px - Math.sin(ry) * 0.02, 0.51, pz - Math.cos(ry) * 0.02);
        g.add(s);
        lights.push(s);
      });
      // scoreboard above the far stand
      var sb = ring[Math.round(0.25 * SEG)], sx = sb[0] + sb[2] * 0.16, sz = sb[1] + sb[3] * 0.16;
      box(B, 0.012, 0.07, 0.012, "#5a6270", sx - 0.07, TOP, sz); box(B, 0.012, 0.07, 0.012, "#5a6270", sx + 0.07, TOP, sz);
      box(B, 0.2, 0.08, 0.014, "#151b27", sx, TOP + 0.07, sz);
      box(B, 0.18, 0.06, 0.004, "#2fe0a0", sx, TOP + 0.08, sz - 0.008);
      // pitch (own drawing), goals and players
      g.add(bentPlane(0.56, 0.36, new THREE.MeshLambertMaterial({ map: pitchTex() }), 0, 0.011, 0));
      [-1, 1].forEach(function (s) {
        var gx = s * 0.262;
        box(B, 0.004, 0.024, 0.004, "#ffffff", gx, 0.011, -0.026); box(B, 0.004, 0.024, 0.004, "#ffffff", gx, 0.011, 0.026);
        box(B, 0.004, 0.004, 0.056, "#ffffff", gx, 0.033, 0);
        box(B, 0.014, 0.022, 0.054, "#e7ecf2", gx + s * 0.009, 0.011, 0);
      });
      for (var p = 0; p < 22; p++) {
        var team = p % 2, px = (team ? 1 : -1) * (0.03 + rnd() * 0.22), pz = (rnd() * 2 - 1) * 0.15;
        box(B, 0.008, 0.018, 0.008, team ? "#2f6fd6" : "#d63b3b", px, 0.012, pz);
      }
      // parking and trees
      [-1, 1].forEach(function (s) {
        flatRect(B, 0.62, 0.15, "#5b616b", 0, 0.006, s * 0.71);
        for (var c = 0; c < 9; c++) {
          flatRect(B, 0.004, 0.06, LINE, -0.28 + c * 0.07, 0.0075, s * 0.71 + 0.035);
          if (rnd() > 0.3) model(B, pick(rnd, ["sedan", "taxi", "van", "sedan"]), 0.026, -0.245 + c * 0.07, s * 0.71 + 0.035, 0, 0.007);
          if (rnd() > 0.45) model(B, pick(rnd, ["sedan", "police", "sedan"]), 0.026, -0.245 + c * 0.07, s * 0.71 - 0.04, Math.PI, 0.007);
        }
      });
      for (var t = 0; t < 14; t++) {
        var an = t / 14 * Math.PI * 2 + 0.2, tx = Math.cos(an) * 0.83, tz = Math.sin(an) * 0.83;
        if (Math.abs(tz) > 0.58) continue;
        model(B, pick(rnd, TREES), 0.1, tx, tz, an, 0.003);
      }
      if (!REDUCED) anim.push(function (dt, now) { lights.forEach(function (s, i) { s.material.opacity = 0.85 + 0.15 * Math.sin(now / 700 + i); }); });
    },

    /* The arcade: the hall is one giant arcade cabinet of our own (marquee, glowing screen, control panel with a
       joystick and buttons, the entrance in its coin door), with a ferris wheel, a carousel, neon lamps and visitors. */
    arcade: function (B, g, anim) {
      var rnd = seeded(23), k;
      disc(B, 0, 0.84, "#2c2152", 0, 0.004, 0, 72, 10);
      disc(B, 0.79, 0.84, "#ff4fd8", 0, 0.0045, 0, 72, 1);
      disc(B, 0, 0.2, "#3a2b6e", 0, 0.0046, 0.32, 40, 2);
      [[0.16, "#ffe066"], [0.12, "#ff4fd8"], [0.08, "#37e6ff"], [0.04, "#ffffff"]].forEach(function (d, i) { disc(B, d[0] - 0.012, d[0], d[1], 0, 0.0048 + i * 0.0003, 0.32, 40, 1); });
      for (k = 0; k < 4; k++) flatRect(B, 0.1, 0.03, k % 2 ? "#37e6ff" : "#ff4fd8", 0, 0.005, 0.58 + k * 0.055);

      // the giant cabinet, front towards +z
      var W = 0.48, cz = -0.26, BODY = "#4b2fc4";
      var prof = [[-0.26, 0], [0.2, 0], [0.2, 0.3], [0.29, 0.345], [0.29, 0.375], [0.19, 0.4], [0.11, 0.66], [0.17, 0.675], [0.17, 0.8], [-0.26, 0.8]];
      var shape = new THREE.Shape(prof.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
      var cab = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false, curveSegments: 1 }).rotateY(-Math.PI / 2).translate(W / 2, 0, 0);
      B.add(cab, BODY, 0, 0.004, cz);
      // side art: neon stripes on both sides
      [-1, 1].forEach(function (s) {
        var x = s * (W / 2 + 0.003);
        box(B, 0.004, 0.5, 0.05, "#ff4fd8", x, 0.14, cz - 0.08, 0, 0.35);
        box(B, 0.004, 0.42, 0.03, "#37e6ff", x, 0.12, cz + 0.03, 0, 0.35);
        box(B, 0.006, 0.3, 0.012, "#ff4fd8", s * (W / 2), 0.004, cz + 0.2);   // neon front edges of the base
      });
      // bezel, screen (own pixel game), marquee sign; the screen face leans back from (z .19, y .40) to (z .11, y .66)
      var tilt = Math.atan2(0.08, 0.26), NY = Math.sin(tilt), NZ = Math.cos(tilt);
      box(B, W - 0.04, Math.hypot(0.08, 0.26), 0.01, "#120b2a", 0, 0.4, cz + 0.19, 0, -tilt);
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, 0.2), new THREE.MeshBasicMaterial({ map: screenTex() }));
      scr.rotation.x = -tilt;
      onGround(scr, 0, 0.53 + NY * 0.008, cz + 0.15 + NZ * 0.008);
      g.add(scr);
      var mq = sign("ARCADE", W - 0.06, "#1b1036", "#ff4fd8");
      onGround(mq, 0, 0.74, cz + 0.178);
      g.add(mq);
      box(B, W + 0.012, 0.012, 0.012, "#ff4fd8", 0, 0.8, cz + 0.17);
      [-1, 1].forEach(function (s) { box(B, 0.012, 0.012, 0.43, "#37e6ff", s * (W / 2), 0.8, cz - 0.045); });
      // control panel: joystick and buttons
      var panelY = 0.388;
      box(B, 0.012, 0.035, 0.012, "#2b2b31", -0.1, panelY, cz + 0.245);
      B.add(new THREE.SphereGeometry(0.024, 12, 8), "#ff3b4a", -0.1, panelY + 0.04, cz + 0.245);
      [["#37e6ff", 0.0], ["#ffe066", 0.05], ["#4fd17a", 0.1], ["#ff4fd8", 0.15]].forEach(function (b2, i) {
        B.add(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 14).translate(0, 0.006, 0), b2[0], b2[1] - 0.03, panelY + 0.002, cz + 0.235 + (i % 2) * 0.02);
      });
      // coin door = the entrance
      box(B, 0.2, 0.22, 0.01, "#120a2a", 0, 0.004, cz + 0.2);
      box(B, 0.22, 0.012, 0.014, "#ffe066", 0, 0.224, cz + 0.2);
      [-1, 1].forEach(function (s) { box(B, 0.012, 0.22, 0.014, "#ffe066", s * 0.105, 0.004, cz + 0.2); });
      [-0.04, 0.04].forEach(function (x) { box(B, 0.03, 0.04, 0.006, "#ff8a3d", x, 0.15, cz + 0.206); });
      var glowDoor = glowSprite(0xffb070, 0.25);
      onGround(glowDoor, 0, 0.11, cz + 0.24);
      g.add(glowDoor);

      // ferris wheel (right)
      var fx = 0.5, fz = 0.12, fry = -0.5, H = 0.34, RW = 0.25;
      [-1, 1].forEach(function (side) {
        [-1, 1].forEach(function (lr) {
          var p = rotXZ(lr * 0.16, side * 0.045, fry);
          box(B, 0.014, Math.hypot(0.16, H), 0.014, "#e9edf3", fx + p[0], 0, fz + p[1], fry, 0, lr * Math.atan2(0.16, H));
        });
      });
      var fw = new THREE.Group(), spin = new THREE.Group(), WB = new Batch(true);
      [-0.03, 0.03].forEach(function (zz) { WB.add(new THREE.TorusGeometry(RW, 0.007, 6, 56), "#f5f7fb", 0, 0, zz); });
      for (k = 0; k < 10; k++) [-0.03, 0.03].forEach(function (zz) { WB.add(BOXB, "#dfe5ee", 0, 0, zz, 0, 0.005, RW, 0.005, 0, k / 10 * Math.PI * 2); });
      WB.add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 12).rotateX(Math.PI / 2), "#ff4fd8", 0, 0, 0);
      var wheel = new THREE.Mesh(WB.geometry(), vcMat());
      wheel.castShadow = !WEAK;
      spin.add(wheel);
      var cabins = [], CC = ["#ff5a5a", "#ffc93c", "#4fd17a", "#3db8ff", "#b26bff"];
      for (k = 0; k < 10; k++) {
        var a3 = k / 10 * Math.PI * 2 + 0.31, cb = new THREE.Group(), cm = new THREE.Mesh(BOXB, mat(CC[k % 5]));
        cm.scale.set(0.042, 0.038, 0.05); cm.position.y = -0.045; cm.castShadow = !WEAK;
        cb.add(cm);
        cb.position.set(Math.cos(a3) * RW, Math.sin(a3) * RW, 0);
        spin.add(cb);
        cabins.push(cb);
      }
      for (k = 0; k < 10; k++) { var lb = glowSprite(k % 2 ? 0xff4fd8 : 0x37e6ff, 0.05), a4 = k / 10 * Math.PI * 2; lb.position.set(Math.cos(a4) * RW, Math.sin(a4) * RW, 0.035); spin.add(lb); }
      fw.add(spin);
      onGround(fw, fx, H, fz);
      fw.rotation.y = fry;
      g.add(fw);

      // carousel (left)
      var cx = -0.5, cz2 = 0.14;
      B.add(new THREE.CylinderGeometry(0.15, 0.155, 0.02, 28).translate(0, 0.01, 0), "#f4e2c4", cx, 0.004, cz2);
      var top = new THREE.Group(), CB = new Batch(true);
      CB.add(colorFaces(new THREE.ConeGeometry(0.165, 0.08, 16, 1), function (t) { return Math.floor(t / 2) % 2 ? "#ffffff" : "#ff4f6d"; }), null, 0, 0.17, 0);
      CB.add(new THREE.CylinderGeometry(0.165, 0.165, 0.02, 16), "#ffcc33", 0, 0.125, 0);
      CB.add(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 8), "#ffcc33", 0, 0.07, 0);
      CB.add(new THREE.SphereGeometry(0.014, 8, 6), "#ffcc33", 0, 0.22, 0);
      var horses = [];
      for (k = 0; k < 8; k++) {
        var a5 = k / 8 * Math.PI * 2;
        CB.add(BOXB, "#f2f2f2", Math.cos(a5) * 0.115, 0.02, Math.sin(a5) * 0.115, 0, 0.004, 0.105, 0.004);
        var hm = new THREE.Mesh(BOXB, mat(CC[k % 5]));
        hm.scale.set(0.012, 0.024, 0.038);
        hm.position.set(Math.cos(a5) * 0.115, 0.05, Math.sin(a5) * 0.115);
        hm.rotation.y = -a5;
        top.add(hm);
        horses.push(hm);
      }
      var cm2 = new THREE.Mesh(CB.geometry(), vcMat());
      cm2.castShadow = !WEAK;
      top.add(cm2);
      onGround(top, cx, 0.027, cz2);
      g.add(top);

      // neon lamps around the square, benches and visitors
      var lamps = [];
      for (k = 0; k < 10; k++) {
        var a6 = k / 10 * Math.PI * 2 + 0.3, lx = Math.cos(a6) * 0.72, lz = Math.sin(a6) * 0.72;
        if (lz < -0.35 && Math.abs(lx) < 0.4) continue;
        box(B, 0.01, 0.13, 0.01, "#3a3f55", lx, 0.004, lz);
        var gl = glowSprite(k % 2 ? 0xff4fd8 : 0x37e6ff, 0.12);
        onGround(gl, lx, 0.14, lz);
        g.add(gl);
        lamps.push(gl);
      }
      [[-0.22, 0.5, 0], [0.22, 0.5, 0], [-0.62, 0.45, 0.6], [0.62, 0.45, -0.6]].forEach(function (b3) { bench(B, b3[0], b3[1], b3[2]); });
      for (k = 0; k < 12; k++) {
        var pa = rnd() * Math.PI * 2, pr = 0.3 + rnd() * 0.38, px = Math.cos(pa) * pr, pz = Math.sin(pa) * pr;
        if (pz < 0 && Math.abs(px) < 0.32) continue;
        person(B, rnd, px, pz, rnd() * 6);
      }
      var spinT = 0;
      anim.push(function (dt, now) {
        spinT += dt;
        spin.rotation.z = spinT * 0.22;
        cabins.forEach(function (c) { c.rotation.z = -spin.rotation.z; });
        top.rotation.y = spinT * 0.6;
        horses.forEach(function (h, i) { h.position.y = 0.05 + Math.sin(spinT * 3 + i * 1.3) * 0.012; });
        if (dt) {
          mq.material.opacity = 0.85 + 0.15 * Math.sin(now / 260);
          lamps.forEach(function (l, i) { l.material.opacity = 0.75 + 0.25 * Math.sin(now / 400 + i); });
        }
      });
    },

    /* The farm: a big barn, silos, a windmill, a chicken coop, fields of wheat, corn and carrots, an orchard,
       a fenced pasture with animals, a pond and a tractor on the farm track. */
    farm: function (B, g, anim) {
      var q = 0.04, rnd = seeded(31), k, x, z;
      lot(B, "#86c95e");
      disc(B, 0, 0.34, "#c9a873", -0.2, 0.004, -0.18, 40, 5);
      model(B, "bigBarn", q, -0.27, -0.27, 0.35, 0.004);
      model(B, "silo", q, 0.06, -0.42, 0, 0.004);
      model(B, "silo", q * 0.82, 0.17, -0.35, 1, 0.004);
      model(B, "mill", q, -0.66, 0.3, 0.8, 0.003);
      model(B, "coop", q * 1.2, 0.1, -0.08, -0.6, 0.004);
      for (k = 0; k < 6; k++) model(B, "chick", 0.02, 0.02 + rnd() * 0.18, 0.0 + rnd() * 0.1, rnd() * 6, 0.004);
      model(B, "dog", 0.03, -0.08, -0.05, 2, 0.004);
      // farm track from the yard to the road
      flatRect(B, 0.07, 0.62, "#b48b5a", 0.0, 0.0045, 0.38);
      flatRect(B, 0.8, 0.06, "#b48b5a", 0.24, 0.0046, 0.04, 0);
      // fields
      function field(fx, fz, w, d, crop) {
        flatRect(B, w, d, "#7b5534", fx, 0.005, fz);
        for (var rz = -d / 2 + 0.012; rz < d / 2; rz += 0.024) flatRect(B, w - 0.01, 0.006, "#5f3f25", fx, 0.0058, fz + rz);
        var sx = crop === "wheat" ? 0.017 : crop === "corn" ? 0.045 : 0.034, sz = crop === "wheat" ? 0.024 : crop === "corn" ? 0.048 : 0.036;
        sx *= WEAK ? 1.9 : 1.35; sz *= WEAK ? 1.8 : 1.3;
        var s = crop === "wheat" ? 0.075 : crop === "corn" ? 0.05 : 0.045;
        for (var ax = -w / 2 + sx / 2 + 0.005; ax < w / 2 - 0.005; ax += sx)
          for (var az = -d / 2 + sz / 2 + 0.005; az < d / 2 - 0.005; az += sz)
            model(B, crop, s * (0.85 + rnd() * 0.3), fx + ax + (rnd() - 0.5) * sx * 0.3, fz + az, rnd() * 6, 0.006);
      }
      field(0.42, -0.24, 0.3, 0.26, "wheat");
      field(0.46, 0.27, 0.28, 0.24, "corn");
      field(0.2, 0.6, 0.26, 0.2, "carrot");
      field(-0.23, 0.68, 0.24, 0.18, "wheat");
      // orchard
      for (k = 0; k < 6; k++) model(B, "appleTree", 0.065, -0.3 + (k % 3) * 0.12, 0.3 + Math.floor(k / 3) * 0.13, k, 0.003);
      // pasture with fence and animals
      var px = -0.62, pz = -0.18, pw = 0.36, pd = 0.3, fl = 5.89 * 0.02;
      flatRect(B, pw, pd, "#86c95e", px, 0.0045, pz);
      for (x = -pw / 2 + fl / 2; x < pw / 2; x += fl) { model(B, "qFence", 0.02, px + x, pz - pd / 2, 0, 0.004); model(B, "qFence", 0.02, px + x, pz + pd / 2, 0, 0.004); }
      for (z = -pd / 2 + fl / 2; z < pd / 2; z += fl) { model(B, "qFence", 0.02, px - pw / 2, pz + z, Math.PI / 2, 0.004); model(B, "qFence", 0.02, px + pw / 2, pz + z, Math.PI / 2, 0.004); }
      [["cow", -0.08, -0.05], ["cow", 0.07, 0.06], ["cow", -0.1, 0.08], ["pig", 0.08, -0.07], ["pig", 0.12, 0.02]].forEach(function (a, i) {
        model(B, a[0], 0.042, px + a[1], pz + a[2], i * 1.9, 0.005);
      });
      // pond
      disc(B, 0, 0.1, "#e3d3a6", -0.42, 0.0042, -0.62, 32, 2);
      disc(B, 0, 0.085, "#4aa6de", -0.42, 0.0048, -0.62, 32, 2);
      model(B, "rock", 0.06, -0.33, -0.57, 1, 0.004); model(B, "bush", 0.15, -0.5, -0.55, 0, 0.004);
      // trees around
      [[0.75, -0.05], [0.72, 0.58], [-0.76, -0.55], [-0.15, -0.72], [0.25, -0.68], [-0.85, 0.05]].forEach(function (p, i) { model(B, i % 2 ? "treeB" : "treeA", 0.1, p[0], p[1], i, 0.003); });
      // the tractor drives up and down the track
      var tr = vcMesh("tractor", 0.035);
      if (tr) {
        g.add(tr);
        var tt = 0;
        anim.push(function (dt) {
          tt += REDUCED ? 0 : dt * 0.16;
          var u = (Math.sin(tt) + 1) / 2, tz2 = 0.1 + u * 0.55, dirz = Math.cos(tt) >= 0 ? 1 : -1;
          tr.position.set(0.0, 0.005 - sag(0, tz2), tz2);
          tr.rotation.y = dirz > 0 ? 0 : Math.PI;
        });
      }
    },

    /* The school: a U-shaped brick building of our own (a three-floor middle with a clock tower, two-floor wings),
       white-framed windows, a glass entrance hall, flags, a schoolyard with a basketball court and a small football
       pitch, a bike shed, a yellow school bus and pupils. */
    school: function (B, g, anim) {
      var rnd = seeded(41), k, f;
      var BRICK = "#b9583f", BRICK2 = "#a94f39", STONE = "#efe8dc", ROOF = "#59606c", FRAME = "#f7f4ee", GLASS = "#86bde0";
      disc(B, 0, 0.84, "#cfd3d8", 0, 0.004, 0, 72, 10);
      disc(B, 0.8, 0.84, "#9aa1ab", 0, 0.0045, 0, 72, 1);
      // one window: white frame, glass, a cross bar; face = +z / -z / +x / -x
      function win(x, y, z, face, w, hgt) {
        w = w || 0.036; hgt = hgt || 0.036;
        var ox = face === "x" ? 0.002 : face === "-x" ? -0.002 : 0, oz = face === "z" ? 0.002 : face === "-z" ? -0.002 : 0, side = face === "x" || face === "-x";
        box(B, side ? 0.004 : w + 0.008, hgt + 0.008, side ? w + 0.008 : 0.004, FRAME, x + ox, y - 0.004, z + oz);
        box(B, side ? 0.004 : w, hgt, side ? w : 0.004, GLASS, x + ox * 2, y, z + oz * 2);
        box(B, side ? 0.004 : w, 0.003, side ? w : 0.004, FRAME, x + ox * 2.5, y + hgt * 0.62, z + oz * 2.5);
      }
      // a block: brick walls, stone bands per floor, a roof with a parapet
      function block(cx, cz, w, d, floors, col) {
        var FH = 0.064, H = floors * FH + 0.012;
        box(B, w, H, d, col, cx, 0.004, cz);
        box(B, w + 0.006, 0.012, d + 0.006, STONE, cx, 0.004, cz);                    // plinth
        for (var fl = 1; fl < floors; fl++) box(B, w + 0.004, 0.006, d + 0.004, STONE, cx, 0.004 + fl * FH, cz);
        box(B, w + 0.012, 0.016, d + 0.012, STONE, cx, 0.004 + H, cz);               // parapet
        box(B, w - 0.012, 0.004, d - 0.012, ROOF, cx, 0.004 + H + 0.014, cz);
        return H;
      }
      // middle block (front faces +z), three floors
      var MX = 0, MZ = -0.38, MW = 0.6, MD = 0.2;
      var MH = block(MX, MZ, MW, MD, 3, BRICK);
      for (f = 0; f < 3; f++) for (k = 0; k < 9; k++) {
        var wx = MX - MW / 2 + 0.05 + k * ((MW - 0.1) / 8);
        if (f < 2 && k >= 3 && k <= 5) continue;                                   // the entrance hall is here
        win(wx, 0.03 + f * 0.064, MZ + MD / 2, "z");
        win(wx, 0.03 + f * 0.064, MZ - MD / 2, "-z");
      }
      // wings, two floors, reaching forward (a courtyard between them)
      var WX = 0.4, WZ = -0.2, WW = 0.2, WD = 0.56;
      [-1, 1].forEach(function (s) {
        block(s * WX, WZ, WW, WD, 2, BRICK2);
        for (var fl = 0; fl < 2; fl++) {
          for (var j = 0; j < 6; j++) {
            var zz = WZ - WD / 2 + 0.06 + j * ((WD - 0.12) / 5);
            win(s * WX - s * WW / 2, 0.03 + fl * 0.064, zz, s > 0 ? "-x" : "x");   // towards the courtyard
            win(s * WX + s * WW / 2, 0.03 + fl * 0.064, zz, s > 0 ? "x" : "-x");   // outside
          }
          for (var j2 = 0; j2 < 3; j2++) win(s * WX - 0.06 + j2 * 0.06, 0.03 + fl * 0.064, WZ + WD / 2, "z");
        }
      });
      // solar panels on the wing roofs
      [-1, 1].forEach(function (s) { for (k = 0; k < 3; k++) model(B, "solar", 0.05, s * WX, WZ - 0.16 + k * 0.15, 0, 0.004 + 2 * 0.064 + 0.03); });
      // glass entrance hall with a canopy and the school's name
      var EZ = MZ + MD / 2 + 0.05, EW = 0.2, EH = 0.13;
      box(B, EW, EH, 0.1, "#cfe6f5", MX, 0.004, EZ - 0.045);
      box(B, EW + 0.01, 0.01, 0.11, STONE, MX, 0.004 + EH, EZ - 0.045);
      for (k = 0; k <= 5; k++) box(B, 0.004, EH, 0.004, "#e9edf2", MX - EW / 2 + k * EW / 5, 0.004, EZ + 0.006);
      box(B, EW, 0.004, 0.004, "#e9edf2", MX, 0.004 + EH * 0.5, EZ + 0.006);
      box(B, 0.06, 0.06, 0.004, "#3d4a5c", MX, 0.004, EZ + 0.008);                    // doors
      box(B, 0.26, 0.008, 0.08, "#f2f4f7", MX, 0.004 + 0.085, EZ + 0.04);             // canopy
      [-1, 1].forEach(function (s) { box(B, 0.006, 0.085, 0.006, "#c9ced6", MX + s * 0.12, 0.004, EZ + 0.075); });
      var nm = sign("SCHOOL", 0.2, "#183a7a", "#7fb0ff");
      onGround(nm, MX, 0.004 + EH + 0.028, EZ + 0.008);
      g.add(nm);
      // clock tower on the middle block
      var TY = 0.004 + MH + 0.014;
      box(B, 0.1, 0.13, 0.1, BRICK, MX, TY, MZ);
      box(B, 0.11, 0.01, 0.11, STONE, MX, TY + 0.13, MZ);
      B.add(new THREE.ConeGeometry(0.085, 0.09, 4, 1).rotateY(Math.PI / 4).translate(0, 0.045, 0), "#3e5f8a", MX, TY + 0.14, MZ);
      B.add(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 24).rotateX(Math.PI / 2), FRAME, MX, TY + 0.075, MZ + 0.052);
      box(B, 0.003, 0.024, 0.003, "#2b2b31", MX, TY + 0.075, MZ + 0.056);
      box(B, 0.018, 0.003, 0.003, "#2b2b31", MX + 0.009, TY + 0.075, MZ + 0.056);
      // three flags in front
      var flags = [];
      ["#3d7dff", "#f2c230", "#e04545"].forEach(function (c, i) {
        var fx = -0.2 + i * 0.05, fz = 0.02;
        box(B, 0.006, 0.3, 0.006, "#d8dde6", fx, 0.004, fz);
        var fm = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.045, 4, 1).translate(0.035, 0, 0), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
        onGround(fm, fx + 0.003, 0.28, fz);
        g.add(fm);
        flags.push(fm);
      });
      // the courtyard: planters with trees, benches, pupils
      [[-0.17, -0.12], [0.17, -0.12]].forEach(function (p) {
        box(B, 0.08, 0.02, 0.08, STONE, p[0], 0.004, p[1]);
        flatRect(B, 0.07, 0.07, "#5a8a3c", p[0], 0.025, p[1]);
        model(B, "treeB", 0.1, p[0], p[1], 0, 0.024);
      });
      bench(B, -0.1, 0.05, 0); bench(B, 0.1, 0.05, 0);
      // basketball court (right front)
      var bx = 0.42, bz = 0.38;
      flatRect(B, 0.26, 0.16, "#d9693a", bx, 0.006, bz);
      flatRect(B, 0.004, 0.16, LINE, bx, 0.0068, bz);
      disc(B, 0.026, 0.031, LINE, bx, 0.0068, bz, 24, 1);
      [-1, 1].forEach(function (s) {
        disc(B, 0.04, 0.045, LINE, bx + s * 0.13, 0.0068, bz, 24, 1);
        box(B, 0.005, 0.08, 0.005, "#3e4148", bx + s * 0.135, 0.006, bz);
        box(B, 0.004, 0.03, 0.044, "#ffffff", bx + s * 0.13, 0.07, bz);
        B.add(new THREE.TorusGeometry(0.011, 0.002, 4, 12).rotateX(Math.PI / 2), "#ff6a2a", bx + s * 0.118, 0.072, bz);
      });
      // small football pitch (left front)
      var px = -0.42, pz = 0.38;
      flatRect(B, 0.28, 0.17, "#4fae4f", px, 0.006, pz);
      flatRect(B, 0.27, 0.004, LINE, px, 0.0068, pz - 0.08); flatRect(B, 0.27, 0.004, LINE, px, 0.0068, pz + 0.08);
      flatRect(B, 0.004, 0.16, LINE, px, 0.0068, pz);
      disc(B, 0.026, 0.031, LINE, px, 0.0068, pz, 24, 1);
      [-1, 1].forEach(function (s) {
        flatRect(B, 0.004, 0.16, LINE, px + s * 0.135, 0.0068, pz);
        box(B, 0.004, 0.024, 0.004, "#ffffff", px + s * 0.137, 0.006, pz - 0.026); box(B, 0.004, 0.024, 0.004, "#ffffff", px + s * 0.137, 0.006, pz + 0.026);
        box(B, 0.004, 0.004, 0.056, "#ffffff", px + s * 0.137, 0.03, pz);
      });
      // bike shed with bikes (left wing side)
      var sx = -0.66, sz = -0.12;
      box(B, 0.07, 0.006, 0.22, "#4b78c7", sx, 0.07, sz);
      [-0.1, 0.1].forEach(function (oz) { box(B, 0.006, 0.07, 0.006, "#9aa3b0", sx - 0.03, 0.004, sz + oz); });
      for (k = 0; k < 7; k++) {
        var bc = pick(rnd, ["#e04545", "#3a8ee8", "#2e2e33", "#f2c230", "#4fd17a"]), bz2 = sz - 0.09 + k * 0.03;
        [-0.014, 0.014].forEach(function (ox) { B.add(new THREE.TorusGeometry(0.009, 0.0018, 4, 10).rotateY(Math.PI / 2), "#2b2b31", sx + ox, 0.013, bz2); });
        box(B, 0.03, 0.003, 0.003, bc, sx, 0.018, bz2);
      }
      // the yellow school bus on the drive
      flatRect(B, 0.6, 0.08, "#5b616b", 0.06, 0.0055, 0.64);
      for (k = 0; k < 5; k++) flatRect(B, 0.04, 0.004, LINE, -0.18 + k * 0.12, 0.0062, 0.64);
      var BX = 0.12, BZ = 0.64;
      box(B, 0.2, 0.06, 0.058, "#f5b922", BX, 0.014, BZ);
      box(B, 0.04, 0.04, 0.056, "#f5b922", BX + 0.115, 0.014, BZ);
      box(B, 0.006, 0.026, 0.044, "#2c3a4f", BX + 0.137, 0.034, BZ);
      box(B, 0.18, 0.02, 0.06, "#2c3a4f", BX - 0.005, 0.044, BZ);
      for (k = 0; k < 6; k++) box(B, 0.004, 0.02, 0.061, "#f5b922", BX - 0.09 + k * 0.034, 0.044, BZ);
      box(B, 0.204, 0.006, 0.06, "#1d1f24", BX, 0.03, BZ);
      box(B, 0.2, 0.008, 0.058, "#ffffff", BX, 0.074, BZ);
      [[-0.06], [0.08]].forEach(function (p) { [-1, 1].forEach(function (s) { B.add(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 12).rotateX(Math.PI / 2), "#1d1f24", BX + p[0], 0.018, BZ + s * 0.03); }); });
      // pupils
      for (k = 0; k < 16; k++) {
        var a = rnd() * Math.PI * 2, r = 0.08 + rnd() * 0.5, kx = Math.cos(a) * r, kz = Math.sin(a) * r * 0.8 + 0.12;
        if (Math.abs(kx) < 0.3 && kz < 0.0) continue;
        if (Math.abs(kx) > 0.55 && kz > 0.28) continue;
        person(B, rnd, kx, kz, rnd() * 6);
      }
      // trees on the edge
      [[-0.66, -0.5], [0.66, -0.5], [-0.7, 0.16], [0.7, 0.16], [-0.35, 0.68], [0.5, 0.62], [0, -0.66]].forEach(function (p, i) { model(B, pick(rnd, TREES), 0.11, p[0], p[1], i, 0.003); });
      anim.push(function (dt, now) { if (dt) flags.forEach(function (fm, i) { fm.rotation.y = Math.sin(now / 420 + i * 1.7) * 0.3; }); });
    },

    /* A chess park: a big board with pieces of our own shape in the middle of a game, benches, lamps and trees. */
    chess: function (B) {
      var rnd = seeded(53);
      lot(B);
      disc(B, 0, 0.66, "#dccfb6", 0, 0.004, 0, 64, 7);
      disc(B, 0.5, 0.53, "#b9a888", 0, 0.0045, 0, 64, 1);
      [[-0.68, -0.68], [0.68, -0.68], [-0.68, 0.68], [0.68, 0.68], [0, -0.78], [0.78, 0], [-0.78, 0]].forEach(function (p, i) { model(B, i % 2 ? "pine" : "treeB", 0.11, p[0], p[1], i, 0.003); });
      var SQ = 0.07;
      box(B, SQ * 8 + 0.04, 0.026, SQ * 8 + 0.04, "#6b4a2b", 0, 0.003, 0);
      for (var i = 0; i < 8; i++) for (var j = 0; j < 8; j++) flatRect(B, SQ, SQ, (i + j) % 2 ? "#3b2a1c" : "#f1e4c8", (i - 3.5) * SQ, 0.03, (j - 3.5) * SQ);
      var PROF = {
        K: [[0, 0], [0.3, 0], [0.3, 0.08], [0.2, 0.14], [0.12, 0.6], [0.24, 0.7], [0.16, 0.78], [0.18, 0.9], [0.06, 0.95], [0.06, 1.05], [0.15, 1.05], [0.15, 1.12], [0.06, 1.12], [0.06, 1.25], [0, 1.25]],
        Q: [[0, 0], [0.3, 0], [0.3, 0.08], [0.2, 0.14], [0.11, 0.62], [0.23, 0.7], [0.15, 0.78], [0.22, 1.02], [0.12, 1.02], [0.08, 1.1], [0, 1.13]],
        R: [[0, 0], [0.3, 0], [0.3, 0.08], [0.2, 0.14], [0.17, 0.62], [0.25, 0.66], [0.25, 0.86], [0.18, 0.86], [0.18, 0.8], [0, 0.8]],
        B: [[0, 0], [0.28, 0], [0.28, 0.07], [0.18, 0.13], [0.1, 0.55], [0.2, 0.62], [0.12, 0.68], [0.16, 0.82], [0.06, 0.98], [0.04, 1.02], [0, 1.03]],
        P: [[0, 0], [0.26, 0], [0.26, 0.07], [0.16, 0.13], [0.1, 0.42], [0.2, 0.48], [0.1, 0.52], [0.16, 0.66], [0.1, 0.78], [0, 0.8]],
        N: [[0, 0], [0.28, 0], [0.28, 0.08], [0.18, 0.14], [0.16, 0.3], [0, 0.3]],
      };
      var LG = {};
      Object.keys(PROF).forEach(function (k) { LG[k] = new THREE.LatheGeometry(PROF[k].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 14); });
      var S = 0.11, y0 = 0.03;
      function piece(t, white, file, rank) {
        var x = (file - 3.5) * SQ, z = (3.5 - rank) * SQ, col = white ? "#f7f3ea" : "#2b2b31";
        B.add(LG[t], col, x, y0, z, 0, S, S, S);
        if (t === "N") {
          var ry = white ? 0 : Math.PI;
          box(B, 0.11 * S, 0.5 * S, 0.22 * S, col, x, y0 + 0.28 * S, z, ry, -0.35);
          var hp = rotXZ(0, 0.14 * S, ry);
          box(B, 0.12 * S, 0.18 * S, 0.34 * S, col, x + hp[0], y0 + 0.62 * S, z + hp[1], ry, 0.25);
        }
      }
      // a game in the middle: white to move
      [["K", 6, 0], ["Q", 3, 2], ["R", 5, 0], ["R", 0, 0], ["B", 2, 3], ["N", 5, 2], ["P", 0, 1], ["P", 1, 1], ["P", 5, 1], ["P", 6, 1], ["P", 7, 1], ["P", 4, 3]].forEach(function (p) { piece(p[0], true, p[1], p[2]); });
      [["K", 6, 7], ["Q", 4, 6], ["R", 5, 7], ["R", 0, 7], ["B", 1, 6], ["N", 2, 5], ["P", 0, 6], ["P", 5, 6], ["P", 6, 6], ["P", 7, 6], ["P", 3, 5], ["P", 4, 4]].forEach(function (p) { piece(p[0], false, p[1], p[2]); });
      // benches, lamps, trees, flowers
      for (var k = 0; k < 4; k++) {
        var a = k * Math.PI / 2 + Math.PI / 4, bx = Math.cos(a) * 0.42, bz = Math.sin(a) * 0.42, ry = -a + Math.PI / 2;
        box(B, 0.09, 0.006, 0.028, "#8a5a32", bx, 0.022, bz, ry);
        box(B, 0.09, 0.024, 0.005, "#8a5a32", bx + Math.cos(a) * 0.014, 0.026, bz + Math.sin(a) * 0.014, ry);
        box(B, 0.006, 0.02, 0.026, "#3e4148", bx, 0.003, bz, ry);
      }
      for (k = 0; k < 10; k++) {
        var a2 = k / 10 * Math.PI * 2 + 0.3, r2 = 0.56;
        if (k % 5 === 0) model(B, "lamp", 0.13, Math.cos(a2) * 0.46, Math.sin(a2) * 0.46, a2, 0.003);
        model(B, k % 2 ? "pine" : pick(rnd, TREES), 0.1, Math.cos(a2) * r2, Math.sin(a2) * r2, k, 0.003);
      }
      ["flowerA", "flowerB", "flowerC", "flowerA"].forEach(function (fl, i) { model(B, fl, 0.14, Math.cos(i * 1.6) * 0.36, Math.sin(i * 1.6) * 0.36, i, 0.003); });
    },
  };

  /* ---------- planet surfaces (own drawings, wrapped around the sphere) ---------- */
  function rndOf(seed) { var s = seeded(seed); return s; }
  var SURF = {
    farm: function (x, w, h) {
      x.fillStyle = "#5f9a3e"; x.fillRect(0, 0, w, h);
      var r = rndOf(17), cols = 20, rows = 10, P = ["#d8bd5c", "#7cbf4f", "#8f6b45", "#a9d46a", "#c99a4a", "#6fb04a", "#e1cf7a"];
      for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) {
        var x0 = i * w / cols, y0 = j * h / rows, cw = w / cols, ch = h / rows, col = P[Math.floor(r() * P.length)];
        x.fillStyle = col; x.fillRect(x0 + 3, y0 + 3, cw - 6, ch - 6);
        if (r() > 0.4) { x.strokeStyle = "rgba(0,0,0,.12)"; x.lineWidth = 2; for (var k = 6; k < cw - 6; k += 7) { x.beginPath(); x.moveTo(x0 + k, y0 + 4); x.lineTo(x0 + k, y0 + ch - 4); x.stroke(); } }
      }
    },
    chess: function (x, w, h) {
      var n = 16, m = 8;
      for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) { x.fillStyle = (i + j) % 2 ? "#3b2b1e" : "#efe3c6"; x.fillRect(i * w / n, j * h / m, w / n + 1, h / m + 1); }
    },
  };
  var GLOWC = { arcade: "#ff4fd8", stadion: "#6dff8a", school: "#86b8ff", farm: "#ffd36b", chess: "#f3e6c4" };

  function atmosphere(color, radius) {
    var m = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color) }, k: { value: 0.75 } },
      vertexShader: "varying vec3 vN; void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 c; uniform float k; varying vec3 vN; void main() { float i = pow(max(0.0, 0.62 - dot(vN, vec3(0.0, 0.0, 1.0))), 3.0); gl_FragColor = vec4(c * i * k, 1.0); }",
    });
    return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), m);
  }
  /** A model standing on the planet's surface at (lat, lon) in degrees, merged into B (planet units). */
  var SQ = new THREE.Quaternion(), SY = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  function onSurface(B, name, s, lat, lon, ry, tint, R) {
    var geo = unitGeo(name), k = kScale(name, s);
    if (!geo) return;
    var a = lat * Math.PI / 180, b = lon * Math.PI / 180, n = new THREE.Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
    SQ.setFromUnitVectors(UPV, n); SY.setFromAxisAngle(UPV, ry || 0); SQ.multiply(SY);
    var rr = R ? R(n) : RP;
    B.addMatrix(geo, tint || null, new THREE.Matrix4().compose(n.multiplyScalar(rr - 0.006), SQ, new THREE.Vector3(k, k, k)));
  }
  function latheOf(pts, seg) { return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), seg || 14); }
  var PAWN = [[0, 0], [0.26, 0], [0.26, 0.07], [0.16, 0.13], [0.1, 0.42], [0.2, 0.48], [0.1, 0.52], [0.16, 0.66], [0.1, 0.78], [0, 0.8]];
  function orbit(parent, obj, radius, speed, tiltX, tiltZ, phase) {
    var pivot = new THREE.Group();
    pivot.rotation.set(tiltX || 0, 0, tiltZ || 0);
    var arm = new THREE.Group();
    arm.rotation.y = phase || 0;
    obj.position.set(radius, 0, 0);
    arm.add(obj);
    pivot.add(arm);
    parent.add(pivot);
    return function (dt) { arm.rotation.y += dt * speed; };
  }

  /* ---------- one planet: surface, landmark on top, decorations, moons and rings ---------- */
  function makePlanet(id) {
    var outer = new THREE.Group(), tiltG = new THREE.Group(), spin = new THREE.Group(), anim = [];
    tiltG.rotation.x = 0.78;   // the top (with the landmark) leans towards the viewer, its front stays readable
    outer.add(tiltG); tiltG.add(spin);
    var ball;
    if (LOWPOLY[id]) ball = lowPolyBall(id);
    else {
      ball = new THREE.Mesh(new THREE.SphereGeometry(RP, 72, 48), new THREE.MeshLambertMaterial({ map: canvasTex(1024, 512, SURF[id]) }));
      ball.receiveShadow = !WEAK;
    }
    spin.add(ball);
    // the landmark on the top
    var land = new THREE.Group(), LB = new Batch(false);
    try { BUILD[id](LB, land, anim); } catch (e) { try { console.warn("[Smartschool Combined] planet failed: " + id, e); } catch (e2) { /* fine */ } }
    land.add(LB.mesh());
    land.scale.setScalar(KL);
    land.position.y = RP;
    spin.add(land);
    // decorations around the sides
    var D = new Batch(true), r = seeded(id.length * 31 + id.charCodeAt(0)), i;
    function scatter(names, n, s, lat0, lat1) {
      for (var k = 0; k < n; k++) onSurface(D, names[k % names.length], s * (0.8 + r() * 0.4), lat0 + r() * (lat1 - lat0), r() * 360, r() * 6);
    }
    if (id === "farm") { scatter(["treeA", "treeB", "appleTree", "pine", "treeC"], 30, 0.11, -55, 28); scatter(["cow", "pig", "chick"], 12, 0.05, -40, 26); }
    else if (id === "stadion" || id === "school") {
      // a few tidy groups of three trees just below the landmark, not a random spray
      var GR = lowPolyR(id);
      for (i = 0; i < 7; i++) {
        var lon0 = i / 7 * 360 + 20, lat0 = i % 2 ? 6 : 20;
        for (var t3 = 0; t3 < 3; t3++) onSurface(D, ["treeB", "pine", "treeA"][t3], 0.11 * (0.85 + r() * 0.3), lat0 + (t3 === 1 ? 4 : -1), lon0 + (t3 - 1) * 4, r() * 6, null, GR);
      }
    } else if (id === "chess") {
      for (i = 0; i < 14; i++) {
        var la = -50 + r() * 78, lo = r() * 360, a = la * Math.PI / 180, b = lo * Math.PI / 180, nn = new THREE.Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
        SQ.setFromUnitVectors(UPV, nn);
        D.addMatrix(PAWN_G, i % 2 ? "#2b2b31" : "#f7f3ea", new THREE.Matrix4().compose(nn.multiplyScalar(RP - 0.003), SQ, new THREE.Vector3(0.16, 0.16, 0.16)));
      }
    }
    if (D.parts.length) { var dm = D.mesh(); spin.add(dm); }
    // moons and rings
    var halo = atmosphere(GLOWC[id], RP * 1.14);
    outer.add(halo);
    if (id === "arcade") {
      [["#ff4fd8", 1.42, 0.16]].forEach(function (q, n) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(q[1], 0.018, 8, 96), new THREE.MeshBasicMaterial({ color: q[0] }));
        ring.rotation.set(Math.PI / 2 - q[2], 0.12, 0);
        outer.add(ring);
        for (var b2 = 0; b2 < 14; b2++) {
          var s = glowSprite(q[0], 0.12), a2 = b2 / 14 * Math.PI * 2;
          s.position.set(Math.cos(a2) * q[1], Math.sin(a2) * q[1], 0);
          ring.add(s);
        }
        anim.push(function (dt) { ring.rotation.z += dt * (n ? -0.2 : 0.25); });
      });
      var coin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 32).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#ffcc33", emissive: "#6a4500" }));
      anim.push(orbit(outer, coin, 1.75, 0.5, 0.35, 0.1, 1));
      anim.push(function (dt) { coin.rotation.y += dt * 2; });
    } else if (id === "chess") {
      var pm2 = new THREE.Mesh(PAWN_G, mat("#2b2b31"));
      pm2.scale.setScalar(0.45);
      anim.push(orbit(outer, pm2, 1.6, 0.4, 0.35, -0.1, 0.7));
      var kn = new THREE.Mesh(latheOf([[0, 0], [0.28, 0], [0.28, 0.08], [0.18, 0.14], [0.12, 0.6], [0.24, 0.7], [0.16, 0.78], [0.18, 0.9], [0.06, 0.95], [0.06, 1.05], [0.15, 1.05], [0.15, 1.12], [0.06, 1.12], [0.06, 1.25], [0, 1.25]]), mat("#f7f3ea"));
      kn.scale.setScalar(0.3);
      anim.push(orbit(outer, kn, 1.75, -0.3, -0.3, 0.2, 3.6));
    }
    var hit = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.3, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.place = id;
    outer.add(hit);
    // rock gently instead of turning round, so the landmark's front always faces the viewer
    var rockT = id.length * 1.7;
    anim.push(function (dt) { rockT += dt; spin.rotation.y = Math.sin(rockT * 0.35) * 0.42; });
    return { outer: outer, hit: hit, halo: halo, anim: anim, hover: 0, show: 0 };
  }
  var PAWN_G = latheOf(PAWN);
  /* ---------- the scene: made once; planets are made when first needed ---------- */
  var S = null;
  function scene() {
    if (S) return S;
    var canvas = document.createElement("canvas");
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(WEAK ? 1.25 : 2, window.devicePixelRatio || 1));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !WEAK;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    var sc = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
    sc.add(new THREE.HemisphereLight(0xe2ecff, 0x2b3452, 1.3));
    var sun = new THREE.DirectionalLight(0xfff3e0, 2.3);
    sun.position.set(-7, 9, 12);
    sun.castShadow = !WEAK;
    sun.shadow.mapSize.set(4096, 4096);
    var c = sun.shadow.camera;
    c.left = -11; c.right = 11; c.top = 9; c.bottom = -9; c.near = 2; c.far = 40;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.004;
    sc.add(sun);
    var rim = new THREE.DirectionalLight(0x9cc0ff, 0.9);   // a cool light from behind: a bright edge on every planet
    rim.position.set(3, 7, -12);
    sc.add(rim);
    // stars
    var sp = new Float32Array(1100 * 3), col = new Float32Array(1100 * 3), d = new THREE.Vector3();
    for (var i = 0; i < 1100; i++) {
      d.set(hash3(i, 1, 2) * 2 - 1, hash3(i, 3, 4) * 2 - 1, -Math.abs(hash3(i, 5, 6)) - 0.15).normalize().multiplyScalar(120 + hash3(i, 7, 8) * 60);
      sp[i * 3] = d.x; sp[i * 3 + 1] = d.y; sp[i * 3 + 2] = d.z;
      var b = 0.4 + hash3(i, 9, 1) * 0.6;
      col[i * 3] = b * 0.9; col[i * 3 + 1] = b * 0.92; col[i * 3 + 2] = b;
    }
    var sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    sc.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.9, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })));
    var root = new THREE.Group();
    sc.add(root);
    S = { canvas: canvas, renderer: renderer, scene: sc, camera: camera, root: root, planets: {} };
    return S;
  }

  var CSS = [
    ".wl { position: relative; flex: 1; display: flex; min-height: max(520px, calc(100vh - 190px)); border-radius: 22px; overflow: hidden; outline: none;",
    "  background: radial-gradient(70% 60% at 30% 25%, rgba(90,70,200,.35), transparent 70%), radial-gradient(60% 55% at 80% 80%, rgba(20,140,200,.28), transparent 70%),",
    "  radial-gradient(120% 100% at 50% 50%, #121a3c 0%, #070a18 100%); }",
    ".wl canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: manipulation; }",
    ".wl[data-hot] canvas { cursor: pointer; }",
    ".wl-tag { position: absolute; left: 0; top: 0; z-index: 1; display: flex; align-items: center; gap: 12px; padding: 7px 18px 7px 7px; min-width: 120px; text-align: left;",
    "  border: 0; border-radius: 16px; font: inherit; color: #fff; background: rgba(14,20,44,.55); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);",
    "  box-shadow: inset 0 0 0 1px rgba(255,255,255,.14), 0 10px 30px -12px rgba(0,0,0,.6); cursor: pointer; white-space: nowrap;",
    "  transition: background .2s ease, box-shadow .2s ease, opacity .4s ease; opacity: 0; }",
    ".wl-tag[data-in] { opacity: 1; }",
    ".wl-tag b { display: block; font-size: 15px; font-weight: 800; letter-spacing: .01em; } .wl-tag span { display: block; font-size: 11.5px; color: rgba(255,255,255,.68); max-width: 210px; overflow: hidden; text-overflow: ellipsis; }",
    ".wl-tag:not(:has(.wl-cov)) { padding-left: 18px; }",
    ".wl-cov { flex: none; width: 46px; height: 46px; border-radius: 12px; object-fit: cover; display: block; box-shadow: 0 0 0 1px rgba(255,255,255,.18), 0 4px 12px -4px rgba(0,0,0,.6); transition: transform .25s ease; }",
    ".wl-tag[data-hot] .wl-cov, .wl-tag:hover .wl-cov { transform: scale(1.06) rotate(-2deg); }",
    ".wl-tag[data-hot], .wl-tag:hover, .wl-tag:focus-visible { background: rgba(255,255,255,.16); box-shadow: inset 0 0 0 1px var(--glow, #fff), 0 0 26px -6px var(--glow, #fff); }",
    ".wl-tag:focus-visible { outline: none; }",
    ".wl-bar, .wl-corner { position: absolute; top: 16px; z-index: 2; display: flex; gap: 8px; align-items: center; }",
    ".wl-bar { right: 16px; flex-wrap: wrap; justify-content: flex-end; } .wl-corner { left: 16px; }",
    ".wl-bar > *, .wl-corner > * { height: 38px; padding: 0 14px; border: 0; border-radius: 12px; display: inline-flex; align-items: center; gap: 7px; font: inherit; font-size: 13px; font-weight: 700;",
    "  color: #fff; background: rgba(12,20,44,.42); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); }",
    ".wl-bar > button, .wl-corner > button { cursor: pointer; } .wl-bar > button:hover, .wl-corner > button:hover { background: rgba(255,255,255,.2); }",
    ".wl-bar > button:focus-visible { outline: 3px solid #7fb0ff; outline-offset: 2px; }",
    ".wl-bar .wl-coins { background: rgba(255,200,60,.2); color: #ffe27a; }",
    ".wl-bar svg { width: 18px; height: 18px; }",
    "@media (max-width: 640px) { .wl-tag { min-width: 0; padding: 5px 12px 5px 5px; gap: 8px; } .wl-cov { width: 32px; height: 32px; border-radius: 9px; } .wl-tag span { display: none; } .wl-tag b { font-size: 13px; } .wl-corner { display: none; } }",
  ].join("\n");

  function mount(holder, opts) {
    opts = opts || {};
    var W = scene(), camera = W.camera, renderer = W.renderer;
    var wrap = document.createElement("div");
    wrap.className = "wl";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Kies een planeet");
    var style = document.createElement("style");
    style.textContent = CSS;
    var bar = document.createElement("div");
    bar.className = "wl-bar";
    var corner = document.createElement("div");
    corner.className = "wl-corner";
    wrap.append(style, W.canvas, corner, bar);
    holder.appendChild(wrap);

    var items = [];
    (opts.places || []).forEach(function (p) {
      if (!BUILD[p.id] || (!SURF[p.id] && !LOWPOLY[p.id])) return;
      var P = W.planets[p.id] || (W.planets[p.id] = makePlanet(p.id));
      P.show = 0; P.hover = 0;
      W.root.add(P.outer);
      var t = document.createElement("button");
      t.type = "button";
      t.className = "wl-tag";
      t.style.setProperty("--glow", GLOWC[p.id]);
      var b = document.createElement("b"), s = document.createElement("span"), txt = document.createElement("div");
      b.textContent = p.title;
      s.textContent = p.sub || "";
      txt.append(b, s);
      if (p.cover) {   // the owner's cover picture; missing in the store build, then the label is text only
        var cov = document.createElement("img");
        cov.className = "wl-cov"; cov.alt = ""; cov.decoding = "async"; cov.draggable = false;
        cov.onerror = function () { cov.remove(); };
        cov.src = p.cover;
        t.appendChild(cov);
      }
      t.appendChild(txt);
      t.setAttribute("aria-label", p.title + (p.sub ? ": " + p.sub : ""));
      t.addEventListener("click", function () { choose(p.id); });
      t.addEventListener("mouseenter", function () { setHot(p.id); });
      t.addEventListener("mouseleave", function () { setHot(null); });
      t.addEventListener("focus", function () { setHot(p.id); });
      t.addEventListener("blur", function () { setHot(null); });
      wrap.appendChild(t);
      items.push({ id: p.id, P: P, tag: t, delay: items.length * 0.09 });
    });

    var alive = true, raf = 0, last = 0, clock = 0, hot = null, chosen = false;
    function choose(id) {
      if (chosen || !alive) return;
      chosen = true;
      setTimeout(function () { chosen = false; if (alive && opts.onOpen) opts.onOpen(id); }, REDUCED ? 0 : 160);
      var it = items.filter(function (x) { return x.id === id; })[0];
      if (it) it.P.hover = 1.6;
    }
    function setHot(id) {
      if (hot === id) return;
      hot = id;
      items.forEach(function (it) { if (it.id === id) it.tag.setAttribute("data-hot", "1"); else it.tag.removeAttribute("data-hot"); });
      if (id) wrap.setAttribute("data-hot", "1"); else wrap.removeAttribute("data-hot");
    }

    // layout: rows of planets that fit the screen; the camera stands still
    var SX = 3.35, SY = 3.4;
    function layout() {
      var a = camera.aspect || 1, n = items.length, cols = a >= 1.15 ? (n <= 4 ? n : 3) : a >= 0.75 ? 3 : 2;
      cols = Math.max(1, Math.min(cols, n));
      var rows = Math.ceil(n / cols);
      items.forEach(function (it, i) {
        var r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), c = i - r * cols;
        it.P.outer.position.set((c - (inRow - 1) / 2) * SX, ((rows - 1) / 2 - r) * SY - 0.12, 0);
      });
      var tan = Math.tan(camera.fov * Math.PI / 360), hh = rows * SY / 2 + 0.8, hw = cols * SX / 2 + 0.2;
      var dist = Math.max(hh / tan, hw / (tan * a));
      camera.position.set(0, 0, dist);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    }
    function size() {
      var w = wrap.clientWidth || 1, h = wrap.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      layout();
    }
    var ro = typeof ResizeObserver === "function" ? new ResizeObserver(size) : null;
    if (ro) ro.observe(wrap);
    size();

    // pointer: hover lifts a planet, a click opens it (the view itself never moves)
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), downAt = null;
    function pickAt(e) {
      var r = W.canvas.getBoundingClientRect();
      ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
      ray.setFromCamera(ndc, camera);
      var hits = ray.intersectObjects(items.map(function (it) { return it.P.hit; }), false);
      return hits.length ? hits[0].object.userData.place : null;
    }
    function onMove(e) { if (e.pointerType === "mouse") setHot(pickAt(e)); }
    function onDown(e) { downAt = { x: e.clientX, y: e.clientY }; }
    function onUp(e) {
      if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 10) { downAt = null; return; }
      downAt = null;
      var id = pickAt(e);
      if (id) choose(id);
    }
    function onLeave() { setHot(null); }
    W.canvas.addEventListener("pointermove", onMove);
    W.canvas.addEventListener("pointerdown", onDown);
    W.canvas.addEventListener("pointerup", onUp);
    W.canvas.addEventListener("pointerleave", onLeave);

    var v3 = new THREE.Vector3(), perf = { n: 0, t: 0 };
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; }
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      clock += dt;
      if (dt && !W.lite) {   // too slow here: drop the shadows and the extra pixels, once
        perf.n++; perf.t += dt;
        if (perf.n === 90 && perf.t / perf.n > 0.026) {
          W.lite = true;
          renderer.setPixelRatio(1);
          renderer.shadowMap.enabled = false;
          W.scene.traverse(function (o) { if (o.material) o.material.needsUpdate = true; });
          size();
        }
      }
      var w = wrap.clientWidth, h = wrap.clientHeight;
      items.forEach(function (it) {
        var P = it.P, adt = REDUCED ? 0 : dt;
        P.anim.forEach(function (fn) { fn(adt, now); });
        // pop in, one after the other
        var t = REDUCED ? 1 : Math.max(0, Math.min(1, (clock - it.delay) / 0.6)), pop = t < 1 ? 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) : 1;
        var target = hot === it.id ? 1 : 0;
        P.hover += (Math.max(target, P.hover > 1 ? P.hover - dt * 4 : target) - P.hover) * Math.min(1, dt * 10);
        var sc = Math.max(0.001, pop) * (1 + Math.min(1, P.hover) * 0.08);
        P.outer.scale.setScalar(sc);
        P.halo.material.uniforms.k.value = 0.45 + Math.min(1.5, P.hover) * 0.9;
        // label under the planet
        v3.set(P.outer.position.x, P.outer.position.y - RP * 1.32, 0).project(camera);
        it.tag.style.transform = "translate(" + Math.round((v3.x + 1) / 2 * w) + "px," + Math.round((1 - v3.y) / 2 * h) + "px) translateX(-50%)";
        if (t > 0.3) it.tag.setAttribute("data-in", "1");
      });
      renderer.render(W.scene, camera);
    }
    raf = requestAnimationFrame(frame);

    return {
      bar: bar,
      corner: corner,
      dispose: function () {
        alive = false;
        cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        W.canvas.removeEventListener("pointermove", onMove);
        W.canvas.removeEventListener("pointerdown", onDown);
        W.canvas.removeEventListener("pointerup", onUp);
        W.canvas.removeEventListener("pointerleave", onLeave);
        items.forEach(function (it) { W.root.remove(it.P.outer); });
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
    };
  }

  window.sscHubWorld = { supported: supported, mount: mount };
})();
