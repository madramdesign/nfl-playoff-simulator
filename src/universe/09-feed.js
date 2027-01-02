// Intelligence feed (right column) and the scrolling ticker. Headlines are shown exactly as the source gives them,
// with the publisher and a link (DEC-012); long ones are cut only by CSS.
var FEED_CHIPS = [
  ["breaking", "Breaking", null], ["report", "Reports", null], ["news", "News", ["news", "qb_change"]], ["injury", "Injury", ["injury"]], ["transaction", "Transaction", ["transaction"]],
  ["odds", "Odds", ["odds_move"]], ["weather", "Weather", ["weather"]], ["game", "Game", ["game"]], ["model", "Model", ["model", "playoff_move"]]
];
var FEED_PAGE = 150;
var feedShown = FEED_PAGE, feedPanel = null;
// Pure: how a named reporter's item is labelled, or null. A report is a reported claim, and the label says so.
var REPORT_CLAIM = { out: "player out", doubtful: "status in doubt", returning: "returning or starting", move: "roster or staff move" };
function reportLabel(e) {
  var r = e && e.data && e.data.report;
  if (!r || typeof r !== "object" || typeof r.reporter !== "string" || !r.reporter) return null;
  var claim = hasOwn(REPORT_CLAIM, r.claim) ? REPORT_CLAIM[r.claim] : null, outlet = typeof r.outlet === "string" && r.outlet ? " (" + r.outlet + ")" : "";
  return { reporter: r.reporter, claim: claim, text: "Report: " + r.reporter + (claim ? " \u00b7 " + claim : ""),
    title: (r.how === "byline" ? "Written by " : "The headline credits ") + r.reporter + outlet + ". A reported claim, not an official designation" + (claim ? "; \u201c" + claim + "\u201d is read from the headline's words." : ".") };
}
// Pure: a team's recent reports that speak to who is available, newest first. events: model events; i: team index.
function teamReports(events, i, now, days) {
  var lo = now - (days || 7) * 86400e3;
  return (events || []).filter(function (e) { var l = reportLabel(e); return l && l.claim && l.claim !== "roster or staff move" && isFinite(e.ts) && e.ts >= lo && e.ts <= now + 300e3 && (e.teams || []).indexOf(i) >= 0; })
    .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 6);
}
NFLU.reportLabel = reportLabel; NFLU.teamReports = teamReports;
// Pure: the feed's filter. chips: selected chip ids ([] = everything). Each chip adds its items, so choosing a second one
// never hides what the first showed: "breaking" is importance >= BREAKING_MIN of any type, "report" a named reporter's item.
function filterFeed(events, chips, range, now, query) {
  var types = [], breaking = chips.indexOf("breaking") >= 0, reports = chips.indexOf("report") >= 0;
  FEED_CHIPS.forEach(function (c) { if (c[2] && chips.indexOf(c[0]) >= 0) types = types.concat(c[2]); });
  var out = filterByTime(events, range, now).filter(function (e) {
    if (!types.length && !breaking && !reports) return true;
    return types.indexOf(e.type) >= 0 || (breaking && e.importance != null && e.importance >= BREAKING_MIN) || (reports && !!reportLabel(e));
  });
  return query ? searchEvents(out, query) : out;
}
var FEED_PLURAL = { report: "reports from the named reporters", breaking: "breaking items", news: "news", injury: "injuries", transaction: "transactions", odds: "odds moves", weather: "weather flags", game: "game updates", model: "model events" };
function feedEmptyText(chips, range, query, phrase) {   // phrase: [S-C time machine] the range worded for a replay
  var names = chips.length ? FEED_CHIPS.filter(function (c) { return chips.indexOf(c[0]) >= 0; }).map(function (c) { return FEED_PLURAL[c[0]]; }) : ["events"];
  return "No " + names.join(" or ") + " " + (phrase || RANGE_PHRASE[range]) + (query ? " matching \u201c" + query + "\u201d" : "") + ".";
}
function teamChip(i) {
  var t = TEAMS[i];
  return el("button", { type: "button", class: "u-tchip", "data-team": i, title: "Open " + t.name, style: t.color ? { "--tc": t.color } : null, text: t.a });
}
// "before 12:37 PM" (or "before Nov 21") for an item already there when the server started watching its source.
function fmtBefore(ms, now) {
  var d = new Date(ms), same = new Date(now).toDateString() === d.toDateString();
  return "before " + (same ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : MON3[d.getMonth()] + " " + d.getDate());
}
// Pure: the hover text for an event whose time is an estimate (data.tsEstimated), or null. data.between, when given,
// is the gap the change was seen in: not in the data fetched at the first time, in the data fetched at the second.
function estimateNote(e) {
  var d = e && e.data;
  if (!d || d.tsEstimated !== true) return null;
  var b = Array.isArray(d.between) ? d.between.map(Date.parse) : [];
  return b.length === 2 && isFinite(b[0]) && isFinite(b[1])
    ? "Estimated time: this happened between " + new Date(b[0]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + " and " + new Date(b[1]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ", when the server next checked."
    : "Estimated time.";
}
NFLU.estimateNote = estimateNote;
var BEFORE_NOTE ="Already in the data when the server started watching its source. When each of these happened is not known, so they are listed after everything with a real time.";
function eventRow(e, now) {
  var srcs = e.sourceCount > 1 ? e.sourceCount + " sources" : null;
  var when = e.before != null ? el("time", { class: "u-ev-time", datetime: new Date(e.before).toISOString(), title: "Already in the data at " + new Date(e.before).toLocaleString() + "; when it happened is not known.", text: fmtBefore(e.before, now) })
    : el("time", { class: "u-ev-time", datetime: new Date(e.ts).toISOString(), title: e.dateOnly ? "Dated " + fmtDateUTC(e.ts) + " (no time given)" : estimateNote(e) || new Date(e.ts).toLocaleString(), text: (estimateNote(e) ? "~" : "") + fmtRel(e.ts, now, e.dateOnly) });
  var title = e.url ? el("a", { href: e.url, target: "_blank", rel: "noopener", class: "u-ev-title", text: e.title })
    : e.origin === "model" && e.type === "playoff_move" && e.teams.length ? el("button", { type: "button", class: "u-ev-title u-ev-open", "data-team": e.teams[0], title: "Open the team: why it moved", text: e.title })
    : e.origin === "model" && e.gameId ? el("button", { type: "button", class: "u-ev-title u-ev-open", "data-game": e.gameId, title: "Open the game", text: e.title })
    : el("span", { class: "u-ev-title", text: e.title });
  var meta = [el("span", { class: "u-ev-pub", text: e.publisher || "" })];
  // what kind of statement it is, and how sure in words with the reason: never a percentage nobody measured (DEC-055)
  var pay = typeof store !== "undefined" && store ? store.get("payload") : null, lb = labelEvent(e, pay && pay.sources, pay && pay.conflicts, pay ? payloadAge(storeMeta(), Date.now()) : 0);
  if (e.origin !== "model" && e.origin !== "page") meta.push(el("span", { class: "u-lab is-" + lb.kind, text: lb.text + (lb.confidence ? " · " + lb.confidence + " confidence" : ""), title: lb.why }));
  if (srcs) meta.push(el("span", { class: "u-ev-srcs", text: srcs, title: e.sources.map(function (s) { return s.publisher; }).join(", ") }));
  var rep = reportLabel(e);
  if (rep) meta.unshift(el("span", { class: "u-chip is-report", title: rep.title, text: rep.text }));
  if (e.type === "weather") meta.push(weatherCredit(e.source, e.data && e.data.savedAt));
  if (e.origin === "page") meta.push(el("span", { text: "curated news file" }));
  if (e.origin === "model") meta.push(el("span", { class: "u-ev-basis", text: "model estimate", title: "Worked out by this page from its own data, not reported by a source" }));
  return el("li", { class: "u-ev u-ev-" + e.type + (e.importance != null && e.importance >= BREAKING_MIN ? " is-breaking" : ""), "data-id": e.id }, [
    el("div", { class: "u-ev-top" }, [
      when,
      el("span", { class: "u-ev-type", text: e.type.replace("_", " ") }),
      e.teams.slice(0, 4).map(teamChip), e.teams.length > 4 ? el("span", { class: "u-more", text: "+" + (e.teams.length - 4) }) : null]),
    title,
    el("div", { class: "u-ev-meta" }, meta),
    eventConflictNode(e),   // S-D: both injury reports side by side when sources differ (17-watch.js)
    e.importance != null ? el("div", { class: "u-imp", title: "Importance " + Math.round(e.importance) + " of 100 (a rule score from the feed, not a judgment)" }, [el("i", { style: { width: Math.round(e.importance) + "%" } })]) : null
  ]);
}
function buildFeedPanel(host) {
  var fids = ["rss-*", "espn-*", "curated-news", "nflverse-*", "open-meteo", "nws"];
  feedPanel = Panel({ id: "feed", title: "Intelligence feed", sources: fids, badge: buildOrFeedBadge(fids) });
  var chips = el("div", { class: "u-chips", role: "group", "aria-label": "Event types" });
  FEED_CHIPS.forEach(function (c) {
    chips.appendChild(el("button", { type: "button", class: "u-chipbtn", "data-chip": c[0], "aria-pressed": "false", text: c[1], onclick: function () {
      var cur = store.get("feedTypes").slice(), k = cur.indexOf(c[0]);
      if (k >= 0) cur.splice(k, 1); else cur.push(c[0]);
      feedShown = FEED_PAGE; store.set({ feedTypes: cur }); lsSet({ feedTypes: cur });
    } }));
  });
  feedPanel.root.insertBefore(chips, feedPanel.body);
  feedPanel.chips = chips;
  feedPanel.loading("Loading the feed…");
  host.appendChild(feedPanel.root);
  feedPanel.body.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-team]") : null;
    if (t) { e.preventDefault(); openTeam(+t.getAttribute("data-team")); return; }
    var gm = e.target.closest ? e.target.closest("[data-game]") : null;
    if (gm) { e.preventDefault(); openGame(gm.getAttribute("data-game")); }
  });
}
function renderFeed() {
  if (!feedPanel) return;
  var st = store.get(), chips = st.feedTypes;
  Array.prototype.forEach.call(feedPanel.chips.children, function (b) { b.setAttribute("aria-pressed", chips.indexOf(b.getAttribute("data-chip")) >= 0 ? "true" : "false"); });
  // [S-C time machine] feedSource/feedNow/rangePhrase/replayFeedNote (18-history.js): the model's events and the real now, or the replay's
  var now = feedNow(st), q = (st.search || "").trim().toLowerCase(), rnote = replayFeedNote(st);
  var list = focusEvents(filterFeed(feedSource(st), chips, st.timeRange, now, q), focusSet(st.focus));
  if (!list.length) {
    var gap = !st.payload ? " No feed data is loaded: no server answered and this build has no embedded snapshot, so silence here is not an all-clear." : "";
    feedPanel.empty(feedEmptyText(chips, st.timeRange, q, rangePhrase(st)).replace(/\.$/, focusPhrase(st.focus) + ".") + gap + (rnote ? " " + rnote : ""));
    return;
  }
  feedPanel.render(function (body) {
    if (st.model && st.model.fixture) body.appendChild(el("p", { class: "u-warnline", text: "Fixture data: synthetic events for development, not real news." }));
    if (!st.payload) body.appendChild(el("p", { class: "u-warnline", text: "Live feeds unavailable and no snapshot in this build: only the curated news built into the page is listed. Injuries, transactions and other news may be missing." }));
    if (rnote) body.appendChild(el("p", { class: "u-warnline u-replaynote", text: rnote }));
    var ul = el("ul", { class: "u-evlist" });
    var shown = list.slice(0, feedShown), built = eventRows(shown, now), firstBefore = -1;
    shown.forEach(function (e, k) { if (firstBefore < 0 && e.before != null) firstBefore = k; });
    built.rows.forEach(function (r) {
      if (firstBefore >= 0 && r.getAttribute("data-id") === shown[firstBefore].id) ul.appendChild(el("li", { class: "u-ev u-ev-before", role: "presentation" }, [el("p", { class: "u-note", text: BEFORE_NOTE })]));
      ul.appendChild(r);
    });
    body.appendChild(ul);
    if (built.skipped) body.appendChild(el("p", { class: "u-warnline", text: built.skipped + " item" + (built.skipped > 1 ? "s" : "") + " could not be shown (malformed data)." }));
    body.appendChild(el("p", { class: "u-count", text: Math.min(feedShown, list.length) + " of " + list.length + " " + rangePhrase(st) + focusPhrase(st.focus) }));
    if (list.length > feedShown) body.appendChild(el("button", { type: "button", class: "u-btn", "data-fk": "feed-more", text: "Show more", onclick: function () { feedShown += FEED_PAGE; renderFeed(); } }));
  });
}
// Ticker: the highest-importance items in range, one line, paused on hover or focus; static under reduced motion.
// Each event row is built on its own, so one malformed item is skipped rather than blanking the list.
function eventRows(list, now) {
  var rows = [], skipped = 0;
  list.forEach(function (e) { try { rows.push(eventRow(e, now)); } catch (err) { skipped++; uReport("event " + (e && e.id), err); } });
  return { rows: rows, skipped: skipped };
}
// Pure: which events the ticker shows (the highest importance in range, older items losing weight by the day). Items with an unknown time are left out.
function tickerEvents(events, range, now) {
  return filterByTime(events || [], range, now).filter(function (e) { return e.importance != null && e.before == null; })
    .sort(function (a, b) { return currentWeight(b, now) - currentWeight(a, now) || b.ts - a.ts; }).slice(0, 12);
}
var tickerKey = null;
function renderTicker(host) {
  var st = store.get(), now = feedNow(st);   // [S-C time machine] the ticker is replayed with the feed
  var top = tickerEvents(focusEvents(feedSource(st), focusSet(st.focus)), st.timeRange, now);
  // rebuild (and so restart the scroll) only when the set of events changes
  var key = (st.payload ? "p" : "n") + "|" + (st.focus || "") + "|" + (st.asOf || "") + "|" + top.map(function (e) { return e.id; }).join(",");
  if (key === tickerKey && host.firstChild) return;
  tickerKey = key;
  clearNode(host);
  if (!top.length) { host.appendChild(el("p", { class: "u-tick-empty", text: st.payload ? "No scored events " + rangePhrase(st) + focusPhrase(st.focus) + "." : "Ticker: no live feed and no embedded snapshot." })); return; }
  var track = el("div", { class: "u-track" });
  for (var copy = 0; copy < 2; copy++) top.forEach(function (e) {
    var item = el(e.url ? "a" : "span", { class: "u-tk", href: e.url || null, target: e.url ? "_blank" : null, rel: e.url ? "noopener" : null, "aria-hidden": copy ? "true" : null, tabindex: copy ? "-1" : null }, [
      el("b", { text: e.teams.map(teamAbbr).slice(0, 2).join(" ") || "NFL" }), el("span", { class: "u-tk-when", text: fmtRel(e.ts, now, e.dateOnly) }), e.title, el("span", { class: "u-tk-pub", text: " · " + e.publisher })]);
    track.appendChild(item);
  });
  track.style.animationDuration = Math.max(30, top.length * 9) + "s";
  host.appendChild(el("span", { class: "u-tk-label", text: tickerLabel(st) }));
  host.appendChild(el("div", { class: "u-tk-window" }, [track]));
}
NFLU.filterFeed = filterFeed;
NFLU.tickerEvents = tickerEvents;
NFLU.feedEmptyText = feedEmptyText;
