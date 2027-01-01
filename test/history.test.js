// Corrections, past dates, forecast traces and the archive (Phase 4, DEC-056).
"use strict";
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), H = require("../lib/record.js"), HI = require("../lib/history.js"), S = require("../scripts/snapshot.js"), F = require("../scripts/forecast-trace.js"), A = require("../scripts/archive.js"), R = require("../scripts/record.js");
const tests = [], test = (n, f) => tests.push([n, f]), LOG = path.join(root, "data/fabric/log"), real = HI.read(LOG, 2026);
const G = "nflverse-games", I = "nflverse-injuries", T = (d, h = 12) => `2026-12-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00.000Z`;
const kick = (value, seen, gid = "2026_16_PIT_BAL") => ({ entity: "game:" + gid, field: "kickoff", value, src: G, seen });
const inj = (value, seen, entity = "player:00-1") => ({ entity, field: "injury.status", week: 16, value, src: I, seen });
const run = (at, lines = [], week = 16) => ({ manifest: { method: "fetch", week, sources: [G, I].map((id) => ({ id, result: "ok", good: at })) }, lines });
const old = (lines) => ({ manifest: { method: "backfill", sources: [] }, lines });
const kinds = (log) => HI.corrections(log).map((c) => [c.field, c.kind, c.was, c.now]);

test("both known kickoff changes are found in the real record, and not claimed to be corrections", () => {
  const k = HI.corrections(real).filter((c) => c.field === "kickoff" && c.seen < "2026-12-01"); assert.deepStrictEqual(k.map((c) => [c.entity, c.was, c.now, c.kind, c.reason]), [
    ["game:2026_11_PIT_PHI", "2026-11-22T21:25:00.000Z", "2026-11-22T18:00:00.000Z", "unclear", "not stated"], ["game:2026_11_JAX_NYG", "2026-11-22T18:00:00.000Z", "2026-11-22T21:25:00.000Z", "unclear", "not stated"]]);
});
test("every field in the real record has a rule", () => { const none = new Set(real.flatMap((r) => r.lines).filter((o) => !HI.ruleOf(o.field)).map((o) => o.field)); assert.deepStrictEqual([...none], []); });
test("news is not a correction: a designation or a kickoff that changes before the game", () => {
  assert.deepStrictEqual(kinds([run(T(18), [kick(T(20, 18), T(18)), inj("Questionable", T(18))]), run(T(19), [inj("Out", T(19)), kick(T(21, 1), T(19))])]), []);
  assert.deepStrictEqual(kinds([run(T(18), [kick(T(20, 18), T(18))]), run(T(20, 20), [kick(T(22, 1), T(20, 20))])]), [], "postponed: the new time is still to come");
});
test("a designation replaced after the game: corrected if it still stood then, unclear if not", () => {
  const a = run(T(18), [kick(T(20, 18), T(18)), inj("Questionable", T(18), "player:A B|PIT")]), late = run(T(23), [inj("Out", T(23), "player:A B|PIT")]);
  assert.deepStrictEqual(kinds([a, late]), [["injury.status", "unclear", "Questionable", "Out"]]);
  assert.deepStrictEqual(kinds([a, run(T(21)), late]), [["injury.status", "corrected", "Questionable", "Out"]]);
  const down = run(T(21)); down.manifest.sources[1].result = "failed"; assert.strictEqual(kinds([a, down, late])[0][1], "unclear", "a failed answer shows nothing");
  assert.strictEqual(kinds([old(a.lines), old([]), old(late.lines)])[0][1], "unclear");
});
test("the player's own team's game decides, and a whole week's last game when the team is not known", () => {
  const base = [kick(T(18, 1), T(16)), kick(T(22, 1), T(16), "2026_16_DEN_KC")], change = (e) => [run(T(16), [...base, inj("Questionable", T(16), e)]), run(T(20), [inj("Out", T(20), e)])];
  assert.strictEqual(kinds(change("player:A|PIT")).length, 1); assert.strictEqual(kinds(change("player:A|KC")).length, 0); assert.strictEqual(kinds(change("player:00-9")).length, 0);
});
test("a changed final score is always a correction; a changed roster, coach or line never is", () => {
  const sc = (a, seen) => ({ entity: "game:2026_16_PIT_BAL", field: "score.final", value: { away: a, home: 3 }, src: G, seen }), co = (value, seen) => ({ entity: "team:PIT", field: "coach.head", value, src: G, seen });
  assert.deepStrictEqual(kinds([run(T(22), [sc(6, T(22)), co("A", T(22))]), run(T(23), [sc(7, T(23)), co("B", T(23))])]).map((x) => x.slice(0, 2)), [["score.final", "corrected"]]);
});
test("a game outside the weeks a fetch covers was not confirmed by it", () => {
  const log = [run(T(18), [kick(T(20, 18), T(18))]), run(T(29), [], 18), run(T(30), [kick(T(20, 21), T(30))])]; assert.strictEqual(kinds(log)[0][1], "unclear"); log[1].manifest.week = 17; assert.strictEqual(kinds(log)[0][1], "corrected");
});
test("nothing learned later leaks into what was known: real record, 40 moments", () => {
  const all = real.flatMap((r) => r.lines).map((o) => o.seen).sort(), strip = (rows) => rows.filter((r) => r.then !== undefined).map((r) => [r.entity, r.field, r.week, r.src, r.then, r.thenSeen].join()).sort();
  const when = Array.from({ length: 40 }, (_, i) => all[Math.floor(i * (all.length - 1) / 39)]);
  for (const at of new Set(when)) {
    const cut = real.map((r) => ({ manifest: r.manifest, lines: r.lines.filter((o) => o.seen <= at) })), a = HI.onDate(real, at), b = HI.onDate(cut, at);
    assert.ok(a.every((r) => !r.thenSeen || r.thenSeen <= at)); assert.deepStrictEqual(strip(a), strip(b), at); assert.strictEqual(strip(a).length, H.stateAt(LOG, 2026, at).size);
  }
});
test("then and now are kept apart: a score seen the next day was not known, and a later injury is not 'now' for that day", () => {
  const game = real.length && HI.onDate(real, "2026-11-22", (o) => o.entity === "game:2026_11_PIT_PHI"), by = Object.fromEntries(game.map((r) => [r.field, r]));
  assert.strictEqual(by["score.final"].then, undefined); assert.deepStrictEqual(by["score.final"].now, { away: 16, home: 19 }); assert.ok(by.kickoff.differs && by.kickoff.then.includes("T21:25"));
  const log = [run(T(18), [kick(T(20, 18), T(18)), inj("Questionable", T(18))]), run(T(19), [inj("Out", T(19))])], r = HI.onDate(log, T(18, 13), (o) => o.field === "injury.status"); assert.deepStrictEqual([r[0].then, r[0].over, "now" in r[0]], ["Questionable", false, false]);
});
test("a date means the whole day in UTC; a time without a zone, or a day that does not exist, is refused", () => {
  assert.strictEqual(HI.instant("2026-12-01"), "2026-12-01T23:59:59.999Z"); assert.strictEqual(HI.instant("2026-12-01T18:00Z"), "2026-12-01T18:00:00.000Z");
  for (const x of ["2026-02-31", "2026-12-01T18:00", "yesterday", "2026-12", "2026-12-01T25:00Z"]) assert.throws(() => HI.instant(x), /give a date/, x);
});
test("the forecast in force is the last one saved by then, not the one with that date", () => {
  const l = [{ day: "2026-12-15", savedAt: T(15, 9) }, { day: "2026-12-21", savedAt: T(22, 0) }]; assert.strictEqual(F.inForce(l, T(21, 23)).day, "2026-12-15"); assert.strictEqual(F.inForce(l, T(22, 1)).day, "2026-12-21"); assert.strictEqual(F.inForce(l, T(14)), null);
});
test("a forecast comes out the same from its page, a changed one does not, and its inputs are named", () => {
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8"), E = S.loadEngine(html), snap = JSON.parse(JSON.stringify(Object.assign(S.makeSnapshot(E, 2000, "2027-01-01"), S.proofOf(E.D, html))));
  assert.deepStrictEqual(F.again(snap, html), []); assert.strictEqual(snap.page, H.sha(html)); assert.ok(Array.isArray(snap.inputs)); assert.strictEqual(snap.dataFetch, E.D.fabric.generatedAt);
  const other = Object.assign({}, snap, { rate: snap.rate.map((x, i) => (i ? x : x + 1)) }); assert.deepStrictEqual(F.again(other, html), ["rate"]);
  assert.deepStrictEqual(F.inputsOf([{ id: "a", sha256: "x" }, { id: "b", sha256: "y" }], [{ base: "d/1", manifest: { sources: [{ sha256: "x" }] } }]).map((i) => i.run), ["d/1", null]);
});
test("the archive holds the whole season and shows a changed, missing or added file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "arch-")), out = path.join(dir, "a.tar.gz"), r = A.make(root, 2026, out); assert.deepStrictEqual(r.bad, []); assert.ok(r.files >= real.length + 30);
  const x = path.join(dir, "x"); fs.mkdirSync(x); execFileSync("tar", ["-xzf", out, "-C", x]); const snaps = fs.readdirSync(path.join(x, "data/snapshots"));
  fs.appendFileSync(path.join(x, "data/snapshots", snaps[0]), " "); fs.rmSync(path.join(x, "data/snapshots", snaps[1])); fs.writeFileSync(path.join(x, "extra"), "1"); execFileSync("tar", ["-czf", out, "-C", x, "."]);
  assert.deepStrictEqual(A.check(out).bad.map((b) => b.split(": ")[1]).sort(), ["changed", "missing", "not listed"]); assert.throws(() => A.make(root, 1999, out), /nothing is recorded/); fs.rmSync(dir, { recursive: true });
});
test("a value that could still change has no 'now', even when the record knows a newer one", () => {
  const k = HI.onDate(real, "2026-11-21", (o) => o.entity === "game:2026_11_PIT_PHI" && o.field === "kickoff")[0]; assert.ok(k.over === false && !("now" in k) && !("differs" in k));
});
test("two jobs at once: the older answer, filed last, changes nothing", () => {
  const sc = (a, seen) => ({ entity: "game:2026_16_PIT_BAL", field: "score.final", value: { away: a, home: 3 }, src: G, seen }), log = [run(T(21), [kick(T(20, 18), T(18)), sc(6, T(21))]), run(T(22, 12), [sc(7, T(22, 12))]), run(T(22, 11), [sc(6, T(22, 11))])];
  assert.strictEqual(kinds(log).length, 1); assert.strictEqual(HI.onDate(log, T(22, 13), (o) => o.field === "score.final")[0].then.away, 7);
});
test("a file that came too short does not prove that the old value still stood", () => {
  const e = "player:A|PIT", mid = run(T(21)), log = [run(T(18), [kick(T(20, 18), T(18)), inj("Questionable", T(18), e)]), mid, run(T(23), [inj("Out", T(23), e)])];
  assert.strictEqual(kinds(log)[0][1], "corrected"); mid.manifest.held = [I + " injury.status 16: 30 of 30 gone"]; assert.strictEqual(kinds(log)[0][1], "unclear");
});
test("a later trade does not move an old injury line to the new team's game", () => {
  const on = (value, seen) => ({ entity: "player:00-7", field: "roster.team", value, src: "nflverse-rosters", seen });
  const log = [run(T(16), [kick(T(18, 1), T(16)), kick(T(22, 1), T(16), "2026_16_DEN_KC"), on("KC", T(16)), inj("Questionable", T(16), "player:00-7")]), run(T(20), [inj("Out", T(20), "player:00-7")]), run(T(28), [on("PIT", T(28))])];
  assert.deepStrictEqual(kinds(log), []); assert.strictEqual(HI.onDate(log, T(19), (o) => o.field === "injury.status")[0].over, false);
});
test("the season comes from the game or the date, not from today", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seas-")); for (const y of [2026, 2027]) H.write(dir, y, Date.parse(y + "-10-01T12:00:00Z"), { sources: [] }, [inj("Out", y + "-10-01T12:00:00.000Z")]);
  const s = (o) => HI.seasonOf(dir, o); assert.deepStrictEqual([s({}), s({ who: "2026_11_PIT_PHI" }), s({ at: "2026-12-01T00:00:00.000Z" }), s({ at: "2027-01-20T00:00:00.000Z" }), s({ season: 2026 }), s({ season: 2020 }), s({ who: "2025_01_A_B" })], [2027, 2026, 2026, 2026, 2026, null, null]); fs.rmSync(dir, { recursive: true });
});
test("a team is found by any of its names, with its games; an unknown name and a missing value say so", () => {
  const say = (...a) => { const l = []; R.main(a, (x) => l.push(x)); return l.join("\n"); };
  for (const n of ["PIT", "Steelers", "pittsburgh steelers"]) assert.ok(say("--corrections", n).includes("PIT_PHI"), n); assert.ok(say("PIT", "--on", "2026-12-01").includes("kickoff")); assert.ok(R.lookUp(LOG, 2026, "LA").lines.length);
  assert.ok(say("Nobody Atall", "--on", "2026-12-01").includes("no team, player or game")); for (const a of [["PIT", "--on"], ["PIT", "--at", "--corrections"]]) assert.throws(() => say(...a), /needs a value/);
});
test("an archive whose list was rewritten to match is still caught by the record's own chain", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "arch-")), out = path.join(dir, "a.tar.gz"), x = path.join(dir, "x"); A.make(root, 2026, out); fs.mkdirSync(x); execFileSync("tar", ["-xzf", out, "-C", x]);
  const r = H.runs(LOG, 2026).filter((m) => m.manifest.observations.file).pop(), f = "data/fabric/log/2026/" + r.base + ".obs.ndjson", was = H.sha(fs.readFileSync(path.join(x, f))); fs.appendFileSync(path.join(x, f), "{}\n");
  const l = path.join(x, "SHA256SUMS"); fs.writeFileSync(l, fs.readFileSync(l, "utf8").replace(was, H.sha(fs.readFileSync(path.join(x, f))))); execFileSync("tar", ["-czf", out, "-C", x, "."]); assert.ok(A.check(out).bad.some((b) => b.includes("lines were changed"))); fs.rmSync(dir, { recursive: true });
});
let bad = 0; for (const [n, f] of tests) try { f(); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + (e.stack || e)); }
if (bad) process.exit(1); console.log("ok: " + tests.length + " history tests pass");
