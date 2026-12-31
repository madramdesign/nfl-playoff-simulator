// Fits and tests the free-agent fit score (F60, DEC-039), and writes the history it needs. Run by hand once a year, or
// after changing src/universe/21-fit.js:
//   node scripts/pool-fit.js --dir <folder>   the folder holds nflverse files: games.csv, r<YEAR>.csv (season rosters,
//   2016 on), w<YEAR>.csv (weekly rosters) and s<YEAR>.csv (player season totals), for the fit seasons and the test season
// Fit: 2024 and 2025. Test: 2026, never used in fitting. Each in-season signing is one choice: the team took this player
// out of everyone at the position nobody had on an active roster the week before. Only facts known by then are used.
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), F = require(path.join(root, "src/universe/21-fit.js")), { parseCsv, num } = require(path.join(root, "lib/fabric/util.js")), { teamAbbr } = require(path.join(root, "lib/fabric/entities.js"));
const POS = require(path.join(root, "lib/fabric/pool.js")).POSITIONS;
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
// Conditional logit by gradient ascent with a small ridge penalty.
function fit(ev) {
  const w = {}; F.FIT_KEYS.forEach((k) => (w[k] = 0)); const n = ev.length;
  for (let it = 0; it < 400; it++) {
    const g = {}; F.FIT_KEYS.forEach((k) => (g[k] = -0.002 * w[k]));
    for (const e of ev) { const s = e.cands.map((f) => Math.exp(F.fitScore(f, w))), z = s.reduce((a, b) => a + b, 0);
      for (const k of F.FIT_KEYS) { let m = 0; e.cands.forEach((f, i) => { if (f[k]) m += f[k] * s[i]; }); g[k] += (e.cands[e.pick][k] - m / z) / n; } }
    F.FIT_KEYS.forEach((k) => (w[k] += 2 * g[k]));
  }
  return w;
}
// Where the player actually signed stood in the order (ties share their average place).
function judge(ev, w) {
  let t1 = 0, t5 = 0, t10 = 0, r5 = 0, r10 = 0, r1 = 0, pct = 0;
  for (const e of ev) { const s = e.cands.map((f) => F.fitScore(f, w)), me = s[e.pick], above = s.filter((x) => x > me + 1e-9).length, tie = s.filter((x) => Math.abs(x - me) <= 1e-9).length, N = s.length;
    const within = (k) => Math.max(0, Math.min(1, (k - above) / tie)); t1 += within(1); t5 += within(5); t10 += within(10); r1 += Math.min(1, 1 / N); r5 += Math.min(1, 5 / N); r10 += Math.min(1, 10 / N); pct += (above + (tie - 1) / 2) / Math.max(1, N - 1); }
  const n = ev.length, q = (x) => Math.round(1000 * x / n) / 1000; return { n, top1: q(t1), top5: q(t5), top10: q(t10), chance1: q(r1), chance5: q(r5), chance10: q(r10), meanRank: q(pct) };
}
module.exports = { load, events, fit, judge };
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
  // team by season for everyone on a roster in the last three seasons, and every head coach's teams
  const last = TEST - 1, players = {}, coaches = {};
  for (const [id, h] of Object.entries(db.rosters)) if (h.some((x) => x[1] >= last - 2)) players[id] = F.writeSpans(h.map((x) => [x[0], x[1]]));
  for (const [c, o] of Object.entries(db.coaches)) { const l = Object.values(o).filter((x) => x[1] <= last); if (l.length) coaches[c] = F.writeSpans(l); }
  const hist = { note: "Written by scripts/pool-fit.js from nflverse season rosters and the schedule file. A player's team is his last one that season.", from: FIRST, through: last, coaches, players };
  if (process.argv.includes("--write")) { fs.writeFileSync(path.join(root, "shared", "pool_fit.json"), JSON.stringify(out, null, 1) + "\n"); fs.writeFileSync(path.join(root, "shared", "nfl_history.json"), JSON.stringify(hist) + "\n"); }
  console.log(JSON.stringify(out, null, 1));
}
