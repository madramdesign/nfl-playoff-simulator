// Checks, clocks, conflicts and labels (Phase 3, DEC-055): every kind of damaged input is caught, a sound one is not,
// differences in timing are not called conflicts, and nothing is "Verified" unless the evidence says so.
"use strict";
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const root = path.join(__dirname, ".."), C = require("../lib/fabric/checks.js"), K = require("../lib/fabric/clocks.js"), X = require("../lib/fabric/conflicts.js"), L = require("../src/universe/04-labels.js");
const pub = require("../lib/fabric/adapters/public.js"), H = require("../lib/record.js"), { createFabric } = require("../lib/fabric"), { validatePublicSnapshot } = require("../lib/contract.js");
const R = JSON.parse(fs.readFileSync(path.join(root, "shared/sources.json"), "utf8")), may = H.recordable(R);
const tests = [], test = (n, f) => tests.push([n, f]), NOW = Date.parse("2026-12-31T20:00:00Z"), HOUR = 3600000, iso = (h) => new Date(NOW - h * HOUR).toISOString();
const csv = (head, rows) => [head.join(",")].concat(rows.map((r) => head.map((c) => (r[c] == null ? "" : r[c])).join(","))).join("\n");
const levels = (f) => f.map((x) => x.rule + ":" + x.level), ctx = (more) => Object.assign({ season: 2026, now: NOW }, more);

// ---- files, sound and damaged, through the real readers ----
const T = ["BUF", "MIA", "NE", "NYJ", "BAL", "CIN", "CLE", "PIT"], GH = C.NEED["nflverse-games"];
const game = (week, a, h, more) => Object.assign({ season: 2026, game_type: "REG", week, gameday: week === 16 ? "2026-12-27" : "2027-01-03", gametime: "13:00", away_team: a, home_team: h, spread_line: 3, total_line: 44, game_id: `2026_${week}_${a}_${h}` }, week === 16 ? { away_score: 17, home_score: 20 } : {}, more);
const slate = (edit = () => {}) => { const g = [16, 17].flatMap((w) => [0, 2, 4, 6].map((i) => game(w, T[i], T[i + 1]))); edit(g); return g; };
const games = (edit, head = GH) => pub.normalizeGames(csv(head, slate(edit)), 2026, NOW), chkG = (edit, head, more) => C.checkSource("nflverse-games", games(edit, head), ctx(more));
test("a sound schedule passes", () => assert.deepStrictEqual(chkG(), []));
const G = [
  ["a missing column", null, "columns:hold", GH.filter((c) => c !== "spread_line")],
  ["a team that plays itself", (g) => { g[4].home_team = g[4].away_team; }, "logic:hold"],
  ["a team twice in one week", (g) => { g[5].away_team = g[4].away_team; }, "logic:hold"],
  ["a score of 174", (g) => { g[0].home_score = 174; }, "range:hold"],
  ["a score that is not whole", (g) => { g[0].home_score = 17.5; }, "range:hold"],
  ["a kickoff in another year", (g) => { g[4].gameday = "2029-01-03"; }, "range:hold"],
  ["a result before the kickoff", (g) => { g[4].away_score = 3; g[4].home_score = 6; }, "time:hold"],
  ["one score without the other", (g) => { g[0].away_score = null; }, "missing:aside"],
  ["a spread of 300", (g) => { g[4].spread_line = 300; }, "range:aside"],
  ["a total of 4", (g) => { g[4].total_line = 4; }, "range:aside"],
];
for (const [n, edit, want, head] of G) test("caught: " + n, () => assert.ok(levels(chkG(edit || undefined, head)).includes(want), JSON.stringify(chkG(edit || undefined, head))));
test("one score without the other leaves the game unfinished, never a final with a 0", () => { const d = games((g) => { g[0].away_score = null; }), g = [].concat(d.prev ? d.prev.games : [], d.games).find((x) => x.away === "BUF" && x.week === 16); assert.ok(g.state === "pre"); });
test("a schedule with a team that does not exist is refused by the reader itself", () => assert.throws(() => games((g) => { g[5].home_team = "XXX"; }), /unknown team/));
test("finished seasons that change are named", () => assert.deepStrictEqual(levels(chkG(undefined, undefined, { past: 5 })), ["finished-seasons:note"]));

const IH = C.NEED["nflverse-injuries"], inj = (n, edit = () => {}, head = IH) => { const l = Array.from({ length: n }, (_, i) => ({ season: 2026, week: 17, team: T[i % 8], gsis_id: "00-00" + (10000 + i), full_name: "P " + i, report_status: "Out", report_primary_injury: "Knee", practice_status: "Did Not Participate In Practice" })); edit(l); return pub.normalizeInjuries(csv(head, l), 2026); };
const chkI = (...a) => levels(C.checkSource("nflverse-injuries", inj(...a), ctx({ sizes: [200, 200, 200] })));
test("injury report: sound passes; columns, ids, duplicates and collapse are caught", () => {
  assert.deepStrictEqual(chkI(200), []); assert.ok(chkI(200, undefined, IH.filter((c) => c !== "report_status")).includes("columns:hold"));
  assert.ok(chkI(200, (l) => l.slice(0, 9).forEach((r) => { r.gsis_id = "x"; })).includes("ids:hold")); assert.ok(chkI(200, (l) => { l[0].gsis_id = ""; }).includes("ids:aside"));
  assert.ok(chkI(200, (l) => l.push(...l.slice(0, 9))).includes("duplicate:hold")); assert.ok(chkI(80).includes("collapse:hold")); assert.ok(chkI(200, (l) => l.forEach((r) => { r.week = 40; })).includes("range:hold"));
});
const roster = (n, edit = () => {}, drop) => { const rd = pub.rosterReader(2026), head = C.NEED["nflverse-rosters"].filter((c) => c !== drop), l = Array.from({ length: n }, (_, i) => ({ season: 2026, week: 17, team: T[i % 8], gsis_id: "00-00" + (10000 + i), full_name: "P " + i, position: "TE", status: "ACT" })); edit(l); for (const line of csv(head, l).split("\n")) rd.row ? rd.row(line.split(",")) : rd.line(line.split(",")); return rd.done(); };
const chkR = (more, ...a) => levels(C.checkSource("nflverse-rosters", roster(...a), ctx(more)));
test("rosters: sound passes, also in a bye week; columns, one player twice, collapse and a mass change are caught", () => {
  assert.deepStrictEqual(chkR({ sizes: [80, 81, 82] }, 640), []); assert.deepStrictEqual(chkR({ sizes: [80, 81, 82] }, 640, (l) => l.splice(0, 640, ...l.filter((r) => r.team !== "PIT"))), []);
  assert.ok(chkR({}, 640, undefined, "status").includes("columns:hold")); assert.ok(chkR({}, 640, (l) => l.push(...l.slice(0, 9).map((r) => Object.assign({}, r, { team: "PIT" })))).includes("duplicate:hold"));
  assert.ok(chkR({ sizes: [80, 81, 82] }, 240).includes("collapse:hold")); assert.ok(chkR({ changed: [{ field: "roster.team", of: 600, changed: 200 }] }, 640).includes("sudden:hold"));
  assert.deepStrictEqual(chkR({ changed: [{ field: "roster.status", of: 600, changed: 96 }] }, 640), [], "16% of statuses move in a normal week");
});
test("depth charts change a lot at cutdown and not in December", () => {
  const d = { teams: { PIT: [{}] }, asOf: {} }, big = { changed: [{ field: "depth", of: 100, changed: 48 }] }; assert.ok(levels(C.checkSource("nflverse-depth", d, ctx(big))).includes("sudden:hold"));
  assert.deepStrictEqual(C.checkSource("nflverse-depth", d, ctx(Object.assign({}, big, { now: Date.parse("2026-09-01T12:00:00Z") }))), []);
  assert.ok(levels(C.checkSource("nflverse-depth", { teams: {}, asOf: {} }, ctx())).includes("empty:hold"));
});
test("a time in the future and a week that is not the calendar's are caught", () => {
  const f = C.checkTogether({ asOf: { a: iso(-3), b: iso(1) }, weeks: { c: 19, d: 17 }, week: 17, now: NOW }); assert.deepStrictEqual(Object.keys(f).sort(), ["a", "c"]);
});
test("how much of an answer is new, against the record", () => {
  const facts = new Map(), state = new Map(); for (let i = 0; i < 10; i++) { const o = { entity: "p" + i, field: "roster.team", value: i < 3 ? "A" : "B", src: "s" }; facts.set(H.keyOf(o), o); state.set(H.keyOf(o), Object.assign({}, o, { value: "B" })); }
  assert.deepStrictEqual(H.shares(state, facts), [{ field: "roster.team", of: 10, changed: 3 }]);
});

// ---- report and hold, in the fabric ----
const fabric = (text, opts) => createFabric(Object.assign({ scopes: ["public"], season: 2026, now: () => NOW, cacheDir: null, fetchImpl: async (url) => {
  if (!/games\.csv/.test(url)) return { ok: false, status: 503, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
  return { ok: true, status: 200, headers: { get: (h) => (h === "last-modified" ? new Date(NOW - 5 * HOUR).toUTCString() : null) }, text: async () => text, json: async () => ({}) }; }, sleep: async () => {} }, opts));
const bad = csv(GH, slate((g) => { g[0].home_score = 174; })), good = csv(GH, slate());
test("report: a bad file is used and named; hold: it is refused; a person can let that one file through", async () => {
  const sha = H.sha(bad), run = async (text, o) => { const f = fabric(text, o), u = await f.universe({ fresh: true }); return u.sources["nflverse-games"]; };
  const [a, b, c, d, e] = await Promise.all([run(bad, { checks: "report" }), run(bad, { checks: "hold" }), run(bad, { checks: "hold", accepted: [{ source: "nflverse-games", sha256: sha, reason: "real", date: "2026-12-31" }] }), run(bad, { checks: "hold", accepted: [{ source: "nflverse-games", sha256: sha }] }), run(good, { checks: "hold" })]);
  assert.ok(a.status === "ok" && /^range: /.test(a.problem) && L.sourceState(a).word === "current"); assert.ok(b.status === "down" && /^held: range/.test(b.lastError)); assert.strictEqual(c.status, "ok"); assert.strictEqual(d.status, "down", "a reason and a date are needed");
  assert.ok(e.status === "ok" && !e.problem && e.facts.state === "ok" && e.maxStaleSec === 26 * 3600 && e.leads.includes("final-score"));
});
test("the setting in the repository only reports; holding needs the owner's yes", () => { const g = JSON.parse(fs.readFileSync(path.join(root, "shared/publish-guard.json"), "utf8")); assert.ok(["report", "hold"].includes(g.checks) && Array.isArray(g.accepted)); assert.ok(!/checks["']?\s*[:=]\s*["']hold/.test(fs.readFileSync(path.join(root, "scripts/fabric-snapshot.js"), "utf8"))); });

// ---- two clocks ----
const lim = (id) => R.sources.find((s) => s.id === id).limits, judge = (id, at, d, now = NOW) => K.judge(id, { at, from: at ? "x" : null }, lim(id), d, now).state;
test("an hourly check of a file that never changes is still old", () => {
  assert.strictEqual(judge("nflverse-depth", iso(10)), "ok"); assert.strictEqual(judge("nflverse-depth", iso(24 * 20)), "old"); assert.strictEqual(judge("nflverse-depth", null), "unknown");
  assert.strictEqual(judge("nflverse-games", iso(200), { quality: { waiting: 0 } }), "ok", "no game day is not a missing result"); assert.strictEqual(judge("nflverse-games", iso(200), { quality: { waiting: 2 } }), "old");
  const tue = Date.parse("2026-12-29T18:00:00Z"); assert.strictEqual(judge("nflverse-injuries", new Date(tue - 90 * HOUR).toISOString(), null, tue), "none"); assert.strictEqual(judge("nflverse-injuries", iso(90)), "old");
});
test("every source shows a facts date or says it has none", async () => {
  const u = await fabric(good, {}).universe({ fresh: true }); for (const s of Object.values(u.sources)) if (s.status === "ok") assert.ok(s.facts && (s.facts.at ? Number.isFinite(Date.parse(s.facts.at)) && s.facts.from : s.facts.state !== "ok" || s.id === "nflverse-games"), s.id);
});

// ---- conflicts ----
const ok = (id, h = 1) => ({ id, status: "ok", lastOk: iso(h) }), S = Object.fromEntries(["nflverse-games", "odds-api", "odds-scores", "nflverse-injuries", "nflverse-rosters", "nflverse-players"].map((id) => [id, ok(id)]));
const pre = (m, more) => Object.assign({ id: "g", gid: "2026_17_BUF_MIA", away: "BUF", home: "MIA", state: "pre", source: "nflverse-games", kickoff: iso(-60), odds: { source: "nflverse-games", spread: { current: 1.5 }, total: { current: 44 }, homeProb: { current: 0.48 } }, market: Object.assign({ source: "odds-api", at: iso(2), spread: 1.5, total: 44, homeProb: 0.48 }, m) }, more);
const find = (more) => X.findConflicts(Object.assign({ now: NOW, season: 2026, week: 17, sources: S }, more)), qb = (status, more) => ({ BUF: { reportWeek: 17, players: [Object.assign({ name: "Josh Allen", pos: "QB", status, gsisId: "00-0034857", source: "nflverse-injuries" }, more)] } });
const fp = (status, more) => Object.assign({ season: 2026, week: 17, fetched: iso(2), teams: { BUF: [{ name: "Josh Allen", status }] } }, more);
test("lines 3 points apart are a conflict only when read close together", () => {
  assert.deepStrictEqual(find({ games: [pre({ spread: -1 })] }), []); const [c] = find({ games: [pre({ spread: -3 })] }); assert.ok(c.kind === "line" && !c.timing && c.shown === "both" && c.values.length === 2);
  assert.strictEqual(find({ games: [pre({ spread: -3, at: iso(9.3) })] })[0].timing, true, "49ers and Seahawks, Nov. 28"); assert.deepStrictEqual(find({ games: [pre({ spread: -3 }, { state: "post" })] }), []);
  assert.deepStrictEqual(find({ games: [pre({ spread: -3 })], sources: Object.assign({}, S, { "odds-api": Object.assign(ok("odds-api"), { status: "stale" }) }) }), []);
});
test("kickoffs, final scores, designations and teams", () => {
  const odds = (h) => [{ home: "MIA", away: "BUF", kickoff: iso(-60 - h) }]; assert.deepStrictEqual(find({ games: [pre()], odds: odds(0.1) }), []); assert.strictEqual(find({ games: [pre()], odds: odds(3) })[0].field, "kickoff");
  const fin = [{ gid: "x", away: "BUF", home: "MIA", awayScore: 20, homeScore: 17, kickoff: iso(20), source: "nflverse-games" }], sc = (h) => [{ state: "post", home: "BUF", away: "MIA", homeScore: 20, awayScore: h, kickoff: iso(20) }]; assert.deepStrictEqual(find({ finals: fin, scores: sc(17) }), []); assert.strictEqual(find({ finals: fin, scores: sc(18) })[0].shown, "nflverse-games");
  assert.deepStrictEqual(find({ injuries: qb("Out"), fantasypros: fp("OUT") }), []); assert.deepStrictEqual(find({ injuries: qb("Questionable"), fantasypros: fp("IR") }), [], "a list is not a designation"); assert.deepStrictEqual(find({ injuries: qb(null), fantasypros: fp("OUT") }), [], "ahead, not in conflict"); assert.deepStrictEqual(find({ injuries: qb("Out"), fantasypros: fp("Questionable", { week: 16 }) }), []);
  const [c] = find({ injuries: qb("Out"), fantasypros: fp("Questionable") }); assert.deepStrictEqual(c.values.map((v) => v.value), ["Out", null], "their own word is not copied"); assert.ok(!/Questionable/.test(JSON.stringify(X.forRecord(c))));
  const rs = { rosters: { byGsis: { p: { team: "PIT", status: "ACT" } } }, players: { list: [{ gsisId: "p", name: "A B", team: "BAL" }] } }; assert.strictEqual(find(Object.assign({ since: () => iso(100) }, rs)).length, 1); assert.deepStrictEqual(find(Object.assign({ since: () => iso(5) }, rs)), [], "the daily list may move first"); assert.deepStrictEqual(find(rs), []);
});
test("a headline that says a ruled-out player will play, about him and not a teammate", () => {
  const e = (title) => [{ type: "news", title, ts: iso(5), teams: ["BUF"], source: "rss-yahoo", url: "https://x.test/1" }]; assert.strictEqual(find({ injuries: qb("Out"), events: e("Josh Allen expected to play Sunday vs. Dolphins") }).length, 1);
  for (const t of ["Without Josh Allen, James Cook expected to play Sunday", "Josh Allen ruled out for Sunday"]) assert.deepStrictEqual(find({ injuries: qb("Out"), events: e(t) }), [], t);
});
test("a conflict is recorded once, and closed only when both sources answered", () => {
  const u = (conflicts, st = "ok") => ({ season: 2026, sources: { "odds-api": { status: st, lastOk: iso(1) }, "nflverse-games": ok("nflverse-games") }, conflicts }), at = () => iso(1), s = new Map(), step = (x) => { const c = H.changes(s, H.factsOf(x, null, may), at); H.apply(s, c.lines); return c.lines; };
  const c = find({ games: [pre({ spread: -3 })] }); assert.strictEqual(step(u(c)).length, 1); assert.strictEqual(step(u(c)).length, 0); assert.strictEqual(step(u([], "down")).length, 0); assert.strictEqual(step(u(undefined)).length, 0);
  const l = step(u([])); assert.ok(l.length === 1 && l[0].value === null && l[0].src === "checks"); assert.strictEqual(step(u(find({ games: [pre({ spread: -3, at: iso(9.3) })] }))).length, 0, "timing is not recorded");
});
test("a payload that carries FantasyPros's word or a malformed conflict is not published", () => {
  const p = (c) => validatePublicSnapshot({ sources: {}, conflicts: c }, []).filter((x) => /^conflicts/.test(x)).length, c = find({ injuries: qb("Out"), fantasypros: fp("Questionable") }); assert.strictEqual(p(c), 0);
  const d = JSON.parse(JSON.stringify(c)); d[0].values[1].value = "Questionable"; assert.strictEqual(p(d), 1); assert.strictEqual(p([{}]), 1); assert.strictEqual(p("x"), 1);
});

// ---- labels ----
const src = { off: { status: "ok", kind: "reported", leads: ["injury-status"], by: "NFL injury report via nflverse" }, one: { status: "ok", kind: "reported", by: "ESPN" }, est: { status: "ok", kind: "estimate" }, news: { status: "ok", kind: "claim" } }, lab = (id, o, ch) => L.labelFact("injury-status", id, Object.assign({}, src, { off: Object.assign({}, src.off, ch) }), o);
test("Verified only from the leader, current by both clocks, with its checks passed and no conflict", () => {
  assert.strictEqual(lab("off").text, "Verified: NFL injury report via nflverse"); assert.strictEqual(L.labelFact("final-score", "off", src).kind, "reported", "it leads for another fact"); assert.ok(/not stated/.test(L.labelFact("betting-line", "nflverse-games", { "nflverse-games": Object.assign({}, src.off, { leads: ["schedule"] }) }).text)); assert.strictEqual(lab("one").kind, "reported");
  for (const ch of [{ status: "stale" }, { facts: { state: "old" } }, { problem: "range: x" }]) assert.deepStrictEqual([lab("off", null, ch).kind, lab("off", null, ch).confidence], ["reported", "low"]);
  assert.strictEqual(lab("off", { conflict: true }).kind, "conflict"); assert.strictEqual(lab("est").kind, "estimate"); assert.strictEqual(lab("news").kind, "claim"); assert.strictEqual(lab("nobody").kind, "reported"); assert.strictEqual(lab("constructor").confidence, "low");
});
test("two copies of one agency's story count once, and a headline stays a claim", () => {
  const e = (pubs, data) => L.labelEvent({ type: "news", source: "news", sources: pubs.map((publisher) => ({ publisher })), data }, src, []); assert.strictEqual(L.publisherFamilies([{ publisher: "AP (via WBAL-TV)" }, { publisher: "AP (via ESPN)" }]), 1);
  assert.deepStrictEqual([e(["AP (via A)", "AP (via B)"]).confidence, e(["AP", "ESPN"]).confidence, e(["AP", "ESPN"]).kind], ["low", "medium", "claim"]); assert.strictEqual(L.labelEvent({ type: "playoff_move" }, src, []).kind, "estimate");
});
test("the page and the assistant show no confidence percentage", () => {
  for (const f of fs.readdirSync(path.join(root, "src/universe"))) assert.ok(!/confidence\s*\*\s*100/.test(fs.readFileSync(path.join(root, "src/universe", f), "utf8")), f); assert.ok(!/confidence: e\.confidence/.test(fs.readFileSync(path.join(root, "mcp/tools.js"), "utf8")));
});
test("one word for each state", () => {
  const w = (s) => L.sourceState(s).word; assert.deepStrictEqual([w({ status: "ok", ageSec: 10, everySec: 100 }), w({ status: "ok", ageSec: 200, everySec: 100 }), w({ status: "stale" }), w({ status: "ok", facts: { state: "old", why: "x" } }), w({ status: "down" }), w({ status: "stale", lastError: "held: range: x" }), w({ status: "disabled" }), w({ status: "pending" })], ["current", "delayed", "stale", "stale", "missing", "held", "off", "loading"]);
});
(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); console.log("ok   " + n); } catch (e) { bad++; console.log("FAIL " + n + "\n" + (e && e.stack)); } console.log(bad ? bad + " failed" : "all " + tests.length + " checks tests passed"); process.exit(bad ? 1 : 0); })();
