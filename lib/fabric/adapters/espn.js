// Local-scope adapters for ESPN's public JSON (DEC-006: personal use on the owner's machine only; nothing from here is
// committed or published). Endpoints are unofficial and undocumented; every field read here is optional.
"use strict";
const { num } = require("../util");
const { teamAbbr, teamByEspnId, teamsInText, espnAthleteId } = require("../entities");

const BASE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";
const URLS = { scoreboard: BASE + "/scoreboard", news: BASE + "/news?limit=50", injuries: BASE + "/injuries", transactions: BASE + "/transactions", summary: (id) => BASE + "/summary?event=" + encodeURIComponent(id) };

const iso = (s) => { const t = Date.parse(s); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const odd = (s) => { if (s == null) return null; if (/^even$/i.test(String(s))) return 100; return num(String(s).replace(/^[ou+]/i, "")); };
const implied = (ml) => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));
const noVig = (h, a) => (h != null && a != null ? Math.round((implied(h) / (implied(h) + implied(a))) * 1e4) / 1e4 : null);

function scoreboardOdds(o) {
  if (!o || !o.moneyline) return null;
  const g = (side, when, key) => { const x = side && side[when]; return x ? odd(x[key]) : null; };
  const ml = o.moneyline || {}, sp = o.pointSpread || {}, tot = o.total || {};
  const hm = { open: g(ml.home, "open", "odds"), current: g(ml.home, "close", "odds") }, am = { open: g(ml.away, "open", "odds"), current: g(ml.away, "close", "odds") };
  // provider is the sportsbook; that it arrived through ESPN is said by `source`
  return { source: "espn-scoreboard", provider: (o.provider && o.provider.name) || "Sportsbook",
    spread: { open: g(sp.home, "open", "line"), current: g(sp.home, "close", "line") }, total: { open: g(tot.over, "open", "line"), current: g(tot.over, "close", "line") },
    homeML: hm, awayML: am, homeProb: { open: noVig(hm.open, am.open), current: noVig(hm.current, am.current) } };
}

// Week's games keyed by ESPN event id, with live state. Teams resolve through shared/teams.json.
function normalizeScoreboard(json) {
  const games = [];
  for (const ev of json.events || []) {
    const c = (ev.competitions || [])[0]; if (!c) continue;
    const side = {}; for (const t of c.competitors || []) side[t.homeAway] = t;
    if (!side.home || !side.away) continue;
    const away = teamAbbr(side.away.team && side.away.team.abbreviation), home = teamAbbr(side.home.team && side.home.team.abbreviation);
    if (!away || !home) continue;
    const st = c.status || ev.status || {}, type = (st.type && st.type.state) || "pre", s = c.situation;
    let situation = null, winProb = null;
    if (type === "in" && s) {
      situation = { possession: s.possession ? teamByEspnId(s.possession) : null, down: num(s.down), distance: num(s.distance), yardLine: num(s.yardLine),
        text: s.downDistanceText || s.shortDownDistanceText || null, redZone: !!s.isRedZone, awayTimeouts: num(s.awayTimeouts), homeTimeouts: num(s.homeTimeouts) };
      const p = s.lastPlay && s.lastPlay.probability && num(s.lastPlay.probability.homeWinPercentage);
      if (p != null && p >= 0 && p <= 1) winProb = { home: p, source: "espn-scoreboard" };
    }
    const w = c.weather || ev.weather;
    games.push({ id: String(ev.id), kickoff: iso(ev.date), away, home, state: ["pre", "in", "post"].includes(type) ? type : "pre", period: num(st.period) || 0,
      clock: st.displayClock || "0:00", awayScore: num(side.away.score) || 0, homeScore: num(side.home.score) || 0, situation, winProb,
      venue: c.venue ? { name: c.venue.fullName || null, city: (c.venue.address && c.venue.address.city) || null, indoor: !!c.venue.indoor, neutral: !!c.neutralSite } : null,
      broadcast: (c.broadcasts || []).flatMap((b) => b.names || []).join(", ") || null, odds: scoreboardOdds((c.odds || [])[0]),
      espnWeather: w ? { summary: w.displayValue || null, tempF: num(w.temperature) } : null, source: "espn-scoreboard" });
  }
  return { week: json.week && num(json.week.number), games };
}

function normalizeNews(json) {
  return (json.articles || []).map((a) => {
    const url = a.links && a.links.web && a.links.web.href; if (!a.headline || !url || !/^https:\/\//.test(url)) return null;
    const tagged = (a.categories || []).filter((c) => c.type === "team" && c.teamId != null).map((c) => teamByEspnId(c.teamId)).filter(Boolean);
    const teams = [...new Set(tagged.concat(teamsInText(a.headline)))];
    return { title: a.headline, url, ts: iso(a.published), publisher: "ESPN", source: "espn-news", tier: 2, teams };
  }).filter(Boolean);
}

const ESPN_STATUS = { "Out": "Out", "Doubtful": "Doubtful", "Questionable": "Questionable", "Injured Reserve": "Injured Reserve", "Suspension": "Suspended", "Suspended": "Suspended",
  "Physically Unable to Perform": "Physically Unable to Perform", "PUP": "Physically Unable to Perform", "Day-To-Day": "Day-To-Day" };
function normalizeInjuries(json) {
  const teams = {};
  for (const t of json.injuries || []) {
    const a = teamByEspnId(t.id); if (!a) continue;
    for (const x of t.injuries || []) {
      if (!x.status || x.status === "Active") continue;
      const ath = x.athlete || {}, d = x.details || {};
      (teams[a] = teams[a] || []).push({ name: ath.displayName || "Unknown", pos: (ath.position && ath.position.abbreviation) || null, status: ESPN_STATUS[x.status] || "Other",
        type: d.type || null, practice: null, returnDate: d.returnDate || null, date: iso(x.date), espnId: espnAthleteId(ath), starter: null, source: "espn-injuries" });
    }
  }
  return { teams };
}

/** @type {[string, RegExp][]} */
const KINDS = [["traded", /\btrad(ed|e)\b/i], ["placed_ir", /injured reserve/i], ["activated", /\bactivated\b/i], ["claimed", /\bclaimed\b/i], ["waived", /\bwaived\b/i],
  ["released", /\breleased\b/i], ["promoted", /\bpromoted|elevated\b/i], ["signed", /\bsigned|re-signed\b/i]];
function normalizeTransactions(json) {
  return (json.transactions || []).map((t) => {
    const a = t.team && teamByEspnId(t.team.id); const date = iso(t.date); if (!a || !date || !t.description) return null;
    const k = KINDS.find(([, rx]) => rx.test(t.description));
    return { date, team: a, text: t.description, kind: k ? k[0] : "other", source: "espn-transactions" };
  }).filter(Boolean);
}

// Text from the feed, trimmed and capped so an odd answer cannot bloat the payload.
const txt = (v, n) => { if (v == null) return null; const s = String(v).trim(); return !s ? null : s.length > n ? s.slice(0, n - 1) + "…" : s; };
// Box-score groups the game view shows, in its order, with our own titles (ESPN's carry the team name).
const BOX_GROUPS = [["passing", "Passing"], ["rushing", "Rushing"], ["receiving", "Receiving"], ["defensive", "Defense"], ["interceptions", "Interceptions"],
  ["fumbles", "Fumbles"], ["kicking", "Kicking"], ["punting", "Punting"], ["kickReturns", "Kick returns"], ["puntReturns", "Punt returns"]];
const RECORD = /^\d{1,2}-\d{1,2}(-\d{1,2})?$/;

// The game view's box score (DEC-028): line score, records, team statistics, each team's player tables, leaders, drives
// and game information. `side(team)` says whether a feed team is the away or home side (null: neither).
function summaryBox(json, comp, side) {
  const out = { linescore: { away: [], home: [] }, records: { away: null, home: null }, teamStats: [], box: { away: [], home: [] }, leaders: [], drives: [], info: null };
  for (const t of comp.competitors || []) {
    const s = side(t.team); if (!s) continue;
    out.linescore[s] = (t.linescores || []).slice(0, 8).map((l) => num(l.displayValue != null ? l.displayValue : l.value)).filter((v) => v != null && v >= 0);
    const r = (t.record || []).map((x) => x && x.summary).find((v) => typeof v === "string" && RECORD.test(v));
    out.records[s] = r || null;
  }
  const stats = new Map();
  for (const t of (json.boxscore && json.boxscore.teams) || []) {
    const s = side(t.team); if (!s) continue;
    for (const x of t.statistics || []) {
      const key = txt(x && x.name, 40); if (!key) continue;
      if (!stats.has(key)) stats.set(key, { key, label: txt(x.label, 60) || key, away: null, home: null });
      const row = stats.get(key); if (row[s] == null) row[s] = txt(x.displayValue, 20);
    }
  }
  out.teamStats = [...stats.values()].slice(0, 40);
  for (const p of (json.boxscore && json.boxscore.players) || []) {
    const s = side(p.team); if (!s) continue;
    const groups = new Map((p.statistics || []).map((g) => [g && g.name, g]));
    out.box[s] = BOX_GROUPS.filter(([k]) => groups.has(k)).map(([key, title]) => {
      const g = groups.get(key), labels = (g.labels || []).slice(0, 12).map((l) => txt(l, 12) || "");
      const cell = (v) => txt(v, 12) || "–";
      const rows = (g.athletes || []).slice(0, 40).map((a) => {
        const at = a && a.athlete || {};
        return { name: txt(at.displayName, 60), jersey: txt(at.jersey, 3), stats: labels.map((_, k) => cell((a.stats || [])[k])) };
      }).filter((r) => r.name);
      return { key, title, labels, rows, totals: Array.isArray(g.totals) ? labels.map((_, k) => cell(g.totals[k])) : null };
    }).filter((g) => g.rows.length);
  }
  const lead = new Map();
  for (const t of json.leaders || []) {
    const s = side(t.team); if (!s) continue;
    for (const l of t.leaders || []) {
      const top = (l.leaders || [])[0], key = txt(l && l.name, 40); if (!top || !key) continue;
      if (!lead.has(key)) lead.set(key, { key, label: txt(l.displayName, 40) || key, away: null, home: null });
      const name = txt(top.athlete && top.athlete.displayName, 60);
      if (name) lead.get(key)[s] = { name, value: txt(top.displayValue, 60) || "" };
    }
  }
  out.leaders = [...lead.values()].slice(0, 10);
  const dr = json.drives || {};
  out.drives = (dr.previous || []).concat(dr.current ? [Object.assign({ _current: true }, dr.current)] : []).slice(0, 40).map((d) => ({
    team: teamAbbr(d.team && d.team.abbreviation), result: d._current ? "In progress" : txt(d.displayResult || d.result, 30) || "–",
    plays: num(d.offensivePlays), yards: num(d.yards), time: txt(d.timeElapsed && d.timeElapsed.displayValue, 8),
    period: num(d.start && d.start.period && d.start.period.number), score: d.isScore === true })).filter((d) => d.team);
  const gi = json.gameInfo || {}, v = gi.venue || {}, adr = v.address || {};
  const officials = (gi.officials || []).slice(0, 10).map((o) => ({ name: txt(o && o.displayName, 60), position: txt(o && o.position && (o.position.displayName || o.position.name), 30) })).filter((o) => o.name);
  const tv = (comp.broadcasts || []).map((b) => txt(b && b.media && b.media.shortName, 20)).filter(Boolean).slice(0, 3).join(", ") || null;
  const w = gi.weather || null;
  out.info = { venue: txt(v.fullName, 80), city: txt([adr.city, adr.state].filter(Boolean).join(", "), 60), attendance: num(gi.attendance), broadcast: tv,
    weather: w ? { tempF: num(w.temperature), text: txt(w.displayValue, 60) } : null, officials };
  return out;
}

// One game's detail for /api/game/<id> (lib/contract.js validateGameDetail).
function normalizeSummary(json, id, now = Date.now()) {
  const comp = json.header && json.header.competitions && json.header.competitions[0];
  if (!comp) throw new Error("summary has no header");
  const side = {}; for (const t of comp.competitors || []) side[t.homeAway] = t;
  const ab = (t) => teamAbbr(t && t.team && t.team.abbreviation);
  const st = comp.status || {};
  const plays = [];
  const abA = ab(side.away), abH = ab(side.home), sideOf = (t) => { const a = teamAbbr(t && t.abbreviation); return a && a === abA ? "away" : a && a === abH ? "home" : null; };
  const drives = (json.drives && json.drives.previous) || [];
  for (const d of drives.concat(json.drives && json.drives.current ? [json.drives.current] : [])) for (const p of d.plays || []) plays.push(p);
  return Object.assign({ v: 1, id: String(id), generatedAt: new Date(now).toISOString(), source: "espn-summary", scope: "local",
    header: { away: ab(side.away), home: ab(side.home), state: (st.type && st.type.state) || "pre", period: num(st.period) || 0, clock: st.displayClock || "0:00",
      awayScore: num(side.away && side.away.score) || 0, homeScore: num(side.home && side.home.score) || 0, detail: txt(st.type && (st.type.shortDetail || st.type.detail), 40) },
    winProb: (json.winprobability || []).map((w, k) => ({ play: k + 1, home: num(w.homeWinPercentage) })).filter((w) => w.home != null && w.home >= 0 && w.home <= 1),
    scoring: (json.scoringPlays || []).map((s) => ({ period: num(s.period && s.period.number) || 0, clock: (s.clock && s.clock.displayValue) || "", team: teamAbbr(s.team && s.team.abbreviation),
      text: s.text || "", awayScore: num(s.awayScore), homeScore: num(s.homeScore),
      kind: txt((s.scoringType && s.scoringType.abbreviation) || (s.type && s.type.abbreviation), 8), label: txt(s.type && s.type.text, 40) })),
    plays: plays.slice(-40).map((p) => ({ period: num(p.period && p.period.number) || 0, clock: (p.clock && p.clock.displayValue) || "", team: null, text: p.text || "", type: (p.type && p.type.text) || null })),
    injuries: (json.injuries || []).flatMap((t) => (t.injuries || []).map((x) => ({ team: teamAbbr(t.team && t.team.abbreviation), name: (x.athlete && x.athlete.displayName) || "", pos: (x.athlete && x.athlete.position && x.athlete.position.abbreviation) || null, status: x.status || null }))) },
    summaryBox(json, comp, sideOf));
}

module.exports = { URLS, normalizeScoreboard, normalizeNews, normalizeInjuries, normalizeTransactions, normalizeSummary };
