// Who a team signs in season (F60, DEC-039): what a listed player has in common with a team, and a score whose weights
// were fitted on past in-season signings (scripts/pool-fit.js writes shared/pool_fit.json). Pure: no files, no clock.
// Loaded by the page (inlined with the other src/universe files) and by node (scripts/pool-fit.js, tests).
// The other way round (DEC-040): of the 32 teams, who signs a listed player. Past ties and, from roster files and injury
// reports, how much each team needs his position.
// Both scores give an order. Neither is a chance of signing: they know nothing of price, wishes or workouts.
var FIT_KEYS = ["squad", "free", "exThis", "exPast", "coach", "weeks", "games"];
var FIT_OFF = ["QB", "RB", "WR", "TE", "OL"], FIT_DEF = ["DL", "LB", "DB"];
// staff whose past players count for a position: coordinators for their side of the ball, quarterbacks coach for QBs
function roleFits(role, pos) { return role === "HC" || (role === "OC" && FIT_OFF.indexOf(pos) >= 0) || (role === "DC" && FIT_DEF.indexOf(pos) >= 0) || (role === "QB" && pos === "QB"); }
// "BAL:2019-2021,NYG:2022" -> [["BAL", 2019, 2021], ["NYG", 2022, 2022]], and back from [[team, season], ...]
function readSpans(s) {
  return String(s || "").split(",").map(function (x) { var m = /^([A-Z]{2,3}):(\d{4})(?:-(\d{4}))?$/.exec(x); return m ? [m[1], +m[2], +(m[3] || m[2])] : null; }).filter(Boolean);
}
function writeSpans(list) {
  var out = [];
  list.slice().sort(function (a, b) { return a[1] - b[1] || (a[0] < b[0] ? -1 : 1); }).forEach(function (x) {
    var l = out.filter(function (o) { return o[0] === x[0]; }).pop();
    if (l && x[1] <= l[2] + 1) l[2] = Math.max(l[2], x[1]); else out.push([x[0], x[1], x[1]]);
  });
  return out.map(function (x) { return x[0] + ":" + x[1] + (x[2] > x[1] ? "-" + x[2] : ""); }).join(",");
}
// Seasons a player and one staff member shared at a team other than `now`. spans, stints: [[team, from, to]]
function sharedSeasons(spans, stints, now) {
  var out = [];
  spans.forEach(function (p) { stints.forEach(function (c) { var a = Math.max(p[1], c[1]), b = Math.min(p[2], c[2]); if (p[0] === c[0] && p[0] !== now && a <= b) out.push([p[0], a, b]); }); });
  return out;
}
// x: {group, exThis, exPast, coach, weeks (on an active roster this season), games (last two seasons before it)}
function fitFeatures(x) {
  return { squad: x.group === "practice" ? 1 : 0, free: x.group === "free" ? 1 : 0, exThis: x.exThis ? 1 : 0, exPast: x.exPast && !x.exThis ? 1 : 0, coach: x.coach ? 1 : 0,
    weeks: Math.min(1, (x.weeks || 0) / 8), games: Math.min(1, (x.games || 0) / 17) };
}
function fitScore(f, w) { return FIT_KEYS.reduce(function (s, k) { return s + (w[k] || 0) * f[k]; }, 0); }

// needs: {team: {pos: {active, squad: counts, out, hurt, lost: [names]}}} (lib/fabric/pool.js teamNeeds). Counts are
// measured against the league's middle team at the position. Answers {team: {short, squadShort, out, hurt, lost}}.
// vetBack, lateBack (DEC-041): going back to a team he was with this season is less likely for an established player
// (6 active weeks this season, 17 games in the two before) and for one on no team for four weeks or more.
var TEAM_KEYS = ["exThis", "vetBack", "lateBack", "exPast", "coach", "short", "squadShort", "out", "hurt", "lost", "behind"];
// The playoff race (DEC-042). records: {team: {w, l, t, left}}, regular season; info: {team: {conf, div}}. behind: wins
// short of the seventh-best record in the conference (below zero: ahead). out: surely eliminated, by the simulator's own
// cautious rule: a division rival and seven teams of the conference already have more wins than it can reach.
function raceTable(records, info) {
  var ts = Object.keys(records || {}).filter(function (t) { return info[t]; }), out = {}, cur = function (t) { return records[t].w + records[t].t / 2; };
  ts.forEach(function (t) {
    var r = records[t], conf = ts.filter(function (o) { return info[o].conf === info[t].conf; }), top = conf.map(cur).sort(function (a, b) { return b - a; }), max = cur(t) + r.left, over = conf.filter(function (o) { return cur(o) > max; });
    if (top.length < 7) return;
    out[t] = { w: r.w, l: r.l, t: r.t, left: r.left, behind: top[6] - cur(t), out: over.length >= 7 && over.some(function (o) { return info[o].div === info[t].div; }) };
  });
  return out;
}
// Counted from week 9 on, and not for an established player: past signings of those did not follow it.
function raceBehind(r, week, vet) { return r && week >= 9 && !vet ? Math.max(-3, Math.min(4, r.behind)) / 2 : 0; }
function needTable(needs, pos) {
  var ts = Object.keys(needs || {}), at = function (t) { return needs[t][pos] || {}; }, out = {};
  var mid = function (k) { var l = ts.map(function (t) { return at(t)[k] || 0; }).sort(function (a, b) { return a - b; }), n = l.length; return n ? (l[(n - 1) >> 1] + l[n >> 1]) / 2 : 0; };
  var ma = mid("active"), ms = mid("squad"), len = function (x) { return Math.min(2, (x || []).length); }, lim = function (x) { return Math.max(-2, Math.min(2, x)); };
  ts.forEach(function (t) { var n = at(t); out[t] = { short: lim(ma - (n.active || 0)), squadShort: lim(ms - (n.squad || 0)), out: len(n.out), hurt: len(n.hurt), lost: len(n.lost) }; });
  return out;
}
function isVet(weeks, games) { return weeks >= 6 && games >= 17; }
function teamFeatures(x, need) { return Object.assign({ exThis: x.exThis ? 1 : 0, vetBack: x.exThis && x.vet ? 1 : 0, lateBack: x.exThis && x.gap >= 4 ? 1 : 0, exPast: x.exPast && !x.exThis ? 1 : 0, coach: x.coach ? 1 : 0, behind: x.behind || 0 }, need); }
function teamScore(f, w) { return TEAM_KEYS.reduce(function (s, k) { return s + (w[k] || 0) * (f[k] || 0); }, 0); }

if (typeof module !== "undefined" && module.exports) module.exports = { raceTable: raceTable, raceBehind: raceBehind, isVet: isVet, TEAM_KEYS: TEAM_KEYS, needTable: needTable, teamFeatures: teamFeatures, teamScore: teamScore, FIT_KEYS: FIT_KEYS, roleFits: roleFits, readSpans: readSpans, writeSpans: writeSpans, sharedSeasons: sharedSeasons, fitFeatures: fitFeatures, fitScore: fitScore };
if (typeof NFLU !== "undefined") Object.assign(NFLU, { raceTable: raceTable, raceBehind: raceBehind, isVet: isVet, needTable: needTable, teamFeatures: teamFeatures, teamScore: teamScore, roleFits: roleFits, readSpans: readSpans, sharedSeasons: sharedSeasons, fitFeatures: fitFeatures, fitScore: fitScore });
