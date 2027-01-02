// Saves today's digest (F40, DEC-078) to data/digest/YYYY-MM-DD.json from the page just built: `npm run digest`. The day is
// the page's own (UTC). A day's file is rewritten while that day lasts and never afterwards. The rules are in
// src/universe/27-digest.js; no AI is used. Nothing is written when only the time of writing would change.
"use strict";
const fs = require("fs"), path = require("path");
const { writeWhole } = require("../lib/files"), { digestOf, digestBase, digestRace, dgDay } = require("../src/universe/27-digest.js"), { loadPage } = require("../lib/follow.js");
const ROOT = path.join(__dirname, ".."), FOLDER = path.join(ROOT, "data", "digest");
/** @param {any} E the engine @param {any} before the last earlier day's digest @param {number} [n] simulated seasons */
function makeDigest(E, before, n = 20000) {
  const none = E.GAMES.map(() => 0); let why = null;
  const P = digestBase(E.D.prev, before);
  if (digestRace(P)) { const w = E.changeWatch(P); why = w && E.explainChange(P, E.simulate(none, 0, n, null, false, w)); }
  const d = digestOf(E, why, E.certain(none), before); if (!d) return null;
  // where this digest left off, for tomorrow's: the chance and line of every game whose score
  // is not in yet (a playoff winner can be known a day before the score is: that game is still to be told)
  const r3 = (v) => Math.round(v * 1000) / 1000, left = (E.D.post || []).filter((g) => g[6] == null), had = (before && before.state && before.state.probs) || {};
  d.state = { probs: Object.fromEntries(E.GAMES.map((g, i) => [g[0], r3(E.blendProb(i))]).concat(left.map((g) => [g[0], had[g[0]] != null && E.postWinner(g[2], g[3]) != null ? had[g[0]] : r3(E.matchProb(g[3], g[2], g[1] === 4 || !!g[4]))]))), lines: Object.fromEntries(E.GAMES.filter((g) => g[6] != null).map((g) => [g[0], g[6]]).concat(left.filter((g) => g[8] != null).map((g) => [g[0], g[8]]))) };
  return d;
}
const read = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (_) { return null; } };
function save(html, folder = FOLDER, now = new Date()) {
  const E = loadPage(html), day = dgDay(E.D.built); if (!day) throw new Error("the page has no build date");
  const old = fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort() : [], last = old[old.length - 1];
  if (last && last.slice(0, 10) > day) return "the page is older than the last digest; nothing saved";
  if (day < now.toISOString().slice(0, 10)) return "the page was built on " + day + "; that day's digest is closed";
  const d = makeDigest(E, read(path.join(folder, old.filter((f) => f.slice(0, 10) < day).pop() || "-")));
  if (!d) return "no earlier forecast to compare with; nothing saved";
  const file = path.join(folder, day + ".json"), was = read(file), same = (x) => JSON.stringify(Object.assign({}, x, { made: null, built: null }));
  if (was && same(was) === same(d)) return "no change since " + was.made;
  fs.mkdirSync(folder, { recursive: true });
  writeWhole(file, JSON.stringify(Object.assign({}, d, { made: now.toISOString().slice(0, 19) + "Z" })) + "\n");
  return day + ": " + d.results.length + " results, " + d.movers.length + " teams moved, " + d.settled.length + " settled, " + d.news.length + " news items, " + d.moves.length + " roster moves";
}
if (require.main === module) console.log("digest: " + save(fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8")));
module.exports = { makeDigest, save };
