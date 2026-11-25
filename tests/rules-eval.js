// Tiny evaluator for the Realtime Database rule strings we use in economies (not a full rules engine; it only knows the calls used there).
// evalRule(ruleString, { data, newData, uid, admin, now, key }) -> boolean. data / newData are plain objects or null.
module.exports = function evalRule(rule, c) {
  const js = rule
    .replace(/\$userId\.matches\((\/.*?\/)\)/g, "$1.test(key)")
    .replace(/newData\.hasChildren\(\[(.*?)\]\)/g, "hc(newData,[$1])")
    .replace(/root\.child\('admins'\)\.child\(auth\.uid\)\.val\(\)/g, "admin")
    .replace(/(newData|data)\.child\('(\w+)'\)\.exists\(\)/g, "ex($1,'$2')")
    .replace(/(newData|data)\.child\('(\w+)'\)\.isNumber\(\)/g, "isnum($1,'$2')")
    .replace(/(newData|data)\.child\('(\w+)'\)\.val\(\)/g, "val($1,'$2')")
    .replace(/(!?)data\.exists\(\)/g, "$1(data!==null)");
  if (/\.child\(|\.val\(|\.exists\(/.test(js)) throw new Error("rule uses a call the evaluator does not know: " + js.slice(0, 200));
  const fn = new Function("data", "newData", "auth", "now", "admin", "key", "hc", "ex", "isnum", "val", "return !!(" + js + ");");
  const ex = (o, k) => !!o && o[k] !== undefined && o[k] !== null;
  return fn(c.data, c.newData, { uid: c.uid }, c.now, c.admin === true, c.key || "u1",
    (o, keys) => keys.every((k) => ex(o, k)), ex, (o, k) => ex(o, k) && typeof o[k] === "number", (o, k) => (o ? o[k] : undefined));
};
