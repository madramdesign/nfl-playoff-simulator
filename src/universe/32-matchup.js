// Two teams side by side (F66, DEC-088): a tab in every game's panel, and a page of its own for any two teams
// (?view=match&who=BUF-KC, away team first), so a playoff game can be looked at before it is on the schedule. The first
// half is pure (tested in test/player.test.js). It describes; nothing here changes the forecast.
var MATCH_UNITS = [["Passing", "o_pepa", "d_pepa"], ["Running", "o_repa", "d_repa"], ["Big pass plays", "o_xpass", "d_xpass"], ["Big runs", "o_xrun", "d_xrun"], ["Sacks", "o_sack", "d_sack"], ["Third down", "o_3d", "d_3d"], ["Red zone", "o_rz", "d_rz"]];
var MATCH_GAP = 16;   // half the league apart in rank: what is called a mismatch
// One team's value and league rank (1 best) in a team statistic, or null.
function teamStatAt(S, i, col) {
  var T = S && S.tables && S.tables.team, d = statDef(S, "team", col), c = T ? T.cols.indexOf(col) : -1, k = T ? T.cols.indexOf("id") : -1; if (c < 0 || !d || !d.good) return null;
  var me = T.rows.filter(function (r) { return statTeam(r[k]) === TEAMS[i].a; })[0]; if (!me || me[c] == null) return null;
  return { text: statText(me[c], d.unit), how: d.how, rank: 1 + T.rows.filter(function (r) { return r[c] != null && (r[c] - me[c]) * d.good > 0; }).length };
}
// Team i with the ball against team j: [{label, off, def, edge: "off", "def" or ""}].
function matchUnits(S, i, j) {
  return MATCH_UNITS.map(function (u) { var o = teamStatAt(S, i, u[1]), d = teamStatAt(S, j, u[2]); return o && d ? { label: u[0], off: o, def: d, edge: d.rank - o.rank >= MATCH_GAP ? "off" : o.rank - d.rank >= MATCH_GAP ? "def" : "" } : null; }).filter(Boolean);
}
// Starters by the depth chart who are hurt or on a reserve list, the surest to miss first. null: no report at all.
function matchAbsences(inj) {
  if (!inj) return null; var order = { Out: 0, Doubtful: 1, Questionable: 2 };
  return (inj.players || []).filter(function (p) { return p.starter === true && hasOwn(order, p.status || ""); }).sort(function (a, b) { return order[a.status] - order[b.status]; }).map(function (p) { return { p: p, status: p.status }; })
    .concat((inj.reserve || []).filter(function (p) { return p.starter === true; }).map(function (p) { return { p: p, status: RESERVE_WORDS[p.status] || "on a reserve list" }; }));
}
// Every meeting we hold, newest first: [{y, week, a, h, as, hs}]. games: the live feed's, for a final not in the page yet.
function matchMeetings(i, j, games) {
  var y = seasonOf(), out = [], us = function (a, h) { return a === i && h === j || a === j && h === i; }, add = function (q, w, a, h, as, hs) { if (us(a, h) && !out.some(function (m) { return m.y === q && m.week === w; })) out.push({ y: q, week: w, a: a, h: h, as: as, hs: hs }); };
  (D.played || []).forEach(function (g) { add(y, g[4], g[0], g[1], g[2], g[3]); });
  (D.post || []).forEach(function (g) { if (g[6] != null) add(y, 18 + g[1], g[2], g[3], g[6], g[7]); });
  (games || []).forEach(function (g) { if (g.state === "post" && num(g.awayScore) != null && num(g.homeScore) != null) add(y, g.week, g.away, g.home, g.awayScore, g.homeScore); });
  (D.meet || []).forEach(function (g) { add.apply(null, g); });
  return out.sort(function (a, b) { return b.y - a.y || b.week - a.week; });
}
// The home team's chance if these two met now: a game on this page's schedule uses its own number, any other the ratings.
// Teams of different conferences that are not on it again could only meet in the Super Bowl, at a neutral site.
function matchChance(a, h, neutral) {
  for (var k = 0; k < GAMES.length; k++) if (GAMES[k][2] === a && GAMES[k][3] === h) return { p: modeProb(k), gi: k, neutral: !!GAMES[k][4], line: LINE[k] != null && MODE !== 1 };
  var q = FIELD && FIELD.official ? POST[pairKey(a, h)] : null, far = TEAMS[a].c !== TEAMS[h].c;   // a playoff game on the schedule keeps its own site and line, as in the bracket
  if (q && q.w == null && q.a === a && q.h === h) return { p: matchProb(h, a, !!q.n || far), gi: -1, post: q, neutral: !!q.n || far, line: q.p != null && MODE !== 1 };
  // from the ratings alone: matchProb would use the line of a playoff game between these two, whoever was at home and even when it is over
  return { p: 1 / (1 + Math.pow(10, -(SHRINK * (MR[h] - MR[a]) + (neutral || far ? 0 : HFA)) / 400)), gi: -1, neutral: !!neutral || far, line: false };
}
Object.assign(NFLU, { matchUnits: matchUnits, matchAbsences: matchAbsences, matchMeetings: matchMeetings, matchChance: matchChance });

// ---- drawing ----
function openMatchup(a, h) { store.set({ view: "match", who: TEAMS[a].a + "-" + TEAMS[h].a, team: null, game: null }); ROOT.scrollTo(0, 0); }
NFLU.openMatchup = openMatchup;
// The comparison itself, for the game panel and the page.
function matchupInto(host, a, h) {
  var S = D.stats, M = store.get("model"), A = TEAMS[a], H = TEAMS[h];
  var two = function (label, x, y, title) { return el("tr", { title: title || null }, [el("td", { class: "u-num", text: x }), el("th", { scope: "row", text: label }), el("td", { class: "u-num", text: y })]); }, rank = function (arr, i) { return "#" + ratingRank(arr, i); };
  var rows = [two("Record", recStr(recordOf(a, M)), recStr(recordOf(h, M))), two("Team strength", rank(MR, a), rank(MR, h), "League rank in this page's ratings, 1 best"), two("By betting lines", rank(RATE, a), rank(RATE, h)), two("By results", rank(RATE2, a), rank(RATE2, h))];
  [["Points scored a game", "pf", 1], ["Points allowed a game", "pa", -1]].forEach(function (x) { var per = function (i) { var T = S && S.tables.team, r = T && T.rows.filter(function (q) { return statTeam(q[0]) === TEAMS[i].a; })[0], g = r && r[T.cols.indexOf("g")]; return g ? (r[T.cols.indexOf(x[1])] / g).toFixed(1) : null; }, p = per(a), q = per(h); if (p != null && q != null) rows.push(two(x[0], p, q)); });
  host.appendChild(section("Side by side", el("div", { class: "u-tscroll" }, el("table", { class: "u-table u-two" }, [el("thead", {}, el("tr", {}, [el("th", { class: "u-num", text: A.nick }), el("th", { text: "" }), el("th", { class: "u-num", text: H.nick })])), el("tbody", {}, rows)]))));
  [[a, h], [h, a]].forEach(function (z) {
    var U = matchUnits(S, z[0], z[1]), o = TEAMS[z[0]], d = TEAMS[z[1]]; if (!U.length) return;
    var big = U.filter(function (u) { return u.edge; }).map(function (u) { return u.label.toLowerCase() + " (" + (u.edge === "off" ? o.nick : d.nick) + ")"; });
    host.appendChild(section("When the " + o.nick + " have the ball", [el("div", { class: "u-tscroll" }, el("table", { class: "u-table u-units" }, [el("thead", {}, el("tr", {}, ["", o.nick + " offense", d.nick + " defense", "Edge"].map(function (x, k) { return el("th", { class: k ? "u-num" : null, text: x }); }))),
      el("tbody", {}, U.map(function (u) { var c = function (v, on) { return el("td", { class: "u-num" + (on ? " is-edge" : "") }, [v.text + " ", el("small", { text: "#" + v.rank })]); }; return el("tr", { title: u.off.how || null }, [el("th", { scope: "row", text: u.label }), c(u.off, u.edge === "off"), c(u.def, u.edge === "def"), el("td", { class: "u-num", text: u.edge === "off" ? o.a : u.edge === "def" ? d.a : "–" })]); }))])),
      el("p", { class: "u-note", text: (big.length ? "Biggest mismatches: " + big.join(", ") + ". " : "No mismatch of half the league or more. ") + "Ranks are of 32, 1 best for that side." })]));
  });
  var q = el("div", { class: "u-pgrid" });
  [a, h].forEach(function (i) {
    var inj = M && M.injuries[i], L = matchAbsences(inj), v = qbStartView(D.qbStart, i), kids = [];
    if (v) kids.push(el("p", { text: v.headline }));
    if (inj) kids.push(injuryLabel(inj.players && inj.players[0], inj.reportWeek));
    if (!L) kids.push(el("p", { class: "u-note", text: "No injury report for this team in the current data. That is not the same as no injuries." }));
    else if (!L.length) kids.push(el("p", { class: "u-note", text: "No starter is listed out, doubtful, questionable or on a reserve list." }));
    else kids.push(el("ul", { class: "u-list" }, L.map(function (x) { var nx = nextUpNote(x.p); return el("li", {}, [playerLink(x.p.gsisId, x.p.name), " " + (x.p.pos || "") + " · " + x.status + (x.p.type ? " (" + x.p.type + ")" : ""), nx ? el("div", { class: "u-note", text: nx }) : null]); })));
    q.appendChild(section("Missing or hurt: " + TEAMS[i].nick, kids));
  });
  host.appendChild(q);
  var all = matchMeetings(a, h, M && M.games), L5 = all.slice(0, 6), y = seasonOf();
  host.appendChild(section("Earlier meetings", L5.length ? [el("ul", { class: "u-list" }, L5.map(function (m) { var key = m.y === y ? pastId(m.week, m.a, m.h) : null, t = TEAMS[m.a].nick + " " + m.as + ", " + TEAMS[m.h].nick + " " + m.hs; return el("li", {}, [m.y + ", " + weekName(m.week) + ": ", key && findGame(key) ? el("button", { type: "button", class: "u-linkb", "data-fk": "mm-" + key, text: t, onclick: function () { openGame(key); } }) : t]); })), D.meet ? el("p", { class: "u-note", text: "From " + D.meet[0][0] + " on." + (all.length > 6 ? " The last six of " + all.length + "." : "") }) : null] : el("p", { class: "u-note", text: D.meet ? "They have not met since " + D.meet[0][0] + "." : "They have not met this season." })));
  if (S) host.appendChild(el("p", { class: "u-note", text: "Statistics through week " + S.through + ", regular season. They describe what has happened and are not part of the forecast. Data: nflverse (CC BY 4.0)." }));
}
function buildMatchup() {
  var host = byId("matchView"); if (!host) return;
  var pick = function (id, label) { var s = el("select", { id: id }, TEAMS.slice().sort(function (x, y) { return x.name < y.name ? -1 : 1; }).map(function (t) { return el("option", { value: t.a, text: t.name }); })); return [el("label", {}, [label + " ", s]), s]; };
  var x = pick("uMatchA", "Away"), y = pick("uMatchH", "Home"), go = function (moved) { var a = x[1].value, h = y[1].value, was = pairOf(store.get("who")); if (a === h) { if (moved === x) h = TEAMS[was[0]].a; else a = TEAMS[was[1]].a; } store.set({ who: a + "-" + h }); };
  x[1].addEventListener("change", function () { go(x); }); y[1].addEventListener("change", function () { go(y); });
  host.appendChild(el("h1", { id: "uMatchH1" })); host.appendChild(el("div", { class: "u-poolpick" }, [x[0], y[0], el("button", { type: "button", class: "u-btn", text: "Swap", onclick: function () { var w = pairOf(store.get("who")); store.set({ who: TEAMS[w[1]].a + "-" + TEAMS[w[0]].a }); } })])); host.appendChild(el("div", { id: "uMatch" }));
}
// The two teams an address names; without one, the next game of the team in focus.
function pairOf(who) {
  var m = /^([A-Z]{2,3})-([A-Z]{2,3})$/.exec(who || ""); if (m && TIDX[m[1]] != null && TIDX[m[2]] != null && m[1] !== m[2]) return [TIDX[m[1]], TIDX[m[2]]];
  var i = TIDX[defaultTeam()], g = GAMES.filter(function (x) { return x[2] === i || x[3] === i; })[0]; return g ? [g[2], g[3]] : [i, i ? 0 : 1];
}
function renderMatchup() {
  var host = byId("uMatch"); if (!host || store.get("view") !== "match") return;
  var w = pairOf(store.get("who")), A = TEAMS[w[0]], H = TEAMS[w[1]], c; if (store.get("who") !== A.a + "-" + H.a) { setQuietly(store, { who: A.a + "-" + H.a }); return; }
  document.title = A.nick + " and " + H.nick + " · NFL Universe"; c = matchChance(w[0], w[1]); byId("uMatchH1").textContent = A.name + (c.neutral ? " and " : " at ") + H.name; byId("uMatchA").value = A.a; byId("uMatchH").value = H.a;
  drawOver(host, function (host) { try {
    
    host.appendChild(section("If they played now", [estimateLabel("Worked out on this page."), el("p", {}, [el("b", { text: (c.p >= 0.5 ? H : A).nick + " " + shareText(Math.max(c.p, 1 - c.p)) }), " to win" + (c.neutral ? " at a neutral site" : " in " + (H.stadium ? H.stadium.city.split(",")[0] : "the " + H.nick + "’ stadium")) + "."]),
      el("p", { class: "u-note", text: c.gi >= 0 || c.post ? "They meet in " + (c.post ? "the playoffs (" + ROUNDS[c.post.r].toLowerCase() + ")" : "week " + GAMES[c.gi][1]) + "; this is that game's number" + (c.line ? ", from the betting line." : ".") : "From this page's team ratings" + (c.neutral ? "" : " and the usual home edge") + ". No betting line, and no change for injuries below." })]));
    matchupInto(host, w[0], w[1]);
  } catch (e) { uReport("matchup", e); host.appendChild(el("p", { class: "u-state u-error", text: "This comparison could not be drawn (" + (e && e.message || e) + ")." })); } });
}
