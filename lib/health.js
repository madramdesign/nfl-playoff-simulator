// The saved health report (Phase 5, DEC-057): what the page cannot see for itself. Worked out at each build from the
// permanent record, the run list, the saved forecasts and data/fabric/jobs.json; nothing here is stored a second time.
// Every time and count is as of `at`, the last recorded data fetch, so the same files always give the same report.
//   {v, at, fetch, sources, held, checks, conflicts, corrections, gaps, record, jobs, trend}
"use strict";
const fs = require("fs"), path = require("path"), H = require("./record"), HI = require("./history"), C = require("./fabric/checks"), { ABBRS, teamAbbr } = require("./fabric/entities");
const DAY = 864e5, HOUR = 3600e3, day = (t) => new Date(t).toISOString().slice(0, 10), eastern = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" }), list = (x) => (Array.isArray(x) ? x : []);
const gameName = (e) => { const p = e.slice(5).split("_"); return (teamAbbr(p[2]) || p[2]) + " at " + (teamAbbr(p[3]) || p[3]) + ", week " + Number(p[1]); };

// Pure. log: [{manifest, lines}] oldest first; runs: data/fabric/runs.json; forecasts: days with a saved forecast;
// jobs: data/fabric/jobs.json or null; bad: problems with the record's files. Null when no data fetch was ever recorded.
function report({ log, runs = [], forecasts = [], jobs = null, bad = [] }) {
  const fetches = log.filter((r) => r.manifest.method === "fetch"), last = fetches[fetches.length - 1]; if (!last) return null;
  const at = Date.parse(last.manifest.started), iso = new Date(at).toISOString(), state = new Map(), closed = [];
  for (const { lines } of log) for (const o of lines) {
    const was = state.get(H.keyOf(o)); if (o.src === "checks" && o.value === null && was && was.value && at - Date.parse(o.seen) <= 30 * DAY) closed.push({ what: nameOf(o.entity), field: o.field.slice(9), opened: was.seen, closed: o.seen });
    H.apply(state, [o]);
  }
  function nameOf(e) { if (e.startsWith("game:")) return gameName(e); const n = state.get(H.keyOf({ entity: e, field: "name", src: "nflverse-rosters" })) || state.get(H.keyOf({ entity: e, field: "name", src: "nflverse-injuries" })); return n && n.value ? n.value : e.replace(/^(player|team):/, "").split("|")[0]; }
  // runs in order: the record has every run since its first fetch, also those that published nothing; the run list (the
  // last 60 only) is used for the time before
  const own = fetches.map((r) => ({ at: Date.parse(r.manifest.started), failed: list(r.manifest.sources).filter((s) => s.result === "failed" || s.carriedFrom).map((s) => s.id), published: r.manifest.published !== false }));
  const older = list(runs).filter((r) => r && Date.parse(r.at) < own[0].at).map((r) => ({ at: Date.parse(r.at), failed: [...new Set([...list(r.stale), ...list(r.down), ...list(r.carried)])], published: true }));
  const all = older.concat(own).sort((a, b) => a.at - b.at), week = all.filter((r) => at - r.at < 7 * DAY);
  const sources = {};
  for (const s of list(last.manifest.sources)) {
    const sizes = fetches.slice(0, -1).flatMap((r) => list(r.manifest.sources).filter((x) => x.id === s.id && x.size != null).map((x) => x.size)).slice(-14);
    sources[s.id] = { result: s.result, good: s.good || null, runs7: week.length, failed7: week.filter((r) => r.failed.includes(s.id)).length, ...(s.size != null ? { size: s.size, usual: sizes.length >= 3 ? C.median(sizes) : null } : {}) };
  }
  const checks = new Map();
  for (const r of fetches) if (at - Date.parse(r.manifest.started) < 7 * DAY) for (const s of list(r.manifest.sources)) for (const c of list(s.checks)) { const k = s.id + "\t" + c.rule + "\t" + c.level; checks.set(k, { source: s.id, rule: c.rule, level: c.level, times: ((checks.get(k) || {}).times || 0) + 1, last: r.manifest.started, now: r === last, detail: String(c.detail).slice(0, 200) }); }
  const conflicts = [...state.values()].filter((o) => o.src === "checks" && o.value !== null).map((o) => ({ what: nameOf(o.entity), field: o.field.slice(9), since: o.seen, values: list(o.value.values).map((v) => v.src + " " + (v.value && typeof v.value === "object" ? JSON.stringify(v.value) : v.value)).slice(0, 3) }));
  const recent = HI.corrections(log).filter((c) => at - Date.parse(c.seen) <= 30 * DAY && Date.parse(c.seen) <= at + HOUR).reverse(), count = (k) => recent.filter((c) => c.kind === k).length;
  const corrections = { corrected: count("corrected"), unclear: count("unclear"), list: recent.slice().sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "corrected" ? -1 : 1)).slice(0, 20).map((c) => ({ what: nameOf(c.entity), field: c.field, ...(c.week == null ? {} : { week: c.week }), was: c.was, now: c.now, seen: c.seen, kind: c.kind, src: c.src })) };
  // gaps (null: nothing to count from, which is not none): days counted from the first of each kind, up to the day before the last fetch
  const between = (have, first) => { const out = [], from = Math.max(Date.parse(first), Date.parse(day(at - 30 * DAY))); for (let t = from; t < Date.parse(eastern(at)); t += DAY) if (!have.has(day(t))) out.push(day(t)); return out; };
  const fdays = new Set(forecasts), ddays = new Set([...all.filter((r) => r.published).map((r) => eastern(r.at)), ...log.filter((r) => r.manifest.method !== "fetch").map((r) => r.manifest.run.slice(0, 10))]);
  const depth = new Set([...state.values()].filter((o) => o.field.startsWith("depth.") && o.value !== null).map((o) => o.entity.slice(5)));
  // a game moved to another week gets a new id there, and its old kickoff is never taken back
  const split = (e) => e.slice(5).split("_"), moved = (o) => { const a = split(o.entity); return [...state.values()].some((x) => { if (x.field !== "kickoff" || !x.value || x.entity === o.entity || x.seen < o.seen) return false; const b = split(x.entity); return a[2] === b[2] && a[3] === b[3] && Math.abs(a[1] - b[1]) <= 2; }); };
  const overdue = [...state.values()].filter((o) => o.field === "kickoff" && o.value && at - Date.parse(o.value) > 12 * HOUR && at - Date.parse(o.value) < 10 * DAY && !state.has(H.keyOf({ entity: o.entity, field: "score.final", src: o.src })) && !moved(o)).map((o) => gameName(o.entity));
  const gaps = { forecasts: fdays.size ? between(fdays, [...fdays].sort()[0]) : null, fetches: between(ddays, [...ddays].sort()[0] || iso.slice(0, 10)), teams: depth.size ? ABBRS.filter((a) => !depth.has(a)) : null, games: overdue };
  const trend = []; for (let t = Date.parse(day(at)) - 29 * DAY; t <= at; t += DAY) {
    const d = day(t), rs = all.filter((r) => day(r.at) === d), end = new Date(t + DAY).toISOString(), c = new Map(); for (const { lines } of log) for (const o of lines) if (o.src === "checks" && o.seen < end) c.set(H.keyOf(o), o.value !== null);
    const known = all.length && d >= day(all[0].at);   // before the run list begins, nothing is known, which is not none
    trend.push({ day: d, runs: known ? rs.length : null, failed: known ? [...new Set(rs.flatMap((r) => r.failed))].length : null, conflicts: d >= day(own[0].at) ? [...c.values()].filter(Boolean).length : null });
  }
  const okJobs = jobs && Array.isArray(jobs.jobs) && Number.isFinite(Date.parse(jobs.at)) ? { at: jobs.at, jobs: jobs.jobs } : null;
  return { v: 1, at: iso, fetch: { published: last.manifest.published !== false, lastPublished: (fetches.filter((r) => r.manifest.published !== false).pop() || { manifest: { started: null } }).manifest.started }, sources, held: list(last.manifest.held),
    checks: [...checks.values()].sort((a, b) => (a.level === b.level ? 0 : a.level === "hold" ? -1 : 1)).slice(0, 20), conflicts: { open: conflicts.slice(0, 20), closed: closed.slice(-20).reverse() }, corrections, gaps, record: { since: log[0].manifest.run.slice(0, 10), runs: log.length, problems: bad.length, first: bad[0] || null }, jobs: okJobs, trend };
}
// The runs that can be read, and what is wrong with the rest: a damaged file must show as a fault, not stop the report.
function readSafe(dir, season) {
  const log = [], bad = [], top = path.join(dir, String(season));
  for (const d of fs.readdirSync(top).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort()) for (const f of fs.readdirSync(path.join(top, d)).filter((x) => /^\d{6}(-backfill)?\.run\.json$/.test(x)).sort()) {
    const base = d + "/" + f.replace(/\.run\.json$/, ""); let manifest; try { manifest = JSON.parse(fs.readFileSync(path.join(top, d, f), "utf8")); } catch (_) { bad.push(base + ": its manifest cannot be read"); continue; }
    let lines = []; try { lines = H.linesOf(dir, season, { base, manifest }); } catch (_) { bad.push(base + ": its lines cannot be read"); } log.push({ manifest, lines });
  }
  let more = []; try { more = H.verify(dir, season); } catch (_) { /* the unreadable manifest is named above */ }
  return { log, bad: bad.concat(more) };
}
// Reads the repository's own files. Null when there is no record.
function load(root) {
  const json = (f, or) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), "utf8")); } catch (_) { return or; } }, dir = path.join(root, "data/fabric/log");
  const years = fs.existsSync(dir) ? fs.readdirSync(dir).filter((y) => /^\d{4}$/.test(y) && fs.readdirSync(path.join(dir, y)).length).sort() : []; if (!years.length) return null;
  let forecasts = []; try { forecasts = fs.readdirSync(path.join(root, "data/snapshots")).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 10)); } catch (_) {}
  return report(Object.assign(readSafe(dir, years.pop()), { runs: json("data/fabric/runs.json", []), forecasts, jobs: json("data/fabric/jobs.json", null) }));
}
module.exports = { report, load };
