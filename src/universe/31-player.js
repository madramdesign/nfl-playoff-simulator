// A player's page (F65, DEC-087, ?view=player&who=00-0039337): what the page already knows about one player, put together
// by his league id and never by his name alone. His earlier seasons come from /api/player. The first half is pure (tested
// in test/player.test.js). Nothing here is used by the forecast.
var WHO_ID_RE = /^\d\d-\d{7}$/;
var PLAYER_COLS = {
  passing: ["g", "cmp", "att", "yds", "td", "int", "sk", "ypa", "cmppct", "epadb"], rushing: ["g", "car", "yds", "ypc", "td", "fl", "epa"], receiving: ["g", "tgt", "rec", "yds", "ypr", "td", "epat"],
  defense: ["g", "solo", "ast", "tfl", "sk", "hit", "int", "pd", "ff", "td"], kicking: ["g", "fgm", "fga", "fgpct", "lng", "xpm", "xpa"], punting: ["g", "pt", "avg", "navg", "in20", "lng"], returns: ["g", "pr", "pryd", "kr", "kryd", "td"] };
var PLAYER_TOP = { passing: ["yds", "td", "int", "epadb"], rushing: ["yds", "ypc", "td", "epa"], receiving: ["rec", "yds", "td", "epat"], defense: ["sk", "int", "pd", "tfl"], kicking: ["fgm", "fgpct", "lng"], punting: ["navg", "in20"], returns: ["pryd", "kryd", "td"] };
var RESERVE_WORDS = { RES: "on a reserve list", PUP: "on the PUP list", RSN: "on the non-football injury list" };
function rowById(T, id) { var k = T ? T.cols.indexOf("id") : -1; return k < 0 ? null : T.rows.filter(function (r) { return r[k] === id; })[0] || null; }
function statDef(S, tab, id) { return ((S && S.defs && S.defs[tab]) || []).filter(function (d) { return d.id === id; })[0] || null; }

// Who he is and what is known of him now. set: this season's statistics (the whole season from the server, or the page's
// copy with the leaders). Returns null when nobody here has this id.
function playerFacts(id, set, fabric, moves, practice) {
  if (!WHO_ID_RE.test(String(id))) return null;
  var F = fabric || {}, out = { id: id, name: null, pos: null, team: null, injury: null, reserve: null, pool: null, moves: [], movesKnown: false, practice: null }, p = set && set.players && set.players[id];
  Object.keys(F.injuries || {}).forEach(function (a) {
    (F.injuries[a].players || []).forEach(function (x) { if (x.gsisId === id) { out.injury = x; out.team = a; } });
    (F.injuries[a].reserve || []).forEach(function (x) { if (x.gsisId === id) { out.reserve = x; out.team = a; } });
  });
  ((F.pool && F.pool.players) || []).forEach(function (x) { if (x.gsisId === id) { out.pool = x; if (x.group !== "practice") out.team = null; else if (x.team) out.team = x.team; } });
  var seen = out.injury || out.reserve || out.pool;
  if (p) { out.name = p[0]; out.pos = p[1]; if (!seen) { out.team = statTeam(p[2]); out.teamFrom = "statistics"; } } else if (seen) { out.name = seen.name; out.pos = seen.pos; }
  var rows = moves && moves.v === 1 && Array.isArray(moves.rows) ? moves.rows : []; out.movesKnown = rows.some(function (r) { return r.length > 5; });
  rows.forEach(function (r) { if (r[5] !== id) return; if (!out.name) out.name = r[4]; var c = moves.codes[r[3]] || ["other", "Move"];
    if (!seen && !out.moves.length) { out.team = c[0] === "cut" || r[1] == null ? null : TEAMS[r[1]].a; out.teamFrom = "moves"; }   // the newest move is newer than the statistics
    var t = TEAMS[r[1]], o = r[2] == null ? null : TEAMS[r[2]]; out.moves.push({ date: r[0], text: c[0] === "trade" && o ? "Traded from the " + o.nick + " to the " + t.nick : /^Claimed/.test(c[1]) && o ? "Claimed off waivers by the " + t.nick + " from the " + o.nick : t.nick + ": " + c[1].charAt(0).toLowerCase() + c[1].slice(1) + (o ? " (from the " + o.nick + ")" : "") }); });
  // the practice report has names only: used when exactly one line of his own team's report carries the name the same source gives him
  if (out.injury && practice && practice.v === 1) out.practice = practice.weeks.map(function (w) {
    var t = w.teams[out.team], hit = t ? t.p.filter(function (x) { return x[0] === out.injury.name; }) : []; return hit.length === 1 && t.days.length ? { w: w.w, days: t.days, letters: hit[0][5], part: hit[0][2], status: hit[0][3] } : null; }).filter(Boolean);
  return out.name ? out : null;
}
// His status in one sentence, from the reports only. "" when he is on no report: that is not a statement that he is fit.
function playerStatus(f, week) {
  if (f.pool && f.pool.group !== "practice") return "On no roster in the latest files.";
  if (f.reserve) return "He is " + (RESERVE_WORDS[f.reserve.status] || "on a reserve list") + (f.reserve.since ? " since week " + f.reserve.since : "") + ".";
  if (f.injury) { var s = f.injury.status, listed = /^(Out|Doubtful|Questionable)$/.test(s || ""); return (listed ? "Listed " + s.toLowerCase() : "On the injury report with no game status") + (week ? " for week " + week : "") + (f.injury.type ? " (" + f.injury.type.toLowerCase() + ")" : "") + "."; }
  return f.pool ? "On the " + (TIDX[f.team] != null ? TEAMS[TIDX[f.team]].nick + "’ " : "") + "practice squad." : "";
}
// The tables to show, his position's own first: the ones with a row in any of the seasons.
function playerTabs(pos, seasons) {
  var first = { QB: "passing", RB: "rushing", FB: "rushing", HB: "rushing", WR: "receiving", TE: "receiving", K: "kicking", P: "punting" }[pos] || "defense";
  return [first].concat(Object.keys(PLAYER_COLS)).filter(function (t, k, all) { return all.indexOf(t) === k && seasons.some(function (s) { var r = s.tables[t]; return r && PLAYER_COLS[t].some(function (c) { return c !== "g" && c !== "lng" && r[c]; }); }); });
}
// This season from the page's own statistics, in the shape the server gives a season in.
function playerSeason(set, id) {
  if (!set) return null; var o = { y: set.season, through: set.through, team: (set.players[id] || [])[2], tables: {} }, any = false;
  Object.keys(PLAYER_COLS).forEach(function (t) { var T = set.tables[t], r = rowById(T, id); if (!r) return; any = true; o.tables[t] = {}; T.cols.forEach(function (c, i) { if (c !== "id" && r[i] != null) o.tables[t][c] = r[i]; }); });
  return any ? o : null;
}
// Where he stands among players with enough plays to count (the NFL's own minimums): [{label, text, rank, of, how}].
// A rank needs the whole season's table; a count is ranked by most, an average by its better direction, a passer's interceptions not at all.
function playerTop(S, set, tab, id) {
  var cols = (PLAYER_TOP[tab] || []).map(function (c) { var d = statDef(S, tab, c), T = set.tables[tab]; return d && T && T.cols.indexOf(c) >= 0 ? Object.assign({ table: tab, key: tab + "." + c, at: T.cols.indexOf(c) }, d) : null; }).filter(Boolean);
  var all = statRows(set, tab, cols, { all: true }), me = all.rows.filter(function (r) { return r.id === id; })[0], reg = statRows(set, tab, cols, { all: false }).rows; if (!me) return [];
  return cols.map(function (c) {
    var v = me.v[c.key], total = c.unit === "n" || c.unit === "num" || c.unit == null, good = total ? (tab === "passing" && c.id === "int" ? 0 : 1) : c.good, pool = total ? all.rows : reg, inn = set.full && good && v != null && (total ? v > 0 : reg.some(function (r) { return r.id === id; }));
    return v == null ? null : { label: c.label, text: statText(v, c.unit), how: c.how, rank: inn ? 1 + pool.filter(function (r) { return r.v[c.key] != null && (r.v[c.key] - v) * good > 0; }).length : null, of: inn ? pool.length : null };
  }).filter(Boolean);
}
// Week by week: [{w, pts, opp, snap}], only the weeks he has a number for.
function playerWeeks(set, id) {
  var T = set && set.tables.fantasy, r = rowById(T, id); if (!r) return []; var at = function (c) { var k = T.cols.indexOf(c); return k < 0 || !Array.isArray(r[k]) ? [] : r[k]; }, a = at("wk"), b = at("wkopp"), c = at("wksnap"), out = [];
  for (var i = 0; i < Math.max(a.length, b.length, c.length); i++) if (a[i] != null || b[i] != null || c[i] != null) out.push({ w: i + 1, pts: a[i], opp: b[i], snap: c[i] });
  return out;
}
Object.assign(NFLU, { playerFacts: playerFacts, playerStatus: playerStatus, playerTabs: playerTabs, playerSeason: playerSeason, playerTop: playerTop, playerWeeks: playerWeeks });

// ---- drawing ----
// The label of an injury fact: an older week's report is called that, never current (as in the team panel).
function injuryLabel(p, week) { var id = p && p.source || "nflverse-injuries", P = store.get("payload"); return factLabel("injury-status", id, id === "nflverse-injuries" ? { week: week, now: P && P.week } : null); }
// Draws again only when something changed, so an update does not send a table scrolled sideways back to its start.
function drawOver(host, draw) {
  var box = el("div", {}); draw(box); if (host.childNodes.length && host.innerHTML === box.innerHTML) return;
  var at = dict(); host.querySelectorAll(".u-scrollx,.u-tscroll").forEach(function (e) { at[e.getAttribute("data-fk")] = e.scrollLeft; });
  keepFocus(host, function () { clearNode(host); while (box.firstChild) host.appendChild(box.firstChild); });
  host.querySelectorAll(".u-scrollx,.u-tscroll").forEach(function (e) { if (at[e.getAttribute("data-fk")]) e.scrollLeft = at[e.getAttribute("data-fk")]; });
}
var playerGot = dict();
function openPlayer(id) { if (!WHO_ID_RE.test(String(id))) return; store.set({ view: "player", who: id, team: null, game: null }); ROOT.scrollTo(0, 0); setTimeout(jumpLand, 0); }
// A name that leads to his page when his id is known, else just the name.
function playerLink(id, name) { return WHO_ID_RE.test(String(id || "")) ? el("button", { type: "button", class: "u-linkb u-pname", "data-fk": "pl-" + id, text: name, onclick: function () { openPlayer(id); } }) : el("b", { text: name }); }
function fetchPlayer(id) {
  var g = playerGot[id]; if (!canPoll() || g && (g.busy || g.set || Date.now() - g.tried < 60e3)) return;
  g = playerGot[id] = { busy: true, tried: Date.now() };
  fetch("api/player/" + id, { cache: "no-cache" }).then(function (r) { return r.json().catch(function () { return null; }).then(function (x) {
    if (r.status === 404 && x && x.error) return { v: 1, id: id, seasons: [] }; if (r.status === 404) { g.none = true; throw new Error("no server"); } if (!r.ok) throw new Error("answered " + r.status); return x; }); }).then(function (x) {
    if (!x || x.v !== 1 || x.id !== id || !Array.isArray(x.seasons)) throw new Error("unexpected shape"); g.set = x;
  }).catch(function (e) { g.error = e.message || "no answer"; }).then(function () { g.busy = false; renderPlayer(); });
}
function buildPlayerPage() { var host = byId("playerView"); if (host) host.appendChild(el("div", { id: "uPlayerPage" })); }
function renderPlayer() {
  var host = byId("uPlayerPage"), st = store.get(); if (!host || st.view !== "player") return;
  drawOver(host, function (host) { try { drawPlayer(host, st.who); } catch (e) { uReport("player", e); host.appendChild(el("p", { class: "u-state u-error", text: "This page could not be drawn (" + (e && e.message || e) + ")." })); } });
}
function drawPlayer(host, id) {
  var S = D.stats, P = store.get("payload"), F = Object.assign({}, D.fabric || {}, P || {}), got, set; if (!F.pool && D.fabric) F.pool = D.fabric.pool;
  if (S) { fetchStats(S.season); got = statGot[S.season]; set = got && got.set || S; }
  if (WHO_ID_RE.test(String(id))) fetchPlayer(id);
  var c = playerGot[id] || {}, f = playerFacts(id, set, F, D.moves, D.practice), past = c.set && c.set.seasons || [];
  if (!f && past.length) f = { id: id, name: c.set.name, pos: c.set.pos, team: null, moves: [], movesKnown: false };
  if (!f) { var wait = c.busy || got && got.busy; document.title = "Player · NFL Universe"; host.appendChild(el("h1", { tabindex: "-1", "data-fk": "pl-h1", text: "Player" })); host.appendChild(el("p", { class: "u-state " + (wait ? "u-loading" : "u-empty"), role: "status", text: wait ? "Loading…" : id ? "Nobody here has that player id." : "Choose a player: press / or Go to, and type a name." })); return; }
  document.title = f.name + " · NFL Universe";
  var ti = f.team ? TIDX[f.team] : null, now = playerSeason(set, id), seasons = past.slice(); if (now && !seasons.some(function (s) { return s.y === now.y; })) seasons.push(now);
  var tabs = playerTabs(f.pos, seasons), wk = (f.injury || f.reserve) && P && P.injuries && P.injuries[f.team] && P.injuries[f.team].reportWeek;
  host.appendChild(el("div", { class: "u-dhead" }, el("div", {}, [el("h1", { tabindex: "-1", "data-fk": "pl-h1", text: f.name }), el("p", { class: "u-sub" }, [[POOL_NAMES_ONE[f.pos] || f.pos].filter(Boolean).join("") + (ti != null ? " · " : ""), ti != null ? teamLink(ti) : null, f.teamFrom && ti != null ? " (" + (f.teamFrom === "moves" ? "last move listed" : "last team in the statistics") + ")" : ""])])));
  var cards = el("div", { class: "u-pgrid" }), put = function (n) { if (n) cards.appendChild(n); };
  // status
  var kids = [], line = playerStatus(f, wk);
  if (f.injury || f.reserve) kids.push(injuryLabel(f.injury || f.reserve, wk));
  kids.push(el("p", { text: line || "On no injury report or reserve list in the current data. That is not the same as fit." }));
  if (f.injury) { var sn = starterNote(f.injury).replace(/^ · /, ""); if (sn) kids.push(el("p", { text: sn.charAt(0).toUpperCase() + sn.slice(1) + "." })); if (f.injury.practice) kids.push(el("p", { text: "Practice, latest: " + f.injury.practice.toLowerCase().replace(/ in practice$/, "") + "." })); }
  var nx = nextUpNote(f.injury && f.injury.nextUp ? f.injury : f.reserve); if (nx) kids.push(el("p", { text: nx }));
  var h = f.injury && f.injury.history || f.reserve && f.reserve.history;
  if (h) { kids.push(availabilityStrip(h)); kids.push(el("p", { class: "u-note", text: availabilitySummary(h) })); }
  (f.practice || []).forEach(function (w) { kids.push(el("p", {}, ["Week " + w.w + " practice: "].concat(w.days.map(function (d, k) { return el("span", { class: "u-prday" }, [new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) + " ", practiceMark(w.letters[k])]); })))); });
  if (f.pool) kids.push(el("button", { type: "button", class: "u-btn", "data-fk": "pp-pool", text: "See him on the Free agents page", onclick: function () { jumpGo({ kind: "player", go: { player: f.name, pos: f.pool.pos } }); } }));
  put(section("Status", kids));
  // this season
  if (now && tabs.length) { var tab = tabs.filter(function (t) { return now.tables[t]; })[0], top = tab ? playerTop(S, set, tab, id) : [];
    if (top.length) put(section(now.y + " season, through week " + now.through, [el("div", { class: "u-ptiles" }, top.map(function (x) { return el("div", { class: "u-ptile", title: x.how || null }, [el("b", { text: x.text }), el("span", { text: x.label }), x.rank ? el("small", { text: "#" + x.rank + " of " + x.of }) : null]); })), el("p", { class: "u-note", text: "Ranks for averages count only players with enough plays (the NFL's minimums)." })])); }
  // roster moves
  if (f.moves.length) put(section("Roster moves this season", [labelNode({ kind: "reported", text: "Reported: NFL transactions via nflverse", why: "The league's own list of transactions, as nflverse publishes it, matched by his league id." }), el("ul", { class: "u-list" }, f.moves.map(function (m) { return el("li", {}, [el("span", { class: "u-mvday", text: shortDay(m.date) }), " · " + m.text]); }))]));
  host.appendChild(cards);
  // season by season
  tabs.forEach(function (t) {
    var cols = PLAYER_COLS[t].map(function (k) { return statDef(S, t, k); }).filter(Boolean), rows = seasons.filter(function (s) { return s.tables[t]; }).sort(function (a, b) { return b.y - a.y; });
    host.appendChild(section(STAT_TAB_NAMES[t] + " by season", el("div", { class: "u-scrollx", tabindex: "0", role: "region", "data-fk": "ps-" + t, "aria-label": STAT_TAB_NAMES[t] + " by season" }, el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Season" }), el("th", { text: "Team" })].concat(cols.map(function (d) { return el("th", { class: "u-num", title: d.how || null, text: d.label }); })))),
      el("tbody", {}, rows.map(function (s) { return el("tr", {}, [el("td", { text: String(s.y) }), el("td", { text: statTeam(s.team) || "–" })].concat(cols.map(function (d) { return el("td", { class: "u-num", text: statText(s.tables[t][d.id], d.unit) }); }))); }))]))));
  });
  if (!tabs.length && !c.busy && (!c.error || c.none)) host.appendChild(el("p", { class: "u-note", text: (c.none || !canPoll() ? "This copy of the page has no statistics for him." : "No statistics are saved for him.") + (f.pos && /^(OL|C|G|T|OT|OG|LS)$/.test(f.pos) ? " Blockers have none in our sources beyond snap counts." : "") }));
  var weeks = playerWeeks(set, id);
  if (weeks.length) host.appendChild(section("Week by week, " + set.season, el("div", { class: "u-scrollx", tabindex: "0", role: "region", "data-fk": "ps-wk", "aria-label": "Week by week" }, el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, ["Week", "Fantasy points (PPR)", "Carries + targets", "Share of snaps"].map(function (x, k) { return el("th", { class: k ? "u-num" : null, text: x }); }))),
    el("tbody", {}, weeks.slice().reverse().map(function (w) { return el("tr", {}, [el("td", { text: String(w.w) }), el("td", { class: "u-num", text: w.pts == null ? "–" : w.pts.toFixed(1) }), el("td", { class: "u-num", text: w.opp == null ? "–" : String(w.opp) }), el("td", { class: "u-num", text: w.snap == null ? "–" : Math.round(w.snap * 100) + "%" })]); }))]))));
  host.appendChild(el("p", { class: "u-note", text: (c.busy ? "Loading his earlier seasons… " : !canPoll() || c.none ? "This copy of the page carries this season's leaders only; the live site has every season since 1999. " : c.error ? "His earlier seasons could not be loaded (" + c.error + "). " : "") + "Regular seasons only. A player who changed teams is shown with the last one that season. Not part of the forecast." }));
  host.appendChild(el("p", { class: "u-credit", text: "Data: nflverse (CC BY 4.0)" }));
}
var POOL_NAMES_ONE = { QB: "Quarterback", RB: "Running back", FB: "Fullback", WR: "Wide receiver", TE: "Tight end", OL: "Offensive line", DL: "Defensive line", LB: "Linebacker", DB: "Defensive back", CB: "Cornerback", S: "Safety", K: "Kicker", P: "Punter", LS: "Long snapper" };
