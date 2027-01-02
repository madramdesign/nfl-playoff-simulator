// nflverse's transaction list (lib/fabric/transactions.js, NU-033, DEC-074): reading it, its words, and which roster move
// each one explains. No network. Run: node test/transactions.test.js
"use strict";
const assert = require("assert"), path = require("path"), root = path.join(__dirname, "..");
const X = require("../lib/fabric/transactions"), POOL = require("../lib/fabric/pool"), pub = require("../lib/fabric/adapters/public"), C = require("../lib/contract");
const { createFabric } = require("../lib/fabric"), { csvReader } = require("../lib/fabric/util"), { ABBRS } = require("../lib/fabric/entities"), { carryForward } = require("../lib/fabric/carry"), CHECK = require("../lib/fabric/checks");
const tests = [], test = (n, f) => tests.push([n, f]), eq = assert.deepStrictEqual, ok = assert.ok;
const HEAD = "season,date,transaction_type,transaction_code,description,gsis_id,esb_id,full_name,first_name,last_name,from_team,to_team", NOW = Date.parse("2027-01-02T18:00:00Z");
const WORDS = { AW01: "Assigned via Waivers", WA02: '"Waived, No Recall"', RL01: '"Terminated Via Waivers, all contracts"', FA01: "Free Agent Signing", PS01: "Practice Squad", TR01: "Traded", RE01: "Reserve/Injured" };
const row = (date, code, id, name, from, to, words) => ["2026", date, "t", code, words || WORDS[code] || code, id, "E", name, "F", "L", from, to].join(",");
const read = (rows, { season = 2026, head = HEAD, now = NOW } = {}) => { const rd = X.transactionReader(season, now), c = csvReader((f) => rd.row(f)); c.push([head].concat(rows).join("\n") + "\n"); c.end(); return rd.done(); };
const WENTZ = "00-0032950", waived = row("2026-12-31", "WA02", WENTZ, "Carson Wentz", "MIN", "MIN"), claimed = row("2027-01-01", "AW01", WENTZ, "Carson Wentz", "MIN", "NYG");
const words = (d) => d.list.map((s) => s.date + " " + s.team + " " + X.textOf(s, "QB"));

test("a waived player's claim is one story with both days", () => {
  const d = read([waived, claimed]); eq(words(d), ["2027-01-01 NYG Giants claimed QB Carson Wentz off waivers from the Vikings", "2026-12-31 MIN Vikings waived QB Carson Wentz"]);
  eq([d.list[0].from, d.list[0].waivedOn, d.list[0].latest, d.list[1].latest, d.newest], ["MIN", "2026-12-31", true, undefined, "2027-01-01"]);
  eq(words(read([claimed, waived])), words(d), "whatever the order in the file");
});
test("the end of a waived player's contract dates his clearing and is not a second story; alone it is a release", () => {
  const end = (d, from = "MIN") => row(d, "RL01", WENTZ, "Carson Wentz", from, ""), two = read([waived, end("2027-01-01")]);
  eq([words(two), two.list[0].cleared], [["2026-12-31 MIN Vikings waived QB Carson Wentz"], "2027-01-01"]); eq(words(read([end("2027-01-01")])), ["2027-01-01 MIN Vikings released QB Carson Wentz"]);
  eq(read([row("2026-11-01", "WA02", WENTZ, "Carson Wentz", "MIN", "MIN"), end("2027-01-01")]).list.length, 2, "two months apart: not the same story"); eq(read([waived, end("2027-01-01", "DAL")]).list.length, 2, "nor another team's");
  eq(read([row("2026-12-31", "WA02", "", "Same Name", "MIN", "MIN"), row("2027-01-01", "RL01", "", "Same Name", "MIN", "")]).list.length, 2, "without an id two rows are not put together by name");
});
test("trades, signings, squads and reserve lists in plain words; staying with a team is not a change of team", () => {
  const one = (...a) => { const s = read([row("2026-12-01", a[0], WENTZ, "A B", a[1], a[2], a[3])]).list[0]; return X.textOf(s, null) + (s.from ? " <" + s.from : ""); };
  eq(one("TR01", "ATL", "JAX"), "Jaguars acquired A B in a trade with the Falcons <ATL"); eq(one("FA01", "", "DAL"), "Cowboys signed A B"); eq(one("FA02", "NYJ", "DAL"), "Cowboys signed A B, last with the Jets <NYJ"); eq(one("FA02", "PIT", "PIT"), "Steelers re-signed A B");
  eq(one("PS07", "", "LA"), "Rams signed A B to the practice squad"); eq(one("RE01", "IND", "IND"), "Colts placed A B on injured reserve"); eq(one("WA46", "DET", "DET"), "Lions waived A B with an injury settlement"); eq(one("RE40", "LA", "LA"), "Rams placed A B on the suspended list"); eq(one("RL09", "CAR", ""), "Panthers released A B");
});
test("a code it does not know keeps nflverse's words and is named, never guessed", () => {
  const d = read([row("2026-12-01", "ZZ99", WENTZ, "A B", "MIN", "MIN", "Something New"), row("2026-12-02", "EX05", WENTZ, "A B", "MIN", "MIN", "Exempt/Commissioner Permission")]);
  eq([d.list[1].kind, X.textOf(d.list[1], null), d.unknown], ["other", "Vikings: A B listed as \u201cSomething New\u201d", { ZZ99: 1 }]); ok(/new codes shown in nflverse's words: ZZ99$/.test(X.noteOf(d)));
});
test("rows that cannot be used are counted: no id, unknown team, no team, no such day, a future day, twice", () => {
  const d = read([claimed, claimed, row("2026-12-01", "FA01", "", "No Id", "", "DAL"), row("2026-12-01", "FA01", WENTZ, "X", "", "QQQ"), row("2026-12-01", "SU04", WENTZ, "X", "", ""), row("2026-02-31", "FA01", WENTZ, "X", "", "DAL"), row("2027-06-01", "FA01", WENTZ, "X", "", "DAL")]);
  eq([d.list.length, d.noId, d.left], [2, 1, { undated: 1, future: 1, noTeam: 2, twice: 1, otherSeason: 0 }]); eq(read([row("2026-12-01", "PS07", WENTZ, "X", "", "LA")]).list[0].team, "LAR", "nflverse writes LA for the Rams");
  ok(/1 without a player id/.test(X.noteOf(d)) && /4 left out/.test(X.noteOf(d))); eq(d.quality.noTeam, 1, "a row with no team at all is the file's way, an unknown team is not");
});
test("an empty file, one without a needed column and another season's are refused, so the last good one stays", () => {
  assert.throws(() => read([]), /no transactions for season 2026/); assert.throws(() => read([waived], { head: HEAD.replace("gsis_id", "player") }), /missing columns gsis_id/); assert.throws(() => read([waived], { season: 2030 }), /no transactions for season 2030/);
  assert.throws(() => X.transactionReader(2026, NOW).done(), /empty file/); eq(CHECK.checkSource("nflverse-transactions", read([waived, claimed]), { season: 2026, now: NOW }), [], "a good file passes its checks");
});
test("only the last week is listed, and after final cuts the most notable", () => {
  const d = read([row("2026-12-20", "FA01", WENTZ, "Old", "", "DAL"), waived, claimed]); eq(X.recent(d, { nowMs: NOW }).items.map((x) => x.name), ["Carson Wentz", "Carson Wentz"]);
  const x = X.recent(d, { nowMs: NOW, posOf: () => "QB" }).items[0]; eq([x.date, x.dateOnly, x.pos, x.source], ["2027-01-01T12:00:00.000Z", true, "QB", "nflverse-transactions"]);
  const many = read(Array.from({ length: 300 }, (_, k) => row("2026-12-31", "FA01", "00-00" + (10000 + k), "P" + k, "", "DAL")).concat(claimed)), r = X.recent(many, { nowMs: NOW, weight: (y) => (y.kind === "claimed" || y.name === "P0" ? 9 : 1) });
  eq([r.items.length, r.of], [X.SHOWN_MAX, 301]); ok(r.items.some((y) => y.kind === "claimed") && r.items.some((y) => y.name === "P0")); ok(/the 200 most notable of 301/.test(X.noteOf(many, r)), "it says so");
  const cuts = read(Array.from({ length: 300 }, (_, k) => row("2026-12-31", k < 250 ? "RE01" : "PS01", "00-00" + (10000 + k), "P" + k, k < 250 ? "DAL" : "", "DAL")).concat(claimed)), c = X.recent(cuts, { nowMs: NOW, weight: (y) => (y.kind === "placed_ir" ? 35 : 15) }).items;
  eq([c.filter((y) => y.kind === "claimed").length, c.filter((y) => y.kind === "signed").length, c.length], [1, 50, X.SHOWN_MAX], "injured lists do not push out who went where");
});
test("weeks start on Tuesdays, with one week off before the Super Bowl", () => {
  const day = (f, w) => new Date(f(w)).toISOString().slice(0, 10), f = X.weekStarts(17, ["2027-01-04T01:15:00Z", "2026-12-31T01:15:00Z"]); eq([day(f, 17), day(f, 16), day(f, 1)], ["2026-12-29", "2026-12-22", "2026-09-08"]);
  eq(day(X.weekStarts(22, ["2027-02-14T23:30:00Z"]), 21), "2027-01-26"); eq(day(X.weekStarts(22, ["2027-02-14T23:30:00Z"]), 22), "2027-02-09"); eq([X.weekStarts(null, []), X.weekStarts(3, [])], [null, null]);
});
const start = X.weekStarts(17, ["2027-01-01T01:15:00Z"]), mv = (o) => Object.assign({ id: "m", kind: "joined", team: "NYG", to: "active", from: "MIN", week: 18, prevWeek: 17, gsisId: WENTZ }, o);
test("a roster move takes the day and the verb of its own transaction only", () => {
  const d = read([waived, claimed]), got = (m, dd = d) => X.nameMoves([mv(m)], dd, start).moves[0].tx || null;
  eq(got({}), { kind: "claimed", date: "2027-01-01", from: "MIN", waivedOn: "2026-12-31" });
  for (const [why, m] of Object.entries({ "another player": { gsisId: "00-0000001" }, "no id": { gsisId: undefined }, "another team": { team: "DAL" }, "weeks earlier": { week: 10, prevWeek: 9 }, "a promotion is not a claim": { kind: "promoted" }, "nor a claim a release": { kind: "released" }, "an unknown kind": { kind: "new" } })) eq(got(m), null, why);
  eq(got({ kind: "unlisted", team: "MIN", to: null, from: null, week: 17, prevWeek: 16 }), { kind: "waived", date: "2026-12-31" }, "a listing that just stopped gets its reason");
  eq(got({ to: "squad" }, read([row("2027-01-01", "FA01", WENTZ, "X", "", "NYG")])), null, "a signing to the roster is not one to the practice squad");
});
test("one transaction explains one move, and the working fields do not reach the page", () => {
  const r = X.nameMoves([mv({ id: "a" }), mv({ id: "b" })], read([claimed]), start); eq([!!r.moves[0].tx, !!r.moves[1].tx, Object.values(r.used)], [true, false, ["a"]]);
  for (const x of [r, X.nameMoves([mv({})], null, start), X.nameMoves([mv({})], read([claimed]), null)]) for (const m of x.moves) ok(!("gsisId" in m) && !("prevWeek" in m)); eq(X.nameMoves(null, null, null).moves, []);
});

test("the window's edges, the listing before, and the waiver window", () => {
  const on = (date, m) => !!X.nameMoves([mv(m)], read([row(date, "AW01", WENTZ, "X", "MIN", "NYG")]), start).moves[0].tx, day = (w, n) => new Date(start(w) + n * 86400000).toISOString().slice(0, 10), m = { week: 15, prevWeek: 14 };
  eq([on(day(14, 1), m), on(day(14, 2), m), on(day(15, 6), m), on(day(16, 0), m)], [false, true, true, false], "from Thursday of the week before to the Monday that ends the week");
  eq([on(day(11, 3), { week: 15, prevWeek: 11 }), on(day(11, 3), m)], [true, false], "after weeks on no list the window reaches back to the last one");
  eq(X.nameMoves([mv({ kind: "promoted", from: null })], read([row("2027-01-01", "PS01", WENTZ, "X", "", "NYG")]), start).moves[0].tx, undefined, "a practice-squad signing is not a promotion");
  const late = read([row("2026-12-20", "WA02", WENTZ, "X", "MIN", "MIN"), row("2026-12-31", "AW01", WENTZ, "X", "MIN", "NYG")]); eq(late.list[0].waivedOn, undefined, "eleven days apart is not the same waiver");
  const same = read([row("2026-12-31", "PS01", WENTZ, "X", "", "MIN"), row("2026-12-31", "WA02", WENTZ, "X", "MIN", "MIN")]); eq(same.list.find((y) => y.latest).kind, "signed", "on one day he is waived first, then signed");
});
test("a waiver the roster change already tells belongs to it; one after it does not", () => {
  const cov = (m, rows) => { const d = read(rows), r = X.nameMoves([mv(m)], d, start); return d.list.filter((y) => r.used[y.id]).map((y) => y.kind); };
  eq(cov({}, [waived, claimed]), ["claimed", "waived"]); eq(cov({}, [waived]), ["waived"], "he is shown leaving that team, even with no claim on the list");
  eq(cov({ kind: "to squad", team: "MIN", to: "squad", from: null }, [waived, row("2027-01-02", "PS01", WENTZ, "X", "", "MIN")]), ["signed", "waived"]);
  eq(cov({}, [claimed, row("2027-01-02", "WA02", WENTZ, "X", "NYG", "NYG")]), ["claimed"], "waived by his new team since: still news"); eq(cov({ kind: "promoted", team: "MIN", from: null }, [waived]), [], "called up, then waived: still news");
  eq([X.nameMoves([mv({})], read([claimed]), start).compared, X.nameMoves([mv({})], read([claimed]), null).compared, X.nameMoves([mv({ gsisId: undefined })], read([claimed]), start).compared, X.nameMoves([mv({})], null, start).compared], [true, false, false, false]);
});

// ---------- through the whole fabric, public sources only ----------
const GAMES = ["game_id,season,game_type,week,gameday,gametime,away_team,away_score,home_team,home_score,location,espn,spread_line,total_line,roof,stadium", "2026_16_DAL_MIN,2026,REG,16,2026-12-27,13:00,DAL,20,MIN,24,Home,1,,,outdoors,X", "2026_17_DAL_NYG,2026,REG,17,2027-01-03,13:00,DAL,,NYG,,Home,2,,,outdoors,X"].join("\n");
const ROST = ["season,week,team,position,status,full_name,gsis_id", "2026,16,MIN,QB,ACT,Carson Wentz," + WENTZ, "2026,16,NYG,QB,ACT,Other Arm,00-0000002", "2026,17,MIN,QB,ACT,Third Arm,00-0000003", "2026,17,NYG,QB,ACT,Other Arm,00-0000002"];
const fab = (txt, { roster = ROST, games = GAMES, scopes = ["public"], now = NOW, seen = [], players = null, rosterDay = null } = {}) => createFabric({ scopes, cacheDir: null, season: 2026, now: () => now, oddsApiKey: "", fetchImpl: async (u) => {
  seen.push(u); const headers = new Map(rosterDay && /roster_weekly/.test(u) ? [["last-modified", new Date(rosterDay).toUTCString()]] : []), t = /nfldata/.test(u) ? games : /roster_weekly/.test(u) ? roster && roster.join("\n") : players && /\/players\.csv/.test(u) ? players : /transactions_/.test(u) ? (typeof txt === "function" ? txt(u) : txt) : scopes.includes("local") && /\/transactions/.test(u) ? JSON.stringify({ transactions: [{ date: "2027-01-01T20:00Z", team: { id: "19" }, description: "Claimed QB Carson Wentz off waivers." }] }) : null;
  return t == null ? { ok: false, status: 404, headers, json: async () => ({}), text: async () => "" } : { ok: true, status: 200, headers, json: async () => JSON.parse(t), text: async () => t }; } });
const FILE = [HEAD, waived, claimed].join("\n");
test("the public snapshot says the Giants claimed Carson Wentz from the Vikings, with the day and the source", async () => {
  const u = await fab(FILE).universe(); eq(C.validatePublicSnapshot(u, ABBRS), []);
  const e = u.events.find((x) => x.type === "transaction" && x.teams[0] === "NYG"); eq([e.title, e.teams, e.ts, e.source, e.subtype, e.data.dateOnly, e.data.waivedOn], ["Giants claimed QB Carson Wentz off waivers from the Vikings", ["NYG", "MIN"], "2027-01-01T12:00:00.000Z", "nflverse-transactions", "claimed", true, "2026-12-31"]);
  eq(u.transactions.map((x) => [x.team, x.from, x.kind]), [["NYG", "MIN", "claimed"], ["MIN", null, "waived"]]); ok(/^Newest transaction 2027-01-01/.test(u.sources["nflverse-transactions"].note)); eq(u.sources["nflverse-transactions"].records, 2);
});
test("when the rosters catch up the move says claimed, and the event points to it", async () => {
  const u = await fab(FILE, { roster: ROST.concat("2026,17,NYG,QB,ACT,Carson Wentz," + WENTZ) }).universe(), m = u.pool.moves.find((x) => x.name === "Carson Wentz");
  eq([m.kind, m.team, m.tx.kind, m.tx.date], ["joined", "NYG", "claimed", "2027-01-01"]); eq(u.events.find((e) => e.subtype === "claimed").data.move, m.id); eq(C.validatePublicSnapshot(u, ABBRS), []);
  for (const tx of [{ kind: "guess", date: "2027-01-01" }, { kind: "claimed", date: "soon" }, { kind: "claimed", date: "2027-01-01", from: "ZZZ" }]) { const b = JSON.parse(JSON.stringify(u)); b.pool.moves.find((x) => x.id === m.id).tx = tx; ok(C.validateUniverse(b, ABBRS).length > 0, JSON.stringify(tx)); }
});
test("without the file the page is as before: no transactions, moves in the rosters' own words", async () => {
  const u = await fab(null, { roster: ROST.concat("2026,17,NYG,QB,ACT,Carson Wentz," + WENTZ) }).universe(); eq([u.transactions, u.sources["nflverse-transactions"].status], [[], "down"]); ok(u.pool.moves.length && u.pool.moves.every((m) => !m.tx)); eq(C.validatePublicSnapshot(u, ABBRS), []);
});
test("a failed day keeps the last list, shown stale, with the moves' words", async () => {
  const roster = ROST.concat("2026,17,NYG,QB,ACT,Carson Wentz," + WENTZ), prev = await fab(FILE, { roster }).universe(), next = await fab(null, { roster, now: NOW + 86400000 }).universe(), r = carryForward(prev, next, NOW + 86400000);
  ok(r.carried.includes("nflverse-transactions")); eq(r.u.sources["nflverse-transactions"].status, "stale"); eq(r.u.transactions.length, 2); ok(r.u.events.some((e) => e.subtype === "claimed")); eq(r.u.pool.moves.find((m) => m.name === "Carson Wentz").tx.kind, "claimed"); eq(C.validatePublicSnapshot(r.u, ABBRS), []);
});
test("nothing is called missing from the rosters when the two lists were not compared", async () => {
  const caught = ROST.concat("2026,17,NYG,QB,ACT,Carson Wentz," + WENTZ), T1 = NOW + 86400000, filed = (u) => U.filedMoves(u.pool, u.events.map(U.normEvent), "QB", NOW).map((e) => e.title);
  const before = await fab(FILE).universe(), after = await fab(FILE, { roster: caught }).universe(); eq(filed(before), ["Giants claimed QB Carson Wentz off waivers from the Vikings"], "his exit is already in the rosters");  eq(filed(after), [], "the rosters tell both halves");
  const noGames = await fab(FILE, { roster: caught, games: null }).universe(); ok(noGames.pool && !noGames.pool.txDay); eq(filed(noGames), [], "no schedule: no week dates");
  const c = carryForward(before, await fab(null, { roster: caught, now: T1 }).universe(), T1).u; ok(!c.pool.txDay); eq(filed(c), [], "the rosters moved on after the list stopped"); eq(C.validatePublicSnapshot(c, ABBRS), []);
  const d = carryForward(before, await fab(null, { now: T1 }).universe(), T1).u; eq(d.pool.txDay, before.pool.txDay, "the same rosters: the comparison still holds"); ok(filed(d).length >= 1);
  const e = carryForward(before, await fab(FILE, { roster: null, now: T1 }).universe(), T1).u; ok(e.pool && !e.pool.txDay, "older rosters, newer list"); ok(before.pool.txDay && C.validateUniverse(Object.assign({}, before, { pool: Object.assign({}, before.pool, { txDay: "soon" }) }), ABBRS).length > 0);
  ok(C.validateUniverse(Object.assign({}, before, { transactions: [Object.assign({}, before.transactions[0], { from: "ZZZ" })] }), ABBRS).length > 0, "an unknown team is refused"); const imp = (k) => before.events.find((x) => x.subtype === k).importance; eq([imp("claimed"), imp("waived")], [32, 24], "a quarterback's move weighs more");
});
const gone = (t, st = "CUT") => `2026,17,${t},QB,${st},Carson Wentz,${WENTZ}`, seenBy = async (rows, roster, opt = {}) => {
  const u = await fab([HEAD].concat(rows).join("\n"), Object.assign({ roster: ROST.concat(roster || []) }, opt)).universe(), now = opt.now || NOW, pool = U.normPool(u), ev = u.events.map(U.normEvent), p = pool.players.find((x) => x.gsisId === WENTZ); eq(C.validatePublicSnapshot(u, ABBRS), []);
  return [U.fitTheirs(pool, "NYG", "QB", ev, now).length, U.poolStatus(p, pool, [], now, ev).notes.some((n) => /waivers/.test(n.text))]; };   // [the Giants have him, may be on waivers]
const nyg = (date, code) => row(date, code, WENTZ, "Carson Wentz", "NYG", "NYG"), HIS = [1, false], NOT = [0, true];
test("a claim still stands after a reserve list, not after a waiver, a release or a row with another team", async () => {
  eq(await seenBy([waived, claimed], gone("MIN")), HIS); for (const c of ["RE01", "RE40", "EX05"]) eq(await seenBy([waived, claimed, nyg("2027-01-02", c)], gone("MIN")), HIS, c);
  for (const r of [nyg("2027-01-02", "WA02"), row("2027-01-02", "RL09", WENTZ, "Carson Wentz", "NYG", ""), row("2027-01-02", "RE02", WENTZ, "Carson Wentz", "NYG", "NYG"), row("2027-01-02", "RE01", WENTZ, "Carson Wentz", "DAL", "DAL"), nyg("2027-01-02", "ZZ99")]) eq(await seenBy([waived, claimed, r], gone("MIN")), NOT, r);
  eq(read([nyg("2027-01-01", "RE01"), nyg("2027-01-02", "SU04")]).list.map((s) => !!s.latest), [true, false], "nothing but such rows: the newest");
});
test("taken and let go by one team on one day: let go last when he came from another team", async () => {
  const d = read([nyg("2027-01-01", "WA02"), claimed, waived]); eq(d.list.map((s) => [s.team, s.kind, !!s.latest]), [["NYG", "waived", true], ["NYG", "claimed", false], ["MIN", "waived", false]]); eq(d.list[1].waivedOn, "2026-12-31", "the claim keeps the Vikings' day");
  eq(await seenBy([waived, claimed, nyg("2027-01-01", "WA02")], gone("MIN")), NOT); const fa = row("2026-12-31", "FA01", WENTZ, "Carson Wentz", "", "NYG"), out = nyg("2026-12-31", "WA02");
  eq(await seenBy([fa, out], gone("MIN")), NOT, "the rosters had him with the Vikings"); eq(await seenBy([fa, out], [], { roster: ROST.filter((r) => !r.includes(WENTZ)).concat("2026,16,NYG,QB,ACT,Carson Wentz," + WENTZ, gone("NYG")) }), HIS, "waived by the Giants, then signed back");
});
test("rosters that show the team let him go since are believed over its claim", async () => {
  eq(await seenBy([waived, claimed], gone("NYG")), NOT); const back = row("2027-01-01", "FA01", WENTZ, "Carson Wentz", "", "NYG"), was = ROST.filter((r) => !r.includes(WENTZ)).concat("2026,16,NYG,QB,ACT,Carson Wentz," + WENTZ, gone("NYG"));
  eq(await seenBy([nyg("2026-12-30", "WA02"), back], [], { roster: was }), HIS, "the list dates his exit before the signing"); eq(await seenBy([back], [], { roster: was }), NOT, "no day for the exit: not said");
});
// his newest listing (o) and the one before (b) against one signing by the Giants; week 17 starts on Dec. 29
const over = (rows, o, b) => X.nameMoves([], read(rows), start, undefined, [Object.assign({ gsisId: WENTZ, team: "NYG", week: 17, place: "out", current: true, goneWeek: null, prior: b === null ? null : Object.assign({ team: "NYG", week: 16, place: "squad", next: true }, b) }, o)]).undone.size === 1;
const sign = (date, code, to = "NYG") => row(date, code, WENTZ, "Carson Wentz", "", to);
test("cut by the team that signed him: over, unless he was let go from its practice squad and taken back that week", () => {
  const ps = [sign("2026-12-30", "PS01")], fa = [sign("2026-12-30", "FA01")];
  eq(over(ps, {}, {}), false, "practice squad, let go, signed back"); eq(over([sign("2026-12-28", "PS01")], {}, {}), true, "signed before the week he was let go in");
  eq(over(ps, {}, { next: false }), true, "his time there ended weeks ago"); eq(over(ps, {}, { team: "MIN" }), true, "another team's practice squad"); eq(over(ps, {}, { place: "out" }), true, "already let go the week before"); eq(over(ps, {}, null), true, "no listing before");
  eq(over(fa, {}, {}), true, "signed to the roster, then let go"); eq(over([row("2026-12-29", "RL09", WENTZ, "X", "NYG", "")].concat(fa), {}, { place: "active" }), false, "the list dates the exit before the signing");
  eq(over([row("2026-12-17", "RL09", WENTZ, "X", "NYG", "")].concat(fa), {}, { place: "active" }), true, "an exit of weeks before is not this one"); eq(over([row("2026-12-29", "RL09", WENTZ, "X", "MIN", "")].concat(fa), {}, { place: "active" }), true, "nor another team's");
  eq(over(fa, { week: 16 }, { week: 15 }), false, "signed after the newest list"); eq(over(ps, { place: "active" }, {}), false, "still there");
});
test("back on the practice squad, or no longer listed: an older signing to the roster is over", () => {
  const fa = [sign("2026-12-26", "FA01")], ACT = { place: "active" };
  eq(over(fa, { place: "squad" }, ACT), true); eq(over(fa, { place: "squad" }, {}), false, "never listed on the roster: the rosters may be behind"); eq(over([sign("2026-12-30", "FA01")], { place: "squad" }, ACT), false, "signed again that week"); eq(over([sign("2026-12-26", "PS01")], { place: "squad" }, ACT), false, "the practice squad is where he is"); eq(over(fa, { place: "squad" }, { place: "active", team: "MIN" }), false, "another team's roster");
  const off = { week: 16, current: false, goneWeek: 17, place: "active" }; eq([over(fa, off, null), over([sign("2026-12-30", "FA01")], off, null)], [true, false], "the Giants' next list is without him; a signing that week may be newer than the list");
});
test("rosters that show him with another team since end the signing", () => {
  const dal = { team: "DAL", place: "squad" }, old = [sign("2026-12-23", "PS01")], now = [sign("2026-12-30", "FA01")];
  eq(over(old, dal, {}), true, "from the Giants to the Cowboys"); eq(over(now, dal, { team: "MIN" }), true, "new to the Cowboys that same week, no day known"); eq(over(now, dal, { team: "DAL", place: "out" }), true, "back with the Cowboys");
  eq(over(now, dal, { team: "DAL" }), false, "with the Cowboys before: the signing is the news"); eq(over([sign("2026-12-29", "PS01", "DAL")].concat(now), dal, { team: "MIN" }), false, "the list has the Cowboys' signing first");
  eq(over(now, { team: "DAL" }, { team: "MIN" }), false, "let go by the Cowboys, then signed"); eq(over(old, { team: "DAL" }, {}), true, "with the Cowboys and let go since"); eq(over(now, { team: "DAL", place: "squad", current: false, goneWeek: 17, week: 16 }, { team: "MIN", week: 15 }), false, "gone from the Cowboys too");
});
test("the newest listing knows the one before it and the team's first week without him", () => {
  const r = (week, team, status) => ({ week: String(week), team, status, gsis_id: WENTZ, position: "QB", full_name: "X" }), other = (week, team) => Object.assign(r(week, team, "ACT"), { gsis_id: "00-0000009" }), one = (rows) => { const p = POOL.latestListings(rows).find((x) => x.gsisId === WENTZ); return [p.team, p.week, p.place, p.prior, p.goneWeek]; };
  eq(one([r(3, "NYG", "DEV"), r(4, "NYG", "CUT")]), ["NYG", 4, "out", { team: "NYG", week: 3, place: "squad", next: true }, null]); eq(one([r(3, "NYG", "DEV"), other(4, "NYG"), r(5, "NYG", "CUT")])[3].next, false); eq(one([r(3, "NYG", "DEV"), other(4, "DAL"), r(5, "NYG", "CUT")])[3].next, true, "a bye between is not a gap");
  eq(one([r(3, "NYG", "ACT"), other(5, "NYG"), other(6, "NYG")]), ["NYG", 3, "active", null, 5]); eq(one([r(3, "MIN", "CUT"), r(3, "NYG", "DEV"), r(4, "NYG", "CUT")])[3].team, "NYG", "two listings in a week: where he was, not whom he left");
});
test("on the page: signed to a roster from another practice squad and cut, the Giants do not have him", async () => {
  const was = (st) => ROST.filter((r) => !r.includes(WENTZ)).concat("2026,16,MIN,QB," + st + ",Carson Wentz," + WENTZ, gone("NYG")); for (const st of ["DEV", "ACT"]) eq(await seenBy([sign("2026-12-26", "FA01")], [], { roster: was(st) }), NOT, st);
  eq(await seenBy([sign("2026-12-30", "FA01")], [], { roster: ROST.filter((r) => !r.includes(WENTZ)).concat(gone("NYG")) }), NOT, "not listed before");
});
test("a release before the team took him back is not the day of a later exit", () => {
  const rl = row("2026-12-25", "RL09", WENTZ, "X", "NYG", ""), ps = sign("2026-12-26", "PS01"), ms = [mv({ id: "out", kind: "released", to: null, from: null, fromPlace: "squad", week: 17, prevWeek: 16 }), mv({ id: "in", kind: "to squad", to: "squad", from: null, fromPlace: "active", week: 16, prevWeek: 15 })];
  const d = read([rl, ps]), r = X.nameMoves(ms, d, start); eq(r.moves.map((m) => m.tx && m.tx.date), [undefined, "2026-12-26"]); eq(d.list.map((y) => r.used[y.id]), ["in", "in"], "both days belong to the older change");
  eq(X.nameMoves(ms, read([rl, ps, row("2026-12-30", "RL09", WENTZ, "X", "NYG", "")]), start).moves[0].tx.date, "2026-12-30"); eq(X.nameMoves(ms.slice(0, 1), read([rl]), start).moves[0].tx.date, "2026-12-25", "with no signing after it, it is");
  const back = X.nameMoves([mv({ id: "back", kind: "joined", to: "squad", from: null, week: 17, prevWeek: 16 }), mv({ id: "out", kind: "released", to: null, from: null, fromPlace: "active", week: 16, prevWeek: 15 })], read([row("2026-12-23", "RL09", WENTZ, "X", "NYG", ""), sign("2026-12-30", "PS01")]), start); eq(back.moves.map((m) => m.tx.date), ["2026-12-30", "2026-12-23"], "a newer change taking him back leaves the release its day");
});
test("a row that only ends a waiver still counts for how far the list goes", async () => {
  const rows = [waived, row("2027-01-02", "RL01", WENTZ, "Carson Wentz", "MIN", "")]; eq([read(rows).newest, read([claimed, waived]).newest], ["2027-01-02", "2027-01-01"]);
  const u = await fab([HEAD].concat(rows).join("\n"), { now: Date.parse("2027-01-05T12:00:00Z"), roster: ROST.concat(gone("MIN")) }).universe(); eq(u.pool.txDay, "2027-01-02"); ok(/^Newest transaction 2027-01-02/.test(u.sources["nflverse-transactions"].note));
});
test("a claim or an end of contract belongs to a waiver of the week before it, not an older one", () => {
  const ends = (w, code) => read([row(w, "WA02", WENTZ, "X", "MIN", "MIN"), row("2026-12-31", code, WENTZ, "X", "MIN", code === "AW01" ? "NYG" : "")]).list;
  eq([ends("2026-12-26", "AW01")[0].waivedOn, ends("2026-12-24", "AW01")[0].waivedOn, ends("2026-12-23", "AW01")[0].waivedOn], ["2026-12-26", "2026-12-24", undefined]); eq([ends("2026-12-26", "RL01").length, ends("2026-12-23", "RL01").length], [1, 2]);
});
test("a list that stopped well before the rosters is not compared with them", async () => {
  const ran = (now, rows = [waived, claimed]) => fab([HEAD].concat(rows).join("\n"), { now, roster: ROST.concat(gone("MIN")) }).universe(), day = (d) => Date.parse(d + "T12:00:00Z");
  eq([(await ran(day("2027-01-04"))).pool.txDay, (await ran(day("2027-01-05"))).pool.txDay], ["2027-01-01", undefined], "three days without a row is usual, four is not");
  const dated = (rosterDay) => fab(FILE, { now: day("2027-01-06"), roster: ROST.concat(gone("MIN")), rosterDay }).universe().then((u) => u.pool.txDay); eq([await dated("2027-01-03T12:00:00Z"), await dated("2027-01-06T10:00:00Z")], ["2027-01-01", undefined], "the roster file's own day, not today's");
  eq(await seenBy([row("2026-12-26", "AW01", WENTZ, "Carson Wentz", "MIN", "NYG")], gone("MIN")), NOT, "an old claim is not said to be today's");
  const at = (ms) => X.nameMoves([mv({})], read([claimed]), start, ms).compared; eq([at(day("2027-01-02")), at(day("2027-01-09")), at(undefined)], [true, false, true], "by the roster file's day when it has one");
});
test("a player on no roster this season gets his position from the player list", async () => {
  const PL = ["gsis_id,display_name,position,last_season,latest_team,ngs_status,status,birth_date,years_of_experience,college_name", "00-0000077,Old Arm,QB,2025,DAL,,,1990-01-01,12,X", "00-0000002,Other Arm,WR,2026,NYG,,,1990-01-01,12,X"].join("\n"), txt = [HEAD, row("2026-12-31", "FA01", "00-0000077", "Old Arm", "", "NYG"), row("2026-12-31", "RE01", "00-0000002", "Other Arm", "NYG", "NYG")].join("\n");
  const u = await fab(txt, { players: PL }).universe(), by = (n) => u.events.find((e) => e.source === "nflverse-transactions" && e.players[0].name === n); eq([by("Old Arm").title, by("Old Arm").players[0].pos, by("Old Arm").importance], ["Giants signed QB Old Arm", "QB", 24]);
  eq(U.filedMoves(U.normPool(u), u.events.map(U.normEvent), "QB", NOW).map((e) => e.title), ["Giants signed QB Old Arm"]); eq(by("Other Arm").players[0].pos, "QB", "the rosters' position goes first"); eq(C.validatePublicSnapshot(u, ABBRS), []);
  eq((await fab(txt).universe()).events.find((e) => e.players && e.players[0] && e.players[0].name === "Old Arm").players[0].pos, null, "no player list: not known");
});
test("a step with the same team on the way belongs to the roster change; a stop with another team does not", () => {
  const cov = (m, rows) => { const d = read(rows), r = X.nameMoves([mv(m)], d, start); return [d.list.filter((y) => r.used[y.id]).map((y) => y.team + " " + (y.list || y.kind)), r.moves[0].tx && r.moves[0].tx.date]; }, ps = row("2026-12-31", "PS01", WENTZ, "X", "", "NYG"), fa = row("2027-01-01", "FA01", WENTZ, "X", "", "NYG");
  eq(cov({ from: null }, [ps, fa]), [["NYG active", "NYG squad"], "2027-01-01"]); eq(cov({ from: null }, [row("2026-12-31", "PS01", WENTZ, "X", "", "DAL"), fa]), [["NYG active"], "2027-01-01"]);
  eq(cov({ from: null }, [fa, row("2027-01-02", "PS01", WENTZ, "X", "", "NYG")]), [["NYG active"], "2027-01-01"], "a later one is news"); eq(cov({ from: null, to: "active" }, [ps]), [[], undefined], "no transaction for the change: nothing is explained");
});
test("re-signed is said on the page as in the feed", async () => {
  const own = (code) => row("2026-12-31", code, "00-0000002", "Other Arm", "NYG", "NYG"), same = async (r) => { const u = await fab([HEAD, r].join("\n")).universe(); return u.events.find((e) => e.source === "nflverse-transactions").data.same; }; eq([await same(own("FA02")), await same(own("RE01")), await same(claimed)], [true, undefined, undefined]);
  const t = X.nameMoves([mv({ from: null })], read([row("2027-01-01", "FA02", WENTZ, "X", "NYG", "NYG")]), start).moves[0]; eq(U.moveText(t), "Re-signed by the Giants"); eq(U.moveText(Object.assign({}, t, { to: "squad" })), "Re-signed to the Giants\u2019 practice squad"); eq(U.moveText(Object.assign({}, t, { tx: { kind: "signed", date: "2027-01-01" } })), "Signed by the Giants");
});
test("once the list shows he cleared waivers, the page says so and not that he may be on them", async () => {
  const end = row("2027-01-01", "RL01", WENTZ, "Carson Wentz", "MIN", ""), see = async (rows, roster, change) => { const u = await fab([HEAD].concat(rows).join("\n"), { roster: ROST.concat(roster) }).universe(), pool = U.normPool(u); if (change) change(pool); return U.poolStatus(pool.players.find((p) => p.gsisId === WENTZ), pool, [], NOW, u.events.map(U.normEvent)).notes.map((n) => [n.text, !!n.warn]); }, may = [["Moved in the newest roster week: he may still be on waivers", true]];
  eq(await see([waived, end], gone("MIN")), [["Cleared waivers by Jan 1, by the transaction list", false]]); eq(await see([waived], gone("MIN")), may); eq(await see([waived, end], gone("DAL")), may, "another team's waiver says nothing of this one");
  eq(await see([waived, end], gone("MIN"), (p) => { delete p.txDay; }), may, "not compared with the rosters"); eq(await see([waived, end, row("2027-01-02", "PS01", WENTZ, "Carson Wentz", "", "NYG"), row("2027-01-02", "WA02", WENTZ, "Carson Wentz", "NYG", "NYG")], gone("MIN")), may, "waived again since");
});
test("the archive keeps what a transaction was, not its changing marks", () => {
  const A = require("../scripts/event-archive.js"), e = { id: "tx-1", type: "transaction", ts: "2026-12-31T12:00:00.000Z", seenAt: "2026-12-31T18:00:00.000Z", title: "t", source: "nflverse-transactions", teams: ["NYG"], data: { kind: "claimed", dateOnly: true, latest: true, gsisId: WENTZ, waivedOn: "2026-12-30" } }, now = Object.assign({}, e, { data: Object.assign({}, e.data, { latest: false, move: "mv-1" }) });
  const mk = (latestEvents) => A.buildEventArchive([{ name: "2026-12-31.json", text: JSON.stringify({ events: [e] }) }], { today: "2026-12-31", publicSources: [e.source], abbrs: ABBRS, latestEvents }).archive.events[0];
  eq(mk([]).data, { kind: "claimed", dateOnly: true, waivedOn: "2026-12-30" }); eq(mk([now]), { id: "tx-1", seenAt: e.seenAt }, "a new mark does not store it twice");
});
test("the local server shows ESPN's transactions, not both", async () => {
  const u = await fab(FILE, { scopes: ["public", "local"] }).universe(); eq(u.transactions.map((x) => x.source), ["espn-transactions"]); ok(!u.events.some((e) => e.source === "nflverse-transactions"));
});
test("in March, before the new season's file exists, last season's is read; at other times a missing file is a fault", async () => {
  const run = async (now, season, empty) => { const seen = [], f = createFabric({ scopes: ["public"], cacheDir: null, season, now: () => now, oddsApiKey: "", fetchImpl: async (u) => { seen.push(u); if (empty && /transactions_2027/.test(u)) return { ok: true, status: 200, text: async () => HEAD + "\n" }; return /transactions_2026/.test(u) ? { ok: true, status: 200, text: async () => FILE } : { ok: false, status: 404, json: async () => ({}), text: async () => "" }; } }); const u = await f.universe(); return [seen.filter((x) => /transactions_/.test(x)).map((x) => x.match(/_(\d{4})\.csv/)[1]), u.sources["nflverse-transactions"].status]; };
  const mar = await run(Date.parse("2027-03-05T12:00:00Z"), 2027); ok(mar[0].includes("2026") && mar[1] === "ok", JSON.stringify(mar)); const bare = await run(Date.parse("2027-03-12T12:00:00Z"), 2027, true); ok(bare[0].includes("2026") && bare[1] === "ok", "nflverse also publishes the new file without rows: " + JSON.stringify(bare)); const sep = await run(Date.parse("2027-09-05T12:00:00Z"), 2027); ok(!sep[0].includes("2026") && sep[1] === "down", JSON.stringify(sep));
});
// ---------- the page's own view, from its source files (the built page may be older) ----------
const U = (() => {
  const fs = require("fs"), rd = (f) => fs.readFileSync(path.join(root, f), "utf8"), dir = "src/universe/";
  const engine = rd("src/template.html").match(/<script id="engine">([\s\S]*?)<\/script>/)[1].replace(/^var D=.*$/m, () => rd("test/fixtures/engine-data.js").trim());
  return new Function(engine + "\nvar UT=" + rd("shared/teams.json") + ";\n(function(){\n" + fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".js")).sort().map((f) => rd(dir + f)).join("\n") + "\n})();\nreturn globalThis.NFLU")();
})();
test("the page says what a move was, shows what the rosters do not have yet, and matches by id only", () => {
  const i = (a) => ABBRS.indexOf(a), at = Date.parse("2026-12-31T20:00:00Z"), rp = { rostersAt: "2026-12-31T12:00:00Z", txDay: "2026-12-31" };
  const P = (o) => Object.assign({ gsisId: o.name, pos: "QB", group: "free", team: "PIT", stats: [] }, o), pr = P({ name: "Big Sample", group: "practice", team: "ATL" });
  const mv = (o) => Object.assign({ id: o.name, pos: "QB", kind: "joined", team: "SEA", week: 17, from: null, fromPlace: null, to: "squad", seen: null }, o);
  const tm = (o, tx) => U.moveText(mv(Object.assign({ name: "A", tx: Object.assign({ date: "2026-12-31" }, tx) }, o)));
  eq(tm({ team: "NYG", to: "active", from: "MIN" }, { kind: "claimed", from: "MIN", waivedOn: "2026-12-31" }), "Claimed off waivers by the Giants from the Vikings, who waived him on Dec 31");
  eq(tm({ team: "JAX", to: "active", from: "ATL" }, { kind: "traded", from: "ATL" }), "Traded to the Jaguars by the Falcons"); eq(tm({ to: "squad", from: "IND" }, { kind: "signed" }), "Signed to the Seahawks\u2019 practice squad (last with IND)");
  eq(tm({ kind: "promoted", to: "active" }, { kind: "signed" }), "Signed by the Seahawks from the practice squad"); eq(tm({ kind: "unlisted", to: null }, { kind: "waived" }), "Waived by the Seahawks"); eq(tm({ kind: "released", fromPlace: "active" }, { kind: "other" }), "Released by SEA from the active roster", "a kind with no words here keeps the roster's");
  const te = (o, d, teams) => Object.assign({ id: "t" + JSON.stringify(d), type: "transaction", source: "nflverse-transactions", title: "Claimed QB Big Sample off waivers", ts: Date.parse("2026-12-30T12:00:00Z"), teams: teams || [i("NYG")], players: [{ name: "Big Sample", pos: "QB" }], dateOnly: true, data: Object.assign({ kind: "claimed", gsisId: "00-1", latest: true, dateOnly: true }, d) }, o);
  const fa = P({ name: "Big Sample", gsisId: "00-1" }), fsq = Object.assign({}, pr, { gsisId: "00-1" });
  ok(U.reportedSigning(fa, rp, [te()], at).filed === true, "his claim is on the list"); ok(U.reportedSigning(P({ name: "Big Sample", gsisId: "00-2" }), rp, [te()], at) === null, "another player with the same name: the id decides");
  ok(U.reportedSigning(Object.assign({}, fa, { namesake: true }), rp, [te()], at).filed === true, "an id is enough for a shared name");
  ok([{ latest: false }, { move: "mv-1" }, { kind: "waived" }].every((d) => U.reportedSigning(fa, rp, [te({}, d)], at) === null), "undone since, already in the rosters, or not a signing"); ok(U.reportedSigning(fa, rp, [te({ ts: Date.parse("2026-12-10T12:00:00Z") })], at) === null, "too old");
  ok(U.reportedSigning(fsq, rp, [te({}, { kind: "signed", list: "squad" }, [i("ATL")])], at) === null && U.reportedSigning(fsq, rp, [te({}, { kind: "signed", list: "active" }, [i("ATL")])], at), "his own practice squad again is no change; its active roster is");
  ok(U.reportedSigning(fa, { rostersAt: rp.rostersAt }, [te()], at) === null, "not compared with the rosters: not said"); ok(U.reportedSigning(Object.assign({}, fa, { team: "NYG", last: "left practice squad" }), rp, [te({}, { kind: "signed", list: "squad" })], at) === null, "he has left that practice squad since");
  ok(U.headlineFor("Big Sample", [te()]) === null, "a transaction is never found by name");
  const fp = Object.assign({}, rp, { rosterWeek: 17, season: 2026, moves: [], needs: {}, fit: { weights: { active: {} } }, players: [fa] }), fl = (t) => U.fitList(fp, t, "QB", "active", [te()], [], at)[0].down;
  eq([fl("NYG"), fl("DAL")], ["Already theirs, by the transaction list: Claimed QB Big Sample off waivers", "No longer available, by the transaction list: Claimed QB Big Sample off waivers"]);
  // a practice squad keeps a player within every other team's reach (finding of Jan. 2, 2027)
  const sq = te({}, { kind: "signed", list: "squad" }, [i("MIA")]), fq = Object.assign({}, fp, { fit: { weights: { active: {}, squad: {} } } }), g1 = [{ state: "pre", away: i("MIA"), home: i("DAL"), kickoff: "2027-01-03T18:00:00Z" }], fs = (t, to, games) => U.fitList(fq, t, "QB", to, [sq], games || [], at)[0];
  eq([fs("DAL", "active").down, fs("DAL", "squad").down, fs("MIA", "active").down].map((x) => x && x.slice(0, 20)), [null, "No longer available,", "Already theirs, by t"]); ok(/^On another team\u2019s practice squad, by the transaction list: /.test(fs("DAL", "active").reasons[0]));
  ok(/play his team next/.test(fs("DAL", "active", g1).down) && fs("NYG", "active", g1).down === null, "his new team's next opponent cannot sign him"); ok(U.fitList(fq, "DAL", "QB", "active", [te({}, { kind: "signed", list: "active" }, [i("MIA")])], [], at)[0].down, "a signing to a roster still takes him away");
  const fc = (team) => U.fitList(Object.assign({}, fq, { players: [Object.assign({}, fa, { conflict: { kind: "depth chart", team } })] }), "DAL", "QB", "active", [sq], [], at)[0].down; eq([fc("MIA"), /^Sources disagree/.test(fc("NYG"))], [null, true], "a depth chart naming his new team agrees with the signing");
  // his old team's depth chart says nothing once he has signed to another practice squad, and that old team can sign him too
  const old = Object.assign({}, fq, { players: [Object.assign({}, fsq, { depthRank: 1 })] }), fo = (t, evs, to) => U.fitList(old, t, "QB", to || "active", evs, [], at).map((x) => x.down);
  eq(fo("DAL", [sq]), [null]); eq(fo("ATL", [sq]), [null]); ok(/^No\. 1 on ATL's depth chart/.test(fo("DAL", [])[0])); eq([fo("ATL", []), fo("ATL", [te({}, { kind: "signed", list: "active" }, [i("MIA")])]), fo("ATL", [sq], "squad")], [[], [], []], "still its own, gone to a roster, or only for its practice squad");
  const wv = (p, evs, pool) => U.poolStatus(Object.assign({}, p, { last: "cut", newest: true, lastWeek: 17 }), pool || rp, [], at, evs).notes.some((n) => /waivers/.test(n.text));
  eq([wv(fa, [te()]), wv(fa, []), wv(fa), wv(fa, [te({}, { kind: "waived" })]), wv(fa, [te({}, { latest: false })]), wv(P({ name: "Big Sample", gsisId: "00-2" }), [te()]), wv(fa, [te()], { rostersAt: rp.rostersAt })], [false, true, true, true, true, true, true], "only his own claim or signing, still standing and compared with the rosters, ends the doubt about waivers");
  // "Cleared waivers": his own, by the team the rosters say let him go, for that very change, in the newest week
  const cw = (p, d, teams) => U.poolStatus(Object.assign({}, fa, { last: "cut", newest: true, lastWeek: 17, team: "MIN" }, p), rp, [], at, [te({}, Object.assign({ kind: "waived", move: "mv-1", cleared: "2026-12-31" }, d), teams || [i("MIN")])]).notes.map((n) => n.text.slice(0, 7)).join();
  eq([cw(), cw({ gsisId: "00-2" }), cw({ gsisId: null }), cw({}, {}, [i("DAL")]), cw({}, { move: undefined }), cw({}, { latest: false }), cw({}, { cleared: undefined })], ["Cleared"].concat(Array(6).fill("Moved i"))); eq(cw({ newest: false }), "", "not in the newest week: nothing is said of waivers");
  const crowd = Array.from({ length: 60 }, (_, k) => P({ name: "Arm " + k, active: 5 })), cp = Object.assign({}, fp, { players: crowd.concat(fa) }), th = (t, pos, d) => U.fitTheirs(cp, t, pos, [te({}, d)], at).map((x) => x.p.name);
  ok(U.fitList(cp, "NYG", "QB", "active", [te()], [], at).findIndex((x) => x.p === fa) >= 40, "the order puts him past its cut-off, so the team's own facts must name him");
  eq([th("NYG", "QB"), th("DAL", "QB"), th("NYG", "WR"), th("NYG", "QB", { kind: "waived" })], [["Big Sample"], [], [], []]);
  eq(U.filedMoves(rp, [te(), te({}, { move: "mv-1" }), te({ players: [{ name: "W", pos: "WR" }] }), te({}, { kind: "placed_ir" }), te({ source: "espn-transactions" }), te({ players: [] })], "QB", at).length, 1);
  const ne1 = (o) => U.normEvent(Object.assign({ id: "x", type: "transaction", ts: "2026-12-31T12:00:00Z", teams: ["NYG"], title: "t", data: { dateOnly: true } }, o)); ok(ne1().dateOnly === true && ne1({ data: {} }).dateOnly === false, "a transaction with a day only is shown as a day");
  ok(U.eventKnownAt({ origin: "feed", dateOnly: true, seen: 5, ts: 1 }) === 5 && U.eventKnownAt({ origin: "feed", dateOnly: true, seen: NaN, ts: 1 }) > 1, "a transaction is known from when the server first saw it, not a day later");
});

(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); console.log("ok   " + n); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + String((e && e.stack) || e).split("\n").slice(0, 14).join("\n  ")); } if (bad) { console.error(bad + " of " + tests.length + " transaction tests failed"); process.exit(1); } console.log("all " + tests.length + " transaction tests passed"); })();
