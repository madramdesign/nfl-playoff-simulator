// Fits and tests the free-agent fit score (F60, DEC-039), and writes the history it needs. Run by hand once a year, or
// after changing src/universe/21-fit.js:
//   node scripts/pool-fit.js --dir <folder>   the folder holds nflverse files: games.csv, r<YEAR>.csv (season rosters,
//   2016 on), w<YEAR>.csv (weekly rosters), i<YEAR>.csv (injury reports) and s<YEAR>.csv (player season totals), for the fit seasons and the test season
// Fit: 2024 and 2025. Test: 2026, never used in fitting. Each in-season signing is one choice: the team took this player
// out of everyone at the position nobody had on an active roster the week before. Only facts known by then are used.
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), F = require(path.join(root, "src/universe/21-fit.js")), { parseCsv, num } = require(path.join(root, "lib/fabric/util.js")), { teamAbbr } = require(path.join(root, "lib/fabric/entities.js"));
const POOL = require(path.join(root, "lib/fabric/pool.js")), POS = POOL.POSITIONS;
// It also fits the other direction (DEC-040): which of the 32 teams signed the player, by his ties and the team's needs
// after the roster week and injury report before the signing.
const INFO = Object.fromEntries(require(path.join(root, "shared/teams.json")).teams.map((t) => [t.a, t]));
const FIT = [2024, 2025], TEST = 2026, FIRST = 2016;
const PLACE = (s) => (/^(ACT|INA|EXE)$/.test(s) ? "active" : s === "DEV" ? "squad" : /^(RES|PUP|RSN|SUS|NWT)$/.test(s) ? "reserve" : s === "RET" ? "retired" : "out");

function load(dir) {
  const read = (f) => parseCsv(fs.readFileSync(path.join(dir, f), "utf8")), rosters = {}, coaches = {}, coachOf = {};
  for (let y = FIRST; y < TEST; y++) for (const r of read("r" + y + ".csv")) { const t = teamAbbr(r.team); if (r.gsis_id && t) (rosters[r.gsis_id] = rosters[r.gsis_id] || []).push([t, y, r.position, r.full_name, r.status]); }
  for (const g of read("games.csv")) { const y = +g.season; if (y < FIRST || y > TEST) continue;
    for (const s of ["away", "home"]) { const t = teamAbbr(g[s + "_team"]), c = g[s + "_coach"]; if (!t || !c) continue; (coaches[c] = coaches[c] || {})[t + y] = [t, y]; if (g.game_type === "REG") coachOf[t + y + "w" + g.week] = c; } }
  return { read, rosters, coaches, coachOf };
}
// Every signing of one season as {week, team, pos, to, cands: [features...], pick: index or -1}
function events(db, y) {
  const by = {}, maxW = 18, teamHead = {};
  for (const r of db.read("w" + y + ".csv")) { const t = teamAbbr(r.team), w = +r.week; if (!t || !r.gsis_id || !POS.includes(r.position) || !(w >= 1 && w <= maxW) || r.game_type !== "REG") continue;
    const p = (by[r.gsis_id] = by[r.gsis_id] || { pos: r.position, l: {} }), place = PLACE(r.status), was = p.l[w]; if (!was || (was[1] === "out" && place !== "out")) p.l[w] = [t, place]; }
  const games = {}; for (const k of [y - 1, y - 2]) for (const r of db.read("s" + k + ".csv")) if (r.season_type === "REG") games[r.player_id] = (games[r.player_id] || 0) + (num(r.games) || 0);
  const pastOf = (id) => (db.rosters[id] || []).filter((x) => x[1] < y);
  for (const [id, h] of Object.entries(db.rosters)) if (!by[id]) { const last = h.filter((x) => x[1] < y).pop(); if (last && last[1] >= y - (last[2] === "QB" ? 2 : 1) && last[4] !== "RET" && POS.includes(last[2])) by[id] = { pos: last[2], l: {} }; }
  for (const [k, c] of Object.entries(db.coachOf)) { const m = /^([A-Z]+)(\d{4})w(\d+)$/.exec(k); if (+m[2] === y) (teamHead[m[1]] = teamHead[m[1]] || []).push([+m[3], c]); }
  const headAt = (t, w) => { const l = (teamHead[t] || []).sort((a, b) => a[0] - b[0]); return ((l.filter((x) => x[0] <= w).pop() || l[0]) || [])[1]; };
  const stints = (c) => { const o = []; for (const [t, s] of Object.values(db.coaches[c] || {})) if (s < y) o.push([t, s, s]); return o; };
  const ids = Object.keys(by), P = {};
  for (const id of ids) { const h = pastOf(id); P[id] = { spans: h.map((x) => [x[0], x[1], x[1]]), games: games[id] || 0, ks: Object.keys(by[id].l).map(Number).sort((a, b) => a - b) }; }
  const stateAt = (id, w) => { const ks = P[id].ks; let k = null; for (const x of ks) if (x <= w) k = x; if (k == null) return ks.length ? null : { group: "unsigned" };
    const s = by[id].l[k]; if (s[1] === "retired") return null; if (k === w || (w - k === 1 && !ks.includes(w))) { if (s[1] === "squad") return { group: "practice", team: s[0] }; if (s[1] !== "out") return null; } return { group: "free" }; };
  const seen = new Set(), out = [];
  for (const id of ids) for (const w of P[id].ks) {
    if (w < 2) continue; const [t, place] = by[id].l[w]; if (place !== "active" && place !== "squad") continue;
    const st = stateAt(id, w - 1), before = P[id].ks.filter((x) => x < w), was = before.length ? by[id].l[before[before.length - 1]] : null;
    if (was && was[1] !== "out" && was[0] === t) continue;                        // stayed with his team (a bye in between included)
    if (was && (was[1] === "active" || was[1] === "reserve")) continue;           // a trade or waiver claim straight from a roster
    const key = id + w; if (seen.has(key)) continue; seen.add(key);
    const cands = [], who = []; let pick = -1;
    for (const c of ids) { if (by[c].pos !== by[id].pos) continue; const s = stateAt(c, w - 1); if (!s || (s.group === "practice" && s.team === t)) continue;
      const ks = P[c].ks.filter((x) => x < w), pt = P[c].spans, hc = headAt(t, w);
      if (c === id) pick = cands.length;
      cands.push(F.fitFeatures({ group: s.group, exThis: ks.some((x) => by[c].l[x][0] === t), exPast: pt.some((x) => x[0] === t && x[1] >= y - 3), coach: F.sharedSeasons(pt, stints(hc), t).length > 0,
        weeks: ks.filter((x) => by[c].l[x][1] === "active").length, games: P[c].games })); who.push(c); }
    out.push({ y, week: w, team: t, pos: by[id].pos, to: place, cands, pick, who });
  }
  return out;
}
// The same signings as a choice among teams: [{g: practice|free, to, cands: [features per team], pick}]
function teamEvents(db, y, evs) {
  const L = POOL.weekListings(db.read("w" + y + ".csv").filter((r) => r.game_type === "REG")), inj = {}, cache = {}, stints = {}, heads = {}, out = [];
  for (const r of db.read("i" + y + ".csv")) { const p = L.by[r.gsis_id], a = teamAbbr(r.team); if (p && a && /^(Out|Doubtful)$/.test(r.report_status)) (inj[r.week] = inj[r.week] || []).push([a, p.pos, p.name]); }
  for (const [k, c] of Object.entries(db.coachOf)) { const m = /^([A-Z]+)(\d{4})w(\d+)$/.exec(k); if (+m[2] === y) (heads[m[1]] = heads[m[1]] || []).push([+m[3], c]); }
  const headAt = (t, w) => { const l = (heads[t] || []).sort((a, b) => a[0] - b[0]); return ((l.filter((x) => x[0] <= w).pop() || l[0]) || [])[1]; };
  const stintsOf = (c) => (stints[c] = stints[c] || Object.values(db.coaches[c] || {}).filter((x) => x[1] < y).map(([t, s]) => [t, s, s]));
  const tableAt = (w, pos) => { if (!cache[w]) { cache[w] = { n: POOL.teamNeeds(L, w) }; for (const [a, q, name] of inj[w] || []) if (cache[w].n[a]) { const o = (cache[w].n[a][q] = cache[w].n[a][q] || { active: 0, squad: 0 }); (o.out = o.out || []).push(name); } }
    return (cache[w][pos] = cache[w][pos] || F.needTable(cache[w].n, pos)); };
  const gm = {}; for (const k of [y - 1, y - 2]) for (const r of db.read("s" + k + ".csv")) if (r.season_type === "REG") gm[r.player_id] = (gm[r.player_id] || 0) + (num(r.games) || 0);
  // the playoff race before week w: finished games of earlier weeks only
  const games = db.read("games.csv").filter((g) => +g.season === y && g.game_type === "REG"), races = {};
  const raceAt = (w) => { if (races[w]) return races[w]; const r = {};
    for (const g of games) for (const [s, o] of [["away", "home"], ["home", "away"]]) { const t = teamAbbr(g[s + "_team"]), q = (r[t] = r[t] || { w: 0, l: 0, t: 0, left: 0 }), a = num(g[s + "_score"]), b = num(g[o + "_score"]); if (+g.week >= w || a == null || b == null) q.left++; else q[a > b ? "w" : a < b ? "l" : "t"]++; }
    races[w] = F.raceTable(r, INFO); if (Object.keys(races[w]).length !== 32) throw new Error("playoff race: not every team is known"); return races[w]; };
  for (const e of evs) {
    if (e.pick < 0) continue;
    const id = e.who[e.pick], w = e.week - 1, l = L.by[id] ? L.by[id].l : {}, ks = Object.keys(l).map(Number).filter((x) => x <= w), pt = (db.rosters[id] || []).filter((x) => x[1] < y).map((x) => [x[0], x[1], x[1]]);
    const g = e.cands[e.pick].squad ? "practice" : "free", own = g === "practice" ? l[Math.max(...ks)][0] : null, need = tableAt(w, e.pos), ts = Object.keys(need).filter((t) => t !== own);
    const pick = ts.indexOf(e.team); if (pick < 0) continue;
    // how long he has been on no team, and whether he is established: only for players no team has now
    const on = ks.filter((x) => l[x][1] === "active" || l[x][1] === "squad"), gap = g === "free" && on.length ? e.week - Math.max(...on) : 0, vet = g === "free" && F.isVet(ks.filter((x) => l[x][1] === "active").length, gm[id] || 0);
    const old = ts.map((t) => ks.some((x) => l[x][0] === t) || pt.some((x) => x[0] === t));
    out.push({ g, to: e.to, pos: e.pos, pick, vet, old, cands: ts.map((t) => F.teamFeatures({ behind: F.raceBehind(raceAt(e.week)[t], e.week, vet), vet, gap, exThis: ks.some((x) => l[x][0] === t), exPast: pt.some((x) => x[0] === t && x[1] >= y - 3), coach: F.sharedSeasons(pt, stintsOf(headAt(t, e.week)), t).length > 0 }, need[t])) });
  }
  return out;
}
// Conditional logit by gradient ascent with a small ridge penalty.
function fit(ev, keys = F.FIT_KEYS, step = 2) {
  const w = {}; keys.forEach((k) => (w[k] = 0)); const n = ev.length, score = (f) => keys.reduce((s, k) => s + w[k] * f[k], 0);
  for (let it = 0; it < 400; it++) {
    const g = {}; keys.forEach((k) => (g[k] = -0.002 * w[k]));
    for (const e of ev) { const s = e.cands.map((f) => Math.exp(score(f))), z = s.reduce((a, b) => a + b, 0);
      for (const k of keys) { let m = 0; e.cands.forEach((f, i) => { if (f[k]) m += f[k] * s[i]; }); g[k] += (e.cands[e.pick][k] - m / z) / n; } }
    keys.forEach((k) => (w[k] += step * g[k]));
  }
  return w;
}
// Where the player actually signed stood in the order (ties share their average place).
function judge(ev, w, score = F.fitScore) {
  let t3 = 0, r3 = 0, t1 = 0, t5 = 0, t10 = 0, r5 = 0, r10 = 0, r1 = 0, pct = 0;
  for (const e of ev) { const s = e.cands.map((f) => score(f, w)), me = s[e.pick], above = s.filter((x) => x > me + 1e-9).length, tie = s.filter((x) => Math.abs(x - me) <= 1e-9).length, N = s.length;
    const within = (k) => Math.max(0, Math.min(1, (k - above) / tie)); t1 += within(1); t3 += within(3); r3 += Math.min(1, 3 / N); t5 += within(5); t10 += within(10); r1 += Math.min(1, 1 / N); r5 += Math.min(1, 5 / N); r10 += Math.min(1, 10 / N); pct += (above + (tie - 1) / 2) / Math.max(1, N - 1); }
  const n = ev.length, q = (x) => Math.round(1000 * x / n) / 1000; return { n, top1: q(t1), top3: q(t3), chance3: q(r3), top5: q(t5), top10: q(t10), chance1: q(r1), chance5: q(r5), chance10: q(r10), meanRank: q(pct) };
}
module.exports = { load, events, teamEvents, fit, judge };
if (require.main === module) {
  const k = process.argv.indexOf("--dir"), dir = k > 0 ? process.argv[k + 1] : null; if (!dir) { console.error("usage: node scripts/pool-fit.js --dir <folder>"); process.exit(2); }
  const db = load(dir), all = {}; for (const y of FIT.concat(TEST)) all[y] = events(db, y);
  const ok = (l) => l.filter((e) => e.pick >= 0 && e.cands.length > 1), train = ok(FIT.flatMap((y) => all[y])), test = ok(all[TEST]);
  const w = {}, report = {};
  for (const to of ["active", "squad"]) {
    const tr = train.filter((e) => e.to === to), te = test.filter((e) => e.to === to); w[to] = fit(tr);
    const drop = {}; for (const f of F.FIT_KEYS) { const w2 = Object.assign({}, w[to], { [f]: 0 }); drop[f] = judge(te, w2).top10; }
    report[to] = { train: judge(tr, w[to]), test: judge(te, w[to]), testQB: judge(te.filter((e) => e.pos === "QB"), w[to]), top10Without: drop,
      coachTieShare: [te.filter((e) => e.cands[e.pick].coach).length / te.length, te.reduce((s, e) => s + e.cands.filter((f) => f.coach).length / e.cands.length, 0) / te.length].map((x) => Math.round(x * 1000) / 1000) };
  }
  const r3 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
  const out = { note: "Written by scripts/pool-fit.js. Orders players by what past in-season signings had in common with the team; not a chance of signing.", fit: FIT, test: TEST, weights: { active: r3(w.active), squad: r3(w.squad) },
    signings: Object.fromEntries(FIT.concat(TEST).map((y) => [y, { all: all[y].length, notInFiles: all[y].filter((e) => e.pick < 0).length }])), report };
  // which team: with his ties and the team's needs, and with ties alone, to show what the needs add
  const te = {}; for (const y of FIT.concat(TEST)) te[y] = teamEvents(db, y, all[y]);
  out.teams = {};
  for (const g of ["practice", "free"]) {
    const tr = FIT.flatMap((y) => te[y]).filter((e) => e.g === g), ts = te[TEST].filter((e) => e.g === g), w2 = fit(tr, F.TEAM_KEYS, 0.7), ties = fit(tr, ["exThis", "vetBack", "lateBack", "exPast", "coach"], 0.7);
    // the page lists new teams apart from old ones: how good that list is when he did join a new team, and how often he went back
    const only = (l) => l.filter((e) => !e.old[e.pick]).map((e) => ({ cands: e.cands.filter((c, i) => !e.old[i]), pick: e.old.slice(0, e.pick).filter((o) => !o).length })), back = (l) => ({ n: l.length, thisSeason: l.filter((e) => e.cands[e.pick].exThis).length, before: l.filter((e) => e.old[e.pick] && !e.cands[e.pick].exThis).length }), every = FIT.concat(TEST).flatMap((y) => te[y]).filter((e) => e.g === g);
    out.teams[g] = { weights: r3(w2), fitted: tr.length, test: judge(ts, w2, F.teamScore), tiesOnly: judge(ts, ties, F.teamScore), testQB: judge(ts.filter((e) => e.pos === "QB"), w2, F.teamScore), newTeams: judge(only(ts), w2, F.teamScore), wentBack: { all: back(every), vets: back(every.filter((e) => e.vet)) }, toActive: ts.filter((e) => e.to === "active").length };
  }
  // team by season for everyone on a roster in the last three seasons, and every head coach's teams
  const last = TEST - 1, players = {}, coaches = {};
  for (const [id, h] of Object.entries(db.rosters)) if (h.some((x) => x[1] >= last - 2)) players[id] = F.writeSpans(h.map((x) => [x[0], x[1]]));
  for (const [c, o] of Object.entries(db.coaches)) { const l = Object.values(o).filter((x) => x[1] <= last); if (l.length) coaches[c] = F.writeSpans(l); }
  const hist = { note: "Written by scripts/pool-fit.js from nflverse season rosters and the schedule file. A player's team is his last one that season.", from: FIRST, through: last, coaches, players };
  if (process.argv.includes("--write")) { fs.writeFileSync(path.join(root, "shared", "pool_fit.json"), JSON.stringify(out, null, 1) + "\n"); fs.writeFileSync(path.join(root, "shared", "nfl_history.json"), JSON.stringify(hist) + "\n"); }
  console.log(JSON.stringify(out, null, 1));
}
