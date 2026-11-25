// Owner messages (background.js announceGet): every message for this student comes through, also more than 5,
// ids the device already closed are skipped, and other students' messages never arrive. node tests/announce.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const vm = require("vm");
const db = {};
function dbPath(url) { return decodeURIComponent(new URL(url).pathname).replace(/^\/|\.json$/g, "").split("/").filter(Boolean); }
function dbGet(parts) { let n = db; for (const k of parts) { if (n == null || typeof n !== "object") return null; n = n[k]; } return n === undefined ? null : n; }
function dbSet(parts, v) { let n = db; parts.slice(0, -1).forEach((k) => { if (typeof n[k] !== "object" || n[k] === null) n[k] = {}; n = n[k]; }); if (v === null) delete n[parts[parts.length - 1]]; else n[parts[parts.length - 1]] = v; }
let push = 0;
const fakeFetch = async (url, init) => {
  const u = String(url), res = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body), json: async () => body });
  if (u.indexOf("identitytoolkit") !== -1) return res(200, { idToken: "tok", refreshToken: "ref", localId: "uid-1", expiresIn: "3600" });
  const parts = dbPath(u), body = init.body ? JSON.parse(init.body) : undefined;
  if (init.method === "GET") return res(200, dbGet(parts));
  if (init.method === "POST") { const id = "-P" + String(++push).padStart(5, "0"); dbSet(parts.concat(id), body); return res(200, { name: id }); }
  if (init.method === "PUT") { dbSet(parts, body); return res(200, body); }
  if (init.method === "DELETE") { dbSet(parts, null); return res(200, null); }
  return res(400, null);
};
const listeners = [], storage = {};
const sandbox = { console, JSON, Promise, Date, Math, Object, Array, String, Number, isFinite, setTimeout, clearTimeout, URL, encodeURIComponent, decodeURIComponent, fetch: fakeFetch,
  chrome: { runtime: { onMessage: { addListener: (f) => listeners.push(f) }, onInstalled: { addListener() {} }, lastError: null }, storage: { local: { get: (k, cb) => cb(Object.fromEntries([].concat(k).map((x) => [x, storage[x]]))), set: (o) => Object.assign(storage, o) } }, scripting: {} } };
sandbox.self = sandbox;
sandbox.importScripts = (f) => { if (f === "firebase-config.js") throw new Error("not read in tests"); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), sandbox, { filename: f }); };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8"), sandbox, { filename: "background.js" });
const send = (msg) => new Promise((resolve) => { let handled = false; listeners.forEach((l) => { if (l(msg, {}, resolve) === true) handled = true; }); if (!handled) resolve("unhandled"); });

(async () => {
  const now = Date.now();
  for (let i = 0; i < 8; i++) dbSet(["announcements", "-A" + i], { title: "Bericht " + i, body: "tekst", createdAt: now - 1000 * (8 - i), toAll: true });
  dbSet(["announcements", "-Bme"], { title: "Voor mij", body: "x", createdAt: now - 500, toAll: false, toIds: { u1: true } });
  dbSet(["announcements", "-Bother"], { title: "Voor een ander", body: "x", createdAt: now - 400, toAll: false, toIds: { u2: true } });
  dbSet(["announcements", "-Old"], { title: "Oud", body: "x", createdAt: now - 40 * 864e5, toAll: true });
  let r = await send({ type: "ssc:announceGet", userId: "u1", since: now - 30 * 864e5, skip: [] });
  assert(r.ok, "announceGet works");
  const ids = r.items.map((x) => x.id);
  assert.strictEqual(ids.length, 9, "all 8 broadcasts + 1 personal (no cap at 5), got " + ids.length);
  assert(ids.indexOf("-Bother") === -1 && ids.indexOf("-Old") === -1, "no messages for others, nothing older than the window");
  assert.strictEqual(ids.slice(0, 2).join(","), "-A0,-A1", "oldest first");
  r = await send({ type: "ssc:announceGet", userId: "u1", since: now - 30 * 864e5, skip: ["-A0", "-A1", "-A2", "-Bme"] });
  assert.strictEqual(r.items.length, 5, "closed ids are skipped");
  // a student whose clock runs ahead still gets a message the owner sent "earlier": since is a window, not the last time seen
  r = await send({ type: "ssc:announceGet", userId: "u1", since: now - 14 * 864e5, skip: [] });
  assert(r.items.some((x) => x.id === "-A7"), "clock skew does not hide a message");
  r = await send({ type: "ssc:announceGet", userId: "bad id!", since: 0 });
  assert(!r.ok, "a bad user id is refused");
  console.log("announce: ok");
})().catch((e) => { console.error(e); process.exit(1); });
