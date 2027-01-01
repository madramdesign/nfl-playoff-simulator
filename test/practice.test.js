// The practice report through the week (N5, DEC-062): which day a file speaks about, and that no day is made up.
"use strict";
const assert = require("assert"), path = require("path"), P = require("../lib/practice.js"), HI = require("../lib/history.js");
// the page's own view, from its source file (the built page may be older)
const U = {}; new Function("NFLU", "hasOwn", require("fs").readFileSync(path.join(__dirname, "../src/universe/19-practice.js"), "utf8"))(U, (o, k) => Object.prototype.hasOwnProperty.call(o, k));
const tests = [], test = (n, f) => tests.push([n, f]), I = "nflverse-injuries", R = "nflverse-rosters", G = "nflverse-games";
const obs = (entity, field, value, src, seen, week) => ({ entity, field, ...(week ? { week } : {}), value, src, seen });
const day = (d, h) => `2026-12-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:01:00.000Z`;
const run = (fileDated, lines, more = {}) => ({ manifest: { method: "fetch", sources: [{ id: I, result: "changed", good: fileDated, fileDated }], ...more }, lines });
const who = (id, team, seen, name = "Player " + id) => [obs("player:" + id, "name", name, R, seen), obs("player:" + id, "position", "WR", R, seen), obs("player:" + id, "roster.team", team, R, seen)];
const prac = (id, v, seen, week = 15) => obs("player:" + id, "injury.practice", v, I, seen, week);
const kick = (gid, value) => obs("game:" + gid, "kickoff", value, G, day(1, 12));
const KICKS = [kick("2026_14_NYG_DAL", "2026-12-13T18:00:00.000Z"), kick("2026_15_NYG_PHI", "2026-12-20T18:00:00.000Z"), kick("2026_16_NYG_WAS", "2026-12-27T18:00:00.000Z")];
// Wednesday is Dec. 16: its practices are in the files of Dec. 17, 2 a.m. (07:01 UTC) and noon (17:01 UTC)
const week = [run(day(16, 17), KICKS.concat(who(1, "NYG", day(16, 17)), who(2, "NYG", day(16, 17)))), run(day(17, 7), [prac(1, "DNP", day(17, 7))]), run(day(17, 17), [prac(1, "Limited", day(17, 17)), prac(2, "Full", day(17, 17))]),
  run(day(18, 7), [prac(1, "Full", day(18, 7)), prac(2, null, day(18, 7))])];
const nyg = (log, w = 15) => P.practice(log).weeks.find((x) => x.w === w).teams.NYG;

test("a file speaks about the day before until 2 p.m. Eastern, in winter and summer time", () => {
  assert.deepStrictEqual(["2026-12-17T07:01:00Z", "2026-12-17T17:01:00Z", "2026-12-17T18:59:00Z", "2026-12-17T19:01:00Z", "2026-10-15T17:59:00Z", "2026-10-15T18:01:00Z", "2027-01-01T07:01:06Z"].map(P.practiceDay),
    ["2026-12-16", "2026-12-16", "2026-12-16", "2026-12-17", "2026-10-14", "2026-10-15", "2026-12-31"]);
});
test("one column a day, the last file of the day deciding; a player not in a file gets a dash", () => {
  const t = nyg(week); assert.deepStrictEqual(t.days, ["2026-12-16", "2026-12-17"]); assert.strictEqual(t.game, "2026-12-20");
  assert.deepStrictEqual(t.p, [["Player 1", "WR", null, null, "F", "LF"]], "a player taken off the list is no longer shown");
});
test("a day without a new file is no column, and the same file read again is not a second day", () => {
  const again = week.concat([run(day(18, 7), [], { sources: [{ id: I, result: "unchanged", good: day(19, 20), fileDated: day(18, 7) }] })]); assert.deepStrictEqual(nyg(again).days, nyg(week).days);
  const gap = [week[0], week[1], run(day(19, 7), [prac(1, "DNP", day(19, 7))])]; assert.deepStrictEqual(nyg(gap).days, ["2026-12-16", "2026-12-18"]);
});
test("nothing from the game's day or later, and nothing from the week before, is called a practice day", () => {
  const late = week.concat([run(day(21, 7), [prac(1, "DNP", day(21, 7))])]), t = nyg(late); assert.ok(!t.days.includes("2026-12-20")); assert.strictEqual(t.p[0][5], "LF"); assert.strictEqual(t.p[0][4], "D", "the last listing still shows a later change");
  const early = [run(day(10, 7), KICKS.concat(who(1, "NYG", day(10, 7)), [prac(1, "Full", day(10, 7), 14)]))].concat(week); assert.ok(!nyg(early).days.includes("2026-12-09")); assert.deepStrictEqual(nyg(early, 14).days, ["2026-12-09"]);
});
test("old snapshots, failed fetches and short files give no day", () => {
  const no = (m) => { const l = week.concat([run(day(19, 7), [prac(1, "DNP", day(19, 7))], m)]); return nyg(l).days.includes("2026-12-18"); };
  assert.ok(no({})); assert.ok(!no({ method: "backfill" })); assert.ok(!no({ held: [I + " injury.practice 15: 30 of 40 gone"] })); assert.ok(!no({ sources: [{ id: I, result: "failed", good: day(18, 7) }] })); assert.ok(!no({ sources: [] }));
});
test("a player traded later stays with the team he was on that week", () => {
  assert.strictEqual(nyg(week.concat([run(day(28, 7), [obs("player:1", "roster.team", "DAL", R, day(28, 7))])])).p.length, 1);
});
test("no column for a day without a report: the day before a Sunday game, a bye week, or a day nobody was listed", () => {
  const sat = week.concat([run(day(20, 7), [prac(1, "DNP", day(20, 7))])]); assert.deepStrictEqual(nyg(sat).days, ["2026-12-16", "2026-12-17"]);
  const runs = []; for (let d = 14; d <= 27; d++) runs.push(run(day(d, 7), d === 14 ? [kick("2026_14_NYG_DAL", "2026-12-13T18:00:00.000Z"), kick("2026_16_NYG_WAS", "2026-12-27T18:00:00.000Z"), ...who(1, "NYG", day(d, 7)), prac(1, "DNP", day(d, 7), 16)] : []));
  assert.deepStrictEqual(nyg(runs, 16).days, ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
  const thu = [run(day(17, 7), [kick("2026_15_NYG_PHI", "2026-12-18T01:15:00.000Z"), ...who(1, "NYG", day(17, 7)), prac(1, "DNP", day(17, 7))])]; assert.deepStrictEqual(nyg(thu).days, ["2026-12-16"], "a Thursday game's last report comes the day before");
});
test("a player who changed teams after his team's Thursday game stays there; one who came before the game does not", () => {
  const K = [kick("2026_15_BAL_CIN", "2026-12-18T01:15:00.000Z"), kick("2026_15_HOU_IND", "2026-12-20T18:00:00.000Z")], go = (d) => P.practice([run(day(15, 7), K.concat(who(1, "BAL", day(15, 7)), [prac(1, "Full", day(15, 7))])), run(day(d, 17), [obs("player:1", "roster.team", "HOU", R, day(d, 17))])]).weeks[0].teams;
  assert.deepStrictEqual(Object.keys(go(19)), ["BAL"]); assert.deepStrictEqual(Object.keys(go(16)), ["HOU"]);
});
test("a game status without a practice line is listed; a player without a team is counted", () => {
  const s = day(17, 7), r = P.practice([run(s, KICKS.concat(who(1, "NYG", s), [obs("player:1", "injury.status", "Questionable", I, s, 15), prac(9, "Full", s)]))]).weeks[0];
  assert.deepStrictEqual(r.teams.NYG.p.map((p) => [p[3], p[4]]), [["Questionable", "-"]]); assert.strictEqual(r.noTeam, 1);
});
test("a new season without practice lines gives nothing, not an error", () => assert.strictEqual(P.practice([run(day(1, 7), KICKS)]), null));
test("a team not yet listed in the newest week opens on its last one", () => {
  const rep = { v: 1, weeks: [{ w: 15, teams: { NYG: { game: null, days: [], p: [["A", "WR", null, null, "F", ""]] } } }, { w: 16, teams: {} }] }; assert.strictEqual(U.practiceView(rep, "NYG").week, 15); assert.strictEqual(U.practiceView(rep, "NYG", 16).rows.length, 0); assert.strictEqual(U.practiceView(rep, "DAL").week, 16);
});
test("the worst news first; only the newest weeks are kept; an empty record gives nothing", () => {
  const s = day(17, 7), l = [run(s, KICKS.concat(...[1, 2, 3, 4].map((k) => who(k, "NYG", s)), [prac(1, "Full", s), prac(2, "DNP", s), prac(3, "Limited", s), prac(4, "Full", s), obs("player:4", "injury.status", "Out", I, s, 15)]))];
  assert.deepStrictEqual(nyg(l).p.map((p) => p[0]), ["Player 4", "Player 2", "Player 3", "Player 1"]);
  const many = [run(s, KICKS.concat(who(1, "NYG", s), [12, 13, 14, 15].map((w) => prac(1, "Full", s, w))))]; assert.deepStrictEqual(P.practice(many).weeks.map((w) => w.w), [13, 14, 15]);
  assert.strictEqual(P.practice([]), null);
});
test("the real record: every listed player has a team, and each day agrees with the last listing", () => {
  const r = P.load(path.join(__dirname, "../data/fabric/log"), 2026); assert.ok(r && r.weeks.length && r.weeks.every((w) => w.noTeam <= 5), "no more than a few without a team or name");
  for (const w of r.weeks) for (const [t, x] of Object.entries(w.teams)) for (const p of x.p) assert.ok(p[5].length === x.days.length && /^[DLF-]*$/.test(p[5]) && /^[DLF-]$/.test(p[4]), t + " " + p[0]);
  assert.ok(JSON.stringify(r).length < 120000, "under the build's limit");
});
test("the page's view: weekday names, the direction of change, and unknown weeks and teams", () => {
  const rep = P.practice(week), v = U.practiceView(rep, "NYG"); assert.deepStrictEqual(v.days.map((d) => d.label), ["Wed", "Thu"]); assert.strictEqual(v.rows[0].trend, "up");
  assert.deepStrictEqual(U.practiceView(rep, "DAL").rows, []); assert.deepStrictEqual(U.practiceView(rep, "constructor").rows, []); assert.deepStrictEqual(U.practiceView(rep, "NYG", 3).rows, []); assert.strictEqual(U.practiceView(null, "NYG"), null); assert.strictEqual(U.practiceView({ v: 2 }, "NYG"), null);
});
let bad = 0; for (const [n, f] of tests) try { f(); console.log("ok   " + n); } catch (e) { bad++; console.log("FAIL " + n + "\n     " + e.message); }
console.log(bad ? bad + " of " + tests.length + " practice tests failed" : "ok: " + tests.length + " practice tests pass"); process.exit(bad ? 1 : 0);
