// Teams panel (all 32, sortable by playoff chance) and the Team Intelligence Center drawer (?team=NYG).
var teamsPanel = null, TODAY_SEEDS = null;
function seedToday(i) {
  if (!TODAY_SEEDS) { try { TODAY_SEEDS = seedsToday(); } catch (e) { TODAY_SEEDS = [[], []]; } }
  var k = TODAY_SEEDS[TM[i].c] ? TODAY_SEEDS[TM[i].c].indexOf(i) : -1;
  return k >= 0 ? k + 1 : null;
}
function simPo(r, i) { return r ? r.po[i] / r.n : null; }
function buildTeamsPanel(host) {
  teamsPanel = Panel({ id: "teams", title: "Teams", sources: [] });
  teamsPanel.loading("Simulating…");
  host.appendChild(teamsPanel.root);
  teamsPanel.body.addEventListener("click", function (e) { var t = e.target.closest ? e.target.closest("[data-team]") : null; if (t) openTeam(+t.getAttribute("data-team")); });
}
function renderTeamsPanel() {
  if (!teamsPanel) return;
  var st = store.get(), r = st.sim && st.sim.r, q = (st.search || "").trim().toLowerCase(), tm = q ? searchTeams(q) : null;
  var fi = focusInfo(st.focus), ids = focusTeamList(st.focus).filter(function (i) { return !tm || tm[i]; });
  teamsPanel.setTitle("Teams" + (fi.level === "league" ? "" : " · " + (fi.level === "team" ? FOCUS.byId[fi.div].label : fi.label)));
  if (!ids.length) { teamsPanel.empty("No team matches “" + q + "”" + focusPhrase(st.focus) + "."); return; }
  ids.sort(function (a, b) { return r ? r.po[b] - r.po[a] || teamPower(b) - teamPower(a) : teamPower(b) - teamPower(a); });
  teamsPanel.render(function (body) {
    var tb = el("tbody");
    ids.forEach(function (i) {
      var t = TEAMS[i], qb = qbStatusOf(i, st.model);
      tb.appendChild(el("tr", { class: (st.team === t.a ? "is-sel" : "") + (fi.team === i ? " is-focus" : "") }, [
        el("td", {}, [watchStar(i), /* S-D: watchlist star (17-watch.js) */ el("button", { type: "button", class: "u-tlink", "data-team": i, text: t.a }), el("span", { class: "u-tname", text: " " + t.nick }), qb && qb.level >= 3 ? el("span", { class: "u-qbflag", title: qb.reasons[0].text, text: "QB" }) : null]),
        el("td", { text: recStr(recordOf(i, st.model)) }),
        el("td", { text: fmtSigned(teamPower(i)) }),
        el("td", { class: "u-num", text: r ? fmtPct(simPo(r, i)) : "…" }),
        el("td", { class: "u-num", text: r ? fmtPct(r.wSB[i] / r.n) : "…" })]));
    });
    body.appendChild(el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Team" }), el("th", { text: "Record", title: "Finished games, including this week's finals from the feed" }), el("th", { text: "Power", title: "Points per game vs an average team: blend of the spread-based and results ratings" }), el("th", { text: "Playoffs" }), el("th", { text: "Win SB" })])), tb]));
    body.appendChild(el("p", { class: "u-note", text: r ? "Playoff and Super Bowl chances from " + r.n.toLocaleString() + " simulated seasons (" + MODE_NAMES[st.sim.mode] + ")" + (st.sim.finals ? ", with " + st.sim.finals + " final" + (st.sim.finals > 1 ? "s" : "") + " from the feed counted" : "") + (st.sim.ties ? "; tied finals are simulated" : "") + "." : "Simulating…" }));
  });
}

// ---- Team Intelligence Center ----
function sparkline(points, label) {
  var W = 320, H = 110, ml = 34, mr = 12, mt = 10, mb = 22;
  var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "u-spark", role: "img", "aria-label": label });
  var X = function (k) { return points.length > 1 ? ml + (W - ml - mr) * k / (points.length - 1) : W - mr; }, Y = function (v) { return mt + (H - mt - mb) * (1 - v); };
  [0, 0.5, 1].forEach(function (v) { svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: Y(v), y2: Y(v), class: "u-grid" })); svg.appendChild(svgEl("text", { x: ml - 5, y: Y(v) + 4, "text-anchor": "end", class: "u-tick", text: Math.round(v * 100) + "%" })); });
  if (points.length > 1) svg.appendChild(svgEl("polyline", { points: points.map(function (p, k) { return X(k).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join(" "), class: "u-sparkline" }));
  points.forEach(function (p, k) {
    var lastP = k === points.length - 1;
    svg.appendChild(svgEl("circle", { cx: X(k), cy: Y(p[1]), r: lastP ? 4.5 : 3, class: lastP ? "u-sparknow" : "u-sparkdot" }, [svgEl("title", { text: p[0] + ": " + fmtPct(p[1]) })]));
    if (k === 0 || lastP || points.length <= 8) svg.appendChild(svgEl("text", { x: X(k), y: H - 6, "text-anchor": lastP ? "end" : k === 0 ? "start" : "middle", class: "u-tick", text: p[0] }));
  });
  return svg;
}
function bars(rows) {
  var mx = 0; rows.forEach(function (r) { mx = Math.max(mx, r[1]); });
  return el("div", { class: "u-bars" }, rows.map(function (r) {
    return el("div", { class: "u-barrow" + (r[2] ? " " + r[2] : "") }, [el("span", { text: r[0] }), el("div", { class: "u-bar" }, [el("i", { style: { width: (mx ? r[1] / mx * 100 : 0).toFixed(1) + "%" } })]), el("span", { class: "u-num", text: fmtPct(r[1]) })]);
  }));
}
var SLOT_NAMES = { LT: "left tackle", LG: "left guard", C: "center", RG: "right guard", RT: "right tackle", QB: "quarterback", RB: "running back", FB: "fullback", WR: "receiver", TE: "tight end", LDE: "left end", RDE: "right end", LDT: "left tackle (defense)", RDT: "right tackle (defense)", NT: "nose tackle", DT: "defensive tackle", WLB: "weak-side linebacker", SLB: "strong-side linebacker", MLB: "middle linebacker", LILB: "left inside linebacker", RILB: "right inside linebacker", LCB: "left cornerback", RCB: "right cornerback", NB: "nickel back", SS: "strong safety", FS: "free safety", PK: "kicker", P: "punter", LS: "long snapper" };
// Pure: " · starter" / " · backup" for an injured player, with where that comes from; "" when unknown.
function starterNote(p) {
  if (!p || (p.starter !== true && p.starter !== false)) return "";
  var src = p.starterSource === "depth chart" ? "depth chart" : p.starterSource === "last start" ? "started last game" : p.starterSource === "ESPN" ? "ESPN" : null;
  return " · " + (p.starter ? "starter" : "backup") + (p.slot ? " at " + (SLOT_NAMES[p.slot] || p.slot) : "") + (src ? " (" + src + ")" : "");
}
// Pure: who the depth chart names next behind an injured starter (DEC-082), as a sentence; "" when there is nothing to say.
function nextUpNote(p) {
  var n = p && p.starter === true && p.nextUp; if (!n) return "";
  var sk = (n.skipped || []).slice(), also = sk.length ? sk.length > 1 ? sk.slice(0, -1).join(", ") + " and " + sk[sk.length - 1] + " are" : sk[0] + " is" : "", maybe = /^(Questionable|Day-To-Day)$/.test(p.status || "");
  if (!n.name) return sk.length ? "Nobody fit behind him on the depth chart: " + also + " also hurt or on a reserve list." : "Nobody is listed behind him on the depth chart.";
  return (maybe ? "If he sits, next on the depth chart: " : "Next on the depth chart: ") + n.name + (n.status && n.status !== "Other" ? " (" + n.status.toLowerCase() + ")" : "") + (/\.$/.test(n.name) && !(n.status && n.status !== "Other") ? "" : ".") + (n.first ? " He is also first at " + (SLOT_NAMES[n.first] || n.first) + "." : "") + (also ? " " + also + " ahead of him but also hurt or on a reserve list." : "");
}
NFLU.nextUpNote = nextUpNote;
NFLU.starterNote = starterNote;
// Availability history (F56, DEC-026): official designations only. Pure: the summary sentence for one player's
// history, or "" when there is none. Counts games, never judges the player.
var AV_WORDS = { O: "out", D: "doubtful", Q: "questionable", L: "on the practice report only", R: "on a reserve list", U: "on the PUP list", N: "on the non-football injury list", ".": "not listed", "-": "no game (bye)", "?": "not on a roster we have" };
function availabilitySummary(h) {
  if (!h || typeof h.weeks !== "string" || !(h.teamGames >= 0)) return "";
  var s = "Listed out or on a reserve list in " + h.missed + " of the team's " + h.teamGames + " games" + (h.throughWeek ? " through week " + h.throughWeek : "") + " (official reports)";
  var r = h.lastReport;
  if (r && r.week) s += "; latest listing on the weekly report: week " + r.week + (r.bodyPart ? ", " + r.bodyPart : "") + (r.practice ? ", practice " + r.practice : "");
  return s + ".";
}
NFLU.availabilitySummary = availabilitySummary;
// One cell per week, week 1 first; the letter keeps it readable without colour.
function availabilityStrip(h) {
  if (!h || typeof h.weeks !== "string") return null;
  return el("span", { class: "u-avail", role: "img", "aria-label": h.weeks.split("").map(function (c, k) { return "week " + (k + 1) + " " + (AV_WORDS[c] || "unknown"); }).join(", ") },
    h.weeks.split("").map(function (c, k) { return el("i", { class: "u-av u-av-" + ("ODQLRUN".indexOf(c) >= 0 ? c : c === "." ? "ok" : c === "-" ? "bye" : "na"), title: "Week " + (k + 1) + ": " + (AV_WORDS[c] || "unknown"), text: c === "." ? "" : c }); }));
}
function section(title, kids, id) { return el("section", { class: "u-sec", id: id || null }, [el("h3", { text: title }), kids]); }
// The label a section's facts carry (04-labels.js, DEC-055), with the reason as its hover text.
function labelNode(l) { return l ? el("p", { class: "u-labp" }, el("span", { class: "u-chip u-lab is-" + l.kind, title: l.why, text: l.text })) : null; }
// Seconds since the payload on this page was put together (or last received from the server).
function payloadAge(meta, now) { var P = meta.payload; return !P ? 0 : Math.max(0, (now - (meta.origin === "live" && meta.fetchedAt ? meta.fetchedAt : Date.parse(P.generatedAt))) / 1000) || 0; }
function factLabel(fact, id, opts) { var P = store.get("payload"); return labelNode(labelFact(fact, id, P && P.sources, Object.assign({ more: payloadAge(storeMeta(), Date.now()) }, opts))); }
function estimateLabel(why) { return labelNode({ kind: "estimate", text: "Estimate", why: why }); }
// Pure: the conflicts that stand (DEC-055). The server does not read FantasyPros's file or the roster history, so those
// come from the snapshot in the page, while it is under a day old and about the same week.
function openConflicts(payload, embedded, now) {
  var own = payload && Array.isArray(payload.conflicts) ? payload.conflicts : [];
  if (!embedded || embedded === payload || !Array.isArray(embedded.conflicts) || !payload || payload.week !== embedded.week || !(now - Date.parse(embedded.generatedAt) < 864e5)) return own;
  var have = {}; own.forEach(function (c) { have[c.id] = 1; });
  return own.concat(embedded.conflicts.filter(function (c) { return (c.kind === "injury" || c.kind === "roster" || c.kind === "news") && !have[c.id]; }));
}
NFLU.openConflicts = openConflicts;
function conflictsFor(test) { return openConflicts(store.get("payload"), D.fabric, refNow()).filter(test); }
// Both values side by side, why it was flagged, and which one this page shows.
function conflictNode(c, valueOf) {
  var P = store.get("payload"), S = (P && P.sources) || {}, name = function (id) { return id === "fantasypros" ? "FantasyPros" : sourceLabel(id, S); };
  var say = function (v) { var x = valueOf ? valueOf(v) : null; return x != null ? x : v.value == null ? "a different one" : c.field === "kickoff" ? fmtKick(Date.parse(v.value)) : c.field === "line.homeProb" ? fmtPct(v.value) + " (home)" : c.field === "line.spread" ? fmtSigned(v.value) + " (home)" : String(v.value); };
  return el("div", { class: "u-ev-cmp" }, [el("b", { text: c.title + " " }), el("span", { class: "u-chip " + (c.timing ? "" : "is-warn"), text: c.timing ? "One is older" : "Conflicting" }),
    el("div", { class: "u-cmp", role: "group", "aria-label": c.title + ", side by side" }, c.values.map(function (v) { return el("div", { class: "u-cmp-cell" }, [el("span", { class: "u-cmp-pub", text: name(v.src) }), el("b", { text: say(v) }), v.at ? el("small", { text: "read " + new Date(Date.parse(v.at)).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) }) : null]); })),
    el("p", { class: "u-note", text: c.timing ? "One was read well before the other, so it may simply have changed in between." : "Flagged because: " + c.rule + ". " + (c.shown === "both" ? "Neither source leads for this, so both are shown." : "This page shows " + name(c.shown) + "'s.") })]);
}
// Pure: one team's entry from explainChange() in words. Rows: [label, change in points, detail]; a part under 0.05
// points is shown as 0. Results and moved games are named with the team's own view.
function whyRows(x, date) {
  if (!x) return null;
  var pts = function (v) { return Math.abs(v) < 0.0005 ? "0" : fmtSigned(v * 100, 1); }, me = x.team;
  var res = x.results.map(function (g) {
    var home = g.home === me, mine = home ? g.homeScore : g.awayScore, theirs = home ? g.awayScore : g.homeScore, opp = TEAMS[home ? g.away : g.home].a;
    return (mine > theirs ? "W " : mine < theirs ? "L " : "T ") + mine + "\u2013" + theirs + (home ? " vs " : " at ") + opp + " (" + pts(g.effect) + ")";
  });
  var mv = function (kind) {
    return x.moves.filter(function (m) { return m.kind === kind; }).slice(0, 3).map(function (m) {
      var g = GAMES[m.gi]; return TEAMS[g[2]].a + " at " + TEAMS[g[3]].a + ": " + TEAMS[g[3]].a + " " + fmtPct(m.was) + " \u2192 " + fmtPct(m.now) + " (" + pts(m.effect) + ")";
    }).join("; ");
  };
  return { head: "Since the forecast saved on " + (savedDate(date) || "an earlier day") + ": " + fmtPct(x.was) + " \u2192 " + fmtPct(x.now) + " (" + pts(x.total) + " points).",
    rows: [["Own results", pts(x.own), res.join("; ")], ["Other teams' results", pts(x.others), ""], ["Betting lines posted or moved", pts(x.lines), mv("lines")],
      ["Team ratings (games without a line)", pts(x.ratings), mv("ratings")], ["Effects between games and simulation noise", pts(x.rest), ""]] };
}
NFLU.whyRows = whyRows;
function whySection(i, why) {
  if (!why) return section("Why it moved", el("p", { class: "u-state u-loading", text: "Working out what moved the playoff chance…" }));
  if (why.unavailable) return section("Why it moved", el("p", { class: "u-note", text: why.unavailable === "none" ? "No saved forecast to compare with yet."
    : why.unavailable === "error" ? "The comparison could not be run in this browser." : "The forecast saved on " + (savedDate(why.date) || "the last day") + " predates the figures needed to split the change; forecasts saved from Nov. 24, 2026 carry them." }));
  var w = whyRows(why.teams[i], why.date), tb = el("tbody");
  w.rows.forEach(function (r) { tb.appendChild(el("tr", {}, [el("td", {}, [r[0], r[2] ? el("div", { class: "u-note", text: r[2] }) : null]), el("td", { class: "u-num", text: r[1] })])); });
  return section("Why it moved", [el("p", { text: w.head }), el("table", { class: "u-table u-why" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Part" }), el("th", { class: "u-num", text: "Points" })])), tb]),
    el("p", { class: "u-note", text: "A model estimate, to first order: each result's surprise (the result minus the chance it had then) and each change in a game's chance, weighted by what that game is worth to this team in the simulation. The last row is what that leaves: effects between games and the simulations' own noise. Blend, from this page's data with no picks or live games; injuries and weather count only through the lines they move." })]);
}
// What can be settled this week for one team (F03, DEC-075). Results come from the live model, so a line that can no longer
// happen goes as soon as the score is known. M: the live model. Null when there is nothing to say.
function resultBits(M) { var by = {}; ((M && M.games) || []).forEach(function (g) { if (g.gi >= 0 && g.state === "post" && num(g.awayScore) != null && num(g.homeScore) != null) by[g.gi] = g.homeScore > g.awayScore ? 1 : g.homeScore < g.awayScore ? 2 : 4; }); return function (gi) { return by[gi] || 0; }; }
function scenSection(i, M) {
  var S = weekScenarios(resultBits(M)), rows = S ? S.rows.filter(function (r) { return r.team === i; }).sort(function (a, b) { return b.how - a.how || b.goal - a.goal; }) : []; if (!rows.length) return null;
  var kids = [];
  rows.forEach(function (r) {
    kids.push(el("p", {}, el("b", { text: scenHead(r) + ":" })));
    kids.push(el("ul", { class: "u-list u-scen" }, r.sets.slice(0, 6).map(function (s) { return el("li", { text: s.map(function (c) { return c.text + (c.done ? " (done)" : ""); }).join(" + ") }); }).concat(r.sets.length > 6 ? [el("li", { class: "u-note", text: "and " + (r.sets.length - 6) + " more ways" })] : [])));
  });
  kids.push(el("p", { class: "u-note", text: "Each line is enough on its own, whatever happens elsewhere. Proven by nflseedR, not simulated. Longer combinations may exist and are not listed." }));
  return section("What week " + S.week + " can settle", kids, "u-scensec");
}
NFLU.scenSection = scenSection; NFLU.resultBits = resultBits;
// What the team needs (F02). Words and figures come from the engine's needView; the last answer stays up while a newer one runs.
function needSection(i, need) {
  var T = TEAMS[i], title = "What do the " + T.nick + " need?";
  if (!need || need.team !== i) return section(title, el("p", { class: "u-state u-loading", text: "Working it out…" }));
  var v = need.nd ? needView(need.nd, need.picks, null) : null;
  if (!v) return section(title, el("p", { class: "u-note", text: "This could not be worked out in this browser." }));
  var kids = [estimateLabel("From this page's simulation."), el("p", { text: needHead(v) })], col = ["Playoffs", "Division", "No. 1 seed"][v.goal], done = /^(in|out)$/.test(v.settled || "");
  if (v.open && !v.rows.every(function (x) { return x.certain && x.certain === v.rows[0].certain; })) kids.push(el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Their own games" }), el("th", { class: "u-num", text: "How likely" }), el("th", { class: "u-num", text: col })])),
    el("tbody", {}, v.rows.map(function (x) { return el("tr", {}, [el("td", { text: x.text }), el("td", { class: "u-num", text: shareText(x.share) }), el("td", { class: "u-num", text: x.certain === "in" ? "Certain" : x.certain === "out" ? "Out" : x.n < 100 ? "too rare to say" : shareText(x.p) })]); }))]));
  if (!done && v.roots.length) kids.push(el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Root for" }), el("th", { class: "u-num", text: "If they lose → win" })])),
    el("tbody", {}, v.roots.slice(0, 5).map(function (x) { var g = GAMES[x.gi]; return el("tr", {}, [el("td", {}, [el("b", { text: TEAMS[x.winner].a }), " over " + TEAMS[x.loser].a + ", week " + g[1]]), el("td", { class: "u-num", text: shareText(x.without) + " → " + shareText(x["with"]) })]); }))]));
  else if (!done) kids.push(el("p", { class: "u-note", text: "No other team's game changes this by 3 points or more." }));
  kids.push(el("p", { class: "u-note", text: v.n.toLocaleString() + " simulated seasons. “Certain” and “Out” are simple arithmetic on wins; check the league for official clinching. The simulator shows the other goals and lets you pick results." + (need.ties ? " A game that just ended in a tie is still treated as open here until the next update." : "") }));
  return section(title, kids, "u-need");
}
// After the regular season (DEC-063): how far the team has come and can still get, from the engine's bracket.
function runSection(i, r) {
  var c = TEAMS[i].conf === "NFC" ? 1 : 0, s = FIELD.seeds[c].indexOf(i), title = "Playoff run";
  if (FIELD.clash) return section(title, el("p", { class: "u-note", text: "The league's playoff schedule does not fit the seeds worked out here, so no bracket is shown." }), "u-run");
  if (s < 0) return section(title, el("p", { text: "The " + TEAMS[i].nick + " missed the playoffs." }), "u-run");
  var mine = bracketOf(FIELD.seeds, FIELD.official ? postWinner : function () { return null; }).filter(function (g) { return g.hi === i || g.lo === i; }), last = mine[mine.length - 1], out = last.w != null && last.w !== i, champ = last.r === 4 && last.w === i, kids = [];
  mine.forEach(function (g) {
    if (g.hi == null || g.lo == null) return;
    var o = g.hi === i ? g.lo : g.hi, k = FIELD.official ? POST[pairKey(i, o)] : null, done = g.w != null, p = matchProb(g.hi, g.lo, g.r === 4);
    kids.push(el("p", {}, [el("b", { text: ROUNDS[g.r] + ": " }), done ? (g.w === i ? "beat the " : "lost to the ") + TEAMS[o].nick + (k.as == null ? "; the score is not in the data yet" : ", " + (k.h === g.w ? k.hs + "–" + k.as : k.as + "–" + k.hs))
      : (g.r === 4 ? "against the " : g.hi === i ? "host the " : "at the ") + TEAMS[o].nick + (k && k.d ? ", " + k.d : "") + ". " + shareText(g.hi === i ? p : 1 - p) + " to win" + (k && k.p != null && MODE !== 1 ? " (betting line)" : "")]));
  });
  if (champ) kids.push(el("p", { text: "Super Bowl champions." }));
  else if (!out) kids.push(estimateLabel("From this page's simulation of the rest of the bracket."), el("table", { class: "u-table" }, el("tbody", {}, [["Divisional round", r.rDiv, 2], ["Conference title game", r.rConf, 3], ["Super Bowl", r.rSB, 4], ["Win the Super Bowl", r.wSB, 5]].filter(function (x) { return x[2] > last.r; }).map(function (x) {
    return el("tr", {}, [el("td", { text: x[2] < 5 ? "Reach: " + x[0] : x[0] }), el("td", { class: "u-num", text: shareText(x[1][i] / r.n) })]); }))));
  kids.unshift(el("p", { class: "u-note", text: "No. " + (s + 1) + " seed" + (s ? "" : ", with a bye in the wild-card round") + (FIELD.official ? "." : ", worked out here from the final standings; the league's schedule is not in the data yet.") }));
  kids.push(el("p", { class: "u-note", text: "The full bracket, with picks, is in the simulator. Results come with the page's own update, not live." }));
  return section(title, kids, "u-run");
}
// A team's chance as the page may say it: "In", "Won" or "Out" only when results settle it (certain(), the real bracket);
// otherwise the simulated share, which is never 0% or 100%. what: po, dv or sb.
function chanceText(i, what, share) {
  var f = certain(GAMES.map(function () { return 0; }))[i], B = what === "sb" && FIELD && FIELD.official ? bracketOf(FIELD.seeds, postWinner) : null;
  if (f === "e") return "Out";
  if (what === "po" && f) return "In";
  if (what === "dv" && (f === "z" || (FIELD && FIELD.official))) return f === "z" ? "Won" : "Out";
  if (what === "dv" && proven(i, 1) < 0) return "Out";   // through tiebreakers (DEC-069)
  if (B && B[12].w === i) return "Won";
  if (B && B.some(function (g) { return g.w != null && g.w !== i && (g.hi === i || g.lo === i); })) return "Out";
  return share == null ? "\u2026" : shareText(share);
}
function renderTeamCenter(i, body, page) {   // page: drawn on the full team page (26-team.js), which adds its own moves
  var st = store.get(), T = TEAMS[i], r = st.sim && st.sim.r, M = st.model, rec = recordOf(i, M), seed = seedToday(i), late = feedFinalsCount(M);
  body.appendChild(el("div", { class: "u-dhead" }, [
    el("span", { class: "u-swatch", style: T.color ? { background: T.color } : null }),
    el("div", {}, [el("h2", { id: "u-drawer-title", text: T.name }), el("p", { class: "u-sub", text: T.conf + " · " + T.div + " · " + recStr(rec) + (rec.feed ? " (incl. " + rec.feed + " from the feed)" : "") + " · " + (FIELD ? (seed ? "No. " + seed + " seed" : "Missed the playoffs") : seed ? "Seed " + seed + " if the season ended today" : "Outside the field if the season ended today") + (late ? ", counting games through the build only (this week's " + late + " feed final" + (late > 1 ? "s" : "") + " not included)" : "") })])]));
  body.appendChild(el("div", { class: "u-actions" }, [
    page ? null : el("button", { type: "button", class: "u-btn u-primary", "data-fk": "team-page", text: "Full team page", onclick: function () { openTeamPage(i); } }),
    el("button", { type: "button", class: page ? "u-btn u-primary" : "u-btn", "data-fk": "open-sim", text: "Open in simulator", onclick: function () { openSimulator(i); } }),
    el("button", { type: "button", class: "u-btn", "data-fk": "focus-team", "aria-pressed": st.focus === T.a ? "true" : "false", text: st.focus === T.a ? "Focused on this team" : "Focus on this team", title: "Narrow the map, feed, games and media to the " + T.nick, onclick: function () { store.set({ focus: st.focus === T.a ? null : T.a }); } }),
    watchButton(i),   // S-D: watchlist (17-watch.js)
    el("button", { type: "button", class: "u-btn", "data-fk": "prove", text: "Prove this wrong", onclick: function () { var s = byId("u-prove"); if (s) { s.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" }); s.classList.add("is-flash"); var f = s.querySelector("li"); if (f) f.classList.add("is-strong"); setTimeout(function () { s.classList.remove("is-flash"); }, 1600); } } })]));
  var over = seasonOver(i);   // nothing left to play for: a review and the draft in place of settled odds (29-offseason.js)
  if (r && over) {
    body.appendChild(overTiles(i, r, M));
    if (FIELD && seed) body.appendChild(runSection(i, r));
    var rv = reviewSection(i, M); if (rv) body.appendChild(rv);
    body.appendChild(aheadSection(i, r));
  } else if (r) {
    var w = r.sw[i] / r.n - 0.5 * BT[i];
    body.appendChild(el("div", { class: "u-tiles" }, [["Playoffs", chanceText(i, "po", r.po[i] / r.n)], ["Division", chanceText(i, "dv", r.dv[i] / r.n)], ["Win Super Bowl", chanceText(i, "sb", r.wSB[i] / r.n)], ["Projected record", w.toFixed(1) + "-" + (17 - BT[i] - w).toFixed(1) + (BT[i] ? "-" + BT[i] : "")]].map(function (x) {
      return el("div", { class: "u-tile" }, [el("b", { text: x[1] }), el("span", { text: x[0] })]);
    })));
    if (!FIELD) { var rows = []; for (var s = 0; s < 7; s++) rows.push(["No. " + (s + 1), r.seedC[i][s] / r.n]); rows.push(["Miss", 1 - r.po[i] / r.n, "is-miss"]);
    body.appendChild(section("Seed distribution", [estimateLabel("From this page's simulation, like the chances above it."), bars(rows), el("p", { class: "u-note", text: r.n.toLocaleString() + " simulated seasons" + (st.sim.deep ? " (deep run)" : "") + ", " + MODE_NAMES[st.sim.mode] + " win chances." })])); }
  } else body.appendChild(el("p", { class: "u-state u-loading", text: "Simulating the season…" }));
  if (r && over) { /* drawn above */ }
  else if (r && FIELD) body.appendChild(runSection(i, r));
  else { var sc = scenSection(i, M); if (sc) body.appendChild(sc); if (r) { requestNeed(i); body.appendChild(needSection(i, st.need)); } }
  if (D.prev && !FIELD && !over) { requestWhySim(); body.appendChild(whySection(i, st.why)); }
  var rt = el("tbody");
  [["Spread-based", RATE], ["Results", RATE2], ["Elo", RATEL], ["Efficiency (EPA)", RATEE]].forEach(function (x) {
    if (!x[1]) return; rt.appendChild(el("tr", {}, [el("td", { text: x[0] }), el("td", { class: "u-num", text: fmtSigned(x[1][i] / 25) }), el("td", { class: "u-num", text: "#" + ratingRank(x[1], i) })]));
  });
  var qs = D.qbShift && D.qbShift[i];
  body.appendChild(section("Power ratings", [estimateLabel("Computed from results, lines and play data."), el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Method" }), el("th", { text: "Points" }), el("th", { text: "Rank" })])), rt]),
    el("p", { class: "u-note", text: "Points per game better (+) or worse (−) than an average team. The page's win chances blend the first two." + (qs && qs.shift != null ? " The results rating includes a quarterback adjustment of " + fmtSigned(qs.shift) + " for " + qs.qb + "." : "") }),
    qs && D.qbCredit ? el("p", { class: "u-credit", text: "Quarterback values from nfelo (nfeloapp.com)." }) : null]));
  var H = D.history, pts = [];
  if (H) H.weeks.forEach(function (wk, k) { pts.push(["Wk " + wk, H.po[k][i]]); });
  if (r && !over) pts.push(["Now", r.po[i] / r.n]);
  if (pts.length) body.appendChild(section("Playoff chance by week", [sparkline(pts, T.name + " playoff chance by week"), el("p", { class: "u-note", text: "After each completed week, rebuilt from what was known then (Blend)." + (over ? "" : " Now: this page's simulation.") })]));
  var q = qbStatusOf(i, M);
  var qsv = qbStartView(D.qbStart, i), qKids = [];
  if (qsv) {
    if (qsv.reported) qKids.push(el("p", {}, [el("b", { text: qsv.reported })]), labelNode({ kind: "reported", text: "Reported, not confirmed", why: "A news report from after the team's last game. The estimate below does not use it." }));
    qKids.push(estimateLabel("From how often each thing happened before."));
    qKids.push(el("p", {}, [el("b", { text: qsv.headline })]));
    qKids.push(el("p", { class: "u-note", text: qsv.basis + " An estimate from how often each thing happened before, not a report, and not part of the forecast." }));
    if (qsv.scenarios.length) qKids.push(el("details", { class: "u-reserve" }, [el("summary", { text: "What the final injury report would change" }), el("ul", { class: "u-list" }, qsv.scenarios.map(function (x) { return el("li", { text: x.text + (x.n ? " (" + x.n + " past cases)" : "") + "." }); }))]));
  }
  var fpl = fpStatusLines(D.fpStatus, i);
  if (fpl.length) {
    qKids.push(el("p", {}, [el("b", { text: "FantasyPros's read" + (D.fpStatus.week ? ", week " + D.fpStatus.week : "") + ":" })]));
    qKids.push(labelNode({ kind: "reported", text: "Reported by FantasyPros", why: "One provider's status and its own estimate of the chance he plays; not the official report." }));
    qKids.push(el("ul", { class: "u-list" }, fpl.map(function (x) { return el("li", { text: x.text }); })));
    var fpt = Date.parse(D.fpStatus.fetched || "");
    qKids.push(el("p", { class: "u-note", text: "Their chance that he plays at all, which is not the same as starting. A second opinion from another source, not part of this page's estimate or forecast." + (isFinite(fpt) ? " As of " + new Date(fpt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "." : "") }));
    qKids.push(el("p", { class: "u-credit", text: "Quarterback status and chance of playing are based on data obtained from FantasyPros." }));
  }
  if (q) qKids.push(el("ul", { class: "u-list" }, q.reasons.filter(function (x) { return !(qsv && qsv.reported && x.kind === "change" && / replaces .*\(/.test(x.text)); }).map(function (x) { return el("li", { text: x.text }); })));
  if (qKids.length) body.appendChild(section("Quarterback", qKids));
  var inj = M && M.injuries[i];
  var injKids = [];
  if (inj) {
    var isrc = (inj.players || []).map(function (p) { return p.source; }).filter(function (x, k, l) { return x && l.indexOf(x) === k; });
    (isrc.length ? isrc : ["nflverse-injuries"]).forEach(function (id) { injKids.push(factLabel("injury-status", id, id === "nflverse-injuries" ? { week: inj.reportWeek, now: st.payload && st.payload.week } : null)); });
    conflictsFor(function (c) { return (c.kind === "injury" || c.kind === "news") && c.title.indexOf("(" + TEAMS[i].a + ")") > 0; }).forEach(function (c) {
      injKids.push(conflictNode(c, function (v) { if (v.src !== "fantasypros") return null; var t = D.fpStatus && D.fpStatus.teams, l = (t && (t[TEAMS[i].a] || (TEAMS[i].a === "LAR" && t.LA))) || [], q = l.filter(function (p) { return p.name && c.title.indexOf(p.name.replace(/ (Jr|Sr|II|III|IV)\.?$/, "")) === 0; })[0]; return q ? q.status : null; }));
    });
    injKids.push(el("p", { class: "u-note", text: "Burden index " + inj.burden.toFixed(2) + ": " + (inj.out || 0) + " out, " + (inj.doubtful || 0) + " doubtful, " + (inj.questionable || 0) + " questionable, " + onReserve(inj) + " on reserve lists. Descriptive only, not part of the forecast." }));
    injKids.push(el("ul", { class: "u-list" }, (inj.players || []).map(function (p) { return el("li", {}, [playerLink(p.gsisId, p.name), " " + (p.pos || "") + " · " + p.status + (p.type ? " (" + p.type + ")" : "") + starterNote(p) + (p.source ? " · " + sourceLabel(p.source) : ""),
      nextUpNote(p) ? el("div", { class: "u-note u-nextup", text: nextUpNote(p) }) : null,
      p.history ? el("div", { class: "u-avrow" }, [availabilityStrip(p.history), el("span", { class: "u-note", text: availabilitySummary(p.history) + (p.idMatch === "name on the team's roster" ? " Matched to the roster by name." : "") })]) : null]); })));
    if (inj.reserve && inj.reserve.length) injKids.push(el("details", { class: "u-reserve" }, [el("summary", { text: "On reserve lists: " + inj.reserve.length + (inj.rosterWeek ? " (roster week " + inj.rosterWeek + ")" : "") }),
      el("ul", { class: "u-list" }, inj.reserve.map(function (r) { return el("li", {}, [playerLink(r.gsisId, r.name), " " + (r.pos || "") + " · " + ({ RES: "reserve list", PUP: "PUP list", RSN: "non-football injury list" }[r.status] || r.status) + (r.since ? " since week " + r.since : "") + (r.starter === true && r.slot ? " · still first on the depth chart at " + (SLOT_NAMES[r.slot] || r.slot) : ""),
        nextUpNote(r) ? el("div", { class: "u-note u-nextup", text: nextUpNote(r) }) : null,
        r.history ? el("div", { class: "u-avrow" }, [availabilityStrip(r.history), el("span", { class: "u-note", text: availabilitySummary(r.history) })]) : null]); }))]));
    if ((inj.players || []).some(function (p) { return p.history; }) || (inj.reserve || []).length) injKids.push(el("p", { class: "u-note", text: "Week by week, from the league's official injury reports and roster lists (nflverse): O out, D doubtful, Q questionable, L practice report only, R reserve list, U PUP list, N non-football injury list, – bye, blank not listed. Official designations only: no diagnoses, and not part of the forecast." }));
    if (inj.depthAsOf && isFinite(Date.parse(inj.depthAsOf))) injKids.push(el("p", { class: "u-note", text: "Starter, backup and who is next: ESPN's depth chart (via nflverse), which is not the team's own word on who will play. Not part of the forecast. As of " + new Date(Date.parse(inj.depthAsOf)).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "." }));
    // S-D: where two sources list a player differently, both reports side by side, no winner chosen (17-watch.js)
    var cmpS = st.payload && st.payload.sources;
    (inj.players || []).forEach(function (p) { var v = injuryReports(p, cmpS); if (v && !v.agree) injKids.push(el("div", { class: "u-ev-cmp" }, [el("b", { text: p.name + " " }), el("span", { class: "u-chip is-warn", text: "Sources disagree" }), reportsNode(v)])); });
  } else injKids.push(el("p", { class: "u-note", text: st.payload ? "No injury report for this team in the current data. That is not the same as no injuries." : "No injury feed: no server and no embedded snapshot." }));
  // reports from the named reporters that speak to who is available: reported claims, kept apart from the official list
  var reps = teamReports(M ? M.events : [], i, refNow(), 7);
  if (reps.length) {
    injKids.push(el("p", {}, [el("b", { text: "Reported, not from the official injury report:" })]));
    injKids.push(el("ul", { class: "u-list" }, reps.map(function (e) { var l = reportLabel(e);
      return el("li", {}, [el("span", { class: "u-chip is-report", title: l.title, text: l.reporter + " \u00b7 " + l.claim }), " ", e.url ? el("a", { href: e.url, target: "_blank", rel: "noopener", text: e.title }) : e.title,
        el("span", { class: "u-note", text: " " + fmtRel(e.ts, refNow(), e.dateOnly) + (e.publisher ? " \u00b7 " + e.publisher : "") })]); })));
    injKids.push(el("p", { class: "u-note", text: "Headlines as published. What each one claims is read from its wording, so check the story. These do not change the burden index, the list above or the forecast." }));
  }
  body.appendChild(section("Injuries", injKids));
  var prac = practiceSection(i); if (prac) body.appendChild(prac);   // N5: day by day (19-practice.js)
  var fan = M && M.fantasy;
  if (fan && fan.present) {
    var tf = teamFantasy(fan, i), hrs = fan.lookbackHours || 24, fkids = [];
    var line = function (x, verb) { return el("li", {}, [el("b", { text: x.name }), " " + (x.pos || "") + " · " + verb + " in " + x.count.toLocaleString() + " leagues (No. " + x.rank + " of " + (verb === "added" ? fan.adds : fan.drops).length + ")"]); };
    if (tf.adds.length || tf.drops.length) fkids.push(el("ul", { class: "u-list" }, tf.adds.map(function (x) { return line(x, "added"); }).concat(tf.drops.map(function (x) { return line(x, "dropped"); }))));
    else fkids.push(el("p", { class: "u-note", text: "None of this team's players is among the " + fan.adds.length + " most added or " + fan.drops.length + " most dropped." }));
    fkids.push(el("p", { class: "u-credit", text: "Trending data: Sleeper, last " + hrs + " hours across Sleeper fantasy leagues. Fan activity, not news or a forecast." }));
    body.appendChild(section("Fantasy trends", fkids));
  }
  var evs = (M ? M.events : []).filter(function (e) { return e.origin !== "model" && e.teams.indexOf(i) >= 0; }), now = refNow();
  // transactions have a day and no time, so the day's headlines would push them out of the ten shown: the rest of them follow
  // (only without the dated moves below, which reach further back: DEC-072)
  var deals = (D.moves ? [] : evs.slice(10)).filter(function (e) { return e.type === "transaction"; }).slice(0, 8); evs = evs.slice(0, 10);
  body.appendChild(section("News and transactions", evs.length ? [el("ul", { class: "u-evlist" }, eventRows(evs, now).rows), deals.length ? el("p", { class: "u-note", text: "Earlier transactions:" }) : null, deals.length ? el("ul", { class: "u-evlist" }, eventRows(deals, now).rows) : null].filter(Boolean) : el("p", { class: "u-note", text: "No events for this team in the current data." })));
  if (!page) body.appendChild(movesSection(i, false));
  body.appendChild(teamMediaSection(i));
  var ng = nextGameOf(i, M);
  if (ng >= 0) {
    var G = GAMES[ng], x = (M && M.games.filter(function (g) { return g.gi === ng; })[0]) || mergeGame(ng, null), opp = G[2] === i ? G[3] : G[2], home = G[3] === i;
    var lt = lineText(x), mine = modeProb(ng), rb = ratingsBlendProb(ng);
    var kids = [el("p", {}, [el("b", { text: (home ? "vs " : "at ") + TEAMS[opp].name }), " · week " + G[1] + " · " + (x.kickoff ? fmtKick(x.kickoff) : G[5]) + (G[4] ? " · neutral site" : "")]),
      el("p", { class: "u-note", text: "Line: " + lt.text + (lt.src ? " (" + lt.src + ")" : "") }),
      el("p", { class: "u-note", text: "Win chance: " + fmtPct(home ? mine : 1 - mine) + " on this page; ratings alone " + fmtPct(home ? rb : 1 - rb) + (G[6] != null ? ", market " + fmtPct(home ? G[6] : 1 - G[6]) : ", no market line yet") + "." })];
    if (x.weather) kids.push(el("p", { class: "u-note" }, [weatherText(x.weather) + ". Not part of the forecast. ", weatherCredit(x.weather.source)]));
    kids.push(el("button", { type: "button", class: "u-btn", text: "Game detail", onclick: function () { openGame(x.key); } }));
    body.appendChild(section("Next game", kids));
  }
  body.appendChild(el("p", { class: "u-note", text: divisionGamesLeft(i) + " division games left." }));
  var pw = proveWrong(i, M);
  body.appendChild(section("What could prove this wrong?", [el("ol", { class: "u-list u-prove" }, pw.map(function (x) { return el("li", { text: x.text }); })),
    el("p", { class: "u-note", text: "Computed from the data on this page by fixed rules, strongest first. Not written by an AI model." })], "u-prove"));
}
