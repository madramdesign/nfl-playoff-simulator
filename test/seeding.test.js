// The engine's playoff seeds and draft order against nflseedR's, over 40 season endings picked to use every tiebreaker
// step (scripts/seeding-check.R, DEC-086). Run: node test/seeding.test.js (part of `npm test`).
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const F = JSON.parse(read("test/fixtures/seeding.json")), D0 = new Function(read("test/fixtures/engine-data.js") + ";return D")();
const src = read("src/template.html").match(/<script id="engine">([\s\S]*?)<\/script>/)[1].replace("var D=/*DATA*/;", "var D=__D;"), engine = new Function("__D", src + "\n;return {simulate,TM}");
const ab = D0.teams.map((t) => (t.a === "LAR" ? "LA" : t.a)), ix = Object.fromEntries(ab.map((a, i) => [a, i])), afc = D0.teams[ix.KC].c;
let bad = 0;
F.endings.forEach((e, n) => {
  const played = F.schedules[e.season].map((g, i) => { const [a, h] = g.split(" "); return [ix[a], ix[h], e.scores[2 * i], e.scores[2 * i + 1]]; });
  assert.ok(played.length === 272 && played.every((g) => g.every(Number.isInteger)), "a damaged ending");
  const r = engine({ ...D0, played, games: [], post: [] }).simulate([], 0, 1), inn = new Set(r.first.flat());
  const draft = ab.map((a, i) => [r.draftSum[i], a, i]).filter((x) => !inn.has(x[2])).sort((x, y) => x[0] - y[0]).map((x) => x[1]), name = (c) => r.first[c].map((i) => ab[i]);
  try { assert.deepStrictEqual([name(afc), name(1 - afc), draft], [e.afc, e.nfc, e.draft]); } catch (x) { bad++; console.log(`FAIL ending ${n} (${e.season}${e.real ? ", as it was" : ""})\n  ${x.message.split("\n").slice(0, 12).join("\n  ")}`); }
});
const steps = Object.keys(F.steps).join("|");
for (const s of ["div_ Head-To-Head", "div_ Division", "div_ Common", "div_ Conference", "div_ SOV", "conf Head-To-Head", "conf Conference", "conf Common", "conf SOV", "draf Head-To-Head", "draf Common", "draf SOV", "draf Conference", "draf Division"]) assert.ok(steps.includes(s), "no ending uses " + s);
if (bad) { console.log(`${bad} of ${F.endings.length} endings differ from nflseedR`); process.exitCode = 1; } else console.log(`ok: seeds and draft order match nflseedR in ${F.endings.length} endings`);
