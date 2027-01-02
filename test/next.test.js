// One set of numbers (DEC-081), who is next behind an injured starter (DEC-082), a season that is over (DEC-083), quick
// jump (DEC-084), and the digest faults a second review found. Run: node test/next.test.js (part of `npm test`).
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const tests = [], test = (n, f) => tests.push([n, f]), ABBR = JSON.parse(read("shared/teams.json")).teams.map((t) => t.a);
const { createFabric } = require("../lib/fabric/index.js"), C = require("../lib/contract.js"), pub = require("../lib/fabric/adapters/public.js"), G = require("../src/universe/27-digest.js");
// every script of the command center, loaded with no page, over a copy of the engine's test data
const fixture = () => new Function(read("test/fixtures/engine-data.js") + ";return D")(), engineSrc = read("src/template.html").match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const files = fs.readdirSync(path.join(root, "src/universe")).filter((f) => f.endsWith(".js")).sort(), universe = files.map((f) => read("src/universe/" + f)).join("\n");
const UT = read("shared/teams.json");
function load(D, more = "") { delete globalThis.NFLU; return new Function("__D", engineSrc.replace("var D=/*DATA*/;", "var D=__D;") + "\nvar UT=" + UT + ";\n" + universe + "\n;return {GAMES,TM,TEAMS,D,FIELD,simulate,certain,store,NFLU:globalThis.NFLU" + more + "}")(D); }

// ---- the simulator's line about live scores ----
test("the simulator says live scores are on only when a live-score source is", () => {
  const U = load(fixture(), ",startStore:(s)=>{store=createStore(s)}"), said = (status) => { U.startStore({ origin: "live", fetchedAt: NOW, payload: { sources: { "odds-scores": { id: "odds-scores", status } } } }); return U.NFLU.simShared.said(); };
  assert.match(said("disabled"), /^No live scores on this site/); assert.match(said("ok"), /^Live scores on\b/); assert.match(said("down"), /^Live scores on\b/, "switched on but failing is not off");
});

// ---- who is next ----
const HEAD = "dt,team,player_name,espn_id,gsis_id,pos_grp_id,pos_grp,pos_id,pos_name,pos_abb,pos_slot,pos_rank", NOW = Date.parse("2026-11-22T12:00:00Z");
const row = (name, id, slot, place, rank, grp = "3WR 1TE") => `2026-11-22T10:00:00Z,NYG,${name},,00-${id},2,${grp},1,n,${slot},${place},${rank}`;
const DEPTH = [HEAD, row("One Wide", 1, "WR", 1, 1), row("Two Wide", 2, "WR", 2, 2), row("Three Wide", 3, "WR", 8, 3), row("Four Wide", 4, "WR", 1, 4), row("Five Wide", 5, "WR", 2, 5), row("Six Wide", 6, "WR", 2, 6), row("Pass Er", 7, "QB", 9, 1), row("Cen Ter", 8, "C", 5, 1), row("Cen Two", 9, "C", 5, 2), row("Ret Urner", 4, "KR", 1, 1, "Special Teams")].join("\n");
const injuryCsv = (list) => ["season,game_type,team,week,position,full_name,report_primary_injury,report_status,practice_status,gsis_id,date_modified"].concat(list.map(([n, id, pos, st]) => `2026,REG,NYG,11,${pos},${n},Knee,${st},,00-${id},2026-11-20T12:00:00Z`)).join("\n");
async function injuries(list, depth = DEPTH) {
  const f = createFabric({ scopes: ["public"], cacheDir: null, season: 2026, now: () => NOW, fetchImpl: async (url) => { const t = /depth_charts_/.test(url) ? depth : /injuries_/.test(url) ? injuryCsv(list) : null; return t ? { ok: true, status: 200, text: async () => t, json: async () => ({}) } : { ok: false, status: 503, text: async () => "", json: async () => ({}) }; } });
  const u = await f.universe(); assert.deepStrictEqual(C.validateUniverse(u, ABBR).filter((e) => /injuries/.test(e)), []); const by = {}; (u.injuries.NYG ? u.injuries.NYG.players : []).forEach((p) => { by[p.name] = p; }); return by;
}
test("three receivers start, each in his own place, and the next man is the one in that place", async () => {
  const p = await injuries([["One Wide", 1, "WR", "Out"], ["Three Wide", 3, "WR", "Questionable"], ["Four Wide", 4, "WR", "Questionable"]]);
  assert.deepStrictEqual([p["One Wide"].starter, p["One Wide"].slot, p["One Wide"].nextUp], [true, "WR", { name: "Four Wide", status: "Questionable", skipped: [] }]);
  assert.deepStrictEqual([p["Three Wide"].starter, p["Three Wide"].depthRank, p["Three Wide"].nextUp], [true, 1, { name: null, status: null, skipped: [] }], "nobody listed behind him: said, not guessed");
  assert.deepStrictEqual([p["Four Wide"].starter, p["Four Wide"].depthRank, p["Four Wide"].nextUp], [false, 2, undefined], "a kick returner's first place does not make a starter");
  const two = await injuries([["Cen Ter", 8, "C", "Out"]], DEPTH + "\n" + row("Cen Two", 9, "LG", 4, 1)); assert.deepStrictEqual(two["Cen Ter"].nextUp, { first: "LG", name: "Cen Two", status: null, skipped: [] }, "he already starts elsewhere, and that is said");
});
test("a next man who is out himself is passed over, by name", async () => {
  const p = await injuries([["Two Wide", 2, "WR", "Out"], ["Five Wide", 5, "WR", "Out"], ["Cen Ter", 8, "C", "Out"], ["Cen Two", 9, "C", "Doubtful"]]);
  assert.deepStrictEqual(p["Two Wide"].nextUp, { name: "Six Wide", status: null, skipped: ["Five Wide"] }); assert.deepStrictEqual(p["Cen Ter"].nextUp, { name: null, status: null, skipped: ["Cen Two"] });
});
test("with no first man named, the second is still not called the starter; without a chart nothing is said", async () => {
  const p = await injuries([["Cen Two", 9, "C", "Out"]], DEPTH.replace(/\n[^\n]*Cen Ter[^\n]*/, "")); assert.deepStrictEqual([p["Cen Two"].starter, p["Cen Two"].nextUp], [false, undefined]);
  const q = await injuries([["Cen Ter", 8, "C", "Out"]], "x"); assert.ok(q["Cen Ter"].nextUp === undefined && q["Cen Ter"].slot === undefined);
});
test("the contract refuses a damaged next man", () => {
  const u = JSON.parse(read("data/fabric/latest.json")), t = Object.keys(u.injuries).find((a) => u.injuries[a].players.length), p = u.injuries[t].players[0], bad = (x) => { Object.assign(p, { starter: true, slot: "QB", nextUp: null }, x); return C.validateUniverse(u, ABBR).filter((e) => /nextUp|slot/.test(e)).length; };
  assert.strictEqual(bad({ nextUp: { name: "A", status: null, skipped: [] } }), 0); for (const x of [{ nextUp: { name: 5, status: null, skipped: [] } }, { nextUp: { name: "A", status: null } }, { nextUp: "A" }, { starter: false, nextUp: { name: "A", status: null, skipped: [] } }, { slot: 7 }]) assert.ok(bad(x) > 0, JSON.stringify(x));
  delete p.nextUp; const r = u.injuries[t].reserve = [{ name: "R", pos: "QB", status: "RES", starter: true, nextUp: { name: 1 } }]; assert.ok(C.validateUniverse(u, ABBR).some((e) => /reserve.*nextUp/.test(e)) && r);
});
const U = load(fixture(), ",pageLiveProb,simFeedOf,sameCounts,chanceText");
test("the next man in words", () => {
  const n = U.NFLU.nextUpNote, p = (x, status = "Out") => ({ starter: true, status, nextUp: { name: "A Jones", status: null, skipped: [], ...x } });
  assert.strictEqual(n(p({})), "Next on the depth chart: A Jones."); assert.strictEqual(n(p({ status: "Questionable" }, "Questionable")), "If he sits, next on the depth chart: A Jones (questionable).");
  assert.strictEqual(n(p({ name: "D Fowler Jr." })), "Next on the depth chart: D Fowler Jr."); assert.match(n(p({ skipped: ["B", "C"] })), /B and C are ahead of him but also hurt/); assert.match(n(p({ name: null })), /^Nobody is listed/); assert.match(n(p({ name: null, skipped: ["B"] })), /^Nobody fit behind him/);
  for (const x of [null, {}, { starter: false, nextUp: { name: "A", skipped: [] } }, { starter: true }]) assert.strictEqual(n(x), "");
});

// ---- one set of numbers ----
test("who has the ball counts in the front page's in-game chance", () => {
  const g = U.GAMES[0], A = U.TEAMS[g[2]].a, H = U.TEAMS[g[3]].a, at = (who) => U.pageLiveProb({ gi: 0, away: g[2], home: g[3], awayScore: 20, homeScore: 20, period: 4, clock: "4:00", state: "in", situation: { possession: who } });
  assert.ok(at(H) > at(null) && at(null) > at(A), [at(H), at(null), at(A)].join());
});
test("the simulator is given the same results and in-game chances as the front page", () => {
  const g = U.GAMES, game = (gi, o) => ({ gi, away: g[gi][2], home: g[gi][3], key: g[gi][0], awayScore: 10, homeScore: 13, period: 3, clock: "5:00", ...o }), M = { games: [game(0, { state: "post" }), game(1, { state: "in" }), game(2, { state: "in" }), game(3, { state: "pre" })] }, liveP = { 1: 0.7 };
  const f = U.simFeedOf(M, { liveP }); assert.strictEqual(f.length, g.length); assert.strictEqual(f[0].f, 1); assert.strictEqual(f[1].p, 0.7); assert.ok(f[2] === null && f[3] === null, "no chance on the front page, none here"); assert.strictEqual(U.simFeedOf(null, {}), null);
});
test("the same seasons whatever team is looked at, so both pages count the same", () => {
  const none = U.GAMES.map(() => 0), a = U.simulate(none, 0, 3000), b = U.simulate(none, 9, 3000); for (const k of ["po", "dv", "wSB", "draftSum"]) assert.deepStrictEqual(Array.from(a[k]), Array.from(b[k]), k);
  const big = U.simulate(none, 0, 6000), s = U.sameCounts(b, big); assert.strictEqual(s.n, 6000); assert.strictEqual(s.po, big.po); const sum = (h) => Object.values(h).reduce((x, v) => x + v, 0); assert.ok(Math.abs(sum(s.hist) / s.n - sum(b.hist) / b.n) < 1e-9);
  assert.match(engineSrc, /SIM_N=20000/); assert.match(read("src/universe/03-sim.js"), /SIM_BASE_N = SIM_N/);
});

// ---- a season that is over ----
const closed = () => { const D = fixture(), P = JSON.parse(read("test/fixtures/playoffs.json"))[2025]; return load({ ...D, ...P, history: null, clinch: null, scen: null, prev: null }, ",chanceText"); };
test("only a team with nothing left to play for gets the season review", () => {
  const c = U.certain(U.GAMES.map(() => 0)); U.TEAMS.forEach((t, i) => assert.strictEqual(U.NFLU.seasonOver(i), c[i] === "e", t.a)); const E = closed(); assert.ok(E.TEAMS.every((t, i) => E.NFLU.seasonOver(i)), "after the Super Bowl every season is over");
});
test("the review adds up, and its biggest win and loss are real games", () => {
  const E = closed(), M = { games: [], results: [] }, NV = (i) => (E.TEAMS[i].a === "LAR" ? "LA" : E.TEAMS[i].a), flat = new Set(); let w = 0, l = 0;
  E.D.season = 2025; E.D.played.forEach((g, k) => { g[4] = 1 + (k % 18); });   // the saved season has no weeks
  E.D.played.slice(0, 40).forEach((g, k) => { if (k % 4 === 0) { flat.add([g[0], g[1], g[4]].join()); } }); E.D.sched = E.D.played.filter((g) => flat.has([g[0], g[1], g[4]].join())).map((g) => [`${E.D.season}_${String(g[4]).padStart(2, "0")}_${NV(g[0])}_${NV(g[1])}`, "2025-09-07T17:00Z", 1, ""]);
  E.TEAMS.forEach((t, i) => {
    const R = E.NFLU.seasonReview(i, M), mine = E.D.played.filter((g) => g[0] === i || g[1] === i), add = (a, b) => a.map((v, k) => v + b[k]); assert.strictEqual(R.n, mine.length); assert.deepStrictEqual(add(add(R.home, R.away), R.neutral), R.all); w += R.all[0]; l += R.all[1];
    // the same figures counted another way; neutral sites from the schedule, close is 8 points or fewer
    const side = (f) => mine.filter(f).reduce((c, g) => { const d = (g[1] === i ? 1 : -1) * (g[3] - g[2]); c[d > 0 ? 0 : d < 0 ? 1 : 2]++; return c; }, [0, 0, 0]), even = (g) => flat.has(g.slice(0, 2).concat(g[4]).join()), foe = (g) => E.TEAMS[g[0] === i ? g[1] : g[0]];
    assert.deepStrictEqual([R.home, R.away, R.neutral, R.division, R.close], [side((g) => g[1] === i && !even(g)), side((g) => g[0] === i && !even(g)), side(even), side((g) => foe(g).c === t.c && foe(g).d === t.d), side((g) => Math.abs(g[2] - g[3]) <= 8)], t.a);
    const m = mine.map((g) => (g[1] === i ? g[3] - g[2] : g[2] - g[3])); assert.strictEqual(R.pf - R.pa, m.reduce((x, v) => x + v, 0)); if (R.best) assert.strictEqual(R.best.me - R.best.them, Math.max(...m)); if (R.worst) assert.strictEqual(R.worst.me - R.worst.them, Math.min(...m));
    for (const [k, v] of E.NFLU.reviewLines(i, M)) assert.ok(k && v && !/NaN|undefined|null/.test(v), k + ": " + v);
  }); assert.strictEqual(w, l);
  // a final only the feed has counts once; one the page already has (gi -1) is not counted again
  const g = U.GAMES[0], F = (gi) => ({ games: [{ gi, key: g[0], state: "post", away: g[2], home: g[3], awayScore: 10, homeScore: 30, week: g[1] }], recentFinals: [] }), n0 = U.NFLU.finishedGames(g[3], M).length; assert.strictEqual(U.NFLU.finishedGames(g[3], F(0)).length, n0 + 1); assert.strictEqual(U.NFLU.finishedGames(g[3], F(-1)).length, n0);
  const none = load({ ...fixture(), played: [] }); assert.strictEqual(none.NFLU.seasonReview(0, M), null); assert.deepStrictEqual(none.NFLU.reviewLines(0, M), []);
});
test("a place in the division is shared while records are level", () => {
  const E = closed(), M = { games: [], results: [] }; for (let i = 0; i < 32; i++) { const P = E.NFLU.divisionPlace(i, M); assert.ok(P.place >= 1 && P.place <= 4); }
  const first = E.TEAMS.map((t, i) => E.NFLU.divisionPlace(i, M)).filter((p) => p.place === 1 && !p.tied).length; assert.strictEqual(first, 8, "the eight division winners, by the league's own order"); assert.ok(E.TEAMS.every((t, i) => { const P = E.NFLU.divisionPlace(i, M); return !(P.place === 1 && P.tied); }), "level with the winner is second, not tied first"); assert.deepStrictEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(E.NFLU.ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
});

// ---- quick jump ----
const ix = () => U.NFLU.jumpIndex(null), find = (q, x = ix()) => U.NFLU.jumpFind(x, q), top = (q, x) => { const g = find(q, x)[0]; return g ? g.kind + ":" + g.items[0].title : null; };
test("teams, by name, nickname, city or abbreviation", () => { for (const q of ["giants", "NYG", "new york gia", "Giants "]) assert.strictEqual(top(q), "team:New York Giants", q); 
  const x = ix(); x.players = ["Ezra Cleveland", "Kc Concepcion", "Joe Washington", "Dallas Man"].map((n) => ({ kind: "player", title: n, note: "", words: n.toLowerCase().split(" "), go: { stat: "passing" } }));
  U.TEAMS.forEach((t, i) => { for (const q of [t.a, t.name, t.nick, t.name.slice(0, -t.nick.length), ...t.aliases]) { const g = find(q, x)[0]; assert.ok(g.kind === "team" && g.items.some((y) => y.i === i), q + " leads to " + g.kind + " " + g.items[0].title); } }); });
test("a draft place is called settled only once the field is known and every season agrees", () => {
  const r = { n: 10, draftSum: U.TEAMS.map(() => 40), top5: U.TEAMS.map(() => 10) }; assert.strictEqual(U.NFLU.draftPlace(0, r).set, false); const E = closed(); assert.strictEqual(E.NFLU.draftPlace(0, r).set, true); assert.strictEqual(E.NFLU.draftPlace(0, { ...r, top5: U.TEAMS.map(() => 7) }).set, false);
});
test("two teams find their game; a week narrows it; a bye offers the team", () => {
  const g = U.GAMES[0], A = U.TEAMS[g[2]], H = U.TEAMS[g[3]]; for (const q of [A.nick + " " + H.nick, A.a + " at " + H.a, H.nick + " vs " + A.nick]) { const r = find(q)[0]; assert.strictEqual(r.kind, "game", q); assert.ok(r.items.every((x) => [x.a, x.h].sort().join() === [g[2], g[3]].sort().join()), q); }
  const r = find("week " + g[1] + " " + A.nick)[0]; assert.strictEqual(r.items.length, 1); assert.strictEqual(r.items[0].key, g[0]); assert.strictEqual(top("week 40 " + A.nick), "team:" + A.name);
});
test("players: accents and dots do not matter, a last name comes before a first, those who play before those who do not", () => {
  const S = { tables: { receiving: { cols: ["id"], rows: [["1"]] }, passing: { cols: ["id"], rows: [["2"]] } }, players: { 1: ["Ja'Marr Chase", "WR", "CIN"], 2: ["José Núñez Jr.", "QB", "LA"], 3: ["No Stats", "WR", "CIN"] } };
  const x = ix(); x.players = U.NFLU.jumpPlayers(S, { pool: { players: [{ name: "Chase Free", pos: "TE", team: "NYJ", group: "free" }, { name: "Ja'Marr Chase", pos: "WR", team: "CIN", group: "free" }] }, injuries: { NYG: { players: [{ name: "No Stats", pos: "WR" }] } } });
  assert.deepStrictEqual(x.players.map((p) => p.title + "/" + p.note.split(" · ")[1]), ["Ja'Marr Chase/CIN", "José Núñez Jr./LAR", "Chase Free/NYJ", "No Stats/NYG"], "one entry for one man; the name on another team is kept apart");
  assert.deepStrictEqual(find("chase", x)[0].items.map((p) => p.title), ["Ja'Marr Chase", "Chase Free"]); for (const q of ["jose nunez", "nunez", "Núñez"]) assert.strictEqual(top(q, x), "player:José Núñez Jr.", q); assert.strictEqual(x.players[0].go.stat, "receiving");
});
test("pages, nothing typed, nothing found, and odd input", () => {
  assert.strictEqual(top("simul"), "page:Simulator"); assert.strictEqual(top("bracket"), "page:Simulator"); assert.strictEqual(find("")[0].kind, "page"); assert.deepStrictEqual(find("qqqq"), []); for (const q of [null, undefined, "   ", "<b>", "///", "week", "week 3", "a ".repeat(500), "constructor", "__proto__"]) assert.ok(Array.isArray(find(q)), String(q));
});
test("/ opens it only when nothing is being typed", () => {
  const k = (tagName, more = {}, view = "universe") => U.NFLU.isJumpKey({ key: "/", target: { tagName }, ...more }, view); assert.ok(k("BODY") && k("BUTTON")); for (const t of ["INPUT", "TEXTAREA", "SELECT"]) assert.ok(!k(t), t); assert.ok(!k("BODY", { ctrlKey: true }) && !k("BODY", { key: "a" }) && !k("BODY", {}, "tv") && !k("DIV", { target: { tagName: "DIV", isContentEditable: true } }));
});

// ---- the digest ----
const day = (D, prev) => { D.built = "Jan. 3, 2027"; D.news = []; D.prev = { date: "2027-01-02", probs: {}, games: {}, ...prev }; return { D, TM: D.teams, GAMES: [] }; }, blank = (D) => D.teams.map(() => "");
test("moves told yesterday leave room for today's", () => {
  const D = fixture(), E = day(D), codes = [["reserve", "Placed on injured reserve"], ["add", "Claimed off waivers"]]; D.moves = { codes, rows: Array.from({ length: 15 }, (_, i) => ["2027-01-01", 0, null, 0, "Old " + i]).concat([["2027-01-02", 1, null, 1, "New Man"]]) };
  const one = G.digestOf(E, null, blank(D), null); assert.strictEqual(one.moves.length, 12); const before = { v: 1, day: "2027-01-02", flags: [], news: [], moves: one.moves, teams: {}, state: { probs: {}, lines: {} } }, two = G.digestOf(E, null, blank(D), before);
  assert.ok(two.moves.some((m) => m.name === "New Man")); assert.ok(two.moves.every((m) => !one.moves.some((o) => o.name === m.name))); assert.deepStrictEqual([one.sinceDigest, two.sinceDigest], [false, true], "the page says what it compares with");
});
test("a playoff result whose score comes a day late is told when it comes", () => {
  const { makeDigest } = require("../scripts/digest.js"), { loadPage } = require("../lib/follow.js"), P = JSON.parse(read("test/fixtures/playoffs.json"))[2025], html = read("public/index.html");
  const page = (edit) => { const D = { ...fixture(), ...JSON.parse(JSON.stringify(P)), history: null, clinch: null, scen: null, news: [], moves: null, built: "Jan. 19, 2027" }; D.prev = { date: "2027-01-18", teams: D.teams.map((t) => t.a), probs: {}, games: {} }; edit(D); return loadPage(html.replace(/^var D=(.*);\s*$/m, () => "var D=" + JSON.stringify(D) + ";")); };
  const wild = P.post.filter((g) => g[1] === 1), next = P.post.filter((g) => g[1] === 2), late = wild[0], noScore = (g) => [...g.slice(0, 6), null, null, g[8]];
  const first = makeDigest(page((D) => { D.post = [noScore(late), ...wild.slice(1), ...next.map(noScore)]; D.prev.probs[late[0]] = 0.6; }), null, 500); assert.ok(!first.results.some((r) => r.id === late[0])); assert.ok(first.state.probs[late[0]] != null, "kept for tomorrow");
  first.day = "2027-01-19"; const second = makeDigest(page((D) => { D.post = [...wild, ...next.map(noScore)]; D.built = "Jan. 20, 2027"; D.prev.date = "2027-01-19"; }), first, 500);
  assert.deepStrictEqual(second.results.map((r) => r.id), [late[0]]); assert.strictEqual(second.settled.length, 1); assert.ok(second.state.probs[late[0]] == null);
});
test("a server that does not answer is not a day without a digest", () => { const t = read("src/universe/28-digestview.js"); assert.match(t, /r\.status === 404 && d === day/); assert.match(t, /failed: !missing/); });

(async () => { let bad = 0; for (const [n, f] of tests) { try { await f(); } catch (e) { bad++; console.log("FAIL " + n + "\n  " + String((e && e.stack) || e).split("\n").slice(0, 14).join("\n  ")); } } console.log(bad ? bad + " of " + tests.length + " tests failed" : tests.length + " tests passed"); process.exit(bad ? 1 : 0); })();
