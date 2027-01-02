// The publish guard, the job alerts, the run watch, the archive's size and the workflows that use them (DEC-045 to
// DEC-048). Synthetic data only; no network. Run: node test/guard.test.js
"use strict";
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const root = path.join(__dirname, "..");
const G = require("../lib/guard.js"), P = require("../scripts/publish-guard.js"), A = require("../scripts/job-alert.js"), W = require("../scripts/run-watch.js");
const { ABBRS } = require("../lib/fabric/entities.js");
const tests = []; const test = (n, f) => tests.push([n, f]);
const copy = (x) => JSON.parse(JSON.stringify(x));
const NOW = Date.parse("2026-12-31T18:00:00Z"), H = 3600000, iso = (t) => new Date(t).toISOString();

function snap() {
  const src = (id, records, o) => [id, Object.assign({ id, status: "ok", scope: "public", records, lastOk: iso(NOW - H), maxStaleSec: 48 * 3600 }, o)];
  const games = []; for (let i = 0; i < 16; i++) games.push({ id: "g" + i, away: ABBRS[2 * i], home: ABBRS[2 * i + 1], week: 17, state: i < 5 ? "post" : "pre", kickoff: iso(NOW + (i < 5 ? -24 : 48) * H), awayScore: i < 5 ? 10 : 0, homeScore: i < 5 ? 20 : 0,
    odds: { spread: { current: -3 }, total: { current: 44 } }, market: { spread: -3.5, total: 44.5 } });
  const injuries = {}; ABBRS.forEach((a) => { injuries[a] = { reportWeek: 17, players: [1, 2, 3, 4].map((n) => ({ name: a + n })) }; });
  return { generatedAt: iso(NOW - H), season: 2026, week: 17, games, injuries, events: [{ id: "e", ts: iso(NOW - 2 * H) }], pool: { players: Array.from({ length: 100 }, () => ({})) },
    sources: Object.fromEntries([src("nflverse-games", 16), src("nflverse-injuries", 128), src("nflverse-depth", 2400), src("nflverse-rosters", 2600), src("rss-yahoo", 50), src("youtube-official", 495), src("nws-alerts", 5)]) };
}
const page = () => ({ built: "Dec. 31, 2026", played: Array.from({ length: 240 }, () => [0, 1, 10, 20]), games: Array.from({ length: 32 }, () => ["x", 17, 2, 3, 0, "Sun Jan 3", 0.5, 44]), qbCredit: true, qb: {}, eventArchive: {}, fabric: { season: 2026, generatedAt: iso(NOW - H) } });
const rules = (f) => f.map((x) => x.level + " " + x.rule);

test("the twelve damaged snapshots of the audit are all stopped; an ordinary one is not", () => {
  const prev = snap(), next = Object.assign(snap(), { generatedAt: iso(NOW) });
  assert.deepStrictEqual(G.checkSnapshot(prev, next, NOW), []); assert.deepStrictEqual(G.checkSnapshot(null, next, NOW), [], "nothing published yet");
  const damage = { "score of -7 and 999": (u) => { u.games[0].awayScore = -7; u.games[0].homeScore = 999; }, "every game gone": (u) => { u.games = []; }, "every injury gone": (u) => { u.injuries = {}; }, "16 games cut to 3": (u) => { u.games = u.games.slice(0, 3); },
    "a game twice": (u) => { u.games.push(u.games[0]); }, "a team against itself": (u) => { u.games[0].away = u.games[0].home; }, "kickoff in 2031": (u) => { u.games[9].kickoff = "2031-01-01T00:00:00Z"; }, "week 99": (u) => { u.week = 99; }, "spread of 300": (u) => { u.games[0].odds.spread.current = 300; },
    "marked ok, last read in 2020": (u) => { u.sources["nflverse-injuries"].lastOk = "2020-01-01T00:00:00Z"; }, "an event in 2031": (u) => { u.events[0].ts = "2031-01-01T00:00:00Z"; }, "free agents gone": (u) => { delete u.pool; } };
  assert.strictEqual(Object.keys(damage).length, 12);
  for (const [n, f] of Object.entries(damage)) { const u = copy(next); f(u); assert.ok(G.stops(G.checkSnapshot(prev, u, NOW)).length, n); }
});
test("older data, games no longer final, and halved or empty sources are stopped", () => {
  const prev = snap(), is = (f, rule) => { const u = Object.assign(snap(), { generatedAt: iso(NOW) }); f(u); const r = rules(G.checkSnapshot(prev, u, NOW)); assert.ok(r.includes(rule), rule + " in " + r); };
  is((u) => { u.generatedAt = iso(NOW - 5 * H); }, "stop older"); is((u) => { u.week = 16; }, "note older"); is((u) => { u.week = null; u.games = []; }, "stop games-missing"); is((u) => { u.generatedAt = iso(NOW + H); }, "stop future"); is((u) => { delete u.generatedAt; }, "stop older");
  is((u) => { u.games[0].state = "pre"; }, "stop fewer-finished"); is((u) => { u.games.splice(8, 1); }, "note games-missing"); is((u) => { u.games.splice(8, 3); }, "stop games-missing"); is((u) => { u.games[10].state = "post"; }, "stop impossible");
  is((u) => { u.sources["nflverse-rosters"].records = 1200; }, "stop source-cut"); is((u) => { u.sources["nflverse-depth"].records = 0; }, "stop source-cut"); is((u) => { u.sources["youtube-official"].records = 15; }, "note source-cut");
  is((u) => { Object.values(u.injuries).forEach((t, i) => { if (i > 9) t.players = []; }); }, "stop source-cut"); is((u) => { Object.values(u.injuries).forEach((t) => { t.reportWeek = 16; }); }, "stop older");
  is((u) => { u.games[1].away = u.games[0].away; }, "stop impossible");
  assert.deepStrictEqual(rules(G.checkSnapshot(prev, null, NOW)), ["stop unreadable"]);
});
test("what is normal in a season raises nothing: a new report week, a week change, byes, playoffs, a failed source", () => {
  const prev = snap(), quiet = (f, why) => { const u = Object.assign(snap(), { generatedAt: iso(NOW) }); f(u); assert.deepStrictEqual(G.checkSnapshot(prev, u, NOW), [], why); };
  quiet((u) => { u.sources["nflverse-injuries"].records = 0; Object.values(u.injuries).forEach((t) => { t.players = []; t.reportWeek = 18; }); }, "the next week's report starts empty");
  quiet((u) => { u.week = 18; u.games = u.games.slice(0, 13).map((g, i) => Object.assign(g, { id: "n" + i, state: "pre", awayScore: 0, homeScore: 0, kickoff: iso(NOW + 90 * H) })); }, "a new week with six teams off");
  quiet((u) => { u.week = 20; u.games = u.games.slice(6, 9).map((g, i) => Object.assign(g, { id: "p" + i })); }, "a playoff round with one pairing open");
  quiet((u) => { u.sources["nflverse-depth"].status = "stale"; u.sources["nflverse-depth"].records = 0; u.sources["nws-alerts"].records = 0; }, "a source already shown as stale; no weather alerts");
  // March 1: the season number moves on, last season's final game and list are carried, and a week later dropped
  const sb = Object.assign(snap(), { week: 22 }); sb.games = [Object.assign(sb.games[0], { kickoff: "2027-02-14T23:30:00Z" })]; sb.generatedAt = "2027-02-28T12:00:00Z"; sb.injuries = {};
  const m1 = Date.parse("2027-03-01T12:00:00Z"), mar = copy(sb); mar.season = 2027; mar.generatedAt = iso(m1);
  for (const x of Object.values(mar.sources)) x.lastOk = iso(m1 - H); for (const k of ["nflverse-games", "nflverse-rosters", "nflverse-injuries"]) Object.assign(mar.sources[k], { status: "stale", carriedFrom: sb.generatedAt });
  assert.deepStrictEqual(G.checkSnapshot(sb, mar, m1), []); const mar8 = copy(mar); mar8.generatedAt = iso(m1 + 170 * H); mar8.week = 22; delete mar8.pool; for (const x of Object.values(mar8.sources)) x.lastOk = iso(m1 + 169 * H); mar8.sources["nflverse-rosters"].status = "down";
  assert.deepStrictEqual(G.checkSnapshot(mar, mar8, m1 + 170 * H), []);
  const s = Object.assign(snap(), { generatedAt: iso(NOW), season: 2027, week: 1 }); s.games.forEach((g) => { g.state = "pre"; g.kickoff = "2027-09-12T17:00:00Z"; }); s.injuries = {}; s.sources["nflverse-injuries"].records = 0;
  assert.deepStrictEqual(G.checkSnapshot(prev, s, NOW), [], "a new season");
});
test("the page: fewer finished games, an older build or snapshot and impossible rows are stopped; a new season is not", () => {
  const prev = page(), is = (f, want) => { const d = page(); f(d); assert.deepStrictEqual(rules(G.checkPage(prev, d, NOW)), want); };
  is(() => {}, []); is((d) => { d.played.push([4, 5, 7, 3]); d.games.pop(); }, []);
  is((d) => { d.games.push(d.games[0]); d.played.pop(); }, ["stop fewer-finished"]); is((d) => { d.built = "Dec. 29, 2026"; }, ["stop older"]); is((d) => { d.fabric.generatedAt = iso(NOW - 40 * H); }, ["stop older"]); is((d) => { delete d.fabric; }, ["stop source-cut"]);
  is((d) => { d.games = d.games.slice(0, 5); }, ["stop games-missing"]); is((d) => { d.games.pop(); }, []); is((d) => { d.played[3] = [0, 1, 999, 0]; }, ["stop impossible"]); is((d) => { d.games[3][6] = 1.5; }, ["stop impossible"]);
  is((d) => { d.eventArchive = null; d.qbCredit = false; }, ["note source-cut", "note archive-missing"]);
  const n = page(); n.built = "Aug. 1, 2027"; n.fabric = { season: 2027, generatedAt: "2027-08-01T00:00:00Z" }; n.games = Array.from({ length: 272 }, () => n.games[0]); n.played = [];
  assert.deepStrictEqual(G.checkPage(prev, n, Date.parse("2027-08-01T12:00:00Z")), []); assert.deepStrictEqual(rules(G.checkPage(prev, {}, NOW)), ["stop unreadable"]);
});
test("the command reports first and blocks only when told to; its report is safe text", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guard-")), git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", ...a], { cwd: dir, stdio: "ignore" });
  try {
    const put = (u, d) => { fs.mkdirSync(dir + "/data/fabric", { recursive: true }); fs.mkdirSync(dir + "/public", { recursive: true }); fs.writeFileSync(dir + "/data/fabric/latest.json", JSON.stringify(u)); fs.writeFileSync(dir + "/public/index.html", "<script>\nvar D=" + JSON.stringify(d) + ";\n</script>"); };
    git("init", "-q"); put(snap(), page()); git("add", "."); git("commit", "-qm", "x");
    const bad = snap(); bad.games = bad.games.slice(0, 3); bad.generatedAt = iso(NOW); put(bad, page());
    const set = (m) => { fs.writeFileSync(dir + "/s.json", m); return dir + "/s.json"; }, out = dir + "/out", run = (m, argv = []) => P.main({ argv, cwd: dir, now: NOW, env: { GITHUB_OUTPUT: out }, log: () => {}, settings: set(m) });
    const r = run('{"mode":"report"}'); assert.ok(r.stops >= 1 && r.exit === 0 && r.base === "HEAD", "reported, still published");
    const o = fs.readFileSync(out, "utf8"); assert.ok(/^checked=true\nstops=[1-9]/.test(o) && /only reports for now/.test(o));
    assert.strictEqual(run('{"mode":"block"}').exit, 1); assert.strictEqual(run('{"mode":"block"}', ["page"]).exit, 0, "the page itself is fine"); assert.strictEqual(run("not json").exit, 0, "a damaged settings file cannot stop publishing");
    assert.strictEqual(run('{"mode":"report"}', ["--base", "0000000000000000000000000000000000000000"]).base, "HEAD", "an unknown revision falls back"); assert.throws(() => run("{}", ["--base", "--output=x"]), /not a revision/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.strictEqual(P.plain("a\n<b> `c` @someone"), "a 'b' 'c' (at)someone");
  assert.ok(["report", "block"].includes(JSON.parse(fs.readFileSync(path.join(root, "shared/publish-guard.json"), "utf8")).mode));
});

// a stand-in for GitHub's issues and for Healthchecks
function hub(start = []) {
  const h = { issues: start, comments: {}, calls: [], pings: [], now: NOW };
  h.fetch = async (url, o = {}) => {
    const u = new URL(url), m = o.method || "GET", b = o.body ? JSON.parse(o.body) : null, ok = (j, status = 200) => ({ ok: status < 300, status, json: async () => j });
    if (u.host === "hc-ping.com") { h.pings.push(u.pathname + u.search); return ok({}); }
    h.calls.push(m + " " + u.pathname); const p = u.pathname.replace("/repos/o/r", ""), n = Number((p.match(/^\/issues\/(\d+)/) || [])[1]), it = h.issues.find((i) => i.number === n);
    if (p === "/labels") return ok({}, 422);
    if (p === "/issues" && m === "GET") return ok(h.issues.filter((i) => i.state === "open" && i.labels.includes(u.searchParams.get("labels"))));
    if (p === "/issues") { const i = { number: h.issues.length + 1, state: "open", title: b.title, labels: b.labels, body: b.body, updated_at: iso(h.now) }; h.issues.push(i); return ok(i, 201); }
    if (/comments$/.test(p) && m === "GET") return ok(h.comments[n] || []);
    if (/comments$/.test(p)) { (h.comments[n] = h.comments[n] || []).push({ body: b.body }); it.updated_at = iso(h.now); return ok({}, 201); }
    if (m === "PATCH") { Object.assign(it, b); return ok(it); }
    throw new Error("unexpected " + m + " " + url);
  };
  return h;
}
const env = (o) => Object.assign({ JOB_KEY: "rebuild", JOB_NAME: "Forecast rebuild", JOB_RESULT: "success", RUN_URL: "https://github.com/o/r/actions/runs/1", GH_TOKEN: "t", GITHUB_REPOSITORY: "o/r" }, o);
test("a failing job opens one issue, stays quiet while nothing changes, and closes it when it works", async () => {
  const h = hub(), go = (o) => A.alert(env(o), { fetchImpl: h.fetch, now: h.now, log: () => {} });
  assert.deepStrictEqual(await go({}), []);
  assert.deepStrictEqual(await go({ JOB_RESULT: "failure" }), ["opened 1"]); h.now += 3 * H; assert.deepStrictEqual(await go({ JOB_RESULT: "failure" }), ["already told in 1"]);
  assert.deepStrictEqual(await go({ JOB_RESULT: "failure", JOB_KEY: "data-fetch", JOB_NAME: "Daily data fetch" }), ["opened 2"], "another job is another fault");
  assert.deepStrictEqual(await go({ JOB_RESULT: "cancelled" }), ["added to 1"], "a time-out is news"); h.now += 25 * H; assert.deepStrictEqual(await go({ JOB_RESULT: "failure" }), ["added to 1"], "a reminder after a day");
  assert.deepStrictEqual(await go({}), ["closed 1"]); assert.deepStrictEqual(h.issues.map((i) => i.state), ["closed", "open"]);
});
test("guard findings, a degraded refresh and a missed run each get their own issue", async () => {
  const h = hub([{ number: 1, state: "open", labels: ["data-refresh"], body: "from before this script", updated_at: iso(NOW - 700 * H) }]), go = (o) => A.alert(env(o), { fetchImpl: h.fetch, now: h.now, log: () => {} });
  assert.deepStrictEqual(await go({ GUARD_STOPS: "2", GUARD_REPORT: "- stop" }), ["opened 2"]); assert.deepStrictEqual(await go({ GUARD_STOPS: "0" }), [], "left open: a person decides whether it was a false alarm");
  assert.deepStrictEqual(await go({ JOB_RESULT: "failure", DEGRADED: "false" }), ["opened 3"], "a failed refresh never counts as recovery"); assert.deepStrictEqual(await go({ DEGRADED: "false" }), ["closed 3", "closed 1"]);
  assert.deepStrictEqual(await go({ LATE: "true", LATE_REPORT: "- last worked 31 hours ago" }), ["opened 4"]); assert.deepStrictEqual(await go({ LATE: "true", LATE_REPORT: "- last worked 35 hours ago" }), ["already told in 4"]);
  assert.deepStrictEqual(await go({ LATE: "" }), [], "a run that did not look says nothing"); assert.deepStrictEqual(await go({ LATE: "false" }), ["closed 4"]);
});
test("a guard that crashed is reported; one that was not due is not", async () => {
  const h = hub(), go = (o) => A.alert(env(o), { fetchImpl: h.fetch, now: h.now, log: () => {} });
  assert.deepStrictEqual(await go({ GUARD_RAN: "skipped", GUARD_CHECKED: "" }), []); assert.deepStrictEqual(await go({ GUARD_RAN: "success", GUARD_CHECKED: "" }), ["opened 1"]); assert.deepStrictEqual(await go({ GUARD_RAN: "success", GUARD_CHECKED: "true", GUARD_STOPS: "0" }), ["closed 1"]);
});
test("a stray quote in a large file fails at once instead of freezing the server", () => {
  const { csvReader } = require("../lib/fabric/util.js"), t = Date.now(), c = csvReader(() => {}); c.push("a,b\n1,2\n");
  assert.throws(() => c.push('3,"x\n' + "4,5\n".repeat(500000)), /never closed/); assert.ok(Date.now() - t < 2000);
  const got = [], d = csvReader((f) => got.push(f)); d.push('a,b\n1,"two\nli""nes\nhere"\n3,4'); d.end(); assert.deepStrictEqual(got, [["a", "b"], ["1", 'two\nli"nes\nhere'], ["3", "4"]]);
});
test("Healthchecks is told only when a key is set, and the key is never printed", async () => {
  const h = hub(), lines = []; await A.alert(env({}), { fetchImpl: h.fetch, log: () => {} }); assert.strictEqual(h.pings.length, 0);
  await A.alert(env({ HC_PING_KEY: "sekret" }), { fetchImpl: h.fetch, log: () => {} }); await A.alert(env({ HC_PING_KEY: "sekret", JOB_RESULT: "failure" }), { fetchImpl: h.fetch, log: () => {} });
  assert.deepStrictEqual(h.pings, ["/sekret/rebuild?create=1", "/sekret/rebuild/fail?create=1"]);
  await A.alert(env({ HC_PING_KEY: "sekret" }), { log: (x) => lines.push(x), fetchImpl: async (u, o) => { if (/hc-ping/.test(u)) throw new Error("failed " + u); return h.fetch(u, o); } });
  assert.ok(/could not be reached/.test(lines.join()) && !/sekret/.test(lines.join()));
});
test("the run watch speaks for a job that stopped, not for one that is late", async () => {
  const at = (h) => iso(NOW - h * H), good = { "data-fetch": at(25.9), rebuild: at(20), "refresh-backup": at(30), fantasypros: at(33), "source-check": at(33), "history-copy": null }, files = { snapshot: at(26), page: at(40) };
  assert.deepStrictEqual(W.late(good, files, NOW), []);
  assert.strictEqual(W.late(Object.assign({}, good, { rebuild: at(124) }), files, NOW).length, 1); assert.strictEqual(W.late(good, { snapshot: at(31), page: null }, NOW).length, 2); assert.strictEqual(W.late(Object.assign({}, good, { rebuild: null }), files, NOW).length, 1);
  const seen = []; await W.main({ env: { GITHUB_REPOSITORY: "o/r" }, now: NOW, log: () => {}, fetchImpl: async (u) => { seen.push(u); return { ok: true, json: async () => ({ workflow_runs: [] }) }; } });
  for (const k of Object.keys(W.LIMITS)) assert.ok(fs.existsSync(path.join(root, ".github/workflows/" + k + ".yml")), k + " is a workflow"); assert.strictEqual(seen.length, Object.keys(W.LIMITS).length);
});
test("the time machine's archive is measured alike in both languages, at the limit too (DEC-045)", () => {
  const arch = require("../scripts/event-archive.js"), ev = (k) => ({ id: "e" + k, type: "news", ts: "2026-12-30T12:00:00.000Z", seenAt: "2026-12-30T12:00:00.000Z", teams: [], title: "Coach’s “plan” — José, naïve 🏈 " + "é".repeat(k % 40), url: "https://example.test/" + k, source: "rss-yahoo" });
  const files = [{ name: "2026-12-30.json", text: JSON.stringify({ events: Array.from({ length: 2000 }, (_, k) => ev(k)) }) }], a = arch.buildEventArchive(files, { today: "2026-12-31", publicSources: ["rss-yahoo"], abbrs: [], maxBytes: arch.ARCHIVE_MAX_BYTES }).archive;
  // top it up to exactly the limit
  const size = () => Buffer.byteLength(JSON.stringify(a), "utf8"), gap = arch.ARCHIVE_MAX_BYTES - size(); a.events[0].title += "x".repeat(gap); assert.strictEqual(size(), 200000);
  assert.deepStrictEqual(arch.validateEventArchive(a, ["rss-yahoo"], []), []);
  const f = path.join(os.tmpdir(), "archive-" + process.pid + ".json"); fs.writeFileSync(f, JSON.stringify(a));
  try {
    const r = spawnSync("python3", ["-c", "import sys,json;sys.path.insert(0,sys.argv[1]);import build;print(build.archive_bytes(json.load(open(sys.argv[2],encoding='utf-8'))),build.EVENT_ARCHIVE_MAX_BYTES)", path.join(root, "scripts"), f], { encoding: "utf8", env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: "1" }) });
    assert.strictEqual(r.stdout.trim(), "200000 200000", r.stderr);
  } finally { fs.unlinkSync(f); }
});
test("a page is dated by UTC wherever it is built, so an evening build here is not older than GitHub's", () => {
  const code = "import sys,time,datetime;sys.path.insert(0,sys.argv[1]);import build;a=time.gmtime();r=build.built_label();b=time.gmtime();f=lambda t:time.strftime('%b. ',t)+str(t.tm_mday)+time.strftime(', %Y',t);print(r in (f(a),f(b)), build.built_label(datetime.datetime(2027,1,2,3,7,tzinfo=datetime.timezone.utc)))";
  for (const TZ of ["Pacific/Kiritimati", "America/New_York", "Pacific/Pago_Pago"]) { const r = spawnSync("python3", ["-c", code, path.join(root, "scripts")], { encoding: "utf8", env: Object.assign({}, process.env, { TZ, PYTHONDONTWRITEBYTECODE: "1" }) }); assert.strictEqual(r.stdout.trim(), "True Jan. 2, 2027", TZ + " " + r.stderr); }   // the first and last are 25 hours apart: one of them is always on another day
  assert.match(fs.readFileSync(path.join(root, "scripts/build.py"), "utf8"), /"built": built_label\(\)/);
});
test("the workflows: every job that writes can report a failure, tests run on each change without rights, copies are never removed", () => {
  const wf = (n) => fs.readFileSync(path.join(root, ".github/workflows/" + n + ".yml"), "utf8");
  for (const n of fs.readdirSync(path.join(root, ".github/workflows")).map((f) => f.replace(".yml", "")).filter((n) => /^  schedule:/m.test(wf(n)))) {
    const alert = wf(n).split("\n  alert:\n")[1]; assert.ok(alert, n + " has an alert job");
    assert.ok(/if: always\(\) && github\.ref == 'refs\/heads\/main'/.test(alert) && /issues: write/.test(alert) && !/contents: write/.test(alert) && (n === "watch" ? /JOB_KEY: .*'watch-push' \|\| 'watch'/.test(alert) : alert.includes("JOB_KEY: " + n + "\n")) && /JOB_RESULT: \$\{\{ needs\.\w+\.result \}\}/.test(alert), n);
  }
  const t = wf("tests"); assert.ok(/pull_request:\n/.test(t) && !/pull_request_target/.test(t) && /permissions:\n  contents: read\n/.test(t) && !/secrets\.|: write/.test(t) && /run: npm test/.test(t));
  for (const n of ["data-fetch", "rebuild"]) assert.ok(wf(n).indexOf("publish-guard.js") > 0 && wf(n).indexOf("publish-guard.js") < wf(n).indexOf("git commit"), n + ": checked before it is committed");
  assert.ok(/npm test && node scripts\/publish-guard\.js && node scripts\/snapshot\.js/.test(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts.refresh));
  assert.ok(!/release delete|--force|--clobber/.test(wf("history-copy")));
});

process.exitCode = 1;
(async () => {
  let failed = 0; for (const [n, f] of tests) { try { await f(); } catch (e) { failed++; console.error("FAIL " + n + "\n  " + String(e && e.stack || e).split("\n").slice(0, 6).join("\n  ")); } }
  if (failed) { console.error(failed + " of " + tests.length + " guard tests failed"); process.exit(1); }
  process.exitCode = 0; console.log("ok: " + tests.length + " guard and alert tests pass");
})();
