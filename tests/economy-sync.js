// Checks the coin sync rule from hub.js: an admin edit (newer adminSetAt) survives a page refresh.
// Also checks the coin protections: only trusted clicks earn coins, a tampered balance is cut back to what the database rules allow, and an admin's unlimited balance never runs out.
// Runs the real code slice between two markers in hub.js against a fake server. node tests/economy-sync.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "hub.js"), "utf8");
const evalRule = require("./rules-eval.js"), rules = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "database.rules.json"), "utf8")).rules;
const a = src.indexOf("var ARCADE_KEY");
const b = src.indexOf("/* The farm spends the same coins");
assert(a > 0 && b > a, "markers not found in hub.js");
const slice = src.slice(a, b);

function run(local, server, host) {
  const listeners = {};
  const document = { addEventListener(t, fn) { listeners[t] = fn; }, querySelector() { return null; } };
  const store = { sscUserEconomy_u1: local };
  const db = { economies: { u1: server } };
  const chrome = { runtime: { lastError: null, sendMessage(msg, cb) {
    if (msg.type === "ssc:stateGet") return setTimeout(() => cb({ ok: true, state: db.economies.u1 || null }), 0);
    // the real rules (database.rules.json, economies): owner account only, adminSetAt/unlimited echoed, growth bounded by the credit bucket
    const old = db.economies.u1, n = Object.assign({}, msg.state, { authUid: "A" }), refuse = () => setTimeout(() => cb({ ok: false, error: "http", status: 401 }), 0);
    const r = rules.economies.$userId, c = { data: old || null, newData: n, uid: "A", now: Date.now(), key: "u1" };
    if (!evalRule(r[".write"], c) || !evalRule(r[".validate"], c)) return refuse();
    db.economies.u1 = n; setTimeout(() => cb({ ok: true }), 0);
  } } };
  const make = new Function("chrome", "storageGet", "storageSet", "userKeySuffix", "document", "fmt", "window", "location",
    slice + "; return { loadArcade: loadArcade, saveArcade: saveArcade, coinTake: coinTake, coinGive: coinGive, giveFromOutside: giveFromOutside, get: function () { return arcade; }, set: function (c) { arcade.coins = c; } };");
  const api = make(chrome, (keys) => Promise.resolve(Object.fromEntries(keys.map((k) => [k, store[k]]))), (k, v) => { store[k] = v; }, () => Promise.resolve("u1"), document, (n) => String(n), { sscClassAccess: () => Promise.resolve({ className: "5D-TWE" }) }, { hostname: host || "x.smartschool.be" });
  api.gesture = (trusted) => { ["pointerdown", "keydown", "click"].forEach((t) => listeners[t]({ isTrusted: trusted })); };
  return { api, db };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // 1) admin lowered the coins on the server (newer adminSetAt) while this device has a newer updatedAt: server wins after refresh
  let t = run({ coins: 900, peak: 900, updatedAt: 5000, adminSetAt: 0 }, { coins: 50, peak: 900, updatedAt: 1000, adminSetAt: 9000 });
  await t.api.loadArcade(); await wait(20);
  assert.strictEqual(t.api.get().coins, 50, "admin value must win after refresh");
  assert.strictEqual(t.db.economies.u1.coins, 50, "server must keep the admin value");

  // 2) no admin edit: the newer device still wins (old behaviour kept)
  t = run({ coins: 900, peak: 900, updatedAt: 5000, adminSetAt: 0 }, { coins: 50, peak: 900, updatedAt: 1000 });
  await t.api.loadArcade(); await wait(20);
  assert.strictEqual(t.api.get().coins, 900, "device with newer updatedAt keeps its coins when no admin edit");

  // 3) admin edits while the page is open: the next save adopts it instead of overwriting it
  t = run({ coins: 900, peak: 900, updatedAt: 5000, adminSetAt: 0 }, { coins: 900, peak: 900, updatedAt: 5000, adminSetAt: 0 });
  await t.api.loadArcade(); await wait(20);
  t.db.economies.u1 = { coins: 7, peak: 900, updatedAt: 6000, adminSetAt: 8000 };
  t.api.set(950); t.api.saveArcade(); await wait(400);
  assert.strictEqual(t.api.get().coins, 7, "open page must adopt the admin value on its next save");
  assert.strictEqual(t.db.economies.u1.coins, 7, "server must keep the admin value");

  // 4) a balance edited in browser storage is NOT cut back (nobody loses coins); the database only gets what the credit bucket allows
  const now = Date.now();
  t = run({ coins: 1e12, peak: 1e12, updatedAt: now, adminSetAt: 0 }, { coins: 1000, peak: 1000, updatedAt: now - 1000, authUid: "A" });
  await t.api.loadArcade(); await wait(50);
  assert.strictEqual(t.api.get().coins, 1e12, "the local balance is never cut back");
  assert(t.db.economies.u1.coins <= 1000 + 5000000 + 200 && t.db.economies.u1.coins > 1000, "the database got at most one bucket, got " + t.db.economies.u1.coins);
  assert.strictEqual(t.db.economies.u1.cls, "5D-TWE", "the class goes with the balance (admin board class picker)");

  // 5) a big honest win fits in the bucket at once (all on black), and a different account cannot write the balance at all
  t = run({ coins: 1000000, peak: 1000000, updatedAt: now - 5000, adminSetAt: 0 }, { coins: 1000000, peak: 1000000, updatedAt: now - 5000, authUid: "A" });
  await t.api.loadArcade(); await wait(20);
  t.api.set(2000000); t.api.saveArcade(); await wait(400);
  assert.strictEqual(t.db.economies.u1.coins, 2000000, "doubling 1 million right after a save is accepted");
  // repeating wins empties the bucket: the database stops at about one bucket, the player keeps everything locally
  t = run({ coins: 1000, peak: 1000, updatedAt: now, adminSetAt: 0 }, { coins: 1000, peak: 1000, updatedAt: now - 1000, authUid: "A" });
  await t.api.loadArcade(); await wait(20);
  for (let i = 0; i < 8; i++) { t.api.set(t.api.get().coins + 1000000); t.api.saveArcade(); await wait(300); }
  assert.strictEqual(t.api.get().coins, 1000 + 8000000, "the player keeps every coin locally");
  assert(t.db.economies.u1.coins <= 1000 + 5000000 + 1500, "the database stops near one bucket, got " + t.db.economies.u1.coins);
  t = run({ coins: 1000, peak: 1000, updatedAt: now, adminSetAt: 0 }, { coins: 1000, peak: 1000, updatedAt: now - 1000, authUid: "SOMEONE-ELSE" });
  await t.api.loadArcade(); t.api.set(1200); t.api.saveArcade(); await wait(400);
  assert.strictEqual(t.db.economies.u1.coins, 1000, "another account cannot overwrite a balance it does not own");
  // a record from an older version (no credit field) accepts growth at the base rate only, and omitting credit cannot reset a used bucket
  const legacy = { coins: 1000, updatedAt: now - 1000, authUid: "A", adminSetAt: 0, unlimited: 0 };
  const rc = { uid: "A", now, key: "u1", newData: { coins: 1000 + 100000, updatedAt: now, authUid: "A", adminSetAt: 0, unlimited: 0 } };
  assert.strictEqual(evalRule(rules.economies.$userId[".validate"], Object.assign({ data: legacy }, rc)), false, "an old client cannot jump +100000 without a credit");
  const used = Object.assign({}, legacy, { credit: 0 });
  rc.newData = { coins: 900, updatedAt: now, authUid: "A", adminSetAt: 0, unlimited: 0 };
  assert.strictEqual(evalRule(rules.economies.$userId[".validate"], Object.assign({ data: used }, rc)), false, "dropping the credit field does not refill the bucket");

  // 6) coins are only won after a real click or key press, never from synthetic events
  t = run({ coins: 1000, peak: 1000, updatedAt: now, adminSetAt: 0 }, null);
  await t.api.loadArcade(); await wait(20);
  assert.strictEqual(t.api.coinGive(500), false, "no coins without any user gesture");
  t.api.gesture(false);
  assert.strictEqual(t.api.coinGive(500), false, "a synthetic (untrusted) event does not count");
  t.api.gesture(true);
  assert.strictEqual(t.api.coinGive(500), true, "a real click lets the win through");
  assert.strictEqual(t.api.get().coins, 1500, "coins added");
  assert.strictEqual(t.api.coinTake(2000), false, "cannot spend more than you have");

  // 7) unlimited (set by the admin board): never runs out, nothing is added, stays unlimited after a refresh
  t = run({ coins: 5, peak: 5, updatedAt: 100, adminSetAt: 0 }, { coins: 1e15, peak: 1e15, updatedAt: 200, adminSetAt: 9000, unlimited: 1, authUid: "A" });
  await t.api.loadArcade(); await wait(20);
  t.api.gesture(true);
  assert.strictEqual(t.api.get().unlimited, 1, "unlimited is taken from the server");
  assert.strictEqual(t.api.coinTake(1e9), true, "spending works");
  assert.strictEqual(t.api.get().coins, 1e15, "an unlimited balance does not go down");
  assert.strictEqual(t.api.coinGive(50), false, "and does not go up either");
  // 7) a new student of the owner's school who never played: a starting balance with the class is stored (listed in the admin board)
  t = run(undefined, undefined, "dbh.smartschool.be");
  await t.api.loadArcade(); await wait(30);
  assert(t.db.economies.u1 && t.db.economies.u1.cls === "5D-TWE" && t.db.economies.u1.coins === 1000, "new student listed with class");
  // ... but not for another school, and never over coins that exist on either side
  t = run(undefined, undefined, "other.smartschool.be");
  await t.api.loadArcade(); await wait(30);
  assert(!t.db.economies.u1, "another school: nothing stored");
  t = run(undefined, { coins: 777, peak: 777, updatedAt: 1000, adminSetAt: 0, authUid: "A" }, "dbh.smartschool.be");
  await t.api.loadArcade(); await wait(30);
  assert.strictEqual(t.api.get().coins, 777, "the server balance is taken");
  assert(t.db.economies.u1.coins === 777 && t.db.economies.u1.cls === "5D-TWE", "the class is added, the coins stay");
  // 8) the coin script (console call of window.sscHubEconomy.give) leaves a mark; normal payouts do not
  t = run({ coins: 1000, peak: 1000, updatedAt: Date.now(), adminSetAt: 0 }, null);
  await t.api.loadArcade(); await wait(20);
  t.api.gesture(true);
  assert.strictEqual(t.api.giveFromOutside(500), true, "a chess win is paid");
  assert.strictEqual(t.api.get().cheatAt, 0, "and is not marked");
  t.api.giveFromOutside(1e300 - 1500);
  assert(t.api.get().cheatAt > 0 && t.api.get().cheatSum === 1e15, "the coin script is marked (sum capped at 1e15)");
  await wait(400);
  assert(t.db.economies.u1 && t.db.economies.u1.cheatAt > 0, "the mark reaches the database");
  t.api.set(1000); const mark = t.api.get().cheatAt;
  t.api.giveFromOutside(10);
  assert.strictEqual(t.api.get().cheatAt, mark, "the first moment is kept");
  console.log("economy-sync: ok");
})().catch((e) => { console.error(e); process.exit(1); });
