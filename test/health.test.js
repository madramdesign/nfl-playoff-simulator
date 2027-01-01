// The Data Health page (Phase 5, DEC-057): a planted fault of each kind shows, a healthy day shows nothing.
"use strict";
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const root = path.join(__dirname, ".."), { report, load } = require("../lib/health.js"), { attention } = require("../src/universe/05-attention.js"), W = require("../scripts/run-watch.js");
const tests = [], test = (n, f) => tests.push([n, f]), HOUR = 3600e3, NOW = Date.parse("2026-12-20T12:00:00Z"), iso = (h) => new Date(NOW - h * HOUR).toISOString(), dayOf = (h) => iso(h).slice(0, 10);
const G = "nflverse-games", { ABBRS } = require("../lib/fabric/entities.js");
const src = (id, more) => Object.assign({ id, label: id, status: "ok", ageSec: 60, maxStaleSec: 7200, everySec: 3600, lastError: null }, more);
const obs = (entity, field, value, h, s = G, week) => ({ entity, field, value, src: s, seen: iso(h), ...(week ? { week } : {}) });
// a healthy week: a fetch every 12 hours, all teams' depth charts, one finished game with its score
function week() {
  const log = [], runs = []; for (let h = 24 * 9 + 2; h > 0; h -= 12) { log.push({ manifest: { method: "fetch", run: iso(h).slice(0, 10) + "/x", started: iso(h), published: true, week: 15, held: [], sources: [{ id: G, result: "ok", good: iso(h), size: 100 }] }, lines: [] }); runs.push({ at: iso(h), ok: [G], stale: [], down: [], carried: [] }); }
  log[0].lines = [...ABBRS.map((a) => obs("team:" + a, "depth.QB", ["x"], 218, "nflverse-depth")), obs("game:2026_15_PIT_BAL", "kickoff", iso(60), 218)]; log[12].lines = [obs("game:2026_15_PIT_BAL", "score.final", { away: 1, home: 2 }, 50)];
  const forecasts = [...new Set(Array.from({ length: 10 }, (_, i) => dayOf(i * 24 + 7)))], jobs = { at: iso(2), jobs: Object.entries(W.LIMITS).map(([key, [name, limitH]]) => ({ key, name, limitH, good: iso(4), last: { at: iso(4), result: "success" } })) };
  return { log, runs, forecasts, jobs, bad: [] };
}
const look = (w, sources = { [G]: src(G) }, more = {}) => attention(Object.assign({ sources, conflicts: [], report: w && report(w), now: NOW, base: 60 }, more)), kinds = (l) => l.map((x) => x.level + " " + x.kind);
const last = (w) => w.log[w.log.length - 1];

test("a healthy week needs nothing; sources that are off, loading or a little late are not listed", () => {
  assert.deepStrictEqual(look(week(), { a: src("a"), b: src("b", { status: "disabled" }), c: src("c", { status: "pending" }), d: src("d", { ageSec: 6000 }) }), []);
});
const plant = {
  "a source that does not answer": [(w, S) => { S.x = src("x", { status: "down", lastError: "HTTP 500" }); }, "1 source"],
  "a source out of date": [(w, S) => { S.x = src("x", { status: "stale" }); }, "2 source"],
  "old facts behind a fresh check": [(w, S) => { S.x = src("x", { facts: { state: "old", why: "9 days old" } }); }, "2 source"],
  "a refused file": [(w, S) => { S.x = src("x", { status: "stale", lastError: "held: sudden: half changed" }); }, "1 held"],
  "a failed check on data in use": [(w, S) => { S.x = src("x", { problem: "columns: team is gone" }); }, "1 check"],
  "a failed check in the last fetch": [(w) => { last(w).manifest.sources[0].checks = [{ rule: "short", level: "hold", detail: "40 of 100" }]; }, "1 check"],
  "a conflict": [(w, S, m) => { m.conflicts = [{ id: "c", kind: "line", entity: "e", title: "PIT at BAL line", rule: "3 points" }]; }, "2 conflict"],
  "no fetch for two days": [(w) => { w.log = w.log.slice(0, -4); w.runs = w.runs.slice(0, -4); w.jobs.jobs[0].good = iso(49); }, "1 fetch"],
  "a fetch that was not published": [(w) => { last(w).manifest.published = false; w.runs.pop(); }, "1 fetch"],
  "a job that stopped": [(w) => { w.jobs.jobs[1].good = iso(80); }, "1 job"],
  "a job GitHub says nothing about": [(w) => { w.jobs.jobs[1] = { key: "rebuild", name: "Forecast rebuild", limitH: 30, unknown: true }; }, "2 jobs"],
  "a fetch that left no record": [(w) => { w.log = w.log.slice(0, -1); w.runs.pop(); }, "1 fetch"],
  "a job that never worked": [(w) => { w.jobs.jobs[1].good = null; }, "1 job"],
  "a job whose last run failed": [(w) => { w.jobs.jobs[3].last.result = "failure"; }, "2 job"],
  "no job report": [(w) => { w.jobs = null; }, "2 jobs"],
  "an edited record": [(w) => { w.bad = ["2026-12-19/x: its lines were changed"]; }, "1 record"],
  "values that vanished at once": [(w) => { last(w).manifest.held = ["nflverse-rosters roster.team: 30 of 40 gone"]; }, "2 held"],
  "a game without a score": [(w) => { w.log[12].lines = []; }, "1 gap"],
  "a team without a depth chart": [(w) => { w.log[0].lines = w.log[0].lines.filter((o) => o.entity !== "team:PIT"); }, "2 gap"],
  "a day without a forecast": [(w) => { w.forecasts = w.forecasts.filter((d) => d !== dayOf(31)); }, "2 gap"],
  "a corrected score": [(w) => { last(w).lines = [obs("game:2026_15_PIT_BAL", "score.final", { away: 1, home: 3 }, 2)]; }, "2 correction"],
};
for (const [n, [f, want]] of Object.entries(plant)) test("planted: " + n, () => { const w = week(), S = { [G]: src(G) }, m = {}; f(w, S, m); assert.deepStrictEqual(kinds(look(w, S, m)), [want]); });
test("no report at all is said, except by the server, which cannot have one", () => { assert.deepStrictEqual(kinds(look(null)), ["2 report"]); assert.deepStrictEqual(look(null, undefined, { needReport: false }), []); });
test("faults come first, and a source another one stands in for is not a fault", () => {
  const S = { "open-meteo": src("open-meteo", { status: "down" }), nws: src("nws"), z: src("z", { status: "down" }) }; assert.deepStrictEqual(look(week(), S).map((x) => x.level), [1, 2]); S.nws.status = "down"; assert.deepStrictEqual(look(week(), S).map((x) => x.level), [1, 1, 1]);
});
test("a page left open says once that its data has aged, not once for each source", () => { const S = Object.fromEntries(["a", "b", "c"].map((i) => [i, src(i)])), l = look(week(), S, { base: 50000 }); assert.deepStrictEqual(look(week(), S, { base: 8000 }), []); assert.deepStrictEqual(kinds(l), ["2 aged"]); assert.ok(l[0].text.startsWith("3 sources")); });
test("a timing difference and an old correction are not listed; an unclear change is counted, not announced", () => {
  const w = week(); w.log[2].lines = [obs("player:A|PIT", "injury.status", "Questionable", 194, "nflverse-injuries", 15)]; w.log[14].lines = [obs("player:A|PIT", "injury.status", "Out", 50, "nflverse-injuries", 15)];
  const r = report(w); assert.deepStrictEqual([r.corrections.corrected, r.corrections.unclear], [0, 1]); assert.deepStrictEqual(look(w, undefined, { conflicts: [{ timing: true, title: "t" }] }), []);
});
test("conflicts: open ones since when, closed ones with both times", () => {
  const w = week(), c = (v, h) => obs("game:2026_15_PIT_BAL", "conflict.line.spread", v, h, "checks"), v = { rule: "r", shown: "a", values: [{ src: "a", value: 1 }, { src: "b", value: 5 }] }; w.log[12].lines.push(c(v, 70)); let r = report(w); assert.deepStrictEqual([r.conflicts.open.length, r.conflicts.open[0].since, r.conflicts.closed.length], [1, iso(70), 0]);
  last(w).lines = [c(null, 2)]; r = report(w); assert.deepStrictEqual([r.conflicts.open.length, r.conflicts.closed[0].opened, r.conflicts.closed[0].closed], [0, iso(70), iso(2)]);
});
test("the trend says unknown before the run list begins, and counts failures by source", () => {
  const w = week(), fail = (r) => r.manifest.sources.push({ id: "x", result: "failed" }); fail(last(w)); fail(w.log[w.log.length - 2]); const r = report(w); assert.strictEqual(r.trend.length, 30); assert.strictEqual(r.trend[0].runs, null); assert.strictEqual(r.trend[29].failed, 1);
  assert.strictEqual(r.sources.x.failed7, 2); assert.strictEqual(r.trend[0].conflicts, null);
});
test("fetch days come from the record when the run list, which keeps 60, has forgotten them", () => { const w = week(); w.runs = w.runs.slice(-3); assert.deepStrictEqual(report(w).gaps.fetches, []); w.runs = [{ at: iso(24 * 15), ok: [], stale: ["a"] }]; const r = report(w); assert.ok(r.gaps.fetches.length >= 4 && r.trend.some((d) => d.failed === 1)); });
test("no data, and a server that stopped, are said", () => {
  assert.deepStrictEqual(kinds(look(week(), null)), ["1 data"]); assert.deepStrictEqual(kinds(look(week(), undefined, { server: { fails: 5, sec: 9000 } })), ["1 server"]); assert.deepStrictEqual(kinds(look(week(), undefined, { server: { fails: 2, sec: 120 } })), ["2 server"]); assert.deepStrictEqual(look(week(), undefined, { server: { fails: 1, sec: 60 } }), []);
});
test("before the season, a file nflverse has not made yet is one line; in the season it is a fault", () => {
  const S = Object.fromEntries(["nflverse-injuries", "nflverse-rosters"].map((i) => [i, src(i, { status: "down", lastError: "HTTP 404" })])), at = (d) => attention({ sources: S, now: Date.parse(d), needReport: false }); assert.deepStrictEqual(kinds(at("2027-04-15")), ["2 season"]); assert.deepStrictEqual(kinds(at("2026-10-15")), ["1 source", "1 source"]);
  S["nflverse-rosters"].lastError = "HTTP 500"; assert.deepStrictEqual(kinds(at("2027-04-15")), ["1 source", "2 season"]);
});
test("the fetch that made the report clears its own earlier failure; a tab left open raises nothing", () => {
  const w = week(); w.jobs.jobs[0].last = { at: iso(9), result: "failure" }; assert.deepStrictEqual(look(w), []); w.jobs.jobs[0].last.at = iso(1); assert.deepStrictEqual(kinds(look(w)), ["2 job"]);
  assert.deepStrictEqual(look(week(), undefined, { now: NOW + 48 * HOUR, loaded: NOW }), []); assert.ok(kinds(look(week(), undefined, { now: NOW + 48 * HOUR })).includes("1 fetch"));
});
test("a cancelled run does not hide the failure before it", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "jobs-")), "j.json"), fetchImpl = async (u) => ({ ok: true, json: async () => ({ workflow_runs: u.includes("success") ? [] : [{ conclusion: "cancelled" }, { conclusion: "failure", created_at: iso(3) }] }) });
  assert.strictEqual((await W.save({ env: {}, fetchImpl, file, log() {} })).jobs[0].last.result, "failure");
});
test("a game moved to another week is not missing its score", () => { const w = week(); w.log[12].lines = [obs("game:2026_16_PIT_BAL", "kickoff", iso(-100), 70)]; assert.deepStrictEqual(look(w), []); });
test("nothing to count from is unknown, not none", () => { const w = week(); w.forecasts = []; w.log[0].lines = w.log[0].lines.filter((o) => !o.field.startsWith("depth")); const g = report(w).gaps; assert.deepStrictEqual([g.forecasts, g.teams], [null, null]); assert.deepStrictEqual(look(w), []); });
test("a damaged or missing file in the record is a fault in the report, not the end of it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dmg-")), log = path.join(dir, "data/fabric/log"); fs.cpSync(path.join(root, "data/fabric/log"), log, { recursive: true });
  const H = require("../lib/record.js"), l = H.runs(log, 2026).filter((r) => r.manifest.observations.file); fs.rmSync(path.join(log, "2026", l[3].base + ".obs.ndjson")); let r = load(dir); assert.ok(r.record.problems && kinds(attention({ sources: {}, report: r, now: Date.parse(r.at) })).includes("1 record"));
  fs.writeFileSync(path.join(log, "2026", l[4].base + ".run.json"), '{"sch'); r = load(dir); assert.ok(r.record.problems >= 2 && r.fetch.published); fs.rmSync(dir, { recursive: true });
});
test("the real record gives a report, the same one each time, small enough for the page", () => { const a = JSON.stringify(load(root)); assert.ok(a.length > 1000 && a.length < 60000, String(a.length)); assert.strictEqual(a, JSON.stringify(load(root))); assert.strictEqual(report({ log: [] }), null); });
test("the job list: one job that fails to answer is marked unknown; if none answers the old file stays", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "jobs-")), "jobs.json"), ok = (b) => ({ ok: true, json: async () => b }), env = { GITHUB_REPOSITORY: "a/b", GH_TOKEN: "t" };
  const fetchImpl = async (u) => (u.includes("/rebuild.yml") ? { ok: false, status: 500 } : ok({ workflow_runs: u.includes("status=success") ? [{ run_started_at: iso(5) }] : [{ run_started_at: iso(1), conclusion: "failure" }] }));
  const r = await W.save({ env, fetchImpl, now: NOW, file, log() {} }); assert.deepStrictEqual(r.jobs.filter((j) => j.unknown).map((j) => j.key), ["rebuild"]); assert.strictEqual(r.jobs.length, Object.keys(W.LIMITS).length); assert.deepStrictEqual([r.jobs[0].good, r.jobs[0].last.result], [iso(5), "failure"]); const was = fs.readFileSync(file, "utf8"); assert.ok(!was.includes('"t"'));
  assert.strictEqual(await W.save({ env, fetchImpl: async () => { throw new Error("no network"); }, file, log() {} }), null); assert.strictEqual(fs.readFileSync(file, "utf8"), was);
});
test("the data fetch saves the job list before it commits, may read runs, and cannot fail because of it", () => { const t = fs.readFileSync(path.join(root, ".github/workflows/data-fetch.yml"), "utf8"); assert.ok(/actions: read/.test(t) && t.indexOf("run-watch.js --save") < t.indexOf("git add data/fabric") && /continue-on-error: true[^\n]*\n\s+run: node scripts\/run-watch\.js --save/.test(t)); });
test("the server's health answer carries the list", () => { const h = require("../lib/fabric").createFabric({ scopes: ["public"], cacheDir: null }).health(); assert.ok(Array.isArray(h.attention) && h.sources[G]); });
(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + (e.stack || e)); } if (bad) process.exit(1); console.log("ok: " + tests.length + " health tests pass"); })();
