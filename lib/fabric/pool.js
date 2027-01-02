// The player pool (F59, DEC-037): players a team could sign now, from nflverse's roster files. Three groups:
//   practice  on another team's practice squad in the newest roster week
//   free      listed by a team earlier this season, on no team's list now (or cut in the newest week)
//   unsigned  on no 2026-style season roster at all, but on one in the last two seasons
// A roster file says who is listed, not who may be signed: waivers, protected practice-squad players and unreported
// signings are not in it, so every doubt is kept as a note or a named conflict and nobody is called "available" as fact.
// Pure: no files, no clock, no network.
"use strict";
const { csvReader, num } = require("./util");
const { teamAbbr, TEAMS } = require("./entities");
const { hash } = require("./score");
const { readSpans, writeSpans, raceTable } = require("../../src/universe/21-fit.js");

// Positions tracked, by nflverse's position groups. Each has its stat columns here and in src/universe/20-pool.js.
const POSITIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "DB", "K", "P", "LS"];
const LOOKBACK = 2;            // seasons of totals before this one
// Seasons before this one an unsigned player may have last been on a roster: two for quarterbacks, one for the other
// positions, where about 700 more names, most long out of the league, would bury the rest.
const unsignedSince = (pos) => (pos === "QB" ? 2 : 1);
const MOVE_WEEKS_KEPT = 6;     // weeks of moves kept for positions other than quarterback (the whole season is 2,000)
const GROUPS = ["practice", "free", "unsigned"];
// NFL roster codes seen with status DEV, checked against nflverse's own descriptions on Dec. 31, 2026
const SQUAD = { P01: "standard", P02: "injured", P03: "international", P06: "exception", P07: "veteran" };
// what a player was when last listed, for those a team no longer lists
const LAST = { CUT: "cut", DEV: "practice squad", RES: "reserve list", PUP: "reserve list", RSN: "reserve list", ACT: "active roster", INA: "active roster" };
const lastKind = (s) => (Object.prototype.hasOwnProperty.call(LAST, s) ? LAST[s] : /^TR[CDT]$/.test(s) ? "left practice squad" : "other");
const CATCH = { games: "games", tgt: "targets", rec: "receptions", recYds: "receiving_yards", recTd: "receiving_tds", rushYds: "rushing_yards", rushTd: "rushing_tds" };
const TACKLE = { games: "games", solo: "def_tackles_solo", shr: "def_tackles_with_assist", ast: "def_tackle_assists", tfl: "def_tackles_for_loss", sacks: "def_sacks", hits: "def_qb_hits", int: "def_interceptions", pd: "def_pass_defended", ff: "def_fumbles_forced" };
const STATS = { RB: { games: "games", car: "carries", rushYds: "rushing_yards", rushTd: "rushing_tds", tgt: "targets", rec: "receptions", recYds: "receiving_yards", recTd: "receiving_tds" }, WR: CATCH, TE: CATCH,
  OL: { games: "games" }, LS: { games: "games" }, DL: TACKLE, LB: TACKLE, DB: TACKLE,
  K: { games: "games", fgm: "fg_made", fga: "fg_att", xpm: "pat_made", xpa: "pat_att" }, P: { games: "games", punts: "pt_att", puntYds: "pt_yards", in20: "pt_inside_20" },
  QB: { games: "games", att: "attempts", cmp: "completions", yds: "passing_yards", td: "passing_tds", int: "passing_interceptions", sacks: "sacks_suffered", epa: "passing_epa", rushYds: "rushing_yards", rushTd: "rushing_tds" } };

// Rows at a tracked position, as objects keyed by the header. `keep(get)` (get: column -> text) can turn a row down
// before its object is made: these files run to 26,000 players, and an object per player with all of its 40-odd columns
// took the hosted server's memory past its 512 MB at a start (DEC-049). Read with csvReader, one record at a time.
function rowsFor(text, need, keep = null) {
  let head = null, pos = -1;
  const out = [];
  const c = csvReader((f) => {
    if (!head) {
      head = f; pos = head.indexOf("position");
      for (const n of need) if (!head.includes(n)) throw new Error("missing column " + n);
      return;
    }
    if (!POSITIONS.includes(pos < 0 ? "" : f[pos])) return;
    const get = (col) => { const k = head.indexOf(col); return k < 0 || f[k] === undefined ? "" : f[k]; };
    if (keep && !keep(get)) return;
    const r = {}; for (let k = 0; k < head.length; k++) r[head[k]] = f[k] === undefined ? "" : f[k];
    out.push(r);
  });
  c.push(String(text || "")); c.end();
  if (!head) for (const n of need) throw new Error("missing column " + n);
  return out;
}
const bornOf = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s : null);

// Season moves (DEC-038), from the change between a player's listings in one week and the next week he is listed. The
// file keeps one listing a week, so two moves inside a week show as one, and it does not say how a player changed
// teams (signed, claimed or traded): the move only says he is now with the new team. Week 1 is the starting point.
const MOVE_KINDS = ["joined", "promoted", "to squad", "released", "unlisted", "retired"];
const PLACE = { ACT: "active", INA: "active", EXE: "active", DEV: "squad", RES: "reserve", PUP: "reserve", RSN: "reserve", CUT: "out", RET: "retired" };
const placeOf = (s) => (/^TR[CDT]$/.test(s) ? "out" : Object.prototype.hasOwnProperty.call(PLACE, s) ? PLACE[s] : null);
const goneStatus = (s) => /^(CUT|TR[CDT])$/.test(s);
function seasonMoves(rows) {
  const by = {}, teamWeeks = {};
  for (const r of rows) {
    const w = Number(r.week), a = teamAbbr(r.team); if (!a || !(w >= 1)) continue;
    (teamWeeks[a] = teamWeeks[a] || new Set()).add(w);
    if (!r.gsis_id || !POSITIONS.includes(r.position) || !placeOf(r.status)) continue;
    const l = (by[r.gsis_id] = by[r.gsis_id] || {}), was = l[w];
    if (!was || (goneStatus(was.status) && !goneStatus(r.status))) l[w] = { week: w, team: a, status: r.status, place: placeOf(r.status), name: r.full_name, pos: r.position };
  }
  const out = [];
  for (const [gsisId, l] of Object.entries(by)) {
    const list = Object.values(l).sort((a, b) => a.week - b.week);
    const add = (kind, x, prev, week) => out.push({ id: "mv-" + hash(gsisId, week, kind, x.team, x.place, prev ? prev.team + prev.place : ""), name: x.name, pos: x.pos, kind, week, team: x.team,
      to: ["joined", "promoted", "to squad"].includes(kind) ? x.place : null, from: prev && prev.team !== x.team ? prev.team : null, fromPlace: prev ? prev.place : null, seen: null,
      gsisId, prevWeek: prev ? prev.week : null });   // these two only find the transaction (transactions.js nameMoves), which takes them off again
    list.forEach((x, k) => {
      const p = k ? list[k - 1] : null;
      if (!p) { if (x.week > 1 && x.place !== "out" && x.place !== "retired") add("joined", x, null, x.week); return; }
      if (x.place === "retired") { if (p.place !== "retired") add("retired", x, p, x.week); return; }
      if (x.place === "out") { if (p.place !== "out" || p.team !== x.team) add("released", x, p, x.week); return; }
      if (p.team !== x.team || p.place === "out" || p.place === "retired") add("joined", x, p, x.week);
      else if (p.place === "squad" && x.place === "active") add("promoted", x, p, x.week);
      else if (p.place !== "squad" && x.place === "squad") add("to squad", x, p, x.week);
    });
    // no longer listed although his team has been (a bye week is not a departure), and no release on file
    const last = list[list.length - 1], after = [...teamWeeks[last.team]].filter((w) => w > last.week).sort((a, b) => a - b)[0];
    if (after && last.place !== "out" && last.place !== "retired") add("unlisted", last, last, after);
  }
  const newest = Math.max(0, ...out.map((m) => m.week));
  return out.filter((m) => m.pos === "QB" || m.week > newest - MOVE_WEEKS_KEPT).sort((a, b) => b.week - a.week || a.name.localeCompare(b.name));
}
// How much each team needs each position after a roster week (DEC-040): players active and on the practice squad, those
// it moved to a reserve list after being active in either of the two weeks before (hurt), and those active the week
// before and now gone or on its practice squad (lost). A team off that week keeps its last list. weekListings is split
// out so scripts/pool-fit.js can ask for any past week.
function weekListings(rows) {
  const by = {}, weeks = {};
  for (const r of rows) {
    const w = Number(r.week), t = teamAbbr(r.team); if (!t || !(w >= 1)) continue;
    (weeks[t] = weeks[t] || new Set()).add(w);
    const place = /^(SUS|NWT)$/.test(r.status) ? "reserve" : placeOf(r.status); if (!r.gsis_id || !POSITIONS.includes(r.position) || !place) continue;
    const p = (by[r.gsis_id] = by[r.gsis_id] || { name: r.full_name, pos: r.position, l: {} }), was = p.l[w];
    if (!was || (was[1] === "out" && place !== "out")) p.l[w] = [t, place];
  }
  return { by, weeks: Object.fromEntries(Object.entries(weeks).map(([t, s]) => [t, [...s].sort((a, b) => a - b)])) };
}
function teamNeeds({ by, weeks }, upTo) {
  const at = {}, out = {};
  for (const [t, l] of Object.entries(weeks)) { const k = l.filter((w) => w <= upTo); if (k.length) { at[t] = k.slice(-3).reverse(); out[t] = {}; } }
  const o = (t, pos) => (out[t][pos] = out[t][pos] || { active: 0, squad: 0 }), push = (n, k, name) => (n[k] = n[k] || []).push(name);
  for (const p of Object.values(by)) for (const t of new Set(Object.values(p.l).map((x) => x[0]))) {
    if (!at[t]) continue;
    const is = (w) => (w != null && p.l[w] && p.l[w][0] === t ? p.l[w][1] : null), [w, w1, w2] = at[t], now = is(w), active1 = is(w1) === "active";
    if (now === "active" || now === "squad") o(t, p.pos)[now]++;
    if (now === "reserve" && (active1 || is(w2) === "active")) push(o(t, p.pos), "hurt", p.name);
    if (active1 && now !== "active" && now !== "reserve") push(o(t, p.pos), "lost", p.name);
  }
  return out;
}

// When each move was first seen, carried from one published snapshot to the next: a move the previous snapshot did not
// have was first seen now. A previous snapshot with no moves gives no dates: those moves were already there.
function stampMoves(prevPool, pool, nowIso) {
  if (!pool || !Array.isArray(pool.moves)) return pool;
  const had = prevPool && Array.isArray(prevPool.moves) ? new Map(prevPool.moves.map((m) => [m.id, m.seen || null])) : null;
  return Object.assign({}, pool, { moves: pool.moves.map((m) => Object.assign({}, m, { seen: !had ? null : had.has(m.id) ? had.get(m.id) : nowIso })) });
}

// The past week's news headlines that name a listed player (DEC-038). Feeds drop a headline within hours; the event
// archive keeps it. Newest first, one per id, at most HEADLINES_MAX. What a headline claims is judged by the page.
const HEADLINE_DAYS = 7, WORKOUT_DAYS = 14, HEADLINES_MAX = 200;
// a headline about a team looking for a player, whether or not it names one ("4 Giants QB options")
const SEARCH = /\b(free[- ]agents?|options?|targets?|replacements?|sign(s|ed|ing)?|workouts?|tryouts?|practice squad)\b/i;
function poolHeadlines(pool, events, now) {
  const names = pool.players.filter((p) => !p.namesake).map((p) => p.name.toLowerCase()), seen = new Set(), out = [];
  for (const e of events) {
    if (!e || e.type !== "news" || typeof e.id !== "string" || typeof e.title !== "string" || seen.has(e.id)) continue;
    const t = Date.parse(e.ts), title = e.title.toLowerCase(), looks = (e.data && Array.isArray(e.data.workouts) && e.data.workouts) || null;
    if (!(t <= now + 10 * 60000 && now - t <= (looks ? WORKOUT_DAYS : HEADLINE_DAYS) * 86400000) || !(looks || (Array.isArray(e.teams) && e.teams.length && SEARCH.test(e.title)) || names.some((n) => title.includes(n)))) continue;
    seen.add(e.id);
    out.push(Object.assign({ id: e.id, title: e.title, url: typeof e.url === "string" && /^https?:\/\//.test(e.url) ? e.url : null, publisher: e.publisher || null, ts: e.ts, teams: Array.isArray(e.teams) ? e.teams : [] }, looks ? { workouts: looks } : {}));
  }
  return out.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, HEADLINES_MAX);
}

// From the season's weekly roster rows (already parsed): each tracked player's newest listing. A player listed twice in
// one week (moved between teams) keeps the listing that is not a departure.
function latestListings(rows) {
  const by = {}, teamWeek = {}, seen = {}, weeksOf = {};   // seen: this season's teams, and weeks on an active roster
  for (const r of rows) {
    const w = Number(r.week), a = teamAbbr(r.team); if (a && w >= 1) { teamWeek[a] = Math.max(teamWeek[a] || 0, w); (weeksOf[a] = weeksOf[a] || new Set()).add(w); }
    if (!r.gsis_id || !POSITIONS.includes(r.position) || !(w >= 1) || !a) continue;
    const s = (seen[r.gsis_id] = seen[r.gsis_id] || { teams: [], weeks: new Set() });
    if (!s.teams.includes(a)) s.teams.push(a); if (placeOf(r.status) === "active") s.weeks.add(w);
  }
  for (const r of rows) {
    const w = Number(r.week); if (!r.gsis_id || !POSITIONS.includes(r.position) || !(w >= 1)) continue;
    const was = by[r.gsis_id];
    if (was && (w < was.week || (w === was.week && !(goneStatus(was.status) && !goneStatus(r.status))))) continue;
    by[r.gsis_id] = { gsisId: r.gsis_id, name: r.full_name, pos: r.position, team: teamAbbr(r.team), week: w, status: r.status || "", code: r.status_description_abbr || null,
      born: bornOf(r.birth_date), exp: num(r.years_exp), college: r.college || null };
  }
  // the listing before the newest one, which tells how he came to it (transactions.js nameMoves)
  const before = {};
  for (const r of rows) {
    const w = Number(r.week), a = teamAbbr(r.team), p = by[r.gsis_id], was = before[r.gsis_id]; if (!p || !a || !(w >= 1) || w >= p.week || !placeOf(r.status)) continue;
    if (!was || w > was.week || (w === was.week && was.place === "out" && placeOf(r.status) !== "out")) before[r.gsis_id] = { team: a, week: w, place: placeOf(r.status) };
  }
  // prior.next: his team had no roster week between the two. goneWeek: his team's first week without him.
  const between = (a, lo, hi) => [...(weeksOf[a] || [])].filter((w) => w > lo && w < hi).sort((x, y) => x - y)[0] || null;
  const prior = (p) => { const b = before[p.gsisId]; return b ? Object.assign({}, b, { next: !between(b.team, b.week, p.week) }) : null; };
  // current: his newest listing is his team's newest. A team on its bye is not in that week's file, and its players
  // are still on it.
  return Object.values(by).map((p) => Object.assign(p, { place: placeOf(p.status), prior: prior(p), goneWeek: between(p.team, p.week, Infinity), current: p.week === teamWeek[p.team], teams: seen[p.gsisId] ? seen[p.gsisId].teams : [], active: seen[p.gsisId] ? seen[p.gsisId].weeks.size : 0 }));
}

// nflverse's player file: tracked players whose last season is this one or one of the LOOKBACK before it.
function normalizePlayers(text, season) {
  const recent = (g) => g("gsis_id") && num(g("last_season")) >= season - unsignedSince(g("position")) && num(g("last_season")) <= season;
  const rows = rowsFor(text, ["gsis_id", "display_name", "position", "last_season", "latest_team", "ngs_status"], recent);
  const list = rows.filter((r) => r.gsis_id && num(r.last_season) >= season - unsignedSince(r.position) && num(r.last_season) <= season).map((r) => ({
    gsisId: r.gsis_id, name: r.display_name, pos: r.position, lastSeason: num(r.last_season), team: teamAbbr(r.latest_team), born: bornOf(r.birth_date), exp: num(r.years_of_experience),
    college: r.college_name || null, retired: r.status === "RET" || r.ngs_status === "RET" }));
  if (!list.length) throw new Error("no recent players at the tracked positions");
  return { list };
}

// One season's regular-season totals, tracked positions only: {gsisId: {games, att, ...}}.
function normalizeStats(text, season) {
  const out = {};
  for (const r of rowsFor(text, ["player_id", "position", "season", "season_type"], (g) => g("season") === String(season) && g("season_type") === "REG" && g("player_id"))) {
    if (r.season !== String(season) || r.season_type !== "REG" || !r.player_id) continue;
    const s = {}; for (const [k, col] of Object.entries(STATS[r.position])) { const v = num(r[col]); if (v) s[k] = v; }   // nothing recorded is left out: the page reads it as zero
    if (s.games == null) s.games = 0;
    if (s.epa != null) s.epa = Math.round(s.epa * 10) / 10;
    out[r.player_id] = s;
  }
  return out;
}

// roster: the nflverse-rosters data ({week, pool}); players: normalizePlayers' answer or null; stats: {season: {...}} or
// null; depth: the nflverse-depth data or null. Returns the payload's `pool` block, or null without a roster.
function buildPool({ season, roster, players, stats, depth, coaches, history, staff, fit, injuries, records }) {
  if (!roster || !Array.isArray(roster.pool)) return null;
  const week = roster.week, out = [], retired = [], listed = new Set(roster.pool.map((p) => p.gsisId));
  // the depth charts are newer than the rosters: a chart naming a player for a team the roster does not is a conflict
  const charts = {};
  if (depth && depth.teams) for (const [a, rows] of Object.entries(depth.teams)) for (const r of rows) {
    if (!r.gsisId || r.group === "Special Teams") continue;
    const l = (charts[r.gsisId] = charts[r.gsisId] || []), have = l.find((x) => x.team === a);
    if (have) have.rank = Math.min(have.rank, r.rank); else l.push({ team: a, rank: r.rank, asOf: (depth.asOf && depth.asOf[a]) || null });
  }
  // a name two listed or recent players share cannot be told apart in a headline: marked, and no headline is tied to him
  const names = {}, everyone = new Map(); for (const p of Object.values(roster.byGsis || {})) everyone.set(p.gsisId, p.name);
  for (const p of roster.pool) everyone.set(p.gsisId, p.name);
  for (const p of (players && players.list) || []) if (!everyone.has(p.gsisId)) everyone.set(p.gsisId, p.name);
  for (const n of everyone.values()) if (n) names[n.toLowerCase()] = (names[n.toLowerCase()] || 0) + 1;
  const statsOf = (id) => Object.keys(stats || {}).map(Number).sort((a, b) => b - a).filter((y) => stats[y] && stats[y][id]).map((y) => Object.assign({ season: y }, stats[y][id]));
  const add = (p, group, extra) => {
    const c = charts[p.gsisId] || [], own = group === "practice" ? c.find((x) => x.team === p.team) : null, other = c.find((x) => x !== own) || null;
    out.push(Object.assign({ gsisId: p.gsisId, name: p.name, pos: p.pos, group, team: p.team, born: p.born, exp: p.exp, college: p.college, squad: null, lastWeek: null, lastSeason: season, last: null,
      depthRank: own ? own.rank : null, conflict: other ? { kind: "depth chart", team: other.team, asOf: other.asOf } : null, stats: statsOf(p.gsisId) },
      p.teams && p.teams.length ? { teams: p.teams, active: p.active } : null, history && history.players[p.gsisId] ? { was: history.players[p.gsisId] } : null, names[String(p.name).toLowerCase()] > 1 ? { namesake: true } : null, extra));
  };
  // who each team has at each position now: {team: {pos: {active, reserve, squad: [names]}}}
  const rooms = {};
  for (const p of roster.pool) if (p.current && p.team && ["active", "reserve", "squad"].includes(placeOf(p.status))) {
    const t = (rooms[p.team] = rooms[p.team] || {}), o = (t[p.pos] = t[p.pos] || {}), l = placeOf(p.status); (o[l] = o[l] || []).push(p.name);
  }
  // and what it is short of: the roster files, plus players the newest injury report rules out or doubtful
  const needs = roster.needs ? JSON.parse(JSON.stringify(roster.needs)) : null;
  if (needs) for (const [a, x] of Object.entries(injuries || {})) for (const p of (x && x.players) || []) {
    const r = p.gsisId && (roster.byGsis || {})[p.gsisId]; if (!needs[a] || !r || !POSITIONS.includes(r.pos) || !/^(Out|Doubtful)$/.test(p.status || "") || /^(RES|PUP|RSN)$/.test(r.status || "")) continue;
    const n = (needs[a][r.pos] = needs[a][r.pos] || { active: 0, squad: 0 }); (n.out = n.out || []).push(p.name);
  }
  for (const p of roster.pool) {
    const now = p.current !== undefined ? p.current : p.week === week;
    if (p.status === "RET") { retired.push(p.name); continue; }
    if (now && p.status === "DEV" && p.team) add(p, "practice", { squad: SQUAD[p.code] || "other", lastWeek: p.week });
    // on a list this week in any other way (active, reserve, exempt): not signable. A listing that stopped is a free agent.
    else if (!now || lastKind(p.status) === "cut" || lastKind(p.status) === "left practice squad") add(p, "free", { lastWeek: p.week, last: lastKind(p.status), newest: now && p.week === week });
  }
  for (const p of (players && players.list) || []) {
    if (listed.has(p.gsisId)) continue;
    if (p.retired) { retired.push(p.name); continue; }
    // the player file has him in this season, the roster file does not: signed since, or a naming gap. Not guessed at.
    add(p, "unsigned", { lastSeason: p.lastSeason, conflict: p.lastSeason === season ? { kind: "player file", team: p.team, asOf: null } : (charts[p.gsisId] ? { kind: "depth chart", team: charts[p.gsisId][0].team, asOf: charts[p.gsisId][0].asOf } : null) });
  }
  const MAIN = { QB: "att", RB: "car", WR: "tgt", TE: "tgt", K: "fga", P: "punts" };
  const recent = (p) => (p.stats[0] ? p.stats[0].season * 1e5 + (p.stats[0][MAIN[p.pos] || "games"] || 0) : 0);
  out.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || recent(b) - recent(a) || a.name.localeCompare(b.name));
  // each team's current staff with their earlier teams, for the coaching ties (F60). The head coach comes from the
  // schedule file; the others from shared/staff.json, which is researched by hand and dated.
  // The depth chart by roster position (DEC-042): {team: {pos: {first: [names listed first at a spot], next: [names]}}}.
  // Matched by id only. Returners and holders are not a position's order.
  let charted = null;
  if (depth && depth.teams) { charted = {}; for (const [a, rows] of Object.entries(depth.teams)) {
    const best = new Map();
    for (const r of rows) { const p = r.gsisId && (roster.byGsis || {})[r.gsisId]; if (!p || !POSITIONS.includes(p.pos) || /^(H|KR|PR|KO)$/.test(r.slot || "")) continue; const b = best.get(r.gsisId); if (!b || r.rank < b.rank) best.set(r.gsisId, { name: p.name || r.name, pos: p.pos, rank: r.rank }); }
    for (const x of [...best.values()].sort((m, n) => m.rank - n.rank)) { const c = charted[a] = charted[a] || {}, o = c[x.pos] = c[x.pos] || { first: [], next: [] }, l = x.rank === 1 ? o.first : o.next; if (l === o.first || l.length < 3) l.push(x.name); } } }
  const race = records ? raceTable(records, Object.fromEntries(TEAMS.map((t) => [t.a, t]))) : null;
  const staffOf = {};
  for (const a of Object.keys(rooms)) {
    const l = [], hc = coaches && coaches[a];
    if (hc) l.push({ role: "HC", name: hc, was: (history && history.coaches[hc]) || "" });
    for (const s of (staff && staff.staff) || []) if (s.team === a && s.name !== hc) l.push({ role: s.role, name: s.name, was: mergeSpans((s.past || []).map((x) => [x.team, x.from, x.to]).concat(readSpans((history && history.coaches[s.name]) || ""))) });
    staffOf[a] = l;
  }
  return Object.assign({ rooms, needs, charts: charted, chartsAsOf: charted ? Object.values(depth.asOf || {}).sort()[0] || null : null, race, staff: staffOf, staffAsOf: (staff && staff.asOf) || null, historyFrom: history ? history.from : null, fit: fit ? { weights: fit.weights, fit: fit.fit, test: fit.test, active: fit.report.active.test, squad: fit.report.squad.test, teams: fit.teams || null } : null }, { source: "nflverse-rosters", positions: POSITIONS.slice(), rosterWeek: week, seasonsBack: LOOKBACK, unsignedKnown: !!players, statsKnown: !!stats, moves: Array.isArray(roster.moves) ? roster.moves : null, players: out, retired: retired.sort() });
}
function mergeSpans(list) { const l = []; for (const [t, a, b] of list) for (let y = a; y <= b; y++) l.push([t, y]); return writeSpans(l); }

module.exports = { weekListings, teamNeeds, poolHeadlines, MOVE_KINDS, seasonMoves, stampMoves, POSITIONS, GROUPS, SQUAD, LOOKBACK, latestListings, normalizePlayers, normalizeStats, buildPool };
