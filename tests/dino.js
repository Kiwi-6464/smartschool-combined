// Dino (hub-arcade3.js): jump arc, ducking, collision, spawning, speed, and a simple bot that must survive. node tests/dino.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { sscHubGames: {} };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-arcade3.js"), "utf8"))(win, {});
const D = win.sscHubGames.dinoTest;

// a jump goes up and comes back to the ground
let g = D.newGame(1), top = 0;
D.step(g, 0.008, { jump: true });
assert(!g.ground && g.vy > 0, "a press on the ground jumps");
for (let i = 0; i < 200 && !g.ground; i++) { D.step(g, 0.008, { jump: true }); top = Math.max(top, g.y); g.obs = []; }
assert(g.ground && g.y === 0 && top > 90 && top < 120, "full jump lands again, apex " + top.toFixed(1));
// let go early = a lower hop
g = D.newGame(1); let low = 0;
D.step(g, 0.008, { jump: true });
for (let i = 0; i < 200 && !g.ground; i++) { D.step(g, 0.008, { jump: false }); low = Math.max(low, g.y); g.obs = []; }
assert(low < top * 0.7, "short hop is lower (" + low.toFixed(1) + ")");
// holding the button does not jump again
g = D.newGame(1); for (let i = 0; i < 200; i++) { D.step(g, 0.008, { jump: true }); g.obs = []; }
assert(g.jumps === 1, "holding = one jump");

// collision: a cactus in front kills a runner that does nothing; ducking passes under a middle bird, standing does not
g = D.newGame(2); g.obs = [{ k: "cactus", x: 60, y: D.GROUND - 34, w: 17, h: 34 }]; g.next = 1e9;
D.step(g, 0.008, {});
assert(g.over, "running into a cactus ends the game");
const bird = () => ({ k: "bird", x: 40, y: D.LANES[1], w: 44, h: 28 });
g = D.newGame(3); g.obs = [bird()]; g.next = 1e9; D.step(g, 0.001, { duck: true });
assert(!g.over, "ducking under a middle bird is safe");
g = D.newGame(3); g.obs = [bird()]; g.next = 1e9; D.step(g, 0.001, {});
assert(g.over, "standing up into a middle bird is not");
g = D.newGame(3); g.obs = [{ k: "bird", x: 40, y: D.LANES[2], w: 44, h: 28 }]; g.next = 1e9; D.step(g, 0.001, {});
assert(!g.over, "a high bird flies over a standing runner");

// it gets faster, up to a cap; obstacles never spawn closer than about half a second apart
g = D.newGame(4); for (let i = 0; i < 125 * 120; i++) { D.step(g, 1 / 120, {}); g.obs = []; g.over = false; }
assert(g.speed === 780, "speed is capped at 780");
g = D.newGame(5); const xs = [];
for (let i = 0; i < 60 * 120; i++) { const n = g.obs.length; D.step(g, 1 / 120, {}); g.over = false; if (g.obs.length > n) xs.push(g.score * 10); }
for (let i = 1; i < xs.length; i++) assert(xs[i] - xs[i - 1] > 200, "spawn gap " + (xs[i] - xs[i - 1]).toFixed(0));

// a simple bot (jump at cacti and low birds when they come close, duck for middle birds) reaches 1500 points on several seeds
for (const seed of [11, 22, 33, 44, 55]) {
  g = D.newGame(seed);
  let n = 0;
  while (!g.over && g.score < 1500 && n++ < 400000) {
    const box = D.box(g), ahead = g.obs.filter((o) => o.x + o.w > box.x).sort((a, b) => a.x - b.x)[0];
    let inp = {};
    if (ahead) {
      const dist = ahead.x - (box.x + box.w), mid = ahead.k === "bird" && ahead.y === D.LANES[1], high = ahead.k === "bird" && ahead.y === D.LANES[2];
      if (mid && dist < g.speed * 0.25) inp = { duck: true };
      else if (!high && !mid && dist < g.speed * 0.12 + 10) inp = { jump: true };
      else if (!g.ground) inp = { jump: true };
    }
    D.step(g, 1 / 120, inp);
  }
  assert(!g.over, "bot survives seed " + seed + " (died at " + Math.floor(g.score) + ")");
}
// pressing jump up to 0.1 s before landing still jumps; earlier than that does not
for (const [early, want] of [[0.07, 2], [0.2, 1]]) {
  g = D.newGame(6);
  const land = () => (g.vy + Math.sqrt(g.vy * g.vy + 2 * 2400 * g.y)) / 2400; // seconds until the ground
  D.step(g, 1 / 120, { jump: true });
  while (g.vy > 0 || land() > early) { g.obs = []; D.step(g, 1 / 120, { jump: g.vy > 0 }); }
  for (let i = 0; i < 40; i++) { g.obs = []; D.step(g, 1 / 120, { jump: i < 3 }); }
  assert(g.jumps === want, "jump buffer " + early + " s: " + g.jumps + " jumps");
}
console.log("dino: ok");
