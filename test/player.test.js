// A player's page (DEC-088), two teams side by side (DEC-089), the app and its saved copy (DEC-090).
// Run: node test/player.test.js (part of `npm test`).
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os"), root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const tests = [], test = (n, f) => tests.push([n, f]), UT = read("shared/teams.json"), ABBR = JSON.parse(UT).teams.map((t) => t.a), ix = (a) => ABBR.indexOf(a);
const { execFileSync } = require("child_process"), PL = require("../lib/players.js");
const fixture = () => new Function(read("test/fixtures/engine-data.js") + ";return D")(), engineSrc = read("src/template.html").match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const universe = fs.readdirSync(path.join(root, "src/universe")).filter((f) => f.endsWith(".js")).sort().map((f) => read("src/universe/" + f)).join("\n");
function load(D) { delete globalThis.NFLU; return new Function("__D", engineSrc.replace("var D=/*DATA*/;", "var D=__D;") + "\nvar UT=" + UT + ";\n" + universe + "\n;return {GAMES,TEAMS,D,NFLU,matchProb,modeProb,pairOf,setMode}")(D); }
const A = load(fixture()), N = A.NFLU, ID = "00-0000001", set = { season: 2026, through: 12, full: true, players: { [ID]: ["Pat Same", "WR", "BUF"], "00-0000002": ["Pat Same", "WR", "MIA"] }, tables: { receiving: { cols: ["id", "g", "tgt", "rec", "yds", "td"], rows: [[ID, 11, 90, 60, 800, 5], ["00-0000002", 11, 70, 50, 900, 5]] }, fantasy: { cols: ["id", "g", "wk", "wkopp", "wksnap"], rows: [[ID, 11, [10, null, 0], [5, null, 2], [0.9, null, 0.5]]] } } };

// ---- a player's page ----
test("a player is put together by his id; a namesake's injury, move or practice is never his", () => {
  const fabric = { injuries: { MIA: { players: [{ name: "Pat Same", gsisId: "00-0000002", status: "Out" }], reserve: [] } } };
  const moves = { v: 1, codes: [["add", "Signed to the roster"], ["trade", "Traded"]], rows: [["2026-09-10", ix("MIA"), null, 0, "Pat Same", "00-0000002"], ["2026-09-09", ix("BUF"), null, 0, "Pat Same", ID], ["2026-09-08", ix("BUF"), ix("KC"), 1, "Pat Same", ID], ["2026-09-07", ix("BUF"), null, 0, "Pat Same"]] };
  const f = N.playerFacts(ID, set, fabric, moves, null);
  assert.deepStrictEqual([f.name, f.team, f.injury, f.moves.map((m) => m.text)], ["Pat Same", "BUF", null, ["Bills: signed to the roster", "Traded from the Chiefs to the Bills"]]);
  assert.strictEqual(N.playerFacts("00-0000002", set, fabric, moves, null).injury.status, "Out");
  assert.strictEqual(N.playerFacts("00-0000009", set, fabric, moves, null), null, "nobody has this id"); for (const x of [null, "", "x", "../../etc", "00-1"]) assert.strictEqual(N.playerFacts(x, set, fabric, moves, null), null);
});
test("with no report, his newest move says his team; a cut says none; the statistics come last", () => {
  const codes = [["add", "Signed to the roster"], ["cut", "Waived"]], at = (rows) => { const f = N.playerFacts(ID, set, {}, { v: 1, codes, rows }, null); return [f.team, f.teamFrom]; }, r = (d, t, c) => [d, ix(t), null, c, "Pat Same", ID];
  assert.deepStrictEqual(at([r("2026-12-30", "MIA", 0), r("2026-12-08", "CHI", 1)]), ["MIA", "moves"]); assert.deepStrictEqual(at([r("2026-12-30", "MIA", 1), r("2026-12-08", "CHI", 0)]), [null, "moves"]); assert.deepStrictEqual(at([]), ["BUF", "statistics"]);
});
test("practice days are used only when one line of his own team's report fits", () => {
  const inj = { injuries: { BUF: { players: [{ name: "Pat Same", gsisId: ID, status: "Questionable" }] } } }, wk = (rows) => ({ v: 1, weeks: [{ w: 12, teams: { BUF: { days: ["2026-11-25"], p: rows } } }] }), row = ["Pat Same", "WR", "Knee", "Questionable", "L", "L"];
  assert.strictEqual(N.playerFacts(ID, set, inj, null, wk([row])).practice.length, 1); assert.strictEqual(N.playerFacts(ID, set, inj, null, wk([row, row])).practice.length, 0, "two of one name: neither");
});
test("status says what the reports list, and nothing more", () => {
  const S = N.playerStatus; assert.strictEqual(S({ injury: { status: "Out", type: "Knee" } }, 17), "Listed out for week 17 (knee)."); assert.strictEqual(S({ injury: { status: null } }, 17), "On the injury report with no game status for week 17.");
  assert.strictEqual(S({ reserve: { status: "RES", since: 9 } }), "He is on a reserve list since week 9."); assert.strictEqual(S({}), "", "no report is not a statement that he is fit"); assert.strictEqual(S({ pool: { group: "unsigned" } }), "On no roster in the latest files.");
});
test("ranks: only from a full table, most is first for counts, ties share a place", () => {
  const defs = { defs: { receiving: [{ id: "rec", label: "Receptions", unit: "n" }, { id: "yds", label: "Yards", unit: "n" }, { id: "td", label: "Touchdowns", unit: "n" }] } }, top = N.playerTop(defs, set, "receiving", ID);
  assert.deepStrictEqual(top.map((x) => [x.label, x.text, x.rank, x.of]), [["Receptions", "60", 1, 2], ["Yards", "800", 2, 2], ["Touchdowns", "5", 1, 2]]);
  assert.ok(N.playerTop(defs, Object.assign({}, set, { full: false }), "receiving", ID).every((x) => x.rank === null), "the page's own copy has the leaders only: no rank from it");
});
test("weeks without a number are left out, a zero is kept; tabs start with his position", () => {
  assert.deepStrictEqual(N.playerWeeks(set, ID), [{ w: 1, pts: 10, opp: 5, snap: 0.9 }, { w: 3, pts: 0, opp: 2, snap: 0.5 }]); assert.deepStrictEqual(N.playerWeeks(null, ID), []);
  const s = [{ tables: { rushing: { g: 1, car: 2 }, receiving: { g: 1, rec: 3 }, defense: { g: 1, solo: 0 } } }]; assert.deepStrictEqual(N.playerTabs("WR", s), ["receiving", "rushing"]); assert.deepStrictEqual(N.playerTabs("RB", s)[0], "rushing");
});
test("/api/player: every season he has, by id only; a strange id reaches no file", async () => {
  const y = JSON.parse(read("data/stats/2026.json")), q = y.tables.passing, id = q.rows[0][0], r = JSON.parse(await PL.player(id)), now = r.seasons[r.seasons.length - 1]; assert.strictEqual(r.id, id); assert.strictEqual(now.y, 2026);
  q.cols.forEach((c, i) => { if (c !== "id" && q.rows[0][i] != null) assert.strictEqual(now.tables.passing[c], q.rows[0][i], c); }); assert.ok(r.seasons.every((s, i) => !i || s.y > r.seasons[i - 1].y));
  for (const x of ["", "../2026", "00-0000000/../x", null, "00-00000000"]) assert.strictEqual(await PL.player(x), null); assert.strictEqual(await PL.player("99-9999999"), null);
});
test("/api/player answers again after a file changes, and passes over a file without him", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "nflu-pl-")), put = (yr, yds) => fs.writeFileSync(path.join(d, yr + ".json"), JSON.stringify({ season: yr, through: 1, players: { [ID]: ["P", "WR", "BUF"] }, tables: { receiving: { cols: ["id", "yds"], rows: [[ID, yds]] } } }));
  try { put(2025, 10); fs.writeFileSync(path.join(d, "2024.json"), "{damaged, and he is not in it"); assert.strictEqual(JSON.parse(await PL.player(ID, d)).seasons[0].tables.receiving.yds, 10); put(2025, 1234); assert.strictEqual(JSON.parse(await PL.player(ID, d)).seasons[0].tables.receiving.yds, 1234); } finally { fs.rmSync(d, { recursive: true }); }
});
test("/api/player looks one at a time, and remembers an id nobody has", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "nflu-pl-")), real = fs.promises.readFile; let now = 0, most = 0, reads = 0; for (const y of [2024, 2025]) fs.writeFileSync(path.join(d, y + ".json"), "{}");
  fs.promises.readFile = async (...a) => { reads++; most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 2)); try { return await real(...a); } finally { now--; } };
  try { await Promise.all(Array.from({ length: 20 }, (_, i) => PL.player("00-70000" + (10 + i), d))); assert.strictEqual(most, 1); reads = 0; await PL.player("00-7000010", d); assert.strictEqual(reads, 0);
    await new Promise((r) => setTimeout(r, 5)); const many = await Promise.allSettled(Array.from({ length: 80 }, (_, i) => PL.player("00-80000" + (10 + i), d))); assert.strictEqual(many.filter((x) => x.status === "rejected" && x.reason.busy).length, 20, "past a full line: told to wait"); } finally { fs.promises.readFile = real; fs.rmSync(d, { recursive: true }); }
});
test("addresses: only a player id or two different teams", () => {
  const P = (who) => N.parseUrlState("?view=match&who=" + who, { teams: ABBR }).who;
  assert.deepStrictEqual(["buf-kc", "BUF-BUF", "BUF-XXX", "00-0023459", "<b>", "00-1"].map(P), ["BUF-KC", undefined, undefined, "00-0023459", undefined, undefined]);
});

// ---- two teams side by side ----
test("the chance is the page's own: the scheduled game's number, else the ratings; conferences apart means a neutral site", () => {
  const g = A.GAMES[0], c = N.matchChance(g[2], g[3]); assert.strictEqual(c.p, A.modeProb(0)); assert.strictEqual(c.gi, 0);
  const on = (a, h) => A.GAMES.some((x) => x[2] === a && x[3] === h); let a = -1, h = -1, n = -1; for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) if (i !== j && !on(i, j)) { if (A.TEAMS[i].c === A.TEAMS[j].c) { a = i; h = j; } else n = [i, j]; }
  const s = N.matchChance(a, h); assert.deepStrictEqual([s.p, s.neutral, s.line], [A.matchProb(h, a, false), false, false]);
  const z = N.matchChance(n[0], n[1]), w = N.matchChance(n[1], n[0]); assert.ok(z.neutral); if (!on(n[1], n[0])) assert.ok(Math.abs(z.p + w.p - 1) < 1e-12, "at a neutral site it does not matter who is named second");
});
test("playoffs: the scheduled game keeps its line and site; the same teams the other way round, or after it is over, do not", () => {
  const D = fixture(), line = 0.9, build = (as, hs) => { const x = fixture(), h = x.teams.findIndex((t) => t.c === 0), a = x.teams.findIndex((t, i) => t.c === 0 && i !== h); x.games = []; x.post = [["2026_19_X_Y", 1, a, h, 0, "Jan 16", as, hs, line]]; return { x, a, h }; };
  const src = "\n;FIELD={official:true};return {NFLU,MR,SHRINK,HFA}", run = (b) => { delete globalThis.NFLU; return new Function("__D", engineSrc.replace("var D=/*DATA*/;", "var D=__D;") + "\nvar UT=" + UT + ";\n" + universe + src)(b.x); };
  const b = build(null, null), M = run(b), on = M.NFLU.matchChance(b.a, b.h), back = M.NFLU.matchChance(b.h, b.a), pure = (h, a) => 1 / (1 + Math.pow(10, -(M.SHRINK * (M.MR[h] - M.MR[a]) + M.HFA) / 400)); assert.ok(D);
  assert.ok(on.post && on.line && Math.abs(on.p - line) < 1e-9); assert.deepStrictEqual([back.post, back.line], [undefined, false]); assert.ok(Math.abs(back.p - pure(b.a, b.h)) < 1e-12);
  const o = build(10, 20), N2 = run(o), over = N2.NFLU.matchChance(o.a, o.h); assert.deepStrictEqual([over.post, over.line], [undefined, false]); assert.ok(Math.abs(over.p - line) > 0.01, "the old line is not the chance of a new game");
});
test("unit ranks: 1 is best for that side, and a mismatch is half the league", () => {
  const defs = { team: [{ id: "o_pepa", label: "x", unit: "epa", good: 1 }, { id: "d_pepa", label: "x", unit: "epa", good: -1 }] }, S = { defs, tables: { team: { cols: ["id", "o_pepa", "d_pepa"], rows: ABBR.map((t, i) => [t, 1 - i / 100, 1 - i / 100]) } } };
  const u = (i, j) => N.matchUnits(S, i, j)[0]; assert.deepStrictEqual([u(0, 0).off.rank, u(0, 0).def.rank], [1, 32]); assert.strictEqual(u(0, 15).edge, "off"); assert.strictEqual(u(0, 16).edge, "", "15 places is not half the league"); assert.strictEqual(u(31, 31).edge, "def"); assert.deepStrictEqual(N.matchUnits(null, 0, 1), []);
});
test("absences: starters only, the surest first; no report is not an empty one", () => {
  const p = (name, status, starter) => ({ name, status, starter }); assert.strictEqual(N.matchAbsences(undefined), null); assert.deepStrictEqual(N.matchAbsences({ players: [] }), []);
  assert.deepStrictEqual(N.matchAbsences({ players: [p("Q", "Questionable", true), p("B", "Out", false), p("O", "Out", true), p("N", null, true)], reserve: [{ name: "R", status: "RES", starter: true }, { name: "S", status: "RES" }] }).map((x) => x.p.name), ["O", "Q", "R"]);
});
test("meetings: both ways round, newest first, one line a game", () => {
  const D = fixture(); D.played = [[0, 1, 20, 10, 3]]; D.meet = [[2024, 5, 1, 0, 7, 14], [2025, 19, 0, 1, 3, 6], [2025, 2, 0, 2, 1, 2]]; D.season = 2026; D.post = []; const M = load(D).NFLU.matchMeetings(1, 0, [{ state: "post", week: 3, away: 0, home: 1, awayScore: 20, homeScore: 10 }]);
  assert.deepStrictEqual(M.map((m) => [m.y, m.week, m.as, m.hs]), [[2026, 3, 20, 10], [2025, 19, 3, 6], [2024, 5, 7, 14]]);
});
test("the build's meetings: finished games of the seasons before this one, a moved team under its present name", () => {
  const csv = "season,week,away_team,home_team,away_score,home_score\n2026,1,BUF,KC,1,2\n2025,1,BUF,KC,3,4\n2025,2,BUF,KC,,\n2021,20,OAK,SD,5,6\n2020,1,BUF,KC,7,8\n", out = execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'scripts');import build;print(json.dumps(build.meetings(sys.stdin.read(),2026)))"], { cwd: root, input: csv });
  assert.deepStrictEqual(JSON.parse(String(out)), [[2025, 1, ix("BUF"), ix("KC"), 3, 4], [2021, 20, ix("LV"), ix("LAC"), 5, 6]]);
});

// ---- the app ----
test("the saved copy is always called that, with its age; a fresh page is not", () => {
  const now = Date.parse("2027-01-02T12:00:00Z"), at = (h) => new Date(now - h * 36e5).toISOString(); assert.strictEqual(N.savedNote(null, now), ""); assert.strictEqual(N.savedNote("x", now), "");
  assert.match(N.savedNote(at(0.2), now), /less than an hour ago/); assert.match(N.savedNote(at(1), now), / 1 hour ago/); assert.match(N.savedNote(at(30), now), / 30 hours ago/); assert.match(N.savedNote(at(72), now), / 3 days ago/);
});
test("the app's files: every icon is there at its stated size, and the server sends them by their right type", async () => {
  const m = JSON.parse(read("public/app.webmanifest")); for (const i of m.icons) { const b = fs.readFileSync(path.join(root, "public", i.src)); assert.strictEqual(b.readUInt32BE(16) + "x" + b.readUInt32BE(20), i.sizes, i.src); } assert.ok(fs.existsSync(path.join(root, "public/icons/180.png")));
  const { server } = require("../server.js"); await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); const at = "http://127.0.0.1:" + server.address().port;
  try {
    for (const [f, t] of [["sw.js", /^text\/javascript/], ["app.webmanifest", /^application\/manifest\+json/], ["icons/192.png", /^image\/png/]]) { const r = await fetch(at + "/" + f); assert.strictEqual(r.status, 200, f); assert.match(r.headers.get("content-type"), t); assert.strictEqual(r.headers.get("cache-control"), "no-cache"); await r.arrayBuffer(); }
    const id = JSON.parse(read("data/stats/2026.json")).tables.passing.rows[0][0], r = await fetch(at + "/api/player/" + id); assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).id, id); for (const x of ["00-9999999", "%2e%2e%2f2026", ""]) assert.strictEqual((await fetch(at + "/api/player/" + x)).status, 404, x);
  } finally { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); }
});
test("the saved copy never touches the data addresses, and saves only a whole page of ours", () => {
  const sw = read("public/sw.js"), on = {}, asked = [], self = { addEventListener: (k, f) => { on[k] = f; }, location: { origin: "https://x" } }; new Function("self", "caches", "fetch", sw)(self, {}, () => { asked.push(1); return new Promise(() => {}); });
  const go = (url, mode) => { let took = false; on.fetch({ request: { url, mode, method: "GET" }, respondWith: () => { took = true; }, waitUntil: () => {} }); return took; };
  assert.deepStrictEqual([go("https://x/?view=sim", "navigate"), go("https://x/api/universe", "cors"), go("https://x/api/universe", "navigate"), go("https://x/icons/192.png", "no-cors"), go("https://y/", "navigate")], [true, false, false, false, false]);
  const isPage = new Function(/const isPage = .*?;(?=\s)/.exec(sw)[0] + "return isPage")(); assert.ok(isPage(read("src/template.html"))); assert.ok(!isPage(read("src/template.html").slice(0, -400)) && !isPage("<html><body>Starting</body></html>"));
});

(async () => { let bad = 0; for (const [n, f] of tests) { try { await f(); console.log("ok   " + n); } catch (e) { bad++; console.error("FAIL " + n + "\n     " + e.message); } } console.log(bad ? bad + " of " + tests.length + " failed" : "ok: " + tests.length + " player, matchup and app checks pass"); process.exit(bad ? 1 : 0); })();
