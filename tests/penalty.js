// Penalties: the tamper evidence in admin.js, the penalty in the league table (league.js) and the rules for penalties/economies. node tests/penalty.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const dir = path.join(__dirname, "..");
const adm = fs.readFileSync(path.join(dir, "admin.js"), "utf8");
const tamper = new Function(adm.slice(adm.indexOf("function tamper"), adm.indexOf("/* tamper:end */")) + "; return tamper;")();
assert.strictEqual(tamper({ coins: 900, peak: 1000 }), "", "balance below the peak is fine");
assert.strictEqual(tamper({ coins: 1000, peak: 1000 }), "", "balance equal to the peak is fine");
assert.strictEqual(tamper({ coins: 50, peak: 0 }), "", "an old record without a peak is never flagged");
assert.strictEqual(tamper({ coins: 1e15, peak: 1e15, unlimited: 1 }), "", "unlimited is never flagged");
assert(tamper({ coins: 9000, peak: 1000 }), "a balance above its own peak is flagged");

const pace = new Function(adm.slice(adm.indexOf("function pace"), adm.indexOf("/* rate:end */")) + "; return pace;")();
assert.strictEqual(pace(null, { coins: 9e9, peak: 9e9 }, 1e6), 0, "no baseline, no pace");
assert.strictEqual(pace({ coins: 0, peak: 0, t: 0 }, { coins: 9e9, peak: 9e9 }, 599000), 0, "a baseline younger than 10 minutes is ignored");
assert.strictEqual(pace({ coins: 0, peak: 0, t: 0 }, { coins: 6000, peak: 6000 }, 600000), 10, "6000 coins in 10 minutes = 10 per second");
assert.strictEqual(pace({ coins: 5000, peak: 5000, t: 0 }, { coins: 100, peak: 5000 }, 3600000), 0, "spending is not earning");

const ctx = { globalThis: null, Date, Number, Object, String, Math };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir, "league.js"), "utf8"), ctx);
const L = ctx.sscLeague;
const members = { a: { displayName: "A" }, b: { displayName: "B" } };
const matches = { "2026-W01": { matches: { m1: { user1: "a", user2: "b", score1: 5, score2: 1 } } } };
let rows = L.standings(members, matches, {});
assert.strictEqual(rows[0].userId, "a"); assert.strictEqual(rows[0].points, 3);
rows = L.standings(members, matches, { a: { points: 4 } });
assert.strictEqual(rows[0].userId, "b", "a penalty can drop a player in the table");
assert.strictEqual(rows.find((r) => r.userId === "a").points, -1); assert.strictEqual(rows.find((r) => r.userId === "a").penalty, 4);
assert.strictEqual(L.standings(members, matches, { a: { points: -9 } }).find((r) => r.userId === "a").points, 3, "a negative or nonsense penalty is ignored");

const rules = JSON.parse(fs.readFileSync(path.join(dir, "database.rules.json"), "utf8")).rules;
assert(rules.economies[".read"].includes("admins"), "only an admin may list all economies");
assert(rules.leagues.$class.penalties.$userId[".write"].includes("admins"), "only an admin may write a penalty");
console.log("penalty ok");
