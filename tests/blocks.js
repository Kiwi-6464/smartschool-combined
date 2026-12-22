// Blokken (hub-arcade3.js): bag, spawn, collision, rotation with wall kicks, line clear and score, hold, gravity, game over. node tests/blocks.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { sscHubGames: {} };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-arcade3.js"), "utf8"))(win, {});
const B = win.sscHubGames.blocksTest, C = B.COLS;

// 7-bag: every group of 7 pieces holds each piece once
let st = B.newGame(7);
const seq = [st.cur.k].concat(st.queue.slice(0, 13));
assert.strictEqual(seq.slice(0, 7).sort().join(""), "IJLOSTZ", "first bag has all 7");
assert.strictEqual(seq.slice(7, 14).sort().join(""), "IJLOSTZ", "second bag has all 7");
// spawn: in the middle, in the hidden rows at the top
assert(st.cur.x === 3 && st.cur.y === 0, "spawns at x 3, y 0");
// rotation: four turns bring a piece back; O does not turn
["T", "L", "I"].forEach((k) => assert.deepStrictEqual(B.cells(k, 4), B.cells(k, 0), k + " rotates back"));
assert.deepStrictEqual(B.cells("O", 1), B.cells("O", 0), "O stays");
// walls: a piece cannot leave the board
st = B.newGame(1); let n = 0; while (B.move(st, -1)) n++;
assert(n <= 4 && !B.move(st, -1), "stops at the left wall");
assert(B.cells(st.cur.k, st.cur.r).every((p) => st.cur.x + p[0] >= 0), "all cells inside");
// wall kick: a vertical I against the right wall can still turn flat
st = B.newGame(1); st.cur = { k: "I", r: 1, x: 7, y: 5 };
assert(B.fits(st, "I", 1, 7, 5), "vertical I at the right wall");
assert(B.rotate(st, 1) && st.cur.r === 2 && B.cells("I", 2).every((p) => st.cur.x + p[0] < C), "I kicks off the wall");

// line clear: fill the bottom row except 4 cells, drop a flat I in the gap
st = B.newGame(3);
for (let x = 0; x < C; x++) if (x < 3 || x > 6) st.board[(B.ROWS - 1) * C + x] = 2;
st.cur = { k: "I", r: 0, x: 3, y: 0 };
const before = st.score, lines = B.hardDrop(st);
assert.strictEqual(lines, 1, "one line cleared");
assert(st.board.slice((B.ROWS - 1) * C).every((v) => v === 0), "bottom row empty after the clear");
assert.strictEqual(st.lines, 1);
assert(st.score - before === 100 + 2 * (B.ROWS - 2), "100 for the line + 2 per dropped row (got " + (st.score - before) + ")");
// four lines at once: 800 x level
st = B.newGame(3);
for (let y = B.ROWS - 4; y < B.ROWS; y++) for (let x = 0; x < C; x++) if (x !== 9) st.board[y * C + x] = 1;
st.cur = { k: "I", r: 1, x: 7, y: 0 };
const s4 = st.score; assert.strictEqual(B.hardDrop(st), 4, "four lines");
assert(st.score - s4 >= 800, "800 points for four");
// levels go up every 10 lines
st = B.newGame(3); st.lines = 9;
for (let x = 0; x < C; x++) if (x < 3 || x > 6) st.board[(B.ROWS - 1) * C + x] = 2;
st.cur = { k: "I", r: 0, x: 3, y: 0 }; B.hardDrop(st);
assert.strictEqual(st.level, 2, "level 2 after 10 lines");
assert(B.gravity(2) < B.gravity(1) && B.gravity(10) < 0.2, "gravity gets faster");

// hold: swap once per piece
st = B.newGame(9); const k0 = st.cur.k, k1 = st.queue[0];
assert(B.hold(st) && st.hold === k0 && st.cur.k === k1, "hold takes the current piece");
assert(!B.hold(st), "only once until the piece locks");
// pressing down never makes a piece jump: at most one row per frame, about 12 rows a second, also with time saved up
st = B.newGame(9); B.tick(st, 0.95, false);
{ const y0 = st.cur.y; let prev = y0; for (let i = 0; i < 30; i++) { B.tick(st, 1 / 60, true); assert(st.cur.y - prev <= 1, "soft drop jumped " + (st.cur.y - prev) + " rows"); prev = st.cur.y; } assert(prev - y0 >= 5 && prev - y0 <= 7, "soft drop speed " + (prev - y0)); }
// soft drop and gravity lock: a piece left alone falls and locks after half a second on the ground
st = B.newGame(4); const k = st.cur.k;
let locked = -1; for (let i = 0; i < 40 * 60 && locked < 0; i++) locked = B.tick(st, 1 / 60, false);
assert(locked === 0 && st.board.some((v) => v), "piece locked on the floor");
assert(st.cur.k !== undefined && st.cur.y === 0, "next piece spawned");
// ghost = where a hard drop lands
st = B.newGame(5); const gy = B.ghostY(st); B.softDrop(st); assert.strictEqual(B.ghostY(st), gy, "ghost does not move with the piece");
// game over when the spawn is blocked
st = B.newGame(6);
for (let y = 0; y < 4; y++) for (let x = 0; x < C; x++) st.board[y * C + x] = (x + y) % 2 ? 1 : 0;
st.cur = { k: "O", r: 0, x: 0, y: 10 }; B.lock(st);
assert(st.over, "blocked spawn = game over");
console.log("blocks: ok");
