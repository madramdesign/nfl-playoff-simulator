// Writes the public data-fabric snapshot that the build embeds in the page (D.fabric), the day's point-in-time event
// record, and a short report of the run. Public sources only (DEC-006); a file that fails validatePublicSnapshot is not
// written. A source that fails in this run keeps its part of the previous snapshot, reported stale with its true age
// (lib/fabric/carry.js, backlog F01). Never fails the daily refresh: problems are reported and the script exits 0.
// Run: node scripts/fabric-snapshot.js
//      node scripts/fabric-snapshot.js --keep-if-fresh 8   (keep a published snapshot under 8 hours old instead of
//      fetching again: the daily refresh runs where most sources are unreachable, and GitHub Actions fetches them
//      every 3 hours; DEC-021)
"use strict";
const { writeWhole } = require("../lib/files");
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const { createFabric, seasonFor } = require(path.join(root, "lib", "fabric"));
const { validatePublicSnapshot } = require(path.join(root, "lib", "contract.js"));
const { ABBRS } = require(path.join(root, "lib", "fabric", "entities.js"));
const { carryForward } = require(path.join(root, "lib", "fabric", "carry.js"));
const { mergeLines } = require(path.join(root, "lib", "fabric", "lines.js"));
const { stampMoves, poolHeadlines } = require(path.join(root, "lib", "fabric", "pool.js"));
const H = require(path.join(root, "lib", "record.js"));
const CHECK = require(path.join(root, "lib", "fabric", "checks.js"));
const { snapshotMedia } = require(path.join(root, "lib", "fabric", "adapters", "media.js"));

// The previous published snapshot, when it is a valid public one; null otherwise.
function previous(file) {
  try { const p = JSON.parse(fs.readFileSync(file, "utf8")); return validatePublicSnapshot(p, ABBRS).length ? null : p; } catch (_) { return null; }
}

// The events in the newest n files of the point-in-time record; an unreadable file is skipped.
function archived(evDir, n) {
  let files = []; try { files = fs.readdirSync(evDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(-n); } catch (_) {}
  return files.flatMap((f) => { try { const d = JSON.parse(fs.readFileSync(path.join(evDir, f), "utf8")); return Array.isArray(d.events) ? d.events : []; } catch (_) { return []; } });
}

const sizes = (id, d) => { const n = CHECK.sizeOf(id, d), q = d.quality; return Object.assign(n == null ? {} : { size: n }, q && q.past != null ? { past: q.past } : {}); };
// What the permanent record knows, for the checks and the conflicts (DEC-055): how big each source's answers were in its
// last good runs, how much of an answer is new, and since when a value has stood. Read once, when first asked.
function memory(dir, season) {
  const logDir = path.join(dir, "log"), registry = JSON.parse(fs.readFileSync(path.join(root, "shared", "sources.json"), "utf8")), may = H.recordable(registry); let m = null;
  const get = () => m || (m = { runs: H.runs(logDir, season).map((r) => r.manifest), state: H.stateAt(logDir, season) });
  return {
    context(id, data) {
      const past = get().runs.flatMap((r) => (r.sources || []).filter((s) => s.id === id && s.size != null && !CHECK.holds(s.checks).length));
      const { facts } = H.factsOf({ sources: { [id]: { status: "ok" } } }, { [id]: data }, may), last = past[past.length - 1];
      let tail = []; for (const r of get().runs) { const s = (r.sources || []).find((y) => y.id === id); if (!s || ["off", "not asked"].includes(s.result)) continue; tail = /^held: sudden/.test(s.error || "") || (s.checks || []).some((c) => c.rule === "sudden") ? tail.concat(r) : []; }
      return { sudden: tail.length ? { runs: tail.length, since: tail[0].started } : null, sizes: past.map((s) => s.size), past: last ? last.past : null, changed: H.shares(get().state, facts) };
    },
    known() {
      let fantasypros = null; try { fantasypros = JSON.parse(fs.readFileSync(path.join(dir, "..", "fantasypros", "qb_status.json"), "utf8")); } catch (_) {}
      return { fantasypros, open: [...get().state.values()].filter((o) => o.src === "checks" && o.value !== null).map((o) => [o.entity, o.field, o.week == null ? "" : o.week].join("\t")),
        since: (entity, field, src, week) => { const o = get().state.get(H.keyOf({ entity, field, src, week })); return o && o.value !== null ? o.seen : null; } };
    },
  };
}

// The run's manifest and the lines for what changed (DEC-054). `published`: whether the snapshot was written. A failure
// here never costs the snapshot: it is reported, and the next run records what changed since the last good one.
const KEEP_DIR = path.join(root, ".cache", "downloads");
function recordRun({ fabric, dir, u, published, started, now, log, warn, keepDir = null }) {
  try {
    const registry = JSON.parse(fs.readFileSync(path.join(root, "shared", "sources.json"), "utf8")), may = H.recordable(registry), rec = fabric.record ? fabric.record() : {};
    const logDir = path.join(dir, "log"), before = H.stateAt(logDir, u.season), all = H.runs(logDir, u.season), t = now();
    const raw = fabric.record ? Object.fromEntries(Object.entries(rec).filter(([id, r]) => r.data && u.sources[id] && u.sources[id].status === "ok" && !u.sources[id].carriedFrom).map(([id, r]) => [id, r.data])) : null;
    const { lines, held } = published ? H.changes(before, H.factsOf(u, raw, may), (id) => (id === "checks" ? new Date(t).toISOString() : u.sources[id].lastOk)) : { lines: [], held: [] };
    const lastHash = {}; for (const r of all) for (const s of r.manifest.sources || []) if (s.sha256) lastHash[s.id] = s.sha256;
    const wrote = {}; for (const o of lines) wrote[o.src] = (wrote[o.src] || 0) + 1;
    const sources = Object.values(u.sources).map((s) => {
      const r = rec[s.id] || { received: [] }, good = r.received.filter((x) => x.ok), bad = r.received.filter((x) => !x.ok), asked = r.tried >= started - 1000, one = good.length === 1 ? good[0] : null;
      const hash = one ? one.sha256 : good.length ? H.sha(good.map((x) => x.sha256).sort().join("\n")) : null;
      const result = s.status === "disabled" ? "off" : !asked && r.at ? "not asked" : s.fails || !r.at || s.status === "down" || s.status === "pending" ? "failed" : hash && lastHash[s.id] ? (hash === lastHash[s.id] ? "unchanged" : "changed") : "ok";
      return Object.assign({ id: s.id, result, tried: asked ? new Date(r.tried).toISOString() : null, good: s.lastOk, records: s.records, lines: wrote[s.id] || 0 },
        good.length ? { files: good.length, bytes: good.reduce((n, x) => n + x.bytes, 0), sha256: hash } : {}, one ? { address: one.address, etag: one.etag, fileDated: one.modified } : {},
        r.data && good.length ? sizes(s.id, r.data) : {}, s.facts && s.facts.at ? { factsAt: s.facts.at } : {}, s.checks ? { checks: s.checks } : {},
        bad.length ? { refused: bad.length } : {}, result === "failed" || s.lastError ? { error: s.lastError } : {}, result === "off" && s.note ? { note: s.note } : {}, s.carriedFrom ? { carriedFrom: s.carriedFrom } : {});
    });
    if (keepDir) for (const id of ["nflverse-games", "nflverse-injuries"]) { const s = sources.find((x) => x.id === id); if (s && s.sha256 && s.address) try { writeWhole(path.join(keepDir, id + ".json"), JSON.stringify({ address: s.address, sha256: s.sha256, at: s.good })); } catch (_) {} }
    const m = H.write(logDir, u.season, t, { method: "fetch", job: process.env.GITHUB_WORKFLOW || "by hand", commit: process.env.GITHUB_SHA || null, started: new Date(started).toISOString(), published, week: u.week, sources, held }, lines);
    // read back from the files: does the record now say what the page says?
    let check = null; if (published) { const page = JSON.parse(fs.readFileSync(path.join(dir, "latest.json"), "utf8")); check = H.compare(H.stateAt(logDir, u.season), H.factsOf(page, null, may).facts); }
    log("record: " + lines.length + " changes from " + sources.filter((s) => !["off", "failed", "not asked"].includes(s.result)).length + " sources" + (check ? "; " + (check.compared - check.count) + " of " + check.compared + " page values match" : ""));
    for (const s of sources) for (const c of s.checks || []) if (c.level === "hold") warn("::warning::" + s.id + " did not pass a check (" + c.rule + "): " + c.detail);
    for (const c of u.conflicts || []) log("sources differ" + (c.timing ? " (one is hours older)" : "") + ": " + c.title + ": " + c.values.map((v) => v.src + " " + (v.value == null ? "differs" : v.value)).join(", ").replace(/\s+/g, " "));
    for (const x of held) warn("::warning::not recorded as gone, too many at once: " + x);
    if (check && check.count) warn("::warning::the record differs from the page: " + check.different.join("; "));
    return { manifest: m, check };
  } catch (err) { warn("::warning::this run could not be recorded: " + (err && err.message)); return null; }
}

// fabric: a public-scope fabric; dir: where latest.json, events/ and runs.json live; now: () => ms.
// Returns the run report, or null when nothing was written.
async function writeSnapshot({ fabric, dir, now = () => Date.now(), log = console.log, warn = console.warn, keepDir = null }) {
  const started = now();
  const fresh = await fabric.universe({ fresh: true });   // fetch every source now; never publish yesterday's cache as today's
  if (fresh.media) fresh.media = snapshotMedia(fresh.media);   // keep the page small: 3 videos and 1 Short per channel
  const evDir = path.join(dir, "events"), latest = path.join(dir, "latest.json"), t = now();
  const prev = previous(latest), { u, carried, tooOld } = carryForward(prev, fresh, t);
  // line history (F23): the snapshot runs with no state, so yesterday's published history is merged with today's,
  // kept for this payload's games only
  if (prev && prev.lines) {
    const ids = new Set(u.games.map((g) => g.id)), merged = mergeLines(prev.lines, u.lines);
    u.lines = Object.fromEntries(Object.entries(merged).filter(([id]) => ids.has(id)));
  }
  if (u.pool) u.pool = stampMoves(prev && prev.pool, u.pool, new Date(t).toISOString());   // roster moves: when each was first seen (DEC-038)
  if (u.pool) u.pool = Object.assign({}, u.pool, { headlines: poolHeadlines(u.pool, u.events.concat(archived(evDir, 16)), t) });
  const errs = validatePublicSnapshot(u, ABBRS);
  if (errs.length) { warn("fabric snapshot NOT written; contract problems:\n  " + errs.slice(0, 10).join("\n  ")); recordRun({ fabric, dir, u, published: false, started, now, log, warn }); return null; }
  fs.mkdirSync(evDir, { recursive: true });
  writeWhole(latest, JSON.stringify(u));

  // Point-in-time record: events not recorded on any of the previous 45 days go into today's file, stamped now.
  const day = new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const files = fs.readdirSync(evDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(-45);
  const known = new Set();
  let today = { date: day, recordedAt: null, events: [] };
  for (const f of files) {
    try { const d = JSON.parse(fs.readFileSync(path.join(evDir, f), "utf8")); for (const e of d.events) known.add(e.id); if (f === day + ".json") today = d; } catch (_) {}
  }
  const stamp = new Date(t).toISOString();
  const added = u.events.filter((e) => !known.has(e.id)).map((e) => Object.assign({}, e, { seenAt: stamp }));
  today.events = today.events.concat(added); today.recordedAt = stamp;
  writeWhole(path.join(evDir, day + ".json"), JSON.stringify(today));

  // run report: the last 60 runs, so a degraded refresh is visible later instead of silent
  const by = (st) => Object.values(u.sources).filter((s) => s.status === st).map((s) => s.id);
  const run = { at: stamp, week: u.week, games: u.games.length, events: u.events.length, newEvents: added.length, ok: by("ok"), stale: by("stale"), down: by("down"), carried, tooOld };
  const runsFile = path.join(dir, "runs.json");
  let runs = []; try { runs = JSON.parse(fs.readFileSync(runsFile, "utf8")); if (!Array.isArray(runs)) runs = []; } catch (_) {}
  writeWhole(runsFile, JSON.stringify(runs.concat([run]).slice(-60), null, 1));
  recordRun({ fabric, dir, u, published: true, started, now, log, warn, keepDir });
  const degraded = run.stale.concat(run.down.map((id) => id + " (down)"));
  log("fabric snapshot saved: week " + u.week + ", " + u.games.length + " games, " + u.events.length + " events (" + added.length + " new today)" +
    (carried.length ? "; carried from the previous snapshot, shown stale: " + carried.join(", ") : "") + (tooOld.length ? "; too old to carry: " + tooOld.join(", ") : "") +
    (degraded.length ? "; degraded: " + degraded.join(", ") : ""));
  return run;
}

// Pure: the hours given with --keep-if-fresh (as "--keep-if-fresh 4" or "--keep-if-fresh=4"), or null.
function keepHours(argv) {
  const k = (argv || []).findIndex((a) => a === "--keep-if-fresh" || String(a).startsWith("--keep-if-fresh="));
  if (k < 0) return null;
  const a = String(argv[k]), v = Number(a.includes("=") ? a.split("=")[1] : argv[k + 1]);
  return Number.isFinite(v) && v > 0 && v <= 48 ? v : null;
}
// Pure: whether a published snapshot (or null) was generated less than `hours` before `now` (and not in the future,
// beyond five minutes of clock difference).
function isFresh(latest, hours, now) {
  const t = latest && typeof latest.generatedAt === "string" ? Date.parse(latest.generatedAt) : NaN;
  return Number.isFinite(t) && t - now <= 5 * 60000 && now - t < hours * 3600000;
}
// The fabric behind the saved snapshot: public sources, without those that may be shown but not saved to this public
// repository ("live-only" in shared/sources.json, DEC-053). They are off here, so not asked, not saved and not carried.
const liveOnly = () => JSON.parse(fs.readFileSync(path.join(root, "shared", "sources.json"), "utf8")).sources.filter((s) => s.keep === "live-only").map((s) => s.id);
function savedFabric(opts = {}) {
  const dir = opts.dir || path.join(root, "data", "fabric"), mem = memory(dir, opts.season || seasonFor(opts.now ? opts.now() : Date.now()));
  return createFabric(Object.assign({ context: mem.context, known: mem.known, scopes: ["public"], liveScores: "", receipts: true, keepDir: KEEP_DIR, off: String(process.env.FABRIC_OFF || "").split(",").concat(liveOnly()) }, opts));
}
// The command: keeps a fresh enough snapshot when asked to, else fetches and writes a new one. The fabric is made
// only when it is needed. Returns {kept, at} or writeSnapshot's report (null when nothing was written).
async function main({ argv = process.argv.slice(2), dir = path.join(root, "data", "fabric"), now = () => Date.now(),
  makeFabric = () => savedFabric(), log = console.log, warn = console.warn } = {}) {
  const h = keepHours(argv);
  if (h != null) {
    const prev = previous(path.join(dir, "latest.json"));
    if (isFresh(prev, h, now())) {
      const by = (st) => Object.values(prev.sources).filter((s) => s.status === st).map((s) => s.id);
      const down = by("down"), stale = by("stale");
      log("fabric snapshot kept: the published one from " + prev.generatedAt + " is under " + h + " hours old" +
        (down.length ? "; down then: " + down.join(", ") : "; no source was down then") + (stale.length ? "; stale then: " + stale.join(", ") : ""));
      return { kept: true, at: prev.generatedAt, down, stale };
    }
  }
  return writeSnapshot({ fabric: makeFabric(), dir, now, log, warn, keepDir: KEEP_DIR });
}

module.exports = { writeSnapshot, main, savedFabric, keepHours, isFresh };
if (require.main === module) {
  main().catch((err) => console.warn("fabric snapshot skipped:", err && err.message));
}
