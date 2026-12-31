// Who a team signs in season (F60, DEC-039): what a listed player has in common with a team, and a score whose weights
// were fitted on past in-season signings (scripts/pool-fit.js writes shared/pool_fit.json). Pure: no files, no clock.
// Loaded by the page (inlined with the other src/universe files) and by node (scripts/pool-fit.js, tests).
// The score orders candidates. It is not a chance of signing: it knows nothing of injuries, price, wishes or workouts.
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

if (typeof module !== "undefined" && module.exports) module.exports = { FIT_KEYS: FIT_KEYS, roleFits: roleFits, readSpans: readSpans, writeSpans: writeSpans, sharedSeasons: sharedSeasons, fitFeatures: fitFeatures, fitScore: fitScore };
if (typeof NFLU !== "undefined") Object.assign(NFLU, { roleFits: roleFits, readSpans: readSpans, sharedSeasons: sharedSeasons, fitFeatures: fitFeatures, fitScore: fitScore });
