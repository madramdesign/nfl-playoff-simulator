// A team whose season can no longer go further (F64, DEC-083): out of the playoff race, knocked out, or champion. Its panel
// and page then open with a season review and the next draft in place of playoff odds that are settled. The first half is
// pure (tested in test/next.test.js). Everything is counted from results already on the page; nothing here is a forecast
// except the draft place, which says so.
function seasonOver(i) {
  var s = chanceText(i, "sb", null);
  return s === "Out" || s === "Won" || !!(FIELD && FIELD.seeds[TEAMS[i].c].indexOf(i) < 0);
}
// Every finished regular-season game of a team, oldest first: the page's own results, then finals only the feed has.
function finishedGames(i, M) {
  var out = [], add = function (week, away, home, as, hs, neutral) {
    var h = home === i; out.push({ week: week || null, opp: h ? away : home, home: h, neutral: !!neutral, me: h ? hs : as, them: h ? as : hs });
  };
  (D.played || []).forEach(function (g) { if (g[0] === i || g[1] === i) add(g[4], g[0], g[1], g[2], g[3], neutralGame(pastId(g[4], g[0], g[1]))); });
  resultGames(M).forEach(function (g) { if (g.gi >= 0 && g.state === "post" && (g.away === i || g.home === i) && num(g.awayScore) != null && num(g.homeScore) != null) add(GAMES[g.gi][1], g.away, g.home, g.awayScore, g.homeScore, GAMES[g.gi][4]); });
  return out.map(function (g, k) { return [g, k]; }).sort(function (a, b) { return (a[0].week || 0) - (b[0].week || 0) || a[1] - b[1]; }).map(function (x) { return x[0]; });
}
// The review's figures, or null before a game is played. Records are [won, lost, tied]. close: decided by 8 points or fewer.
function seasonReview(i, M) {
  var L = finishedGames(i, M); if (!L.length) return null;
  var R = { n: L.length, all: [0, 0, 0], home: [0, 0, 0], away: [0, 0, 0], neutral: [0, 0, 0], division: [0, 0, 0], close: [0, 0, 0], pf: 0, pa: 0, best: null, worst: null };
  L.forEach(function (g) {
    var k = g.me > g.them ? 0 : g.me < g.them ? 1 : 2, d = g.me - g.them;
    R.all[k]++; R[g.neutral ? "neutral" : g.home ? "home" : "away"][k]++; R.pf += g.me; R.pa += g.them;
    if (TEAMS[g.opp].c === TEAMS[i].c && TEAMS[g.opp].d === TEAMS[i].d) R.division[k]++;
    if (Math.abs(d) <= 8) R.close[k]++;
    if (d > 0 && (!R.best || d > R.best.me - R.best.them)) R.best = g;
    if (d < 0 && (!R.worst || d < R.worst.me - R.worst.them)) R.worst = g;
  });
  var H = D.history, peak = null;
  if (H && H.po) H.weeks.forEach(function (w, k) { var p = H.po[k][i]; if (num(p) != null && (!peak || p > peak.p)) peak = { week: w, p: p }; });
  R.peak = peak;
  return R;
}
function recWords(a) { return a[0] + "–" + a[1] + (a[2] ? "–" + a[2] : ""); }
// Place in the division by record alone: teams level on record share a place (the league's tiebreakers are not applied here).
function divisionPlace(i, M) {
  var pct = function (t) { var r = recordOf(t, M), n = r.w + r.l + r.t; return n ? (r.w + r.t / 2) / n : 0; }, mine = pct(i), up = 0, same = 0;
  var f = certain(GAMES.map(function () { return 0; })); if (f[i] === "z") return { place: 1, tied: false };
  TEAMS.forEach(function (x, t) { if (t === i || x.c !== TEAMS[i].c || x.d !== TEAMS[i].d) return; var p = pct(t); if (p > mine + 1e-9 || f[t] === "z") up++;   // the division is won: level on record with the winner is second
    else if (Math.abs(p - mine) <= 1e-9) same++; });
  return { place: up + 1, tied: same > 0 };
}
function ordinal(n) { return n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); }
// A team's first-round place from the simulation. set: every simulated season gives the same one, so results have settled it.
function draftPlace(i, r) {
  var at = r.draftSum[i] / r.n;
  return { at: at, set: !!FIELD && at === Math.round(at) && (r.top5[i] === 0 || r.top5[i] === r.n), text: null };
}
// The season in sentences: [[what, words]].
function reviewLines(i, M) {
  var R = seasonReview(i, M); if (!R) return [];
  var game = function (g) { return Math.max(g.me, g.them) + "–" + Math.min(g.me, g.them) + (g.home || g.neutral ? " against the " : " at the ") + TEAMS[g.opp].nick + (g.week ? ", week " + g.week : ""); }, out = [], played = function (a) { return a[0] + a[1] + a[2] > 0; };
  out.push(["Home and away", recWords(R.home) + " at home, " + recWords(R.away) + " away" + (played(R.neutral) ? ", " + recWords(R.neutral) + " at neutral sites" : "")]);
  out.push(["In the division", played(R.division) ? recWords(R.division) : "no games yet"]);
  out.push(["Close games", played(R.close) ? recWords(R.close) + " in games decided by 8 points or fewer" : "none decided by 8 points or fewer"]);
  out.push(["Points", R.pf + " scored, " + R.pa + " allowed (" + (R.pf === R.pa ? "level" : fmtSigned(R.pf - R.pa, 0)) + ")"]);
  out.push(["Biggest win", R.best ? game(R.best) : "no wins"]);
  out.push(["Heaviest loss", R.worst ? game(R.worst) : "no losses"]);
  if (R.peak && !(FIELD && FIELD.seeds[TEAMS[i].c].indexOf(i) >= 0)) out.push(["Best playoff chance", shareText(R.peak.p) + ", after week " + R.peak.week]);
  return out;
}
Object.assign(NFLU, { seasonOver: seasonOver, seasonReview: seasonReview, reviewLines: reviewLines, divisionPlace: divisionPlace, draftPlace: draftPlace, finishedGames: finishedGames, ordinal: ordinal });

// ---- drawing ----
function gamesLeftOf(i, M) { return GAMES.filter(function (g) { return g[2] === i || g[3] === i; }).length - (recordOf(i, M).feed || 0); }
function overTiles(i, r, M) {
  var rec = recordOf(i, M), P = divisionPlace(i, M), d = draftPlace(i, r), own = D.owners && D.owners[i], gone = own != null && own !== i && TEAMS[own], R = seasonReview(i, M), won = chanceText(i, "sb", null) === "Won", left = gamesLeftOf(i, M);
  return el("div", { class: "u-tiles" }, [[won ? "Champions" : "Out", won ? "Won the Super Bowl" : FIELD && FIELD.seeds[TEAMS[i].c].indexOf(i) >= 0 ? "Lost in the playoffs" : left ? "No way into the playoffs" : "Missed the playoffs"], [recStr(rec), left ? "Record so far" : "Final record"],
    [(P.tied ? "Tied " : "") + ordinal(P.place), "In the " + TEAMS[i].div], [d.set ? "No. " + d.at : "About No. " + Math.max(1, Math.round(d.at)), gone ? "First-round pick, owed to the " + gone.nick : "Next first-round pick"]].map(function (x, k) {
    return el("div", { class: "u-tile" + (k ? "" : " u-tile-over") }, [el("b", { text: x[0] }), el("span", { text: x[1] })]); }));
}
function reviewSection(i, M) {
  var L = reviewLines(i, M); if (!L.length) return null;
  var left = gamesLeftOf(i, M);
  return section("Season review", [el("table", { class: "u-table u-review" }, el("tbody", {}, L.map(function (x) { return el("tr", {}, [el("th", { scope: "row", text: x[0] }), el("td", { text: x[1] })]); }))),
    el("p", { class: "u-note", text: (left > 0 ? left + (left === 1 ? " game is" : " games are") + " still to play; " + (left === 1 ? "it counts" : "they count") + " for the draft order. " : "") + "Counted from the final scores, regular season only." })], "u-review");
}
// What comes next: the draft, the season's moves in numbers, and who they might sign.
function aheadSection(i, r) {
  var s = draftSection(i, r), rows = teamMoves(D.moves, i, "all"), n = {};
  rows.forEach(function (x) { n[x.group] = (n[x.group] || 0) + 1; });
  var bits = [["add", "signed or claimed"], ["cut", "cut"], ["trade", "traded"]].filter(function (x) { return n[x[0]]; }).map(function (x) { return n[x[0]] + " " + x[1]; });
  if (bits.length) s.appendChild(el("p", { text: "Moves on the league's list this season: " + bits.join(", ") + ". The dated list is " + (store.get("view") === "team" ? "on this page." : "on the full team page.") }));
  s.appendChild(el("button", { type: "button", class: "u-btn", "data-fk": "over-fit", text: "Who might they sign?", onclick: function () { store.set({ view: "pool", fit: TEAMS[i].a, team: null, game: null }); ROOT.scrollTo(0, 0); } }));
  s.id = "u-ahead"; return s;
}
