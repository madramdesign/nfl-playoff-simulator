// The publish guard (DEC-046): compares what is about to be published with what is published now, and says what looks
// wrong. The contract (lib/contract.js) checks the shape of a snapshot; this checks its sense: an older build, games that
// were finished and no longer are, a source that came back empty or cut in half, values that cannot happen.
// Pure: no files, no clock, no network. scripts/publish-guard.js runs it; shared/publish-guard.json says whether a "stop"
// finding stops the job or is only reported.
// Every finding is {rule, level, detail}: "stop" is a fault that should not be published; "note" is worth a look only.
"use strict";

const DAY = 86400000;
// The least each source has to bring, and the share of its last count it may fall to. A source is listed only when a
// low count is a fault at any time of the year. Left out on purpose, because they are rightly empty or small at times:
// weather and its alerts, injuries (a new week starts empty; see below), odds, curated news. Counts seen in the 109
// snapshots from Nov. 21 to Dec. 31, 2026: depth 2,355 to 2,494, rosters 2,268 to 2,644 (a fall to 87% at most).
const COUNTS = {
  "nflverse-depth": { level: "stop", min: 1000, share: 0.6 },
  "nflverse-rosters": { level: "stop", min: 1000, share: 0.6 },
  "rss-yahoo": { level: "note", min: 5, share: 0.5 },
  "youtube-official": { level: "note", min: 30, share: 0.5 },
  "podcasts-nfl": { level: "note", min: 3, share: 0.5 },
  "sleeper-trending": { level: "note", min: 10, share: 0.5 },
};
const PLAYOFF_GAMES = { 19: 6, 20: 4, 21: 2, 22: 1 };   // at most; fewer while pairings are still open. A regular week has 13 (six teams off) to 16
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);
const ms = (x) => (typeof x === "string" ? Date.parse(x) : NaN);
const score = (v) => Number.isInteger(v) && v >= 0 && v <= 99;   // the most one team has scored is 73
const between = (v, lo, hi) => v == null || (typeof v === "number" && v >= lo && v <= hi);
const reportWeek = (u) => Object.values(isObj(u && u.injuries) ? u.injuries : {}).reduce((w, t) => Math.max(w, (t && t.reportWeek) || 0), 0);
const injured = (u) => Object.values(isObj(u && u.injuries) ? u.injuries : {}).reduce((n, t) => n + list(t && t.players).length, 0);
const name = (g) => (g.away || "?") + " at " + (g.home || "?");

// prev: the snapshot published now (or null); next: the one about to replace it; now: ms.
function checkSnapshot(prev, next, now) {
  const out = [], add = (rule, level, detail) => out.push({ rule, level, detail });
  if (!isObj(next)) return [{ rule: "unreadable", level: "stop", detail: "the new snapshot is not an object" }];
  const p = isObj(prev) ? prev : null, games = list(next.games), at = ms(next.generatedAt);
  if (!Number.isFinite(at)) add("older", "stop", "the new snapshot has no time");
  else {
    if (p && at < ms(p.generatedAt)) add("older", "stop", "made " + next.generatedAt + ", but the published one was made " + p.generatedAt);
    if (at > now + 10 * 60000) add("future", "stop", "made in the future: " + next.generatedAt);
  }
  if (p && p.season === next.season && next.week != null && p.week != null && next.week < p.week) add("older", "note", "week " + next.week + ", but week " + p.week + " is published");   // a late reschedule can do this
  if (p && p.season === next.season && p.week != null && next.week == null) add("games-missing", "stop", "no week and no schedule; week " + p.week + " is published");
  const sameWeek = !!p && p.season === next.season && p.week === next.week;

  // the week's games
  const week = next.week;
  if (week != null && !(Number.isInteger(week) && week >= 1 && week <= 22)) add("impossible", "stop", "week " + week);
  else if (week != null) {
    const want = week in PLAYOFF_GAMES ? 1 : 13;
    if (games.length < want) add("games-missing", "stop", games.length + " games in week " + week + "; at least " + want + " expected");
    if (games.length > (PLAYOFF_GAMES[week] || 16)) add("impossible", "stop", games.length + " games in week " + week);
  }
  // Right after the season number changes (March 1) last season's games are still carried until the new schedule exists.
  const gs = isObj(next.sources) && next.sources["nflverse-games"], current = !isObj(gs) || (gs.status === "ok" && !gs.carriedFrom);
  const ids = new Set(), plays = new Set(), lo = Date.UTC(next.season, 6, 1), hi = Date.UTC(next.season + 1, 2, 1);
  for (const g of games) {
    if (!isObj(g)) { add("impossible", "stop", "a game that is not an object"); continue; }
    if (ids.has(g.id)) { add("impossible", "stop", name(g) + " is listed twice"); continue; }
    ids.add(g.id);
    if (g.away === g.home) add("impossible", "stop", g.home + " plays itself");
    else for (const t of [g.away, g.home]) { if (plays.has(t)) add("impossible", "stop", t + " plays twice in week " + week); plays.add(t); }
    if (!score(g.awayScore) || !score(g.homeScore)) add("impossible", "stop", name(g) + ": score " + g.awayScore + " to " + g.homeScore);
    const k = ms(g.kickoff);
    if (current && Number.isFinite(k) && Number.isFinite(lo) && !(k >= lo && k < hi)) add("impossible", "stop", name(g) + ": kickoff " + g.kickoff);
    if (g.state === "post" && Number.isFinite(k) && k > now + 10 * 60000) add("impossible", "stop", name(g) + " is final before its kickoff");
    for (const [what, m] of [["line", isObj(g.odds) ? { spread: (g.odds.spread || {}).current, total: (g.odds.total || {}).current } : null], ["consensus", isObj(g.market) ? g.market : null]])
      if (m && !(between(m.spread, -35, 35) && between(m.total, 20, 80))) add("impossible", "stop", name(g) + ": " + what + " spread " + m.spread + ", total " + m.total);
  }
  if (sameWeek) {
    const then = new Map(list(p.games).map((g) => [g.id, g])), here = new Map(games.map((g) => [g && g.id, g]));
    const gone = [...then.values()].filter((g) => !here.has(g.id)), undone = [...then.values()].filter((g) => g.state === "post" && here.has(g.id) && here.get(g.id).state !== "post");
    // one or two can be moved to another week; a stop would then repeat until the week is over
    if (gone.length) add("games-missing", gone.length > 2 ? "stop" : "note", gone.length + " of this week's published games are gone: " + gone.slice(0, 4).map(name).join(", "));
    if (undone.length) add("fewer-finished", "stop", undone.length + " finished games are no longer final: " + undone.slice(0, 4).map(name).join(", "));
  }

  // sources
  const src = isObj(next.sources) ? next.sources : {}, was = p && isObj(p.sources) ? p.sources : {};
  for (const [id, s] of Object.entries(src)) {
    if (!isObj(s) || s.status !== "ok") continue;          // a source that failed is carried and shown as stale already
    const seen = ms(s.lastOk);
    if (!Number.isFinite(seen) || seen > now + 10 * 60000 || (Number.isFinite(at) && at - seen > Math.max(DAY, 1000 * (s.maxStaleSec || 0)))) add("false-ok", "stop", id + " is marked ok, but was last read " + s.lastOk);
    const rule = COUNTS[id], b = was[id];
    if (!rule) continue;
    if (s.records < rule.min) add("source-cut", rule.level, id + ": " + s.records + " records; at least " + rule.min + " expected");
    else if (isObj(b) && b.status === "ok" && s.records < rule.share * b.records) add("source-cut", rule.level, id + ": " + s.records + " records, from " + b.records);
  }
  const inj = injured(next), injSrc = src["nflverse-injuries"];
  if (inj === 0 && isObj(injSrc) && injSrc.status === "ok" && injSrc.records > 0) add("source-cut", "stop", "the injury report was read (" + injSrc.records + " records), but no injury is listed");
  // The report restarts nearly empty when nflverse moves to the next week's (Tuesday to Thursday, inside the page's own
  // week), so it is compared only with the same report week. There it only grows, apart from a few players taken off it.
  if (p && p.season === next.season && reportWeek(p)) {
    const before = injured(p), w0 = reportWeek(p), w1 = reportWeek(next);
    if (w1 && w1 < w0) add("older", "stop", "the injury report of week " + w1 + ", but week " + w0 + "'s is published");
    else if (w1 === w0 && before >= 20 && inj < 0.5 * before) add("source-cut", "stop", inj + " players on week " + w1 + "'s injury report, from " + before);
  }
  // judged only when the rosters were read: a list carried for 7 days and then dropped is an outage the page already shows
  const ros = src["nflverse-rosters"], judge = p && p.pool && p.season === next.season && isObj(ros) && ros.status === "ok";
  if (judge && !next.pool) add("source-cut", "stop", "the free agent list is gone");
  else if (judge && list(next.pool.players).length < 0.5 * list(p.pool.players).length) add("source-cut", "stop", list(next.pool.players).length + " free agents, from " + list(p.pool.players).length);
  const late = list(next.events).filter((e) => e && ms(e.ts) > now + 2 * DAY);
  if (late.length) add("impossible", "stop", late.length + " events dated in the future, such as " + late[0].ts);
  return out;
}

// The page's own data (D). prev: the published page's D (or null); next: the D about to replace it.
const built = (d) => (d && typeof d.built === "string" ? Date.parse(d.built.replace(/\./g, "") + " UTC") : NaN);
function checkPage(prev, next, now) {
  const out = [], add = (rule, level, detail) => out.push({ rule, level, detail });
  if (!isObj(next) || !Array.isArray(next.played) || !Array.isArray(next.games)) return [{ rule: "unreadable", level: "stop", detail: "the new page's data could not be read" }];
  const p = isObj(prev) ? prev : null, seasonOf = (d) => (d.fabric && d.fabric.season) || null;
  const sameSeason = !!p && (!seasonOf(p) || !seasonOf(next) || seasonOf(p) === seasonOf(next));
  const total = next.played.length + next.games.length;
  if (total > 272 || total < 271) add("games-missing", "stop", total + " regular-season games, not 272");   // 271 when one is called off, as in 2022
  if (sameSeason) {
    if (list(p.played).length > next.played.length) add("fewer-finished", "stop", next.played.length + " finished games, but the published page has " + p.played.length);
    if (built(next) < built(p)) add("older", "stop", "built " + next.built + ", but the published page was built " + p.built);
    const a = ms(p.fabric && p.fabric.generatedAt), b = ms(next.fabric && next.fabric.generatedAt);
    if (b < a) add("older", "stop", "its data snapshot is from " + next.fabric.generatedAt + ", but the published page's is from " + p.fabric.generatedAt);
    if (p.fabric && !next.fabric) add("source-cut", "stop", "the data snapshot is missing from the page");
  }
  if (built(next) > now + 2 * DAY) add("future", "stop", "built in the future: " + next.built);
  for (const r of next.played) if (!Array.isArray(r) || r[0] === r[1] || !score(r[2]) || !score(r[3])) { add("impossible", "stop", "a finished game reads " + JSON.stringify(r)); break; }
  for (const g of next.games) if (!Array.isArray(g) || g[2] === g[3] || !between(g[6], 0, 1) || !between(g[7], 20, 80)) { add("impossible", "stop", "a game to play reads " + JSON.stringify(g)); break; }
  if (p && p.qbCredit && !next.qbCredit) add("source-cut", "note", "quarterback values could not be read, so the ratings have no quarterback adjustment");
  if (p && p.qb && !next.qb) add("source-cut", "note", "the injury report could not be read for the quarterback flags");
  if (!next.eventArchive) add("archive-missing", "note", "the time machine's event archive is not in the page");
  return out;
}

const stops = (findings) => findings.filter((f) => f.level === "stop");
module.exports = { checkSnapshot, checkPage, stops, COUNTS };
