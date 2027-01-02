// The full team page (F34, DEC-072, ?view=team&team=NYG): the team panel's sections (11-teams.js) laid out as a page, with
// the schedule, the division, statistics, the draft and the dated roster moves added. The first half is pure (tested in
// test/team.test.js). Nothing here is used by the forecast.
var MOVE_GROUPS = [["all", "All"], ["add", "Signed"], ["cut", "Cut"], ["reserve", "Reserve lists"], ["trade", "Trades"]];
var TEAM_STATS = ["pf", "pa", "o_adj", "d_adj", "o_ypp", "d_ypp", "o_3d", "d_3d", "o_rz", "d_rz", "o_sack", "d_sack", "tomargin"];
var MOVES_SHOWN = 12;

// One team's moves, newest first. moves: D.moves. Returns [{date, group, name, text}]; a move between two teams reads
// from this team's side.
function teamMoves(moves, i, group) {
  if (!moves || moves.v !== 1 || !Array.isArray(moves.rows)) return [];
  var out = [];
  moves.rows.forEach(function (r) {
    if (r[1] !== i && r[2] !== i) return;
    var code = moves.codes[r[3]] || ["other", "Move"], away = r[2] === i && r[1] !== i, o = r[2] == null ? null : TEAMS[away ? r[1] : r[2]], t = code[1], g = code[0];
    if (o) {
      if (g === "trade") t = away ? "Traded to the " + o.nick : "Came in a trade from the " + o.nick;
      else if (/^Claimed/.test(t)) { t = away ? "Claimed off waivers by the " + o.nick : t + " from the " + o.nick; if (away) g = "cut"; }
      else if (g === "add") { t = away ? "Left for the " + o.nick + " (" + t.charAt(0).toLowerCase() + t.slice(1) + ")" : t + ", from the " + o.nick; if (away) g = "other"; }
      else t += " (" + (away ? "now with the " : "before that with the ") + o.nick + ")";
    }
    if (!group || group === "all" || g === group) out.push({ date: r[0], group: g, name: r[4], text: t, id: r[5] });
  });
  return out;
}
// Every game of a team in week order: results, games to come with this page's win chance, byes, playoff games.
// games: the live model's games, for a final the page's own data does not have yet.
function teamSchedule(i, games) {
  var rows = [], weeks = {}, feed = {};
  (games || []).forEach(function (g) { if (g.gi >= 0 && g.state === "post" && num(g.awayScore) != null && num(g.homeScore) != null) feed[g.gi] = g; });
  var score = function (home, as, hs) { var me = home ? hs : as, them = home ? as : hs; return (me > them ? "W " : me < them ? "L " : "T ") + me + "–" + them; };
  (D.played || []).forEach(function (g) { if (g[0] !== i && g[1] !== i) return; var home = g[1] === i, id = pastId(g[4], g[0], g[1]); rows.push({ week: g[4] || null, neutral: neutralGame(id), opp: home ? g[0] : g[1], home: home, result: score(home, g[2], g[3]), key: id }); });
  GAMES.forEach(function (g, gi) {
    if (g[2] !== i && g[3] !== i) return; var home = g[3] === i, f = feed[gi], p = modeProb(gi);
    rows.push({ week: g[1], opp: home ? g[2] : g[3], home: home, neutral: !!g[4], date: g[5], gi: gi, result: f ? score(home, f.awayScore, f.homeScore) : null, feed: !!f, key: f ? f.key : g[0], p: f ? null : home ? p : 1 - p });
  });
  rows.forEach(function (r) { if (r.week) weeks[r.week] = 1; });
  var known = rows.every(function (r) { return r.week; });
  if (known && rows.length === 17) for (var w = 1; w <= 18; w++) if (!weeks[w]) rows.push({ week: w, bye: true });
  if (FIELD && FIELD.official) (D.post || []).forEach(function (g) {
    if (g[2] !== i && g[3] !== i) return; var home = g[3] === i, o = home ? g[2] : g[3], sb = g[1] === 4, done = g[6] != null, w = postWinner(i, o);
    rows.push({ week: 18 + g[1], key: done ? pastId(18 + g[1], g[2], g[3]) : null, opp: o, home: home, neutral: sb || !!g[4], date: g[5], result: done ? score(home, g[6], g[7]) : w != null ? (w === i ? "Won" : "Lost") : null, p: done || w != null ? null : home ? matchProb(i, o, sb || !!g[4]) : 1 - matchProb(o, i, sb || !!g[4]) });
  });
  return rows.map(function (r, k) { return [r, k]; }).sort(function (a, b) { return (a[0].week || 0) - (b[0].week || 0) || a[1] - b[1]; }).map(function (x) { return x[0]; });
}
// The division by record, then by chance to win it (tiebreakers are inside that chance).
function divisionRows(i, r, M) {
  return TM.map(function (x, t) { return t; }).filter(function (t) { return TM[t].c === TM[i].c && TM[t].d === TM[i].d; }).map(function (t) {
    var rec = recordOf(t, M), n = rec.w + rec.l + rec.t;
    return { t: t, rec: rec, pct: n ? (rec.w + rec.t / 2) / n : 0, dv: r ? r.dv[t] / r.n : null, po: r ? r.po[t] / r.n : null, wins: r ? r.sw[t] / r.n - 0.5 * BT[t] : null };
  }).sort(function (a, b) { return b.pct - a.pct || (b.dv || 0) - (a.dv || 0); });
}
// Chosen team statistics with the league rank, 1 best. Only statistics whose better direction is defined get a rank.
function teamStatRows(S, i) {
  var T = S && S.tables && S.tables.team, defs = S && S.defs && S.defs.team; if (!T || !defs) return [];
  var id = T.cols.indexOf("id"), me = T.rows.filter(function (x) { return statTeam(x[id]) === TEAMS[i].a; })[0]; if (!me) return [];
  return TEAM_STATS.map(function (k) {
    var c = T.cols.indexOf(k), d = defs.filter(function (x) { return x.id === k; })[0]; if (c < 0 || !d || me[c] == null) return null;
    var rank = d.good ? 1 + T.rows.filter(function (x) { return x[c] != null && (x[c] - me[c]) * d.good > 0; }).length : null;
    return { label: d.label, group: d.group, text: statText(me[c], d.unit), rank: rank, how: d.how };
  }).filter(Boolean);
}
Object.assign(NFLU, { teamMoves: teamMoves, teamSchedule: teamSchedule, divisionRows: divisionRows, teamStatRows: teamStatRows });

// ---- drawing ----
var teamPg = { group: "all", all: false };
function openTeamPage(i) { if (i == null || !TEAMS[i]) return; store.set({ view: "team", team: TEAMS[i].a, game: null }); ROOT.scrollTo(0, 0); }
function shortDay(s) { var t = Date.parse(s + "T12:00:00Z"); return isFinite(t) ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : s; }
// full: the page's own version, with filters; otherwise the newest few, for the panel
function movesSection(i, full) {
  var m = D.moves, nick = TEAMS[i].nick, kids = [];
  if (!m) return section("Roster moves", el("p", { class: "u-note", text: "The list of moves could not be read when this page was made. That is not the same as no moves." }), "u-moves");
  var rows = teamMoves(m, i, full ? teamPg.group : "all"), shown = full ? (teamPg.all ? rows : rows.slice(0, MOVES_SHOWN)) : rows.slice(0, 5);
  kids.push(labelNode({ kind: "reported", text: "Reported: NFL transactions via nflverse", why: "The league's own list of transactions, as nflverse publishes it. Dates only, no times." }));
  if (full) kids.push(el("div", { class: "u-seg u-mvseg", role: "group", "aria-label": "Kind of move" }, MOVE_GROUPS.map(function (g) {
    return el("button", { type: "button", "data-fk": "mv-" + g[0], "aria-pressed": teamPg.group === g[0] ? "true" : "false", text: g[1], onclick: function () { teamPg.group = g[0]; teamPg.all = false; renderTeamPage(); } }); })));
  if (!rows.length) kids.push(el("p", { class: "u-note", text: "No moves of this kind for the " + nick + " in the list." }));
  else kids.push(el("ul", { class: "u-list u-mvlist" }, shown.map(function (x) { return el("li", {}, [el("span", { class: "u-mvday", text: shortDay(x.date) }), " ", playerLink(x.id, x.name), " · " + x.text]); })));
  if (full && rows.length > MOVES_SHOWN) kids.push(el("button", { type: "button", class: "u-btn", "data-fk": "mv-more", text: teamPg.all ? "Show fewer" : "Show all " + rows.length, onclick: function () { teamPg.all = !teamPg.all; renderTeamPage(); } }));
  if (!full) kids.push(el("button", { type: "button", class: "u-btn", "data-fk": "mv-page", text: "All moves", onclick: function () { openTeamPage(i); } }));
  kids.push(el("p", { class: "u-note", text: "Through " + shortDay(m.through) + "." + (full ? " The source leaves out players activated from a reserve list, practice-squad releases and the non-football lists, so this is not a full roster history. “Signed to the roster” includes practice-squad players moving up. Before " + shortDay(m.since) + " only trades, free agents who changed teams and retirements are listed." : "") }));
  kids.push(el("p", { class: "u-credit", text: "Data: nflverse (CC BY 4.0)" }));
  return section("Roster moves", kids, "u-moves");
}
// A schedule row's last cell opens that game: its box score once played, the forecast before.
function gameLink(r, text) { var g = r.key && ((store.get("model") || {}).games || []).filter(function (x) { return r.gi != null && x.gi === r.gi; })[0], key = g ? g.key : r.key; return key ? el("button", { type: "button", class: "u-linkb", "data-fk": "gl-" + key, title: r.result ? "Box score and scoring plays" : "This game's forecast", text: text, onclick: function () { openGame(key); } }) : text; }
function teamLink(t, text) { return el("button", { type: "button", class: "u-linkb", "data-fk": "tl-" + t, text: text || TEAMS[t].name, onclick: function () { openTeamPage(t); } }); }
function table(head, rows, cls) { return el("div", { class: "u-tscroll" }, el("table", { class: "u-table" + (cls ? " " + cls : "") }, [el("thead", {}, el("tr", {}, head.map(function (h, k) { return el("th", { class: k ? "u-num" : null, text: h }); }))), el("tbody", {}, rows)])); }
function scheduleSection(i, M) {
  var rows = teamSchedule(i, M && M.games), fed = rows.some(function (r) { return r.feed; });
  var tr = rows.map(function (r) {
    if (r.bye) return el("tr", {}, [el("td", { text: r.week + "" }), el("td", { class: "u-note", text: "Bye" }), el("td", { text: "" })]);
    return el("tr", {}, [el("td", { text: r.week == null ? "–" : r.week > 18 ? weekName(r.week) : String(r.week) }),
      el("td", {}, [(r.neutral ? "vs " : r.home ? "vs " : "at "), teamLink(r.opp, TEAMS[r.opp].nick), r.neutral ? " (neutral)" : ""]),
      el("td", { class: "u-num" }, gameLink(r, r.result || (r.p == null ? "–" : shareText(r.p) + " to win" + (r.date ? ", " + r.date : ""))))]);
  });
  return section("Schedule", [table(["Week", "Opponent", "Result or chance"], tr, "u-sched"), el("p", { class: "u-note", text: "Choose a result for its box score. Percentages are this page's estimates; where a betting line is posted they come from it." + (fed ? " A score that has just come in is from the live feed." : "") })]);
}
function divisionSection(i, r, M) {
  return section(TEAMS[i].div + " standings", [table(["Team", "Record", "Proj. wins", "Division", "Playoffs"], divisionRows(i, r, M).map(function (x) {
    return el("tr", { class: x.t === i ? "is-me" : null }, [el("td", {}, x.t === i ? el("b", { text: TEAMS[x.t].nick }) : teamLink(x.t, TEAMS[x.t].nick)), el("td", { class: "u-num", text: recStr(x.rec) }), el("td", { class: "u-num", text: x.wins == null ? "…" : x.wins.toFixed(1) }), el("td", { class: "u-num", text: chanceText(x.t, "dv", x.dv) }), el("td", { class: "u-num", text: chanceText(x.t, "po", x.po) })]); })),
    el("p", { class: "u-note", text: "Teams level on record are in order of their chance to win the division." })]);
}
function teamStatsSection(i) {
  var rows = teamStatRows(D.stats, i); if (!rows.length) return section("Season statistics", el("p", { class: "u-note", text: "No statistics are saved for this team." }));
  return section("Season statistics", [table(["", "Value", "Rank"], rows.map(function (x) { return el("tr", { title: x.how || null }, [el("td", { text: x.label + (x.group && !/Results/.test(x.group) && !/allowed|against/i.test(x.label) ? " (" + x.group.toLowerCase() + ")" : "") }), el("td", { class: "u-num", text: x.text }), el("td", { class: "u-num", text: x.rank ? "#" + x.rank : "–" })]); })),
    el("p", { class: "u-note", text: "Through week " + D.stats.through + ". Rank 1 is best of 32." }), el("button", { type: "button", class: "u-btn", "data-fk": "tp-stats", text: "All statistics", onclick: function () { store.set({ view: "stats", stat: "teams", team: null }); ROOT.scrollTo(0, 0); } })]);
}
function draftSection(i, r) {
  var own = D.owners && D.owners[i], pl = draftPlace(i, r), at = pl.at, set = pl.set;   // 29-offseason.js
  // once every simulated season gives the same place, the results have settled it: no average, and no label of an estimate
  var kids = set ? [el("p", {}, ["Their own first-round pick is No. ", el("b", { text: String(at) }), ", by this page's working-out of the order."])] : [estimateLabel("From this page's simulation."), el("p", {}, ["Their own first-round pick lands at No. ", el("b", { text: (r.draftSum[i] / r.n).toFixed(1) }), " on average. No. 1: " + shareText(r.pick1[i] / r.n) + ". Top five: " + shareText(r.top5[i] / r.n) + "."])];
  if (own != null && own !== i && TEAMS[own]) kids.push(el("p", { text: "That pick now belongs to the " + TEAMS[own].nick + "." }));
  var got = (D.owners || []).map(function (o, t) { return o === i && t !== i ? TEAMS[t].nick : null; }).filter(Boolean);
  if (got.length) kids.push(el("p", { text: "They also hold the first-round pick of the " + got.join(" and the ") + "." }));
  if (D.owners) kids.push(el("p", { class: "u-note", text: "Who owns which pick: as of " + (D.ownersAsOf || "the last update") + "." }));
  return section("Next draft", kids);
}
function divisionTrend(i, r) {
  var H = D.history; if (!H || !H.dv) return null;
  var pts = H.weeks.map(function (w, k) { return ["Wk " + w, H.dv[k][i]]; }); if (r) pts.push(["Now", r.dv[i] / r.n]);
  return section("Division chance by week", [sparkline(pts, TEAMS[i].name + " division chance by week"), el("p", { class: "u-note", text: "Worked out the same way as the playoff chance by week." })]);
}
function buildTeamPage() {
  var host = byId("teamView"); if (!host) return;
  var sel = el("select", { id: "uTeamPick" }, TEAMS.map(function (t, i) { return [t.name, i]; }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).map(function (x) { return el("option", { value: TEAMS[x[1]].a, text: x[0] }); }));
  sel.addEventListener("change", function () { teamPg.all = false; store.set({ team: sel.value }); ROOT.scrollTo(0, 0); });
  host.appendChild(el("div", { class: "u-poolpick" }, el("label", {}, ["Team", sel])));
  host.appendChild(el("div", { id: "uTeamPage" }));
}
// The team a visitor most likely wants when the address names none: the one in focus, else the simulator's.
function defaultTeam() {
  var f = store.get("focus"); if (f && TIDX[f] != null) return f;
  try { var s = JSON.parse(ROOT.localStorage.getItem("nfl-picks-2026") || "null"); if (s && TEAMS[s.f]) return TEAMS[s.f].a; } catch (e) { /* storage blocked */ }
  return "NYG";
}
var teamPgKey = "";
function renderTeamPage() {
  var host = byId("uTeamPage"), st = store.get(); if (!host || st.view !== "team") return;
  if (!st.team) { setQuietly(store, { team: defaultTeam() }); return; }
  var i = TIDX[st.team], M = st.model, r = st.sim && st.sim.r, open = {}, same = teamPgKey === st.team; teamPgKey = st.team;
  if (same) Array.prototype.forEach.call(host.querySelectorAll("details[open]>summary"), function (s) { open[s.textContent] = 1; });
  byId("uTeamPick").value = st.team; document.title = TEAMS[i].name + " · NFL Universe";
  keepFocus(host, function () {
    clearNode(host);
    try {
      var all = el("div"), head = el("div", { class: "u-tphead" }), cols = el("div", { class: "u-tpcols" }), secs = [];
      renderTeamCenter(i, all, true);
      Array.prototype.slice.call(all.childNodes).forEach(function (n) { if (n.tagName === "SECTION") secs.push(n); else if (!secs.length) head.appendChild(n); });
      for (var lead = r && seasonOver(i) ? secs.filter(function (s) { return /^u-(run|review|ahead)$/.test(s.id); }).length : 1; lead > 0; lead--) { var first = secs.shift(); if (first) cols.appendChild(first); }
      [divisionSection(i, r, M), scheduleSection(i, M), movesSection(i, true), teamStatsSection(i)].forEach(function (s) { cols.appendChild(s); });
      secs.forEach(function (s) { cols.appendChild(s); });
      var dt = divisionTrend(i, r); if (dt && !seasonOver(i)) cols.appendChild(dt); if (r && !seasonOver(i)) cols.appendChild(draftSection(i, r));
      var fo = followSection(i); if (fo) cols.appendChild(fo);
      host.appendChild(head); host.appendChild(cols);
    } catch (e) { uReport("team page", e); host.appendChild(el("p", { class: "u-state u-error", text: "This page could not be drawn (" + (e && e.message || e) + ")." })); }
    Array.prototype.forEach.call(host.querySelectorAll("details>summary"), function (s) { if (open[s.textContent]) s.parentNode.open = true; });
  });
}
