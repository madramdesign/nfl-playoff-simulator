// The source list (shared/sources.json, DEC-053): the code may use only what is on it, and what may not be saved is not.
// No network. Run: node test/sources.test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const R = JSON.parse(fs.readFileSync(path.join(root, "shared/sources.json"), "utf8"));
const { createFabric } = require("../lib/fabric"), { savedFabric } = require("../scripts/fabric-snapshot.js");
const byId = new Map(R.sources.map((s) => [s.id, s]));
const tests = []; const test = (n, f) => tests.push([n, f]);
const noNet = async () => { throw new Error("no network in tests"); };

// Pure: outside addresses in a file's text that no entry covers. An address must start with a listed one, up to a
// boundary, so "…/injuries/" does not let in another nflverse dataset. Only addresses written out whole can be seen.
const LISTED = R.sources.flatMap((s) => s.addresses || []).concat(R.notData.map((x) => x.address));
function unlisted(text, listed = LISTED) {
  const urls = (text.match(/https?:\/\/[^\s"'`<>)\\]+/g) || []).map((u) => u.replace(/[.,;:]+$/, ""));
  const host = /^https?:\/\/(localhost|[\w-]+(\.[\w-]+)+)(?=[/:?#]|$)/;   // anything else is a pattern or is put together from parts
  return urls.filter((u) => host.test(u) && !listed.some((a) => u.startsWith(a) && (/[/=?]$/.test(a) || u.length === a.length || /[/?:#&]/.test(u[a.length]))));
}
function codeFiles(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? codeFiles(dir + "/" + e.name) : /\.(js|py|sh|html|yml)$/.test(e.name) ? [dir + "/" + e.name] : []);
}

test("every source the fabric can use is on the list, with the same scope, and the list has none that is gone", () => {
  const f = createFabric({ scopes: ["public", "local"], savedWeather: true, cacheDir: null, fetchImpl: noNet }), used = f.health().sources;
  for (const [id, s] of Object.entries(used)) { assert.ok(byId.has(id), id + " is not in shared/sources.json"); assert.strictEqual(byId.get(id).scope, s.scope, id + ": scope"); }
  const gone = R.sources.filter((s) => s.used === "fabric" && s.id !== "espn-summary" && !used[s.id]).map((s) => s.id);   // the game summary is made per game, when asked for
  assert.deepStrictEqual(gone, []);
});
test("every outside address in the code is on the list", () => {
  const files = ["lib", "scripts", "mcp", "src", ".github/workflows"].flatMap(codeFiles).concat("server.js"), bad = [];
  assert.ok(files.length > 50, "the search found the code: " + files.length);
  for (const f of files) for (const u of unlisted(fs.readFileSync(path.join(root, f), "utf8"))) bad.push(f + ": " + u);
  assert.deepStrictEqual(bad, []);
});
test("the address check notices a new source, a new nflverse dataset and a look-alike host", () => {
  const nv = "https://github.com/nflverse/nflverse-data/releases/download/";
  assert.strictEqual(unlisted('get("https://api.example.com/v1/scores")').length, 1); assert.strictEqual(unlisted('"' + nv + 'contracts/contracts.csv"').length, 1);
  assert.strictEqual(unlisted('"https://api.weather.gov.example.com/points"').length, 1);
  assert.strictEqual(unlisted('"https://api.weather.government/x"').length, 1); assert.deepStrictEqual(unlisted('"' + nv + 'injuries/injuries_2026.csv"'), []);
});
test("each entry is complete, and no fact has a leader that may not lead", () => {
  const day = /^\d{4}-\d{2}-\d{2}$/; assert.strictEqual(byId.size, R.sources.length, "no id twice");
  for (const s of R.sources) {
    for (const k of ["name", "provider", "origin", "credit"]) assert.ok(typeof s[k] === "string" && s[k], s.id + ": " + k);
    assert.ok(["fabric", "build", "manual"].includes(s.used) && ["public", "local"].includes(s.scope) && R.labelMeans[s.label] && R.keepMeans[s.keep], s.id + ": used, scope, label or keep");
    assert.ok((s.addresses || s.files || []).length, s.id + ": where it comes from"); for (const f of s.files || []) assert.ok(fs.existsSync(path.join(root, f)), f);
    if (s.addresses) { assert.ok(s.terms && (s.terms.url || s.terms.note), s.id + ": terms"); for (const k of ["read", "changed"]) if (s.terms[k]) assert.ok(day.test(s.terms[k]), s.id + ": " + k); if (!s.terms.read) assert.ok(s.terms.note, s.id + ": says why no reading date"); }
    if (s.scope === "local") assert.strictEqual(s.keep, "never", s.id + ": local data is never kept in public (DEC-006)");
    if (["part", "derived", "live-only"].includes(s.keep)) assert.ok(s.keepNote, s.id + ": says what may be kept");
    if (s.terms && s.terms.changed > (s.terms.read || "")) assert.ok(["live-only", "never"].includes(s.keep), s.id + ": its terms changed since they were read, so it is not saved");
    if (s.limits) assert.ok(s.limits.everyH > 0 && s.limits.checkedH >= s.limits.everyH && (s.limits.factsH === null || s.limits.factsH > 0), s.id + ": limits");
  }
  for (const [k, f] of Object.entries(R.facts)) {
    for (const id of [f.lead].concat(f.then).filter(Boolean)) { assert.ok(byId.has(id), k + ": " + id); assert.strictEqual(byId.get(id).scope, "public", k + ": " + id + " is local"); }
    if (f.lead) assert.ok(!["claim", "link"].includes(byId.get(f.lead).label), k + " is led by a claim");
  }
});
test("what may be shown but not saved is never asked for by the saved snapshot; the live site still asks", async () => {
  const live = R.sources.filter((s) => s.keep === "live-only").map((s) => s.id); assert.ok(live.includes("sleeper-trending"));
  const asked = [], fetchImpl = async (u) => { asked.push(String(u)); throw new Error("no network in tests"); }, was = process.env.FABRIC_OFF;
  process.env.FABRIC_OFF = "rss-espn";
  try {
    const saved = await savedFabric({ cacheDir: null, fetchImpl }).universe();
    assert.ok(asked.length && !asked.some((u) => /sleeper/.test(u)), "Sleeper is not asked"); assert.ok(!("fantasy" in saved));
    for (const id of live) if (saved.sources[id]) assert.strictEqual(saved.sources[id].status, "disabled", id);
    assert.ok(/not saved here/.test(saved.sources["sleeper-trending"].note)); assert.strictEqual(saved.sources["rss-espn"].status, "disabled", "FABRIC_OFF still counts");
    const { carryForward } = require("../lib/fabric/carry.js"), prev = JSON.parse(JSON.stringify(saved));
    prev.fantasy = { source: "sleeper-trending" }; Object.assign(prev.sources["sleeper-trending"], { status: "ok", lastOk: new Date().toISOString() });
    assert.ok(!("fantasy" in carryForward(prev, saved, Date.now()).u), "nor carried from an older snapshot");
  } finally { if (was === undefined) delete process.env.FABRIC_OFF; else process.env.FABRIC_OFF = was; }
  asked.length = 0; await createFabric({ scopes: ["public"], cacheDir: null, fetchImpl, off: [] }).universe(); assert.ok(asked.some((u) => /sleeper/.test(u)), "the live site asks");
});

(async () => {
  let bad = 0;
  for (const [n, f] of tests) { try { await f(); console.log("ok   " + n); } catch (e) { bad++; console.log("FAIL " + n + "\n     " + (e && e.message)); } }
  console.log(bad ? bad + " failed" : "all " + tests.length + " source-list tests passed"); process.exitCode = bad ? 1 : 0;
})();
