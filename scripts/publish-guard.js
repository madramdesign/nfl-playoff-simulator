// The publish guard's command (DEC-046). Compares the data snapshot and the page in this checkout with the ones already
// published (a git revision) and prints what looks wrong; the rules are in lib/guard.js. While shared/publish-guard.json
// says "report" it always exits 0; with "block" it exits 1 on a "stop" finding, and the job then publishes nothing.
// Run: node scripts/publish-guard.js [snapshot] [page] [--base REVISION]
//      both parts unless one is named; base: origin/main when this checkout knows it, else HEAD
// On GitHub Actions it also writes the outputs `checked`, `stops` (a count) and `report` (Markdown) for the alert job.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");
const root = path.join(__dirname, "..");
const { checkSnapshot, checkPage, stops } = require(path.join(root, "lib", "guard.js"));
const FILES = { snapshot: "data/fabric/latest.json", page: "public/index.html" };
const READ = { snapshot: (t) => JSON.parse(t), page: (t) => JSON.parse(t.match(/^var D=(\{.*\});$/m)[1]) };
const CHECK = { snapshot: checkSnapshot, page: checkPage };

const parse = (part, text) => { try { return READ[part](text); } catch (_) { return null; } };
// Anything other than a clear "block" only reports, so a damaged settings file cannot stop publishing.
function mode(file = path.join(root, "shared", "publish-guard.json")) { try { return JSON.parse(fs.readFileSync(file, "utf8")).mode === "block" ? "block" : "report"; } catch (_) { return "report"; } }
// Text that came from a data file, made safe for an issue: one line, no markup, no mentions, not long.
const plain = (x) => String(x).replace(/[\r\n]+/g, " ").replace(/[`<>|]/g, "'").replace(/@/g, "(at)").slice(0, 240);

function report(found, m, base) {
  const lines = [(m === "block" ? "The publish guard stopped this from being published." : "The publish guard found something it would have stopped. It only reports for now, so the job went on to publish this (unless something newer had arrived meanwhile).") + " Compared with `" + plain(base) + "`.", ""];
  for (const f of found) lines.push("- " + (f.level === "stop" ? "**stop**" : "note") + ", " + f.part + ", " + f.rule + ": " + plain(f.detail));
  lines.push("", "Rules: `lib/guard.js`. If this was right and the guard is wrong, say so here: false alarms decide whether it may block.");
  return lines.join("\n");
}

function main({ argv = process.argv.slice(2), cwd = root, now = Date.now(), env = process.env, log = console.log, settings } = {}) {
  const git = (...a) => execFileSync("git", a, { cwd, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
  const known = (r) => { try { git("rev-parse", "--verify", "--quiet", r + "^{commit}"); return true; } catch (_) { return false; } };
  const k = argv.indexOf("--base"), asked = k >= 0 ? argv[k + 1] : null;
  if (asked != null && !/^[\w][\w./-]*$/.test(asked)) throw new Error("not a revision: " + asked);
  const base = asked && known(asked) ? asked : known("origin/main") ? "origin/main" : "HEAD";
  if (asked && base !== asked) log("publish guard: " + asked + " is not in this checkout; comparing with " + base);
  const named = Object.keys(FILES).filter((p) => argv.includes(p)), m = mode(settings), found = [];
  for (const part of named.length ? named : Object.keys(FILES)) {
    let was = null, is = null;
    try { was = parse(part, git("show", base + ":" + FILES[part])); } catch (_) { /* not published yet */ }
    try { is = parse(part, fs.readFileSync(path.join(cwd, FILES[part]), "utf8")); } catch (_) { /* reported as unreadable */ }
    for (const f of CHECK[part](was, is, now)) found.push(Object.assign({ part }, f));
  }
  const n = stops(found).length;
  log("publish guard (" + m + ", against " + base + "): " + (found.length ? n + " to stop, " + (found.length - n) + " to note" : "nothing found"));
  for (const f of found) log((env.GITHUB_ACTIONS === "true" ? "::warning::" : "  ") + f.level + ", " + f.part + ", " + f.rule + ": " + plain(f.detail));
  if (env.GITHUB_OUTPUT) {
    const end = "END_" + crypto.randomBytes(8).toString("hex");
    fs.appendFileSync(env.GITHUB_OUTPUT, "checked=true\nstops=" + n + "\nreport<<" + end + "\n" + (n ? report(found, m, base) : "") + "\n" + end + "\n");
  }
  return { mode: m, base, found, stops: n, exit: m === "block" && n ? 1 : 0 };
}

module.exports = { main, mode, report, plain };
if (require.main === module) {
  // a fault in the guard itself must not stop publishing while it only reports
  try { process.exitCode = main().exit; } catch (err) { console.warn("::warning::publish guard could not run: " + plain(err && err.message)); process.exitCode = mode() === "block" ? 1 : 0; }
}
