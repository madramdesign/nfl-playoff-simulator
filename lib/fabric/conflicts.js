// Where two sources differ (Phase 3, DEC-055). Pure. A conflict names both values, the rule that opened it and which
// value is shown: the leader's, by docs/DATA_RULES.md, or both where nobody leads. Nothing here picks a winner by itself.
// Guards against false ones: both sources current, the same week or game, and a source that has said something the
// leader has not published yet is "ahead", not in conflict. Two lines read more than three hours apart are `timing`, named
// but not called a conflict: all 11 past pairs that far apart (of 1,253) were a consensus 7 to 10 hours old, and in the ten read again the gap fell under the limit.
"use strict";
const { claimOf } = require("./reporters");
const plain = (s) => String(s || "").toLowerCase().replace(/[.'’]/g, "").replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "").replace(/\s+/g, " ").trim();
const LINE = 3, CHANCE = 0.03, APART_H = 3, KICK_MIN = 10, WIND = 10, TEMP = 15;
const DESIG = { out: "Out", doubtful: "Doubtful", questionable: "Questionable" };

// x: {week, games, finals, sources, injuries, events, odds (The Odds API's own list), scores (its live scores),
//     weather: [the forecasts of one source, of the other], fantasypros, players, rosters,
//     since(entity, field, src, week) -> when our record first had the value that stands now, or null}
// Returns the conflicts; `.agreed` holds the keys (keyOf) of those compared in earnest and found the same: only these
// close one in the record. A comparison that could not be made says nothing.
function findConflicts(x) {
  const out = [], agreed = new Set(), S = x.sources || {}, since = x.since || (() => null), current = (id) => !!S[id] && S[id].status === "ok" && !(S[id].facts && S[id].facts.state === "old");
  const at = (id) => (S[id] && S[id].lastOk) || null;
  /** @returns {any} */
  const add = (kind, entity, field, title, rule, shown, values, week) => { const c = Object.assign({ id: kind + "|" + entity + "|" + field, kind, entity, field }, week == null ? {} : { week }, { title, rule, shown, values }); out.push(c); return c; };
  const same = (kind, entity, field, week) => agreed.add(keyOf({ kind, entity, field, week }));
  const v = (src, value, when) => ({ src, value, at: when || at(src) });

  for (const g of x.games || []) {
    const name = g.away + " at " + g.home, e = "game:" + (g.gid || g.id);
    // lines: nobody leads; both are market views
    if (g.state === "pre" && g.odds && g.odds.source === "nflverse-games" && g.market && current("nflverse-games") && current(g.market.source))
      for (const [f, lim] of /** @type {[string, number][]} */ ([["spread", LINE], ["total", LINE], ["homeProb", CHANCE]])) {
        const a = g.market[f], b = g.odds[f] && g.odds[f].current;
        if (a == null || b == null) continue;
        const apart = Math.abs(Date.parse(g.market.at) - Date.parse(at("nflverse-games"))) > APART_H * 3600000;
        if (Math.abs(a - b) < lim - 1e-9) { if (!apart) same("line", e, "line." + f); continue; }
        const c = add("line", e, "line." + f, name + ": " + (f === "homeProb" ? "win chance" : f), "3 points or more apart", "both", [v(g.market.source, a, g.market.at), v("nflverse-games", b)]);
        if (apart) c.timing = true;
      }
    const o = (x.odds || []).find((m) => m.home === g.home && m.away === g.away && Math.abs(Date.parse(m.kickoff) - Date.parse(g.kickoff)) < 36 * 3600000);
    if (o && g.state === "pre" && g.source === "nflverse-games" && current("odds-api") && current("nflverse-games")) {
      if (Math.abs(Date.parse(o.kickoff) - Date.parse(g.kickoff)) <= KICK_MIN * 60000) same("schedule", e, "kickoff");
      else { const c = add("schedule", e, "kickoff", name + ": kickoff", "over 10 minutes apart", "both", [v("nflverse-games", g.kickoff), v("odds-api", o.kickoff)]); if (Date.parse(at("odds-api")) < Date.parse(since(e, "kickoff", "nflverse-games") || 0)) c.timing = true; }
    }
    const w = (x.weather || []).map((f) => f && f[g.id]);
    if (w[0] && w[1] && g.state === "pre" && w.every((f) => current(f.source)) && Math.abs(Date.parse(at(w[0].source)) - Date.parse(at(w[1].source))) <= APART_H * 3600000) if (![["windMph", WIND], ["tempF", TEMP]].some((/** @type {any} */ [f, d]) => w[0][f] != null && w[1][f] != null && Math.abs(w[0][f] - w[1][f]) > d)) { if (w.every((f) => f.windMph != null && f.tempF != null)) same("weather", e, "weather"); }
      else add("weather", e, "weather", name + ": weather", "over 10 mph of wind or 15 °F apart", (g.weather && g.weather.source) || w[0].source, w.map((f) => v(f.source, (f.tempF == null ? "?" : Math.round(f.tempF)) + " °F, wind " + (f.windMph == null ? "?" : Math.round(f.windMph)) + " mph")));
  }
  for (const g of x.finals || []) for (const s of x.scores || []) {
    if (s.state !== "post" || g.source !== "nflverse-games" || Math.abs(Date.parse(s.kickoff) - Date.parse(g.kickoff)) > 36 * 3600000) continue;
    const flip = s.home === g.away && s.away === g.home; if (!flip && !(s.home === g.home && s.away === g.away)) continue;
    const a = flip ? s.homeScore : s.awayScore, h = flip ? s.awayScore : s.homeScore;
    if (a === g.awayScore && h === g.homeScore) same("score", "game:" + (g.gid || g.id), "score.final"); else add("score", "game:" + (g.gid || g.id), "score.final", g.away + " at " + g.home + ": final score", "any difference", "nflverse-games", [v("nflverse-games", g.awayScore + "–" + g.homeScore), v("odds-scores", a + "–" + h)]);
  }
  // quarterbacks: FantasyPros beside the official report, for the same week, once the report names the player. Its own
  // word stays in the one file already kept (docs/DATA_RULES.md section 4): here only that it differs
  const fp = x.fantasypros;
  if (fp && fp.teams && fp.week === x.week && fp.season === x.season && x.now - Date.parse(fp.fetched) < 26 * 3600000 && current("nflverse-injuries"))
    for (const [t, l] of Object.entries(fp.teams)) {
      const team = t === "LA" ? "LAR" : t, r = (x.injuries || {})[team]; if (!r || r.reportWeek !== fp.week) continue;
      for (const q of l || []) {
        const theirs = DESIG[String(q.status || "").toLowerCase()], p = (r.players || []).filter((y) => y.source === "nflverse-injuries" && y.pos === "QB" && plain(y.name) === plain(q.name));
        if (!theirs || p.length !== 1 || !DESIG[String(p[0].status).toLowerCase()]) continue;
        const e = "player:" + (p[0].gsisId || p[0].name + "|" + team), when = since(e, "injury.status", "nflverse-injuries", fp.week);
        if (p[0].status === theirs) { same("injury", e, "injury.status", fp.week); continue; }
        const c = add("injury", e, "injury.status", p[0].name + " (" + team + "): week " + fp.week + " status", "a different designation for the same week", "nflverse-injuries", [v("nflverse-injuries", p[0].status), v("fantasypros", null, new Date(Date.parse(fp.fetched)).toISOString())], fp.week);
        if (!when || Date.parse(fp.fetched) < Date.parse(when)) c.timing = true;   // read before the report said this
      }
    }
  // rosters: whichever file is newer may simply have moved on, so only a roster file dated after the player list counts
  if (x.rosters && x.players && Date.parse(x.rosters.fileDated) >= Date.parse(x.players.fileDated) && current("nflverse-rosters") && current("nflverse-players"))
    for (const p of x.players.list || []) {
      const r = x.rosters.byGsis[p.gsisId]; if (!r || !p.team || !["ACT", "INA", "DEV", "RES", "PUP"].includes(r.status)) continue;
      if (r.team === p.team) { same("roster", "player:" + p.gsisId, "roster.team"); continue; }
      add("roster", "player:" + p.gsisId, "roster.team", p.name + ": team", "a different team", "nflverse-rosters", [v("nflverse-rosters", r.team), v("nflverse-players", p.team)]);
    }
  // a headline that says a player will play, about one the official report has ruled out of this week's game, and only
  // when it came after that report: an earlier one has been overtaken, not contradicted
  if (current("nflverse-injuries")) for (const e of x.events || []) {
    if (!["news", "qb_change"].includes(e.type) || claimOf(e.title) !== "returning" || !(x.now - Date.parse(e.ts) < 3 * 86400000)) continue;
    for (const t of e.teams || []) { const r = (x.injuries || {})[t]; if (!r || r.reportWeek !== x.week) continue;
      for (const p of r.players || []) if (p.source === "nflverse-injuries" && p.status === "Out" && startsFor(e.title, p.name) && Date.parse(e.ts) > Date.parse(since("player:" + (p.gsisId || p.name + "|" + t), "injury.status", "nflverse-injuries", x.week)))
        add("news", "player:" + (p.gsisId || p.name + "|" + t), "injury.status", p.name + " (" + t + "): will he play?", "a claim against the official report", "both", [v("nflverse-injuries", "Out"), { src: e.source, value: "claim: " + String(e.title).slice(0, 160), at: e.ts, url: e.url || null }], x.week); }
  }
  const seen = new Set(); const list = /** @type {any[] & {agreed?: Set<string>}} */ (out.filter((c) => !seen.has(c.id) && seen.add(c.id))); list.agreed = agreed; return list;
}
// The claim has to be about him: his full name directly followed by the words, not a teammate's in the same headline.
const PLAYS = /^(?:'s|’s)?\s*(?:is |are )?(?:expected to play|will play|set to play|plans to play|to start|will start|expected to start|activated|cleared)/i;
function startsFor(title, name) { const s = String(title), i = s.toLowerCase().indexOf(String(name).toLowerCase()); return i >= 0 && PLAYS.test(s.slice(i + String(name).length)); }

// For the permanent record: what stands open, as lines.
const keyOf = (c) => [c.entity, "conflict." + c.kind + "." + c.field, c.week == null ? "" : c.week].join("\t");
const forRecord = (c) => ({ entity: c.entity, field: "conflict." + c.kind + "." + c.field, ...(c.week == null ? {} : { week: c.week }), value: { rule: c.rule, shown: c.shown, values: c.values.map((y) => ({ src: y.src, value: y.value == null ? "different" : y.value })) } });
module.exports = { findConflicts, forRecord, keyOf };
