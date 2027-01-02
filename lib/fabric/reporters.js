// Named reporters whose reports the owner wants marked (DEC-035). A report is a reported claim: it is labelled with
// the reporter and never changes an official status, a roster entry or the forecast.
//
// How a report is recognised, from sources the project is already allowed to read (DEC-012): the reporter is the
// author of an item in a publisher's RSS feed, or a headline credits him by name ("per Adam Schefter"). The
// reporter's own page on a publisher's website is not read: ESPN's terms bar automated reading of its pages and its
// network refuses such requests.
"use strict";

const REPORTERS = [
  { id: "schefter", name: "Adam Schefter", outlet: "ESPN", byline: /\badam\s+schefter\b/i, credit: /\bschefter\b/i },
];

// What a headline claims about a player's or a club's availability, by its words alone. Order matters: "out" before
// "returning" so "ruled out despite return to practice" reads as out. null when the headline says neither.
/** @type {[string, RegExp][]} */
const CLAIMS = [
  ["out", /\b(ruled out|out for|out indefinitely|is out|are out|to miss|will miss|misses|expected to miss|sidelined|season[- ]ending|out for (the )?season|injured reserve|on ir\b|to ir\b|won'?t play|will not play|not expected to play|inactive|tears?|torn|fractured?|broken|surgery|suspended|suspension)\b/i],
  ["doubtful", /\b(doubtful|unlikely to play|game[- ]time decision|questionable|in jeopardy|uncertain)\b/i],
  ["returning", /\b(expected to play|will play|set to play|plans to play|to start|will start|expected to start|named (the )?starter|returns?|returning|activated|cleared|off (the )?(ir|injured reserve)|back at practice)\b/i],
  ["move", /\b(trad(e|ed|ing)|acquir(e|ed|ing)|sign(s|ed|ing)?|re-sign(s|ed)?|releas(e|ed|ing)|waiv(e|ed|ing)|claim(s|ed)?|cut|extension|agree(s|d)? to|hir(e|ed|ing)|fir(e|ed|ing)|bench(ed|ing)?)\b/i],
];
const CLAIM_WORDS = { out: "player out", doubtful: "status in doubt", returning: "player returning or starting", move: "roster or staff move" };

function claimOf(title) {
  const s = String(title || "");
  for (const [kind, rx] of CLAIMS) if (rx.test(s)) return kind;
  return null;
}
// item: {title, author?}. Returns {id, reporter, outlet, how} or null. how: "byline" (he wrote the item) or
// "credited" (the headline names him as the source).
function reportBy(item) {
  if (!item || typeof item !== "object") return null;
  const author = typeof item.author === "string" ? item.author : "", title = typeof item.title === "string" ? item.title : "";
  for (const r of REPORTERS) {
    if (author && r.byline.test(author)) return { id: r.id, reporter: r.name, outlet: r.outlet, how: "byline" };
    if (title && r.credit.test(title)) return { id: r.id, reporter: r.name, outlet: r.outlet, how: "credited" };
  }
  return null;
}
// The report record an event carries in data.report, from a cluster's member items, or null. A byline outranks a credit.
function reportOf(members) {
  let best = null;
  for (const m of members || []) { const r = reportBy(m); if (r && (!best || (r.how === "byline" && best.how !== "byline"))) best = Object.assign({ url: m.url || null, publisher: m.publisher || null }, r); }
  if (!best) return null;
  const title = (members.find((m) => reportBy(m)) || {}).title;
  const claim = claimOf(title);
  return { reporter: best.reporter, outlet: best.outlet, how: best.how, claim, claimWords: claim ? CLAIM_WORDS[claim] : null, basis: "reported claim" };
}
// How much a named reporter's item is raised in importance: his reports are what the owner asked to see first.
function reportBoost(report) { return report ? 20 + (report.claim === "out" ? 10 : report.claim ? 5 : 0) : 0; }

module.exports = { REPORTERS, claimOf, reportBy, reportOf, reportBoost, CLAIM_WORDS };
