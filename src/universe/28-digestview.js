// ---- The digest page (?view=digest) and the "Follow" section of a team (DEC-078, DEC-079) ----
var digestShown = {}, digestBusy = {}, digestDays = [];   // by day: an answer for one day never hides another
function safeLink(url, text) { return /^https:\/\//.test(url || "") ? el("a", { href: url, target: "_blank", rel: "noopener", text: text }) : text; }
function digestNick(a) { return TIDX[a] == null ? a : TEAMS[TIDX[a]].nick; }
function todayDigest() {
  var why = store.get("why"); if (digestRace(D.prev)) requestWhySim();
  return digestOf({ D: D, TM: TM, GAMES: GAMES }, why && why.teams && !why.unavailable ? why : null, certain(GAMES.map(function () { return 0; })), null);
}
// The saved digest is asked for first, so every reader sees the same one; without a server today's is worked out here.
function requestDigest(day) {
  if (digestBusy[day] || !canPoll()) return; digestBusy[day] = true; var missing = false;
  var ask = function (d) { return fetch("api/digest/" + d, { cache: "no-store" }).then(function (r) { if (r.status === 404 && d === day) missing = true; if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (x) { if (!x || x.v !== 1 || !x.digest || !DAY_RE.test(x.digest.day)) throw new Error("shape"); digestDays = (x.days || []).filter(function (k) { return DAY_RE.test(k); }); digestShown[x.digest.day] = x.digest; return x.digest; }); };
  ask(day).then(function (d) { if (d.day !== day) throw new Error("shape"); })
    .catch(function () { digestShown[day] = { day: day, none: true, failed: !missing }; digestBusy[day] = false;   // only "not found" means there is none
      renderDigest(); return digestDays.length ? null : ask("latest").catch(function () {}); })   // no digest for this day: the newest one brings the list of days there are
    .then(renderDigest);
}
function teamBtn(a) { return TIDX[a] == null ? a : el("button", { type: "button", class: "u-linkb", "data-fk": "dg-" + a, text: digestNick(a), onclick: function () { store.set({ view: "team", team: a, game: null }); } }); }
function renderDigest() {
  var host = byId("digestView"); if (!host || store.get("view") !== "digest") return;
  var today = dgDay(D.built), day = store.get("day") || today, d = digestShown[day] || null;
  if (!d) requestDigest(day);
  var saved = d && !d.none; if (!saved && day === today) d = todayDigest();
  keepFocus(host, function () {
    clearNode(host); host.appendChild(el("h1", { text: "Daily digest: " + dgDate(day) }));
    var days = uniqList([today].concat(digestDays)).sort().reverse(), at = days.indexOf(day);
    if (days.length > 1) host.appendChild(el("label", { class: "u-dgday" }, ["Day ", el("select", { "data-fk": "dg-day", onchange: function () { store.set({ day: this.value === today ? null : this.value }); } }, (at < 0 ? [day] : []).concat(days).map(function (x) { var o = el("option", { value: x, text: dgDate(x) }); if (x === day) o.selected = true; return o; }))]));
    if (d && d.failed) {
      host.appendChild(el("p", { class: "u-state", role: "status", text: "The server did not answer, so this day's digest could not be loaded." }));
      host.appendChild(el("button", { type: "button", class: "u-btn", "data-fk": "dg-again", text: "Try again", onclick: function () { delete digestShown[day]; renderDigest(); } })); return;
    }
    if (!d || d.none) { host.appendChild(el("p", { class: "u-state", text: !d && canPoll() && day !== today ? "Loading the digest\u2026" : "There is no digest for this day." })); return; }
    host.appendChild(el("p", { class: "u-note", text: (d.sinceDigest ? "What changed since the digest of " : "What changed since the forecast saved on ") + dgDate(d.since) + ". Chances are this page's estimates; results and roster moves come from nflverse." }));
    var add = function (title, kids) { if (kids && kids.length) host.appendChild(section(title, el("ul", { class: "u-list u-dg" }, kids))); }, li = function (k) { return el("li", {}, k); };
    add("Settled", d.settled.map(function (x) { return li([x.text]); }));
    var wait = !saved && !store.get("why") && digestRace(D.prev);
    if (wait) host.appendChild(section("Playoff chances", el("p", { class: "u-state u-loading", text: "Working out what moved\u2026" })));
    else if (d.movers.length) add("Playoff chances that moved", d.movers.map(function (m) { return li([teamBtn(m.team), " " + dgShare(m.was) + " \u2192 ", el("b", { text: m.sure || dgShare(m.now) }), ". " + m.why]); }));
    else if (Object.keys(d.teams).length && GAMES.length) host.appendChild(section("Playoff chances", el("p", { text: "No team's chance moved by 3 points or more." })));
    add("Results", d.results.map(function (g) { return li([el("button", { type: "button", class: "u-linkb", "data-fk": "dgr-" + g.id, title: "Box score", text: digestResult(g, digestNick), onclick: function () { store.set({ view: "universe", team: null, game: g.id }); } })]); }));
    add("News", d.news.map(function (n) { return li([el("b", { text: digestNick(n.team) + ": " }), safeLink(n.url, n.headline), " " + n.summary + " ", el("span", { class: "u-note", text: n.source + ", " + dgDate(n.date) })]); }));
    add("Betting lines that moved", d.lines.map(function (x) { var h = x.now >= 0.5, s = function (v) { return dgShare(h ? v : 1 - v); }; return li([digestNick(x.away) + " at " + digestNick(x.home) + ": the " + digestNick(h ? x.home : x.away) + " " + s(x.was) + " \u2192 " + s(x.now) + " to win"]); }));
    add("Notable roster moves", d.moves.map(function (m) { return li([teamBtn(m.team), ": " + m.name + ", " + m.what.charAt(0).toLowerCase() + m.what.slice(1) + (m.other ? " (from the " + digestNick(m.other) + ")" : "") + ", " + dgDate(m.date)]); }));
    if (!d.settled.length && !d.results.length && !d.movers.length && !d.news.length && !wait) host.appendChild(el("p", { text: "A quiet day." }));
    host.appendChild(el("p", { class: "u-note" }, ["Written by fixed rules, not by AI. ", canPoll() ? el("a", { href: followBase() + "feed/all.xml", text: "Follow it in a feed reader" }) : null]));
  });
}
// Where the calendars and feeds are: this server, or the public site for a copy of the page that has none.
function followBase() { return canPoll() && !/claudeusercontent|claude\.ai/.test(location.hostname) ? location.origin + location.pathname.replace(/[^/]*$/, "") : "https://nfl-universe.onrender.com/"; }
// Add the schedule to a calendar, and the team's news feed. Off the website only the calendar file can be given.
function followSection(i) {
  var a = TEAMS[i].a, kids = [], base = followBase();
  if (!Array.isArray(D.sched)) return null;
  var sub = el("a", { class: "u-btn", text: "Add schedule to my calendar" }); sub.href = base.replace(/^https?:/, "webcal:") + "calendar/" + a + ".ics";   // el() lets only web addresses through
  kids.push(el("p", {}, [sub, " ",
    el("button", { type: "button", class: "u-btn", "data-fk": "ics-" + a, text: "Download calendar file", onclick: function () {
      var t = calendarOf({ D: D, TM: TM }, a, "https://nfl-universe.onrender.com/"), u = URL.createObjectURL(new Blob([t], { type: "text/calendar" })), l = el("a", { download: a.toLowerCase() + "-schedule.ics" }); l.href = u;
      document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 1e4); } })]));
  kids.push(el("p", {}, [el("a", { href: base + "feed/" + a + ".xml", text: TEAMS[i].nick + " news feed" }), " for a feed reader: results, moves in the playoff chance, roster moves and league news."]));
  kids.push(el("p", { class: "u-note", text: "The first button keeps your calendar up to date when a game moves; the file is a copy of today's schedule. In Google Calendar, choose Other calendars, From URL, and paste:" }));
  kids.push(el("p", { class: "u-note u-addr", text: base + "calendar/" + a + ".ics" }));
  return section("Follow the " + TEAMS[i].nick, kids, "u-follow");
}
