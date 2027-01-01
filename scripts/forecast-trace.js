// What was a past forecast made from, and does it come out the same again (DEC-056)?
//   npm run trace -- 2026-12-18     the forecast in force on that date (UTC), its inputs, and the forecast made again
//   npm run trace -- --all          makes every saved forecast again and compares
// Read only. The page that each forecast came from stands in git with every value the model used, so it can be run again.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), H = require("../lib/record"), { instant } = require("../lib/history"), { makeSnapshot, loadEngine } = require("./snapshot");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const LOG = path.join(root, "data", "fabric", "log");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");

// Every saved forecast, oldest first: {day, file, commit, savedAt (the commit's time), text (as first saved)}. A forecast
// counts from when it was saved, never from its date: the date is New York's and says nothing about the hour.
function saved() {
  const out = new Map(); let c = null;
  for (const l of git("log", "--reverse", "--diff-filter=A", "--format=@%H %cI", "--name-only", "--", "data/snapshots").split("\n")) {
    if (l[0] === "@") { const [h, at] = l.slice(1).split(" "); c = { commit: h, savedAt: new Date(at).toISOString() }; }
    else { const m = /^data\/snapshots\/(\d{4}-\d{2}-\d{2})\.json$/.exec(l); if (m && !out.has(m[1])) out.set(m[1], Object.assign({ day: m[1], file: l }, c)); }
  }
  return [...out.values()].sort((a, b) => (a.savedAt < b.savedAt ? -1 : 1));
}
// Pure: the last one saved by then, or null.
const inForce = (list, at) => list.filter((f) => f.savedAt <= at).pop() || null;
// Pure: the fields of `snap` that come out differently when the page's own engine runs again. Fields the forecast did not
// have when it was saved are not compared.
function again(snap, html) {
  const E = loadEngine(html), ran = JSON.parse(JSON.stringify(snap.v >= 2 ? makeSnapshot(E, snap.sims, snap.date) : first(E, snap)));
  return Object.keys(snap).filter((k) => k !== "v" && k !== "mode" && !PROOF.includes(k) && JSON.stringify(snap[k]) !== JSON.stringify(ran[k]));
}
// The forecasts of Nov. 20 to 23 were saved by an earlier script, with the engine of those days.
function first(E, snap) {
  const r = E.simulate(E.GAMES.map(() => 0), 0, snap.sims), share = (a) => Array.from(a, (v) => Math.round(v / r.n * 1000) / 1000);
  return { date: snap.date, built: E.D.built, sims: r.n, seed: snap.seed, teams: E.TM.map((t) => t.a), playoffs: share(r.po), division: share(r.dv), superBowl: share(r.wSB), rate: E.D.rate, rate2: E.D.rate2, played: E.D.played.length,
    lines: Object.fromEntries(E.GAMES.filter((g) => g[6] != null).map((g) => [g[0], g[6]])) };
}
const PROOF = ["inputs", "page", "dataFetch"];   // what scripts/snapshot.js adds beside the forecast itself
// Which data fetch received the very same file, by its hash: {id, sha256, bytes, run: "2027-01-01/070459" or null}
const inputsOf = (list, runs) => (list || []).map((i) => { const r = runs.find((x) => (x.manifest.sources || []).some((s) => s.sha256 === i.sha256)); return Object.assign({}, i, { run: r ? r.base : null }); });
function trace(f, runs) {
  const text = git("show", f.commit + ":" + f.file), html = git("show", f.commit + ":public/index.html"), snap = JSON.parse(text), E = loadEngine(html), fab = E.D.fabric;
  const edited = (() => { try { return fs.readFileSync(path.join(root, f.file), "utf8") !== text; } catch (_) { return true; } })();
  return { snap, edited, page: sha(html), samePage: snap.page ? snap.page === sha(html) : null, dataFetch: fab ? fab.generatedAt : null, inputs: inputsOf(snap.inputs || E.D.inputs, runs), differs: again(snap, html) };
}
const verdict = (f, t) => [...t.differs, t.edited ? "file edited since" : "", t.samePage === false ? "another page" : ""].filter(Boolean).join(", ");
// Four at a time: each takes two to three seconds.
async function all(list, log) {
  const left = list.slice(), found = new Map();
  const one = (f) => new Promise((done) => { const w = new Worker(__filename, { workerData: { trace: f } }); let m = "no answer"; w.on("message", (x) => { m = x; }); w.on("error", (e) => { m = "could not be made again: " + e.message; }); w.on("exit", () => { found.set(f.day, m); done(); }); });
  await Promise.all([0, 1, 2, 3].map(async () => { while (left.length) await one(left.shift()); }));
  let bad = 0; for (const f of list) { const m = found.get(f.day); if (m) bad++; log(f.day + "  " + (m ? "NOT THE SAME: " + m : "the same again")); }
  log(list.length - bad + " of " + list.length + " saved forecasts come out the same"); if (bad) process.exitCode = 1; return bad;
}
function main(argv = process.argv.slice(2), log = console.log) {
  let list; try { list = saved(); } catch (e) { throw new Error("git's history could not be read: " + e.message); }
  if (git("rev-parse", "--is-shallow-repository").trim() === "true") throw new Error("this copy holds only part of git's history; run `git fetch --unshallow` first");
  const runs = H.runs(LOG, 2026).concat(...fs.readdirSync(LOG).filter((d) => /^\d{4}$/.test(d) && d !== "2026").map((d) => H.runs(LOG, d)));
  if (argv.includes("--all")) return all(list, log);
  if (!argv[0]) return log(fs.readFileSync(__filename, "utf8").split("\n").slice(0, 3).map((l) => l.slice(3)).join("\n"));
  const at = instant(argv[0]), f = inForce(list, at); if (!f) return log("no forecast had been saved by " + argv[0]);
  const t = trace(f, runs), when = (x) => (x ? x.slice(0, 16).replace("T", " ") + " UTC" : "unknown");
  log("Forecast in force on " + argv[0] + ": the one of " + f.day + ", saved " + when(f.savedAt) + (f.day < at.slice(0, 10) ? " (none was saved on the day itself)" : ""));
  log("  " + t.snap.played + " games played, " + Object.keys(t.snap.lines || {}).length + " lines, " + t.snap.sims + " simulated seasons");
  log("  page: commit " + f.commit.slice(0, 12) + ", sha256 " + t.page.slice(0, 16)); log("  data fetch inside it: " + when(t.dataFetch));
  if (t.inputs.length) for (const i of t.inputs) log("  input " + i.id + ": sha256 " + i.sha256.slice(0, 16) + ", " + i.bytes + " bytes" + (i.run ? ", received by the data fetch " + i.run : ", downloaded by the build itself"));
  else log("  input files: no hashes were kept before Dec. 31, 2026; the values taken from them are in the page above");
  if (t.samePage === false) log("  WARNING: the page in git is not the page this forecast was made from");
  log("  made again from that page: " + (t.differs.length ? "DIFFERENT in " + t.differs.join(", ") : "the same, every number")); if (t.edited) log("  WARNING: the saved file was edited or removed since");
  return t;
}
module.exports = { saved, inForce, again, inputsOf, trace, main };
if (!isMainThread && workerData && workerData.trace) parentPort.postMessage(verdict(workerData.trace, trace(workerData.trace, [])));
else if (require.main === module) try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
