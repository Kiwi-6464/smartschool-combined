// Mijnenveger (hub-arcade3.js): safe first click, correct counts, flood fill, flags, chording, win and loss. node tests/sweeper.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { sscHubGames: {} };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-arcade3.js"), "utf8"))(win, {});
const M = win.sscHubGames.sweeperTest;

for (let seed = 1; seed <= 200; seed++) {
  for (const L of M.LEVELS) {
    const g = M.newGame(L.cols, L.rows, L.mines, seed);
    const first = (seed * 7) % (L.cols * L.rows);
    M.open(g, first);
    // the first click and its neighbours never hold a mine, and the right number of mines was laid
    assert(!g.over || g.won, "first click is safe (seed " + seed + ")");
    assert(!g.mine[first], "no mine on the first cell");
    M.around(g, first, (j) => assert(!g.mine[j], "no mine next to the first cell"));
    assert.strictEqual(g.mine.reduce((a, b) => a + b, 0), L.mines, "mine count");
    // every number equals the mines around it
    for (let i = 0; i < g.mine.length; i++) { let c = 0; M.around(g, i, (j) => (c += g.mine[j])); assert.strictEqual(g.near[i], c, "count at " + i); }
    // the first cell is a zero, so the flood fill opened more than one cell, and never a mine
    assert.strictEqual(g.near[first], 0);
    assert(g.opened > 1, "flood fill opened an area");
    for (let i = 0; i < g.mine.length; i++) if (g.open[i]) assert(!g.mine[i], "flood never opens a mine");
  }
}

// flags block opening; a flag can be removed
let g = M.newGame(9, 9, 10, 5);
M.open(g, 40);
const closed = g.open.findIndex((o, i) => !o && !g.mine[i]);
M.flag(g, closed);
M.open(g, closed);
assert(!g.open[closed], "a flagged cell does not open");
M.flag(g, closed);
assert(!g.flag[closed], "flag toggles off");

// solving: open every safe cell -> won, score counts the mines
g = M.newGame(9, 9, 10, 9);
M.open(g, 0);
for (let i = 0; i < 81; i++) if (!g.mine[i]) M.open(g, i);
assert(g.won && g.over, "all safe cells open = won");
assert.strictEqual(M.score(g), 71 + 100);

// chording: flags around a number match -> its other neighbours open; a wrong flag loses
g = M.newGame(9, 9, 10, 3);
M.open(g, 40);
let num = -1;
for (let i = 0; i < 81 && num < 0; i++) {
  if (!g.open[i] || !g.near[i]) continue;
  let hidden = 0; M.around(g, i, (j) => { if (!g.open[j] && !g.mine[j]) hidden++; });
  if (hidden) num = i;
}
assert(num >= 0, "found a number with closed safe neighbours");
M.around(g, num, (j) => { if (g.mine[j]) M.flag(g, j); });
M.open(g, num);
M.around(g, num, (j) => { if (!g.mine[j]) assert(g.open[j], "chord opened the safe neighbours"); });
assert(!g.over || g.won, "a correct chord never loses");

g = M.newGame(9, 9, 10, 3);
M.open(g, 40);
const mineCell = g.mine.findIndex((m) => m);
M.open(g, mineCell);
assert(g.over && !g.won && g.boom === mineCell, "opening a mine loses");
const before = g.opened;
M.open(g, g.mine.findIndex((m, i) => !m && !g.open[i]));
assert.strictEqual(g.opened, before, "nothing opens after the game is over");

console.log("sweeper: all tests passed");
