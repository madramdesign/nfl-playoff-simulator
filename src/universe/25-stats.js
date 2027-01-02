// The Statistics page (DEC-065, ?view=stats): team and player statistics, how each is worked out, and how complete they
// are. Everything comes from D.stats (scripts/stats.py): this season with the page, every other season from the server's
// /api/stats. Nothing here is used by the forecast. The first half is pure (tested in test/stats.test.js).
var STAT_TAB_NAMES = { teams: "Teams", passing: "Passing", rushing: "Rushing", receiving: "Receiving", fantasy: "Fantasy", defense: "Defense", kicking: "Kicking", punting: "Punting", returns: "Returns", snaps: "Snaps", about: "Sources and coverage" };
var STAT_CHART = { teams: "teamChart", passing: "passChart", receiving: "recChart" };   // the FTN table that belongs to a tab
// the NFL's own minimums for its averages, per game the team has played
var STAT_MIN = { passing: ["att", 14, "passes"], rushing: ["car", 6.25, "carries"], receiving: ["rec", 1.875, "catches"], punting: ["pt", 2.5, "punts"] };
var STAT_KIND = { raw: "as the source gives it", calculated: "counted or averaged from the source", estimated: "from a statistical model" };
var STAT_START = { teams: ["o_adj", "d_adj", "w"], passing: ["epadb", "yds"], rushing: ["yds", "epa"], receiving: ["yds", "epat", "tgt"], fantasy: ["ppr"], defense: ["sk"], kicking: ["fgm"], punting: ["navg"], returns: ["kryd"], snaps: ["off"] };
var STAT_ROWS = 50;
var STAT_TEAM = dict(); ((typeof UT !== "undefined" && UT && UT.teams) || []).forEach(function (t) { STAT_TEAM[t.nv] = t.a; });   // nflverse writes LA for the Rams
function statTeam(c) { return STAT_TEAM[c] || c; }
function statTable(tab) { return tab === "teams" ? "team" : tab; }

// One value as text. Missing is a dash, never zero.
function statText(v, unit, share) {
  if (v == null) return "–";
  var sign = function (d) { var t = Math.abs(v).toFixed(d); return (Number(t) === 0 ? "" : v > 0 ? "+" : "−") + t; };
  if (unit === "pct") return (v * 100).toFixed(1) + "%";
  if (unit === "epa") return sign(3);
  if (unit === "epa1" || unit === "pts") return sign(1);
  if (unit === "dec") return v.toFixed(1);
  if (unit === "dec2") return v.toFixed(2);
  if (unit === "min") { var s = Math.round(v * 60); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  if (unit === "weeks") { var l = statLast(v, 5); return l.length ? l.map(function (x) { return share ? Math.round(x * 100) + "%" : String(x); }).join(" · ") : "–"; }
  return (Math.round(v * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: Math.round(v * 10) % 10 ? 1 : 0 });   // half sacks
}
function statLast(v, n) { return Array.isArray(v) ? v.filter(function (x) { return x != null; }).slice(-n) : []; }
// What a column sorts by: a list of weeks by the average of its last three.
function statKey(v) { if (!Array.isArray(v)) return v == null ? null : v; var l = statLast(v, 3); return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; }

// The tab's columns in groups: [{name, cols: [definition + where]}]. Columns with no value at all this season are listed apart.
function statGroups(defs, set, tab) {
  var out = [], by = dict(), none = [];
  var add = function (key, d) {
    var t = set.tables[key], i = t ? t.cols.indexOf(d.id) : -1;
    if (i < 0 || !t.rows.some(function (r) { return r[i] != null; })) { none.push(d); return; }
    var src = d.from === "nflverse-pbp" ? "Play by play" : /ftn|participation/.test(d.from) ? "Charted by FTN" : "Totals", g = tab === "teams" ? d.group : tab === "fantasy" || tab === "snaps" ? STAT_TAB_NAMES[tab] : src;
    if (d.id === "g" && tab !== "teams") return;   // games are in every view, beside the name
    if (!by[g]) { by[g] = { name: g, cols: [] }; out.push(by[g]); }
    by[g].cols.push(Object.assign({ table: key, key: key + "." + d.id, at: i }, d));
  };
  (defs[statTable(tab)] || []).forEach(function (d) { add(statTable(tab), d); });
  if (STAT_CHART[tab]) (defs[STAT_CHART[tab]] || []).forEach(function (d) { add(STAT_CHART[tab], d); });
  return { groups: out, none: none };
}
// Rows for a tab: [{id, name, pos, team, g, v: {column key: value}}], filtered and sorted; missing values always last.
// f: {q, team, all, sort: column key, dir: 1 or -1}
function statRows(set, tab, cols, f, aliases) {
  var T = set.tables[statTable(tab)]; if (!T) return { rows: [], of: 0, min: null };
  var idx = dict(), gi = T.cols.indexOf("g"), top = 0, m = STAT_MIN[tab], mi = m ? T.cols.indexOf(m[0]) : -1, q = String(f.q || "").trim().toLowerCase();
  if (STAT_CHART[tab] && set.tables[STAT_CHART[tab]]) set.tables[STAT_CHART[tab]].rows.forEach(function (r) { idx[r[0]] = r; });
  T.rows.forEach(function (r) { if (r[gi] > top) top = r[gi]; });
  var least = mi >= 0 ? m[1] * Math.min(top, set.games ? 2 * set.games / 32 : top) : 0;
  var list = T.rows.map(function (r) {
    var p = tab === "teams" ? null : set.players[r[0]] || [r[0], "", ""], v = dict();
    cols.forEach(function (c) { var x = c.table === statTable(tab) ? r : idx[r[0]]; v[c.key] = x ? x[c.at] : null; });
    var tc = statTeam(p ? p[2] : r[0]);
    return { id: r[0], name: p ? p[0] : tc, pos: p ? p[1] : "", team: tc, g: r[gi], ok: mi < 0 || r[mi] >= least, v: v };
  });
  var hit = list.filter(function (x) {
    if (f.team && x.team !== f.team) return false;
    if (q) return (x.name + " " + x.team + " " + (aliases && aliases[x.team] || "")).toLowerCase().indexOf(q) >= 0;
    return f.all || x.ok;
  });
  var dir = f.dir || -1;
  hit.sort(function (a, b) {
    if (f.sort === "name") return dir * a.name.localeCompare(b.name);
    var x = f.sort === "g" ? a.g : statKey(a.v[f.sort]), y = f.sort === "g" ? b.g : statKey(b.v[f.sort]);
    if (x == null || y == null) return (x == null) - (y == null) || a.name.localeCompare(b.name);
    return dir * (x - y) || a.name.localeCompare(b.name);
  });
  return { rows: hit, of: T.of || T.rows.length, min: mi >= 0 ? Math.ceil(least) + " " + m[2] : null };
}
// The bottom rows: counts added up, and for teams the plain average of the teams. A rate cannot be added, so its total is a dash.
function statTotals(rows, cols, teams) {
  var sum = function (l) { return l.reduce(function (a, b) { return a + b; }, 0); }, of = function (f) { return rows.map(f).filter(function (x) { return typeof x === "number"; }); };
  var adds = function (c) { return (c.unit === "n" || c.unit === "epa1" || /^(std|half|ppr)$/.test(c.id)) && !/longest/i.test(c.label); };
  var total = { name: "Total", g: "–", v: dict() }, avg = { name: "Average", g: "–", v: dict() }, games = of(function (r) { return r.g; });
  if (games.length) avg.g = statText(sum(games) / games.length, "dec");
  cols.forEach(function (c) {
    var l = of(function (r) { return r.v[c.key]; }), m = l.length ? sum(l) / l.length : null;
    total.v[c.key] = l.length && adds(c) ? statText(sum(l), c.unit) : "–"; avg.v[c.key] = c.unit !== "n" || m == null ? statText(m, c.unit) : Math.abs(m) < 100 ? statText(m, "dec") : statText(Math.round(m), "n");
  });
  var any = cols.some(function (c) { return total.v[c.key] !== "–"; });     // nothing but rates: no total row
  return (any ? [total] : []).concat(teams ? [avg] : []);
}
function statSort(cols, tab) { var c = STAT_START[tab].map(function (k) { return cols.filter(function (x) { return x.id === k; })[0]; }).filter(Boolean)[0] || cols[0]; return c ? { sort: c.key, dir: c.good === -1 ? 1 : -1 } : { sort: "name", dir: 1 }; }
// A season as the server sends it, in the shape of D.stats.
function statSeason(x) {
  if (!x || x.v !== 1 || !x.stats || !x.stats.tables || !x.stats.tables.team) return null;
  var s = x.stats, c = x.charting; return { season: s.season, through: s.through, games: s.games, made: s.made, players: s.players, tables: Object.assign({}, s.tables, c ? c.tables : {}), sources: Object.assign({}, s.sources, c ? c.sources : {}), full: true };
}
function statSpan(x, last) { return !x ? "no season" : x[0] === x[1] ? String(x[0]) : x[0] + " to " + x[1] + (x[2] < x[1] - x[0] + 1 ? " (" + x[2] + " seasons)" : ""); }
function statPct(a, b) { if (!b) return "unknown"; if (a === b) return "100%"; return (Math.floor(a / b * 1000) / 10).toFixed(1) + "%"; }   // never rounded up to 100%
Object.assign(NFLU, { stats: { text: statText, groups: statGroups, rows: statRows, totals: statTotals, sort: statSort, season: statSeason, key: statKey, span: statSpan, pct: statPct, tabs: STAT_TAB_NAMES } });

// ---------------------------------------------------------------- the page
var statF = { group: dict(), q: "", team: "", all: false, every: false, sort: dict(), season: null }, statGot = dict(), statTabDrawn = null;
var STAT_ALIAS = dict(); TEAMS.forEach(function (t) { STAT_ALIAS[t.a] = t.name; });
function fetchStats(y) {
  var g = statGot[y]; if (!canPoll() || g && (g.busy || g.set || Date.now() - g.tried < 60e3)) return;
  g = statGot[y] = { busy: true, tried: Date.now() };
  fetch("api/stats?season=" + y, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("answered " + r.status); return r.json(); }).then(function (x) {
    g.set = statSeason(x); if (!g.set || g.set.season !== y) { g.set = null; throw new Error("unexpected shape"); }
  }).catch(function (e) { g.error = e.message || "no answer"; }).then(function () { g.busy = false; renderStats(); renderPlayer(); });
}
function buildStats() {
  var host = byId("statsView"); if (!host) return;
  host.appendChild(el("div", { class: "u-poolhead" }, [el("h1", { text: "Statistics" }), el("span", { class: "u-badge", id: "uStatBadge" })]));
  host.appendChild(el("p", { class: "u-poollead", id: "uStatLead" }));
  if (!D.stats) return;
  host.appendChild(el("div", { class: "u-poolbar" }, el("div", { class: "u-seg", id: "uStatTabs", role: "group", "aria-label": "Which statistics" })));
  var S = D.stats, sea = el("select", { id: "uStatSeason", "aria-label": "Season" }, S.seasons.slice().reverse().map(function (x) { return el("option", { value: String(x.y), text: String(x.y) }); }));
  sea.addEventListener("change", function () { statF.season = Number(sea.value); statF.every = false; renderStats(); });
  var q = el("input", { type: "search", class: "u-search", id: "uStatQ", placeholder: "Player or team", "aria-label": "Search players and teams", autocomplete: "off" }), tm = 0;
  q.addEventListener("input", function () { clearTimeout(tm); tm = setTimeout(function () { statF.q = q.value; renderStats(); }, 120); });
  var team = el("select", { id: "uStatTeam", "aria-label": "Team" }, [el("option", { value: "", text: "All teams" })].concat(TEAMS.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (t) { return el("option", { value: t.a, text: t.name }); })));
  team.addEventListener("change", function () { statF.team = team.value; renderStats(); });
  var who = el("select", { id: "uStatWho", "aria-label": "Which players" }, [el("option", { value: "", text: "Regulars" }), el("option", { value: "all", text: "Everyone" })]);
  who.addEventListener("change", function () { statF.all = who.value === "all"; renderStats(); });
  host.appendChild(el("div", { class: "u-poolbar", id: "uStatBar" }, [canPoll() ? sea : null, team, who, q].filter(Boolean)));
  host.appendChild(el("div", { class: "u-poolbar" }, el("div", { class: "u-seg", id: "uStatGroups", role: "group", "aria-label": "Which columns" })));
  host.appendChild(el("div", { id: "uStatBody" }));
}
function segButtons(box, prefix, list, cur, pick) {
  keepFocus(box, function () { clearNode(box); list.forEach(function (x) { box.appendChild(el("button", { type: "button", "data-fk": prefix + x[0], "aria-pressed": cur === x[0] ? "true" : "false", text: x[1], onclick: function () { pick(x[0]); } })); }); });
}
function renderStats() {
  var host = byId("statsView"); if (!host || store.get("view") !== "stats") return;
  var S = D.stats, lead = byId("uStatLead"), badge = byId("uStatBadge");
  if (!S) { badge.hidden = true; lead.textContent = "No statistics are saved with this page yet."; return; }
  var tab = STAT_TAB_NAMES[store.get("stat")] ? store.get("stat") : "teams", y = statF.season || S.season, about = tab === "about", body = byId("uStatBody");
  fetchStats(y); var got = statGot[y], set = got && got.set || (y === S.season ? S : null), at = Date.parse(S.sources["nflverse-pbp"] && S.sources["nflverse-pbp"].modified);
  badge.hidden = y !== S.season; badge.textContent = "Source updated " + (isFinite(at) ? fmtAge((Date.now() - at) / 1000) + " ago" : "at an unknown time"); badge.title = isFinite(at) ? new Date(at).toLocaleString() : "";
  var info = S.seasons.filter(function (x) { return x.y === y; })[0];
  lead.textContent = about ? "Where each number comes from, how it is worked out, and what is missing." : y + " regular season" + (info ? ", through week " + info.through + " (" + info.games + (info.of && info.of !== info.games ? " of " + info.of : "") + " games)." : ".") + " Shown for information; the forecast does not use these.";
  segButtons(byId("uStatTabs"), "stat-", Object.keys(STAT_TAB_NAMES).filter(function (t) { return t === "about" || S.tables[statTable(t)] || canPoll(); }).map(function (t) { return [t, STAT_TAB_NAMES[t]]; }), tab, function (t) { statF.every = false; store.set({ stat: t }); });
  byId("uStatBar").hidden = about; byId("uStatGroups").parentNode.hidden = about;
  if (byId("uStatSeason")) byId("uStatSeason").value = String(y);
  byId("uStatTeam").hidden = tab === "teams"; byId("uStatWho").hidden = !STAT_MIN[tab] || !!statF.team;      // one team: all its players, so the total is whole
  if (about) { clearNode(body); drawStatAbout(body, S); return; }
  if (!set || !set.tables[statTable(tab)]) {
    byId("uStatGroups").parentNode.hidden = true; clearNode(body);
    var wait = !got || got.busy; body.appendChild(el("p", { class: "u-state " + (wait ? "u-loading" : "u-empty"), role: "status", text: wait ? "Loading " + y + "…" : "The server did not send this table (" + (got.error || "not available for " + y) + ")." })); return;
  }
  var G = statGroups(S.defs, set, tab), names = G.groups.map(function (g) { return g.name; }), pick = names.indexOf(statF.group[tab]) >= 0 ? statF.group[tab] : names[tab === "teams" ? Math.max(0, names.indexOf("Offense")) : 0], g = G.groups[names.indexOf(pick)];
  byId("uStatGroups").parentNode.hidden = names.length < 2;
  segButtons(byId("uStatGroups"), "statg-", names.map(function (n) { return [n, n]; }), pick, function (n) { statF.group[tab] = n; renderStats(); });
  var sk = tab + "/" + pick, o = statF.sort[sk] || statSort(g.cols, tab), R = statRows(set, tab, g.cols, { q: statF.q, team: tab === "teams" ? "" : statF.team, all: statF.all || !!statF.team && tab !== "teams", sort: o.sort, dir: o.dir }, STAT_ALIAS);
  var wrap = body.querySelector(".u-stat"), left = wrap ? wrap.scrollLeft : 0, same = statTabDrawn === sk; statTabDrawn = sk;
  keepFocus(body, function () { clearNode(body); drawStatTable(body, set, tab, g, R, o, function (key, first) { statF.sort[sk] = { sort: key, dir: o.sort === key ? -o.dir : first }; renderStats(); }); drawStatNotes(body, S, set, tab, g, G.none, R); });
  if (same && body.querySelector(".u-stat")) body.querySelector(".u-stat").scrollLeft = left;
}
function drawStatTable(body, set, tab, g, R, o, sortBy) {
  var n = tab === "teams" || statF.every ? R.rows.length : Math.min(STAT_ROWS, R.rows.length);
  if (!R.rows.length) { body.appendChild(el("p", { class: "u-state u-empty", role: "status", text: statF.q || statF.team ? "Nobody in this table matches." + (set.full ? "" : " This copy of the page carries the leaders only.") : "No rows." })); return; }
  var head = function (key, text, first, title, num) { var on = o.sort === key; return el("th", { scope: "col", class: num ? "u-num" : "", "aria-sort": on ? o.dir < 0 ? "descending" : "ascending" : "none" }, el("button", { type: "button", "data-fk": "sort-" + key, title: title || "", onclick: function () { sortBy(key, first); } }, [text, on ? el("span", { "aria-hidden": "true", text: o.dir < 0 ? " ▼" : " ▲" }) : null])); };
  var tb = el("tbody", {}, R.rows.slice(0, n).map(function (r) {
    var ti = TIDX[r.team], t = ti == null ? null : TEAMS[ti];
    return el("tr", {}, [el("th", { scope: "row" }, tab === "teams" ? t ? el("button", { type: "button", class: "u-tlink", "data-fk": "statt-" + r.team, text: t.name, onclick: function () { openTeam(ti); } }) : r.name : [playerLink(r.id, r.name), el("span", { class: "u-note", text: [r.pos, r.team].filter(Boolean).join(" · ") })]), el("td", { class: "u-num", text: r.g == null ? "–" : String(r.g) })]
      .concat(g.cols.map(function (c) { return el("td", { class: "u-num" + (o.sort === c.key ? " is-on" : ""), text: statText(r.v[c.key], c.unit, c.id === "wksnap") }); })));
  }));
  var kind = tab === "teams" ? "teams" : "players", foot = R.rows.length < 2 || tab !== "teams" && !statF.team ? null : el("tfoot", {}, statTotals(R.rows, g.cols, tab === "teams").map(function (x) {
    return el("tr", {}, [el("th", { scope: "row" }, [el("b", { text: x.name }), el("span", { class: "u-note", text: R.rows.length + " " + kind })]), el("td", { class: "u-num", text: x.g })].concat(g.cols.map(function (c) { return el("td", { class: "u-num", text: x.v[c.key] }); })));
  }));
  body.appendChild(el("div", { class: "u-scrollx u-stat", tabindex: "0", role: "region", "aria-label": STAT_TAB_NAMES[tab] + ": " + g.name }, el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [head("name", tab === "teams" ? "Team" : "Player", 1), head("g", "Games", -1, "", true)].concat(g.cols.map(function (c) { return head(c.key, c.label.replace(/^Allowed: (.)/, function (m, x) { return x.toUpperCase(); }), c.good === -1 ? 1 : -1, c.how, true); })))), tb, foot])));
  if (n < R.rows.length) body.appendChild(el("button", { type: "button", class: "u-btn", "data-fk": "stat-more", text: "Show all " + R.rows.length, onclick: function () { statF.every = true; renderStats(); } }));
}
function drawStatNotes(body, S, set, tab, g, none, R) {
  var said = [];
  if (g.name === "Defense" && tab === "teams") said.push("What opponents did against this defense, so lower is better for most columns.");
  if (R.min && !statF.all && !statF.q && !statF.team) said.push("Regulars: at least " + R.min + ". Choose Everyone for the rest.");
  if (!set.full && R.of > set.tables[statTable(tab)].rows.length) said.push("The leading " + set.tables[statTable(tab)].rows.length + " of " + R.of + " players. The live site has everyone" + (S.seasons.length > 1 ? ", and seasons back to " + S.seasons[0].y : "") + ".");
  if (tab !== "teams" && tab !== "snaps") said.push("A player traded during the season is listed once, with the latest team." + (statF.team ? " So the total can differ from the team's own." : ""));
  if (none.length) said.push("Not available for " + set.season + ": " + none.map(function (d) { return d.label.charAt(0).toLowerCase() + d.label.slice(1); }).join("; ") + ".");
  if (g.cols.some(function (c) { return /ftn|participation/.test(c.from); })) said.push("Charting: FTN Data via nflverse, CC BY-SA 4.0. Play callers and teams do not confirm it.");
  said.forEach(function (t) { body.appendChild(el("p", { class: "u-note", text: t })); });
  body.appendChild(hBlock("stat-how", "How these are worked out", [hTable(["Statistic", "How", "Kind", "Source"], g.cols.map(function (c) { return [c.label, c.how, STAT_KIND[c.kind], S.names[c.from] || c.from]; })), hNote("EPA is expected points added: how much a play changed the points a team could expect to score. Averages use runs and passes, penalties included, without kneels, spikes and two-point tries.")]));
  body.appendChild(hNote("Data: nflverse (CC BY 4.0)."));
}
function statSourceRows(S, now) {
  return Object.keys(S.sync.sources).map(function (id) {
    var x = S.sync.sources[id], s = S.sources[id] || {};
    return [S.names[id] || id, x.missing ? String(x.error).replace("not published", "not published yet") : x.error ? "failed: " + x.error : "working", x.lastOk ? hAgo(x.lastOk, now) : "never", s.modified ? hTime(s.modified) : "–", s.rows != null ? s.rows.toLocaleString("en-US") : "–"];
  });
}
function statCoverRows(S) {
  return S.seasons.slice().reverse().map(function (x) {
    return [String(x.y), x.of ? x.games + " of " + x.of : String(x.games), x.players.toLocaleString("en-US"), statPct(x.filled, x.cells), x.charted ? statPct(x.charted[0], x.charted[1]) : "–", x.off.length ? x.off.length + " of " + x.checks + " differ" : "all " + x.checks + " agree"];
  });
}
function drawStatAbout(body, S) {
  var now = Date.now(), sec = function (title, kids) { body.appendChild(el("section", { class: "u-statsec" }, [el("h2", { text: title })].concat(kids.filter(Boolean)))); };
  sec("Sources", [hTable(["Source", "State", "Last answer", "File dated", "Rows"], statSourceRows(S, now)), hNote("Checked with each data fetch, about every three hours; last on " + hTime(S.sync.checked) + ". A file that fails its checks is not used: the last good one stays.")]);
  sec("Seasons", [hTable(["Season", "Games", "Players", "Values filled", "Plays charted", "Checks"], statCoverRows(S)), hNote("Counted from the saved files. Values filled: cells with a value, of all cells in the tables. Empty ones are statistics the source did not record then, or an average with nothing to average.")]);
  var off = S.seasons.filter(function (x) { return x.off.length; });
  sec("Where two counts differ", [off.length ? el("ul", {}, off.slice().reverse().map(function (x) { return el("li", { text: x.y + ": " + x.off.map(function (t) { return t.charAt(0).toLowerCase() + t.slice(1); }).join("; ") + "." }); })) : hNote("Nowhere."), hNote("Both values are kept in the season's file. Neither is changed to match the other."), hNote("Corrections by the sources since this was first saved: " + S.corrections + ".")]);
  sec("Not available free and lawfully", [hTable(["Area", "Statistic", "Why", "Who sells it"], S.missing.map(function (m) { return [m.area, m.what, m.why, m.paid]; }))]);
  sec("Every statistic", Object.keys(S.defs).map(function (k) {
    var ds = S.defs[k]; return hBlock("def-" + k, ({ team: "Teams", teamChart: "Teams, charted", passChart: "Passing, charted", recChart: "Receiving, charted" }[k] || STAT_TAB_NAMES[k]) + ": " + ds.length, [hTable(["Statistic", "How", "Kind", "Source", "Seasons"], ds.map(function (d) { return [d.label, d.how, STAT_KIND[d.kind], S.names[d.from] || d.from, d.only || statSpan(S.span[k + "." + d.id])]; }))]);
  }));
}
// System health's block: the same facts, short.
function statsHealth(S, now) {
  if (!S) return hNote("No statistics are saved with this page.");
  var last = S.seasons[S.seasons.length - 1], bad = statSourceRows(S, now).filter(function (r) { return /^failed/.test(r[1]); }).length;
  return hBlock("stats", "Statistics: " + S.seasons.length + " seasons, " + (bad ? bad + " source" + (bad > 1 ? "s" : "") + " failed" : "sources working"), [hTable(["Source", "State", "Last answer", "File dated", "Rows"], statSourceRows(S, now)),
    hNote(last.y + ": " + last.games + (last.of ? " of " + last.of : "") + " games, " + statPct(last.filled, last.cells) + " of values filled, " + (last.off.length ? last.off.length + " of " + last.checks + " checks differ" : "all " + last.checks + " checks agree") + "."),
    el("button", { type: "button", class: "u-btn", text: "Full coverage", onclick: function () { store.set({ view: "stats", stat: "about" }); } })]);
}
