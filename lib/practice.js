// The practice report through the week (N5, DEC-062), worked out from the permanent record each time and never stored.
// nflverse's injury file holds one line per player and week, which each new file overwrites, and says nothing about days.
// So a day here is the last file published after that day's practices: nflverse publishes around 2 a.m. and noon Eastern,
// and a file from before 2 p.m. Eastern is taken to speak about the day before. Nothing is filled in for a day without one.
"use strict";
const H = require("./record"), HI = require("./history"), { teamAbbr } = require("./fabric/entities");
const SRC = "nflverse-injuries", HOUR = 3600e3, KEEP = 3;
const LETTER = { DNP: "D", Limited: "L", Full: "F" }, ORDER = { Out: 0, Doubtful: 1, Questionable: 2 };
// "2026-12-31" in New York for a moment in ms
const eastern = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
const practiceDay = (iso) => eastern(Date.parse(iso) - 14 * HOUR);

// Pure. log: [{manifest, lines}] oldest first (lib/history.js read). Returns null when the record has no practice lines, else
// {v, file, seen, weeks: [{w, noTeam, teams: {NYG: {game, days: ["2026-12-30"], p: [[name, pos, part, status, last, "DL"]]}}}]}, oldest
// week first. One letter a day: D did not practice, L limited, F full, - no practice line in that day's file.
function practice(log, keep = KEEP) {
  const state = new Map(), days = new Map(); let file = null, seen = null;
  for (const { manifest, lines } of log) {
    H.apply(state, lines); if (manifest.method !== "fetch") continue;
    const s = (manifest.sources || []).find((x) => x.id === SRC); if (!s || !s.good || !["ok", "changed", "unchanged"].includes(s.result)) continue;
    if ((manifest.held || []).some((h) => h.startsWith(SRC + " "))) continue;   // a short file says nothing about a day
    const at = s.fileDated || s.good; if (file && at < file) continue;
    file = at; seen = s.good;
    const day = new Map(); for (const o of state.values()) if (o.src === SRC && o.field === "injury.practice" && o.value) day.set(o.week + "\t" + o.entity, LETTER[o.value] || "-");
    days.set(practiceDay(at), day);
  }
  const of = (entity, field, week, src) => { const o = state.get(H.keyOf({ entity, field, ...(week == null ? {} : { week }), src })); return o ? o.value : null; };
  const kicks = new Map();   // team -> [[week, kickoff day]]
  for (const o of state.values()) if (o.field === "kickoff" && o.value) { const q = o.entity.slice(5).split("_"); for (const a of [q[2], q[3]]) { const t = teamAbbr(a) || a; (kicks.get(t) || kicks.set(t, []).get(t)).push([Number(q[1]), eastern(Date.parse(o.value))]); } }
  // the team a player was on that week: the one he was still with on that team's own game day; when no team fits, the
  // last one seen before the week's games were over, else the first one ever seen
  const moves = new Map(); for (const { lines } of log) for (const o of lines) if (o.field === "roster.team" && o.value) (moves.get(o.entity) || moves.set(o.entity, []).get(o.entity)).push(o);
  const lastKick = new Map(); for (const l of kicks.values()) for (const [w, d] of l) if (!(lastKick.get(w) > d)) lastKick.set(w, d);
  const gameOf = (t, w) => { const g = (kicks.get(t) || []).find((x) => x[0] === w); return g ? g[1] : null; };
  const teamOf = (e, w) => {
    const l = (moves.get(e) || []).slice().sort((a, b) => (a.seen < b.seen ? -1 : 1)), on = (o) => eastern(Date.parse(o.seen)), end = lastKick.get(w);
    const x = l.find((o, i) => { const g = gameOf(o.value, w); return g && (i === 0 || on(o) <= g) && (i === l.length - 1 || g < on(l[i + 1])); }) || l.filter((o) => !end || on(o) <= end).pop() || l[0];
    return x ? x.value : e.includes("|") ? e.split("|").pop() : null;
  };
  // a player listed with a game status but no practice line counts too
  const weeks = new Map(), listed = new Map(); for (const o of state.values()) if (o.src === SRC && (o.field === "injury.practice" || o.field === "injury.status") && o.value && Number.isInteger(o.week)) listed.set(o.week + "\t" + o.entity, o);
  const rows = [...listed.values()]; if (!rows.length || !file) return null;
  const show = [...new Set(rows.map((o) => o.week))].sort((a, b) => a - b).slice(-keep), lost = new Map();
  for (const o of rows) {
    if (!show.includes(o.week)) continue; const t = teamOf(o.entity, o.week), name = of(o.entity, "name", null, "nflverse-rosters") || of(o.entity, "name", null, SRC); if (!t || !name) { lost.set(o.week, (lost.get(o.week) || 0) + 1); continue; }
    const W = weeks.get(o.week) || weeks.set(o.week, {}).get(o.week);
    if (!W[t]) {
      // the days since the team's last game and within six days of this one; for a weekend or Monday game the last report
      // comes two days before, so a file about the day before only repeats it
      const g = gameOf(t, o.week), back = (n) => eastern(Date.parse(g + "T17:00:00Z") - n * 24 * HOUR), before = (kicks.get(t) || []).filter((x) => x[0] < o.week).map((x) => x[1]).sort().pop();
      const last = g && back([6, 0, 1].includes(new Date(g + "T12:00:00Z").getUTCDay()) ? 2 : 1);
      W[t] = { game: g, days: g ? [...days.keys()].filter((d) => d >= back(6) && !(before && d <= before) && d <= last).sort() : [], p: [] };
    }
    const k = o.week + "\t" + o.entity;
    W[t].p.push([name, of(o.entity, "position", null, "nflverse-rosters"), of(o.entity, "injury.part", o.week, SRC), of(o.entity, "injury.status", o.week, SRC), LETTER[of(o.entity, "injury.practice", o.week, SRC)] || "-", W[t].days.map((d) => days.get(d).get(k) || "-").join("")]);
  }
  const rank = (r) => (r[3] in ORDER ? ORDER[r[3]] : 3) * 10 + "DLF-".indexOf(r[4]);
  // a day on which nobody of the team had a line had no report: it is left out, not shown as a row of dashes
  for (const W of weeks.values()) for (const t of Object.values(W)) { const use = t.days.map((d, i) => t.p.some((p) => p[5][i] !== "-")); t.days = t.days.filter((d, i) => use[i]); for (const p of t.p) p[5] = p[5].split("").filter((c, i) => use[i]).join(""); }
  for (const W of weeks.values()) for (const t of Object.values(W)) t.p.sort((a, b) => rank(a) - rank(b) || (a[0] < b[0] ? -1 : 1));
  return { v: 1, file, seen, weeks: show.map((w) => ({ w, noTeam: lost.get(w) || 0, teams: weeks.get(w) || {} })) };
}
// The newest season in the record.
const load = (dir, season = null) => { const y = season || HI.seasonOf(dir); return y ? practice(HI.read(dir, y)) : null; };
module.exports = { practice, practiceDay, load };
if (require.main === module) process.stdout.write(JSON.stringify(load(require("path").join(__dirname, "..", "data/fabric/log"))));
