"use strict";
// What can be settled this week (DEC-075), the Back button (DEC-076), finished games (DEC-077), the daily digest (DEC-078),
// calendars and feeds (DEC-079) and the picture (DEC-080). Run: node test/season.test.js (part of `npm test`); never the network.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8"), tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), n));
const src = read("src/template.html").match(/<script id="engine">([\s\S]*?)<\/script>/)[1], data = () => new Function(read("test/fixtures/engine-data.js") + ";return D")();
const engine = (D) => new Function("__D", src.replace("var D=/*DATA*/;", "var D=__D;") + ";return {D,simulate,GAMES,TM,FIELD,certain,weekScenarios,condText,scenHead,changeWatch,explainChange,postWinner,blendProb,matchProb}")(D);
const G = require("../src/universe/27-digest.js"), F = require("../lib/follow.js"), { pastGame } = require("../lib/past-games.js"), { validateGameDetail } = require("../lib/contract.js"), ABBR = JSON.parse(read("shared/teams.json")).teams.map((t) => t.a);
const py = (code, ...args) => JSON.parse(execFileSync("python3", ["-c", "import sys,json; sys.path.insert(0,sys.argv[1]); " + code, path.join(root, "scripts"), ...args], { encoding: "utf8" }).trim().split("\n").pop());
const pageData = () => JSON.parse(read("public/index.html").match(/^var D=(.*);\s*$/m)[1]), tests = [], test = (n, f) => tests.push([n, f]);

// ---- the week's scenarios ----
const CSV = ["game_id,season,game_type,week,home_score,away_score", "g1,2026,REG,16,24,17", "g2,2026,REG,17,NA,NA", "g3,2026,REG,17,NA,NA"].join("\n");
const scen = (edit = () => {}) => { const s = { source: "nflseedR 2.1.0", season: 2026, week: 17, upTo: 3, games: ["g2", "g3"], results: { g1: 7 }, rows: [{ team: "LA", goal: "division", how: "clinched", sets: [[[0, 1], [1, 6]], [[1, 2]]] }] }; edit(s); return s; };
const buildScen = (s, csv = CSV) => { const f = path.join(tmp("scen-"), "s.json"); if (s !== null) fs.writeFileSync(f, typeof s === "string" ? s : JSON.stringify(s)); return py("import build; print('\\n'+json.dumps(build.scenarios(sys.argv[2],2026,sys.argv[3])))", csv, f); };
test("scenarios: a good file is used, shortest way first", () => { const r = buildScen(scen()); assert.deepStrictEqual([r.week, r.games, r.rows[0].slice(1)], [17, ["g2", "g3"], [1, 1, [[[1, 2]], [[0, 1], [1, 6]]]]]); });
test("scenarios: refused after a newer, changed or missing result, and when damaged", () => {
  const played = CSV.replace("g3,2026,REG,17,NA,NA", "g3,2026,REG,17,3,0"), bad = [[scen(), played], [scen((s) => { s.results.g1 = 8; })], [scen((s) => { s.results = {}; })], [scen((s) => { s.season = 2025; })], [scen((s) => { s.games[1] = "g9"; })], [scen((s) => { s.rows[0].team = "XXX"; })], [scen((s) => { s.rows[0].sets = [[]]; })], [scen((s) => { s.rows[0].sets = [[[5, 1]]]; })], [scen((s) => { s.rows[0].sets = [[[0, 7]]]; })], ["{"], [null]];
  bad.forEach((b, i) => assert.strictEqual(buildScen(...b), null, "case " + i));
});
const withScen = (make) => { const D = data(), g = D.games; D.scen = { source: "x", week: g[0][1], upTo: 3, games: [g[0][0], g[1][0]], rows: make(g) }; return engine(D); };
test("scenarios in words: the team's own result first, a tie named, a result that is in marked, one that cannot happen dropped", () => {
  const E = withScen((g) => [[g[0][3], 0, 1, [[[1, 1], [0, 5]], [[0, 2]]]]]), t = E.GAMES[0][3], S = E.weekScenarios(), one = S.rows[0];
  assert.deepStrictEqual(one.sets.map((s) => s[0].text), ["a win or tie", "a loss"]); assert.match(E.scenHead(one), /clinch a playoff spot with$/); assert.strictEqual(one.team, t);
  const won = E.weekScenarios((gi) => (gi === 0 ? 1 : 0)).rows[0]; assert.strictEqual(won.sets.length, 1); assert.deepStrictEqual(won.sets[0].map((c) => c.done), [true, false]);
  assert.strictEqual(E.weekScenarios((gi) => (gi === 0 ? 2 : 1)).rows[0].sets.length, 1); assert.strictEqual(E.condText(t, 0, 3, E.certain(E.GAMES.map(() => 0))).slice(0, 9), "no tie in");
  const D = data(); assert.strictEqual(engine(D).weekScenarios(), null); D.scen = { week: 1, games: ["gone"], rows: [] }; assert.strictEqual(engine(D).weekScenarios(), null);
});
test("winning the division already says the playoffs; being out of the playoffs already says the division", () => {
  const same = [[[0, 1]]], E = withScen((g) => [[g[0][3], 0, 1, same], [g[0][3], 1, 1, same], [g[0][2], 0, -1, same], [g[0][2], 1, -1, same]]);
  assert.deepStrictEqual(E.weekScenarios().rows.map((r) => [r.goal, r.how]), [[1, 1], [0, -1]]);
});
test("every line in the page holds in the simulation: with its results picked, the team always clinches or is always out", () => {
  const D = pageData(); if (!D.scen) return; const E = engine(D), ix = D.scen.games.map((id) => E.GAMES.findIndex((g) => g[0] === id)); let n = 0;
  for (const [t, goal, how, sets] of D.scen.rows) for (const s of sets) {
    if (goal === 2 || s.some(([, b]) => !(b & 3))) continue;      // ties cannot be picked, and the simulation counts the top seed elsewhere
    const picks = E.GAMES.map(() => 0); s.forEach(([g, b]) => { picks[ix[g]] = b & 1 ? 2 : 1; }); const r = E.simulate(picks, t, 400), got = (goal ? r.dv : r.po)[t]; n++;
    assert.strictEqual(got, how > 0 ? r.n : 0, D.teams[t].a + " " + goal + " " + how + " " + JSON.stringify(s));
  }
  assert.ok(n > 0 || !D.scen.rows.length);
});
test("the card lists both conferences (an early version compared their names wrongly and said nobody could clinch)", () => { const t = read("src/template.html"); assert.ok(/TM\[r\.team\]\.c===ci/.test(t) && !/\]\.c===c\}/.test(t.slice(t.indexOf("function drawScen")))); });

// ---- finished games ----
const HEAD = "game_id,play_id,posteam,defteam,qtr,time,play_type,yards_gained,sp,home_team,away_team,home_score,away_score,total_home_score,total_away_score,fixed_drive,fixed_drive_result,vegas_home_wp,td_team,td_player_id,rush_touchdown,rush_attempt,field_goal_result,kick_distance,kicker_player_name,extra_point_result,yardline_100,drive_play_count,ydsnet,drive_time_of_possession,td_player_name,roof,desc,defensive_two_point_conv,location".split(",");
const play = (o) => HEAD.map((h) => (h in o ? o[h] : { game_id: "2026_01_LA_SEA", home_team: "SEA", away_team: "LA", home_score: 3, away_score: 7, qtr: 1, time: "10:00", vegas_home_wp: ".5", fixed_drive: 1, drive_time_of_possession: "2:00" }[h] ?? "")).join(",");
const PLAYS = [{ play_id: 1, posteam: "LA", defteam: "SEA", play_type: "run", yards_gained: 9, sp: 1, td_team: "LA", td_player_id: "00-0000001", rush_touchdown: 1, total_away_score: 6, total_home_score: 0, fixed_drive_result: "Touchdown", yardline_100: 9 },
  { play_id: 2, posteam: "LA", defteam: "SEA", play_type: "extra_point", sp: 1, extra_point_result: "good", kicker_player_name: "K.Icker", total_away_score: 7, total_home_score: 0 },
  { play_id: 3, posteam: "SEA", defteam: "LA", qtr: 2, time: "00:04", play_type: "field_goal", sp: 1, field_goal_result: "made", kick_distance: 41, kicker_player_name: "K.Icker", total_away_score: 7, total_home_score: 3, fixed_drive: 2, fixed_drive_result: "Field goal" }];
const PH = "player_id,player_display_name,game_id,team,attempts,completions,passing_yards,passing_tds,passing_interceptions,carries,rushing_yards,rushing_tds,def_tackles_solo,fg_att,fg_made,pt_att";
const games = (plays, better) => { const d = tmp("games-"); fs.writeFileSync(d + "/p.csv", [HEAD.join(",")].concat(plays.map(play)).join("\n")); fs.writeFileSync(d + "/w.csv", [PH, "00-0000001,Al Runner,2026_01_LA_SEA,LA,0,0,0,0,0,5,31,1,0,0,0,0", "00-0000002,Bo Thrower,2026_01_LA_SEA,SEA,20,10,120,0,1,0,0,0,0,0,0,0"].join("\n"));
  return py("import games as g; b,n=g.boxes(sys.argv[2]+'/w.csv'); print('\\n'+json.dumps(g.games(sys.argv[2]+'/p.csv',n,b,'2026-09-15T00:00:00Z'," + (better ? "{('2026_01_LA_SEA','LA'):{'pyd':0,'ryd':31,'pen':2,'penyd':15,'fl':1,'ints':0}}" : "None") + ")))", d); };
test("a finished game: score by quarter, scoring plays in our own words, box score, in the page's shape", () => {
  const [out, left] = games(PLAYS), d = out["2026_01_LA_SEA"]; assert.deepStrictEqual(left, {}); assert.deepStrictEqual(validateGameDetail(d, ABBR), []);
  assert.deepStrictEqual([d.header.away, d.linescore.away, d.linescore.home], ["LAR", [7, 0], [0, 3]]); assert.deepStrictEqual(d.scoring.map((s) => [s.clock, s.text, s.awayScore, s.homeScore]), [["10:00", "Al Runner 9-yard run (K.Icker kick good)", 7, 0], ["0:04", "K.Icker 41-yard field goal", 7, 3]]);
  assert.strictEqual(d.box.away[0].rows[0].name, "Al Runner"); assert.deepStrictEqual(d.box.home[0].rows[0].stats, ["10/20", "120", "6.0", "0", "1", "0-0", "47.9"]);
});
test("a repeated play counts once; a game that does not add up is left out and named", () => {
  assert.strictEqual(Object.keys(games(PLAYS.concat(PLAYS[2]))[0]).length, 1); const [out, left] = games(PLAYS.slice(0, 2)); assert.deepStrictEqual(out, {}); assert.match(left["2026_01_LA_SEA"], /7-0, the final was 7-3/);
});
test("a try the defense ran back is said, since it explains the other side's two points", () => {
  const P = [PLAYS[0], { ...PLAYS[1], extra_point_result: "blocked", defensive_two_point_conv: 1, total_away_score: 6, total_home_score: 2 }, { ...PLAYS[2], total_away_score: 6, total_home_score: 5 }].map((p) => ({ ...p, home_score: 5, away_score: 6 }));
  assert.strictEqual(games(P)[0]["2026_01_LA_SEA"].scoring[0].text, "Al Runner 9-yard run (K.Icker kick no good; the defense ran it back for two)");
});
test("nflverse's own team figures are used where there are any", () => { const t = games(PLAYS, true)[0]["2026_01_LA_SEA"].teamStats, v = (k) => t.find((x) => x.key === k).away; assert.deepStrictEqual([v("rushingYards"), v("totalPenaltiesYards"), v("turnovers"), v("fumblesLost")], ["31", "2-15", "1", "1"]); });
test("every saved game passes the page's check and its parts add up", () => {
  const dir = path.join(root, "data/games"); if (!fs.existsSync(dir)) return;
  for (const y of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, y))) { const d = JSON.parse(fs.readFileSync(path.join(dir, y, f), "utf8")); if (f === "index.json") { assert.ok(d.games.length && Object.values(d.sources).every((s) => /^https:/.test(s.url) && s.sha256)); continue; }
    assert.deepStrictEqual(validateGameDetail(d, ABBR), [], f); const sum = (a) => a.reduce((x, n) => x + n, 0); assert.deepStrictEqual([sum(d.linescore.away), sum(d.linescore.home)], [d.header.awayScore, d.header.homeScore], f); }
});
// the officials (DEC-085): a whole run against a pretend web, so what a failure costs is tested too
const OFF = (rows) => "game_id,official_name,position,jersey_number\n" + rows.map((r) => r.join(",")).join("\n"), ONE = "2026_01_LA_SEA";
const CREW = [[ONE, "Una Ump", "Umpire", 2], [ONE, "Rae  Ref", "Referee", 1], [ONE, "Rae Ref", "Referee", 1], ["2026_01_NE_NYJ", "Other Game", "Referee", 3]];
const runs = (steps) => { const d = tmp("games-"); fs.writeFileSync(d + "/p.csv", [HEAD.join(",")].concat(PLAYS.map(play)).join("\n")); fs.writeFileSync(d + "/w.csv", [PH, "00-0000001,Al Runner," + ONE + ",LA,0,0,0,0,0,5,31,1,0,0,0,0"].join("\n"));
  fs.writeFileSync(d + "/t.csv", "game_id,team,passing_yards,sack_yards_lost,rushing_yards,penalties,penalty_yards,fumbles_lost_total,passing_interceptions\n"); fs.writeFileSync(d + "/steps.json", JSON.stringify(steps));
  return py(`import os, games as g
d = sys.argv[2]; out = []
class W:
    def file(s, u): return "o" if "/officials/" in u else "p" if "/pbp/" in u else "t" if "stats_team" in u else "w"
    def head(s, u):
        k = s.file(u)
        if k == "o" and s.o.get("gone") == 1: raise OSError("HTTP 404")
        return {"modified": s.o["day"] if k == "o" else s.o.get("plays", "1")}
    def get(s, u):
        k = s.file(u); s.got.append(k)
        if k == "o":
            if s.o.get("gone"): raise OSError("HTTP 404")
            s.saved = os.path.exists(d + "/out/2026/${ONE}.json"); open(d + "/o.csv", "w").write(s.o["text"])
        return d + "/" + k + ".csv", {"url": u, "modified": s.head(u)["modified"], "at": "x", "bytes": 1, "sha256": "x"}
for st in json.load(open(d + "/steps.json")):
    w = W(); w.o = st; w.got = []; said = []; g.run(2026, d + "/out", w, log=said.append)
    out.append({"got": "".join(w.got), "said": " ".join(said), "saved": getattr(w, "saved", None), "officials": json.load(open(d + "/out/2026/${ONE}.json"))["info"]["officials"], "files": sorted(json.load(open(d + "/out/2026/index.json"))["sources"])})
print("\\n" + json.dumps(out))`, d); };
const REF = [{ name: "Rae Ref", position: "Referee" }, { name: "Una Ump", position: "Umpire" }];
test("officials: the referee first, each once, only their own game's; a crew that comes later is added without reading the plays again", () => {
  const r = runs([{ day: "1", text: OFF([CREW[3]]) }, { day: "2", text: OFF(CREW) }, { day: "2", text: OFF([]) }, { day: "2", plays: "2", text: OFF(CREW) }]);
  assert.deepStrictEqual(r.map((x) => x.officials), [[], REF, REF, REF]); assert.deepStrictEqual(r.map((x) => x.got.replace(/[pwt]+/, "plays ")), ["plays o", "o", "", "plays o"]);
  assert.ok(r[0].saved, "the games are saved before the officials are asked for"); assert.strictEqual(r[2].said, "games: nothing new"); assert.ok(r.every((x) => x.files.length === 4));
});
test("officials: a missing, broken, short or odd file never costs the games or a crew already saved", () => {
  const two = OFF(CREW.concat([[ONE, "Sam Second", "Referee", 9]])), many = OFF(CREW.concat(Array.from({ length: 10 }, (_, i) => [ONE, "Extra " + i, "Judge " + i, i]))), short = OFF(CREW.slice(1));
  const r = runs([{ gone: 1 }, { day: "1", text: OFF(CREW) }, { gone: 1 }, { gone: 1, plays: "2" }, { day: "3", gone: 2, plays: "2" }, { day: "3", plays: "2", text: "a,b\n1,2" }, { day: "4", plays: "2", text: two }, { day: "5", plays: "2", text: many }, { day: "6", plays: "2", text: short }]);
  assert.deepStrictEqual(r.map((x) => x.officials), [[]].concat(Array(8).fill(REF))); assert.deepStrictEqual(r.map((x) => /p/.test(x.got)), [true, false, false, true, false, false, false, false, false], "only new plays are a reason to read the plays");
  assert.match(r[3].said, /1 finished.*officials: none this time/); assert.deepStrictEqual(runs([{ day: "1", text: two }])[0].officials, [], "two referees: no crew is shown");
});
test("only a game id can name a file", async () => { for (const id of ["../../package", "2026_01_LA_SEA/../index", "index", "", "2026_01_la_sea"]) assert.strictEqual(await pastGame(id), null); });
test("the data fetch makes them, cannot fail because of it, and commits them", () => { const w = read(".github/workflows/data-fetch.yml"), i = w.indexOf("Refresh the finished games"); assert.ok(i > w.indexOf("scripts/stats.py") && /continue-on-error: true/.test(w.slice(i, i + 250)) && /git add data\/fabric data\/stats data\/games/.test(w)); });

// ---- the digest ----
const day = (D) => { const E = engine(D), g = D.games[0]; D.built = "Jan. 2, 2027"; D.prev = { v: 2, date: "2027-01-01", teams: D.teams.map((t) => t.a), playoffs: D.teams.map(() => 0.5), probs: {}, gaps: {}, games: {}, lines: {} }; return { E, g }; };
test("digest: results, an upset, what moved and why, what is settled, and news with a source only", () => {
  const D = data(), { E } = day(D), a = 0, h = 1, A = D.teams[a].a, H = D.teams[h].a; D.played = D.played.concat([[a, h, 20, 17, 1]]); D.prev.probs["2026_01_" + A + "_" + H] = 0.8;
  D.news = [{ date: "2027-01-01", team: 3, headline: "H", summary: "S", source: "AP", url: "https://x.test/1" }, { date: "2027-01-01", team: 3, headline: "no link", url: "javascript:alert(1)" }, { date: "2026-12-01", team: 3, headline: "old", url: "https://x.test/2" }];
  const why = { teams: D.teams.map((_, i) => ({ team: i, was: 0.5, now: i ? 0.5 : 0.6, total: i ? 0 : 0.1, own: i ? 0 : 0.08, others: i ? 0 : 0.02, lines: 0, ratings: 0, results: i ? [] : [{ away: a, home: h, awayScore: 20, homeScore: 17 }], moves: [] })) }, flags = D.teams.map((_, i) => (i === 2 ? "e" : i === 4 ? "z" : ""));
  const yes = (f) => ({ v: 1, day: "2026-12-31", flags: f }), d = G.digestOf(E, why, flags, yes(D.teams.map((_, i) => (i === 4 ? "x" : "")))), nick = (x) => x;
  assert.deepStrictEqual([d.day, d.results.length, d.results[0].upset, d.movers.length, d.news.length], ["2027-01-02", 1, true, 1, 1]); assert.match(d.movers[0].why, /^Mostly beating the .* 20–17, then other teams' results\.$/);
  assert.deepStrictEqual(d.settled.map((s) => s.team), [D.teams[2].a, D.teams[4].a]); assert.match(d.settled[0].text, /out of the playoffs/); assert.match(d.settled[1].text, /won the division/); assert.match(G.digestResult(d.results[0], nick), /an upset: our chance for them was 20%/);
  assert.deepStrictEqual(G.digestOf(E, why, flags, yes(flags)).settled, []); D.prev = null; assert.strictEqual(G.digestOf(E, null, flags, null), null);
});
test("digest: a playoff game is a result, its loser is out, and the Super Bowl's winner has won it", () => {
  const D = data(), { E } = day(D), a = (i) => D.teams[i].a, id = (w, x, y) => ["2026", w, a(x), a(y)].join("_"), flags = D.teams.map(() => "x"); D.played = []; D.built = "Feb. 15, 2027"; D.prev.probs = { [id(19, 0, 1)]: 0.3, [id(22, 2, 3)]: 0.5, [id(20, 4, 5)]: 0.5 };
  D.post = [[id(19, 0, 1), 1, 0, 1, 0, "", 10, 24, null], [id(22, 2, 3), 4, 2, 3, 1, "", 30, 20, null], [id(20, 4, 5), 2, 4, 5, 0, "", null, null, null]];
  const d = G.digestOf(E, null, flags, { v: 1, day: "2026-12-31", flags }); assert.deepStrictEqual([d.results.length, d.results[0].upset, G.digestRace(D.prev)], [2, true, false]); const n = (i) => D.teams[i].n;
  assert.deepStrictEqual(d.settled.map((s) => s.text), [`The ${n(0)} are out after losing the wild card game to the ${n(1)}.`, `The ${n(3)} are out after losing the Super Bowl to the ${n(2)}.`, `The ${n(2)} have won the Super Bowl.`]);
  const text = G.atomOf({ D, TM: D.teams }, [d], null, "https://h.test/"); assert.ok(!/A quiet day/.test(text));
});
test("digest: nothing told yesterday is told again, and the next one starts where it left off", () => {
  const D = data(), { E } = day(D), A = D.teams[0].a, B = D.teams[1].a, one = "2026_01_" + A + "_" + B, two = "2026_01_" + B + "_" + A; D.built = "Jan. 3, 2027"; D.prev.date = "2027-01-02"; D.prev.probs = { [one]: 0.6, [two]: 0.6 }; D.prev.games = {}; D.played = [[0, 1, 20, 17, 1], [1, 0, 20, 17, 1]];
  const url = "https://x.test/1"; D.news = [{ date: "2027-01-02", team: 3, headline: "H", url }]; const before = { v: 1, day: "2027-01-02", flags: [], news: [{ url }], moves: [], teams: { [A]: { now: 0.7 } }, state: { probs: { [two]: 0.55 }, lines: {} } }, d = G.digestOf(E, null, D.teams.map(() => ""), before);
  assert.deepStrictEqual([d.results.map((r) => [r.id, r.was]), d.news.length, d.since], [[[two, 0.55]], 0, "2027-01-02"]); assert.strictEqual(G.digestBase(D.prev, before).playoffs[0], 0.7); assert.deepStrictEqual(D.prev.probs, { [one]: 0.6, [two]: 0.6 }, "the page's own data is left alone");
  for (const old of [null, { v: 1, day: "2026-12-30", state: before.state }, { v: 1, day: "2027-01-02" }]) assert.strictEqual(G.digestOf(E, null, D.teams.map(() => ""), old).results.length, 2);
});
test("digest: the day the regular season ends still says whose chances moved", () => {
  const { makeDigest } = require("../scripts/digest.js"), D = pageData(); if (!D.prev || !D.games.length) return; const ids = D.games.map((g) => g[0]); D.played = D.played.concat(D.games.map((g, i) => [g[2], g[3], i % 2 ? 30 : 10, 20, g[1]])); D.prev.probs = Object.fromEntries(ids.map((i) => [i, 0.5])); D.games = []; D.post = []; D.scen = null;
  const d = makeDigest(require("../lib/follow.js").loadPage(read("public/index.html").replace(/^var D=(.*);\s*$/m, () => "var D=" + JSON.stringify(D) + ";")), null, 2000); assert.ok(d.movers.length > 0 && Object.keys(d.teams).length === 32 && d.results.length === ids.length && d.state);
  // "In" and "Out" are said only when proved (certain()), never read off a simulated 0 or 1; until the league's field is set some stay a share
  for (const m of d.movers) { const f = d.flags[D.teams.findIndex((x) => x.a === m.team)]; assert.strictEqual(m.sure, f === "e" ? "Out" : f ? "In" : null); const s = G.digestLines({ ...d, settled: [], results: [], movers: [m] }, (x) => x)[0]; assert.ok(m.sure ? /to (out|certain) of the playoffs/.test(s) : /to .*% to make the playoffs/.test(s), s); }
});
test("digest: a closed day is never written again, and the same news is not saved twice", () => {
  const { save } = require("../scripts/digest.js"), html = read("public/index.html"), D = pageData(), d = G.dgDay(D.built), dir = tmp("digest-"), at = new Date(d + "T15:00:00Z");
  if (!D.prev) return; assert.match(save(html, dir, at), /results/); const f = path.join(dir, d + ".json"), one = fs.readFileSync(f, "utf8"); assert.match(save(html, dir, new Date(+at + 36e5)), /no change/); assert.strictEqual(fs.readFileSync(f, "utf8"), one);
  assert.match(save(html, dir, new Date(+at + 864e5)), /closed/); assert.ok(!/NaN|undefined/.test(one));
});
test("saved digests are whole", () => { const dir = path.join(root, "data/digest"); if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) { const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); assert.ok(d.v === 1 && d.day + ".json" === f && d.since < d.day && Object.keys(d.teams).every((a) => ABBR.includes(a)), f); } });

// ---- calendars and feeds ----
const small = () => { const D = { built: "Jan. 2, 2027", teams: data().teams, played: [[1, 0, 10, 24, 1]], news: [], moves: null, sched: [] }, a = (i) => D.teams[i].a; D.sched = [["2026_01_" + a(1) + "_" + a(0), "2026-09-13T17:00Z", 0, "A, B; C\\D"], ["2026_18_" + a(0) + "_" + a(2), "2027-01-10", 1, ""], ["2026_18_" + a(3) + "_" + a(2), "2027-01-10", 0, ""]]; return { D, TM: D.teams }; };
test("calendar: times in UTC, all day while no time is set, escaped, folded, results in the title", () => {
  const E = small(), t = G.calendarOf(E, E.TM[0].a, "https://h.test/"), un = t.replace(/\r\n /g, ""); assert.ok(!/[^\r]\n/.test(t) && t.split("\r\n").every((l) => Buffer.byteLength(l) <= 75) && t.endsWith("END:VCALENDAR\r\n")); assert.strictEqual(t.match(/BEGIN:VEVENT/g).length, 2);
  for (const s of ["DTSTART:20260913T170000Z", "DTEND:20260913T201500Z", "DTSTART;VALUE=DATE:20270110", "DTEND;VALUE=DATE:20270111", "LOCATION:A\\, B\\; C\\\\D", "(10–24)", "Kickoff time not set yet", " vs "]) assert.ok(un.includes(s), s); assert.strictEqual(G.calendarOf(E, "XX", ""), null); assert.strictEqual(G.calendarOf({ D: {}, TM: E.TM }, E.TM[0].a, ""), null);
  assert.strictEqual(G.icsFold("é".repeat(80)).replace(/\r\n /g, ""), "é".repeat(80));
});
test("the build's kickoff times: daylight time, standard time, a week with no times yet, no time, overseas", () => {
  const h = "game_id,season,game_type,week,gameday,gametime,location,stadium", r = (id, w, d, t, l = "Home") => [id, 2026, "REG", w, d, t, l, "S"].join(","), csv = [h, r("a", 1, "2026-09-13", "13:00"), r("b", 12, "2026-11-22", "20:20"), r("c", 4, "2026-10-04", "9:30", "Neutral"), r("d", 5, "2026-10-11", "")].concat(Array.from({ length: 16 }, (_, i) => r("z" + i, 18, "2027-01-10", "13:00"))).join("\n");
  const out = py("import build; print('\\n'+json.dumps(build.calendar_rows(sys.argv[2],2026)))", csv); assert.deepStrictEqual(out.slice(0, 5).map((x) => [x[1], x[2]]), [["2026-09-13T17:00Z", 0], ["2026-11-23T01:20Z", 0], ["2026-10-04T13:30Z", 1], ["2026-10-11", 0], ["2027-01-10", 0]]);
});
test("feed: one team's or the league's, escaped, each item with its own id, no publisher's feed headlines", () => {
  const E = small(), a = E.TM[0].a, b = E.TM[1].a, D = E.D; D.news = [{ date: "2027-01-01", team: 0, headline: "A <b> & \"C\"", summary: "s\u0000", source: "AP", url: "https://x.test/?a=1&b=2" }, { date: "2027-01-01", team: 1, headline: "other", url: "https://x.test/3" }, { date: "2027-01-01", team: 0, headline: "bad", url: "javascript:1" }]; D.moves = { codes: [["add", "Claimed off waivers"]], rows: [["2026-12-31", 0, 1, 0, "Al Runner"]] };
  const dig = { v: 1, day: "2027-01-02", since: "2027-01-01", made: "2027-01-02T05:00:00Z", results: [], settled: [], movers: [], teams: { [a]: { was: 0.5, now: 0.6, why: "W." } } }, t = G.atomOf(E, [dig], a, "https://h.test/"), ids = [...t.matchAll(/<entry>.*?<id>(.*?)<\/id>/g)].map((m) => m[1]);
  assert.strictEqual(ids.length, 3); assert.strictEqual(new Set(ids).size, 3); assert.ok(t.includes("A &lt;b&gt; &amp; &quot;C&quot;") && t.includes("?a=1&amp;b=2") && !t.includes("\u0000") && !/javascript|>other</.test(t)); assert.match(t, /60% to make the playoffs \(up 10 points\)/); assert.match(t, /claimed off waivers \(from the /);
  assert.match(G.atomOf(E, [dig], null, "https://h.test/"), /A quiet day/); assert.strictEqual(G.atomOf(E, [], "XX", ""), null); assert.match(G.atomOf(E, [], b, "https://h.test/"), />other</);
  execFileSync("python3", ["-c", "import sys,xml.dom.minidom as m; m.parseString(sys.stdin.buffer.read())"], { input: t });
});
test("the server gives calendars, feeds, digests and finished games, and refuses anything else", async () => {
  const s = require("../server.js"); await new Promise((ok) => s.server.listen(0, "127.0.0.1", ok)); const http = require("http"), port = s.server.address().port;
  const get = (p, host) => new Promise((ok, no) => http.get({ host: "127.0.0.1", port, path: p, headers: host ? { host } : {} }, (r) => { let b = ""; r.on("data", (d) => { b += d; }); r.on("end", () => ok([r.statusCode, r.headers["content-type"] || "", b])); }).on("error", no));
  try {
    const has = Array.isArray(pageData().sched), cal = await get("/calendar/nyg.ics"), feed = await get("/feed/NYG.xml"); assert.strictEqual(cal[0], has ? 200 : 404); if (has) assert.match(cal[1] + cal[2], /^text\/calendar.*BEGIN:VCALENDAR/s); assert.deepStrictEqual([feed[0], /^application\/atom\+xml/.test(feed[1])], [200, true]); assert.strictEqual((await get("/feed/all.xml"))[0], 200);
    for (const p of ["/calendar/XXX.ics", "/feed/XXX.xml", "/calendar/nyg.xml", "/api/past/nope", "/api/past/..%2F..%2Fpackage", "/api/digest/2020-01-01", "/api/digest/..%2Fx"]) assert.strictEqual((await get(p))[0], 404, p); assert.strictEqual((await get("/calendar/NYG.ics", "evil.test"))[0], 403);
    const one = fs.existsSync(path.join(root, "data/games/2026")) && fs.readdirSync(path.join(root, "data/games/2026"))[0]; if (one) assert.strictEqual(JSON.parse((await get("/api/past/" + one.replace(".json", "")))[2]).source, "nflverse-pbp");
  } finally { s.server.closeAllConnections && s.server.closeAllConnections(); await new Promise((ok) => s.server.close(ok)); }
});
test("the picture is drawn on this computer: nothing is sent, and nothing but the page's own data is on it", () => { const t = read("src/template.html"), p = t.slice(t.indexOf("function pictureFacts"), t.indexOf("window.nflPicture")); assert.ok(p.length > 1000 && !/fetch\(|XMLHttp|drawImage/.test(p) && /estimates, not certainties/.test(p)); });
test("the rebuild saves the digest and the scenarios; a failure of either costs no page, and the scenarios' is reported", () => { const w = read(".github/workflows/rebuild.yml"), i = w.indexOf("Save today's digest"); assert.ok(i > 0 && /continue-on-error: true/.test(w.slice(i, i + 200)));
  const c = w.slice(w.indexOf("\n  clinch:"), w.indexOf("\n  rebuild:")), r = w.slice(w.indexOf("\n  rebuild:")); assert.ok(c.indexOf("path: clinch.json") < c.indexOf("scripts/scenarios.R") && /timeout-minutes: 4/.test(c)); assert.match(r, /needs: \[clinch\]\n(\s+#[^\n]*\n)?\s+if: always\(\)/); assert.match(w, /git add public\/index\.html data\/clinch\.json data\/scenarios\.json data\/digest/); });
(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + (e.stack || e)); } if (bad) process.exit(1); console.log("ok: " + tests.length + " season tests pass"); process.exit(0); })();
