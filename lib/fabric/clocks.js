// The second clock (Phase 3, DEC-055): how old the facts are, apart from when we last asked. Pure. The limits are the
// owner's (docs/DATA_RULES.md section 2), kept in shared/sources.json: `factsH`, and `offSeasonH` from Feb. 15 to Aug. 31.
"use strict";
const HOUR = 3600000;
const newest = (xs) => { let b = null; for (const x of xs) { const t = Date.parse(x); if (Number.isFinite(t) && (b == null || t > b)) b = t; } return b == null ? null : new Date(b).toISOString(); };
const eastern = (now) => new Date(now).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short" });
function offSeason(now) { const d = new Date(now), m = d.getUTCMonth() + 1; return (m === 2 && d.getUTCDate() >= 15) || (m >= 3 && m <= 8); }

// The newest date a source itself gives: {at, from}. at null: the source gives none, and that is what the page says.
function factsAt(id, d, fileDated = null) {
  const r = (at, from) => ({ at: at || null, from: at ? from : null }), file = r(fileDated, "date of the file");
  if (!d) return r(null);
  if (id === "nflverse-games") return r(newest([].concat((d.prev && d.prev.games) || [], d.games || []).filter((g) => g.state === "post").map((g) => g.kickoff)), "kickoff of the newest result");
  if (id === "nflverse-transactions") return r(d.newest ? d.newest + "T00:00:00.000Z" : null, "newest transaction, by day");
  if (id === "nflverse-depth") return r(newest(Object.values(d.asOf || {})), "date in the file");
  if (id === "odds-api") return r(newest((d.games || []).map((g) => g.consensus && g.consensus.lastUpdate)), "newest bookmaker update");
  if (id === "rss-yahoo" || id === "rss-espn" || id === "rss-fox" || id === "espn-news") return r(newest((Array.isArray(d) ? d : []).map((x) => x.ts)), "newest headline");
  if (id === "curated-news") return r(newest((Array.isArray(d) ? d : []).map((x) => x.ts)), "newest item, by day");
  if (id === "youtube-official") return r(newest((d.videos || []).map((x) => x.published)), "newest video");
  if (id === "podcasts-nfl") return r(newest((d.episodes || []).map((x) => x.published)), "newest episode");
  return file;
}
// state: "ok", "old" (past its limit), "unknown" (a limit, but no date), "none" (no limit, or not judged now).
function judge(id, facts, limits, d, now) {
  const f = Object.assign({}, facts), off = offSeason(now), h = limits ? (off && limits.offSeasonH) || limits.factsH : null, say = (state, why) => Object.assign(f, { state, why: why || null });
  if (id === "nflverse-games") {   // not the age of the last result (there are days without games), but whether one is overdue
    const w = d && d.quality && d.quality.waiting; return w == null ? say("unknown") : w ? say("old", w + " game" + (w > 1 ? "s" : "") + " with no result over 36 hours after kickoff") : say("ok");
  }
  if (h == null) return say("none");
  if (id === "nflverse-injuries" && (off || ["Mon", "Tue"].includes(eastern(now)))) return say("none", off ? "not judged in the off-season" : "not judged on Mondays and Tuesdays");
  if (!f.at) return say("unknown");
  const age = (now - Date.parse(f.at)) / HOUR; f.leftSec = Math.round((h - age) * 3600);   // for a page that is still open later
  return age > h ? say("old", "older than " + (h >= 48 ? h / 24 + " days" : h + " hours")) : say("ok");
}
module.exports = { factsAt, judge, offSeason };
