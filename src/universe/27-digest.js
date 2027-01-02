// ---- The daily digest, team calendars and news feeds (F40, F09; DEC-078, DEC-079) ----
// The rules are plain functions, also loaded by node (scripts/digest.js, lib/follow.js), so the page, the saved digest and
// the feeds say the same. Everything stated is computed from the page's data D or is a league news item with its source.
var DG_ALIAS = { LA: "LAR" }, DG_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var DG_ROUND = { 19: "wild card game", 20: "divisional round game", 21: "conference title game", 22: "Super Bowl" };
function dgDay(built) { var t = Date.parse(String(built || "").replace(".", "") + " UTC"); return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; }
function dgDate(day) { var p = String(day).split("-"); return DG_MON[+p[1] - 1] + " " + +p[2]; }
function dgShare(p) { var v = p * 100; return v < 1 ? "<1%" : v > 99 ? ">99%" : Math.round(v) + "%"; }
function dgPts(v) { var n = Math.round(Math.abs(v) * 100); return n + (n === 1 ? " point" : " points"); }
function dgScore(a, b) { return Math.max(a, b) + "\u2013" + Math.min(a, b); }
// Why one team's chance moved, in a sentence: its largest part or two (explainChange). Nothing when no part stands out.
function dgWhy(x, E) {
  var TM = E.TM, parts = [], up = x.total > 0, say = function (k, v) { if (Math.abs(v) >= 0.01 && (v > 0) === up) parts.push([Math.abs(v), k]); };
  var mine = x.results.map(function (g) {
    var home = g.home === x.team, m = home ? g.homeScore : g.awayScore, t = home ? g.awayScore : g.homeScore;
    return (m > t ? "beating the " : m < t ? "losing to the " : "tying the ") + TM[home ? g.away : g.home].n + " " + dgScore(m, t);
  });
  say(mine.length ? mine.join(" and ") : "their own results", x.own); say("other teams' results", x.others);
  var mv = x.moves.filter(function (m) { return m.kind === "lines" && (m.effect > 0) === up; })[0], g = mv ? E.GAMES[mv.gi] : null;
  say("betting lines" + (g ? ", most of all " + TM[g[2]].n + " at " + TM[g[3]].n : ""), x.lines); say("changes in our team ratings", x.ratings);
  parts.sort(function (a, b) { return b[0] - a[0]; });
  return parts.length ? "Mostly " + parts.slice(0, 2).map(function (p) { return p[1]; }).join(", then ") + "." : "No single cause stands out.";
}
// What a digest compares with: the last forecast of an earlier day, or, when yesterday's digest was written after that, where
// yesterday's digest left off (its `state`), so nothing is told on two days. Its game worths (gaps) stay the forecast's.
function digestBase(P, before) {
  if (!P || !before || before.v !== 1 || !before.state || !before.state.probs || before.day < P.date) return P;
  var probs = {}, games = {}; Object.keys(before.state.probs).forEach(function (id) { probs[id] = before.state.probs[id]; }); Object.keys(P.games || {}).forEach(function (id) { games[id] = P.games[id]; });
  return Object.assign({}, P, { date: before.day, probs: probs, games: games, lines: before.state.lines || {}, playoffs: P.playoffs && P.teams.map(function (a, k) { var t = before.teams && before.teams[a]; return t ? t.now : P.playoffs[k]; }) });
}
// Is there a playoff race to explain? Only while a regular-season game was still to be played in the forecast compared with.
function digestRace(P) { return !!P && Object.keys(P.probs || {}).some(function (id) { return +id.split("_")[1] <= 18; }); }
// E: {D, TM, GAMES}; why: explainChange's answer or null; flags: certain()'s answer now; before: the last earlier day's digest or null.
function digestOf(E, why, flags, before) {
  var D = E.D, P = digestBase(D.prev, before), TM = E.TM, told = before && P !== D.prev ? before : null, day = dgDay(D.built), ix = {}; TM.forEach(function (t, i) { ix[t.a] = i; });
  if (!day || !P || !P.date) return null;
  var out = { v: 1, day: day, since: P.date, sinceDigest: !!told, built: D.built, results: [], movers: [], settled: [], lines: [], news: [], moves: [], teams: {}, flags: flags.slice() };
  var left = {}; E.GAMES.forEach(function (g) { left[g[0]] = g; });
  Object.keys(P.probs || {}).forEach(function (id) {
    if (left[id]) return;
    var q = id.split("_"), a = ix[DG_ALIAS[q[2]] || q[2]], h = ix[DG_ALIAS[q[3]] || q[3]], po = +q[1] > 18 ? (D.post || []).filter(function (g) { return g[0] === id && g[6] != null; })[0] : null, row = po ? [po[2], po[3], po[6], po[7], +q[1]] : (D.played || []).filter(function (g) { return g[0] === a && g[1] === h && g[4] === +q[1]; })[0]; if (!row) return;
    var was = P.probs[id], won = row[3] > row[2] ? 1 : row[3] < row[2] ? 0 : null;
    out.results.push({ id: id, week: row[4], away: TM[a].a, home: TM[h].a, as: row[2], hs: row[3], was: was, upset: won != null && was != null && (won ? was < 0.4 : was > 0.6) });
    if (po && won != null) {      // a playoff loser is out, whatever certain() says of the places won before
      var w = won ? h : a, l = won ? a : h; out.settled.push({ team: TM[l].a, text: "The " + TM[l].n + " are out after losing the " + DG_ROUND[row[4]] + " to the " + TM[w].n + "." });
      if (row[4] === 22) out.settled.push({ team: TM[w].a, text: "The " + TM[w].n + " have won the Super Bowl." }); else if (row[4] === 21) out.settled.push({ team: TM[w].a, text: "The " + TM[w].n + " are going to the Super Bowl." });
    }
  });
  if (why && why.teams) why.teams.forEach(function (x) {
    var a = TM[x.team].a, r3 = function (v) { return Math.round(v * 1000) / 1000; }, t = { was: r3(x.was), now: r3(x.now), why: Math.abs(x.total) >= 0.01 ? dgWhy(x, E) : "" }; out.teams[a] = t;
    if (Math.abs(x.total) >= 0.03) out.movers.push({ team: a, was: t.was, now: t.now, why: t.why, sure: flags[x.team] === "e" ? "Out" : flags[x.team] ? "In" : null });
  });
  out.movers.sort(function (a, b) { return Math.abs(b.now - b.was) - Math.abs(a.now - a.was); }); out.movers = out.movers.slice(0, 8);
  // newly certain. Without yesterday's flags only a change from a chance strictly between none and all can be told
  var rank = { "": 0, x: 1, z: 2 }, had = before && Array.isArray(before.flags) && before.flags.length === TM.length ? before.flags : null;
  flags.forEach(function (f, i) {
    var j = (P.teams || []).indexOf(TM[i].a), p = j >= 0 && P.playoffs ? P.playoffs[j] : null, was = had ? had[i] : null;
    var fresh = had ? f !== was && (f === "e" ? was !== "e" : rank[f] > (rank[was] || 0)) : f === "e" ? p > 0 : f === "x" || f === "z" ? p < 1 : false;
    if (f && fresh) out.settled.push({ team: TM[i].a, text: "The " + TM[i].n + (f === "e" ? " are out of the playoffs." : f === "z" ? " have won the division." : " have clinched a playoff spot.") });
  });
  E.GAMES.forEach(function (g) {      // the home team's chance by the betting line; a game with no line yesterday has nothing to compare
    var was = P.lines && P.lines[g[0]], now = g[6]; if (was == null || now == null || Math.abs(now - was) < 0.05) return;
    out.lines.push({ id: g[0], week: g[1], away: TM[g[2]].a, home: TM[g[3]].a, was: was, now: now });
  });
  out.lines.sort(function (a, b) { return Math.abs(b.now - b.was) - Math.abs(a.now - a.was); }); out.lines = out.lines.slice(0, 5);
  var seen = {}; if (told) (told.news || []).forEach(function (n) { seen[n.url] = 1; }); if (told) (told.moves || []).forEach(function (m) { seen[m.date + m.team + m.name + m.what] = 1; });
  (D.news || []).forEach(function (n) { if (n.date >= P.date && !seen[n.url] && n.date <= day && /^https:\/\//.test(n.url || "")) out.news.push({ date: n.date, team: TM[n.team].a, headline: n.headline, summary: n.summary || "", source: n.source || "", url: n.url }); });
  var M = D.moves, from = new Date(Date.parse(P.date) - 864e5).toISOString().slice(0, 10), order = { trade: 0, reserve: 1, add: 2, other: 3, cut: 4 };
  if (M && M.rows) {
    var rows = M.rows.filter(function (r) { return r[0] >= from && r[0] <= day; }), key = function (r) { return order[M.codes[r[3]][0]]; };
    out.movesAll = rows.length;
    out.moves = rows.filter(function (r) { return key(r) < 2 || /waivers|active|roster$/i.test(M.codes[r[3]][1]) && key(r) === 2; }).sort(function (a, b) { return key(a) - key(b) || (a[0] < b[0] ? 1 : -1); })
      .map(function (r) { return { date: r[0], team: TM[r[1]].a, name: r[4], what: M.codes[r[3]][1], other: r[2] == null ? null : TM[r[2]].a }; })
      .filter(function (m) { return !seen[m.date + m.team + m.name + m.what]; }).slice(0, 12);   // told yesterday goes first: it must not use up places
  }
  return out;
}
// One line for each part, for a feed and for the page's own text. nick: abbreviation to nickname.
function digestLines(d, nick) {
  var o = [];
  d.settled.forEach(function (x) { o.push(x.text); });
  d.movers.forEach(function (m) { o.push("The " + nick(m.team) + " went from " + dgShare(m.was) + (m.sure === "Out" ? " to out of the playoffs. " : m.sure ? " to certain of the playoffs. " : " to " + dgShare(m.now) + " to make the playoffs. ") + m.why); });
  d.results.forEach(function (g) { o.push(digestResult(g, nick)); });
  return o;
}
function digestResult(g, nick) {
  var t = g.hs === g.as, w = g.hs > g.as ? g.home : g.away, l = w === g.home ? g.away : g.home;
  return t ? "The " + nick(g.away) + " and " + nick(g.home) + " tied " + g.as + "\u2013" + g.hs + "." : "The " + nick(w) + " beat the " + nick(l) + " " + dgScore(g.as, g.hs) + (g.upset ? ", an upset: our chance for them was " + dgShare(w === g.home ? g.was : 1 - g.was) : "") + ".";
}

// ---- calendar (RFC 5545) ----
function icsText(s) { return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
// A line over 75 bytes goes on in the next, which starts with a space; never inside a character.
function icsFold(line) {
  var out = "", n = 0, size = function (c) { var k = c.codePointAt(0); return k < 128 ? 1 : k < 2048 ? 2 : k < 65536 ? 3 : 4; };
  Array.from(line).forEach(function (c) { var b = size(c); if (n + b > 74) { out += "\r\n "; n = 1; } out += c; n += b; }); return out;
}
// D.sched: [game id, "2027-01-10T18:00Z", or only the date while the league has not set a time, neutral, stadium]
function calendarOf(E, team, origin) {
  var D = E.D, TM = E.TM, ix = {}, me; TM.forEach(function (t, i) { ix[t.a] = i; }); me = ix[team]; if (me == null || !Array.isArray(D.sched)) return null;
  var day = dgDay(D.built) || "2026-01-01", stamp = day.replace(/-/g, "") + "T000000Z", compact = function (iso) { return iso.replace(/[-:]/g, "").replace(/Z$/, "00Z"); }, rounds = { 19: "Wild card", 20: "Divisional round", 21: "Conference title game", 22: "Super Bowl" };
  var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NFL Universe//Schedule//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:" + icsText(TM[me].n + " schedule"), "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  D.sched.forEach(function (r) {
    var q = r[0].split("_"), wk = +q[1], a = ix[DG_ALIAS[q[2]] || q[2]], h = ix[DG_ALIAS[q[3]] || q[3]]; if (a !== me && h !== me || a == null || h == null) return;
    var row = wk <= 18 ? (D.played || []).filter(function (g) { return g[0] === a && g[1] === h && g[4] === wk; })[0] : null, po = (D.post || []).filter(function (g) { return g[0] === r[0] && g[6] != null; })[0]; if (po) row = [a, h, po[6], po[7]];
    var timed = r[1].length > 10, end = new Date(Date.parse(timed ? r[1] : r[1] + "T00:00Z") + (timed ? 195 * 6e4 : 864e5)).toISOString(), what = rounds[wk] || "Week " + wk;
    L.push("BEGIN:VEVENT", "UID:" + r[0] + "@nfl-universe", "DTSTAMP:" + stamp, timed ? "DTSTART:" + compact(r[1]) : "DTSTART;VALUE=DATE:" + r[1].replace(/-/g, ""), timed ? "DTEND:" + compact(end.slice(0, 16) + "Z") : "DTEND;VALUE=DATE:" + end.slice(0, 10).replace(/-/g, ""),
      "SUMMARY:" + icsText(TM[a].n + (r[2] ? " vs " : " at ") + TM[h].n + (row ? " (" + row[2] + "\u2013" + row[3] + ")" : "")), "DESCRIPTION:" + icsText(what + (row ? ", final" : timed ? "" : ". Kickoff time not set yet.") + (row || !timed ? "" : ". The league can still move this game.") + "\n" + origin + "?view=team&team=" + team + "\nSchedule: nflverse"));
    if (r[3]) L.push("LOCATION:" + icsText(r[3]));
    L.push("TRANSP:TRANSPARENT", "END:VEVENT");
  });
  return L.concat("END:VCALENDAR").map(icsFold).join("\r\n") + "\r\n";
}

// ---- news feeds (Atom, RFC 4287) ----
function xmlText(s) { return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
// digests: saved digests, newest first. team: an abbreviation, or null for the league. Publishers' headlines from their own
// feeds are left out (their terms allow showing them, not passing them on): items here are this project's words.
function atomOf(E, digests, team, origin) {
  var D = E.D, TM = E.TM, ix = {}, nick = function (a) { return ix[a] == null ? a : TM[ix[a]].n; }; TM.forEach(function (t, i) { ix[t.a] = i; }); if (team && ix[team] == null) return null;
  var items = [], tag = "tag:nfl-universe.onrender.com,2026:", add = function (id, title, at, url, lines, source) { items.push({ id: tag + id, title: title, at: at, url: url, text: lines.join("\n"), source: source || "" }); }, noon = function (d) { return d + "T12:00:00Z"; };
  digests.slice(0, 14).forEach(function (d) {
    var link = origin + "?view=digest&day=" + d.day;
    if (!team) { var l = digestLines(d, nick); add("digest/" + d.day, "NFL daily digest, " + dgDate(d.day), d.made || noon(d.day), link, l.length ? l : ["A quiet day: no results, and no chance moved by 3 points."]); return; }
    var t = d.teams[team], mine = d.settled.filter(function (x) { return x.team === team; }), res = d.results.filter(function (g) { return g.home === team || g.away === team; }), moved = t && Math.abs(t.now - t.was) >= 0.02, lines = mine.map(function (x) { return x.text; }).concat(res.map(function (g) { return digestResult(g, nick); }));
    if (moved && !mine.length) lines.push("Playoff chance " + dgShare(t.was) + " to " + dgShare(t.now) + " since " + dgDate(d.since) + ". " + t.why + " Our estimate.");
    if (lines.length) add("digest/" + d.day + "/" + team, moved && !mine.length ? nick(team) + ": " + dgShare(t.now) + " to make the playoffs (" + (t.now > t.was ? "up " : "down ") + dgPts(t.now - t.was) + ")" : lines[0].replace(/\.$/, ""), d.made || noon(d.day), link, lines);
  });
  (D.news || []).forEach(function (n) { if ((!team || n.team === ix[team]) && /^https:\/\//.test(n.url || "")) add("news/" + n.date + "/" + encodeURIComponent(n.url), n.headline, noon(n.date), n.url, [n.summary || n.headline, "Source: " + (n.source || "the linked report")], n.source); });
  var M = D.moves, by = {}; if (team && M && M.rows) M.rows.forEach(function (r) { if (r[1] === ix[team] || r[2] === ix[team]) (by[r[0]] = by[r[0]] || []).push(r); });
  Object.keys(by).sort().reverse().slice(0, 10).forEach(function (day) {
    add("moves/" + day + "/" + team, nick(team) + " roster moves, " + dgDate(day), noon(day), origin + "?view=team&team=" + team, by[day].map(function (r) { return r[4] + ": " + M.codes[r[3]][1].charAt(0).toLowerCase() + M.codes[r[3]][1].slice(1) + (r[2] == null ? "" : r[1] === ix[team] ? " (from the " + TM[r[2]].n + ")" : " (to the " + TM[r[1]].n + ")"); }).concat("As listed by nflverse's transactions file."));
  });
  items.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; }); items = items.slice(0, 40);
  var self = origin + "feed/" + (team || "all") + ".xml", x = xmlText;
  return '<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<title>' + x(team ? nick(team) + " \u00b7 NFL Universe" : "NFL Universe") + "</title>\n<id>" + x(tag + "feed/" + (team || "all")) + "</id>\n<updated>" + x(items.length ? items[0].at : noon(dgDay(D.built) || "2026-01-01")) + "</updated>\n<author><name>NFL Universe</name></author>\n<link rel=\"self\" href=\"" + x(self) + "\"/>\n<link href=\"" + x(origin + (team ? "?view=team&team=" + team : "?view=digest")) + "\"/>\n<rights>Chances are estimates. Data: nflverse (CC BY 4.0) and the sources named in each item.</rights>\n" +
    items.map(function (i) { return "<entry><title>" + x(i.title) + "</title><id>" + x(i.id) + "</id><updated>" + x(i.at) + "</updated><link href=\"" + x(i.url) + "\"/><content type=\"text\">" + x(i.text) + "</content></entry>"; }).join("\n") + "\n</feed>\n";
}
if (typeof module !== "undefined" && module.exports) module.exports = { digestOf: digestOf, digestBase: digestBase, digestRace: digestRace, digestLines: digestLines, digestResult: digestResult, dgDay: dgDay, calendarOf: calendarOf, icsFold: icsFold, atomOf: atomOf, xmlText: xmlText };
