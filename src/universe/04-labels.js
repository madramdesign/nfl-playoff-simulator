// What kind of statement something is (Phase 3, DEC-055; docs/DATA_RULES.md section 3). Worked out each time from the
// source, its state and open conflicts; nothing can be marked "Verified" by hand. Pure: no files, no clock.
// Loaded by the page and by node (mcp/tools.js, tests). A source's entry in the payload carries what this needs:
// kind ("reported", "claim", "estimate", "link"), leads (facts it is the authority for) and by (who says it, through whom).
var LABEL_WORDS = { verified: "Verified", reported: "Reported", claim: "Claim, not confirmed", conflict: "Conflicting", estimate: "Estimate" };
function srcOf(sources, id) { return sources && Object.prototype.hasOwnProperty.call(sources, id) && sources[id] && typeof sources[id] === "object" ? sources[id] : null; }
// Pure: is a source's data current by both clocks, and did it pass its checks? {ok, why}. more: the seconds since the
// payload was put together, so a page left open, or a saved copy, does not go on calling old data current.
function standing(s, more) {
  more = more || 0;
  if (!s) return { ok: false, why: "its source is not in this data" };
  if (s.status !== "ok") return { ok: false, why: s.status === "stale" ? "not checked recently enough" : "its source is not answering" };
  if (s.maxStaleSec && typeof s.ageSec === "number" && s.ageSec + more > s.maxStaleSec) return { ok: false, why: "not checked recently enough" };
  if (s.facts && s.facts.state === "old") return { ok: false, why: "its facts are " + (s.facts.why || "old") };
  if (s.facts && typeof s.facts.leftSec === "number" && s.facts.leftSec < more) return { ok: false, why: "its facts are past their limit" };
  if (s.problem) return { ok: false, why: "it failed a check: " + s.problem };
  if (s.facts && s.facts.state === "unknown") return { ok: true, dated: false, why: null };
  return { ok: true, dated: true, why: null };
}
// The label of a fact ("injury-status", "final-score", …) from one source. opts: {conflict: true when sources
// differ, more: seconds since the payload, week: the week the fact is about, now: the week it is now}
function labelFact(fact, id, sources, opts) {
  var s = srcOf(sources, id), by = (s && (s.by || s.label)) || id || "unknown source", st = standing(s, opts && opts.more), past = !!(opts && opts.week != null && opts.now != null && opts.week !== opts.now);
  if (fact === "betting-line" && id === "nflverse-games") by = "nflverse (whose line it is, is not stated)";
  if (opts && opts.conflict) return { kind: "conflict", text: LABEL_WORDS.conflict, confidence: "low", why: "Sources differ; both values are shown." };
  if (s && s.kind === "estimate") return { kind: "estimate", text: LABEL_WORDS.estimate + ": " + by, confidence: null, why: "Computed, not observed." };
  if (s && (s.kind === "claim" || s.kind === "link")) return { kind: "claim", text: LABEL_WORDS.claim, confidence: "low", why: "Said by " + by + "." };
  if (past) return { kind: "reported", text: "Week " + opts.week + " report: " + by, confidence: "low", why: "From week " + opts.week + ", not this week's." };
  if (st.ok && st.dated && s.leads && s.leads.indexOf(fact) >= 0) return { kind: "verified", text: LABEL_WORDS.verified + ": " + by, confidence: "high", why: "From the source that leads for this fact, checked and current. We read it second-hand, not from the league itself." };
  return { kind: "reported", text: "Reported by " + by, confidence: st.ok ? "medium" : "low", why: st.ok ? (st.dated ? "One source; no second one to compare with." : "One source, which gives no date for its facts.") : "Not verified: " + st.why + "." };
}
// Publishers counted once each: "AP (via WBAL-TV)" and "AP (via ESPN)" are one story by one author.
function publisherFamilies(list) {
  var seen = {}; (list || []).forEach(function (x) { var k = String((x && x.publisher) || "").replace(/\s*\(via [^)]*\)\s*$/i, "").trim().toLowerCase(); if (k) seen[k] = 1; });
  return Object.keys(seen).length;
}
var EVENT_FACT = { injury: "injury-status", game: "final-score", weather: "weather", odds_move: "betting-line", transaction: "transaction" };
// The label of an event in the feed. conflicts: the payload's open ones.
function labelEvent(e, sources, conflicts, more) {
  if (!e) return null;
  if (e.origin === "model" || e.type === "model" || e.type === "playoff_move") return { kind: "estimate", text: LABEL_WORDS.estimate, confidence: null, why: "Worked out by this page from its own data, not reported by a source." };
  var clash = !!(e.data && e.data.disagree) || (conflicts || []).some(function (c) { return e.url && (c.values || []).some(function (v) { return v.url === e.url; }); });
  if (e.type === "news" || e.type === "qb_change") {
    if (clash) return { kind: "conflict", text: LABEL_WORDS.conflict, confidence: "low", why: "The headline and the official injury report say different things." };
    var n = publisherFamilies(e.sources), rep = e.data && e.data.report;
    return { kind: "claim", text: LABEL_WORDS.claim, confidence: n > 1 || (rep && rep.how === "byline") ? "medium" : "low",
      why: (n > 1 ? n + " publishers carry it" : rep && rep.how === "byline" ? "Written by " + rep.reporter + ", a reporter followed here" : "One publisher") + ". Headlines stay claims until an official report settles them." };
  }
  var fact = e.type === "weather" && e.source === "nws-alerts" ? "weather-alert" : EVENT_FACT[e.type] || e.type;
  return labelFact(fact, e.source, sources, { conflict: clash, more: more });
}
// One word for a source's state on System health: current, delayed, stale, held, missing, loading or off.
function sourceState(s, extraSec) {
  if (!s) return { word: "missing", why: "" };
  if (s.status === "disabled") return { word: "off", why: s.note || "" };
  if (s.status === "pending") return { word: "loading", why: "" };
  if (s.status === "down") return { word: "missing", why: s.lastError || "" };
  if (/^held: /.test(s.lastError || "")) return { word: "held", why: s.lastError.slice(6) };
  if (s.status === "ok" && s.maxStaleSec && typeof s.ageSec === "number" && s.ageSec + (extraSec || 0) > s.maxStaleSec) return { word: "stale", why: "not checked within its limit" };
  if (s.status === "stale") return { word: "stale", why: s.lastError || "not checked within its limit" };
  if (s.facts && s.facts.state === "old") return { word: "stale", why: "its facts are " + s.facts.why };
  if (s.facts && typeof s.facts.leftSec === "number" && s.facts.leftSec < (extraSec || 0)) return { word: "stale", why: "its facts are past their limit" };
  if (s.everySec && typeof s.ageSec === "number" && s.ageSec + (extraSec || 0) > 1.5 * s.everySec) return { word: "delayed", why: "past its usual check, inside its limit" };
  return { word: "current", why: "" };
}
if (typeof module !== "undefined" && module.exports) module.exports = { labelFact: labelFact, labelEvent: labelEvent, publisherFamilies: publisherFamilies, sourceState: sourceState, standing: standing };
if (typeof NFLU !== "undefined") Object.assign(NFLU, { labelFact: labelFact, labelEvent: labelEvent, publisherFamilies: publisherFamilies, sourceState: sourceState, standing: standing });
