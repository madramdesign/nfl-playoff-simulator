// Checks on what a source sent, before it is used (Phase 3, DEC-055). Pure: no files, no clock, no network.
// Each finding is {rule, level, detail}. "hold": the file should not replace the last good one; "aside": some rows or
// values were left out or doubtful; "note": worth a look. While shared/publish-guard.json says "report" for `checks`,
// every finding is only named (in the run's manifest, the log and System health) and nothing is held.
"use strict";
const HOUR = 3600000, ID = /^00-\d{7}$/;
const NEED = {
  "nflverse-games": ["season", "game_type", "week", "gameday", "gametime", "away_team", "home_team", "away_score", "home_score", "spread_line", "total_line", "game_id", "home_coach", "away_coach"],
  "nflverse-injuries": ["season", "week", "team", "gsis_id", "full_name", "report_status", "report_primary_injury", "practice_status"],
  "nflverse-depth": ["dt", "team", "player_name", "gsis_id", "pos_grp", "pos_abb", "pos_rank"],
  "nflverse-rosters": ["season", "week", "team", "gsis_id", "full_name", "position", "status"],
  "nflverse-transactions": ["season", "date", "transaction_code", "description", "gsis_id", "full_name", "from_team", "to_team"],
};
const missing = (id, header) => NEED[id].filter((c) => !header.includes(c));

// What an adapter counts while it reads a file: rows looked at, and why some could not be used.
function tally(id, header, rows, { teamOf, team, player = null, key = null }) {
  const q = { rows: rows.length, missing: missing(id, header), noTeam: 0, badId: 0, twice: 0 }, seen = new Set();
  for (const r of rows) {
    if (!teamOf(team(r))) q.noTeam++;
    if (player) { const p = player(r); if (!ID.test(p || "")) { q.badId++; continue; } }
    if (key) { const k = key(r); if (seen.has(k)) q.twice++; else seen.add(k); }
  }
  return q;
}
const between = (v, a, b) => v == null || (v >= a && v <= b), score = (v) => Number.isInteger(v) && v >= 0 && v <= 99;
const allGames = (d) => [].concat((d.prev && d.prev.games) || [], d.games || [], (d.next && d.next.games) || []);

// How much a source brought, in a measure that does not swing by itself: rosters and charts are counted per team,
// because the weekly roster file leaves out teams on a bye (seasons 2025 and 2026: 78.7 to 83.5 players a team).
function sizeOf(id, d) {
  if (!d) return null;
  if (id === "nflverse-rosters") { const l = Object.values(d.byGsis || {}), t = new Set(l.map((p) => p.team)).size; return t ? Math.round((10 * l.length) / t) / 10 : 0; }
  if (id === "nflverse-depth") { const l = Object.values(d.teams || {}); return l.length ? Math.round((10 * l.reduce((n, x) => n + x.length, 0)) / l.length) / 10 : 0; }
  if (id === "nflverse-injuries") return Object.keys(d.hist || {}).length;
  if (id === "nflverse-games") return d.quality ? d.quality.rows : null;
  if (id === "nflverse-players") return (d.list || []).length;
  return null;
}
const median = (xs) => { const v = xs.filter((x) => typeof x === "number").sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };

// ctx: {season, now, sizes: [this source's sizes in the last good runs], past: rows of finished seasons then,
//       changed: [{field, of, changed}] against the permanent record}
function checkSource(id, d, ctx) {
  const out = [], add = (rule, level, detail) => out.push({ rule, level, detail }), q = d && d.quality, now = ctx.now;
  if (q) {
    if (q.missing && q.missing.length) add("columns", "hold", "missing: " + q.missing.join(", "));
    for (const [k, what] of [["noTeam", "an unknown team"], ["badId", "no well-formed player id"], ["twice", "a second row for the same player"]])
      if (q[k]) add(k === "twice" ? "duplicate" : "ids", q[k] > 0.01 * q.rows ? "hold" : "aside", q[k] + " of " + q.rows + " rows have " + what);
  }
  if (id === "nflverse-games") {
    const lo = Date.UTC(ctx.season, 6, 1), hi = Date.UTC(ctx.season + 1, 2, 1), week = new Map();
    for (const g of allGames(d)) {
      const n = g.away + " at " + g.home, k = Date.parse(g.kickoff), o = g.odds || {}, sp = o.spread && o.spread.current, tot = o.total && o.total.current;
      if (g.away === g.home) add("logic", "hold", g.home + " plays itself");
      if (!(k >= lo && k < hi)) add("range", "hold", n + ": kickoff " + g.kickoff);
      if (!(g.week >= 1 && g.week <= 22)) add("range", "hold", n + ": week " + g.week);
      if (g.state === "post" && !(score(g.awayScore) && score(g.homeScore))) add("range", "hold", n + ": score " + g.awayScore + " to " + g.homeScore);
      if (g.state === "post" && k > now) add("time", "hold", n + " is final before its kickoff");
      if (!between(sp, -30, 30) || !between(tot, 20, 80)) add("range", "aside", n + ": spread " + sp + ", total " + tot);
      for (const t of [g.away, g.home]) { const w = g.week + t; if (week.has(w) && g.away !== g.home) add("logic", "hold", t + " plays twice in week " + g.week); week.set(w, 1); }
    }
    if (q && q.half) add("missing", "aside", q.half + " games have one score but not the other: left as not finished");
    if (q && ctx.past != null && q.past !== ctx.past) add("finished-seasons", "note", q.past + " finished games in earlier seasons, " + ctx.past + " before");
  }
  if (id === "odds-api") for (const g of d.games || []) { const c = g.consensus || {}; if (!between(c.spread, -30, 30) || !between(c.total, 20, 80)) add("range", "aside", g.away + " at " + g.home + ": spread " + c.spread + ", total " + c.total); }
  if (["nflverse-injuries", "nflverse-rosters"].includes(id) && !(d.week >= 1 && d.week <= 22)) add("range", "hold", "week " + d.week);
  // no team has under 50 or over 130 players on a weekly roster (2025 and 2026: 78.7 to 83.5 on average)
  const size = sizeOf(id, d);
  if (size === 0) add("empty", "hold", "nothing usable in the file");
  else if (size != null) {
    const usual = (ctx.sizes || []).filter((x) => typeof x === "number").slice(-14), m = usual.length >= 3 ? median(usual) : null;
    if (m && size < 0.5 * m) add("collapse", "hold", size + ", about half or less of the usual " + m);
    if (id === "nflverse-rosters" && (size < 50 || size > 130)) add("range", "hold", size + " players a team");
  }
  // Over 20% of one field at once. From the draft to the first week, charts really do change that much (48% on Sept. 1, 2026).
  const month = new Date(now).getUTCMonth() + 1, summer = month >= 4 && month <= 9;
  // Kickoffs of games to come move by the dozen when the league sets a week's times, so they are only noted; and a change
  // that has stood for a day in at least three fetches is news, not a slip, or it would be held for good.
  const stood = (ctx.sudden || {}).runs >= 3 && now - Date.parse(ctx.sudden.since) >= 24 * HOUR;
  for (const c of ctx.changed || []) {
    const cap = c.field === "depth" && summer ? 0.6 : 0.2;
    if (c.of >= 20 && c.changed > cap * c.of) add("sudden", c.field === "kickoff" || stood ? "note" : "hold", c.field + ": " + c.changed + " of " + c.of + " values changed at once");
  }
  const rank = { hold: 0, aside: 1, note: 2 }; return out.sort((a, b) => rank[a.level] - rank[b.level]);   // the worst first: the list is cut short
}
// Pure: the same check for time and week, once every source is in. asOf: {id: ISO}; weeks: {id: n}; week: the schedule's.
function checkTogether({ asOf, weeks, week, now }) {
  const out = {};
  const add = (id, f) => (out[id] = out[id] || []).push(f);
  for (const [id, t] of Object.entries(asOf)) if (Date.parse(t) > now + HOUR) add(id, { rule: "time", level: "aside", detail: "its newest date is in the future: " + t });
  for (const [id, w] of Object.entries(weeks)) if (week != null && w != null && w > week + 1) add(id, { rule: "logic", level: "hold", detail: "week " + w + ", but the schedule is in week " + week });
  return out;
}
// Pure: a line no bookmaker would give is dropped (only while checks hold; in report mode it is only named).
function dropLines(id, d) {
  if (id === "nflverse-games") for (const g of allGames(d)) if (g.odds) { for (const [f, a, b] of [["spread", -30, 30], ["total", 20, 80]]) if (g.odds[f] && !between(g.odds[f].current, a, b)) g.odds[f] = { open: null, current: null }; }
  if (id === "odds-api") for (const g of d.games || []) if (g.consensus) { if (!between(g.consensus.spread, -30, 30)) g.consensus.spread = null; if (!between(g.consensus.total, 20, 80)) g.consensus.total = null; }
  return d;
}
// accepted: [{source, reason, date, sha256}] or [{source, reason, date, rule, until}], committed by a person: one file, or
// one kind of finding until a day.
const isAccepted = (accepted, id, sha256, found = [], now = 0) => { const mine = (Array.isArray(accepted) ? accepted : []).filter((a) => a && a.source === id && a.reason && a.date); return mine.some((a) => sha256 && a.sha256 === sha256) || (found.length > 0 && found.every((f) => mine.some((a) => a.rule === f.rule && Date.parse(a.until) > now))); };
const holds = (f) => (f || []).filter((x) => x.level === "hold");
module.exports = { NEED, missing, tally, sizeOf, checkSource, checkTogether, dropLines, isAccepted, holds, median };
