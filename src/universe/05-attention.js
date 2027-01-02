// What needs attention, worst first (Phase 5, DEC-057). Pure: no clock, no files. Used by System health, /api/health,
// the assistant and `npm run health`, so all four say the same.
// level 1: a fault, something is wrong or missing now. level 2: worth a look. Sources switched off on purpose, still
// loading, or merely late for a check inside their limit are not listed, nor is data that aged since it was put together
// until it is over 12 hours old (a saved page is always hours old, and says so): a list that always has lines is not read.
var ATT_STATE = typeof sourceState === "function" ? sourceState : require("./04-labels.js").sourceState;
var ATT_BACKUP = { "open-meteo": ["open-meteo-saved", "nws"], nws: ["open-meteo", "open-meteo-saved"] };   // who fills in
var ATT_REPORT_MAX_H = 30, ATT_DAY = 864e5, ATT_STATS_MAX_H = 72;   // the longest good gap between data fetches seen was 25.9 hours (DEC-047)
function attAge(sec) { return sec < 5400 ? Math.max(1, Math.round(sec / 60)) + " min" : sec < 172800 ? Math.round(sec / 3600) + " hours" : Math.round(sec / 86400) + " days"; }
function attNames(l, n) { return l.slice(0, n).join(", ") + (l.length > n ? " and " + (l.length - n) + " more" : ""); }
// o: {sources, base: seconds since the payload was made, conflicts, report (lib/health.js) or null, now: ms,
// loaded: when the page was opened (ms): the saved report comes with the page, so a tab left open does not age it
// server: {fails, sec} on a page whose server has answered before: failures in a row, seconds since its last answer
// stats: D.stats.sync, when the statistics were last checked and what failed (DEC-064); left out where they are not at hand
// needReport: false where no saved report can be expected, as on the server}
function attention(o) {
  var out = [], S = o.sources || {}, R = o.report || null, aged = [], base = o.base || 0;
  var add = function (level, kind, text, why) { out.push({ level: level, kind: kind, text: text, why: why || "" }); };
  var label = function (id) { return (S[id] && S[id].label) || id; };
  if (!o.sources) add(1, "data", "No data is loaded", "neither the server nor a saved copy gave any");
  if (o.server && o.server.fails >= 2) add(o.server.sec > 1800 ? 1 : 2, "server", "The live server stopped answering " + attAge(o.server.sec) + " ago", "what it sent last is still shown");
  // from March until the season starts, nflverse has no file yet for the new year: expected, so one line and no fault
  var month = new Date(o.now).getUTCMonth(), early = month >= 2 && (month < 8 || (month === 8 && new Date(o.now).getUTCDate() < 15)), unborn = [];
  Object.keys(S).sort().forEach(function (id) {
    var s = S[id], st = ATT_STATE(s, base), was = base ? ATT_STATE(s, 0) : st;
    if (st.word === "missing" && early && /^nflverse-(injuries|rosters|depth|player-stats)$/.test(id) && /\b404\b/.test(s.lastError || "")) unborn.push(label(id));
    else if (st.word === "missing") {
      var help = (ATT_BACKUP[id] || []).filter(function (b) { return S[b] && ATT_STATE(S[b], base).word !== "missing" && S[b].status === "ok"; })[0];
      add(help ? 2 : 1, "source", "Not answering: " + label(id) + (help ? "; " + label(help) + " is used instead" : ""), st.why);
    } else if (st.word === "held") add(1, "held", "New data refused, last good data shown: " + label(id), st.why);
    else if (st.word === "stale") { if (was.word !== "stale") aged.push(label(id)); else add(2, "source", "Out of date: " + label(id), st.why); }
    if (s.problem && st.word !== "held") add(1, "check", "Failed a check, and its data is in use: " + label(id), s.problem);
  });
  if (unborn.length) add(2, "season", "No file for the new season yet: " + unborn.join(", "), "expected until nflverse publishes it");
  if (aged.length && base > 12 * 3600) add(2, "aged", aged.length + " source" + (aged.length > 1 ? "s have" : " has") + " passed the time limit since this data was put together", attAge(base) + " ago: " + attNames(aged, 4));
  if (o.stats) {
    var bad = Object.keys(o.stats.sources || {}).filter(function (id) { var x = o.stats.sources[id]; return x.error && !x.missing; }), chk = ((o.loaded || o.now) - Date.parse(o.stats.checked)) / 1000;
    if (bad.length) add(2, "stats", "Statistics not refreshed, last good ones shown: " + attNames(bad, 3), o.stats.sources[bad[0]].error);
    if (!(chk <= ATT_STATS_MAX_H * 3600) && (month >= 8 || month < 2)) add(2, "stats", "The statistics were last checked " + (isFinite(chk) ? attAge(chk) + " ago" : "at an unknown time"), "the limit is " + ATT_STATS_MAX_H + " hours in the season");
  }
  (o.conflicts || []).forEach(function (c) { if (!c.timing) add(2, "conflict", "Sources differ: " + c.title, c.rule); });
  if (!R) { if (o.needReport !== false) add(2, "report", "This page carries no saved health report", "jobs, corrections, gaps and the trend are unknown"); }
  else {
    var seen = o.loaded || o.now, h = (seen - Date.parse(R.at)) / 3600e3;
    if (!(h <= ATT_REPORT_MAX_H)) add(1, "fetch", "No data fetch is known for " + (isFinite(h) ? attAge(h * 3600) : "an unknown time"), "the limit is " + ATT_REPORT_MAX_H + " hours; the job or this page's rebuild may have stopped");
    if (!R.fetch.published) add(1, "fetch", "The last data fetch was not published", "it did not pass the format check; older data is shown");
    if (R.record.problems) add(1, "record", "The permanent record has " + R.record.problems + " problem" + (R.record.problems > 1 ? "s" : ""), R.record.first);
    (R.held || []).forEach(function (x) { add(2, "held", "Many values vanished at once and were not recorded as gone", x); });
    R.checks.forEach(function (c) { if (c.now && c.level === "hold" && !(S[c.source] && S[c.source].problem)) add(1, "check", "Failed a check in the last data fetch: " + label(c.source), c.rule + ": " + c.detail); });
    if (!R.jobs) add(2, "jobs", "It is not known when each scheduled job last worked", "no job report was saved");
    else {
      var J = Date.parse(R.jobs.at);
      if (!((seen - J) / 3600e3 <= ATT_REPORT_MAX_H) && h <= ATT_REPORT_MAX_H) add(2, "jobs", "The list of scheduled jobs is " + (isFinite(J) ? attAge((seen - J) / 1000) + " old" : "of unknown age"), "");
      // the list is saved right after a fetch, so a much newer list means that fetch left no record
      if (J - Date.parse(R.at) > 3600e3 && h <= ATT_REPORT_MAX_H) add(1, "fetch", "The last data fetch left no record", "it ran " + attAge((J - Date.parse(R.at)) / 1000) + " after the last recorded one; see the job's log");
      var lost = R.jobs.jobs.filter(function (j) { return j.unknown; }); if (lost.length) add(2, "jobs", "Not known whether it works: " + lost.map(function (j) { return j.name; }).join(", "), "GitHub gave no answer about it");
      R.jobs.jobs.forEach(function (j) {
        if (j.unknown) return;
        var t = j.good ? (J - Date.parse(j.good)) / 3600e3 : NaN, late = !(t <= j.limitH);
        if (j.key === "data-fetch" && R.fetch.lastPublished && (J - Date.parse(R.fetch.lastPublished)) / 3600e3 <= j.limitH) late = false;   // the report itself is newer than the list
        if (late && j.key === "data-fetch" && !(h <= ATT_REPORT_MAX_H)) return;   // said above
        if (late && !(j.maybeNew && !j.good)) add(1, "job", j.name + (isFinite(t) ? " last worked " + attAge(t * 3600) + " before the last check" : " has no known good run"), "the limit is " + j.limitH + " hours");
        else if (!late && j.last && j.last.result && !(j.key === "data-fetch" && Date.parse(R.at) > Date.parse(j.last.at)) && ["success", "cancelled", "skipped"].indexOf(j.last.result) < 0) add(2, "job", j.name + ": the last run failed", "an earlier one worked, inside the limit");
      });
    }
    if (R.gaps.games.length) add(1, "gap", "No final score yet for " + attNames(R.gaps.games, 3), "kicked off over 12 hours before the last data fetch, or was called off");
    if (R.gaps.teams && R.gaps.teams.length) add(2, "gap", "No depth chart for " + attNames(R.gaps.teams, 6), "");
    var near = function (d) { return Date.parse(R.at) - Date.parse(d) < 3 * ATT_DAY; }, mf = (R.gaps.forecasts || []).filter(near), md = R.gaps.fetches.filter(near);
    if (mf.length) add(2, "gap", "No forecast was saved on " + attNames(mf, 3), "");
    if (md.length) add(2, "gap", "No data was fetched on " + attNames(md, 3), "");
    var fresh = R.corrections.list.filter(function (c) { return c.kind === "corrected" && Date.parse(R.at) - Date.parse(c.seen) < 7 * ATT_DAY; });
    if (fresh.length) add(2, "correction", fresh.length + " value" + (fresh.length > 1 ? "s were" : " was") + " corrected by a source in the last 7 days", attNames(fresh.map(function (c) { return c.what; }), 3));
  }
  return out.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return a[0].level - b[0].level || a[1] - b[1]; }).map(function (x) { return x[0]; });
}
if (typeof module !== "undefined" && module.exports) module.exports = { attention: attention, attAge: attAge };
if (typeof NFLU !== "undefined") Object.assign(NFLU, { attention: attention, attAge: attAge });
