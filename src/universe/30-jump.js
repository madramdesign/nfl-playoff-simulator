// Quick jump (F38, DEC-084): press / (or the Go to button) and type a team, player, game or page. The first half is pure
// (tested in test/next.test.js): an index made from what is already on the page, and a search over it. Nothing is fetched or sent.
var JUMP_PAGES = [
  ["Command center", "home front page map news feed", { view: "universe" }], ["Teams", "team page", { view: "team" }], ["Free agents", "players available signings pool", { view: "pool" }],
  ["Statistics", "stats season numbers", { view: "stats", stat: "teams" }], ["Passing statistics", "stats quarterbacks", { view: "stats", stat: "passing" }], ["Rushing statistics", "stats running backs", { view: "stats", stat: "rushing" }],
  ["Receiving statistics", "stats receivers", { view: "stats", stat: "receiving" }], ["Defense statistics", "stats sacks interceptions", { view: "stats", stat: "defense" }], ["Simulator", "playoff picks bracket odds draft order", { view: "sim" }],
  ["Daily digest", "what changed yesterday", { view: "digest" }], ["Compare two teams", "matchup preview versus", { view: "match" }], ["TV screen", "cast", { view: "tv" }], ["What is happening in the NFL?", "brief summary", "brief"], ["System health", "sources status", "health"]];
var JUMP_MAX = { team: 4, player: 6, game: 4, page: 4 }, JUMP_HEADS = { team: "Teams", player: "Players", game: "Games", page: "Pages" };
function jumpWords(s) {
  s = String(s == null ? "" : s).toLowerCase(); if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return s.replace(/['’.]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
}
// The tab of the statistics page that has a player, his own position's first.
function statTabOf(S, id, pos) {
  var first = { QB: "passing", RB: "rushing", FB: "rushing", HB: "rushing", WR: "receiving", TE: "receiving", K: "kicking", P: "punting" }[pos] || "defense";
  return [first, "defense", "passing", "rushing", "receiving", "kicking", "punting", "returns"].filter(function (t) { var T = S.tables[t]; return T && T.rows.some(function (r) { return r[T.cols.indexOf("id")] === id; }); })[0] || null;
}
// Everybody the page knows by name. One entry per name and team; where he leads: his statistics, else the Free agents
// page, else his team. Two players with one name on different teams stay two entries.
function jumpPlayers(S, fabric) {
  var out = [], seen = dict(), add = function (name, pos, team, go, note, id) {
    if (id && WHO_ID_RE.test(id)) go = Object.assign({}, go, { who: id });
    if (!name) return; var w = jumpWords(name), k = w.join(" ").replace(/ (jr|sr|ii|iii|iv|v)$/, "") + "|" + (team || ""); if (!w.length || seen[k]) return;
    seen[k] = 1; out.push({ kind: "player", title: name, note: [pos, team, note].filter(Boolean).join(" · "), words: w, go: go });
  };
  if (S && S.players) Object.keys(S.players).forEach(function (id) { var p = S.players[id], t = statTabOf(S, id, p[1]), team = statTeam(p[2]); if (t) add(p[0], p[1], team, { player: p[0], stat: t }, "statistics", id); });
  var F = fabric || {}, pool = F.pool || {};
  (pool.players || []).forEach(function (p) { add(p.name, p.pos, p.team, { player: p.name, pos: p.pos }, p.group === "practice" ? "practice squad" : "on no roster", p.gsisId); });
  Object.keys(F.injuries || {}).forEach(function (a) { var t = F.injuries[a]; (t.players || []).concat(t.reserve || []).forEach(function (p) { add(p.name, p.pos, a, { team: a }, "on the injury list", p.gsisId); }); });
  Object.keys(pool.charts || {}).forEach(function (a) { Object.keys(pool.charts[a]).forEach(function (pos) { var c = pool.charts[a][pos]; (c.first || []).concat(c.next || []).forEach(function (n) { add(n, pos, a, { team: a }, "on the depth chart"); }); }); });
  return out;
}
// Every game of the season. when: -1 finished, 0 this week, 1 later; order: how near it is, for a search by one team.
function jumpGames(M) {
  var out = [], cur = dict(), nowWeek = GAMES.length ? GAMES[0][1] : 18, add = function (key, week, a, h, note, when) { if (key) out.push({ kind: "game", key: key, week: week, a: a, h: h, title: TEAMS[a].nick + " at " + TEAMS[h].nick, note: weekName(week) + (note ? " · " + note : ""), when: when }); };
  ((M && M.games) || []).forEach(function (g) { if (g.gi >= 0) cur[g.gi] = g; });
  GAMES.forEach(function (g, gi) { var c = cur[gi], sc = c && num(c.awayScore) != null && num(c.homeScore) != null && c.state !== "pre" ? c.awayScore + "–" + c.homeScore + (c.state === "post" ? " final" : ", in progress") : null; add(c ? c.key : g[0], g[1], g[2], g[3], sc || g[5], c && c.state === "post" ? -1 : g[1] === nowWeek ? 0 : 1); });
  ((M && M.games) || []).forEach(function (g) { if (g.gi < 0 && g.week > 18 && g.state !== "post" && g.away != null && g.home != null) add(g.key, g.week, g.away, g.home, g.state === "in" ? "in progress" : "", 0); });
  (D.played || []).forEach(function (g) { add(pastId(g[4], g[0], g[1]), g[4], g[0], g[1], g[2] + "–" + g[3] + " final", -1); });
  (D.post || []).forEach(function (g) { var done = g[6] != null; if (done) add(pastId(18 + g[1], g[2], g[3]), 18 + g[1], g[2], g[3], g[6] + "–" + g[7] + " final", -1); });
  return out;
}
function jumpIndex(M) {
  return { teams: TEAMS.map(function (t, i) { return { kind: "team", i: i, title: t.name, note: t.div, words: jumpWords([t.a, t.name, t.nick, t.stadium ? t.stadium.city.split(",")[0] : ""].concat(t.aliases).join(" ")), names: [t.a, t.name, t.nick, t.name.slice(0, -t.nick.length)].concat(t.aliases).map(function (x) { return jumpWords(x).join(" "); }), go: { team: t.a } }; }),
    players: jumpPlayers(D.stats, D.fabric), games: jumpGames(M), pages: JUMP_PAGES.map(function (p) { return { kind: "page", title: p[0], note: "", words: jumpWords(p[0]), also: jumpWords(p[1]), go: p[2] }; }) };
}
// How well the typed words fit an entry: every one must begin one of its words. 0 is no match; whole words and the order typed count more.
function jumpFit(q, words) {
  var s = 0, from = 0;
  for (var k = 0; k < q.length; k++) {
    var at = -1, whole = false;
    for (var j = 0; j < words.length; j++) if (words[j].indexOf(q[k]) === 0) { var w = words[j] === q[k]; if (at < 0 || (w && !whole)) { at = j; whole = w; } }
    if (at < 0) return 0;
    s += (whole ? 3 : 1) + (at === 0 && k === 0 ? 1 : 0) + (at >= from ? 0.5 : 0); from = at + 1;
  }
  return s / q.length;
}
// The matches in groups, best group first: [{kind, items}]. An empty question lists the pages.
function jumpFind(ix, text) {
  var q = jumpWords(text).slice(0, 8), hits = { team: [], player: [], game: [], page: [] };
  if (!q.length) return [{ kind: "page", items: ix.pages.filter(function (p) { return !/ statistics$/.test(p.title); }) }];
  var put = function (x, s) { if (s > 0) hits[x.kind].push({ x: x, s: s }); };
  // a team's own name, whole or from its start, comes before a game it plays in or a man of that name
  var said = q.join(" ");
  ix.teams.forEach(function (t) { var s = jumpFit(q, t.words); put(t, s && t.names.indexOf(said) >= 0 ? s + 10 : s && said.length > 2 && t.names.some(function (n) { return n.indexOf(said) === 0; }) ? s + 4 : s); });
  ix.players.forEach(function (p) {     // somebody who plays before somebody who does not, and a last name before a first
    var s = jumpFit(q, p.words); if (!s) return; var w = p.words, last = /^(jr|sr|ii|iii|iv|v)$/.test(w[w.length - 1]) ? w.length - 2 : w.length - 1;
    put(p, s + (p.go.stat ? 0.6 : /on no roster|practice/.test(p.note) ? 0 : 0.3) + (q.length === 1 && w[last] === q[0] ? 1.5 : 0));
  });
  ix.pages.forEach(function (p) { put(p, Math.max(jumpFit(q, p.words), jumpFit(q, p.words.concat(p.also)) * 0.5)); });
  // games: "bills jets", "buf at nyj", "week 5 bills"; words that are not a team must be about the week
  var week = null, left = [];
  q.forEach(function (w, k) { if (/^(at|vs|v|week|wk|game|the)$/.test(w)) return; if (/^\d{1,2}$/.test(w) && /^(week|wk)$/.test(q[k - 1] || "")) { week = Number(w); return; } var m = /^(?:wk|week|w)(\d{1,2})$/.exec(w); if (m) { week = Number(m[1]); return; } left.push(w); });
  if (left.length) ix.games.forEach(function (g) {
    if (week != null && g.week !== week) return;
    var A = ix.teams[g.a].words, H = ix.teams[g.h].words, used = [0, 0], s = 0;
    for (var k = 0; k < left.length; k++) { var a = jumpFit([left[k]], A), h = jumpFit([left[k]], H); if (!a && !h) return; if (a && !h) used[0] = 1; if (h && !a) used[1] = 1; s += Math.max(a, h); }
    var both = used[0] && used[1];   // one word for each side, not one name that fits both
    put(g, s / left.length * (both || week != null ? 1.2 : 0.6) - (g.when === 0 ? 0 : g.when > 0 ? 0.01 + g.week / 1e4 : 0.02 + (30 - g.week) / 1e4));
  });
  if (week != null && left.length && !hits.game.length) ix.teams.forEach(function (t) { put(t, jumpFit(left, t.words)); });   // no game that week (a bye): offer the team
  return Object.keys(hits).map(function (k) { var l = hits[k].sort(function (a, b) { return b.s - a.s || a.x.title.length - b.x.title.length || (a.x.title < b.x.title ? -1 : 1); }); return { kind: k, top: l.length ? l[0].s : 0, more: Math.max(0, l.length - JUMP_MAX[k]), items: l.slice(0, JUMP_MAX[k]).map(function (h) { return h.x; }) }; })
    .filter(function (g) { return g.items.length; }).sort(function (a, b) { return b.top - a.top; });
}
Object.assign(NFLU, { jumpIndex: jumpIndex, jumpFind: jumpFind, jumpFit: jumpFit, jumpPlayers: jumpPlayers, jumpGames: jumpGames });

// ---- drawing ----
var jump = { ix: null, M: null, items: [], at: 0, back: null };
// After a jump the cursor goes to the new page's heading, so the keyboard goes on from there and a screen reader says where it is.
function jumpLand() {
  var h = document.querySelector("#" + { team: "teamView", pool: "poolView", stats: "statsView", sim: "simView", digest: "digestView", player: "playerView", match: "matchView" }[store.get("view")] + " :is(h1,h2)") || byId("uJumpBtn");
  if (h && document.activeElement === document.body) { if (h.tagName !== "BUTTON") h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
}
function jumpGo(x) {
  closeJump(true);
  if (x.kind === "team") { openTeamPage(x.i); return void setTimeout(jumpLand, 0); }
  if (x.kind === "game") return openGame(x.key);
  var g = x.go; if (g !== "brief" && g !== "health" && g.view !== "tv") setTimeout(jumpLand, 0);
  if (g === "brief") return openBrief();
  if (g === "health") { store.set({ view: "universe", team: null, game: null }); return focusHealth(); }
  if (x.kind === "player" && g.who) return openPlayer(g.who);
  if (x.kind === "player" && g.team) { openTeamPage(TIDX[g.team]); return; }
  if (x.kind === "player") {
    var box = byId(g.stat ? "uStatQ" : "uPoolQ"); if (box) box.value = g.player;
    if (g.stat) Object.assign(statF, { q: g.player, team: "", season: null, every: false }); else Object.assign(poolF, { q: g.player, group: null });
    if (g.stat && byId("uStatTeam")) byId("uStatTeam").value = "";
    store.set(g.stat ? { view: "stats", stat: g.stat, team: null, game: null } : { view: "pool", pos: g.pos, fit: null, team: null, game: null });
    if (g.stat) renderStats(); else renderPool();   // already on that page: a new name alone changes nothing in the address
  } else store.set(Object.assign({ team: null, game: null }, g));
  ROOT.scrollTo(0, 0);
}
function drawJump() {
  var list = byId("uJumpList"), box = byId("uJumpQ"), groups = jumpFind(jump.ix, box.value), n = 0; jump.items = []; clearNode(list);
  groups.forEach(function (g) {
    var head = "u-jh-" + g.kind, ul = el("div", { role: "group", "aria-labelledby": head }, [el("div", { class: "u-jhead", id: head, text: JUMP_HEADS[g.kind] + (g.more ? " (first " + g.items.length + ")" : "") })]);
    g.items.forEach(function (x) { var k = n++; jump.items.push(x);
      ul.appendChild(el("div", { class: "u-jrow", role: "option", id: "u-j" + k, "aria-selected": "false", onclick: function () { jumpGo(x); }, onmousemove: function () { if (jump.at !== k) markJump(k); } }, [el("b", { text: x.title }), x.note ? el("span", { text: x.note }) : null])); });
    list.appendChild(ul); });
  if (!n) list.appendChild(el("p", { class: "u-state u-empty", text: "Nothing here matches. Players are found only if they are in the statistics, on the free agents list, on a depth chart or on an injury list." }));
  byId("uJumpSay").textContent = n ? n + (n === 1 ? " match" : " matches") : "No match";
  markJump(0);
}
function markJump(k) {
  var rows = byId("uJumpList").querySelectorAll(".u-jrow"); jump.at = rows.length ? (k + rows.length) % rows.length : 0;
  Array.prototype.forEach.call(rows, function (r, j) { r.setAttribute("aria-selected", j === jump.at ? "true" : "false"); });
  if (rows.length) { byId("uJumpQ").setAttribute("aria-activedescendant", "u-j" + jump.at); if (rows[jump.at].scrollIntoView) rows[jump.at].scrollIntoView({ block: "nearest" }); } else byId("uJumpQ").removeAttribute("aria-activedescendant");
}
function openJump() {
  var m = byId("uJump"); if (!m || !m.hidden) return;
  var M = store.get("model"); if (!jump.ix || jump.M !== M) { jump.ix = jumpIndex(M); jump.M = M; }
  jump.back = document.activeElement; m.hidden = false; byId("uJumpQ").value = ""; drawJump(); byId("uJumpQ").focus();
}
function closeJump(went) { var m = byId("uJump"); if (!m || m.hidden) return; m.hidden = true; byId("uJumpQ").blur(); if (!went && jump.back && jump.back.focus) jump.back.focus(); }   // blur: a hidden box still holding the cursor would swallow the next /
// Pure: whether a key press anywhere on the page means "jump": a plain / that is not being typed into something.
function isJumpKey(e, view) {
  var t = e.target, tag = t && t.tagName; return e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && view !== "tv" && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag || "") && !(t && t.isContentEditable);
}
NFLU.isJumpKey = isJumpKey;
function buildJump() {
  var top = byId("uTop"), sw = top && top.querySelector(".u-viewsw"); if (!sw) return;
  top.insertBefore(el("button", { type: "button", class: "u-theme u-jumpbtn", id: "uJumpBtn", "aria-haspopup": "dialog", title: "Go to a team, player, game or page (press /)", onclick: openJump }, ["Go to ", el("kbd", { "aria-hidden": "true", text: "/" })]), sw);
  var q = el("input", { type: "search", id: "uJumpQ", class: "u-jq", role: "combobox", "aria-expanded": "true", "aria-autocomplete": "list", "aria-controls": "uJumpList", "aria-label": "Go to a team, player, game or page", placeholder: "Team, player, game or page", autocomplete: "off", spellcheck: "false" });
  var m = el("div", { class: "u-modal u-jump", id: "uJump", role: "dialog", "aria-modal": "true", "aria-label": "Go to" }, el("div", { class: "u-mbox" }, [el("div", { class: "u-jbar" }, [q, el("button", { type: "button", class: "u-x", "aria-label": "Close", text: "×", onclick: function () { closeJump(); } })]),
    el("div", { id: "uJumpList", role: "listbox", "aria-label": "Matches" }), el("p", { class: "u-note u-jtip", text: "Try “bills jets”, “week 18 chiefs” or a player’s name. Arrows to move, Enter to go, Esc to close." }), installButton(), el("span", { class: "u-sr", id: "uJumpSay", role: "status" })]));
  m.hidden = true; document.body.appendChild(m);
  q.addEventListener("input", drawJump);
  m.addEventListener("click", function (e) { if (e.target === m) closeJump(); });
  m.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); closeJump(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); markJump(jump.at + 1); } else if (e.key === "ArrowUp") { e.preventDefault(); markJump(jump.at - 1); }
    else if (e.key === "Enter" && e.target === q && !e.isComposing) { e.preventDefault(); if (jump.items[jump.at]) jumpGo(jump.items[jump.at]); }
    else if (e.key === "Tab") { e.preventDefault(); (document.activeElement === q ? m.querySelector(".u-x") : q).focus(); }
    e.stopPropagation();
  });
  document.addEventListener("keydown", function (e) { if (!isJumpKey(e, store.get("view")) || document.querySelector("[aria-modal='true']:not([hidden])")) return; e.preventDefault(); openJump(); });
}
