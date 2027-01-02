// System health: first what needs attention, worst first (05-attention.js), then the detail, folded. Jobs, corrections,
// gaps and the trend come from the report saved with the page (D.health, DEC-057) and carry its age. Every source's status, age, latency, failures and breaker; the page's own connection; the snapshot's
// age; and the intelligence gaps, so a quiet feed is never read as an all-clear.
var healthPanel = null;
function storeMeta() { return { payload: store.get("payload"), origin: store.get("origin"), fetchedAt: store.get("fetchedAt"), fails: store.get("pollFails") }; }
// Pure: one sentence on where the page's data stands, from the same rule as the status pill.
function statusSentence(meta, now) {
  var P = meta.payload, f = pillState(meta, now);
  if (!P) return "live feeds unavailable and no snapshot in this build; model data built " + (D.built || "?");
  if (f.state === "fixture") return "fixture data loaded (synthetic test data, not live)";
  if (meta.origin === "snapshot") return "live feeds unavailable; showing the snapshot saved " + fmtAge(Math.max(0, (now - Date.parse(P.generatedAt)) / 1000)) + " ago";
  if (meta.fails > 0) return "live feed not answering; last data received " + fmtAge(Math.max(0, (now - meta.fetchedAt) / 1000)) + " ago";
  if (f.state === "stale") return "server answering, but every source is stale; newest data " + f.label.replace(/^STALE · /, "") + " old";
  if (f.state === "unavailable") return "server answering, but every source is down";
  return "live feed connected" + (f.degraded ? "; " + f.degraded + " source" + (f.degraded > 1 ? "s" : "") + " stale or down" : "") +
    (f.loading ? "; " + f.loading + " source" + (f.loading > 1 ? "s" : "") + " still loading" : "");
}
function dataStatusText() { return statusSentence(storeMeta(), Date.now()); }
NFLU.statusSentence = statusSentence;
// ---- the blocks fed by the saved report; each says "unknown" when the page carries none ----
function healthAttention(st, now) {
  var P = st.payload, base = !P ? 0 : st.origin === "live" && st.fetchedAt ? Math.max(0, (now - st.fetchedAt) / 1000) : Math.max(0, (now - Date.parse(P.generatedAt)) / 1000);
  return attention({ sources: P && P.sources, base: base, conflicts: openConflicts(P, D.fabric, now), report: D.health || null, now: now, loaded: H_LOADED, stats: D.stats ? D.stats.sync : null,
    server: poll.everOk && st.fetchedAt ? { fails: st.pollFails || 0, sec: Math.max(0, (now - st.fetchedAt) / 1000) } : null });
}
function hTime(iso) { var t = Date.parse(iso); return isFinite(t) ? fmtLocal(t) : "unknown"; }
function hAgo(iso, now) { var t = Date.parse(iso); return isFinite(t) ? attAge(Math.max(0, (now - t) / 1000)) + " ago" : "unknown"; }
var H_LOADED = Date.now(), H_OPEN = {};   // which blocks the viewer opened: the panel is drawn again every minute
function hBlock(id, title, kids) { return el("details", { class: "u-more u-hblock", open: H_OPEN[id] ? "" : null, ontoggle: function (e) { H_OPEN[id] = e.target.open; } }, [el("summary", { text: title })].concat(kids)); }
function hTable(heads, rows) { return el("div", { class: "u-scrollx" }, el("table", { class: "u-table u-health" }, [el("thead", {}, el("tr", {}, heads.map(function (h) { return el("th", { text: h }); }))), el("tbody", {}, rows.map(function (r) { return el("tr", {}, r.map(function (c) { return el("td", typeof c === "string" ? { text: c } : {}, typeof c === "string" ? [] : [c]); })); }))])); }
function hNote(t) { return el("p", { class: "u-note", text: t }); }
var H_FIELD = { kickoff: "kickoff", "score.final": "final score", "injury.status": "game status", "injury.practice": "practice", "injury.part": "injury" };
function hValue(field, v) { return v == null ? "no longer listed" : field === "kickoff" ? fmtLocal(Date.parse(v)) : typeof v === "object" ? v.away + "–" + v.home : String(v); }
function hDays(l) { return l.map(function (d) { return new Date(d + "T12:00:00Z").toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" }); }).join(", "); }
function savedBlocks(R, now) {
  if (!R) return [hNote("Jobs, corrections, gaps and the 30-day trend are unknown: this page carries no saved health report.")];
  var out = [], J = R.jobs, c = R.corrections, g = R.gaps, labels = (D.fabric && D.fabric.sources) || {}, name = function (id) { return (labels[id] && labels[id].label) || id; };
  out.push(hNote("The blocks below are from the last saved data fetch this page knows, " + hAgo(R.at, now) + "."));
  var late = !J ? 0 : attention({ sources: {}, report: R, now: Date.parse(J.at) }).filter(function (x) { return x.kind === "job"; }).length, unk = !J ? 0 : J.jobs.filter(function (j) { return j.unknown; }).length;
  out.push(hBlock("jobs", "Scheduled jobs: " + (!J ? "unknown" : late || unk ? [late ? late + " to look at" : "", unk ? unk + " unknown" : ""].filter(Boolean).join(", ") : "all " + J.jobs.length + " worked in time"), !J ? [hNote("No job report has been saved yet.")] : [
    hTable(["Job", "Last worked", "Last run", "Limit"], J.jobs.map(function (j) { return [j.name, j.good ? hAgo(j.good, now) : j.maybeNew ? "not yet" : "unknown", j.last && j.last.result ? j.last.result : "unknown", j.limitH + " h"]; })), hNote("Looked up " + hAgo(J.at, now) + ". GitHub starts jobs late at times; the limit is when a job counts as stopped.")]));
  out.push(hBlock("conf", "Disagreements between sources: " + (R.conflicts.open.length ? R.conflicts.open.length + " open" : "none open") + ", " + R.conflicts.closed.length + " closed in 30 days", [
    R.conflicts.open.length ? hTable(["About", "Values", "Since"], R.conflicts.open.map(function (x) { return [x.what + ": " + x.field, x.values.join(" · "), hTime(x.since)]; })) : null,
    R.conflicts.closed.length ? hTable(["About", "Opened", "Agreed again"], R.conflicts.closed.map(function (x) { return [x.what + ": " + x.field, hTime(x.opened), hTime(x.closed)]; })) : null,
    hNote("Kept since Dec. 31, 2026. Closed means the two values were compared again and agreed.")].filter(Boolean)));
  out.push(hBlock("corr", "Corrections in 30 days: " + c.corrected + (c.unclear ? ", and " + c.unclear + " unclear" : ""), [
    c.list.length ? hTable(["About", "Was", "Now", "First seen", "Kind"], c.list.map(function (x) { return [x.what + ": " + (H_FIELD[x.field] || x.field) + (x.week ? ", week " + x.week : ""), hValue(x.field, x.was), hValue(x.field, x.now), hTime(x.seen), x.kind === "corrected" ? "corrected" : "unclear"]; })) : null,
    hNote("Corrected: the source still gave the old value after the game. Unclear: we first saw the change after the game, so it may have been ordinary news. No source states a reason."),
    c.corrected + c.unclear > c.list.length ? hNote("The newest " + c.list.length + " are shown.") : null].filter(Boolean)));
  var held = R.held.length, bad = R.checks.filter(function (x) { return x.level === "hold"; }).length;
  out.push(hBlock("chk", "Checks in 7 days: " + (bad ? bad + " failed" : "none failed") + (R.checks.length > bad ? ", " + (R.checks.length - bad) + " noted" : ""), [
    R.checks.length ? hTable(["Source", "Rule", "Times", "Detail"], R.checks.map(function (x) { return [name(x.source), (x.level === "hold" ? "failed: " : "note: ") + x.rule, String(x.times), x.detail]; })) : null,
    held ? hNote("Not recorded as gone, too many at once: " + R.held.join("; ")) : null, hNote("Checks only report for now: data that fails one is still used, and said so above.")].filter(Boolean)));
  var gf = g.forecasts || [], gt = g.teams || [], ng = gf.length + g.fetches.length + gt.length + g.games.length, nk = [g.forecasts ? "" : "saved forecasts", g.teams ? "" : "depth charts"].filter(Boolean).join(" and ");
  out.push(hBlock("gaps", "Gaps in 30 days: " + (ng ? [gf.length ? gf.length + " days without a saved forecast" : "", g.fetches.length ? g.fetches.length + " days without a data fetch" : "", gt.length ? gt.length + " teams" : "", g.games.length ? g.games.length + " games" : ""].filter(Boolean).join(", ") : nk ? "" : "none") + (nk ? (ng ? "; " : "") + nk + " unknown" : ""), [
    gf.length ? hNote("No saved forecast: " + hDays(gf) + ". A missed day cannot be filled in afterwards.") : null, g.fetches.length ? hNote("No data fetch: " + hDays(g.fetches) + ".") : null,
    gt.length ? hNote("No depth chart: " + gt.join(", ") + ".") : null, g.games.length ? hNote("No final score: " + g.games.join("; ") + ".") : null,
    hNote("The permanent record: " + R.record.runs + " runs since " + hDays([R.record.since]) + "; " + (R.record.problems ? R.record.problems + " problems, first: " + R.record.first : "every file is as it was written") + ".")].filter(Boolean)));
  var ids = Object.keys(R.sources).filter(function (id) { return R.sources[id].result !== "off"; }).sort(function (a, b) { return R.sources[b].failed7 - R.sources[a].failed7 || a.localeCompare(b); });
  out.push(hBlock("trend", "Trend: last " + R.trend.filter(function (x) { return x.runs != null; }).length + " days", [
    hTable(["Day", "Data fetches", "Sources with a failure", "Open disagreements"], R.trend.filter(function (x) { return x.runs != null; }).reverse().map(function (x) { return [hDays([x.day]), x.runs == null ? "unknown" : String(x.runs), x.failed == null ? "unknown" : String(x.failed), x.conflicts == null ? "unknown" : String(x.conflicts)]; })),
    hTable(["Source", "Failed, 7 days", "Size", "Usual"], ids.map(function (id) { var s = R.sources[id]; return [name(id), s.failed7 + " of " + s.runs7, s.size == null ? "–" : s.size.toLocaleString(), s.usual == null ? "–" : s.usual.toLocaleString()]; })),
    hNote("A day's count is every source that failed at least once in that day's fetches. Size is rows received. Before the first day listed no count was kept.")]));
  return out;
}
NFLU.savedBlocks = savedBlocks;
function buildHealthPanel(host) {
  // on wide screens the right column also holds the feed and media, so health starts folded; its badge and the status
  // pill still show the state, and clicking the pill opens it
  healthPanel = Panel({ id: "health", title: "System health", badge: function (now) { return overallFreshness(now); },
    collapsed: function () { try { return ROOT.matchMedia("(min-width: 1100px)").matches; } catch (e) { return false; } } });
  healthPanel.loading();
  host.appendChild(healthPanel.root);
}
function overallFreshness(now) { return pillState(storeMeta(), now); }
function renderHealth() {
  if (!healthPanel) return;
  var st = store.get(), P = st.payload, now = Date.now();
  var at = healthAttention(st, now), h2 = byId("u-ph-health"), nf = at.filter(function (x) { return x.level === 1; }).length;
  if (h2) h2.textContent = "System health" + (nf ? " · " + nf + " fault" + (nf > 1 ? "s" : "") : at.length ? " · " + at.length + " to look at" : "");   // seen even while folded
  healthPanel.render(function (body) {
    body.appendChild(el("p", { class: "u-hstatus", text: at.length ? at.length + (at.length > 1 ? " things need" : " thing needs") + " attention" : "Nothing needs attention." }));
    if (at.length) body.appendChild(el("ul", { class: "u-att" }, at.map(function (x) { return el("li", { class: x.level === 1 ? "is-fault" : "" }, [el("span", { class: "u-chip " + (x.level === 1 ? "is-warn" : ""), text: x.level === 1 ? "fault" : "look" }), " " + x.text + ".", x.why ? el("span", { class: "u-attwhy", text: " " + x.why.replace(/^./, function (c) { return c.toUpperCase(); }).replace(/[.\s]*$/, ".") }) : null]); })));
    body.appendChild(el("p", { class: "u-note", text: dataStatusText().replace(/^./, function (c) { return c.toUpperCase(); }) + "." }));
    var conn = canPoll() ? "Server endpoint api/universe: " + (poll.everOk ? "answered" : "not answered yet") + (st.pollFails ? ", " + st.pollFails + " failure" + (st.pollFails > 1 ? "s" : "") + " in a row (" + (st.pollError || "error") + ")" : "") + ", page breaker " + st.breaker + (poll.lastLatency != null ? ", " + poll.lastLatency + " ms" : "") + "."
      : "Opened as a file or static copy: the page does not poll a server.";
    body.appendChild(el("p", { class: "u-note", text: conn }));
    if (P && P._fixture) body.appendChild(el("p", { class: "u-warnline", text: "Fixture data loaded: " + P._fixture }));
    var gaps = intelligenceGaps(P);
    body.appendChild(el("p", { class: "u-gaps" + (gaps.length ? " is-warn" : ""), text: gaps.length ? "Intelligence gaps: " + gaps.map(function (g) { return g.kind + " (" + g.why + ")"; }).join(", ") + ". An empty list in those areas means missing data, not quiet." : "No intelligence gaps: every kind of source has at least one healthy feed." }));
    if (P && P.sources) {
      var base = st.origin === "live" && st.fetchedAt ? Math.max(0, (now - st.fetchedAt) / 1000) : Math.max(0, (now - Date.parse(P.generatedAt)) / 1000);
      var tb = el("tbody");
      Object.keys(P.sources).sort(function (a, b) { var o = { down: 0, stale: 1, pending: 2, disabled: 3, ok: 4 }; return (o[P.sources[a].status] - o[P.sources[b].status]) || a.localeCompare(b); }).forEach(function (id) {
        var s = P.sources[id], sw = sourceState(s, base), fa = s.facts && s.facts.at ? Date.parse(s.facts.at) : NaN;
        var bad = (s.checks || []).filter(function (c) { return s.problem || c.rule !== "ids"; }).map(function (c) { return c.rule + ": " + c.detail; });
        tb.appendChild(el("tr", {}, [
          el("td", {}, [s.label || id, s.scope === "local" ? el("span", { class: "u-local", title: "Local-only source: served by the server on the owner's computer, never published or committed (DEC-006)", text: "local" }) : null]),
          el("td", {}, [el("span", { class: "u-st u-st-" + (sw.word === "current" ? "ok" : sw.word === "off" ? "disabled" : sw.word === "missing" ? "down" : "stale"), text: sw.word, title: sw.why }),
            bad.length ? el("span", { class: "u-chip " + (s.problem ? "is-warn" : ""), text: s.problem ? "check failed" : "note", title: bad.join("\n") }) : null]),
          el("td", { class: "u-num", text: typeof s.ageSec === "number" ? fmtAge(s.ageSec + base) + " ago" : "–" }),
          el("td", { text: isFinite(fa) ? fmtAge(Math.max(0, (now - fa) / 1000)) + " ago" : s.status === "ok" || s.status === "stale" ? "unknown" : "–", title: isFinite(fa) ? new Date(fa).toLocaleString() + ": " + s.facts.from + (s.facts.why ? "; " + s.facts.why : "") : "The source gives no date" }),
          el("td", { class: "u-num", text: typeof s.latencyMs === "number" ? s.latencyMs + " ms" : "–" }),
          el("td", { class: "u-num", text: String(s.fails || 0) }),
          el("td", { text: s.breaker || "–", title: s.lastError || "" })]));
      });
      var words = {}; Object.keys(P.sources).forEach(function (id) { var w = sourceState(P.sources[id], base).word; words[w] = (words[w] || 0) + 1; });
      var sum = ["missing", "held", "stale", "delayed", "loading", "current", "off"].filter(function (w) { return words[w]; }).map(function (w) { return words[w] + " " + w; }).join(", ");
      body.appendChild(hBlock("src", "Sources: " + sum, [el("div", { class: "u-scrollx" }, el("table", { class: "u-table u-health" }, [el("thead", {}, el("tr", {}, ["Source", "State", "Checked", "Facts as of", "Latency", "Fails", "Breaker"].map(function (h) { return el("th", { text: h }); }))), tb]))]));
      body.appendChild(el("p", { class: "u-note", text: "Feed assembled " + new Date(Date.parse(P.generatedAt)).toLocaleString() + ". Checked: when we last got a good answer. Facts as of: the newest date the source itself gives, or unknown." }));
      var cf = openConflicts(P, D.fabric, now);
      body.appendChild(el("p", { class: "u-note", text: cf.length ? "Sources differ on: " + cf.map(function (c) { return c.title + (c.timing ? " (one is hours older)" : ""); }).join("; ") + "." : "No two sources disagree on anything compared." }));
    } else body.appendChild(el("p", { class: "u-note", text: "No source list: nothing from the data fabric is loaded." }));
    body.appendChild(statsHealth(D.stats || null, now));   // 25-stats.js
    savedBlocks(D.health || null, now).forEach(function (x) { body.appendChild(x); });
    var s = st.sim;
    body.appendChild(el("p", { class: "u-note", text: "Model data built " + (D.built || "?") + " (nflverse schedule, results and lines). " + (s ? "Simulation: " + s.n.toLocaleString() + " seasons (" + MODE_NAMES[s.mode] + "), " + (s.where === "worker" ? "in a background worker" : "on the main thread (workers unavailable)") + ", " + (s.ms / 1000).toFixed(1) + " s." : st.simBusy ? "Simulation running…" : st.simError ? "Simulation failed: " + st.simError : "") }));
  });
}
