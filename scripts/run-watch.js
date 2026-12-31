// Has each scheduled job worked lately, and is what it publishes recent (DEC-047)? Run by .github/workflows/watch.yml.
// GitHub starts scheduled jobs late or not at all, and a job that never starts cannot report its own failure. The limits
// are above the longest gaps seen between good runs from Nov. 21 to Dec. 31, 2026 (data fetch 25.9 hours, source check
// 33), so they speak for a job that has stopped, not for one that is late. This runs on the same scheduler, so if that
// stops altogether only the outside check (HC_PING_KEY in scripts/job-alert.js) would notice.
// Run: node scripts/run-watch.js   (needs GH_TOKEN and GITHUB_REPOSITORY; writes `late` and `report` outputs)
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const LIMITS = { "data-fetch": ["Daily data fetch", 30], rebuild: ["Forecast rebuild", 30], "refresh-backup": ["Backup data refresh", 50], fantasypros: ["Fetch FantasyPros data", 40], "source-check": ["Source check", 40], "history-copy": ["Weekly copy of the history", 216] };
const NEW_OK = new Set(["history-copy"]);   // weekly: silent until it has worked once
const FILES_H = { snapshot: ["The published data snapshot", 30], page: ["The published page", 54] };   // the page carries a date, not a time

// Pure. runs: {workflow: ISO time of its last good run, or null}; files: {snapshot, page: ISO time or null}.
function late(runs, files, now) {
  const out = [], hours = (iso) => (now - Date.parse(iso)) / 3600000;
  for (const [k, [name, max]] of Object.entries(LIMITS)) { if (!(k in runs) || (!runs[k] && NEW_OK.has(k))) continue; const h = runs[k] ? hours(runs[k]) : NaN; if (!(h <= max)) out.push("**" + name + "** last worked " + (Number.isFinite(h) ? Math.round(h) + " hours ago" : "at an unknown time") + " (limit " + max + ")."); }
  for (const [k, [name, max]] of Object.entries(FILES_H)) { if (!(k in files)) continue; const h = files[k] ? hours(files[k]) : NaN; if (!(h <= max)) out.push("**" + name + "** is " + (Number.isFinite(h) ? Math.round(h) + " hours old" : "of unknown age") + " (limit " + max + ")."); }
  return out;
}
async function main({ env = process.env, fetchImpl = fetch, now = Date.now(), log = console.log } = {}) {
  const runs = {}, files = { snapshot: null, page: null };
  for (const k of Object.keys(LIMITS)) {
    const r = await fetchImpl("https://api.github.com/repos/" + env.GITHUB_REPOSITORY + "/actions/workflows/" + k + ".yml/runs?status=success&branch=main&per_page=1",
      { headers: { authorization: "Bearer " + env.GH_TOKEN, accept: "application/vnd.github+json", "user-agent": "nfl-universe" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("GitHub answered " + r.status + " for " + k);
    const l = (await r.json()).workflow_runs || []; runs[k] = l.length ? l[0].run_started_at || l[0].created_at : null;
  }
  try { files.snapshot = JSON.parse(fs.readFileSync(path.join(root, "data", "fabric", "latest.json"), "utf8")).generatedAt; } catch (_) {}
  try { const t = Date.parse(fs.readFileSync(path.join(root, "public", "index.html"), "utf8").match(/^var D=.*?"built":\s*"([^"]+)"/m)[1].replace(/\./g, "") + " UTC"); files.page = new Date(t).toISOString(); } catch (_) {}
  const l = late(runs, files, now), text = l.map((x) => "- " + x).join("\n");
  log(l.length ? text : "every scheduled job has worked recently");
  if (env.GITHUB_OUTPUT) { const end = "END_" + crypto.randomBytes(8).toString("hex"); fs.appendFileSync(env.GITHUB_OUTPUT, "late=" + !!l.length + "\nreport<<" + end + "\n" + text + "\n" + end + "\n"); }
  return l;
}
module.exports = { late, main, LIMITS };
if (require.main === module) main().catch((e) => { console.error("::error::run watch failed: " + e.message); process.exit(1); });
