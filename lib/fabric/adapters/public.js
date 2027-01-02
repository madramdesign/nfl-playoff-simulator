// Public-scope adapters: sources whose terms allow showing and storing what we keep (docs/NFL_DATA_SOURCE_REGISTRY.md).
// Each exports a pure normalize function (tested on fixtures) and a source definition for lib/fabric/index.js.
"use strict";
const fs = require("fs");
const path = require("path");
const { workoutsIn } = require("../workouts");
const { parseCsv, csvReader, num, easternToIso, parseRss } = require("../util");
const { teamAbbr, team, teamsInText, ENT } = require("../entities");
const AV = require("../availability");
const POOL = require("../pool");
const CHECK = require("../checks");

const URLS = {
  games: "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv",
  injuries: (season) => "https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_" + season + ".csv",
  depthCharts: (season) => "https://github.com/nflverse/nflverse-data/releases/download/depth_charts/depth_charts_" + season + ".csv",
  rosters: (season) => "https://github.com/nflverse/nflverse-data/releases/download/weekly_rosters/roster_weekly_" + season + ".csv",
  transactions: (season) => "https://github.com/nflverse/nflverse-data/releases/download/transactions/transactions_" + season + ".csv",
  players: "https://github.com/nflverse/nflverse-data/releases/download/players/players.csv",
  playerStats: (season) => "https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_reg_" + season + ".csv",
  openMeteo: "https://api.open-meteo.com/v1/forecast",
  nwsPoint: (lat, lon) => "https://api.weather.gov/points/" + Number(lat).toFixed(4) + "," + Number(lon).toFixed(4),
  // FOX's address is the one printed on its public RSS page, partner key included: it is the same for everyone, not ours
  rss: { "rss-yahoo": ["https://sports.yahoo.com/nfl/rss/", "Yahoo Sports"], "rss-espn": ["https://www.espn.com/espn/rss/nfl/news", "ESPN"],
    "rss-fox": ["https://api.foxsports.com/v2/content/optimized-rss?partnerKey=MB0Wehpmuj2lUhuRhQaafhBjAJqaPU244mlTDK1i&size=30&tags=fs/nfl", "FOX Sports"] },
};
const PLAYOFF = { WC: "wildcard", DIV: "divisional", CON: "conference", SB: "superbowl" };
const implied = (ml) => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));

// --- nflverse games file: this week's schedule, final scores and one sportsbook line per game ---
// The current week is the one holding the earliest unplayed game that has not long since kicked off (a game left
// unscored weeks ago, e.g. postponed, must not pin the week). Also returns each team's most recent starting
// quarterback, from the season's played games, so injury weights can tell a starter from a backup. The weeks just
// before and after (`prev`, `next`) come along too, so the fabric can move on the moment the live feed shows a week
// over and keep the last week's finals until the simulation's own data has them.
function normalizeGames(text, season, now = Date.now()) {
  const all = parseCsv(text), rows = all.filter((r) => r.season === String(season) && (r.game_type === "REG" || PLAYOFF[r.game_type]));
  if (!rows.length) throw new Error("no games for season " + season);
  const kick = (r) => Date.parse(easternToIso(r.gameday, r.gametime));
  // for the checks (DEC-055). waiting: kicked off 36 hours to 14 days ago and still without a result; half: one score only
  const quality = Object.assign(CHECK.tally("nflverse-games", Object.keys(all[0] || {}), rows, { teamOf: teamAbbr, team: (r) => (teamAbbr(r.away_team) ? r.home_team : r.away_team) }), {
    waiting: rows.filter((r) => num(r.home_score) == null && kick(r) < now - 36 * 3600000 && kick(r) > now - 14 * 86400000).length,
    half: rows.filter((r) => (num(r.home_score) == null) !== (num(r.away_score) == null)).length,
    past: all.filter((r) => Number(r.season) < season && num(r.home_score) != null).length });
  const order = (r) => (r.game_type === "REG" ? 0 : 100) + Number(r.week);
  const open = rows.filter((r) => num(r.home_score) == null && kick(r) >= now - 36 * 3600000);
  const past = rows.filter((r) => kick(r) <= now);
  const cur = open.length ? open.reduce((a, r) => (order(r) < order(a) ? r : a))
    : (past.length ? past : rows).reduce((a, r) => (order(r) > order(a) ? r : a));
  const starters = {};
  for (const r of rows.filter((r) => num(r.home_score) != null).sort((x, y) => order(x) - order(y))) {
    const h = teamAbbr(r.home_team), a = teamAbbr(r.away_team);
    if (h && r.home_qb_name) starters[h] = r.home_qb_name;
    if (a && r.away_qb_name) starters[a] = r.away_qb_name;
  }
  const week = Number(cur.week), type = cur.game_type;
  const toGame = (r) => {
    const week = Number(r.week);
    const away = teamAbbr(r.away_team), home = teamAbbr(r.home_team);
    if (!away || !home) throw new Error("unknown team in " + r.game_id);
    const neutral = r.location === "Neutral", st = team(home).stadium, roof = (r.roof || "").toLowerCase();
    const indoor = roof === "dome" || roof === "closed" || (!roof && !neutral && (st.roof === "dome" || st.roof === "fixed"));
    let hs = num(r.home_score), as = num(r.away_score); if (hs == null || as == null) hs = as = null;   // one score without the other is unknown, never 0
    const sp = num(r.spread_line), tot = num(r.total_line), hm = num(r.home_moneyline), am = num(r.away_moneyline);
    let odds = null;
    if (sp != null || tot != null || (hm != null && am != null)) {
      const hp = hm != null && am != null ? Math.round((implied(hm) / (implied(hm) + implied(am))) * 1e4) / 1e4 : null;
      odds = { source: "nflverse-games", provider: "nflverse (one book)", spread: { open: null, current: sp == null ? null : -sp }, total: { open: null, current: tot },
        homeML: { open: null, current: hm }, awayML: { open: null, current: am }, homeProb: { open: null, current: hp } };
    }
    return { id: r.espn || r.game_id, gid: r.game_id, week, kickoff: easternToIso(r.gameday, r.gametime), away, home,
      state: hs != null ? "post" : "pre", period: hs != null ? 4 : 0, clock: "0:00", awayScore: as || 0, homeScore: hs || 0, situation: null,
      venue: { name: r.stadium || (neutral ? "Neutral site" : st.name), city: neutral ? null : st.city, indoor, neutral, roof: roof || st.roof },
      broadcast: null, odds, weather: null, winProb: null, source: "nflverse-games" };
  };
  const games = rows.filter((r) => r.game_type === type && Number(r.week) === week).map(toGame);
  const orders = [...new Set(rows.map(order))].sort((x, y) => x - y), ci = orders.indexOf(order(cur));
  const weekAt = (o) => {
    if (o == null) return null;
    const rs = rows.filter((r) => order(r) === o);
    return { week: Number(rs[0].week), seasonType: rs[0].game_type === "REG" ? "regular" : PLAYOFF[rs[0].game_type], games: rs.map(toGame) };
  };
  // regular-season weeks each team has finished a game in (week bitmask), for availability's byes and game counts
  const played = {};
  for (const r of rows) {
    const w = Number(r.week); if (r.game_type !== "REG" || num(r.home_score) == null || !(w >= 1 && w <= 22)) continue;
    for (const a of [teamAbbr(r.home_team), teamAbbr(r.away_team)]) if (a && !AV.has(played[a] || 0, w)) played[a] = (played[a] || 0) + AV.bit(w);
  }
  // each team's regular-season record and games left, for the playoff race on the free agents page
  const records = {};
  for (const r of rows) {
    if (r.game_type !== "REG") continue;
    const hs = num(r.home_score), as = num(r.away_score);
    for (const [a, me, them] of [[teamAbbr(r.home_team), hs, as], [teamAbbr(r.away_team), as, hs]]) { if (!a) continue; const x = (records[a] = records[a] || { w: 0, l: 0, t: 0, left: 0 }); if (me == null || them == null) x.left++; else x[me > them ? "w" : me < them ? "l" : "t"]++; }
  }
  // each team's head coach in its newest game played, else its next one
  const coaches = {};
  for (const r of rows.slice().sort((x, y) => order(x) - order(y))) for (const s of ["home", "away"]) {
    const a = teamAbbr(r[s + "_team"]), c = r[s + "_coach"]; if (a && c && (num(r.home_score) != null || !coaches[a])) coaches[a] = c;
  }
  return { season, week, seasonType: type === "REG" ? "regular" : PLAYOFF[type], games, coaches, records, starters, played, quality, prev: weekAt(orders[ci - 1]), next: weekAt(orders[ci + 1]) };
}

// --- nflverse injury report: the latest week's game status per team ---
const NV_STATUS = { Out: "Out", Doubtful: "Doubtful", Questionable: "Questionable" };
function normalizeInjuries(text, season) {
  const all = parseCsv(text), rows = all.filter((r) => r.season === String(season));
  if (!rows.length) throw new Error("no injury rows for season " + season);
  const week = Math.max(...rows.map((r) => Number(r.week) || 0));
  const teams = {};
  for (const r of rows) {
    if (Number(r.week) !== week || !NV_STATUS[r.report_status]) continue;
    const a = teamAbbr(r.team); if (!a) continue;
    (teams[a] = teams[a] || []).push({ name: r.full_name, pos: r.position || null, status: NV_STATUS[r.report_status], type: r.report_primary_injury || null,
      practice: r.practice_status || null, returnDate: null, date: null, espnId: null, gsisId: r.gsis_id || null, starter: null, source: "nflverse-injuries" });
  }
  // every week's listing by player id, for availability history (DEC-026: official designations only)
  const hist = {};
  for (const r of rows) {
    const w = Number(r.week); if (!r.gsis_id || !(w >= 1)) continue;
    (hist[r.gsis_id] = hist[r.gsis_id] || {})[w] = [AV.GAME[r.report_status] || "", AV.PRACTICE(r.practice_status), bodyPart(r.report_primary_injury || r.practice_primary_injury)];
  }
  const quality = CHECK.tally("nflverse-injuries", Object.keys(all[0] || {}), rows, { teamOf: teamAbbr, team: (r) => r.team, player: (r) => r.gsis_id, key: (r) => r.gsis_id + "|" + r.week + "|" + r.team });
  return { week, teams, hist, quality };
}

// DEC-026: the body part as listed, nothing more. Reasons that are not injuries ("Not injury related - personal
// matter", "- resting player") are reduced to "not injury related": they are not health data and the detail is personal.
function bodyPart(s) { s = String(s || "").trim(); return !s ? null : /^not injury related/i.test(s) ? "not injury related" : s.slice(0, 40); }

// --- nflverse depth charts: every team's chart as of its newest snapshot ---
// The season file holds a dated snapshot of every chart for every day since spring (about 90 MB by late December, not
// in date order). It is read a record at a time (DEC-049): for each team only the rows of its newest `dt` so far are
// kept, and replaced when a newer snapshot turns up, so the whole file is never in memory. Rank 1 at a slot is the starter.
// Columns (checked Nov. 23, 2026): dt, team, player_name, espn_id, gsis_id, pos_grp, pos_abb, pos_slot, pos_rank, ...
function depthChartReader() {
  let col = null, seq = 0;
  const newest = new Map();   // team as written in the file -> {dt, rows: [[order in the file, fields]]}
  return {
    row(f) {
      if (!col) {
        const header = f.join(",");
        if (!/^dt,team,/.test(header)) throw new Error("depth charts: unexpected columns " + header.slice(0, 60));
        col = Object.fromEntries(f.map((h, k) => [h, k]));
        return;
      }
      seq++;
      if (f.length < 3) return;
      const dt = f[0], tm = f[1], cur = newest.get(tm);
      if (!cur || dt > cur.dt) newest.set(tm, { dt, rows: [[seq, f]] });
      else if (dt === cur.dt) cur.rows.push([seq, f]);
    },
    done() {
      if (!col) throw new Error("depth charts: no rows");
      const at = (f, h) => (col[h] === undefined || f[col[h]] === undefined ? "" : f[col[h]]);
      const rows = [].concat(...[...newest.values()].map((t) => t.rows)).sort((a, b) => a[0] - b[0]);
      const teams = {}, asOf = {};
      for (const [, f] of rows) {
        const a = teamAbbr(at(f, "team")), rank = num(at(f, "pos_rank")), name = at(f, "player_name"); if (!a || !name || rank == null) continue;
        (teams[a] = teams[a] || []).push({ name, gsisId: at(f, "gsis_id") || null, espnId: at(f, "espn_id") || null, group: at(f, "pos_grp") || null, slot: at(f, "pos_abb") || null, place: num(at(f, "pos_slot")), rank });
        const dt = at(f, "dt"); if (!asOf[a] || dt > asOf[a]) asOf[a] = dt;
      }
      if (!Object.keys(teams).length) throw new Error("depth charts: no usable rows");
      return { asOf, teams, quality: CHECK.tally("nflverse-depth", Object.keys(col), rows.map((x) => x[1]), { teamOf: teamAbbr, team: (f) => at(f, "team") }) };
    },
  };
}
// the same from the whole file as text (tests and callers that already hold it)
function normalizeDepthCharts(text) { return readCsvText(text, depthChartReader()); }

// --- nflverse weekly rosters: the newest week's players with their ids on other services (the player crosswalk) ---
// The file has a row per player per week (about 14 MB). It is read a record at a time (DEC-049): each row of the season
// is kept with the columns below only, never as the whole file or as an object with all of its 40-odd columns. A
// column read from a roster row here or in lib/fabric/pool.js must be listed in ROSTER_COLUMNS, or it reads as "".
const ROSTER_COLUMNS = ["season", "week", "team", "gsis_id", "full_name", "position", "status", "status_description_abbr", "espn_id", "sleeper_id", "birth_date", "years_exp", "college"];
function rosterReader(season) {
  let idx = null, header = [];
  const rows = [], want = String(season);
  return {
    row(f) {
      if (!idx) { idx = ROSTER_COLUMNS.map((c) => f.indexOf(c)); header = f; return; }
      if ((idx[0] < 0 ? "" : f[idx[0]]) !== want) return;
      const r = {};
      for (let k = 0; k < ROSTER_COLUMNS.length; k++) r[ROSTER_COLUMNS[k]] = idx[k] < 0 || f[idx[k]] === undefined ? "" : f[idx[k]];
      rows.push(r);
    },
    done() {
      const d = rostersFromRows(rows, season), last = rows.filter((r) => Number(r.week) === d.week);
      d.quality = CHECK.tally("nflverse-rosters", header, last, { teamOf: teamAbbr, team: (r) => r.team, player: (r) => r.gsis_id, key: (r) => r.gsis_id }); return d;
    },
  };
}
function normalizeRosters(text, season) { return readCsvText(text, rosterReader(season)); }
function readCsvText(text, rd) { const c = csvReader((f) => rd.row(f)); c.push(String(text || "")); c.end(); return rd.done(); }
function rostersFromRows(rows, season) {
  if (!rows.length) throw new Error("no roster rows for season " + season);
  const week = Math.max(...rows.map((r) => Number(r.week) || 0)), bySleeper = {}, byGsis = {};
  // availability (DEC-026): reserve-list weeks per player, the weeks each player was on any roster, and the newest
  // week's reserve lists per team (players the weekly injury report leaves out)
  const reserve = {}, onRoster = {}, reserveNow = {};
  for (const r of rows) {
    const w = Number(r.week); if (!r.gsis_id || !(w >= 1 && w <= 22)) continue;
    if (!AV.has(onRoster[r.gsis_id] || 0, w)) onRoster[r.gsis_id] = (onRoster[r.gsis_id] || 0) + AV.bit(w);
    if (AV.RESERVE[r.status]) (reserve[r.gsis_id] = reserve[r.gsis_id] || {})[w] = r.status;
  }
  for (const r of rows) {
    if (Number(r.week) !== week || !r.gsis_id || !AV.RESERVE[r.status]) continue;
    const a = teamAbbr(r.team); if (!a) continue;
    (reserveNow[a] = reserveNow[a] || []).push({ name: r.full_name, pos: r.position || null, status: r.status, since: AV.since(reserve[r.gsis_id], onRoster[r.gsis_id], week), gsisId: r.gsis_id });
  }
  for (const r of rows) {
    if (Number(r.week) !== week || !r.gsis_id) continue;
    const a = teamAbbr(r.team); if (!a) continue;
    const p = { name: r.full_name, team: a, pos: r.position || null, status: r.status || null, gsisId: r.gsis_id, espnId: r.espn_id || null, sleeperId: r.sleeper_id || null };
    byGsis[p.gsisId] = p;
    if (p.sleeperId) bySleeper[p.sleeperId] = p;
  }
  return { week, byGsis, bySleeper, players: Object.keys(byGsis).length, reserve, onRoster, reserveNow,
    moves: POOL.seasonMoves(rows), pool: POOL.latestListings(rows), needs: POOL.teamNeeds(POOL.weekListings(rows), week) };   // each tracked player's newest listing, for the player pool (F59)
}

// --- Open-Meteo: conditions at the kickoff hour for outdoor games in the next 8 days ---
function venueLatLon(g) {
  if (!g.venue.neutral) { const s = team(g.home).stadium; return [s.lat, s.lon]; }
  const site = Object.entries(ENT.neutralSites).find(([name, v]) => (g.venue.name || "").includes(name) || (g.venue.city || "") === v.city);
  return site ? [site[1].lat, site[1].lon] : null;
}
function weatherTargets(games, now) {
  return games.filter((g) => g.state !== "post" && !g.venue.indoor && Date.parse(g.kickoff) - now < 8 * 86400000 && Date.parse(g.kickoff) - now > -4 * 3600000)
    .map((g) => ({ id: g.id, at: venueLatLon(g), kickoff: g.kickoff, roof: g.venue.roof })).filter((t) => t.at);
}
// Descriptive flags, the same thresholds for every weather source. snowWord: the source's own forecast text says snow
// (used where no snowfall amount is given).
function weatherFlags(w, snowWord) {
  const flags = [];
  if ((w.windMph != null && w.windMph >= 15) || (w.gustMph != null && w.gustMph >= 25)) flags.push("wind");
  if (w.precipProb != null && w.precipProb >= 60) flags.push("rain");
  if ((w.snowIn != null && w.snowIn > 0) || snowWord) flags.push("snow");
  if (w.tempF != null && w.tempF <= 25) flags.push("cold");
  return flags;
}
// api.weather.gov hourly forecast for one stadium (US only; no gusts or amounts in this product, so those stay null).
// The point lookup gives the forecast address: only an api.weather.gov address is accepted.
function nwsHourlyUrl(point) {
  const u = point && point.properties && point.properties.forecastHourly;
  if (typeof u !== "string" || !/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d{1,3},\d{1,3}\/forecast\/hourly$/.test(u)) throw new Error("no hourly forecast address for this point");
  return u;
}
function normalizeNws(json, t) {
  const periods = json && json.properties && Array.isArray(json.properties.periods) ? json.properties.periods : null;
  if (!periods) throw new Error("no forecast periods");
  const want = Date.parse(t.kickoff); let best = null, gap = Infinity;
  for (const p of periods) { const d = Math.abs(Date.parse(p && p.startTime) - want); if (d < gap) { gap = d; best = p; } }
  if (!best || gap > 2 * 3600000) return null;
  const n = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  let tempF = n(best.temperature);
  if (tempF != null && best.temperatureUnit === "C") tempF = Math.round((tempF * 9 / 5 + 32) * 10) / 10;
  // "10 mph" or "10 to 15 mph": the higher figure, so a flag is not missed
  const speeds = /mph/i.test(String(best.windSpeed || "")) ? (String(best.windSpeed).match(/\d+(\.\d+)?/g) || []).map(Number) : [];
  const pop = best.probabilityOfPrecipitation && n(best.probabilityOfPrecipitation.value);
  const text = typeof best.shortForecast === "string" ? best.shortForecast.slice(0, 60) : "";
  const w = { source: "nws", tempF, windMph: speeds.length ? Math.max(...speeds) : null, gustMph: null, precipProb: pop == null ? null : pop, precipIn: null, snowIn: null,
    summary: t.roof === "retractable" ? "Retractable roof: may be closed" : null, flags: [] };
  w.flags = weatherFlags(w, /snow|flurr|blizzard/i.test(text));
  return w;
}
function weatherUrl(targets) {
  const q = new URLSearchParams({ latitude: targets.map((t) => t.at[0]).join(","), longitude: targets.map((t) => t.at[1]).join(","),
    hourly: "temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation_probability,precipitation,snowfall",
    wind_speed_unit: "mph", temperature_unit: "fahrenheit", precipitation_unit: "inch", forecast_days: "9", timezone: "UTC" });
  return URLS.openMeteo + "?" + q.toString();
}
function normalizeWeather(json, targets) {
  const list = Array.isArray(json) ? json : [json];
  if (list.length !== targets.length) throw new Error("expected " + targets.length + " locations, got " + list.length);
  const out = {};
  targets.forEach((t, k) => {
    const h = list[k].hourly; if (!h || !h.time) return;
    const want = Date.parse(t.kickoff); let best = -1, gap = Infinity;
    h.time.forEach((tm, j) => { const d = Math.abs(Date.parse(tm + "Z") - want); if (d < gap) { gap = d; best = j; } });
    if (best < 0 || gap > 2 * 3600000) return;
    const v = (f) => (h[f] ? h[f][best] : null);
    const w = { source: "open-meteo", tempF: v("temperature_2m"), windMph: v("wind_speed_10m"), gustMph: v("wind_gusts_10m"), precipProb: v("precipitation_probability"),
      precipIn: v("precipitation"),
      // the request asks for inches and the answer names its unit; only an answer in centimetres is converted
      snowIn: v("snowfall") == null ? null : Math.round((v("snowfall") / (((list[k].hourly_units || {}).snowfall) === "cm" ? 2.54 : 1)) * 100) / 100, summary: t.roof === "retractable" ? "Retractable roof: may be closed" : null, flags: [] };
    w.flags = weatherFlags(w, false);
    out[t.id] = w;
  });
  return out;
}

// --- RSS headlines (DEC-012: shown unmodified with publisher and link) ---
// The article text some feeds carry is read here for workouts and dropped.
// Feeds whose permission covers the headline only: the article text and byline they carry are not read (DEC-067).
const TITLE_ONLY = new Set(["rss-fox"]);
function normalizeRss(xml, sourceId, publisher) {
  const bare = TITLE_ONLY.has(sourceId);
  return parseRss(xml).slice(0, 60).map((it) => ({ title: it.title, url: it.link, ts: it.ts, publisher, source: sourceId, tier: 2, teams: teamsInText(it.title), workouts: workoutsIn(it.title, bare ? null : it.body), author: bare ? null : it.author || null }));
}

// --- curated news: data/news.json, own-words items with real links ---
function normalizeCurated(json, now, days = 10) {
  const cutoff = new Date(now - days * 86400000).toISOString().slice(0, 10);
  return (json.items || []).filter((n) => n.date >= cutoff && teamAbbr(n.team) && /^https:\/\//.test(n.url || "")).map((n) => ({
    // the file holds a date, not a time: noon UTC keeps it on the right calendar day in US time zones; shown as a date only
    title: n.headline || n.summary, url: n.url, ts: n.date + "T12:00:00.000Z", dateOnly: true, publisher: n.source || "Curated", source: "curated-news", tier: 2,
    teams: [teamAbbr(n.team)], kind: n.kind || "news", summary: n.summary, workouts: n.kind === "workout" && Array.isArray(n.players) ? n.players.map((name) => ({ name: String(name), team: teamAbbr(n.team) })) : [] }));
}
function readCurated(root) { return JSON.parse(fs.readFileSync(path.join(root, "data", "news.json"), "utf8")); }

module.exports = { bodyPart, URLS, normalizeGames, normalizeInjuries, normalizeDepthCharts, normalizeRosters, depthChartReader, rosterReader, normalizeWeather, normalizeNws, nwsHourlyUrl, weatherFlags, weatherTargets, weatherUrl, normalizeRss, normalizeCurated, readCurated };
