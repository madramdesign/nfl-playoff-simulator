// The playoff bracket (DEC-063): the real fields of 2020 to 2025, results that stay fixed, and no made-up matchups.
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const engine = fs.readFileSync(path.join(__dirname, "../src/template.html"), "utf8").match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const load = (D) => new Function(engine.replace("/*DATA*/", () => JSON.stringify(D)) + ";return{TM,GAMES,FIELD,POST,simulate,simBracket,bracketOf,postWinner,pairKey,matchProb,certain,setMode,setTweak,seedsToday}")();
const past = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "playoffs.json"), "utf8")), tests = [], test = (n, f) => tests.push([n, f]), none = () => null, upTo = (D, r) => ({ ...D, post: D.post.map((g) => (g[1] > r ? [...g.slice(0, 6), null, null, g[8]] : g)).filter((g) => g[1] <= r + 1) });
const ab = (E, t) => E.TM[t].a, S = (D) => ({ ...D, post: [] });

test("our tiebreakers give the league's own wild-card matchups in every season since 2020", () => {
  for (const y in past) { const E = load(S(past[y])), f = E.FIELD; assert.strictEqual(f.official, false); const mine = E.bracketOf(f.seeds, none).filter((g) => g.r === 1).map((g) => g.lo + "@" + g.hi).sort(); assert.deepStrictEqual(mine, past[y].post.filter((g) => g[1] === 1).map((g) => g[2] + "@" + g[3]).sort(), y); }
});
test("with results, every real game of every round is in the bracket and the real champion wins", () => {
  for (const y in past) for (const r of [0, 1, 2, 3, 4]) { const D = upTo(past[y], r), E = load(D); assert.ok(E.FIELD.official && !E.FIELD.clash, y); const B = E.bracketOf(E.FIELD.seeds, E.postWinner); assert.strictEqual(B.length, 13);
    for (const g of D.post) assert.ok(B.some((b) => b.r === g[1] && (g[1] === 4 ? E.pairKey(b.hi, b.lo) === E.pairKey(g[2], g[3]) : b.hi === g[3] && b.lo === g[2])), y + " " + g[0]);
    if (r === 4) { const sb = D.post.find((g) => g[1] === 4); assert.strictEqual(B[12].w, sb[7] > sb[6] ? sb[3] : sb[2]); } }
});
test("a team knocked out has no chance left, and the rest add up", () => {
  for (const r of [1, 2, 3, 4]) { const E = load(upTo(past[2025], r)), s = E.simulate([], 0, 3000), b = E.simBracket(E.FIELD.seeds, E.postWinner, 3000);
    for (const g of past[2025].post.filter((x) => x[1] <= r)) { const lost = g[7] > g[6] ? g[2] : g[3]; assert.strictEqual(s.wSB[lost], 0); assert.strictEqual(b.win[lost], 0); }
    for (const [x, n] of [[s.wSB, 1], [s.rSB, 2], [s.rConf, 4], [s.rDiv, 8], [s.po, 14], [s.dv, 8]]) assert.strictEqual(x.reduce((a, v) => a + v, 0), n * 3000);
    for (const [x, n] of [[b.win, 1], [b.sb, 2], [b.conf, 4], [b.div, 8]]) assert.strictEqual(x.reduce((a, v) => a + v, 0), n * 3000); }
});
test("the bracket card and the page's forecast agree", () => {
  const E = load(upTo(past[2025], 0)), s = E.simulate([], 0, 20000), b = E.simBracket(E.FIELD.seeds, E.postWinner, 20000, 7);
  for (let t = 0; t < 32; t++) for (const [x, y] of [[s.wSB, b.win], [s.rSB, b.sb], [s.rConf, b.conf], [s.rDiv, b.div]]) assert.ok(Math.abs(x[t] - y[t]) / 20000 < 0.02, ab(E, t));
});
test("a posted line replaces the rating, from either side, but not in the results-only mode", () => {
  const D = upTo(past[2025], 0), g = D.post[0]; D.post = D.post.map((x) => (x === g ? [...x.slice(0, 8), 0.9] : x)); const E = load(D), [a, h] = [g[2], g[3]];
  assert.ok(Math.abs(E.matchProb(h, a, false) - 0.9) < 1e-6); assert.ok(Math.abs(E.matchProb(a, h, false) - 0.1) < 1e-6); E.setMode(1); assert.ok(Math.abs(E.matchProb(h, a, false) - 0.9) > 0.01); E.setMode(2);
  const s = E.simulate([], 0, 20000); assert.ok(s.rDiv[h] / s.n > 0.8);
});
test("the league's schedule overrules our order of seeds; one that fits no order is refused", () => {
  const D = upTo(past[2025], 0), nfc = D.post.filter((g) => D.teams[g[3]].c === 1), [x, y] = nfc;
  // the visitors of two games change places: still a valid field, with other seeds
  const sw = D.post.map((g) => (g === x ? [g[0], g[1], y[2], ...g.slice(3)] : g === y ? [g[0], g[1], x[2], ...g.slice(3)] : g)), E = load({ ...D, post: sw }); assert.ok(E.FIELD.official);
  const B = E.bracketOf(E.FIELD.seeds, E.postWinner); assert.ok(B.some((b) => b.hi === x[3] && b.lo === y[2]));
  const R = upTo(past[2025], 1), d = R.post.filter((g) => g[1] === 2 && R.teams[g[3]].c === 1), bad = R.post.map((g) => (g === d[0] ? [g[0], 2, d[0][2], d[1][3], ...g.slice(4)] : g === d[1] ? [g[0], 2, d[1][2], d[0][3], ...g.slice(4)] : g)), C = load({ ...R, post: bad });
  if (C.FIELD.clash) { const s = C.simulate([], 0, 500); assert.strictEqual(s.wSB.reduce((a, v) => a + v, 0), 500); } else { const Q = C.bracketOf(C.FIELD.seeds, C.postWinner); for (const g of bad.filter((q) => q[1] === 2)) assert.ok(Q.some((b) => b.hi === g[3] && b.lo === g[2])); }
  const own = R.post.map((g) => (g === d[0] ? [g[0], 2, g[3], g[2], ...g.slice(4)] : g)); assert.ok(load({ ...R, post: own }).FIELD.clash, "the worse seed never hosts");
});
test("half a schedule is not official, and the flags are certain only when it is", () => {
  const D = upTo(past[2025], 0), E = load({ ...D, post: D.post.slice(0, 2) }); assert.strictEqual(E.FIELD.official, false); assert.strictEqual(E.FIELD.clash, false);
  const F = load(D), c = F.certain([]); assert.deepStrictEqual([..."zxe"].map((k) => c.filter((v) => v === k).length), [8, 6, 18]);
});
test("nothing changes before the regular season is over", () => {
  const D = { ...past[2025], post: past[2025].post.slice(0, 5), games: [["2025_18_X", 18, 0, 1, 0, "Sun", 0.5, 44]] }, E = load(D); assert.strictEqual(E.FIELD, null); const a = E.simulate([0], 0, 500), b = load({ ...D, post: [] }).simulate([0], 0, 500); assert.deepStrictEqual([...a.wSB], [...b.wSB]);
});
test("a late score never hides the bracket or brings a beaten team back", () => {
  let n = 0;
  for (const y in past) for (let r = 1; r <= 3; r++) for (const g of past[y].post.filter((x) => x[1] === r)) {   // this score is missing, the next round is listed
    const D = upTo(past[y], r); D.post = D.post.map((x) => (x[0] === g[0] ? [...x.slice(0, 6), null, null, x[8]] : x)); const E = load(D); n++; assert.ok(E.FIELD.official, y + " " + g[0]);
    const s = E.simulate([], 0, 200); for (const x of D.post) if (x[6] != null) assert.strictEqual(s.wSB[x[7] > x[6] ? x[2] : x[3]], 0, y + " " + g[0]);
    assert.strictEqual(s.wSB[g[7] > g[6] ? g[2] : g[3]], 0, "the next round's schedule shows who won " + g[0]);
    const part = upTo(past[y], r); part.post = part.post.filter((x) => x[1] <= r || (x[2] !== (g[7] > g[6] ? g[3] : g[2]) && x[3] !== (g[7] > g[6] ? g[3] : g[2]))).map((x) => (x[0] === g[0] ? [...x.slice(0, 6), null, null, x[8]] : x)); assert.ok(load(part).FIELD.official, "and with that team's next game not listed: " + y + " " + g[0]);
  }
  assert.strictEqual(n, 6 * 12);
});
test("a regular-season game never scored does not hold up the playoffs", () => {
  const D = { ...upTo(past[2025], 1), games: [["2025_18_X", 18, 0, 1, 0, "Sun", null, null]] }, E = load(D); assert.strictEqual(E.GAMES.length, 0); assert.ok(E.FIELD.official);
});
test("the build reads playoff rows: no date yet, a game not played, opponents not known", () => {
  const H = "game_id,season,game_type,week,gameday,away_team,away_score,home_team,home_score,location,away_moneyline,home_moneyline\n", rows = ["a,2026,WC,19,,NE,,BUF,,Home,,", "b,2026,WC,19,2027-01-16,LA,20,SF,23,Home,130,-150", "c,2026,DIV,20,2027-01-23,TBD,,BUF,,Home,,", "d,2026,SB,22,2027-02-14,NE,,LA,,Home,,", "e,2025,WC,19,2026-01-10,NE,,BUF,,Home,,"];
  const out = JSON.parse(require("child_process").execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'scripts');import build;print(json.dumps(build.playoff_games(sys.argv[1],2026)))", H + rows.join("\n")], { cwd: path.join(__dirname, ".."), encoding: "utf8" }));
  assert.deepStrictEqual(out.map((g) => g[0]), ["a", "b", "d"]); assert.deepStrictEqual(out[0].slice(4), [0, null, null, null, null]); assert.deepStrictEqual(out[1].slice(5, 8), ["Sat Jan 16", 20, 23]); assert.ok(out[1][8] > 0.55 && out[1][8] < 0.6); assert.strictEqual(out[2][4], 1, "the Super Bowl is at a neutral site");
});
test("picks: a pick counts only while its two teams meet, and the bracket with every game picked is settled", () => {
  const E = load(S(past[2025])), seeds = E.FIELD.seeds, first = (a) => a, B = E.bracketOf(seeds, first); assert.ok(B.every((g) => g.w != null)); const b = E.simBracket(seeds, first, 200); assert.strictEqual(b.win[B[12].w], 200);
  const up = (a, x) => (E.pairKey(a, x) === E.pairKey(seeds[0][1], seeds[0][6]) ? seeds[0][6] : null), G = E.bracketOf(seeds, up); assert.ok(G.filter((g) => g.r === 2 && g.c === 0).map((g) => g.lo).join() === [seeds[0][6], null].join(), "a place is filled only when no open game can change it"); assert.strictEqual(G.length, 13);
});
let bad = 0; for (const [n, f] of tests) try { f(); console.log("ok   " + n); } catch (e) { bad++; console.log("FAIL " + n + "\n     " + e.message.slice(0, 400)); }
console.log(bad ? bad + " of " + tests.length + " bracket tests failed" : "ok: " + tests.length + " bracket tests pass"); process.exit(bad ? 1 : 0);
