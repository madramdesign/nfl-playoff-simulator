// The permanent record: look something up, check it, or fill it in from old snapshots (DEC-054).
//   npm run record -- "Pat Freiermuth"              everything recorded for a player, a team (PIT) or a game (2026_17_BAL_CIN)
//   npm run record -- PIT --field coach --at 2026-12-26   one kind of fact, as it had been seen by a date or time (UTC)
//   npm run record -- PIT --on 2026-12-01           what we knew that day, and what is known about it now
//   npm run record -- --corrections                 values replaced after the event was over (add a name or team to narrow it)
//   npm run record -- --check                       are the files whole, and how many days has the record matched the page?
//   node scripts/record.js --backfill               replay the snapshots in git's history; refuses if already done
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), H = require("../lib/record.js"), HI = require("../lib/history.js");
const { TEAMS, teamAbbr } = require("../lib/fabric/entities.js"), { seasonFor } = require("../lib/fabric/index.js");
const LOG = path.join(root, "data", "fabric", "log");
const registry = () => JSON.parse(fs.readFileSync(path.join(root, "shared", "sources.json"), "utf8"));

// Pure: the observation files' worth of old snapshots, one group for each day: [{day, at, lines, snapshots: [commit]}].
// snaps: [{commit, u}]. Seen is when that snapshot's source last answered, not when the source changed.
function replay(snaps, may) {
  const list = snaps.filter((s) => s.u && s.u.generatedAt && s.u.sources).sort((a, b) => Date.parse(a.u.generatedAt) - Date.parse(b.u.generatedAt));
  // a player listed without an id gets the one that later snapshots give for the same name and team, if there is only one
  const ids = {}; for (const { u } of list) for (const [a, t] of Object.entries(u.injuries || {})) for (const p of (t.players || []).concat(t.reserve || [])) if (p.gsisId) (ids[p.name + "|" + a] = ids[p.name + "|" + a] || new Set()).add(p.gsisId);
  const idFor = (n, a) => { const s = ids[n + "|" + a]; return s && s.size === 1 ? [...s][0] : null; };
  const state = new Map(), days = new Map();
  for (const { commit, u } of list) {
    const { lines } = H.changes(state, { facts: H.factsOf(u, null, may, idFor).facts, full: new Set() }, (id) => u.sources[id].lastOk); H.apply(state, lines);
    const day = u.generatedAt.slice(0, 10), d = days.get(day) || days.set(day, { day, at: null, season: u.season, lines: [], snapshots: [] }).get(day);
    d.at = Date.parse(u.generatedAt); d.lines.push(...lines); d.snapshots.push(commit);
  }
  return [...days.values()];
}
function gitSnapshots(file = "data/fabric/latest.json") {
  const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  return git("log", "--format=%H", "--", file).trim().split("\n").map((commit) => { try { return { commit: commit.slice(0, 12), u: JSON.parse(git("show", commit + ":" + file)) }; } catch (_) { return { commit, u: null }; } });
}
function backfill(dir = LOG, snaps = gitSnapshots(), log = console.log) {
  const days = replay(snaps, H.recordable(registry())); let n = 0;
  for (const season of new Set(days.map((d) => d.season))) if (H.runs(dir, season).length) throw new Error("the record of " + season + " has already begun; a backfill goes in first or not at all");
  for (const d of days) { H.write(dir, d.season, d.at, { method: "backfill", snapshots: d.snapshots, published: true, sources: [], held: [] }, d.lines, "-backfill"); n += d.lines.length; }
  log("backfill: " + n + " lines from " + days.reduce((k, d) => k + d.snapshots.length, 0) + " snapshots on " + days.length + " days"); return n;
}
// Every recorded line for what was asked, oldest first. who: a player's name, a team, or a game id.
function lookUp(dir, season, who, { field = null, at = null } = {}) {
  const rs = H.runs(dir, season), all = rs.flatMap((r) => H.linesOf(dir, season, r).map((o) => Object.assign({ how: r.manifest.method, run: r.base }, o)));
  const q = who.toLowerCase(), names = new Map(); for (const o of all) if (o.field === "name" && o.value) names.set(o.entity, o.value);
  const T = TEAMS.find((x) => x.a === (teamAbbr(who.trim()) || "") || [x.name, x.nick, ...x.aliases].some((n) => String(n).toLowerCase() === q)), ofGame = (e) => e.slice(5).split("_").slice(2).some((a) => (teamAbbr(a) || a) === T.a);
  // a team: itself and its games. Its players are found by name, or all at once among the corrections (`ofTeam`).
  const hit = (e) => (T ? e === "team:" + T.a || (e.startsWith("game:") && ofGame(e)) : e.toLowerCase() === "game:" + q || e.toLowerCase() === "player:" + q || (e.startsWith("player:") && ((names.get(e) || "").toLowerCase() === q || e.toLowerCase().startsWith("player:" + q + "|"))));
  const on = new Map(); if (T) for (const o of all) if (o.field === "roster.team" && o.value) on.set(o.entity, o.value);
  const ofTeam = (e) => hit(e) || (!!T && (on.get(e) === T.a || e.endsWith("|" + T.a))), known = !!T || all.some((o) => hit(o.entity));
  const until = at && HI.instant(at);
  return { names, hit, ofTeam, known, lines: all.filter((o) => hit(o.entity) && (!field || o.field.startsWith(field)) && (!until || o.seen <= until)).sort((a, b) => a.seen < b.seen ? -1 : a.seen > b.seen ? 1 : 0) };
}
function main(argv = process.argv.slice(2), log = console.log) {
  const opt = (k) => { const i = argv.indexOf(k); if (i < 0) return null; const v = argv.splice(i, 2)[1]; if (!v || v.startsWith("--")) throw new Error(k + " needs a value"); return v; }, field = opt("--field"), at = opt("--at"), on = opt("--on"), asked = Number(opt("--season")) || null;
  const who = argv.filter((a) => !a.startsWith("--")).join(" "), day = on || at, season = HI.seasonOf(LOG, { season: asked, who, at: day && HI.instant(day) }) || asked || seasonFor(Date.now());
  if (argv.includes("--backfill")) return backfill();
  if (argv.includes("--check")) {
    const bad = H.verify(LOG, season), rs = H.runs(LOG, season), live = rs.filter((r) => r.manifest.method === "fetch");
    log(rs.length + " runs, " + rs.reduce((n, r) => n + r.manifest.observations.count, 0) + " lines; " + (bad.length ? "PROBLEMS:\n  " + bad.join("\n  ") : "every file is as it was written"));
    const u = JSON.parse(fs.readFileSync(path.join(root, "data", "fabric", "latest.json"), "utf8"));
    if (live.length) { const c = H.compare(H.stateAt(LOG, season), H.factsOf(u, null, H.recordable(registry())).facts); log("published page: " + (c.compared - c.count) + " of " + c.compared + " values match" + (c.count ? "\n  " + c.different.join("\n  ") : "")); if (c.count) process.exitCode = 1; }
    log("days recorded by a data fetch: " + new Set(live.map((r) => r.base.slice(0, 10))).size); if (bad.length) process.exitCode = 1; return bad;
  }
  if (who && !lookUp(LOG, season, who).known) { log("the record of " + season + " has no team, player or game called " + who + " (a player needs the full name)"); return; }
  if (argv.includes("--corrections")) {
    const { names, ofTeam } = lookUp(LOG, season, who || "-"), l = HI.corrections(HI.read(LOG, season)).filter((c) => (!who || ofTeam(c.entity)) && (!field || c.field.startsWith(field))), t = (x) => x.slice(0, 16).replace("T", " "), v = (x) => (x === null ? "(no longer listed)" : typeof x === "object" ? x.away + "-" + x.home : x);
    for (const [kind, title] of [["corrected", "Corrected after the event was over"], ["unclear", "Changed between our last look before the event and our first after it: correction or ordinary news, not known"]]) {
      const k = l.filter((c) => c.kind === kind); log(title + ": " + (k.length || "none"));
      for (const c of k) log("  " + (names.get(c.entity) || c.entity) + "  " + c.field + (c.week ? " wk " + c.week : "") + ": " + v(c.was) + " -> " + v(c.now) + "   last seen " + t(c.stillHeld) + ", new seen " + t(c.seen) + " UTC [" + c.src + "; reason " + c.reason + "]");
    }
    return l;
  }
  if (!who) { log(fs.readFileSync(__filename, "utf8").split("\n").slice(0, 8).map((l) => l.replace(/^\/\/ ?/, "")).slice(0, 7).join("\n")); return; }
  const { names, lines } = lookUp(LOG, season, who, { field, at }), show = (v) => (v === null ? "(no longer listed)" : Array.isArray(v) ? v.map((x) => names.get("player:" + x) || x).join(", ") : typeof v === "object" ? Object.entries(v).map(([k, x]) => k + " " + x).join(", ") : String(v));
  if (on) {
    const { hit } = lookUp(LOG, season, who), rows = HI.onDate(HI.read(LOG, season), on, (o) => hit(o.entity) && (!field || o.field.startsWith(field)));
    log("What had been seen of " + who + " by " + HI.instant(on).slice(0, 16).replace("T", " ") + " UTC" + (rows.length ? "" : ": nothing"));
    for (const r of rows) log("  " + (r.field + (r.week ? " wk " + r.week : "")).padEnd(22) + (r.then === undefined ? "(not known yet)" : show(r.then)) + (r.differs ? "   now known: " + show(r.now) : r.over ? "" : "   (could still change)") + "   [" + r.src + (r.thenSeen ? ", seen " + r.thenSeen.slice(0, 10) : "") + "]");
    return rows;
  }
  if (!lines.length) log("nothing recorded for " + who + (at ? " by " + at : ""));
  for (const o of lines) log(o.seen.slice(0, 16).replace("T", " ") + "  " + (o.field + (o.week ? " wk " + o.week : "")).padEnd(22) + show(o.value) + "   [" + o.src + (o.how === "backfill" ? ", from an old snapshot" : "") + "]");
}
module.exports = { replay, backfill, lookUp, main };
if (require.main === module) try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
