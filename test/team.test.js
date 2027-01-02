// Picks in a link, playoff forecasts in the saved files, the season's report card, and the full team page (NU-032,
// DEC-070 to DEC-072). Engine and module code come from their source files: the built page may be older.
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
const engine = read("../src/template.html").match(/<script id="engine">([\s\S]*?)<\/script>/)[1], SNAP = require("../scripts/snapshot.js");
const load = (D) => new Function(engine.replace("/*DATA*/", () => JSON.stringify(D)) + ";return{D,TM,NT,BT,GAMES,FIELD,simulate,bracketOf,postWinner,pairKey,matchProb,certain,packPicks,unpackPicks,reportCard,blendProb}")();
const past = JSON.parse(read("fixtures/playoffs.json")), Y = past[2025], tests = [], test = (n, f) => tests.push([n, f]);
// a season with two weeks left: every team plays once a week
const pairs = (w, k) => Array.from({ length: 16 }, (_, i) => [`2025_${w}_G${i}`, w, i, 16 + ((i + k) % 16), 0, "Sun", 0.5, 44]);
const open = load({ ...Y, post: [], games: pairs(17, 0).concat(pairs(18, 5)) }), over = load(Y), before = load({ ...Y, post: Y.post.map((g) => [...g.slice(0, 6), null, null, g[8]]).filter((g) => g[1] === 1) });
const id = (E, a) => E.TM.findIndex((t) => t.a === a);

test("picks read back from a link are the picks that were shared", () => {
  const picks = open.GAMES.map((g, i) => i % 3), x = { focus: 5, mode: 1, picks, bracket: {} }; x.bracket[open.pairKey(3, 7)] = 7;
  const t = open.packPicks(x), o = open.unpackPicks(t); assert.ok(/^[\w*.-]+$/.test(t), "needs no escaping in an address: " + t);
  assert.deepStrictEqual([o.focus, o.mode, o.picks, o.bracket], [5, 1, picks, x.bracket]); assert.strictEqual(o.n, picks.filter(Boolean).length + 1); assert.strictEqual(o.over + o.odd + o.oldBracket, 0);
  const all = open.packPicks({ ...x, picks: open.GAMES.map(() => 2) }); assert.ok(all.length < 400);
});
test("a pick for a game already played, or one that never was, is counted and not applied", () => {
  const a = open.TM[0].a, o = open.unpackPicks(`1*${a}*2*3-${a}*17-${a}-XYZ*40-${a}`); assert.deepStrictEqual([o.n, o.over, o.odd], [1, 1, 2]);
  const both = open.unpackPicks(`1*${a}*2*17-${a}-${open.TM[16].a}`); assert.strictEqual(both.n, 1, "one game has one winner");
});
test("a link that is not ours, or was tampered with, changes nothing and breaks nothing", () => {
  for (const t of [null, undefined, 7, "", "2*NYG*2", "1*NYG*9", "1*ZZZ*2", "1*NYG*2*<script>", "1*NYG*2*17-NYG x", "1*NYG*2*" + "17-NYG*".repeat(400)]) assert.strictEqual(open.unpackPicks(t), null, String(t));
  const o = open.unpackPicks("1*NYG*2*17-constructor-toString*p-constructor.toString-valueOf.NYG-NYG.NYG-NYG*17*-*..*--"); assert.strictEqual(o.n, 0); assert.deepStrictEqual(Object.keys(o.bracket), []); assert.ok(o.picks.every((p) => p === 0));
});
test("a bracket shared before the field was known is not laid over the real one", () => {
  const t = open.packPicks({ focus: 0, mode: 2, picks: open.GAMES.map(() => 0), bracket: { [open.pairKey(3, 7)]: 3 } }), o = before.unpackPicks(t); assert.strictEqual(o.oldBracket, 1); assert.deepStrictEqual(o.bracket, {});
});
test("playoff games are forecast in the saved file once their teams are known, and never after the score", () => {
  const p = SNAP.postForecasts(before), wild = before.D.post; assert.strictEqual(p.length, 6); p.forEach((x) => { const g = wild.find((y) => y[0] === x.id); assert.ok(x.p > 0 && x.p < 1); assert.strictEqual(x.p, before.matchProb(g[3], g[2], false)); });
  assert.deepStrictEqual(SNAP.postForecasts(over), [], "all played"); assert.deepStrictEqual(SNAP.postForecasts(open), [], "season not over"); assert.deepStrictEqual(SNAP.postForecasts({ D: {} }), [], "a page made before the bracket");
});

const S = (E, po, more = {}) => ({ v: 1, teams: E.TM.map((t) => t.a), saved: [{ date: "2025-11-20", week: 12, po, dv: po.map((v) => v / 2), sb: po.map((v) => v / 10) }], ...more });
test("the report card knows who got in, who won a division and who won it all", () => {
  for (const y in past) { const E = load(past[y]), r = E.reportCard(S(E, E.TM.map(() => 14 / 32))); assert.ok(r.done && r.doneSB, y);
    const sum = (a) => a.reduce((x, v) => x + v, 0), sb = past[y].post.find((g) => g[1] === 4); assert.deepStrictEqual([sum(r.po), sum(r.dv), sum(r.sb)], [14, 8, 1]); assert.strictEqual(r.champ, sb[7] > sb[6] ? sb[3] : sb[2]);
    for (const g of past[y].post) assert.ok(r.po[g[2]] === 1 && r.po[g[3]] === 1); assert.ok(Math.abs(r.saved[0].bpo - r.plain.po) < 1e-9, "the same chance for all is the yardstick itself"); }
});
test("a perfect forecast scores 0, its opposite 1, and the groups count every team once", () => {
  const y = over.reportCard(S(over, over.TM.map(() => 0))).po, good = over.reportCard(S(over, y)), bad = over.reportCard(S(over, y.map((v) => 1 - v))); assert.strictEqual(good.saved[0].bpo, 0); assert.strictEqual(bad.saved[0].bpo, 1);
  assert.strictEqual(good.groups.reduce((a, g) => a + g.n, 0), 32); assert.strictEqual(good.groups.reduce((a, g) => a + g.made, 0), 14); assert.strictEqual(bad.miss[0].gap, 1);
});
test("while anything is open the card gives no score, and only certain fates", () => {
  const r = open.reportCard(S(open, open.TM.map(() => 0.4))); assert.strictEqual(r.done, false); assert.strictEqual(r.saved[0].bpo, undefined); assert.ok(r.po.some((v) => v === null));
  const b = before.reportCard(S(before, before.TM.map(() => 0.4))); assert.ok(b.done && !b.doneSB); assert.strictEqual(b.sb.filter((v) => v === null).length, 14, "fourteen can still win it");
});
test("what the tiebreakers have settled counts as settled (DEC-069)", () => {
  const D = { ...open.D, clinch: { games: 1, teams: open.TM.map((_, t) => (t === 0 ? [1, -1, -1] : t === 1 ? [-1, -1, -1] : t === 2 ? [1, 1, 0] : [0, 0, 0])) } }, r = load(D).reportCard(S(open, open.TM.map(() => 0.4)));
  assert.deepStrictEqual([0, 1, 2].map((t) => [r.po[t], r.dv[t]]), [[1, 0], [0, 0], [1, 1]]);
});
test("saved chances in another team order are matched by team; a damaged card shows nothing", () => {
  const po = over.TM.map((t, i) => i / 32), a = over.reportCard(S(over, po)), s = S(over, po.slice().reverse()); s.teams.reverse(); s.saved[0].dv.reverse(); s.saved[0].sb.reverse(); assert.deepStrictEqual(over.reportCard(s).saved[0].po, a.saved[0].po);
  for (const x of [null, {}, { v: 2 }, { v: 1, saved: [] }, { ...S(over, po), teams: over.TM.map(() => "NYG") }]) assert.strictEqual(over.reportCard(x), null);
});

// ---- the team page's own working-out (src/universe/26-team.js) ----
const names = JSON.parse(read("../shared/teams.json")).teams || JSON.parse(read("../shared/teams.json"));
function page(E, more = {}) {
  const NFLU = {}, D = { ...E.D, ...more }, T = E.TM.map((t) => ({ a: t.a, nick: "N" + t.a, name: "The " + t.a })), recordOf = (i) => { const r = { w: 0, l: 0, t: 0 }; (D.played || []).forEach((g) => { if (g[0] !== i && g[1] !== i) return; const d = (g[1] === i ? 1 : -1) * (g[3] - g[2]); r[d > 0 ? "w" : d < 0 ? "l" : "t"]++; }); return r; };
  new Function("NFLU", "D", "TEAMS", "TM", "BT", "GAMES", "FIELD", "postWinner", "matchProb", "modeProb", "recordOf", "num", "statTeam", "statText", "pastId", "neutralGame", read("../src/universe/26-team.js"))(NFLU, D, T, E.TM, E.BT, E.GAMES, E.FIELD, E.postWinner, E.matchProb, () => 0.7, recordOf,
    (v) => (typeof v === "number" && isFinite(v) ? v : null), (c) => (c === "LA" ? "LAR" : c), (v) => String(v), (w, a, h) => (w ? [w, a, h].join("-") : null), () => false); return NFLU;
}
test("there are 32 teams in the shared file the page is drawn from", () => assert.strictEqual(names.length, 32));
test("a move between two teams reads from each team's own side", () => {
  const codes = [["trade", "Traded"], ["add", "Claimed off waivers"], ["cut", "Waived"], ["add", "Signed as an unrestricted free agent"], ["reserve", "Placed on injured reserve"]], P = page(open), a = open.TM[1].a, b = open.TM[0].a;
  const m = { v: 1, codes, rows: [["2026-10-05", 0, 1, 1, "C"], ["2026-10-04", 0, 1, 0, "T"], ["2026-10-03", 0, null, 2, "W"], ["2026-10-02", 0, null, 4, "I"], ["2026-03-15", 0, 1, 3, "F"]] };
  assert.deepStrictEqual(P.teamMoves(m, 0, "all").map((x) => x.text), ["Claimed off waivers from the N" + a, "Came in a trade from the N" + a, "Waived", "Placed on injured reserve", "Signed as an unrestricted free agent, from the N" + a]);
  assert.deepStrictEqual(P.teamMoves(m, 1, "all").map((x) => [x.group, x.text]), [["cut", "Claimed off waivers by the N" + b], ["trade", "Traded to the N" + b], ["other", "Left for the N" + b + " (signed as an unrestricted free agent)"]]);
  assert.deepStrictEqual(P.teamMoves(m, 0, "reserve").map((x) => x.name), ["I"]); assert.deepStrictEqual(P.teamMoves(m, 5, "all"), []); for (const x of [null, {}, { v: 2, rows: [] }]) assert.deepStrictEqual(P.teamMoves(x, 0), []);
});
test("the schedule is in week order with the bye, and a live final replaces a chance", () => {
  const played = []; for (let w = 1; w <= 16; w++) if (w !== 9) played.push(w % 2 ? [0, 20, 10, 20, w] : [20, 0, 10, 20, w]);
  const P = page(open, { played }), s = P.teamSchedule(0, []); assert.deepStrictEqual(s.map((r) => r.week), Array.from({ length: 18 }, (_, i) => i + 1)); assert.ok(s[8].bye);
  assert.deepStrictEqual([s[0].result, s[1].result, s[0].home], ["L 10–20", "W 20–10", false]); assert.deepStrictEqual([s[0].key, s[1].key], ["1-0-20", "2-20-0"], "a result opens that game, visitors first"); assert.ok(Math.abs(s[16].p - 0.3) < 1e-9, "the visitor's chance");
  const f = P.teamSchedule(0, [{ gi: 0, state: "post", awayScore: 24, homeScore: 24 }, { gi: 16, state: "in", awayScore: 3, homeScore: 0 }]); assert.deepStrictEqual([f[16].result, f[16].p, f[16].feed, f[17].result], ["T 24–24", null, true, null]);
  const old = page(open, { played: played.map((g) => g.slice(0, 4)) }).teamSchedule(0, []); assert.ok(!old.some((r) => r.bye) && old.length === 17, "an older page's rows carry no week, so no bye is claimed");
});
test("playoff games join the schedule only when the league's field is set", () => {
  const sb = Y.post.find((g) => g[1] === 4), i = sb[7] > sb[6] ? sb[3] : sb[2], s = page(over).teamSchedule(i, []).filter((r) => r.week > 18); assert.ok(s.length >= 3 && s.every((r) => /^W /.test(r.result))); assert.ok(s[s.length - 1].neutral);
  const g = before.D.post[0], n = page(before).teamSchedule(g[2], []).filter((r) => r.week > 18); assert.strictEqual(n.length, 1); assert.ok(n[0].p > 0 && n[0].p < 1 && n[0].result === null); assert.ok(!page(open).teamSchedule(0, []).some((r) => r.week > 18));
});
test("a division has its four teams, best record first", () => { const P = page(over), d = P.divisionRows(0, null, null); assert.strictEqual(d.length, 4); assert.ok(d.every((x, k) => !k || d[k - 1].pct >= x.pct)); assert.strictEqual(d[0].po, null); });
test("team statistics are ranked with 1 as the best, and a missing value has no row", () => {
  const defs = { team: [{ id: "pf", label: "Points for", good: 1, unit: "n" }, { id: "pa", label: "Points against", good: -1, unit: "n" }, { id: "tomargin", label: "Turnovers", good: 1, unit: "n" }] }, E = load({ ...Y, post: [] });
  const stats = { defs, tables: { team: { cols: ["id", "pf", "pa", "tomargin"], rows: [["LA", 300, 250, null], ["NYG", 320, 200, 3], ["DAL", 300, 300, 1]] } } }, P = page(E), r = (a) => P.teamStatRows(stats, id(E, a)).map((x) => [x.label, x.rank]);
  assert.deepStrictEqual(r("LAR"), [["Points for", 2], ["Points against", 2]]); assert.deepStrictEqual(r("NYG"), [["Points for", 1], ["Points against", 1], ["Turnovers", 1]]); assert.deepStrictEqual(r("SEA"), []); assert.deepStrictEqual(P.teamStatRows(null, 0), []);
});
let bad = 0; for (const [n, f] of tests) { try { f(); console.log("ok   " + n); } catch (e) { bad++; console.error("FAIL " + n + "\n     " + (e.stack || e).split("\n").slice(0, 6).join("\n     ")); } }
console.log(bad ? bad + " failed" : "ok: " + tests.length + " team page, link and report card tests pass"); process.exit(bad ? 1 : 0);
