// The player pool (F59, DEC-037): players a team could sign now, from nflverse's roster files. Three groups:
//   practice  on another team's practice squad in the newest roster week
//   free      listed by a team earlier this season, on no team's list now (or cut in the newest week)
//   unsigned  on no 2026-style season roster at all, but on one in the last two seasons
// A roster file says who is listed, not who may be signed: waivers, protected practice-squad players and unreported
// signings are not in it, so every doubt is kept as a note or a named conflict and nobody is called "available" as fact.
// Pure: no files, no clock, no network.
"use strict";
const { parseCsv, num } = require("./util");
const { teamAbbr } = require("./entities");

// Positions tracked. To add one: list it here, and give it stat columns in STATS and in src/universe/20-pool.js.
const POSITIONS = ["QB"];
const LOOKBACK = 2;            // seasons before this one an unsigned player may have last been on a roster
const GROUPS = ["practice", "free", "unsigned"];
// NFL roster codes seen with status DEV, checked against nflverse's own descriptions on Dec. 31, 2026
const SQUAD = { P01: "standard", P02: "injured", P03: "international", P06: "exception", P07: "veteran" };
// what a player was when last listed, for those a team no longer lists
const LAST = { CUT: "cut", DEV: "practice squad", RES: "reserve list", PUP: "reserve list", RSN: "reserve list", ACT: "active roster", INA: "active roster" };
const lastKind = (s) => (Object.prototype.hasOwnProperty.call(LAST, s) ? LAST[s] : /^TR[CDT]$/.test(s) ? "left practice squad" : "other");
const STATS = { QB: { games: "games", att: "attempts", cmp: "completions", yds: "passing_yards", td: "passing_tds", int: "passing_interceptions", sacks: "sacks_suffered", epa: "passing_epa", rushYds: "rushing_yards", rushTd: "rushing_tds" } };

// Only the lines that can hold a tracked position are parsed: these files run to 26,000 players.
function rowsFor(text, need) {
  const nl = text.indexOf("\n"), head = (nl < 0 ? text : text.slice(0, nl)).replace(/\r$/, ""), cols = head.split(",");
  for (const c of need) if (!cols.includes(c)) throw new Error("missing column " + c);
  const keep = [head];
  for (let i = nl + 1; nl >= 0 && i < text.length;) {
    const e = text.indexOf("\n", i), end = e < 0 ? text.length : e, line = text.slice(i, end);
    if (POSITIONS.some((p) => line.includes("," + p + ",") || line.includes('"' + p + '"'))) keep.push(line.replace(/\r$/, ""));
    i = end + 1;
  }
  return parseCsv(keep.join("\n")).filter((r) => POSITIONS.includes(r.position));
}
const bornOf = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s : null);

// From the season's weekly roster rows (already parsed): each tracked player's newest listing. A player listed twice in
// one week (moved between teams) keeps the listing that is not a departure.
function latestListings(rows) {
  const by = {};
  for (const r of rows) {
    const w = Number(r.week); if (!r.gsis_id || !POSITIONS.includes(r.position) || !(w >= 1)) continue;
    const gone = (s) => /^(CUT|TR[CDT])$/.test(s), was = by[r.gsis_id];
    if (was && (w < was.week || (w === was.week && !(gone(was.status) && !gone(r.status))))) continue;
    by[r.gsis_id] = { gsisId: r.gsis_id, name: r.full_name, pos: r.position, team: teamAbbr(r.team), week: w, status: r.status || "", code: r.status_description_abbr || null,
      born: bornOf(r.birth_date), exp: num(r.years_exp), college: r.college || null };
  }
  return Object.values(by);
}

// nflverse's player file: tracked players whose last season is this one or one of the LOOKBACK before it.
function normalizePlayers(text, season) {
  const rows = rowsFor(text, ["gsis_id", "display_name", "position", "last_season", "latest_team", "ngs_status"]);
  const list = rows.filter((r) => r.gsis_id && num(r.last_season) >= season - LOOKBACK && num(r.last_season) <= season).map((r) => ({
    gsisId: r.gsis_id, name: r.display_name, pos: r.position, lastSeason: num(r.last_season), team: teamAbbr(r.latest_team), born: bornOf(r.birth_date), exp: num(r.years_of_experience),
    college: r.college_name || null, retired: r.status === "RET" || r.ngs_status === "RET" }));
  if (!list.length) throw new Error("no recent players at the tracked positions");
  return { list };
}

// One season's regular-season totals, tracked positions only: {gsisId: {games, att, ...}}.
function normalizeStats(text, season) {
  const out = {};
  for (const r of rowsFor(text, ["player_id", "position", "season", "season_type"])) {
    if (r.season !== String(season) || r.season_type !== "REG" || !r.player_id) continue;
    const s = {}; for (const [k, col] of Object.entries(STATS[r.position])) s[k] = num(r[col]);
    if (s.epa != null) s.epa = Math.round(s.epa * 10) / 10;
    out[r.player_id] = s;
  }
  return out;
}

// roster: the nflverse-rosters data ({week, pool}); players: normalizePlayers' answer or null; stats: {season: {...}} or
// null; depth: the nflverse-depth data or null. Returns the payload's `pool` block, or null without a roster.
function buildPool({ season, roster, players, stats, depth }) {
  if (!roster || !Array.isArray(roster.pool)) return null;
  const week = roster.week, out = [], retired = [], listed = new Set(roster.pool.map((p) => p.gsisId));
  // the depth charts are newer than the rosters: a chart naming a player for a team the roster does not is a conflict
  const charts = {};
  if (depth && depth.teams) for (const [a, rows] of Object.entries(depth.teams)) for (const r of rows) {
    if (!r.gsisId || r.group === "Special Teams") continue;
    const l = (charts[r.gsisId] = charts[r.gsisId] || []), have = l.find((x) => x.team === a);
    if (have) have.rank = Math.min(have.rank, r.rank); else l.push({ team: a, rank: r.rank, asOf: (depth.asOf && depth.asOf[a]) || null });
  }
  const statsOf = (id) => Object.keys(stats || {}).map(Number).sort((a, b) => b - a).filter((y) => stats[y] && stats[y][id]).map((y) => Object.assign({ season: y }, stats[y][id]));
  const add = (p, group, extra) => {
    const c = charts[p.gsisId] || [], own = group === "practice" ? c.find((x) => x.team === p.team) : null, other = c.find((x) => x !== own) || null;
    out.push(Object.assign({ gsisId: p.gsisId, name: p.name, pos: p.pos, group, team: p.team, born: p.born, exp: p.exp, college: p.college, squad: null, lastWeek: null, lastSeason: season, last: null,
      depthRank: own ? own.rank : null, conflict: other ? { kind: "depth chart", team: other.team, asOf: other.asOf } : null, stats: statsOf(p.gsisId) }, extra));
  };
  for (const p of roster.pool) {
    const now = p.week === week;
    if (p.status === "RET") { retired.push(p.name); continue; }
    if (now && p.status === "DEV" && p.team) add(p, "practice", { squad: SQUAD[p.code] || "other", lastWeek: p.week });
    // on a list this week in any other way (active, reserve, exempt): not signable. A listing that stopped is a free agent.
    else if (!now || lastKind(p.status) === "cut" || lastKind(p.status) === "left practice squad") add(p, "free", { lastWeek: p.week, last: lastKind(p.status), newest: now });
  }
  for (const p of (players && players.list) || []) {
    if (listed.has(p.gsisId)) continue;
    if (p.retired) { retired.push(p.name); continue; }
    // the player file has him in this season, the roster file does not: signed since, or a naming gap. Not guessed at.
    add(p, "unsigned", { lastSeason: p.lastSeason, conflict: p.lastSeason === season ? { kind: "player file", team: p.team, asOf: null } : (charts[p.gsisId] ? { kind: "depth chart", team: charts[p.gsisId][0].team, asOf: charts[p.gsisId][0].asOf } : null) });
  }
  const recent = (p) => (p.stats[0] ? p.stats[0].season * 1e5 + (p.stats[0].att || 0) : 0);
  out.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || recent(b) - recent(a) || a.name.localeCompare(b.name));
  return { source: "nflverse-rosters", positions: POSITIONS.slice(), rosterWeek: week, seasonsBack: LOOKBACK, unsignedKnown: !!players, statsKnown: !!stats, players: out, retired: retired.sort() };
}

module.exports = { POSITIONS, GROUPS, SQUAD, LOOKBACK, latestListings, normalizePlayers, normalizeStats, buildPool };
