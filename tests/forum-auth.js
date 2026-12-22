// The forum when the anonymous Firebase sign-in fails: the student sees why, and the next try does not wait out the 5 minute pause. node tests/forum-auth.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const dir = path.join(__dirname, "..");

let signInFails = true, signUps = 0;
const posted = [];
const fakeFetch = async (url, init) => {
  const u = String(url), res = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body), json: async () => body });
  if (u.indexOf("identitytoolkit") !== -1) {
    signUps++;
    return signInFails ? res(400, { error: { message: "TOO_MANY_ATTEMPTS_TRY_LATER" } }) : res(200, { idToken: "tok", refreshToken: "ref", localId: "uid-1", expiresIn: "3600" });
  }
  if (init && init.method === "POST") { posted.push(u); return res(200, { name: "-P00001" }); }
  return res(200, null);
};
const listeners = [], storage = {};
const sandbox = { console: { log() {}, warn() {}, error: console.error }, JSON, Promise, Date, Math, Object, Array, String, Number, isFinite, setTimeout, clearTimeout, URL, encodeURIComponent, decodeURIComponent, fetch: fakeFetch,
  chrome: { runtime: { onMessage: { addListener: (f) => listeners.push(f) }, onInstalled: { addListener() {} }, getManifest: () => ({ version: "9.9.9" }), lastError: null },
    storage: { local: { get: (k, cb) => cb(Object.fromEntries([].concat(k).map((x) => [x, storage[x]]))), set: (o) => Object.assign(storage, o) }, onChanged: { addListener() {} } }, scripting: {} } };
sandbox.self = sandbox;
sandbox.importScripts = (f) => { if (f === "firebase-config.js") throw new Error("not read in tests"); vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), sandbox, { filename: f }); };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(dir, "background.js"), "utf8"), sandbox, { filename: "background.js" });
const send = (msg) => new Promise((resolve) => { listeners.forEach((f) => f(msg, {}, resolve)); });
const post = () => send({ type: "ssc:forumPost", kind: "levels", userId: "4005_1_0", className: "5D-TWE", name: "Lotte", title: "Mijn level", data: { v: 2, o: "s6,0;s14,0;s15,0", p: 0 } });

(async () => {
  await new Promise((r) => setTimeout(r, 30));   // the startup install ping fails too and starts the pause
  const before = signUps;
  let r = await post();
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error, "network");
  assert.strictEqual(r.detail, "TOO_MANY_ATTEMPTS_TRY_LATER", "the reason is passed on");
  assert(signUps > before, "a post tries to sign in again even in the 5 minute pause");
  assert.strictEqual(posted.length, 0, "nothing was written");
  signInFails = false;
  r = await post();
  assert(r.ok && r.id, "the next try works at once: " + JSON.stringify(r));
  assert.strictEqual(posted.length, 1);
  console.log("forum-auth: ok");
})().catch((e) => { console.error(e); process.exit(1); });
