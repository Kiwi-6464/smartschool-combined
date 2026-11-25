// cleanWeekend (background.js): only the current/previous weekend, one match per player, card rests capped at start + 9 days. node tests/weekend.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const dir = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(dir, "background.js"), "utf8");
const a = src.indexOf("function cleanWeekend"), b = src.indexOf("/**\n * Stores a weekend exactly once");
assert(a > 0 && b > a, "markers not found in background.js");
const ctx = { self: {}, globalThis: null, ID_RX: /^[A-Za-z0-9_-]{1,64}$/, Date, Number, Object, String };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir, "league.js"), "utf8"), ctx);
ctx.self.sscLeague = ctx.sscLeague;
vm.runInContext(src.slice(a, b), ctx);
const L = ctx.sscLeague, clean = (w, d) => ctx.cleanWeekend(w, d);
const start = L.weekendStart ? L.weekendStart(new Date()) : null;
const sat = new Date(); sat.setHours(0, 0, 0, 0); sat.setDate(sat.getDate() - ((sat.getDay() + 6) % 7) + 5);
const wk = L.weekId(sat), until = sat.getTime() + 9 * 86400000;
const row = (u1, u2, extra) => Object.assign({ user1: u1, user2: u2, score1: 3, score2: 1, lineup1: { c1: until }, lineup2: { c2: until } }, extra);
const good = () => ({ weekend: wk, start: sat.getTime(), matches: { m1: row("a", "b"), m2: row("c", "d") } });

assert(clean(wk, good()), "a normal weekend passes");
let w = good(); w.matches.m2 = row("a", "d");
assert.strictEqual(clean(wk, w), null, "a player in two matches is refused");
w = good(); w.bye = "a";
assert.strictEqual(clean(wk, w), null, "the bye player cannot also play");
w = good(); w.matches.m1.lineup1 = { c1: until + 40 * 86400000 };
assert.strictEqual(clean(wk, w), null, "a far-future card rest is refused");
const future = new Date(sat.getTime() + 60 * 86400000), fw = L.weekId(future);
assert.strictEqual(clean(fw, { weekend: fw, start: future.getTime(), matches: { m1: row("a", "b") } }), null, "a future weekend is refused");
assert.strictEqual(clean("2099-W01", Object.assign(good(), { weekend: "2099-W01" })), null, "a weekId that is not the start's week is refused");
console.log("weekend ok");
