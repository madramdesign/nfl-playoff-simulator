// Game detail drawer (?game=<id>, DEC-028): score with records and the line score, then three tabs. Summary: the
// win-probability chart, every scoring play, top performers, the quarterbacks side by side, team statistics, drives,
// division standings and game information. Box score: each team's player tables. Forecast and odds: the line with its
// source, weather with credit, every model's number and what the game is worth. Play-by-play and box scores come from
// /api/game/<id> (ESPN's game summary, read only on the owner's computer: DEC-006); without it those tabs say so.
var gameDetailCache = Object.create(null), gameTabs = Object.create(null), gameBoxSide = Object.create(null);
var GAME_TABS = [["summary", "Summary"], ["box", "Box score"], ["forecast", "Forecast and odds"], ["preview", "Matchup"]];
function findGame(key) {
  var M = store.get("model");
  if (M && M.gameByKey[key]) return M.gameByKey[key];
  for (var gi = 0; gi < GAMES.length; gi++) if (GAMES[gi][0] === key) return mergeGame(gi, null);
  return pastGame(key);
}
// A finished game of this season the page's own results hold (DEC-077): D.played, and the playoff games in D.post. Its id
// is nflverse's, "2026_07_NYG_PHI". Its plays and box score come from /api/past/<id>.
var NVID = TEAMS.map(function (t) { var u = ((typeof UT !== "undefined" && UT && UT.teams) || []).filter(function (x) { return x.a === t.a; })[0]; return (u && u.nv) || t.a; });
function seasonOf() { return D.season || +(String((GAMES[0] || [])[0]).match(/^\d{4}/) || [0])[0] || (D.stats && D.stats.season) || null; }
function pastId(week, a, h) { var y = seasonOf(); return y && week ? y + "_" + (week < 10 ? "0" : "") + week + "_" + NVID[a] + "_" + NVID[h] : null; }
// Was this game at a neutral site? By the schedule (D.sched); the results themselves do not say.
function neutralGame(id) { return !!id && (D.sched || []).some(function (r) { return r[0] === id && !!r[2]; }); }
function pastGame(key) {
  var hit = null, make = function (week, a, h, as, hs, neutral, date) { var id = pastId(week, a, h); if (id && id === key) hit = Object.assign(mergeGame(-1, { id: id, week: week, away: TEAMS[a].a, home: TEAMS[h].a, state: "post", awayScore: as, homeScore: hs, period: 4 }), { past: true, gid: id, neutral: !!neutral, dateLabel: date || null }); };
  (D.played || []).forEach(function (g) { make(g[4], g[0], g[1], g[2], g[3], neutralGame(key)); });
  (D.post || []).forEach(function (g) { if (g[6] != null) make(18 + g[1], g[2], g[3], g[6], g[7], g[4] || g[1] === 4, g[5]); });
  return hit;
}

// ---- pure parts ----
// The tab to show: the one chosen for this game, else Forecast before kickoff and Summary once it has started.
function gameTabFor(x, chosen) {
  if (GAME_TABS.some(function (t) { return t[0] === chosen; })) return chosen;
  return x && x.state !== "pre" ? "summary" : "forecast";
}
function boxCol(g, label) { return g && Array.isArray(g.labels) ? g.labels.indexOf(label) : -1; }
function boxGroup(groups, key) { return (groups || []).filter(function (g) { return g.key === key; })[0] || null; }
function cellNum(v) { var n = parseFloat(String(v == null ? "" : v).replace(/,/g, "")); return isFinite(n) ? n : null; }
// The game's leaders, worked out from both teams' tables: passing, rushing and receiving yards, and touchdowns from
// scrimmage (rushing plus receiving, per player). Each: {label, value, name, side}.
function topPerformers(box) {
  if (!box) return [];
  var out = [], sides = ["away", "home"];
  [["passing", "YDS", "Pass yds"], ["rushing", "YDS", "Rush yds"], ["receiving", "YDS", "Rec yds"]].forEach(function (c) {
    var best = null;
    sides.forEach(function (s) {
      var g = boxGroup(box[s], c[0]), k = boxCol(g, c[1]);
      if (k < 0) return;
      g.rows.forEach(function (r) { var v = cellNum(r.stats[k]); if (v != null && (!best || v > best.value)) best = { label: c[2], value: v, name: r.name, side: s }; });
    });
    if (best) out.push(best);
  });
  var td = null;
  sides.forEach(function (s) {
    var per = Object.create(null);
    ["rushing", "receiving"].forEach(function (key) {
      var g = boxGroup(box[s], key), k = boxCol(g, "TD");
      if (k >= 0) g.rows.forEach(function (r) { var v = cellNum(r.stats[k]); if (v) per[r.name] = (per[r.name] || 0) + v; });
    });
    Object.keys(per).forEach(function (n) { if (!td || per[n] > td.value) td = { label: "Scrimmage TD", value: per[n], name: n, side: s }; });
  });
  if (td) out.push(td);
  return out;
}
// Each team's main passer: the first row of its passing table, with the columns the matchup shows.
function passerLine(groups) {
  var g = boxGroup(groups, "passing");
  if (!g || !g.rows.length) return null;
  var r = g.rows[0], at = function (l) { var k = boxCol(g, l); return k < 0 ? null : r.stats[k]; };
  return { name: r.name, jersey: r.jersey || null, cmp: at("C/ATT"), yds: at("YDS"), td: at("TD"), int: at("INT"), rtg: at("RTG") };
}
// "24:59" -> seconds; "3-10" -> 0.3; anything else its number.
function statValue(key, v) {
  var s = String(v == null ? "" : v);
  if (key === "possessionTime") { var m = s.match(/^(\d+):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : null; }
  if (/Eff$|redZone/i.test(key)) { var e = s.match(/^(\d+)[-\/](\d+)$/); return e ? (+e[2] ? +e[1] / +e[2] : 0) : null; }
  if (key === "totalPenaltiesYards") { var p = s.match(/^(\d+)-/); return p ? +p[1] : null; }
  return cellNum(s);
}
var KEY_TEAM_STATS = [["totalYards", "Total yards"], ["possessionTime", "Possession"], ["firstDowns", "First downs"], ["thirdDownEff", "3rd down"],
  ["redZoneAttempts", "Red zone"], ["turnovers", "Turnovers"], ["totalPenaltiesYards", "Penalties"]];
// The team statistics the summary compares, each with both values as given and the away side's share for its bar
// (null when either side is not a number).
function keyTeamStats(stats) {
  var by = Object.create(null); (stats || []).forEach(function (s) { by[s.key] = s; });
  return KEY_TEAM_STATS.filter(function (k) { return by[k[0]]; }).map(function (k) {
    var s = by[k[0]], a = statValue(k[0], s.away), h = statValue(k[0], s.home);
    return { key: k[0], label: k[1], away: s.away, home: s.home, share: a != null && h != null && a + h > 0 ? a / (a + h) : null };
  });
}
// A team's division by this page's own records (resultGames), best first: [{i, w, l, t, pct}].
function divisionTable(team, M) {
  var T = TEAMS[team];
  if (!T) return [];
  return TEAMS.filter(function (u) { return u.c === T.c && u.d === T.d; }).map(function (u) {
    var r = recordOf(u.i, M), n = r.w + r.l + r.t;
    return { i: u.i, w: r.w, l: r.l, t: r.t, pct: n ? (r.w + r.t / 2) / n : 0 };
  }).sort(function (a, b) { return b.pct - a.pct || b.w - a.w || TEAMS[a.i].a.localeCompare(TEAMS[b.i].a); });
}
NFLU.gameTabFor = gameTabFor; NFLU.topPerformers = topPerformers; NFLU.passerLine = passerLine; NFLU.statValue = statValue; NFLU.keyTeamStats = keyTeamStats; NFLU.divisionTable = divisionTable;

// ---- drawing ----
function wpChart(series, homeA) {
  var W = 320, H = 120, ml = 30, mr = 8, mt = 8, mb = 18, n = series.length;
  var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "u-spark", role: "img", "aria-label": homeA + " win chance after each play" });
  var X = function (k) { return ml + (W - ml - mr) * (n > 1 ? k / (n - 1) : 1); }, Y = function (v) { return mt + (H - mt - mb) * (1 - v); };
  [0, 0.5, 1].forEach(function (v) { svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: Y(v), y2: Y(v), class: v === 0.5 ? "u-axis0" : "u-grid" })); svg.appendChild(svgEl("text", { x: ml - 4, y: Y(v) + 4, "text-anchor": "end", class: "u-tick", text: Math.round(v * 100) + "%" })); });
  svg.appendChild(svgEl("polyline", { points: series.map(function (p, k) { return X(k).toFixed(1) + "," + Y(p.home).toFixed(1); }).join(" "), class: "u-sparkline" }));
  var lastP = series[n - 1];
  svg.appendChild(svgEl("circle", { cx: X(n - 1), cy: Y(lastP.home), r: 4, class: "u-sparknow" }, [svgEl("title", { text: "Play " + (lastP.play != null ? lastP.play : n) + ": " + homeA + " " + fmtPct(lastP.home) })]));
  svg.appendChild(svgEl("text", { x: W - mr, y: H - 4, "text-anchor": "end", class: "u-tick", text: n + " plays" }));
  return svg;
}
function lineScoreTable(ls, x) {
  var n = Math.max(ls.away.length, ls.home.length);
  if (!n) return null;
  var head = [el("th", { text: "" })], per = function (k) { return k < 4 ? String(k + 1) : k === 4 ? "OT" : "OT" + (k - 3); };
  for (var k = 0; k < n; k++) head.push(el("th", { class: "u-num", text: per(k) }));
  head.push(el("th", { class: "u-num", text: "T" }));
  var row = function (side, team, score) {
    var cells = [el("td", { text: teamAbbr(team) })];
    for (var k = 0; k < n; k++) cells.push(el("td", { class: "u-num", text: ls[side][k] != null ? String(ls[side][k]) : "–" }));
    cells.push(el("td", { class: "u-num u-lstot", text: score != null ? String(score) : "–" }));
    return el("tr", {}, cells);
  };
  return el("table", { class: "u-table u-lscore", "aria-label": "Points by quarter" }, [el("thead", {}, el("tr", {}, head)),
    el("tbody", {}, [row("away", x.away, x.awayScore), row("home", x.home, x.homeScore)])]);
}
function tableWrap(t) { return el("div", { class: "u-tblwrap" }, t); }
function sideAbbr(x, s) { return teamAbbr(s === "home" ? x.home : x.away); }

function summaryPane(host, x, d) {
  var homeA = teamAbbr(x.home);
  if (Array.isArray(d.winProb) && d.winProb.length > 1 && d.winProb.every(function (p) { return typeof p.home === "number" && p.home >= 0 && p.home <= 1; }))
    host.appendChild(section("Win probability", [wpChart(d.winProb, homeA), el("p", { class: "u-note", text: "The " + TEAMS[x.home].nick + "' chance after each play, " + (d.source === "nflverse-pbp" ? "from nflverse's model, which starts from the betting line: an estimate." : "from ESPN's game feed.") })]));
  if (Array.isArray(d.scoring) && d.scoring.length) host.appendChild(section("Scoring plays", el("ol", { class: "u-plays" }, d.scoring.map(function (s) {
    return el("li", {}, [el("span", { class: "u-pwhen", text: "Q" + s.period + (s.clock ? " " + s.clock : "") }),
      el("span", { class: "u-pscore", text: s.awayScore != null ? s.awayScore + "–" + s.homeScore : "" }),
      el("span", {}, [el("b", { text: (s.team || "") + " " }), s.text]),
      s.kind ? el("span", { class: "u-chip", title: s.label || "", text: s.kind }) : null]);
  }))));
  var tp = topPerformers(d.box);
  if (tp.length) host.appendChild(section("Top performers", el("div", { class: "u-perf" }, tp.map(function (p) {
    return el("div", {}, [el("span", { class: "u-note", text: p.label }), el("b", { text: String(p.value) }), el("span", { text: p.name + " · " + sideAbbr(x, p.side) })]);
  }))));
  var qa = passerLine(d.box && d.box.away), qh = passerLine(d.box && d.box.home);
  if (qa && qh) {
    var rows = [["C/ATT", "cmp"], ["Pass yds", "yds"], ["TD", "td"], ["INT", "int"], ["Rating", "rtg"]];
    host.appendChild(section("Quarterbacks", el("table", { class: "u-table u-qbm" }, [
      el("thead", {}, el("tr", {}, [el("th", { text: qa.name + " · " + sideAbbr(x, "away") }), el("th", { text: "" }), el("th", { class: "u-num", text: qh.name + " · " + sideAbbr(x, "home") })])),
      el("tbody", {}, rows.map(function (r) { return el("tr", {}, [el("td", { text: qa[r[1]] || "–" }), el("td", { class: "u-note", text: r[0] }), el("td", { class: "u-num", text: qh[r[1]] || "–" })]); }))])));
  }
  var ks = keyTeamStats(d.teamStats);
  if (ks.length) {
    var kids = [el("div", { class: "u-tstats" }, ks.map(function (k) {
      return el("div", { class: "u-tstat" }, [el("span", { text: k.away || "–" }),
        el("div", {}, [el("span", { class: "u-note", text: k.label }), k.share != null ? el("div", { class: "u-tbar", role: "img", "aria-label": k.label + ": " + sideAbbr(x, "away") + " " + k.away + ", " + sideAbbr(x, "home") + " " + k.home },
          [el("i", { style: { width: (k.share * 100).toFixed(1) + "%" } })]) : null]),
        el("span", { class: "u-num", text: k.home || "–" })]);
    }))];
    if (d.teamStats.length > ks.length) kids.push(el("details", { class: "u-more" }, [el("summary", { text: "All team statistics (" + d.teamStats.length + ")" }),
      el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "" }), el("th", { class: "u-num", text: sideAbbr(x, "away") }), el("th", { class: "u-num", text: sideAbbr(x, "home") })])),
        el("tbody", {}, d.teamStats.map(function (s) { return el("tr", {}, [el("td", { text: s.label }), el("td", { class: "u-num", text: s.away || "–" }), el("td", { class: "u-num", text: s.home || "–" })]); }))])]));
    host.appendChild(section("Team stats", kids));
  }
  if (Array.isArray(d.drives) && d.drives.length) host.appendChild(section("Drives", el("details", { class: "u-more" }, [el("summary", { text: "All drives (" + d.drives.length + ")" }),
    tableWrap(el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, ["Q", "Team", "Result", "Plays", "Yards", "Time"].map(function (h, k) { return el("th", { class: k > 2 ? "u-num" : null, text: h }); }))),
      el("tbody", {}, d.drives.map(function (r) { return el("tr", { class: r.score ? "is-sel" : "" }, [el("td", { text: r.period != null ? "Q" + r.period : "" }), el("td", { text: r.team }), el("td", { text: r.result }),
        el("td", { class: "u-num", text: r.plays != null ? String(r.plays) : "–" }), el("td", { class: "u-num", text: r.yards != null ? String(r.yards) : "–" }), el("td", { class: "u-num", text: r.time || "–" })]); }))]))])));
  standingsSection(host, x);
  infoSection(host, x, d.info);
}
function standingsSection(host, x) {
  var M = store.get("model"), A = TEAMS[x.away], H = TEAMS[x.home];
  if (!A || !H) return;
  var same = A.c === H.c && A.d === H.d, list = same ? [x.home] : [x.away, x.home];
  host.appendChild(section(same ? H.div : "Division standings", list.map(function (t) {
    return el("table", { class: "u-table u-dstand" }, [el("thead", {}, el("tr", {}, [el("th", { text: same ? "" : TEAMS[t].div }), el("th", { class: "u-num", text: "W" }), el("th", { class: "u-num", text: "L" }), el("th", { class: "u-num", text: "T" })])),
      el("tbody", {}, divisionTable(t, M).map(function (r) { return el("tr", { class: r.i === x.away || r.i === x.home ? "is-sel" : "" }, [el("td", { text: TEAMS[r.i].name }),
        el("td", { class: "u-num", text: String(r.w) }), el("td", { class: "u-num", text: String(r.l) }), el("td", { class: "u-num", text: String(r.t) })]); }))]);
  }).concat([el("p", { class: "u-note", text: "By record, from this page's results; not the NFL's tiebreakers." })])));
}
function infoSection(host, x, info) {
  var i = info || {}, venue = i.venue || (x.venue && x.venue.name), city = i.city || (x.venue && x.venue.city);
  var rows = [["Kickoff", x.kickoff ? fmtKick(x.kickoff) : x.dateLabel], ["Stadium", [venue, city].filter(Boolean).join(", ")], ["TV", i.broadcast || x.broadcast],
    ["Attendance", i.attendance != null ? Number(i.attendance).toLocaleString() : null],
    ["Weather", i.weather && (i.weather.tempF != null || i.weather.text) ? [i.weather.tempF != null ? i.weather.tempF + "°F" : null, i.weather.text].filter(Boolean).join(", ") : null]];
  var off = (i.officials || []).slice().sort(function (a, b) { return (a.position === "Referee" ? 0 : 1) - (b.position === "Referee" ? 0 : 1); });
  // the referee by name, then the rest of the crew (DEC-085)
  if (off.length && off[0].position === "Referee") rows.push(["Referee", off.shift().name]);
  if (off.length) rows.push(["Officials", off.map(function (o) { return o.name + (o.position ? " (" + o.position + ")" : ""); }).join(", ")]);
  rows = rows.filter(function (r) { return r[1]; });
  if (rows.length) host.appendChild(section("Game info", el("dl", { class: "u-ginfo" }, rows.map(function (r) { return [el("dt", { text: r[0] }), el("dd", { text: r[1] })]; }))));
}
function boxPane(host, x, d) {
  var key = x.id || String(x.gi), side = gameBoxSide[key] === "home" ? "home" : "away";
  var bar = el("div", { class: "u-chiprow", role: "group", "aria-label": "Team" }, ["away", "home"].map(function (s) {
    return el("button", { type: "button", class: "u-chipbtn", "aria-pressed": s === side ? "true" : "false", text: TEAMS[s === "home" ? x.home : x.away].name,
      onclick: function () { gameBoxSide[key] = s; clearNode(host); boxPane(host, x, d); } });
  }));
  host.appendChild(bar);
  (d.box[side] || []).forEach(function (g) {
    host.appendChild(section(g.title, tableWrap(el("table", { class: "u-table u-box" }, [
      el("thead", {}, el("tr", {}, [el("th", { text: "" })].concat(g.labels.map(function (l) { return el("th", { class: "u-num", text: l }); })))),
      el("tbody", {}, g.rows.map(function (r) { return el("tr", {}, [el("td", { text: r.name + (r.jersey ? " #" + r.jersey : "") })].concat(r.stats.map(function (c) { return el("td", { class: "u-num", text: c }); }))); })
        .concat(g.totals && g.rows.length > 1 ? [el("tr", { class: "u-boxtot" }, [el("td", { text: "Team" })].concat(g.totals.map(function (c) { return el("td", { class: "u-num", text: c }); })))] : []))]))));
  });
}

function renderGameDetail(key, body) {
  var x = findGame(key);
  if (!x) { body.appendChild(el("p", { class: "u-state u-empty", text: "That game is not in the current data." })); return; }
  var M = store.get("model"), A = TEAMS[x.away], Hh = TEAMS[x.home], hp = gameHomeProb(x);
  body.appendChild(el("div", { class: "u-dhead" }, [el("div", {}, [
    el("h2", { id: "u-drawer-title", text: A.name + " at " + Hh.name }),
    el("p", { class: "u-sub", text: [x.week != null ? weekName(x.week) : null, x.kickoff ? fmtKick(x.kickoff) : x.dateLabel, x.venue && x.venue.name ? x.venue.name + (x.venue.city ? ", " + x.venue.city : "") : null, x.neutral ? "neutral site" : null, x.broadcast].filter(Boolean).join(" · ") })])]));
  var live = x.state === "in" && isLiveGame(x), rec = function (t) { return x.past ? null : el("small", { class: "u-rec", text: recStr(recordOf(t, M)) }); };
  body.appendChild(el("div", { class: "u-score is-" + (x.state === "in" && !live ? "stalein" : x.state) }, [
    el("div", {}, [el("b", { text: A.a }), rec(x.away), x.state !== "pre" && x.awayScore != null ? el("span", { text: String(x.awayScore) }) : null]),
    el("div", { class: "u-scorestate" }, [live ? el("span", { class: "u-livedot", "aria-hidden": "true" }) : null, gameStateLabel(x)]),
    el("div", {}, [el("b", { text: Hh.a }), rec(x.home), x.state !== "pre" && x.homeScore != null ? el("span", { text: String(x.homeScore) }) : null])]));
  var lsHost = el("div", { class: "u-lshost" });
  body.appendChild(lsHost);
  // a score with no clock (The Odds API, DEC-027): where it came from and when, in words (the card's tag is a tooltip)
  if (x.state === "in" && x.clockKnown === false) body.appendChild(el("p", { class: "u-note", text: noClockTitle(x) }));
  // past kickoff and still listed as not started: why, in words (the card's tag is a tooltip)
  if (kickoffPassed(x)) body.appendChild(el("p", { class: "u-note", text: kickoffTag(liveScoresOff({ payload: store.get("payload"), origin: store.get("origin") })).title }));
  if (x.situation && x.situation.text) body.appendChild(el("p", { class: "u-note", text: "Situation: " + x.situation.text + (x.situation.possession ? " · " + x.situation.possession + " ball" : "") + (x.situation.redZone ? " · red zone" : "") }));
  // both teams' chances, the favorite first
  if (hp != null) {
    var first = hp >= 0.5 ? [Hh, hp, A, 1 - hp] : [A, 1 - hp, Hh, hp];
    body.appendChild(el("p", {}, [el("b", { text: first[0].nick + " " + fmtPct(first[1]) }), " to win, " + first[2].nick + " " + fmtPct(first[3]) + " (" + gameProbSource(x, live) + ")"]));
  }
  // the tabs: switching shows and hides panes, so a loaded box score is not fetched again
  var tab = gameTabFor(x, gameTabs[key]), panes = {}, buttons = {};
  var pick = function (id, chosen) {
    if (chosen) gameTabs[key] = id;   // only the viewer's own choice is kept: a drawing made before the game started must not pin Forecast
    GAME_TABS.forEach(function (t) { panes[t[0]].hidden = t[0] !== id; buttons[t[0]].setAttribute("aria-selected", t[0] === id ? "true" : "false"); buttons[t[0]].tabIndex = t[0] === id ? 0 : -1; });
  };
  var bar = el("div", { class: "u-gtabs", role: "tablist", "aria-label": "Game view" });
  GAME_TABS.forEach(function (t) {
    buttons[t[0]] = el("button", { type: "button", role: "tab", class: "u-gtab", id: "u-gtab-" + t[0], "aria-controls": "u-gpane-" + t[0], text: t[1], onclick: function () { pick(t[0], true); },
      onkeydown: function (e) {
        var k = GAME_TABS.map(function (u) { return u[0]; }).filter(function (u) { return !buttons[u].hidden; }), at = k.indexOf(t[0]), to = e.key === "ArrowRight" ? k[(at + 1) % k.length] : e.key === "ArrowLeft" ? k[(at + k.length - 1) % k.length] : null;
        if (to) { e.preventDefault(); pick(to, true); buttons[to].focus(); }
      } });
    bar.appendChild(buttons[t[0]]);
    panes[t[0]] = el("div", { role: "tabpanel", id: "u-gpane-" + t[0], "aria-labelledby": "u-gtab-" + t[0], class: "u-gpane" });
  });
  body.appendChild(bar);
  GAME_TABS.forEach(function (t) { body.appendChild(panes[t[0]]); });
  if (x.past) buttons.forecast.hidden = true; else forecastPane(panes.forecast, x, live);
  // what the two teams are like today says nothing true about a game that is over
  if (x.past || x.state === "post") { buttons.preview.hidden = true; if (tab === "preview") tab = "summary"; }
  else { try { matchupInto(panes.preview, x.away, x.home); } catch (e) { uReport("matchup", e); panes.preview.appendChild(el("p", { class: "u-state u-error", text: "This comparison could not be drawn." })); } }
  pick(x.past && tab === "forecast" ? "summary" : tab);
  loadGameDetail(x, { linescore: lsHost, summary: panes.summary, box: panes.box });
}

function forecastPane(host, x, live) {
  var A = TEAMS[x.away], Hh = TEAMS[x.home];
  // both in-game numbers side by side when the feed gives its own, so the gap between them is visible
  if (live && x.gi >= 0 && x.winProb && num(x.winProb.home) != null) host.appendChild(el("p", { class: "u-note", text: "This page's own in-game model (score, time left, pregame line) gives the " + Hh.nick + " " + fmtPct(pageLiveProb(x)) + "; the feed's chance is the one used in the simulation." }));
  var lt = lineText(x), kids = [el("p", { text: lt.text }), lt.src ? el("p", { class: "u-note", text: "Source: " + lt.src }) : null];
  var o = x.odds;
  if (o && o.homeProb && (o.homeProb.current != null)) kids.push(el("p", { class: "u-note", text: "Home win chance from the moneyline: " + (o.homeProb.open != null ? fmtPct(o.homeProb.open) + " at open → " : "") + fmtPct(o.homeProb.current) + (o.homeProb.open != null ? " now" : "") + "." }));
  var mv = gameLineMove(x); if (mv && !o) kids.push(el("p", { class: "u-note", text: "Movement: " + mv.text + "." }));
  // the consensus across books (The Odds API) and, on the local server only, each book's own line
  var mk = marketText(x.market, teamAbbr(x.home));
  if (mk) kids.push(el("p", { class: "u-market" }, [mk + " ", el("span", { class: "u-note", text: "The Odds API, " + fmtAge(Math.max(0, (Date.now() - x.market.at) / 1000)) + " old." })]));
  if (x.books && x.books.length) {
    var ml = function (v) { return v == null ? "–" : (v > 0 ? "+" : "") + v; }, bt = el("tbody");
    x.books.forEach(function (b) { bt.appendChild(el("tr", {}, [el("td", { text: b.title }), el("td", { class: "u-num", text: b.spread == null ? "–" : fmtSigned(b.spread) }),
      el("td", { class: "u-num", text: b.total == null ? "–" : String(b.total) }), el("td", { class: "u-num", text: ml(b.awayPrice) + " / " + ml(b.homePrice) })])); });
    kids.push(el("details", { class: "u-books" }, [el("summary", { text: "Each sportsbook (" + x.books.length + ", this computer only)" }),
      el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Book" }), el("th", { class: "u-num", text: teamAbbr(x.home) + " spread" }), el("th", { class: "u-num", text: "Total" }),
        el("th", { class: "u-num", text: "Moneyline " + teamAbbr(x.away) + " / " + teamAbbr(x.home) })])), bt])]));
  }
  var LM = store.get("model"), hist = lineHistoryText(LM && LM.lines ? LM.lines[x.id] : null, teamAbbr(x.home));
  if (hist) kids.push(el("p", { class: "u-note u-linehist", text: hist }));
  // what the feed had about either team between the two looks of each big move: context, not cause
  var bl = betweenLooks(LM && LM.lines ? LM.lines[x.id] : null, LM ? LM.events : [], [x.away, x.home]);
  if (bl.length) {
    var when = function (t) { return new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
    var hm = teamAbbr(x.home), sg = function (v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v); };
    kids.push(el("div", { class: "u-between" }, [el("p", { class: "u-note", text: "Seen in the feed between two looks at the line. These happened around the move; the feed does not say what caused it." })].concat(bl.map(function (m) {
      var head = [m.dSpread != null && m.dSpread !== 0 ? hm + " " + sg(m.from.spread) + " → " + sg(m.to.spread) : null, m.dTotal != null && m.dTotal !== 0 ? "total " + m.from.total + " → " + m.to.total : null].filter(Boolean).join(", ") +
        " by " + when(m.to.at) + (m.openWindow ? " (since the opening line, whose time is not given: the 7 days before)" : " (since " + when(m.from.at) + ")");
      return el("div", {}, [el("p", { text: head }), m.events.length ? el("ul", { class: "u-list" }, m.events.map(function (e) {
        return el("li", {}, [e.title + " ", e.url ? el("a", { href: e.url, target: "_blank", rel: "noopener", text: (e.publisher || "source") + " ↗" }) : el("span", { class: "u-note", text: e.publisher || "" })]);
      })) : el("p", { class: "u-note", text: "Nothing about either team in the feed between these two looks." })]);
    }))));
  }
  if (x.market || o) kids.unshift(factLabel("betting-line", x.market ? x.market.source || "odds-api" : o.source));
  var gKey = "game:" + (x.gid || x.id);
  conflictsFor(function (c) { return c.entity === gKey && c.kind === "line"; }).forEach(function (c) { kids.push(conflictNode(c)); });
  host.appendChild(section("Line", kids));
  var other = conflictsFor(function (c) { return c.entity === gKey && c.kind !== "line"; });
  if (x.state !== "in") host.appendChild(section(x.state === "post" ? "Final score" : "Kickoff", [factLabel(x.state === "post" ? "final-score" : "schedule", x.source || "nflverse-games", { conflict: other.some(function (c) { return c.kind === (x.state === "post" ? "score" : "schedule"); }) }),
    el("p", { text: x.state === "post" && x.awayScore != null ? teamAbbr(x.away) + " " + x.awayScore + ", " + teamAbbr(x.home) + " " + x.homeScore : x.kickoff ? fmtKick(x.kickoff) : "Not known" })].concat(other.map(function (c) { return conflictNode(c); }))));
  // the line over time, with what the feed carried about either team (19-linechart.js)
  try { var lmSec = lineMovementSection(x); if (lmSec) host.appendChild(lmSec); } catch (e) { uReport("line movement", e); }
  try { var prSec = gamePracticeSection(x); if (prSec) host.appendChild(prSec); } catch (e) { uReport("practice report", e); }   // 19-practice.js
  // official warnings first: the National Weather Service's own words, linked to its forecast page
  var alerts = (x.alerts || []).map(function (a) {
    var until = a.ends != null ? " until " + new Date(a.ends).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : "";
    return el("p", { class: "u-alert u-sev-" + a.severity.toLowerCase() }, [el("b", { text: "⚠ " + a.event }), " (" + a.severity.toLowerCase() + ")" + until + (a.headline ? ". " + a.headline : "") + ". ",
      a.url ? el("a", { href: a.url, target: "_blank", rel: "noopener", text: "National Weather Service ↗" }) : "National Weather Service"]);
  });
  if (x.weather) host.appendChild(section("Weather", alerts.concat([factLabel("weather", x.weather.source), el("p", { text: weatherText(x.weather) }), el("p", { class: "u-note" }, ["Descriptive, not part of the forecast. ", weatherCredit(x.weather.source)])])));
  else if (alerts.length) host.appendChild(section("Weather", alerts.concat([el("p", { class: "u-note", text: "Descriptive, not part of the forecast." })])));
  else if (x.venue && x.venue.indoor) host.appendChild(section("Weather", el("p", { class: "u-note", text: "Indoor stadium." })));
  if (x.gi >= 0) {
    var mvw = modelView(x.gi), rb = ratingsBlendProb(x.gi), mine = modeProb(x.gi), tbody = el("tbody");
    mvw.concat([["Ratings blend (no line)", rb], ["This page" + (x.state === "pre" ? "" : ", before kickoff") + " (" + ["Sportsbooks", "Results", "Blend"][MODE] + ")", mine]]).forEach(function (m, k, arr) {
      tbody.appendChild(el("tr", { class: k === arr.length - 1 ? "is-sel" : "" }, [el("td", { text: m[0] }), el("td", { class: "u-num", text: fmtPct(m[1]) })]));
    });
    var ps = mvw.map(function (m) { return m[1]; }), range = Math.max.apply(null, ps) - Math.min.apply(null, ps);
    var chips = [el("span", { class: "u-chip " + (range < 0.07 ? "is-ok" : range < 0.15 ? "" : "is-warn"), text: range < 0.07 ? "Models agree" : range < 0.15 ? "Some disagreement" : "Models disagree" })];
    if (GAMES[x.gi][6] != null && Math.abs(rb - GAMES[x.gi][6]) >= DISAGREE_MIN) chips.push(el("span", { class: "u-chip is-warn", text: "Model and market conflict (" + Math.round(Math.abs(rb - GAMES[x.gi][6]) * 100) + " points)" }));
    if (GAMES[x.gi][6] == null) chips.push(el("span", { class: "u-chip", text: "No betting line yet" }));
    host.appendChild(section("Chance the " + Hh.nick + " win, by method", [estimateLabel("Models and lines turned into chances."), el("div", { class: "u-chiprow" }, chips), el("table", { class: "u-table" }, tbody)]));
    var r = store.get("sim") && store.get("sim").r, w = r && r.watch && r.watch[x.gi];
    if (w && w.nH && w.nA) {
      var eff = []; for (var t = 0; t < NT; t++) { var d = w.H[t] / w.nH - w.A[t] / w.nA; if (Math.abs(d) >= 0.01) eff.push([t, d]); }
      eff.sort(function (a, b) { return Math.abs(b[1]) - Math.abs(a[1]); });
      if (eff.length) host.appendChild(section("What this game is worth", [el("p", { class: "u-note", text: "Playoff chance if the " + Hh.nick + " win minus if the " + A.nick + " win, from the simulation (points):" }),
        el("ul", { class: "u-list u-cols" }, eff.slice(0, 10).map(function (e) { return el("li", {}, [el("button", { type: "button", class: "u-tlink", "data-team": e[0], text: TEAMS[e[0]].a, onclick: function () { openTeam(e[0]); } }), " " + fmtSigned(e[1] * 100, 0)]); }))]));
    }
  }
  var gm = gameMediaSection(x); if (gm) host.appendChild(gm);
}

// /api/game/<id> is local-only (DEC-006): fetched only when a server is present; without it the Summary and Box score
// tabs say where their data comes from, and Summary still shows the standings and game information this page has.
var GAME_NO_DETAIL = "Scoring plays, drives and box scores come from ESPN's game summary, which this project reads only on its owner's computer. They are not available on this site yet.";
var GAME_NO_DETAIL_LOCAL = "ESPN's game summary is read only for this week's games, so this game's plays and box score are not shown.";
// Why there is no game detail: on the owner's computer (the live scoreboard is read) only this week's games have one.
function gameNoDetailWhy() { var P = store && store.get("payload"); return P && P.sources && P.sources["espn-scoreboard"] ? GAME_NO_DETAIL_LOCAL : GAME_NO_DETAIL; }
function loadGameDetail(x, hosts) {
  var noDetail = function (why) {
    clearNode(hosts.summary); clearNode(hosts.box); clearNode(hosts.linescore);
    hosts.summary.appendChild(el("p", { class: "u-note", text: why }));
    standingsSection(hosts.summary, x); infoSection(hosts.summary, x, null);
    hosts.box.appendChild(el("p", { class: "u-note", text: why }));
  };
  // only before kickoff: once it has passed, a game still listed as not started may well be under way (kickoffPassed)
  var notYet = x.state === "pre" && !kickoffPassed(x) ? "The game has not started. Scoring plays, drives and the box score appear here once it does." : null;
  // a finished game: nflverse's record of it (DEC-077), when ESPN's summary is not read here
  var past = x.state === "post" && x.gid && /^\d{4}_/.test(x.gid) ? x.gid : null;
  if (past && !canPoll()) { noDetail("The plays and box scores of finished games come from the website's server, so this copy of the page does not have them. They are at nfl-universe.onrender.com."); return; }
  if (!x.id || !canPoll() || !GAME_ID_RE.test(x.id)) { noDetail(notYet || gameNoDetailWhy()); return; }
  var cached = gameDetailCache[x.id];
  var draw = function (d) {
    if (!d || d.v !== 1 || !d.header) { noDetail(notYet || gameNoDetailWhy()); return; }
    clearNode(hosts.summary); clearNode(hosts.box); clearNode(hosts.linescore);
    var ls = d.linescore && Array.isArray(d.linescore.away) && Array.isArray(d.linescore.home) ? lineScoreTable(d.linescore, x) : null;
    if (ls) hosts.linescore.appendChild(ls);
    var started = (d.scoring && d.scoring.length) || (d.box && (d.box.away.length || d.box.home.length)) || (d.winProb && d.winProb.length > 1);
    if (!started && notYet) hosts.summary.appendChild(el("p", { class: "u-note", text: notYet }));
    summaryPane(hosts.summary, x, d);
    if (d.box && (d.box.away.length || d.box.home.length)) boxPane(hosts.box, x, d);
    else hosts.box.appendChild(el("p", { class: "u-note", text: notYet || "No box score in the feed for this game." }));
    if (d.source === "nflverse-pbp") [hosts.summary, hosts.box].forEach(function (h) { h.appendChild(el("p", { class: "u-note u-gsrc", text: "Worked out from nflverse's play-by-play, player and officials files as of " + fmtDateUTC(Date.parse(d.generatedAt)) + ". Later corrections by the league come with the next file. Data: nflverse (CC BY 4.0)." })); });
    if (d.source === "nflverse-pbp") return;
    var lab = d.source === "espn-summary" ? "ESPN's game summary" : sourceLabel(d.source), note = "From " + lab + (d.scope === "local" && !/local/i.test(lab) ? " (this computer only)" : "") + ", " + fmtAge(Math.max(0, (Date.now() - Date.parse(d.generatedAt)) / 1000)) + " old.";
    hosts.summary.appendChild(el("p", { class: "u-note u-gsrc", text: note }));
    hosts.box.appendChild(el("p", { class: "u-note u-gsrc", text: note }));
  };
  if (cached && Date.now() - cached.at < 20e3) { draw(cached.d); return; }
  hosts.summary.appendChild(el("p", { class: "u-note", text: "Loading the game summary…" }));
  var get = function (url) { return fetch(url, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var old = function () { return get("api/past/" + encodeURIComponent(past)); };
  (x.past ? old() : get("api/game/" + encodeURIComponent(x.id)).catch(function (e) { if (past) return old(); throw e; }))
    .then(function (d) { gameDetailCache[x.id] = { at: Date.now(), d: d }; if (hosts.summary.isConnected) draw(d); })
    .catch(function () { if (hosts.summary.isConnected) noDetail(notYet || (past ? "The plays and box score of a finished game appear here once nflverse has published them, usually by the next morning." : gameNoDetailWhy())); });
}
