// The Statistics page's logic (src/universe/25-stats.js), the server's /api/stats and the saved files (DEC-065).
// No network, no browser. Run: node test/stats.test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const U = new Function(html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1] + "\n" + html.match(/<script id="universe">([\s\S]*?)<\/script>/)[1] + "\n;return globalThis.NFLU")(), X = U.stats;
const S = JSON.parse(html.match(/^var D=(\{.*\});$/m)[1]).stats, lib = require("../lib/stats.js"), { attention } = require("../src/universe/05-attention.js");
const tests = []; const test = (n, f) => tests.push([n, f]);
const defs = { passing: [{ id: "g", label: "Games", unit: "n", from: "nflverse-player-stats" }, { id: "att", label: "Attempts", unit: "n", from: "nflverse-player-stats" }, { id: "epadb", label: "EPA", unit: "epa", from: "nflverse-pbp", good: 1 }, { id: "cpoe", label: "CPOE", unit: "pts", from: "nflverse-pbp" }],
  passChart: [{ id: "iw", label: "Risky", unit: "pct", from: "nflverse-ftn", good: -1 }] };
const set = { season: 2026, games: 32, players: { a: ["Al Ace", "QB", "KC"], b: ["Bo Bee", "QB", "BUF"], c: ["Cy Cee", "QB", "KC"], d: ["Di Dee", "QB", "NYG"] },
  tables: { passing: { cols: ["id", "g", "att", "epadb", "cpoe"], rows: [["a", 2, 60, 0.1, null], ["b", 2, 40, 0.3, null], ["c", 1, 3, 0.9, null], ["d", 2, 50, null, null]] }, passChart: { cols: ["id", "iw"], rows: [["a", 0.05]] } } };
const names = (r) => r.rows.map((x) => x.id).join("");

test("values read as people write them, and a missing one is a dash, never zero", () => {
  assert.deepStrictEqual([X.text(null, "n"), X.text(undefined, "pct"), X.text([null, null], "weeks")], ["–", "–", "–"]); assert.deepStrictEqual([X.text(0, "n"), X.text(0, "pct"), X.text(0, "epa")], ["0", "0.0%", "0.000"]);
  assert.deepStrictEqual([X.text(4543, "n"), X.text(12.5, "n"), X.text(0.5636, "pct"), X.text(0.1257, "epa"), X.text(-0.0004, "epa"), X.text(-6.27, "pts"), X.text(30.99, "min"), X.text(29.999, "min"), X.text(4.34, "dec2")], ["4,543", "12.5", "56.4%", "+0.126", "0.000", "−6.3", "30:59", "30:00", "4.34"]);
  assert.strictEqual(X.text([1, null, 2.5, 3, 4, 5, 6], "weeks"), "2.5 · 3 · 4 · 5 · 6"); assert.strictEqual(X.text([0.74, 1], "weeks", true), "74% · 100%"); assert.strictEqual(X.text([0.4, -1.9, 1], "weeks"), "0.4 · -1.9 · 1"); assert.strictEqual(X.key([9, 1, null, 2, 3]), 2);
});
test("columns are grouped by where they come from; one with no value at all is named as missing", () => { const g = X.groups(defs, set, "passing"); assert.deepStrictEqual(g.groups.map((x) => [x.name, x.cols.map((c) => c.id)]), [["Totals", ["att"]], ["Play by play", ["epadb"]], ["Charted by FTN", ["iw"]]]); assert.deepStrictEqual(g.none.map((x) => x.id), ["cpoe"]); });
test("rows: regulars first, everyone when asked or searched, missing values last either way", () => {
  const cols = X.groups(defs, set, "passing").groups.flatMap((g) => g.cols), go = (f) => X.rows(set, "passing", cols, Object.assign({ sort: "passing.epadb", dir: -1 }, f), { BUF: "Buffalo Bills" });
  assert.strictEqual(names(go({})), "bad"); assert.strictEqual(go({}).min, "28 passes"); assert.strictEqual(names(go({ all: true })), "cbad"); assert.strictEqual(names(go({ all: true, dir: 1 })), "abcd"); assert.strictEqual(names(go({ q: "cee" })), "c"); assert.strictEqual(names(go({ q: "buffalo" })), "b"); assert.strictEqual(names(go({ team: "KC", all: true })), "ca");
  assert.strictEqual(names(go({ sort: "name", dir: 1, all: true })), "abcd"); assert.strictEqual(go({ sort: "passChart.iw" }).rows[0].id, "a"); assert.strictEqual(go({}).rows[0].v["passChart.iw"], null);
  assert.deepStrictEqual(X.sort(cols, "passing"), { sort: "passing.epadb", dir: -1 }); assert.deepStrictEqual(X.sort(cols.filter((c) => c.id === "iw"), "passing"), { sort: "passChart.iw", dir: 1 });
});
test("the bottom rows add counts, average everything, and never add a rate", () => {
  const c = [{ key: "a", id: "pf", unit: "n", label: "Points for" }, { key: "b", id: "o_sr", unit: "pct", label: "Success" }, { key: "c", id: "lng", unit: "n", label: "Longest" }, { key: "d", id: "x", unit: "n", label: "None" }], r = [{ g: 15, v: { a: 300, b: 0.4, c: 50, d: null } }, { g: 16, v: { a: 401, b: 0.5, c: 40, d: null } }, { g: 15, v: { a: null, b: null, c: 30, d: null } }];
  const [t, m] = X.totals(r, c, true); assert.deepStrictEqual([t.g, t.v.a, t.v.b, t.v.c, t.v.d], ["–", "701", "–", "–", "–"]); assert.deepStrictEqual([m.g, m.v.a, m.v.b, m.v.c, m.v.d], ["15.3", "351", "45.0%", "40.0", "–"]); assert.strictEqual(X.totals(r, c, false).length, 1); assert.deepStrictEqual(X.totals(r, [c[1]], true).map((x) => x.name), ["Average"]);
  const cols = X.groups(S.defs, S, "teams").groups.flatMap((g) => g.cols), all = X.totals(X.rows(S, "teams", cols, { sort: "name", dir: 1 }, {}).rows, cols, true)[0].v; assert.strictEqual(all["team.w"], all["team.l"]); assert.strictEqual(all["team.pf"], all["team.pa"]);
});
test("shares never round up to 100%, and a gap in the seasons is said", () => { assert.deepStrictEqual([X.pct(1, 1), X.pct(99999, 100000), X.pct(0, 0)], ["100%", "99.9%", "unknown"]); assert.deepStrictEqual([X.span(null), X.span([2026, 2026, 1]), X.span([2009, 2026, 18]), X.span([2009, 2026, 17])], ["no season", "2026", "2009 to 2026", "2009 to 2026 (17 seasons)"]); });
test("an answer of another shape is not shown", () => { for (const x of [null, {}, { v: 2, stats: {} }, { v: 1, stats: { tables: {} } }]) assert.strictEqual(X.season(x), null); });
test("the address keeps the table, and drops one that does not exist", () => { assert.strictEqual(U.parseUrlState("?view=stats&stat=rushing").stat, "rushing"); assert.strictEqual(U.parseUrlState("?view=stats").view, "stats"); assert.ok(!("stat" in U.parseUrlState("?stat=%3Cscript%3E"))); });
test("the server gives one saved season, and no other file", async () => {
  const x = JSON.parse(await lib.season("2026")); assert.strictEqual(x.stats.season, 2026); assert.ok(x.charting.licence.includes("SA")); assert.ok(X.season(x).tables.teamChart); assert.strictEqual(JSON.parse(await lib.season("2005")).charting, null);
  for (const y of [null, "", "1950", "3000", "../2026", "2026/../coverage", "sync", "2026.json"]) assert.strictEqual(await lib.season(y), null, String(y));
});
test("a statistics source that fails, and a check long overdue, are worth a look; an unpublished file is not", () => {
  const now = Date.parse("2027-01-02T00:00:00Z"), at = (checked, sources = {}, t = now) => attention({ sources: {}, now: t, needReport: false, stats: { checked, sources } }).map((x) => x.level + " " + x.kind), ok = "2027-01-01T20:00:00Z";
  assert.deepStrictEqual(at(ok, { a: { error: null }, b: { error: "not published for 2026", missing: true } }), []); assert.deepStrictEqual(at(ok, { a: { error: "HTTP 503" } }), ["2 stats"]); assert.deepStrictEqual(at("2026-12-28T00:00:00Z"), ["2 stats"]); assert.deepStrictEqual(at(undefined), ["2 stats"]);
  assert.deepStrictEqual(at("2027-02-20T00:00:00Z", {}, Date.parse("2027-05-01T00:00:00Z")), [], "off-season");
});
test("the page carries this season, its definitions and counts that match the saved files", () => {
  assert.ok(S && S.v === 1, "statistics are in the page"); const cov = JSON.parse(fs.readFileSync(path.join(root, "data/stats/coverage.json"), "utf8")), last = cov.seasons[cov.seasons.length - 1]; assert.strictEqual(S.seasons.length, cov.seasons.length); assert.ok(S.games <= last.games);
  assert.strictEqual(S.tables.team.rows.length, 32); for (const [k, t] of Object.entries(S.tables)) assert.deepStrictEqual(t.cols.slice(1), S.defs[k].map((d) => d.id), k);
  const abbr = new Set(JSON.parse(fs.readFileSync(path.join(root, "shared/teams.json"), "utf8")).teams.map((t) => t.nv)); for (const r of S.tables.team.rows) assert.ok(abbr.has(r[0]), r[0]);
  const all = X.rows(S, "teams", X.groups(S.defs, S, "teams").groups[0].cols, { sort: "name", dir: 1 }, {}).rows; assert.ok(all.some((r) => r.team === "LAR") && !all.some((r) => r.team === "LA"), "the Rams go by this project's own code");
});
test("the data fetch refreshes them, cannot fail because of it, and commits them with the snapshot", () => { const w = fs.readFileSync(path.join(root, ".github/workflows/data-fetch.yml"), "utf8"), a = w.indexOf("python3 scripts/stats.py"); assert.ok(a > w.indexOf("scripts/fabric-snapshot.js\n") && a < w.indexOf("git add data/fabric data/stats") && /statistics\n\s+continue-on-error: true/.test(w)); assert.ok(!/data\/stats/.test(fs.readFileSync(path.join(root, "render.yaml"), "utf8")), "the server reads them, so a new one must deploy"); });
test("the forecast reads none of it: the engine and the model scripts never name the statistics", () => { const eng = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1].replace(/^var D=.*$/m, ""); assert.ok(!/D\.stats/.test(eng)); for (const f of ["backtest.py", "evaluate.py", "calibration.py"]) assert.ok(!/data\/stats|page_block/.test(fs.readFileSync(path.join(root, "scripts", f), "utf8")), f); });
test("FTN's numbers stay in the share-alike files, and the page names the licence", () => { for (const f of fs.readdirSync(path.join(root, "data/stats")).filter((x) => /^\d{4}\.json$/.test(x))) { const t = fs.readFileSync(path.join(root, "data/stats", f), "utf8"); assert.ok(!/Chart"|ftn_charting|participation/.test(t), f); } assert.ok(/CC BY-SA 4\.0/.test(html) && /FTN Data via nflverse/.test(html)); });

(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + (e.stack || e)); } if (bad) process.exit(1); console.log("ok: " + tests.length + " statistics page tests pass"); })();
