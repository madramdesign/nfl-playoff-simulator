// The permanent record (DEC-054): only changes are written, nothing is ever edited, and gaps are never read as news.
"use strict";
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), H = require("../lib/record.js"), REC = require("../scripts/record.js");
const { fetchWithRetry } = require("../lib/fabric/source.js"), { savedFabric, writeSnapshot } = require("../scripts/fabric-snapshot.js");
const R = JSON.parse(fs.readFileSync(path.join(root, "shared/sources.json"), "utf8")), may = H.recordable(R);
const tests = [], test = (n, f) => tests.push([n, f]), tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "record-"));
const T = (d, h = 12) => `2026-12-${d}T${String(h).padStart(2, "0")}:00:00.000Z`;
const ok = (id, at) => ({ id, status: "ok", lastOk: at });
const page = (at, players, more = {}) => Object.assign({ generatedAt: at, season: 2026, week: 16, sources: { "nflverse-injuries": ok("nflverse-injuries", at), "nflverse-games": ok("nflverse-games", at), "nflverse-rosters": ok("nflverse-rosters", at), "sleeper-trending": ok("sleeper-trending", at) }, games: [], injuries: { PIT: { reportWeek: 16, players } } }, more);
const pat = (status, id = "00-0036894") => ({ name: "Pat Freiermuth", pos: "TE", status, type: "Knee", practice: "Limited Participation in Practice", gsisId: id, source: "nflverse-injuries" });
const step = (state, u, raw = null) => { const c = H.changes(state, H.factsOf(u, raw, may), (id) => u.sources[id].lastOk); H.apply(state, c.lines); return c; };

test("a change is one new line; the same answer again adds nothing", () => {
  const s = new Map(), a = step(s, page(T(26), [pat("Questionable")])).lines; assert.ok(a.length >= 3);
  assert.deepStrictEqual(step(s, page(T(26, 18), [pat("Questionable")])).lines, []);
  assert.deepStrictEqual(step(s, page(T(27), [pat("Out")])).lines, [{ entity: "player:00-0036894", field: "injury.status", week: 16, value: "Out", src: "nflverse-injuries", seen: T(27) }]);
});
test("only sources whose values may be saved are recorded, and only when they answered", () => {
  for (const id of ["sleeper-trending", "espn-scoreboard", "nfelo-qb"]) assert.ok(!may.has(id), id);
  for (const id of ["nflverse-injuries", "nflverse-rosters", "odds-api"]) assert.ok(may.has(id), id);
  const u = page(T(26), [pat("Out")]); u.sources["nflverse-injuries"].status = "stale"; assert.strictEqual(H.factsOf(u, null, may).facts.size, 0);
  u.sources["nflverse-injuries"] = Object.assign(ok("nflverse-injuries", T(26)), { carriedFrom: T(25) }); assert.strictEqual(H.factsOf(u, null, may).facts.size, 0, "carried from an older snapshot");
  delete u.sources["nflverse-injuries"]; assert.strictEqual(H.factsOf(u, null, may).facts.size, 0);
});
test("no other company's player number is recorded", () => {
  const p = { name: "A B", team: "PIT", pos: "TE", status: "ACT", gsisId: "00-1", espnId: "987654", sleeperId: "4321" };
  const text = JSON.stringify([...H.factsOf(page(T(26), []), { "nflverse-rosters": { byGsis: { "00-1": p } }, "nflverse-depth": { teams: {} } }, may).facts.values()]);
  assert.ok(text.includes("00-1") && !/987654|4321/.test(text));
});
test("a value the source drops is recorded as gone; a file cut short is not", () => {
  const s = new Map(), roster = (n) => ({ "nflverse-rosters": { byGsis: Object.fromEntries(Array.from({ length: n }, (_, i) => ["00-" + i, { name: "P" + i, team: "PIT", pos: "TE", status: "ACT" }])) } });
  step(s, page(T(25), []), roster(40)); const one = step(s, page(T(26), []), roster(39)).lines;
  assert.deepStrictEqual(one.map((o) => [o.entity, o.field, o.value]), [["player:00-39", "roster.team", null], ["player:00-39", "roster.status", null]]);
  const cut = step(s, page(T(27), []), roster(5)); assert.deepStrictEqual(cut.lines, []); assert.strictEqual(cut.held.length, 2);
  assert.deepStrictEqual(step(s, page(T(28), []), null).lines, [], "no answer is not 'gone'");
});
test("a bye week or a playoff week is not a mass release, and a release still shows", () => {
  const s = new Map(), who = [...Array(120)].map((_, i) => ["00-" + i, { name: "P" + i, team: ["PIT", "BAL", "CIN", "CLE"][i % 4], pos: "TE", status: "ACT" }]), raw = (f) => ({ "nflverse-rosters": { byGsis: Object.fromEntries(who.filter(f)) } });
  step(s, page(T(20), []), raw(() => true)); const c = step(s, page(T(21), []), raw(([id, p]) => p.team !== "PIT" && id !== "00-1")); assert.deepStrictEqual([c.lines.map((o) => o.entity), c.held], [["player:00-1", "player:00-1"], []]);
  const d = step(s, page(T(22), []), raw(([id, p]) => p.team === "CIN" && id !== "00-2")); assert.deepStrictEqual([d.lines.map((o) => o.entity), d.held], [["player:00-2", "player:00-2"], []]);
  assert.strictEqual(step(s, page(T(23), []), raw(([id]) => !["00-1", "00-2"].includes(id))).lines.length, 0);
});
test("an older answer from another job's cache does not replace a newer one", () => {
  const s = new Map(); step(s, page(T(26), [pat("Questionable")])); step(s, page(T(27), [pat("Out")])); assert.deepStrictEqual(step(s, page(T(26, 18), [pat("Questionable")])).lines, []);
});
test("a run that cannot be written leaves nothing behind", () => {
  const dir = tmp(), day = path.join(dir, "2026/2026-12-26"); fs.mkdirSync(day, { recursive: true }); fs.writeFileSync(path.join(day, "120000.run.json"), JSON.stringify({ observations: { count: 0, file: false }, previous: null }));
  assert.throws(() => H.write(dir, 2026, Date.parse(T(26)), { sources: [] }, [{ entity: "x" }]), /EEXIST/); assert.deepStrictEqual(fs.readdirSync(day), ["120000.run.json"]);
});
test("last season's or last week's game leaving the page is not a cancelled game", () => {
  const g = { gid: "2026_16_BAL_CIN", kickoff: T(25), state: "post", awayScore: 10, homeScore: 13, source: "nflverse-games" }, s = new Map();
  assert.deepStrictEqual(step(s, page(T(26), [], { games: [g] })).lines.map((o) => o.value), [T(25), { away: 10, home: 13 }]); assert.deepStrictEqual(step(s, page(T(27), [])).lines, []);
  assert.deepStrictEqual(step(s, page(T(28), [], { recentFinals: [Object.assign({}, g, { homeScore: 14 })] })).lines.map((o) => o.value), [{ away: 10, home: 14 }], "a corrected score is a new line");
});
test("the files are added, never rewritten, and an edit or a deletion shows", () => {
  const dir = tmp(), s = new Map(), put = (u, tag) => H.write(dir, 2026, Date.parse(u.generatedAt), { method: "fetch", sources: [] }, step(s, u).lines, tag);
  const us = [page(T(25), [pat("Questionable")]), page(T(26), [pat("Out")]), page(T(27), [pat("Out")])]; us.forEach((u) => put(u));
  assert.deepStrictEqual(H.verify(dir, 2026), []); assert.deepStrictEqual([...H.stateAt(dir, 2026)], [...s]);
  assert.throws(() => H.write(dir, 2026, Date.parse(T(26)), { sources: [] }, [{ entity: "x" }]), /EEXIST/);
  const key = ["player:00-0036894", "injury.status", 16, "nflverse-injuries"].join("\t"); assert.strictEqual(H.stateAt(dir, 2026, T(25, 23)).get(key).value, "Questionable", "as known that day");
  const f = path.join(dir, "2026/2026-12-26/120000.obs.ndjson"), was = fs.readFileSync(f, "utf8"); fs.writeFileSync(f, was.replace("Out", "Doubtful")); assert.ok(/lines were changed/.test(H.verify(dir, 2026).join()));
  fs.writeFileSync(f, was); const m = path.join(dir, "2026/2026-12-26/120000.run.json"); fs.rmSync(m); assert.ok(/missing/.test(H.verify(dir, 2026).join()) && /belongs to no run/.test(H.verify(dir, 2026).join()));
});
test("old snapshots are replayed in order, marked, matched to one player only when sure, and only into an empty record", () => {
  const dir = tmp(), quiet = () => {}, snaps = [{ commit: "c", u: page(T(27), [pat("Out")]) }, { commit: "a", u: page(T(25), [pat("Questionable", null)]) }, { commit: "b", u: null }];
  REC.backfill(dir, snaps, quiet); const l = H.runs(dir, 2026).flatMap((r) => H.linesOf(dir, 2026, r)).filter((o) => o.field === "injury.status");
  assert.deepStrictEqual(l.map((o) => [o.entity, o.value, o.by]), [["player:00-0036894", "Questionable", "name and team"], ["player:00-0036894", "Out", undefined]]);
  assert.ok(H.runs(dir, 2026).every((r) => r.manifest.method === "backfill")); assert.throws(() => REC.backfill(dir, snaps, quiet), /already begun/);
  const two = REC.replay(snaps.concat({ commit: "d", u: page(T(28), [pat("Out", "00-9")]) }), may)[0].lines[0].entity; assert.strictEqual(two, "player:Pat Freiermuth|PIT", "two players of that name: no guess");
  const found = REC.lookUp(dir, 2026, "pat freiermuth", { field: "injury.status", at: "2026-12-26" }).lines; assert.deepStrictEqual(found.map((o) => o.value), ["Questionable"]);
});
test("a request's receipt has its size, hash and dates, never a key", async () => {
  const got = [], body = "a,b\n1,2\n", o = { fetchImpl: async () => new Response(body, { headers: { etag: '"x"', "last-modified": "Wed, 30 Dec 2026 10:00:00 GMT" } }), onReceipt: (r) => got.push(r) };
  assert.strictEqual(await fetchWithRetry("https://h.test/f.csv?apiKey=SECRET", Object.assign({ as: "text" }, o)), body);
  const rows = []; await fetchWithRetry("https://h.test/f.csv", Object.assign({ as: "csv", reader: () => ({ row: (f) => rows.push(f), done: () => rows }) }, o));
  assert.deepStrictEqual(rows, [["a", "b"], ["1", "2"]]); assert.ok(got.every((r) => r.ok && r.bytes === body.length && r.sha256 === H.sha(body) && r.modified === "2026-12-30T10:00:00.000Z")); assert.ok(!JSON.stringify(got).includes("SECRET"));
  await assert.rejects(fetchWithRetry("https://h.test/f?apiKey=SECRET", { retries: 0, fetchImpl: async () => new Response("no", { status: 500 }), onReceipt: (r) => got.push(r) })); assert.ok(got[2].ok === false && got[2].error && !JSON.stringify(got[2]).includes("SECRET"));
});
test("a fetch in which every source fails still leaves a manifest that names each one", async () => {
  const dir = tmp(), said = []; fs.copyFileSync(path.join(root, "data/fabric/latest.json"), path.join(dir, "latest.json"));
  await writeSnapshot({ fabric: savedFabric({ cacheDir: null, keepDir: path.join(dir, "keep"), fetchImpl: async () => { throw new Error("no network in tests"); } }), dir, log: () => {}, warn: (m) => said.push(m) });
  const season = fs.readdirSync(path.join(dir, "log"))[0], [r] = H.runs(path.join(dir, "log"), season), by = Object.fromEntries(r.manifest.sources.map((s) => [s.id, s]));
  for (const id of ["nflverse-games", "nflverse-injuries", "nflverse-rosters", "nflverse-depth", "rss-yahoo"]) { assert.strictEqual(by[id].result, "failed", id); assert.ok(by[id].error, id); }
  assert.strictEqual(by["sleeper-trending"].result, "off"); assert.strictEqual(r.manifest.observations.count, 0); assert.ok(!said.some((m) => /could not be recorded/.test(m)), said.join());
});
test("the build uses this run's own download only when it is the same file, whole and recent", () => {
  const dir = tmp(), text = "a,b\n1,2\n", now = new Date(), meta = { address: "https://h.test/f.csv", sha256: H.sha(text), at: now.toISOString() };
  const py = `import sys,json,types,importlib.util as u\ns=u.spec_from_file_location("b",sys.argv[1]);b=u.module_from_spec(s);s.loader.exec_module(b)\nclass R:\n  def read(self, n=-1): return b"new"\nb.urllib.request.urlopen=lambda *a,**k:R()\nn=[];how=[]\nb.print=lambda s:how.append(s.split(": ")[1].split(",")[0])\nt=b.fetch_input(n,"x",sys.argv[3],folder=sys.argv[2])\nprint(json.dumps([t,how[0],n[0]["sha256"]]))`;
  const run = (m, body = text, url = meta.address) => { fs.writeFileSync(path.join(dir, "x.csv"), body); fs.writeFileSync(path.join(dir, "x.json"), typeof m === "string" ? m : JSON.stringify(m)); return JSON.parse(execFileSync("python3", ["-c", py, path.join(root, "scripts/build.py"), dir, url], { encoding: "utf8" })); };
  assert.deepStrictEqual(run(meta), [text, "data fetch", H.sha(text)]);
  for (const r of [run(Object.assign({}, meta, { at: new Date(now - 2 * 3600e3).toISOString() })), run(meta, text + "3,4\n"), run(meta, text, "https://h.test/other.csv"), run("{broken"), run("null")]) assert.deepStrictEqual(r.slice(0, 2), ["new", "download"]);
});
test("the saved record is whole: nothing in it was edited or deleted", () => {
  const dir = path.join(root, "data/fabric/log"), seasons = fs.existsSync(dir) ? fs.readdirSync(dir) : []; assert.ok(seasons.length, "there is a record");
  for (const s of seasons) { assert.deepStrictEqual(H.verify(dir, s), []); for (const r of H.runs(dir, s)) for (const o of H.linesOf(dir, s, r)) assert.ok(o.entity && o.field && may.has(o.src) && Date.parse(o.seen) && "value" in o, r.base); }
  let log = ""; try { log = execFileSync("git", ["log", "--no-merges", "--no-renames", "--diff-filter=MD", "--name-only", "--format=", "--", "data/fabric/log"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { return; }
  assert.strictEqual(log.trim(), "", "a commit changed or removed part of the record");
});

(async () => {
  let bad = 0;
  for (const [n, f] of tests) { try { await f(); console.log("ok   " + n); } catch (e) { bad++; console.log("FAIL " + n + "\n     " + (e && e.stack || e).slice(0, 700)); } }
  console.log(bad ? bad + " failed" : "all " + tests.length + " record tests passed"); process.exitCode = bad ? 1 : 0;
})();
