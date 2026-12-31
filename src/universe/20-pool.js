// The Free agents page (F59, ?view=pool): players a team could sign, from the payload's `pool` block (lib/fabric/pool.js).
// The first half is pure (tested in test/universe.test.js). The page says what the roster files show and what they
// cannot show; it never says a player will sign, or can.
var POOL_LABEL = { practice: "Practice squads", free: "Released this season", unsigned: "Unsigned all season" };
var POOL_ORDER = ["practice", "free", "unsigned"];
var POOL_SQUAD = { injured: "practice squad, injured", international: "practice squad, international spot" };
var POOL_LAST_TEXT = { cut: "cut by", "left practice squad": "left the practice squad of", "practice squad": "last on the practice squad of", "reserve list": "last on a reserve list of", "active roster": "last on the active roster of", other: "last listed by" };
var POS_WORDS = { QB: ["quarterback", "quarterbacks"] };

// Totals over the seasons given, and the rates that need them. Null where there is nothing to divide by.
function poolTotals(stats) {
  var t = { games: 0, att: 0, cmp: 0, yds: 0, td: 0, "int": 0, sacks: 0, epa: 0 };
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
function poolStatus(p, pool, games, now) {
  var notes = [], status, tm = p.team || "a team not named";
  if (p.group === "practice") {
    status = tm + " " + (POOL_SQUAD[p.squad] || "practice squad");
    if (p.depthRank != null) notes.push({ warn: true, text: "No. " + p.depthRank + " on " + tm + "'s depth chart, so they may be using him in games" });
    var r = nextOppRule(p.team, games, now);
    if (r && r.blocked) notes.push({ text: r.opp + " cannot sign him now: they are " + tm + "'s next opponent" });
  } else if (p.group === "free") {
    status = (POOL_LAST_TEXT[p.last] || POOL_LAST_TEXT.other) + " " + tm + ", week " + p.lastWeek;
    status = status.charAt(0).toUpperCase() + status.slice(1);
    if (p.newest) notes.push({ warn: true, text: "Moved in the newest roster week: he may still be on waivers" });
    if (p.last !== "cut" && p.last !== "left practice squad") notes.push({ warn: true, text: "No release is on file; he just stops being listed" });
  } else {
    status = "Last on a roster in " + p.lastSeason + " (" + tm + ")";
    notes.push({ text: "On no " + pool.season + " roster; may have retired without it being recorded" });
  }
  if (p.conflict) notes.push({ warn: true, text: p.conflict.kind === "depth chart" ? "Sources disagree: " + p.conflict.team + "'s depth chart lists him" : "Sources disagree: nflverse's player list has him in the league this season" + (p.conflict.team ? " (" + p.conflict.team + ")" : "") });
  return { status: status, notes: notes };
}
var POOL_SORTS = [["att", "Most passes, last 3 seasons"], ["recent", "Most recent playing time"], ["epaPlay", "Best EPA per dropback"], ["age", "Youngest"], ["name", "Name"]];
var POOL_MIN_ATT = 50;   // a rate from fewer passes than this says little: listed after the others when sorting by it
function poolRows(pool, f, now) {
  if (!pool) return [];
  var q = String(f.q || "").trim().toLowerCase(), pos = f.pos || pool.positions[0];
  var rows = pool.players.filter(function (p) {
    return p.pos === pos && (!f.group || p.group === f.group) && (!q || (p.name + " " + (p.team || "") + " " + (TIDX[p.team] != null ? TEAMS[TIDX[p.team]].name : "") + " " + (p.college || "")).toLowerCase().indexOf(q) >= 0);
  }).map(function (p) { return { p: p, t: poolTotals(p.stats), age: ageOn(p.born, now) }; });
  var val = { att: function (r) { return r.t.att; }, recent: function (r) { var s = r.p.stats.filter(function (x) { return x.att > 0; })[0]; return s ? s.season * 1e5 + s.att : 0; },
    epaPlay: function (r) { return r.t.att >= POOL_MIN_ATT ? r.t.epaPlay : -1e6 + r.t.att; }, age: function (r) { return r.p.born ? Date.parse(r.p.born) : -Infinity; }, name: function () { return 0; } }[f.sort] || function (r) { return r.t.att; };
  return rows.sort(function (a, b) { var x = val(a), y = val(b); return (x === y ? 0 : y > x ? 1 : -1) || a.p.name.localeCompare(b.p.name); });
}
// The payload's block, with anything malformed left out.
function normPool(P) {
  var x = P && P.pool;
  if (!x || typeof x !== "object" || !Array.isArray(x.players) || !Array.isArray(x.positions) || !x.positions.length) return null;
  return Object.assign({}, x, { season: P.season, retired: Array.isArray(x.retired) ? x.retired : [], players: x.players.filter(function (p) { return p && typeof p.name === "string" && POOL_ORDER.indexOf(p.group) >= 0; }).map(function (p) { return Object.assign({}, p, { stats: Array.isArray(p.stats) ? p.stats : [] }); }) });
}
// The newest headline that has the player's full name.
function headlineFor(name, events) {
  var re = new RegExp("(^|[^A-Za-z])" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z])", "i");
  return (events || []).filter(function (e) { return (e.type === "news" || e.type === "transaction") && re.test(e.title || ""); }).sort(function (a, b) { return itemTime(b) - itemTime(a); })[0] || null;
}
Object.assign(NFLU, { poolTotals: poolTotals, ageOn: ageOn, nextOppRule: nextOppRule, poolStatus: poolStatus, poolRows: poolRows, normPool: normPool, headlineFor: headlineFor });

// ---- the page ----
var poolF = { pos: null, group: null, sort: "att", q: "" };
var POOL_SOURCES = ["nflverse-rosters", "nflverse-players", "nflverse-player-stats", "nflverse-depth"];
function buildPool() {
  var host = byId("poolView"); if (!host) return;
  var sort = el("select", { id: "uPoolSort", "aria-label": "Sort players" }, POOL_SORTS.map(function (s) { return el("option", { value: s[0], text: s[1] }); }));
  sort.addEventListener("change", function () { poolF.sort = sort.value; renderPool(); });
  var q = el("input", { type: "search", class: "u-search", id: "uPoolQ", placeholder: "Name, team or college", "aria-label": "Search players", autocomplete: "off" });
  q.addEventListener("input", function () { poolF.q = q.value; renderPool(); });
  host.appendChild(el("div", { class: "u-poolhead" }, [el("h1", { text: "Free agents" }), el("span", { class: "u-badge", id: "uPoolBadge" })]));
  host.appendChild(el("p", { class: "u-poollead", id: "uPoolLead" }));
  host.appendChild(el("div", { class: "u-poolbar" }, [el("div", { class: "u-seg", id: "uPoolGroups", role: "group", "aria-label": "Which players" }), q, sort]));
  host.appendChild(el("div", { id: "uPoolBody" }));
}
function renderPool() {
  var host = byId("poolView"); if (!host || store.get("view") !== "pool") return;
  var st = store.get(), P = st.payload, pool = normPool(P), now = Date.now(), body = byId("uPoolBody"), lead = byId("uPoolLead"), badge = byId("uPoolBadge"), bar = host.querySelector(".u-poolbar");
  var fr = freshness(POOL_SOURCES, storeMeta(), now);
  badge.textContent = fr.label; badge.setAttribute("data-state", fr.state); badge.title = fr.title || "";
  bar.hidden = !pool;
  if (!pool) {
    var src = P && P.sources && P.sources["nflverse-rosters"], wait = (src && src.status === "pending") || (!P && canPoll() && !poll.everOk && !poll.fails);
    lead.textContent = ""; clearNode(body);
    body.appendChild(el("p", { class: "u-state " + (wait ? "u-loading" : "u-empty"), role: "status", text: wait ? "Loading the league's rosters…" : "No roster data here yet. That does not mean nobody is available: the roster file has not been read." }));
    return;
  }
  var pos = poolF.pos || pool.positions[0], w = POS_WORDS[pos] || [pos, pos], inPos = pool.players.filter(function (p) { return p.pos === pos; });
  var count = function (g) { return inPos.filter(function (p) { return p.group === g; }).length; };
  var asOf = Date.parse(pool.rostersAt);
  lead.textContent = inPos.length + " " + w[1] + " no team has on its active roster or a reserve list. Rosters: week " + pool.rosterWeek + (isFinite(asOf) ? ", read " + new Date(asOf).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "") + ".";
  var groups = byId("uPoolGroups");
  keepFocus(groups, function () {
    clearNode(groups);
    [[null, "All", inPos.length]].concat(POOL_ORDER.map(function (g) { return [g, POOL_LABEL[g], count(g)]; })).forEach(function (x) {
      groups.appendChild(el("button", { type: "button", "data-fk": "pool-" + (x[0] || "all"), "aria-pressed": poolF.group === x[0] ? "true" : "false", text: x[1] + " " + x[2], onclick: function () { poolF.group = x[0]; renderPool(); } }));
    });
  });
  var rows = poolRows(pool, poolF, now), M = st.model, first = pool.season - pool.seasonsBack;
  keepFocus(body, function () {
    clearNode(body);
    if (!pool.unsignedKnown) body.appendChild(el("p", { class: "u-warnline", text: "The player list has not been read, so players unsigned all season are missing here." }));
    if (!pool.statsKnown) body.appendChild(el("p", { class: "u-warnline", text: "Season totals have not been read: blank figures mean unknown, not zero." }));
    if (!rows.length) body.appendChild(el("p", { class: "u-state u-empty", text: poolF.q ? "No " + w[0] + " here matches “" + poolF.q + "”." : "No " + w[1] + " in this group." }));
    else body.appendChild(poolTable(rows, pool, M, now));
    body.appendChild(el("div", { class: "u-poolnotes" }, [
      el("h2", { text: "Reading this list" }),
      el("ul", { class: "u-list" }, [
        el("li", {}, ["A team can take a player from another team's practice squad only onto its own active roster, and not once his team is its next opponent that week (from 4 p.m. Eastern six days before the game; ten days after a bye, which is not worked out here). ", el("a", { href: "https://overthecap.com/collective-bargaining-agreement/article/33/section/2/(b)/", target: "_blank", rel: "noopener", text: "League labor agreement, Article 33" }), "."]),
        el("li", { text: "The files do not show waiver claims, limits a team has placed on its practice-squad players, injuries of unsigned players, or whether a player wants to sign. A signing since the last roster file will be missing." }),
        el("li", { text: "Totals are regular season, " + first + " to " + pool.season + ". EPA per dropback is expected points added on passes and sacks; under " + POOL_MIN_ATT + " passes it says little." }),
        pool.retired.length ? el("li", { text: "Left out as retired: " + pool.retired.join(", ") + "." }) : null]),
      el("p", { class: "u-credit", text: "Rosters, player list and season totals: NFL data via nflverse. Depth charts: ESPN via nflverse. Not part of the forecast." })]));
  });
}
function poolTable(rows, pool, M, now) {
  var tb = el("tbody"), cell = function (label, text, cls) { return el("td", { class: "u-num" + (cls ? " " + cls : ""), "data-l": label, text: text }); };
  var known = pool.statsKnown, dash = "–";
  rows.forEach(function (r) {
    var p = r.p, t = r.t, s = poolStatus(p, pool, M ? M.games : [], now), ev = headlineFor(p.name, M ? M.events : []);
    var last = p.stats.filter(function (x) { return x.att > 0; })[0], ti = p.team != null ? TIDX[p.team] : null;
    var bio = [r.age != null ? "Age " + r.age : null, p.exp === 0 ? "rookie" : p.exp != null ? p.exp + (p.exp === 1 ? " season" : " seasons") : null, p.college ? p.college.split(";")[0].trim() : null].filter(Boolean).join(" · ");
    tb.appendChild(el("tr", {}, [
      el("th", { scope: "row" }, [el("b", { text: p.name }), el("span", { class: "u-note", text: bio })]),
      el("td", { class: "u-poolst" }, [el("span", {}, [s.status, ti != null ? el("button", { type: "button", class: "u-tlink", "data-fk": "pool-t-" + p.gsisId, "aria-label": "Open " + TEAMS[ti].name + " team center", text: "Team", onclick: function () { openTeam(ti); } }) : null])].concat(
        s.notes.map(function (n) { return el("span", { class: n.warn ? "u-poolwarn" : "u-note", text: n.text }); }),
        ev ? [el("span", { class: "u-note" }, ["In the news: ", ev.url ? el("a", { href: ev.url, target: "_blank", rel: "noopener", text: ev.title }) : ev.title, " (" + (ev.publisher || "source") + ", " + fmtRel(itemTime(ev), now, ev.dateOnly) + ")"])] : [])),
      el("td", { "data-l": "Last threw a pass", text: last ? last.season + ": " + last.att + " in " + last.games + (last.games === 1 ? " game" : " games") : known ? "None since " + (pool.season - pool.seasonsBack) : dash }),
      cell("Passes", known ? t.att.toLocaleString() : dash), cell("Comp.", t.cmpPct == null ? dash : fmtPct(t.cmpPct)), cell("Yds/att", t.ypa == null ? dash : t.ypa.toFixed(1)),
      cell("TD–INT", t.att ? t.td + "–" + t["int"] : dash), cell("EPA/db", t.epaPlay == null ? dash : fmtSigned(t.epaPlay, 2), t.att < POOL_MIN_ATT ? "is-thin" : null)]));
  });
  var span = (pool.season - pool.seasonsBack) + "–" + String(pool.season).slice(2);
  return el("table", { class: "u-table u-pool" }, [el("thead", {}, el("tr", {}, [el("th", { text: "Player" }), el("th", { text: "Where he stands" }), el("th", { text: "Last threw a pass" })].concat(
    [["Passes", "Pass attempts, " + span], ["Comp.", "Completion rate, " + span], ["Yds/att", "Yards per attempt, " + span], ["TD–INT", "Touchdowns and interceptions, " + span], ["EPA/db", "Expected points added per dropback, " + span]].map(function (h) { return el("th", { class: "u-num", title: h[1], text: h[0] }); })))), tb]);
}
