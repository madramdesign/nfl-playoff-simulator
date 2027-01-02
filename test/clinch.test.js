"use strict";
// Who has clinched or is out, tiebreakers included (DEC-069): the file nflseedR's job writes, when the build refuses it, and how the
// page uses it. Run: node test/clinch.test.js (part of `npm test`); never the network.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), src = fs.readFileSync(path.join(root, "src/template.html"), "utf8").match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const data = () => new Function(fs.readFileSync(path.join(root, "test/fixtures/engine-data.js"), "utf8") + ";return D")();
const engine = (D) => new Function("__D", src.replace("var D=/*DATA*/;", "var D=__D;") + ";return {simulate,GAMES,TM,certain,needView,needHead}")(D);
const T = JSON.parse(fs.readFileSync(path.join(root, "shared/teams.json"), "utf8")), codes = (T.teams || T).map((t) => (t.a === "LAR" ? "LA" : t.a)), tests = [], test = (n, f) => tests.push([n, f]);

// The build's check of data/clinch.json against a small games file.
const CSV = ["game_id,season,game_type,home_score,away_score", "g1,2026,REG,24,17", "g2,2026,REG,10,13", "g3,2026,REG,NA,NA", "g4,2025,REG,1,0"].join("\n");
const file = (edit = () => {}) => { const c = { source: "nflseedR 2.1.0", season: 2026, teams: {}, results: { g1: 7, g2: -3 } }; for (const k of codes) c.teams[k] = { playoffs: "alive", division: "alive", top: "alive" }; c.teams.DEN = { playoffs: "clinched", division: "alive", top: "eliminated" }; c.teams.NYJ = { playoffs: "eliminated", division: "eliminated", top: "eliminated" }; c.teams.LA.division = "undecided"; edit(c); return c; };
const build = (c, csv = CSV) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "clinch-")), f = path.join(d, "c.json"); if (c !== null) fs.writeFileSync(f, typeof c === "string" ? c : JSON.stringify(c));
  const out = execFileSync("python3", ["-c", "import sys,json; sys.path.insert(0,sys.argv[1]); import build; print('\\n'+json.dumps(build.clinch_status(sys.argv[2],2026,sys.argv[3])))", path.join(root, "scripts"), csv, f], { encoding: "utf8" }); return JSON.parse(out.trim().split("\n").pop()); };
const ix = (k) => codes.indexOf(k);
test("a good file is used, in the page's team order", () => { const c = build(file()); assert.deepStrictEqual([c.games, c.teams.length, c.teams[ix("DEN")], c.teams[ix("NYJ")], c.teams[ix("LA")]], [2, 32, [1, 0, -1], [-1, -1, -1], [0, 0, 0]]); });
test("an older file is still right: games finished since then do not matter", () => assert.ok(build(file((c) => { delete c.results.g2; }))));
test("a result that changed, one that is gone, another season, no results, damage and no file: not used", () => {
  for (const c of [file((x) => { x.results.g1 = 8; }), file((x) => { x.results.g3 = 3; }), file((x) => { x.season = 2025; }), file((x) => { x.results = {}; }), file((x) => { delete x.teams.LA; }), file((x) => { x.teams.LA.top = "maybe"; }), "{", null]) assert.strictEqual(build(c), null);
});
test("a file that contradicts itself is not used", () => { for (const e of [(x) => { x.teams.NYJ.division = "clinched"; }, (x) => { x.teams.DEN.top = "clinched"; }, (x) => { for (const k of codes) x.teams[k].playoffs = "clinched"; }]) assert.strictEqual(build(file(e)), null); });

const row = (t, v) => { const D = data(); D.clinch = { source: "x", games: 1, teams: D.teams.map((_, i) => (i === t ? v : [0, 0, 0])) }; return D; };
test("the page shows what the file proves, and without a file nothing changes", () => {
  const plain = engine(data()), none = plain.GAMES.map(() => 0), was = plain.certain(none), t = was.indexOf(""); assert.ok(t >= 0);
  for (const [v, flag] of [[[1, 0, 0], "x"], [[1, 1, 0], "z"], [[-1, -1, -1], "e"], [[0, 0, 0], ""]]) { const now = engine(row(t, v)).certain(none); assert.strictEqual(now[t], flag); now.forEach((f, i) => { if (i !== t) assert.strictEqual(f, was[i]); }); }
});
test("what a team needs says clinched, out of the division and out of the No. 1 seed", () => {
  const none = engine(data()).GAMES.map(() => 0), say = (v, goal) => { const E = engine(row(3, v)), x = E.needView(E.simulate(none, 3, 1500).need, none, goal); return [x.settled, E.needHead(x)]; };
  assert.match(say([1, 0, 0], 0)[1], /have clinched a playoff spot/); assert.match(say([1, -1, -1], 1)[1], /can no longer win the division/); assert.match(say([1, 1, 1], 2)[1], /have clinched the No\. 1 seed/); assert.match(say([-1, -1, -1], 0)[1], /out of the playoff race/); assert.ok(!/^(in|out)$/.test(say([0, 0, 0], 0)[0]));
});
test("the published file and the page agree with the simulation: a clinched team never misses, one that is out never makes it", () => {
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8"), D = JSON.parse(html.match(/^var D=(.*);\s*$/m)[1]); if (!D.clinch) return;
  const E = engine(D), none = E.GAMES.map(() => 0), r = E.simulate(none, 0, 8000); D.clinch.teams.forEach(([p, d, s], i) => { const say = D.teams[i].a; if (p) assert.strictEqual(r.po[i], p > 0 ? r.n : 0, say); if (d) assert.strictEqual(r.dv[i], d > 0 ? r.n : 0, say + " division"); if (s) assert.strictEqual(r.seedC[i][0], s > 0 ? r.n : 0, say + " top"); });
});
test("it is worked out again only after a new or changed result", () => {
  const due = (saved, csv = CSV) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "clinch-")); fs.writeFileSync(d + "/g.csv", csv); if (saved) fs.writeFileSync(d + "/c.json", JSON.stringify(saved)); return execFileSync("python3", [path.join(root, "scripts/clinch_due.py"), d + "/g.csv", d + "/c.json"], { encoding: "utf8" }); };
  assert.strictEqual(due(file()), "season=2026\ndue=false\n"); for (const c of [null, file((x) => { delete x.results.g2; }), file((x) => { x.results.g1 = 8; }), file((x) => { x.season = 2025; })]) assert.match(due(c), /due=true/); assert.match(due(null, CSV.split("\n")[0]), /due=false/, "before the season's first result");
});
test("nflseedR runs apart: it can only read, its packages are of one date, and its file is the only thing taken", () => {
  const w = fs.readFileSync(path.join(root, ".github/workflows/rebuild.yml"), "utf8"), j = w.slice(w.indexOf("\n  clinch:"), w.indexOf("\n  rebuild:"));
  assert.ok(/permissions:\n\s+contents: read\n/.test(j) && /persist-credentials: false/.test(j) && !/secrets\.|git push|contents: write/.test(j)); assert.ok(/noble\/\d{4}-\d\d-\d\d"/.test(j) && /packageVersion\("nflseedR"\) == "/.test(j) && /path: clinch\.json\n/.test(j)); assert.ok(/needs: \[clinch\]\n[\s\S]*?if: always\(\)/.test(w), "a failed clinching job never stops the rebuild");
});
(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + (e.stack || e)); } if (bad) process.exit(1); console.log("ok: " + tests.length + " clinching tests pass"); })();
