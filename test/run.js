// Checks the simulation engine in the built page and the live-feed parser. Run: npm test
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
scripts.forEach((s) => new Function(s)); // every script parses
// embedded data never contains a raw "<": feed text such as "<!--<script" must not be able to break the page
const dataLine = html.split("\n").find((l) => l.startsWith("var D="));
assert.ok(dataLine && !dataLine.includes("<"), "embedded data escapes <");
assert.strictEqual((html.match(/<script\b/g) || []).length, scripts.length, "every script element is closed where it should be");
const E = new Function(scripts[0] + ";return {simulate,GAMES,TM,baseProb,liveProbFor,cleanLiveGame,safeHttpsUrl}")();
// /api/live games are checked before the simulator uses them
const lg = { away: "JAX", home: "NYG", awayScore: 10, homeScore: 14, state: "in", period: 3, clock: "8:03", minutes: 8.05 };
assert.deepStrictEqual(E.cleanLiveGame(lg), lg, "a good live game passes unchanged");
assert.deepStrictEqual(E.cleanLiveGame(Object.assign({}, lg, { period: 9, minutes: 99, clock: "<b>" })), Object.assign({}, lg, { period: 6, minutes: 15, clock: "" }), "period and minutes clamped, a bad clock blanked");
[{ away: "XXX" }, { awayScore: -1 }, { homeScore: 3.5 }, { awayScore: "7" }, { state: "halftime" }, { home: null }].forEach((bad, k) =>
  assert.strictEqual(E.cleanLiveGame(Object.assign({}, lg, bad)), null, "bad live game " + k + " is ignored"));
assert.strictEqual(E.cleanLiveGame(null), null);
{ const own = E.cleanLiveGame(E.cleanLiveGame(Object.assign({ possession: lg.home }, lg))); assert.strictEqual(own.possession, lg.home, "who has the ball survives cleaning twice"); assert.ok(!("possession" in E.cleanLiveGame(Object.assign({ possession: "XXX" }, lg)))); }
// a score with no clock (The Odds API on the hosted server, DEC-027): flagged, never given a quarter or time, and the flag
// survives a second pass (the page cleans the list twice)
const nc = E.cleanLiveGame({ away: "JAX", home: "NYG", awayScore: 7, homeScore: 3, state: "in", period: null, minutes: null, clock: null, clockKnown: false });
assert.deepStrictEqual(nc, { away: "JAX", home: "NYG", awayScore: 7, homeScore: 3, state: "in", period: 0, minutes: 0, clock: "", noClock: true }, "no-clock game flagged");
assert.deepStrictEqual(E.cleanLiveGame(nc), nc, "the flag survives cleaning twice");
assert.ok(!("noClock" in E.cleanLiveGame(lg)), "an ESPN game is not flagged");
// links the simulator opens: https only, no credentials, no markup
assert.strictEqual(E.safeHttpsUrl("https://www.espn.com/nfl/story/_/id/1"), "https://www.espn.com/nfl/story/_/id/1");
assert.strictEqual(E.safeHttpsUrl("https://medium.com/@writer/post"), "https://medium.com/@writer/post", "an @ in the path is fine");
assert.strictEqual(E.safeHttpsUrl("https://example.com/what's-next"), "https://example.com/what's-next", "an apostrophe in the path is fine");
["javascript:alert(1)", "http://example.com/x", "https://user:pw@example.com/", "https://example.com/a b", 'https://example.com/"onclick', "", null, 42, "https://"].forEach((u) =>
  assert.strictEqual(E.safeHttpsUrl(u), null, "refused: " + u));
const none = E.GAMES.map(() => 0), nyg = E.TM.findIndex((t) => t.a === "NYG");
const r = E.simulate(none, nyg);
let po = 0, dv = 0; for (let i = 0; i < 32; i++) { po += r.po[i]; dv += r.dv[i]; }
assert.strictEqual(Math.round(po / r.n), 14, "14 playoff teams per season");
assert.strictEqual(Math.round(dv / r.n), 8, "8 division winners per season");
const all = E.simulate(E.GAMES.map((g, i) => (E.baseProb(i) >= 0.5 ? 2 : 1)), nyg);
assert.strictEqual(all.open, 0);
assert.strictEqual(new Set(all.first[0].concat(all.first[1])).size, 14, "seeds are 14 different teams");
const g = E.GAMES.findIndex((x) => E.TM[x[3]].a === "NYG");
if (g >= 0) {
  const pre = E.baseProb(g);
  assert.ok(Math.abs(E.liveProbFor(g, { a: 0, h: 0, q: 1, m: 15 }) - pre) < 1e-9, "kickoff equals pregame line");
  assert.ok(E.liveProbFor(g, { a: 0, h: 21, q: 4, m: 2 }) > 0.99, "big late lead is near certain");
  // DEC-069: room for a late score, who has the ball, and the last seconds
  const at = (h, m, b, q = 4) => E.liveProbFor(g, { a: 0, h, q, m, b });
  assert.ok(at(3, 2) > 0.6 && at(3, 2) < 0.8, "three up with two minutes left is no certainty: " + at(3, 2));
  assert.ok(at(3, 2, -1) < at(3, 2, 0) && at(3, 2, 0) < at(3, 2, 1), "having the ball helps");
  assert.strictEqual(at(3, 2), at(3, 2, 0), "not knowing who has the ball is not an error"); assert.ok(at(3, 1 / 60) > 0.97, "one second left");
  assert.ok(Math.abs(at(0, 15, 1, 1) - pre) < 1e-9, "at kickoff the ball changes nothing"); assert.ok([at(3, 0), at(-3, 0), at(0, 0)].join() === "0.999,0.001,0.5", "no time left");
  for (const h of [0, 3, 7, 14]) for (let m = 15; m > 0; m -= 0.25) assert.ok(at(h + 1, m) >= at(h, m), "more points never hurt");
}
const tot = (arr) => Math.round(Array.from(arr).reduce((x, y) => x + y, 0) / r.n);
assert.deepStrictEqual([tot(r.rDiv), tot(r.rConf), tot(r.rSB), tot(r.wSB)], [8, 4, 2, 1], "bracket sends 8, 4, 2 and 1 teams through each round");
assert.deepStrictEqual([tot(r.draftN), tot(r.pick1), tot(r.top5)], [32, 1, 5], "draft order covers all 32 picks");
assert.strictEqual(tot(r.draftSum), 528, "picks 1 to 32 are each used once");
for (let i = 0; i < 32; i++) assert.ok(r.rDiv[i] <= r.po[i] && r.rConf[i] <= r.rDiv[i] && r.rSB[i] <= r.rConf[i] && r.wSB[i] <= r.rSB[i], "rounds nest");
// odds maths and the what-if hook
const E2 = new Function(scripts[0] + ";return {setTweak,setMode,baseProb,modelView,GAMES,D}")();
const lined = E2.GAMES.findIndex((x) => x[6] != null);
if (lined >= 0) {
  E2.setMode(2); assert.ok(Math.abs(E2.baseProb(lined) - E2.GAMES[lined][6]) < 1e-6, "blend uses a posted line as it stands");
  const before = E2.baseProb(lined), t = []; t[E2.GAMES[lined][3]] = 3; E2.setTweak(t);
  assert.ok(E2.baseProb(lined) > before, "making the home team stronger raises its chance"); E2.setTweak([]);
  assert.ok(Math.abs(E2.baseProb(lined) - before) < 1e-9, "clearing the what-if restores the forecast");
  assert.ok(E2.modelView(lined).every((m) => m[1] > 0 && m[1] < 1), "every method gives a probability");
}
if (E2.D.report) {
  for (const c of E2.D.report.calibration) assert.ok(c.act >= 0 && c.act <= 1 && c.pred >= c.lo - 1e-9 && c.pred <= c.hi + 1e-9, "calibration rows are consistent");
  assert.ok(E2.D.report.models[0].logloss < 0.6931, "the blend beats a coin flip in the backtest");
}
if (E2.D.news) for (const n of E2.D.news) assert.ok(n.summary && n.date && /^https:\/\//.test(n.url || "") && n.team >= 0 && n.team < 32, "every news item has a summary, a date, a team and a source link");
if (E2.D.prev) assert.strictEqual(E2.D.prev.playoffs.length, 32, "previous snapshot covers all teams");
// The checks below need games still to play and playoff places still open, which the real season runs out of, and a
// failing check stops every build. They test how this build's engine behaves, so they run it on a frozen mid-season
// (test/fixtures/engine-data.js, Nov. 22, 2026); the checks above run on the build's own data.
const pinnedLine = fs.readFileSync(path.join(__dirname, "fixtures", "engine-data.js"), "utf8").trim();
const EP = new Function(scripts[0].replace(dataLine, () => pinnedLine) + ";return {simulate,GAMES}")(), noneP = EP.GAMES.map(() => 0);
const wg = EP.GAMES.findIndex((x) => x[6] != null), rw = EP.simulate(noneP, nyg, 2000, null, false, [wg]);
assert.strictEqual(rw.watch[wg].nH + rw.watch[wg].nA, rw.n, "a watched game is counted in every simulated season");
assert.ok(Math.abs(Array.from(rw.watch[wg].H).reduce((x, y) => x + y, 0) + Array.from(rw.watch[wg].A).reduce((x, y) => x + y, 0) - 14 * rw.n) < 1e-6, "watched counts add up to the playoff field");
// optional seed: leaving it out keeps the page's fixed seed; a different seed gives different, still valid, draws
const s0 = EP.simulate(noneP, nyg, 3000), s1 = EP.simulate(noneP, nyg, 3000, null, false, null, 20261116), s2 = EP.simulate(noneP, nyg, 3000, null, false, null, 7);
assert.deepStrictEqual(Array.from(s0.po), Array.from(s1.po), "default seed is unchanged");
assert.notDeepStrictEqual(Array.from(s0.po), Array.from(s2.po), "another seed draws different seasons");
assert.strictEqual(Math.round(Array.from(s2.po).reduce((x, y) => x + y, 0) / s2.n), 14, "any seed still fills 14 playoff spots");
// Late tiebreaker steps: net points in common games (division ties) and in conference games (wild-card ties) sit between
// the league-wide points ranking and net points in all games. Each case below is a small hand-made season with every
// game already played, so nothing is drawn at random except a coin toss, and 200 or more identical seasons rule a coin toss out.
{
  const engineWith = (src, data) => new Function("__D", src.replace(dataLine, "var D=__D;") + ";return {simulate,TM}")(data);
  assert.ok(scripts[0].includes(dataLine), "the engine's data line can be swapped for a hand-made season");
  const DIV = []; E.TM.forEach((t, i) => (DIV[t.d] = DIV[t.d] || []).push(i));
  const season = (played) => ({ teams: E.TM, games: [], hfa: 0, played, rate: new Array(32).fill(0) });
  const A = DIV[0][0], B = DIV[0][1], X = DIV[1][0], Y = DIV[4][0], Z = DIV[4][1];
  // Division tie: A and B split, both beat X (the only common opponent) and both lose once outside the conference, so
  // records, strength of victory and schedule, and both points rankings are level. A is +10 in the common game and B
  // +4; over all games A is -10 and B -6, so the step order decides it. Rows are [away, home, away points, home points].
  const divGames = [[A, B, 20, 10], [B, A, 20, 10], [X, A, 20, 30], [X, B, 20, 24], [A, Y, 10, 30], [B, Z, 10, 20]];
  let t = engineWith(scripts[0], season(divGames)).simulate([], A);
  assert.ok(t.n >= 200);
  assert.deepStrictEqual([t.dv[A], t.dv[B]], [t.n, 0], "net points in common games decides a division tie before net points in all games");
  assert.strictEqual(engineWith(scripts[0], season(divGames)).simulate([], A, 1, null, true).first[0][0], A, "the same step applies to standings as of today");
  // Same tie with the common-game margins level (+10 each): net points in all games (A -10, B -7) is still the next step.
  t = engineWith(scripts[0], season([[A, B, 20, 10], [B, A, 20, 10], [X, A, 20, 30], [X, B, 20, 30], [A, Y, 10, 30], [B, Z, 3, 20]])).simulate([], A);
  assert.deepStrictEqual([t.dv[A], t.dv[B]], [0, t.n], "level net points in common games falls through to net points in all games");
  // Wild-card procedure (here seeding two division winners from different divisions): no head-to-head game and no common
  // opponents; A is +10 in conference games and C +4, while over all games A is -10 and C -6.
  const C = DIV[1][0], P = DIV[2][0], Q = DIV[2][1];
  const wildGames = [[P, A, 20, 30], [Q, C, 20, 24], [A, Y, 10, 30], [C, Z, 10, 20]];
  t = engineWith(scripts[0], season(wildGames)).simulate([], A);
  assert.deepStrictEqual([t.seedC[A][0], t.seedC[C][1], t.first[0][0]], [t.n, t.n, A], "net points in conference games decides a wild-card tie before net points in all games");
  t = engineWith(scripts[0], season([[P, A, 20, 30], [Q, C, 20, 30], [A, Y, 10, 30], [C, Z, 3, 20]])).simulate([], A);
  assert.deepStrictEqual([t.seedC[C][0], t.seedC[A][1]], [t.n, t.n], "level net points in conference games falls through to net points in all games");
  // With the two new steps switched off the engine is the previous one (same draws, same order of steps). On the real
  // season the steps are reached so rarely that playoff shares for a fixed seed should not move.
  const oldSrc = scripts[0].replace("function netIn(t,os){", "function netIn(t,os){return 0;");
  assert.notStrictEqual(oldSrc, scripts[0], "the new steps can be switched off for comparison");
  t = engineWith(oldSrc, season(divGames)).simulate([], A);
  assert.deepStrictEqual([t.dv[A], t.dv[B]], [0, t.n], "without the new step the same division tie went the other way");
  t = engineWith(oldSrc, season(wildGames)).simulate([], A);
  assert.strictEqual(t.seedC[C][0], t.n, "without the new step the same wild-card tie went the other way");
  const realD = new Function(scripts[0] + ";return D")(), n0 = 5000;
  const now1 = E.simulate(none, nyg, n0), was1 = engineWith(oldSrc, realD).simulate(none, nyg, n0);
  let moved = 0; for (let i = 0; i < 32; i++) moved = Math.max(moved, Math.abs(now1.po[i] - was1.po[i]) / n0);
  assert.ok(moved < 0.005, "the new steps move no team's playoff share by half a point over " + n0 + " seasons (largest move " + (moved * 100).toFixed(2) + ")");
  console.log("ok: late tiebreaker steps; largest playoff-share move from the new steps over " + n0 + " seasons: " + (moved * 100).toFixed(2) + " points");
}
// ---- why the playoff chances moved (F04): a saved forecast, then the same data with one result added or one line moved ----
{
  const { makeSnapshot } = require("../scripts/snapshot.js");
  const engineOf = (data) => new Function(scripts[0].replace(/^var D=.*$/m, () => "var D=" + JSON.stringify(data) + ";") + ";return {simulate,GAMES,TM,D,blendProb,changeWatch,explainChange}")();
  const D0 = JSON.parse(pinnedLine.slice(6).replace(/;\s*$/, ""));
  const E0 = engineOf(D0), P = JSON.parse(JSON.stringify(makeSnapshot(E0, 20000, "2026-11-20")));
  assert.ok(P.v === 2 && Object.keys(P.gaps).length >= 10 && Object.keys(P.probs).length === E0.GAMES.length && P.gaps[Object.keys(P.gaps)[0]].length === 32, "a version-2 forecast carries chances and figures");
  const same = E0.explainChange(P, E0.simulate(E0.GAMES.map(() => 0), 0, 20000, null, false, E0.changeWatch(P)));
  assert.strictEqual(E0.changeWatch(P).length, 0, "nothing moved: nothing to watch");
  assert.ok(same.teams.every((x) => Math.abs(x.total) <= 0.0006 && x.own === 0 && x.lines === 0 && Math.abs(x.rest) <= 0.0006), "same data: no change to explain");
  assert.strictEqual(E0.explainChange({ teams: P.teams, playoffs: P.playoffs }, { watch: {} }), null, "an older forecast is not explained");
  const sum = (x) => x.own + x.others + x.lines + x.ratings + x.rest;
  // one result added: the game with figures that matters most to one of its own teams, won by the forecast's underdog
  const stake = (id) => { const tm = P.games[id].map((a) => P.teams.indexOf(a)); return Math.max(...tm.map((t) => Math.abs(P.gaps[id][t]))); };
  const gid = Object.keys(P.gaps).sort((x, y) => stake(y) - stake(x))[0], k = D0.games.findIndex((g) => g[0] === gid), g = D0.games[k], homeWins = P.probs[gid] < 0.5;
  const D1 = JSON.parse(JSON.stringify(D0)); D1.games.splice(k, 1); D1.played.push([g[2], g[3], homeWins ? 10 : 30, homeWins ? 30 : 10]);
  const E1 = engineOf(D1), w1 = E1.explainChange(P, E1.simulate(E1.GAMES.map(() => 0), 0, 20000, null, false, E1.changeWatch(P)));
  assert.ok(w1.results === 1 && w1.resultsSince === 1, "the new result is found");
  for (const t of [g[2], g[3]]) {
    const x = w1.teams[t];
    assert.ok(Math.abs(sum(x) - x.total) < 1e-9, "the parts add up to the change");
    assert.ok(Math.abs(x.own - x.total) < 0.03 && x.results.length === 1, "an upset explains its teams' moves: " + E1.TM[t].a + " total " + x.total.toFixed(3) + " own " + x.own.toFixed(3));
  }
  assert.ok(Math.max(Math.abs(w1.teams[g[2]].total), Math.abs(w1.teams[g[3]].total)) >= 0.05, "the chosen game moves one of its teams by 5 points or more");
  assert.ok(w1.teams.filter((x, t) => t !== g[2] && t !== g[3]).every((x) => x.own === 0 && Math.abs(x.others - x.total) < 0.03), "other teams' moves come from other results");
  // one line moved by 10 points of win chance in a game still to play
  // in a game whose home team's playoff chance is still open: a team already in or out cannot rise, whatever its line does
  const open = (t) => P.playoffs[t] > 0.1 && P.playoffs[t] < 0.9;
  // of those, the game that matters most to its home team (largest playoff gap), so a 10-point move lifts it by more than
  // a point: the first such game can be one its home team barely needs (Dec. 16: Carolina at 89%, a 0.9-point rise).
  // The game used for the added result above may be chosen too: this check starts again from the saved data (D0).
  const homeStake = (x) => Math.abs(((P.gaps[x[0]] || [])[x[3]]) || 0), wk0 = Math.min(...D0.games.map((y) => y[1]));
  const kl = D0.games.reduce((best, x, j) => (x[6] != null && x[6] > 0.2 && x[6] < 0.7 && open(x[3]) && x[1] <= wk0 + 1
    && (best < 0 || homeStake(x) > homeStake(D0.games[best]))) ? j : best, -1);
  assert.ok(kl >= 0, "the frozen season has a game with a line and a home team whose playoff chance is open");
  {
    const D2 = JSON.parse(JSON.stringify(D0)); D2.games[kl][6] = Math.round((D0.games[kl][6] + 0.1) * 1e4) / 1e4;
    const E2 = engineOf(D2), cw = E2.changeWatch(P), w2 = E2.explainChange(P, E2.simulate(E2.GAMES.map(() => 0), 0, 20000, null, false, cw));
    assert.deepStrictEqual(cw, [kl], "only the moved game is watched");
    const hm = w2.teams[D0.games[kl][3]];
    assert.ok(hm.lines > 0.01 && Math.abs(hm.lines - hm.total) < 0.02 && hm.ratings === 0 && hm.moves[0].gi === kl, "a line move explains the home team's rise");
  }
}
const { normalize } = require("../server.js");
const feed = normalize(JSON.parse(fs.readFileSync(path.join(__dirname, "sample-scoreboard.json"), "utf8")));
assert.deepStrictEqual(feed[0], { away: "JAX", home: "NYG", awayScore: 10, homeScore: 14, state: "in", period: 3, clock: "8:03", minutes: 8.05 });
{ const b = JSON.parse(fs.readFileSync(path.join(__dirname, "sample-scoreboard.json"), "utf8")), c = b.events[0].competitions[0], h = c.competitors.find((x) => x.homeAway === "home"); h.team.id = "19"; c.situation = { possession: "19" }; assert.strictEqual(normalize(b)[0].possession, "NYG", "who has the ball"); c.situation.possession = "77"; assert.ok(!("possession" in normalize(b)[0])); }
assert.strictEqual(feed[1].home, "WAS"); assert.strictEqual(feed[1].state, "post");
console.log("ok: engine and feed parser pass; Giants playoff odds", Math.round((r.po[nyg] / r.n) * 100) + "%");
require("./fabric.test.js");   // data fabric, contracts and server routes (async; exits non-zero on failure)
require("./mcp.test.js");      // MCP server over stdio (async; exits non-zero on failure)
