// The permanent record (Phase 2, DEC-054): one line for each value that changed, with its source and when it was seen,
// and one manifest for each run. Files are only ever added, never edited:
//   data/fabric/log/<season>/<date>/<time>.obs.ndjson   {entity, field, week?, value, src, seen, by?}
//   data/fabric/log/<season>/<date>/<time>.run.json     what was asked, what came back, and the hash of the file before it
// value null: the source no longer says it. entity: game:<nflverse id>, team:<ABBR>, player:<nflverse id>, or
// player:<name>|<team> when the source gave no id. What may be recorded is decided in shared/sources.json.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { forRecord } = require("./fabric/conflicts"), AV = require("./fabric/availability"), { bodyPart } = require("./fabric/adapters/public");
const SCHEMA = 1, KEEP = new Set(["yes", "part", "derived"]);
const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const keyOf = (o) => [o.entity, o.field, o.week == null ? "" : o.week, o.src].join("\t");
const STATUS = { O: "Out", D: "Doubtful", Q: "Questionable" };

// Pure: the sources whose values may go into the public record.
function recordable(registry) { return new Set(registry.sources.filter((s) => s.scope === "public" && s.used === "fabric" && KEEP.has(s.keep)).map((s) => s.id)); }

// Pure: every recordable fact in one run. u: the published payload; raw: {source id: its own data}, or null (backfill,
// where only the payload was kept). Only sources that answered in this run count: a carried or stale one says nothing
// new. Returns {facts: Map(key -> observation without `seen`), full: Set("src\tfield") where a value that is gone means
// the source dropped it}. A game leaving the page's week does not mean that.
/** @param {any} u @param {any} raw @param {any} may @param {(name: string, team: string) => string|null} [idFor] */
function factsOf(u, raw, may, idFor = () => null) {
  let rosterTeams = null; const facts = new Map(), full = new Set(), live = (id) => may.has(id) && u.sources[id] && u.sources[id].status === "ok" && !u.sources[id].carriedFrom;
  const add = (src, entity, field, value, week, by) => {
    if (value == null || value === "" || !live(src)) return;
    const o = { entity, field, ...(week == null ? {} : { week }), value, src, ...(by ? { by } : {}) }, k = keyOf(o); if (!facts.has(k)) facts.set(k, o);
  };
  const R = raw || {}, G = R["nflverse-games"], I = R["nflverse-injuries"], W = R["nflverse-rosters"], C = R["nflverse-depth"];
  // games: the source's own three weeks, or the payload's
  const games = G ? [].concat(G.games || [], (G.prev && G.prev.games) || [], (G.next && G.next.games) || []) : (u.games || []).concat((u.recentFinals || []).map((g) => Object.assign({ state: "post" }, g)));
  for (const g of games.concat(G ? u.games || [] : [])) {
    if (!g.gid) continue; const e = "game:" + g.gid, o = g.odds;
    if (g.source === "nflverse-games") { add("nflverse-games", e, "kickoff", g.kickoff); if (g.state === "post" && Number.isInteger(g.awayScore) && Number.isInteger(g.homeScore)) add("nflverse-games", e, "score.final", { away: g.awayScore, home: g.homeScore }); }
    if (o && o.source === "nflverse-games" && g.state !== "post") for (const f of ["spread", "total", "homeProb"]) add("nflverse-games", e, "line." + f, o[f] && o[f].current);
    if (isObj(g.market) && g.market.source === "odds-api") for (const f of ["spread", "total", "homeProb"]) add("odds-api", e, "line." + f, g.market[f]);
  }
  for (const [a, c] of Object.entries((G && G.coaches) || {})) add("nflverse-games", "team:" + a, "coach.head", c);
  if (!G && u.pool && isObj(u.pool.staff)) for (const [a, l] of Object.entries(u.pool.staff)) for (const x of l) if (x.role === "HC") add("nflverse-games", "team:" + a, "coach.head", x.name);
  // injuries: every player's every week from the source; the payload has only those with a designation
  if (I && I.hist) {
    for (const [id, weeks] of Object.entries(I.hist)) for (const [w, [s, p, part]] of Object.entries(weeks)) {
      add("nflverse-injuries", "player:" + id, "injury.status", STATUS[s] || s, Number(w)); add("nflverse-injuries", "player:" + id, "injury.practice", p, Number(w)); add("nflverse-injuries", "player:" + id, "injury.part", part, Number(w));
    }
    for (const f of ["status", "practice", "part"]) full.add("nflverse-injuries\tinjury." + f);
  }
  for (const [a, t] of Object.entries(u.injuries || {})) for (const p of t.players || []) {
    if (p.source !== "nflverse-injuries" || !Number.isInteger(t.reportWeek)) continue;
    const guess = p.gsisId ? null : idFor(p.name, a), e = "player:" + (p.gsisId || guess || p.name + "|" + a), by = guess ? "name and team" : null;
    add("nflverse-injuries", e, "injury.status", p.status, t.reportWeek, by); add("nflverse-injuries", e, "injury.practice", AV.PRACTICE(p.practice), t.reportWeek, by);
    add("nflverse-injuries", e, "injury.part", bodyPart(p.type), t.reportWeek, by); add("nflverse-injuries", e, "name", p.name, null, by);
  }
  if (W && W.byGsis) {
    rosterTeams = new Set(Object.values(W.byGsis).map((p) => p.team));   // the weekly file leaves out teams on a bye and, in the playoffs, teams that are out
    for (const [id, p] of Object.entries(W.byGsis)) { const e = "player:" + id; add("nflverse-rosters", e, "name", p.name); add("nflverse-rosters", e, "position", p.pos); add("nflverse-rosters", e, "roster.team", p.team); add("nflverse-rosters", e, "roster.status", p.status); }
    full.add("nflverse-rosters\troster.team"); full.add("nflverse-rosters\troster.status");
  }
  if (C && C.teams) {
    for (const [a, l] of Object.entries(C.teams)) {
      const by = {}; for (const p of l) if (p.slot) (by[p.slot] = by[p.slot] || []).push(p);
      for (const [slot, ps] of Object.entries(by)) add("nflverse-depth", "team:" + a, "depth." + slot, ps.slice().sort((x, y) => x.rank - y.rank).map((p) => p.gsisId || p.name));
    }
    full.add("nflverse-depth\tdepth");
  }
  // open conflicts (DEC-055), written by our own checks. One is over only when its two values were compared again and
  // agreed (u.conflictsOver, from the fabric): not when a source was late, or the two were read too far apart to compare.
  for (const c of u.conflicts || []) if (!c.timing) { const o = Object.assign(forRecord(c), { src: "checks" }); facts.set(keyOf(o), o); }
  const over = new Set(u.conflictsOver || []);
  return { facts, full, rosterTeams, over };
}
// Pure: how much of each kind of value would change at once, for the checks (DEC-055): [{field, of, changed}]. Lines move
// all the time and are left out; only values both sides have are compared.
function shares(state, facts) {
  const by = new Map();
  for (const [k, o] of facts) {
    const was = state.get(k); if (!was || was.value === null || o.field.startsWith("line.") || o.src === "checks") continue;
    const f = o.field.startsWith("depth.") ? "depth" : o.field, x = by.get(f) || by.set(f, { field: f, of: 0, changed: 0 }).get(f); x.of++; if (!same(was.value, o.value)) x.changed++;
  }
  return [...by.values()];
}

// Pure: the lines to add, given what the record says now (state: Map(key -> {value, …})). When half or more of a group
// of 20 or more values is gone at once, that is more likely a short file than news: the disappearances are not
// recorded and the group is named in `held`. A player whose team is not in the roster file at all is not gone either.
// An answer older than what is recorded (another job's cache) never replaces it.
function changes(state, { facts, full, rosterTeams = null, over = null }, seenOf) {
  const older = (o) => { const w = state.get(keyOf(o)); return !!w && w.seen > seenOf(o.src); };
  const away = (o) => { if (!rosterTeams || !o.field.startsWith("roster.")) return false; const t = state.get(keyOf({ entity: o.entity, field: "roster.team", src: o.src })); return !!t && !rosterTeams.has(t.value); };
  const out = [], held = [], group = (o) => o.src + "\t" + (o.field.startsWith("depth.") ? "depth" : o.field);
  for (const [k, o] of facts) { const was = state.get(k); if (!was || (!same(was.value, o.value) && !older(o))) out.push(Object.assign({}, o, { seen: seenOf(o.src) })); }
  const gone = new Map(), have = new Map();
  for (const [k, o] of state) {
    if (o.value === null || !full.has(group(o)) || away(o) || older(o)) continue;
    const g = group(o) + "\t" + (o.week == null ? "" : o.week); have.set(g, (have.get(g) || 0) + 1);
    if (!facts.has(k)) (gone.get(g) || gone.set(g, []).get(g)).push(o);
  }
  if (over) for (const [k, o] of state) if (o.src === "checks" && o.value !== null && !facts.has(k) && !older(o) && over.has([o.entity, o.field, o.week == null ? "" : o.week].join("\t"))) out.push({ entity: o.entity, field: o.field, ...(o.week == null ? {} : { week: o.week }), value: null, src: "checks", seen: seenOf("checks") });
  for (const [g, l] of gone) {
    if (have.get(g) >= 20 && l.length * 2 >= have.get(g)) { held.push(g.split("\t").filter(Boolean).join(" ") + ": " + l.length + " of " + have.get(g) + " gone"); continue; }
    for (const o of l) out.push({ entity: o.entity, field: o.field, ...(o.week == null ? {} : { week: o.week }), value: null, src: o.src, seen: seenOf(o.src) });
  }
  return { lines: out, held };
}
// Two jobs at once can leave a file whose answer is older than one already recorded: the newer answer stands.
const apply = (state, lines) => { for (const o of lines) { const w = state.get(keyOf(o)); if (!w || !(w.seen > o.seen)) state.set(keyOf(o), o); } return state; };

// --- files ---
const RUN = /^(\d{6})(-backfill)?\.run\.json$/;
// The runs of a season, oldest first: [{base, manifest, text}].
function runs(dir, season) {
  const top = path.join(dir, String(season)); if (!fs.existsSync(top)) return [];
  return fs.readdirSync(top).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().flatMap((d) => fs.readdirSync(path.join(top, d)).filter((f) => RUN.test(f)).sort()
    .map((f) => { const text = fs.readFileSync(path.join(top, d, f), "utf8"); return { base: d + "/" + f.replace(/\.run\.json$/, ""), manifest: JSON.parse(text), text }; }));
}
function linesOf(dir, season, r) {
  if (!r.manifest.observations.file) return [];
  return fs.readFileSync(path.join(dir, String(season), r.base + ".obs.ndjson"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
// The record as it stood: until (ISO) keeps only what had been seen by then.
function stateAt(dir, season, until = null) {
  const s = new Map(); for (const r of runs(dir, season)) apply(s, linesOf(dir, season, r).filter((o) => !until || o.seen <= until)); return s;
}
// Adds one run. Never overwrites ("wx"). Returns the manifest.
function write(dir, season, at, manifest, lines, tag = "") {
  const iso = new Date(at).toISOString(), day = iso.slice(0, 10), base = path.join(dir, String(season), day, iso.slice(11, 19).replace(/:/g, "") + tag);
  const before = runs(dir, season).pop() || null, body = lines.map((o) => JSON.stringify(o)).join("\n") + (lines.length ? "\n" : "");
  const m = Object.assign({ schema: SCHEMA, run: day + "/" + path.basename(base), season }, manifest, { observations: { count: lines.length, file: lines.length > 0, sha256: lines.length ? sha(body) : null }, previous: before ? { run: before.base, sha256: sha(before.text) } : null });
  fs.mkdirSync(path.dirname(base), { recursive: true });
  // both or neither: a manifest cut short, or lines without one, would stop every later run
  const obs = base + ".obs.ndjson", run = base + ".run.json", part = run + ".part"; let wrote = false;
  try {
    if (lines.length) { const fd = fs.openSync(obs, "wx"); wrote = true; try { fs.writeFileSync(fd, body); } finally { fs.closeSync(fd); } }
    fs.writeFileSync(part, JSON.stringify(m, null, 1) + "\n"); fs.linkSync(part, run);   // link: fails if the name is taken
  } catch (err) { if (wrote) fs.rmSync(obs, { force: true }); throw err; } finally { fs.rmSync(part, { force: true }); }
  return m;
}
// Pure of effects: problems with the files of a season. Each manifest holds the hash of its own lines and of the run
// before it, so an edited or deleted file shows. Two jobs that ran at once may both follow the same run.
function verify(dir, season) {
  const bad = [], all = runs(dir, season), by = new Map(all.map((r) => [r.base, r])), used = new Set();
  all.forEach((r, i) => {
    const p = r.manifest.previous, o = r.manifest.observations, f = path.join(dir, String(season), r.base + ".obs.ndjson");
    if (!p) { if (i) bad.push(r.base + ": names no earlier run"); } else if (!by.has(p.run)) bad.push(r.base + ": the run before it, " + p.run + ", is missing"); else if (sha(by.get(p.run).text) !== p.sha256) bad.push(p.run + ": its manifest was changed");
    if (o.file) { if (!fs.existsSync(f)) bad.push(r.base + ": its lines are missing"); else { if (sha(fs.readFileSync(f)) !== o.sha256) bad.push(r.base + ": its lines were changed"); used.add(f); } }
  });
  const top = path.join(dir, String(season));
  if (fs.existsSync(top)) for (const d of fs.readdirSync(top)) for (const x of fs.readdirSync(path.join(top, d))) if (x.endsWith(".obs.ndjson") && !used.has(path.join(top, d, x))) bad.push(d + "/" + x + ": belongs to no run");
  return bad;
}
// Pure: what the published payload says against the record. {compared, different: [up to 5 examples], count}
function compare(state, facts) {
  let compared = 0; const diff = [];
  for (const [k, o] of facts) { compared++; const s = state.get(k); if (!s || !same(s.value, o.value)) diff.push(k.replace(/\t+/g, " ") + ": record " + JSON.stringify(s ? s.value : null) + ", page " + JSON.stringify(o.value)); }
  return { compared, count: diff.length, different: diff.slice(0, 5) };
}
module.exports = { factsOf, shares, changes, apply, recordable, runs, linesOf, stateAt, write, verify, compare, keyOf, sha };
