// The season's record as one file to keep (DEC-056): the permanent record, the events, the saved forecasts, and a list
// with the hash of every file in it.
//   npm run archive                       writes .cache/archive/nfl-universe-<season>.tar.gz, then reads it back
//   npm run archive -- --season 2026      a season other than the newest recorded one
//   npm run archive -- --check <file>     is an archive whole?
// The list inside proves nothing if someone rewrites it too, so the record's own chain of hashes is checked as well, and the
// archive's own hash, which is printed, must be kept somewhere else.
// It only copies. Putting it in a locked GitHub release is done once, after the season, when the owner says so.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");
const H = require("../lib/record"), { seasonOf } = require("../lib/history");
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"), LIST = "SHA256SUMS";
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : [])).sort() : []);
// A season runs from March to the February after it.
const inSeason = (day, season) => day >= season + "-03-01" && day < season + 1 + "-03-01";
function filesOf(root, season) {
  const dated = (dir) => walk(path.join(root, dir)).filter((f) => { const m = /(\d{4}-\d{2}-\d{2})/.exec(path.basename(f)); return !m || inSeason(m[1], season); });
  return [...walk(path.join(root, "data/fabric/log", String(season))), ...dated("data/fabric/events"), ...dated("data/snapshots")].map((f) => path.relative(root, f).split(path.sep).join("/"));
}
function check(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "archive-"));
  try {
    execFileSync("tar", ["-xzf", file, "-C", dir]); const bad = [], listed = new Map(fs.readFileSync(path.join(dir, LIST), "utf8").trim().split("\n").map((l) => [l.slice(66), l.slice(0, 64)]));
    for (const [f, h] of listed) { const p = path.join(dir, f); if (!fs.existsSync(p)) bad.push(f + ": missing"); else if (sha(p) !== h) bad.push(f + ": changed"); }
    for (const p of walk(dir)) { const f = path.relative(dir, p).split(path.sep).join("/"); if (f !== LIST && !listed.has(f)) bad.push(f + ": not listed"); }
    const log = path.join(dir, "data/fabric/log"); for (const y of fs.existsSync(log) ? fs.readdirSync(log) : []) for (const b of H.verify(log, y)) bad.push("record " + y + "/" + b);
    return { files: listed.size, bad };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function make(root, season, out) {
  if (!H.runs(path.join(root, "data/fabric/log"), season).length) throw new Error("nothing is recorded for " + season);
  const bad = H.verify(path.join(root, "data/fabric/log"), season); if (bad.length) throw new Error("the record has problems, so it is not archived: " + bad.join("; "));
  const files = filesOf(root, season);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "archive-"));
  try { fs.writeFileSync(path.join(tmp, LIST), files.map((f) => sha(path.join(root, f)) + "  " + f).join("\n") + "\n"); fs.mkdirSync(path.dirname(out), { recursive: true }); execFileSync("tar", ["-czf", out, "-C", tmp, LIST, "-C", root, ...files]); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return check(out);
}
function main(argv = process.argv.slice(2), log = console.log) {
  const i = argv.indexOf("--check"), root = path.join(__dirname, ".."), s = argv.indexOf("--season"), season = s >= 0 ? Number(argv[s + 1]) : seasonOf(path.join(root, "data/fabric/log")), out = i >= 0 ? argv[i + 1] : path.join(root, ".cache", "archive", "nfl-universe-" + season + ".tar.gz");
  const r = i >= 0 ? check(out) : make(root, season, out); log(out + ": " + r.files + " files, " + Math.round(fs.statSync(out).size / 1024) + " KB, sha256 " + sha(out)); log(r.bad.length ? "PROBLEMS:\n  " + r.bad.join("\n  ") : "every file in it matches its hash"); if (r.bad.length) process.exitCode = 1;
}
module.exports = { filesOf, make, check };
if (require.main === module) try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
