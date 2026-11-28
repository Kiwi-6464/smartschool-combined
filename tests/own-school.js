// background.js keeps class and name only for balances saved from the owner's school: check the host test on its own
const fs = require("fs"), assert = require("assert");
const src = fs.readFileSync(__dirname + "/../background.js", "utf8");
const a = src.indexOf("var OWN_SCHOOL_HOST"), b = src.indexOf("function cleanState");
const fromOwnSchool = new Function(src.slice(a, b) + "; return fromOwnSchool;")();
assert(fromOwnSchool({ url: "https://dbh.smartschool.be/results" }), "a page of the school");
assert(fromOwnSchool({ tab: { url: "https://dbh.smartschool.be/" } }), "the tab of the school");
assert(!fromOwnSchool({ url: "https://klimop.smartschool.be/" }), "another school");
assert(!fromOwnSchool({ url: "https://dbh.smartschool.be.evil.example/" }), "a look-alike host");
assert(!fromOwnSchool({ url: "chrome-extension://abc/hub.html" }) && !fromOwnSchool(null) && !fromOwnSchool({}), "no page");
console.log("own-school: ok");
