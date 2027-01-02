// The Free agents page (F59, ?view=pool): players a team could sign, from the payload's `pool` block (lib/fabric/pool.js).
// The first half is pure (tested in test/universe.test.js). The page says what the roster files show and what they
// cannot show; it never says a player will sign, or can.
var POOL_LABEL = { practice: "Practice squads", free: "Released this season", unsigned: "Unsigned all season" };
var POOL_ORDER = ["practice", "free", "unsigned"];
var POOL_SQUAD = { injured: "practice squad, injured", international: "practice squad, international spot" };
var POOL_LAST_TEXT = { cut: "cut by", "left practice squad": "left the practice squad of", "practice squad": "last on the practice squad of", "reserve list": "last on a reserve list of", "active roster": "last on the active roster of", other: "last listed by" };
var POS_WORDS = { QB: ["quarterback", "quarterbacks"], RB: ["running back", "running backs"], WR: ["receiver", "receivers"], TE: ["tight end", "tight ends"], OL: ["offensive lineman", "offensive linemen"], DL: ["defensive lineman", "defensive linemen"],
  LB: ["linebacker", "linebackers"], DB: ["defensive back", "defensive backs"], K: ["kicker", "kickers"], P: ["punter", "punters"], LS: ["long snapper", "long snappers"] };
// what each position is ranked by, and its columns: [heading, what it is, value from the totals]
var POOL_MAIN = { QB: ["att", "passes"], RB: ["car", "carries"], WR: ["tgt", "targets"], TE: ["tgt", "targets"], K: ["fga", "field goal tries"], P: ["punts", "punts"],
  OL: ["act", "weeks on an active roster"], LS: ["act", "weeks on an active roster"] };   // the totals file has almost nothing for these two
function poolMain(pos) { return POOL_MAIN[pos] || ["games", "games"]; }
function per(a, b, d) { return b ? (a / b).toFixed(d) : null; }
var COL_CATCH = [["Targets", "Passes thrown to him", function (t) { return t.tgt.toLocaleString(); }], ["Catches", "Receptions", function (t) { return t.rec.toLocaleString(); }], ["Yards", "Receiving yards", function (t) { return t.recYds.toLocaleString(); }], ["Yds/catch", "Yards per catch", function (t) { return per(t.recYds, t.rec, 1); }], ["TD", "Rushing and receiving touchdowns", function (t) { return t.recTd + t.rushTd; }]];
var COL_TACKLE = [["Tackles", "Solo, shared and assisted tackles", function (t) { return t.solo + t.shr + t.ast; }], ["For loss", "Tackles for loss", function (t) { return t.tfl; }], ["Sacks", "Sacks", function (t) { return t.sacks; }], ["QB hits", "Quarterback hits", function (t) { return t.hits; }], ["INT", "Interceptions", function (t) { return t["int"]; }]];
var COL_GAMES = [["Active weeks", "Weeks on an active roster this season", function (t) { return t.act; }]];
var POOL_COLS = {
  QB: [["Passes", "Pass attempts", function (t) { return t.att.toLocaleString(); }], ["Comp.", "Completion rate", function (t) { return t.cmpPct == null ? null : fmtPct(t.cmpPct); }], ["Yds/att", "Yards per attempt", function (t) { return t.ypa == null ? null : t.ypa.toFixed(1); }],
    ["TD\u2013INT", "Touchdowns and interceptions", function (t) { return t.att ? t.td + "\u2013" + t["int"] : null; }], ["EPA/db", "Expected points added per dropback", function (t) { return t.epaPlay == null ? null : fmtSigned(t.epaPlay, 2); }]],
  RB: [["Carries", "Rushing attempts", function (t) { return t.car.toLocaleString(); }], ["Yds/carry", "Yards per carry", function (t) { return per(t.rushYds, t.car, 1); }], ["Catches", "Receptions", function (t) { return t.rec; }], ["Yards", "Rushing and receiving yards", function (t) { return (t.rushYds + t.recYds).toLocaleString(); }], ["TD", "Rushing and receiving touchdowns", function (t) { return t.rushTd + t.recTd; }]],
  WR: COL_CATCH, TE: COL_CATCH, OL: COL_GAMES, LS: COL_GAMES, DL: COL_TACKLE, LB: COL_TACKLE,
  DB: [COL_TACKLE[0], ["Defended", "Passes defended", function (t) { return t.pd; }], COL_TACKLE[4], ["Forced fum.", "Fumbles forced", function (t) { return t.ff; }], COL_TACKLE[2]],
  K: [["FG", "Field goals made and tried", function (t) { return t.fga ? t.fgm + "/" + t.fga : null; }], ["FG%", "Field goals made", function (t) { return t.fga ? fmtPct(t.fgm / t.fga) : null; }], ["XP", "Extra points made and tried", function (t) { return t.xpa ? t.xpm + "/" + t.xpa : null; }]],
  P: [["Punts", "Punts", function (t) { return t.punts; }], ["Yds/punt", "Gross yards per punt", function (t) { return per(t.puntYds, t.punts, 1); }], ["Inside 20", "Punts downed inside the 20", function (t) { return t.in20; }]] };

// Totals over the seasons given, and the rates that need them. Null where there is nothing to divide by.
function poolTotals(stats) {
  var t = dict(); ["games", "att", "cmp", "yds", "td", "int", "sacks", "epa", "car", "rushYds", "rushTd", "tgt", "rec", "recYds", "recTd", "solo", "shr", "ast", "tfl", "hits", "pd", "ff", "fgm", "fga", "xpm", "xpa", "punts", "puntYds", "in20"].forEach(function (k) { t[k] = 0; });
  (stats || []).forEach(function (s) { for (var k in t) t[k] += num(s[k]) || 0; });
  var plays = t.att + t.sacks;
  t.cmpPct = t.att ? t.cmp / t.att : null; t.ypa = t.att ? t.yds / t.att : null; t.epaPlay = plays ? t.epa / plays : null;
  return t;
}
function ageOn(born, now) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(born || ""); if (!m) return null;
  var d = new Date(now), a = d.getUTCFullYear() - +m[1];
  return d.getUTCMonth() + 1 < +m[2] || (d.getUTCMonth() + 1 === +m[2] && d.getUTCDate() < +m[3]) ? a - 1 : a;
}
// A date and hour in US Eastern time as a sortable string, "2026-12-29T16".
function easternHour(ms) {
  var p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" }).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour;
}
// The CBA's next-opponent rule (Article 33, section 2(b)): a practice-squad player may not sign with his club's next
// opponent after 4 p.m. New York time on the sixth day before the game (the tenth after a bye, which is not worked out
// here). Returns {opp, blocked} for the club's next game not yet started, or null when none is in the data.
function nextOppRule(abbr, games, now) {
  var i = TIDX[abbr]; if (i == null) return null;
  var g = (games || []).filter(function (x) { return x.state === "pre" && (x.away === i || x.home === i) && Date.parse(x.kickoff) > now; }).sort(function (a, b) { return Date.parse(a.kickoff) - Date.parse(b.kickoff); })[0];
  if (!g) return null;
  var day = easternHour(Date.parse(g.kickoff)).slice(0, 10), cut = new Date(Date.parse(day + "T00:00:00Z") - 6 * 86400000).toISOString().slice(0, 10) + "T16";
  return { opp: TEAMS[g.away === i ? g.home : g.away].a, blocked: easternHour(now) >= cut };
}
// What the roster files show for one player, then every doubt about it. {status, notes: [{text, warn}]}
// events: with them, a player the transaction list has already sent to a team is not said to be on waivers still.
function poolStatus(p, pool, games, now, events) {
  var notes = [], status, tm = p.team || "a team not named";
  if (p.group === "practice") {
    status = tm + " " + (POOL_SQUAD[p.squad] || "practice squad");
    if (p.depthRank != null) notes.push({ warn: true, text: "No. " + p.depthRank + " on " + tm + "'s depth chart, so they may be using him in games" });
    var r = nextOppRule(p.team, games, now);
    if (r && r.blocked) notes.push({ text: r.opp + " cannot sign him now: they are " + tm + "'s next opponent" });
  } else if (p.group === "free") {
    status = (POOL_LAST_TEXT[p.last] || POOL_LAST_TEXT.other) + " " + tm + ", week " + p.lastWeek;
    status = status.charAt(0).toUpperCase() + status.slice(1);
    var clear = p.newest ? clearedOn(p, pool, events) : null;
    if (clear) notes.push({ text: "Cleared waivers by " + fmtDateUTC(Date.parse(clear + "T12:00:00Z")) + ", by the transaction list" });
    else if (p.newest && !filedSigning(p, pool, events, now)) notes.push({ warn: true, text: "Moved in the newest roster week: he may still be on waivers" });
    if (p.last !== "cut" && p.last !== "left practice squad") notes.push({ warn: true, text: "No release is on file; he just stops being listed" });
  } else {
    status = "Last on a roster in " + p.lastSeason + " (" + tm + ")";
    notes.push({ text: "On no " + pool.season + " roster; may have retired without it being recorded" });
  }
  if (p.conflict) notes.push({ warn: true, text: p.conflict.kind === "depth chart" ? "Sources disagree: " + p.conflict.team + "'s depth chart lists him" : "Sources disagree: nflverse's player list has him in the league this season" + (p.conflict.team ? " (" + p.conflict.team + ")" : "") });
  return { status: status, notes: notes };
}
function poolSorts(pos) { return [["att", "Most " + poolMain(pos)[1] + (poolMain(pos)[0] === "act" ? " this season" : ", last 3 seasons")]].concat(poolMain(pos)[0] === "act" ? [] : [["recent", "Most recent playing time"]]).concat(pos === "QB" ? [["epaPlay", "Best EPA per dropback"]] : [], [["age", "Youngest"], ["name", "Name"]]); }
var POOL_MIN_ATT = 50;   // a rate from fewer passes than this says little: listed after the others when sorting by it
function poolRows(pool, f, now) {
  if (!pool) return [];
  var q = String(f.q || "").trim().toLowerCase(), pos = f.pos || pool.positions[0], main = poolMain(pos)[0];
  var rows = pool.players.filter(function (p) {
    return p.pos === pos && (!f.group || p.group === f.group) && (!q || (p.name + " " + (p.team || "") + " " + (TIDX[p.team] != null ? TEAMS[TIDX[p.team]].name : "") + " " + (p.college || "")).toLowerCase().indexOf(q) >= 0);
  }).map(function (p) { var t = poolTotals(p.stats); t.act = num(p.active) || 0; return { p: p, t: t, age: ageOn(p.born, now) }; });
  var val = { att: function (r) { return r.t[main]; }, recent: function (r) { var s = r.p.stats.filter(function (x) { return x[main] > 0; })[0]; return s ? s.season * 1e5 + s[main] : 0; },
    epaPlay: function (r) { return r.t.att >= POOL_MIN_ATT ? r.t.epaPlay : -1e6 + r.t.att; }, age: function (r) { return r.p.born ? Date.parse(r.p.born) : -Infinity; }, name: function () { return 0; } }[f.sort] || function (r) { return r.t[main]; };
  return rows.sort(function (a, b) { var x = val(a), y = val(b); return (x === y ? 0 : y > x ? 1 : -1) || a.p.name.localeCompare(b.p.name); });
}
// The payload's block, with anything malformed left out.
function normPool(P) {
  var x = P && P.pool;
  if (!x || typeof x !== "object" || !Array.isArray(x.players) || !Array.isArray(x.positions) || !x.positions.length) return null;
  return Object.assign({}, x, { season: P.season, retired: Array.isArray(x.retired) ? x.retired : [], moves: (Array.isArray(x.moves) ? x.moves : []).filter(function (m) { return m && typeof m.id === "string" && typeof m.name === "string" && typeof m.week === "number"; }), players: x.players.filter(function (p) { return p && typeof p.name === "string" && POOL_ORDER.indexOf(p.group) >= 0; }).map(function (p) { return Object.assign({}, p, { stats: Array.isArray(p.stats) ? p.stats : [] }); }) });
}
// The newest headline that has the player's full name.
function headlineFor(name, events) {
  var re = new RegExp("(^|[^A-Za-z])" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z])", "i");
  return (events || []).filter(function (e) { return (e.type === "news" || (e.type === "transaction" && e.source !== TX_SOURCE)) && re.test(e.title || ""); }).sort(function (a, b) { return itemTime(b) - itemTime(a); })[0] || null;
}
// ---- reported signings (DEC-038): what a headline claims, never a roster fact ----
// True when the headline says a team signed, claimed or added this player. Questions, denials, maybes and other uses of
// the words (injury reports, contract extensions, "Rodgers claims he was...") are not. When in doubt: false.
var SIGN_HEDGE = /\?|\b(could|should|would|might|may|can|cannot|if|whether|not|no longer|never|consider(s|ed|ing)?|interest(ed)?|looking|looks|rumou?r(s|ed)?|speculation|linked|target(s|ed|ing)?|likely|unlikely|pass(es|ed)? on|decline[sd]?|refuse[sd]?|visit(s|ed|ing)?|workout|tryout|injury report|injured reserve|to ir|extension|why|what|who|how|anyone|jersey)\b|n[\u2019']t\b/i;
function claimsSigning(title, name) {
  var s = String(title || ""), at = s.toLowerCase().indexOf(String(name).toLowerCase());
  if (at < 0 || SIGN_HEDGE.test(s)) return false;
  var before = s.slice(0, at), after = s.slice(at + name.length);
  if (/[A-Za-z]$/.test(before) || /^[A-Za-z]/.test(after)) return false;
  // "Bears sign former All-Pro linebacker NAME": up to six describing words between the verb and the name
  var m = /\b(?:re-?sign|sign|add|claim)(?:s|ed|ing)?\s+((?:[^\s]+\s+){0,6})$/i.exec(before);
  if (m && !/\b(after|before|following|amid|as|of|to|from|off|with|and|for|over|than|against|that|he|his)\b|[,;:]/i.test(m[1])) return true;
  if (/^,?\s+(?:(?:is|has|will|be|been|officially|reportedly|set|expected|to|back)\s+)*(?:(?:signs?|signed|signing)\b(?!\s+(?:of|that|on)\b)|agree[sd]?\s+to\s+(?:terms|join|sign|(?:[^\s]+\s+){1,4}(?:deal|contract))\b)/i.test(after)) return true;
  if (/^,?\s+(?:(?:is|was|has|been|officially|reportedly)\s+)*claimed\s+(?:by|off)\b/i.test(after)) return true;
  // "joins" needs a team or a roster after it ("joins Christian McCaffrey in exclusive company" is not a signing)
  return /^,?\s+(?:(?:is|has|will|be|officially|reportedly|set|expected|to)\s+)*(?:joins?|joined|joining)\b/i.test(after) && (/practice squad|active roster|53-man/i.test(after) || TEAMS.some(function (t) { return after.indexOf(t.nick) >= 0; }));
}
// A signing, claim or trade of this player on nflverse's transaction list that the weekly rosters do not show yet
// (DEC-074): matched by his id, never his name. Only his newest transaction counts, and not one a roster move already has.
// squad: the team whose practice squad he signed to. Other teams can still sign him to their roster from there.
var TX_SOURCE = "nflverse-transactions";
function filedSigning(p, pool, events, now) {
  if (!pool || !pool.txDay) return null;   // the list and the rosters could not be compared
  var ti = TIDX[p.team], hit = (events || []).filter(function (e) {
    var d = e.data || {}; if (e.source !== TX_SOURCE || !p.gsisId || d.gsisId !== p.gsisId || !d.latest || d.move || ["signed", "claimed", "traded"].indexOf(d.kind) < 0) return false;
    return e.ts <= now + FUTURE_SKEW_MS && now - e.ts <= (REPORT_DAYS + 1) * 86400000 && !((p.group === "practice" || p.last === "left practice squad") && d.list === "squad" && (e.teams || [])[0] === ti);
  })[0];
  return hit ? { event: hit, late: false, filed: true, squad: (hit.data || {}).list === "squad" ? (TEAMS[(hit.teams || [])[0]] || {}).a || null : null } : null;
}
// The day the list ends his contract after the waiver his newest roster change is about: no team claimed him. Null when
// it does not say so.
function clearedOn(p, pool, events) {
  if (!pool || !pool.txDay || !p.gsisId) return null;
  var hit = (events || []).filter(function (e) { var d = e.data || {}; return e.source === TX_SOURCE && d.gsisId === p.gsisId && d.kind === "waived" && d.latest && d.move && d.cleared && (e.teams || [])[0] === TIDX[p.team]; })[0];
  return hit ? hit.data.cleared : null;
}
var REPORT_DAYS = 7, REPORT_LAG_MS = 2 * 86400000;
// The newest such headline about a listed player that his listing does not already show, or null.
// late: two days or more have passed and the roster file, read since, still does not show it.
function reportedSigning(p, pool, events, now) {
  var onList = filedSigning(p, pool, events, now); if (onList) return onList;
  if (p.namesake) return null;
  var ti = TIDX[p.team], hit = (events || []).filter(function (e) {
    if (e.source === TX_SOURCE) return false;   // those are matched by id, above
    var t = itemTime(e); if ((e.type !== "news" && e.type !== "transaction") || !(t <= now + FUTURE_SKEW_MS && now - t <= REPORT_DAYS * 86400000) || !claimsSigning(e.title, p.name)) return false;
    // already on that team's practice squad: only a move to its active roster would be news
    return !(p.group === "practice" && (e.teams || []).indexOf(ti) >= 0 && !/active roster|53-man/i.test(e.title));
  }).sort(function (a, b) { return itemTime(b) - itemTime(a); })[0];
  return hit ? { event: hit, late: now - itemTime(hit) >= REPORT_LAG_MS && Date.parse(pool.rostersAt) - itemTime(hit) >= REPORT_LAG_MS } : null;
}

// The feed's events plus the saved copy's headlines about listed players, which the feed drops within hours.
function poolNews(events, pools) {
  var out = (events || []).slice(), have = dict(); out.forEach(function (e) { if (e.id) have[e.id] = 1; });
  pools.forEach(function (x) { ((x && Array.isArray(x.headlines)) ? x.headlines : []).forEach(function (h) {
    if (!h || typeof h.title !== "string" || typeof h.ts !== "string" || have[h.id]) return; have[h.id] = 1;
    out.push({ id: h.id, type: "news", title: h.title, ts: h.ts, publisher: h.publisher, url: /^https?:\/\//.test(h.url || "") ? h.url : null, teams: (h.teams || []).map(function (a) { return TIDX[a]; }).filter(function (i) { return i != null; }), data: Array.isArray(h.workouts) ? { workouts: h.workouts } : {} });
  }); });
  return out;
}
// ---- moves ----
var PLACE_WORDS = { active: "active roster", squad: "practice squad", reserve: "reserve list" };
// What the transaction list says happened, for a move the rosters show or one they do not yet. x: {kind, from, waivedOn}.
function txText(x, team, to, fromPlace) {
  var nick = function (a) { return TIDX[a] != null ? "the " + TEAMS[TIDX[a]].nick : a; }, day = function (d) { return fmtDateUTC(Date.parse(d + "T12:00:00Z")); };
  if (x.kind === "claimed") return "Claimed off waivers by " + nick(team) + (x.from ? " from " + nick(x.from) : "") + (x.waivedOn ? ", who waived him on " + day(x.waivedOn) : "");
  if (x.kind === "traded") return "Traded to " + nick(team) + (x.from ? " by " + nick(x.from) : "");
  if (x.kind === "signed") return to === "squad" ? (x.same ? "Re-signed to " : "Signed to ") + nick(team) + "\u2019 practice squad" : (x.same ? "Re-signed by " : "Signed by ") + nick(team) + (fromPlace === "squad" && !x.from ? " from the practice squad" : "") + (x.from ? ", last with " + nick(x.from) : "");
  if (x.kind === "waived" || x.kind === "released") return (x.kind === "waived" ? "Waived by " : "Released by ") + nick(team);
  return null;
}
function moveText(m) {
  var filed = m.tx && txText(m.tx, m.team, m.to, m.kind === "promoted" ? "squad" : null); if (filed) return filed + (m.kind === "joined" && m.from && !m.tx.from ? " (last with " + m.from + ")" : "");
  if (m.kind === "joined") return "Joined " + m.team + "'s " + (PLACE_WORDS[m.to] || "roster") + (m.from ? " (last with " + m.from + ")" : m.fromPlace === "out" ? " again after being released" : "");
  if (m.kind === "promoted") return "Moved from " + m.team + "'s practice squad to its active roster";
  if (m.kind === "to squad") return "Moved to " + m.team + "'s practice squad" + (m.fromPlace ? " from its " + PLACE_WORDS[m.fromPlace] : "");
  if (m.kind === "released") return "Released by " + m.team + (m.fromPlace === "squad" ? " from the practice squad" : m.fromPlace === "active" ? " from the active roster" : m.fromPlace === "reserve" ? " from a reserve list" : "");
  if (m.kind === "retired") return "Listed as retired by " + m.team;
  return "No longer listed by " + m.team + "; no release on file";
}
// The feed's moves, newest first, each with the first-seen time the saved snapshot recorded. fresh: the snapshot (which
// lists moves) does not have it yet, so it is newer than the last saved copy.
function poolMoves(pool, saved, pos) {
  var known = dict(), have = !!(saved && Array.isArray(saved.moves));
  if (have) saved.moves.forEach(function (m) { if (m && m.id) known[m.id] = m; });
  return ((pool && pool.moves) || []).filter(function (m) { return m.pos === pos; }).map(function (m) {
    return Object.assign({}, m, { seen: m.seen || (known[m.id] && known[m.id].seen) || null, fresh: have && !known[m.id] });
  }).sort(function (a, b) { return b.week - a.week || (b.fresh ? 1 : 0) - (a.fresh ? 1 : 0) || (Date.parse(b.seen) || 0) - (Date.parse(a.seen) || 0) || a.name.localeCompare(b.name); });
}
// Transactions at a position that no roster move has yet, newest first: what happened since the last weekly rosters.
function filedMoves(pool, events, pos, now) {
  if (!pool || !pool.txDay) return [];
  return (events || []).filter(function (e) {
    var d = e.data || {}; return e.source === TX_SOURCE && !d.move && e.teams.length && e.players[0] && e.players[0].pos === pos && ["claimed", "traded", "signed", "waived", "released"].indexOf(d.kind) >= 0 && e.ts <= now + FUTURE_SKEW_MS && now - e.ts <= (REPORT_DAYS + 1) * 86400000;
  }).sort(function (a, b) { return b.ts - a.ts || a.players[0].name.localeCompare(b.players[0].name); });
}
Object.assign(NFLU, { poolNews: poolNews, claimsSigning: claimsSigning, reportedSigning: reportedSigning, filedMoves: filedMoves, moveText: moveText, poolMoves: poolMoves });
Object.assign(NFLU, { poolTotals: poolTotals, ageOn: ageOn, nextOppRule: nextOppRule, poolStatus: poolStatus, poolRows: poolRows, normPool: normPool, headlineFor: headlineFor });

// ---- the page ----
var MOVE_WEEKS = 2, MOVE_ROWS = 10;   // roster weeks, and rows, of moves shown before the button for the rest
var POOL_ROWS = 60;   // rows drawn before "Show all"
var poolF = { allMoves: false, allRows: false, group: null, sort: "att", q: "", to: "active", allFits: false, why: dict() };
var POOL_SOURCES = ["nflverse-rosters", "nflverse-players", "nflverse-player-stats", "nflverse-depth", "nflverse-transactions"];
// The list is large, so a server gives it at its own address, asked only while this page is open: at once, every 5
// minutes after that, and within 15 seconds while the server is still loading its sources. Until then: the saved copy.
var POOL_POLL_MS = 5 * 60e3, POOL_SOON_MS = 15e3, poolLive = { data: null, at: 0, tried: 0, busy: false, failed: false };
function poolReady(x) { return !!(x && x.pool && x.pool.statsKnown && x.pool.unsignedKnown); }
function fetchPool() {
  var now = Date.now(); if (!canPoll() || poolLive.busy || document.hidden || now - poolLive.tried < (poolReady(poolLive.data) ? POOL_POLL_MS : POOL_SOON_MS)) return;
  poolLive.busy = true; poolLive.tried = now;
  fetch("api/pool", { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("answered " + r.status); return r.json(); }).then(function (x) {
    if (!x || x.v !== 1 || !x.sources) throw new Error("unexpected shape");
    poolLive.failed = false; if (x.pool || !poolLive.data) { poolLive.data = x; poolLive.at = Date.now(); }
  }).catch(function () { poolLive.failed = true; }).then(function () { poolLive.busy = false; renderPool(); });
}
function buildPool() {
  var host = byId("poolView"); if (!host) return;
  var sort = el("select", { id: "uPoolSort", "aria-label": "Sort players" }, []);
  sort.addEventListener("change", function () { poolF.sort = sort.value; renderPool(); });
  var q = el("input", { type: "search", class: "u-search", id: "uPoolQ", placeholder: "Name, team or college", "aria-label": "Search players", autocomplete: "off" });
  q.addEventListener("input", function () { poolF.q = q.value; renderPool(); });
  var posSel = el("select", { id: "uPoolPos", "aria-label": "Position" }, POOL_POS.map(function (p) { var w = POS_WORDS[p][1]; return el("option", { value: p, text: w.charAt(0).toUpperCase() + w.slice(1) }); }));
  posSel.addEventListener("change", function () { poolF.sort = "att"; poolF.allRows = poolF.allFits = poolF.allMoves = false; store.set({ pos: posSel.value }); });
  var fitSel = el("select", { id: "uPoolFit", "aria-label": "Team looking for a player" }, [el("option", { value: "", text: "Whole league" })].concat(TEAMS.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (t) { return el("option", { value: t.a, text: t.name }); })));
  fitSel.addEventListener("change", function () { poolF.allFits = false; store.set({ fit: fitSel.value || null }); });
  setInterval(function () { if (store.get("view") === "pool") fetchPool(); }, POOL_SOON_MS);
  host.appendChild(el("div", { class: "u-poolhead" }, [el("h1", { text: "Free agents" }), el("span", { class: "u-badge", id: "uPoolBadge" })]));
  host.appendChild(el("p", { class: "u-poollead", id: "uPoolLead" }));
  host.appendChild(el("div", { class: "u-poolpick" }, [el("label", {}, ["Position", posSel]), el("label", {}, ["Who might sign one", fitSel])]));
  host.appendChild(el("div", { class: "u-poolbar" }, [el("div", { class: "u-seg", id: "uPoolGroups", role: "group", "aria-label": "Which players" }), q, sort]));
  host.appendChild(el("section", { id: "uPoolFitBox", class: "u-fit", "aria-label": "Team view" }));
  host.appendChild(el("section", { id: "uPoolMoves", class: "u-poolmoves", "aria-label": "Recent moves" }));
  host.appendChild(el("div", { id: "uPoolBody" }));
}
function renderPool() {
  var host = byId("poolView"); if (!host || store.get("view") !== "pool") return;
  fetchPool();
  var st = store.get(), live = poolLive.data && poolLive.data.pool ? poolLive.data : null, P = live || (D.fabric && D.fabric.pool ? D.fabric : st.payload), pool = normPool(P), now = Date.now(), body = byId("uPoolBody"), lead = byId("uPoolLead"), badge = byId("uPoolBadge"), bar = host.querySelector(".u-poolbar");
  var fr = freshness(POOL_SOURCES, live ? { payload: live, origin: "live", fetchedAt: poolLive.at, fails: poolLive.failed ? 1 : 0 } : { payload: P, origin: "snapshot" }, now);
  badge.textContent = fr.label; badge.setAttribute("data-state", fr.state); badge.title = fr.title || "";
  bar.hidden = !pool || !!st.fit;
  var fitBox = byId("uPoolFitBox"); fitBox.hidden = true; host.querySelector(".u-poolpick").hidden = !pool;
  var mvBox = byId("uPoolMoves"); mvBox.hidden = !pool;
  if (!pool) {
    var src = poolLive.data && poolLive.data.sources["nflverse-rosters"], wait = canPoll() && !poolLive.failed && (!poolLive.data || (src && src.status === "pending"));
    lead.textContent = ""; clearNode(body);
    body.appendChild(el("p", { class: "u-state " + (wait ? "u-loading" : "u-empty"), role: "status", text: wait ? "Loading the league's rosters…" : "No roster data here yet. That does not mean nobody is available: the roster file has not been read." }));
    return;
  }
  var pos = pool.positions.indexOf(st.pos) >= 0 ? st.pos : pool.positions[0], w = POS_WORDS[pos] || [pos, pos], inPos = pool.players.filter(function (p) { return p.pos === pos; });
  var count = function (g) { return inPos.filter(function (p) { return p.group === g; }).length; };
  var asOf = Date.parse(pool.rostersAt);
  lead.textContent = inPos.length + " " + w[1] + " no team has on its active roster or a reserve list. Rosters: week " + pool.rosterWeek + (isFinite(asOf) ? ", read " + new Date(asOf).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "") + ".";
  byId("uPoolPos").value = pos; byId("uPoolFit").value = st.fit || "";
  Array.prototype.forEach.call(byId("uPoolPos").options, function (o) { o.hidden = o.disabled = pool.positions.indexOf(o.value) < 0; });
  var sorts = byId("uPoolSort"); if (sorts.getAttribute("data-pos") !== pos) { clearNode(sorts); poolSorts(pos).forEach(function (s) { sorts.appendChild(el("option", { value: s[0], text: s[1] })); }); sorts.setAttribute("data-pos", pos); sorts.value = poolF.sort; }
  var groups = byId("uPoolGroups");
  keepFocus(groups, function () {
    clearNode(groups);
    [[null, "All", inPos.length]].concat(POOL_ORDER.map(function (g) { return [g, POOL_LABEL[g], count(g)]; })).forEach(function (x) {
      groups.appendChild(el("button", { type: "button", "data-fk": "pool-" + (x[0] || "all"), "aria-pressed": poolF.group === x[0] ? "true" : "false", text: x[1] + " " + x[2], onclick: function () { poolF.group = x[0]; renderPool(); } }));
    });
  });
  var evs = poolNews(st.model ? st.model.events : [], [pool, D.fabric && D.fabric.pool]);
  if (st.fit) {
    fitBox.hidden = false; mvBox.hidden = true;
    keepFocus(fitBox, function () { clearNode(fitBox); drawFit(fitBox, pool, st.fit, pos, evs, st.model ? st.model.games : [], now); });
    clearNode(body); return;
  }
  keepFocus(mvBox, function () { clearNode(mvBox); drawMoves(mvBox, pool, inPos, evs, pos, now); });
  var rows = poolRows(pool, Object.assign({}, poolF, { pos: pos }), now), more = 0, M = st.model, first = pool.season - pool.seasonsBack;
  keepFocus(body, function () {
    clearNode(body);
    if (!pool.unsignedKnown) body.appendChild(el("p", { class: "u-warnline", text: "The player list has not been read, so players unsigned all season are missing here." }));
    if (!pool.statsKnown) body.appendChild(el("p", { class: "u-warnline", text: "Season totals have not been read: blank figures mean unknown, not zero." }));
    if (!rows.length) body.appendChild(el("p", { class: "u-state u-empty", text: poolF.q ? "No " + w[0] + " here matches “" + poolF.q + "”." : "No " + w[1] + " in this group." }));
    else {
      if (!poolF.allRows && rows.length > POOL_ROWS) { more = rows.length; rows = rows.slice(0, POOL_ROWS); }
      body.appendChild(poolTable(evs, rows, pool, M, now, pos));
      if (more) body.appendChild(el("button", { type: "button", class: "u-btn", "data-fk": "pool-all", text: "Show all " + more, onclick: function () { poolF.allRows = true; renderPool(); } }));
    }
    body.appendChild(el("div", { class: "u-poolnotes" }, [
      el("h2", { text: "Reading this list" }),
      factLabel("roster-status", "nflverse-rosters"),
      el("ul", { class: "u-list" }, [
        el("li", {}, ["A team can take a player from another team's practice squad only onto its own active roster, and not once his team is its next opponent that week (from 4 p.m. Eastern six days before the game; ten days after a bye, which is not worked out here). ", el("a", { href: "https://overthecap.com/collective-bargaining-agreement/article/33/section/2/(b)/", target: "_blank", rel: "noopener", text: "League labor agreement, Article 33" }), "."]),
        el("li", { text: "The files do not show limits a team has placed on its practice-squad players, injuries of unsigned players, or whether a player wants to sign. A signing since the last transaction list, which comes out twice a day, will be missing." }),
        el("li", { text: "Moves come from one roster listing a week: two moves inside a week show as one, and a game-day call-up can look like a move to the active roster. Where the league's transaction list, through nflverse, has the same player, team and days, the move says what happened (signed, claimed, traded, waived) and when; that list leaves out practice-squad releases, call-ups and returns from a reserve list. Without a match the move says only what the rosters show. A reported signing is read from a headline's wording and is not confirmed." }),
        el("li", { text: "Totals are regular season, " + first + " to " + pool.season + "." + (pos === "QB" ? " EPA per dropback is expected points added on passes and sacks; under " + POOL_MIN_ATT + " passes it says little." : pos === "OL" || pos === "LS" ? " There are almost no statistics for this position, so the list counts weeks on an active roster instead; that is not the same as playing." : "") }),
        el("li", { text: "Unsigned all season means on no roster this season and on one in the last " + (pos === "QB" ? "two seasons." : "season.") + (inPos.some(function (p) { return p.namesake; }) ? " Headlines are not matched for players who share a name with another current player." : "") }),
        deadlineNote(pool.season, now), fitTeamsNote(pool),
        el("li", { text: "The helmet is his team, or his last one, in its colours: this project's own drawing, not a club logo." }),
        pos === "QB" && pool.retired.length ? el("li", { text: "Left out as retired, all positions: " + pool.retired.join(", ") + "." }) : null]),
      el("p", { class: "u-credit", text: "Rosters, transactions, player list and season totals: NFL data via nflverse. Depth charts: ESPN via nflverse. Not part of the forecast." })]));
  });
}
function lowerFirst(s) { return String(s).replace(/^./, function (c) { return c.toLowerCase(); }); }
function newsLink(ev, now) { return [ev.url ? el("a", { href: ev.url, target: "_blank", rel: "noopener", text: ev.title }) : ev.title, " (" + (ev.publisher || "source") + ", " + fmtRel(itemTime(ev), now, ev.dateOnly) + ")"]; }
function drawMoves(box, pool, inPos, evs, pos, now) {
  var moves = poolMoves(pool, D.fabric && D.fabric.pool, pos), first = pool.rosterWeek - MOVE_WEEKS + 1, recent = moves.filter(function (m) { return m.week >= first; }).slice(0, MOVE_ROWS), shown = poolF.allMoves ? moves : recent;
  var reps = inPos.map(function (p) { return { p: p, r: reportedSigning(p, pool, evs, now) }; }).filter(function (x) { return x.r && !x.r.filed; }), filed = filedMoves(pool, evs, pos, now);
  var ids = dict(); inPos.forEach(function (p) { ids[p.gsisId] = 1; });
  var looks = poolWorkouts(evs, now).filter(function (w) { return ids[w.id]; });
  if (!moves.length && !reps.length && !looks.length && !filed.length) { box.hidden = true; return; }
  if (looks.length) {
    box.appendChild(el("h2", { text: "Called in for a workout" }));
    box.appendChild(el("ul", { class: "u-list u-looks" }, looks.slice(0, MOVE_ROWS).map(function (w) { return el("li", {}, [helmetIcon(TIDX[w.team], false, 22), " ", el("b", { text: w.name }), " by the " + TEAMS[TIDX[w.team]].nick + ": ", newsLink(w.event, now)]); })));
    box.appendChild(el("p", { class: "u-note", text: "Reported in the last " + WORKOUT_DAYS + " days, not confirmed by a team. Many workouts are not reported, and one does not mean a signing." }));
  }
  if (!moves.length && !reps.length && !filed.length) return;
  box.appendChild(el("h2", { text: "Recent moves" }));
  if (reps.length) box.appendChild(el("ul", { class: "u-list" }, reps.map(function (x) { return el("li", {}, [el("span", { class: "u-chip is-report", text: "Reported, not confirmed" }), el("b", { text: x.p.name }), ": ", newsLink(x.r.event, now)]); })));
  if (filed.length) {
    box.appendChild(el("p", { class: "u-note", text: "On the transaction list, with no matching change in the weekly rosters:" }));
    box.appendChild(el("ul", { class: "u-list u-filed" }, filed.slice(0, poolF.allMoves ? filed.length : MOVE_ROWS).map(function (e) {
      return el("li", {}, [el("b", { text: e.players[0].name }), " " + lowerFirst(txText({ kind: e.data.kind, from: e.teams[1] != null ? TEAMS[e.teams[1]].a : null, waivedOn: e.data.waivedOn, same: e.data.same }, TEAMS[e.teams[0]].a, e.data.list)), el("span", { class: "u-note", text: " \u00b7 " + fmtDateUTC(e.ts) })]);
    })));
    if (moves.length) box.appendChild(el("p", { class: "u-note", text: "In the weekly rosters:" }));
  }
  if (shown.length) box.appendChild(el("ul", { class: "u-list" }, shown.map(function (m) {
    return el("li", {}, [el("b", { text: m.name }), " " + lowerFirst(moveText(m)), el("span", { class: "u-note", text: " week " + m.week + (m.tx ? " \u00b7 " + fmtDateUTC(Date.parse(m.tx.date + "T12:00:00Z")) : m.fresh ? " \u00b7 new since the last saved copy" : m.seen ? " \u00b7 first seen " + new Date(m.seen).toLocaleDateString([], { month: "short", day: "numeric" }) : "") })]);
  })));
  else if (!reps.length && !filed.length) box.appendChild(el("p", { class: "u-note", text: "None in the last " + MOVE_WEEKS + " roster weeks." }));
  if (moves.length > recent.length || filed.length > MOVE_ROWS) box.appendChild(el("button", { type: "button", class: "u-btn u-small", "data-fk": "pool-moves", "aria-expanded": poolF.allMoves ? "true" : "false", text: poolF.allMoves ? "Show fewer" : "Show " + (pos === "QB" ? "the whole season" : "the last " + (pool.rosterWeek - moves[moves.length - 1].week + 1) + " weeks") + " (" + moves.length + ")", onclick: function () { poolF.allMoves = !poolF.allMoves; renderPool(); } }));
}
// Trade deadlines, 4 p.m. Eastern: looked up each season (docs/NFL_DATA_SOURCE_REGISTRY.md); a season not listed says nothing.
var TRADE_DEADLINE = { 2026: "2026-11-10T21:00:00Z" };
function deadlineText(season, now) {
  var d = TRADE_DEADLINE[season]; if (!d || now < Date.parse(d)) return null;
  return "The trade deadline passed on " + new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }) + ", so teams can no longer trade for a player: they add one by signing or claiming him. Players released since then, veterans included, go through waivers first. It is the same for every team, so it does not change the order.";
}
function deadlineNote(season, now) { var t = deadlineText(season, now); return t ? el("li", { text: t }) : null; }
Object.assign(NFLU, { deadlineText: deadlineText });
function fitTeamsNote(pool) {
  var t = pool.fit && pool.fit.teams, pc = function (v) { return Math.round(v * 100) + "%"; }; if (!t || !pool.needs) return null;
  var b = t.free.wentBack, n = t.free.newTeams;
  return el("li", { text: "Most likely teams: an order, not a chance of signing. It uses injuries and roster gaps at his position, past coaches, past teams and, from week 9, the playoff race, weighted by the in-season signings of " + pool.fit.fit.join(" and ") + ". Teams he has played for are listed apart as ones he could go back to: " + pc((b.all.thisSeason + b.all.before) / b.all.n) + " of released or unsigned players who signed did that, but only " + pc((b.vets.thisSeason + b.vets.before) / b.vets.n) + " of established ones. Tested on " + pool.fit.test + " signings it had not seen: of the players who joined a new team, it had that team in its first three " + pc(n.top3) + " of the time, against " + pc(n.chance3) + " by chance, so it is usually wrong. Teams further out of the race have signed more depth players, so they move up a little; established players did not follow that, so for them it does not count. Teams marked out cannot make the playoffs. The depth chart is shown but not counted, because it added nothing to the injury and roster signals. Reported workouts and headlines then move a team by a set amount we chose: a workout counts more than reported interest. There is no record of past workouts to measure it on. It updates as rosters, injury reports and news do; coordinators and quarterbacks coaches are kept by hand (" + (pool.staffAsOf || "date unknown") + ")." });
}
// A team's helmet (07-helmets.js) as a small picture beside a name; faded when it is the team he used to be with.
function helmetIcon(ti, faded, size) {
  var s = svgEl("svg", { viewBox: "0 0 24 20", width: size || 28, height: Math.round((size || 28) * 20 / 24), class: "u-hicon" + (faded ? " is-past" : ""), "aria-hidden": "true" });
  if (ti != null) drawHelmet(s, 12, 20, ti, false, 1);
  return s;
}
function poolBio(p, age) { return [age != null ? "Age " + age : null, p.exp === 0 ? "rookie" : p.exp != null ? p.exp + (p.exp === 1 ? " season" : " seasons") : null, p.college ? p.college.split(";")[0].trim() : null].filter(Boolean).join(" \u00b7 "); }
function poolTable(evs, rows, pool, M, now, pos) {
  var cols = POOL_COLS[pos] || COL_GAMES, main = poolMain(pos);
  var tb = el("tbody"), cell = function (label, text, cls) { return el("td", { class: "u-num" + (cls ? " " + cls : ""), "data-l": label, text: text }); };
  var known = pool.statsKnown, dash = "–", tables = dict();
  rows.forEach(function (r) {
    var p = r.p, t = r.t, s = poolStatus(p, pool, M ? M.games : [], now, evs), rep = reportedSigning(p, pool, evs, now), ev = rep ? rep.event : p.namesake ? null : headlineFor(p.name, evs);
    var last = p.stats.filter(function (x) { return x[main[0]] > 0; })[0], ti = p.team != null ? TIDX[p.team] : null;
    tb.appendChild(el("tr", {}, [
      el("th", { scope: "row" }, el("div", { class: "u-who" }, [helmetIcon(ti, p.group !== "practice"), el("div", {}, [el("b", { text: p.name }), el("span", { class: "u-note", text: poolBio(p, r.age) })])])),
      el("td", { class: "u-poolst" }, [el("span", {}, [s.status, ti != null ? el("button", { type: "button", class: "u-tlink", "data-fk": "pool-t-" + p.gsisId, "aria-label": "Open " + TEAMS[ti].name + " team center", text: "Team", onclick: function () { openTeam(ti); } }) : null])].concat(
        s.notes.map(function (n) { return el("span", { class: n.warn ? "u-poolwarn" : "u-note", text: n.text }); }),
        ev ? [el("span", { class: rep ? "u-poolrep" : "u-note" }, [rep ? (rep.filed ? "On the transaction list, not in the weekly rosters: " : rep.late ? "Reported signing the roster file still does not show: " : "Reported signing, not in the roster file yet: ") : "In the news: "].concat(newsLink(ev, now)))] : [])),
      fitTeamsCell(p, pool, evs, M ? M.games : [], now, tables, poolF.why),
      el("td", { class: "u-last", "data-l": pos === "QB" ? "Last threw a pass" : "Last played", text: main[0] === "act" ? (t.act ? pool.season + ": " + t.act + (t.act === 1 ? " week" : " weeks") + " on an active roster" : "No active-roster week in " + pool.season) : last ? last.season + ": " + (main[0] === "games" ? "" : last[main[0]] + " " + main[1] + " in ") + last.games + (last.games === 1 ? " game" : " games") : known ? "No " + main[1] + " since " + (pool.season - pool.seasonsBack) : dash })].concat(
      cols.map(function (c) { var v = known || c[0] === "Active weeks" ? c[2](t) : null; return cell(c[0], v == null ? dash : String(v), c[0] === "EPA/db" && t.att < POOL_MIN_ATT ? "is-thin" : null); }))));
  });
  var span = (pool.season - pool.seasonsBack) + "–" + String(pool.season).slice(2);
  return el("table", { class: "u-table u-pool" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Player" }), el("th", { text: "Where he stands" }), el("th", { text: "Most likely teams" }), el("th", { text: pos === "QB" ? "Last threw a pass" : "Last played" })].concat(
    cols.map(function (h) { return el("th", { class: "u-num", title: h[1] + ", " + span, text: h[0] }); })))), tb]);
}
