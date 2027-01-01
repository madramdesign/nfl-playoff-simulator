// Safety and upkeep (DEC-058): waiting as long as a provider asks, size limits, files written whole, workflow actions
// locked to exact versions, and development agents limited to the tools their job needs.
"use strict";
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), { execFileSync, spawnSync } = require("child_process");
const root = path.join(__dirname, ".."), { polite, retryAfterMs } = require("../lib/fabric/polite"), { fetchWithRetry, readText } = require("../lib/fabric/source"), { writeWhole } = require("../lib/files");
const tests = [], test = (n, f) => tests.push([n, f]), dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "upkeep-")), NOW = Date.parse("2027-01-01T12:00:00Z");
const ans = (status, h = {}, body = "{}") => new Response(body, { status, headers: h });
const serve = async (f, use) => { const s = http.createServer(f); await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); try { return await use("http://127.0.0.1:" + s.address().port + "/"); } finally { s.closeAllConnections(); s.close(); } };

test("Retry-After is read as seconds or a date; nonsense and the past are no wait; a day is the most", () => {
  const r = (v) => retryAfterMs(ans(429, v == null ? {} : { "retry-after": v }), NOW); assert.deepStrictEqual([r("120"), r("Fri, 01 Jan 2027 12:05:00 GMT"), r("soon"), r("-5"), r("Fri, 01 Jan 2027 11:00:00 GMT"), r(null), r("99999999")], [120e3, 300e3, 0, 0, 0, 0, 24 * 3600e3]);
});
test("after a 429 that says wait, nothing asks that host until then; other hosts are asked; a restart remembers", async () => {
  const file = path.join(dir(), "a", "waits.json"); let t = NOW, asked = []; const raw = async (u) => { asked.push(u); return u.includes("//a.") && asked.length === 1 ? ans(429, { "retry-after": "600" }) : ans(200); };
  let f = polite(raw, { now: () => t, file }); await assert.rejects(fetchWithRetry("https://a.example/x", { fetchImpl: f, retries: 2 }), /wait until 2027-01-01 12:10 UTC/); assert.strictEqual(asked.length, 1, "the retries did not reach the host");
  await f("https://b.example/"); f = polite(raw, { now: () => t, file }); await assert.rejects(f("https://a.example/y"), /a\.example asked us to wait/); assert.strictEqual(asked.length, 2); t += 601e3; assert.strictEqual((await f("https://a.example/y")).status, 200);
});
test("a wait of a few seconds is waited out, and the retry then works", async () => { let n = 0, slept = 0; const f = polite(async () => (n++ ? ans(200, {}, '{"ok":1}') : ans(503, { "retry-after": "2" })), { now: () => NOW, sleep: async (ms) => { slept = ms; } }); assert.deepStrictEqual(await fetchWithRetry("https://a.example/", { fetchImpl: f }), { ok: 1 }); assert.strictEqual(slept, 2000); });
test("a 429 without Retry-After changes nothing: it is tried again as before", async () => { let n = 0; await assert.rejects(fetchWithRetry("https://a.example/", { fetchImpl: polite(async () => { n++; return ans(429); }), retries: 1 }), /answered 429/); assert.strictEqual(n, 2); });
test("an answer over the limit is stopped, not read to the end and not asked for twice", async () => {
  let asked = 0, sent = 0; await serve((q, r) => { asked++; const more = () => { while (sent < 200e6) { sent += 65536; if (!r.write(Buffer.alloc(65536, 97))) return r.once("drain", more); } r.end(); }; more(); }, async (u) => {
    for (const as of ["text", "json"]) await assert.rejects(fetchWithRetry(u, { as, maxBytes: 1e6, retries: 2 }), /larger than 1 MB, stopped/);
    await assert.rejects(fetchWithRetry(u, { as: "csv", reader: () => ({ row() {}, done() {} }), maxBytes: 1e6, onReceipt() {} }), /larger than 1 MB/);
  }); assert.strictEqual(asked, 3); assert.ok(sent < 60e6, String(sent));
});
test("an answer inside the limit is whole, and its receipt is right", async () => { const body = '{"a":"' + "é".repeat(5e4) + '"}'; await serve((q, r) => r.end(body), async (u) => { let got; assert.strictEqual((await fetchWithRetry(u, { onReceipt: (x) => { got = x; } })).a.length, 5e4); assert.strictEqual(got.bytes, Buffer.byteLength(body)); assert.strictEqual(got.sha256, require("crypto").createHash("sha256").update(body).digest("hex")); }); await assert.rejects(readText({ text: async () => "x".repeat(20) }, 10), /larger/); });
test("the page's build stops an input that is too large, and keeps the old page when writing fails", () => {
  const d = dir(), f = path.join(d, "p.html"); fs.writeFileSync(f, "old");
  const py = "import sys,io,os; sys.path.insert(0,sys.argv[1]); import build\ntry: build.read_capped(io.BytesIO(b'x'*11),10); print('read')\nexcept OSError as e: print('stopped')\nassert build.read_capped(io.BytesIO(b'x'*10),10)==b'x'*10\ntry: build.write_whole(sys.argv[2], 'new'+chr(0xd800))\nexcept UnicodeEncodeError: print('failed')\nprint(open(sys.argv[2]).read(), len(os.listdir(os.path.dirname(sys.argv[2]))))\nbuild.write_whole(sys.argv[2],'new'); print(open(sys.argv[2]).read())";
  assert.strictEqual(execFileSync("python3", ["-c", py, path.join(root, "scripts"), f], { encoding: "utf8" }), "stopped\nfailed\nold 1\nnew\n");
});
test("a download cut off part way is refused, not taken as whole", async () => {
  await serve((q, r) => { r.writeHead(200, { "content-length": "1000" }); r.write("x".repeat(400)); setTimeout(() => r.destroy(), 50); }, async (u) => {
    const py = "import sys,urllib.request; sys.path.insert(0,sys.argv[1]); import build\ntry: build.read_capped(urllib.request.urlopen(sys.argv[2])); print('taken')\nexcept OSError as e: print(e)";
    const out = await new Promise((ok, bad) => require("child_process").execFile("python3", ["-c", py, path.join(root, "scripts"), u], { env: Object.assign({}, process.env, { NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" }) }, (e, o) => (e ? bad(e) : ok(o)))); assert.strictEqual(out, "answer cut off: 600 bytes never came\n");
    await assert.rejects(fetchWithRetry(u, { as: "text", retries: 0 }));
  });
});
test("a crash in the middle of writing leaves the old file", () => {
  const d = dir(), f = path.join(d, "x.json"); writeWhole(f, "old"); const code = "const fs=require('fs'),w=fs.fsyncSync;fs.fsyncSync=()=>process.kill(process.pid,'SIGKILL');require(" + JSON.stringify(path.join(root, "lib/files.js")) + ").writeWhole(" + JSON.stringify(f) + ",'n'.repeat(1e6))";
  assert.strictEqual(spawnSync(process.execPath, ["-e", code]).signal, "SIGKILL"); assert.strictEqual(fs.readFileSync(f, "utf8"), "old"); writeWhole(f, "new"); assert.strictEqual(fs.readFileSync(f, "utf8"), "new");
  assert.throws(() => writeWhole(path.join(d, "no", "x"), "a")); assert.ok(/^\*\.tmp$/m.test(fs.readFileSync(path.join(root, ".gitignore"), "utf8")), "a leftover is never committed");
});
test("every workflow action is locked to an exact version, named beside it; every job runs Node 24", () => {
  const d = path.join(root, ".github/workflows"); let n = 0; for (const f of fs.readdirSync(d)) for (const l of fs.readFileSync(path.join(d, f), "utf8").split("\n")) { if (/^\s*(- )?uses:/.test(l)) { n++; assert.ok(/uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(l), f + ": " + l); } if (/node-version:/.test(l)) assert.ok(/"24"/.test(l), f + ": " + l); } assert.ok(n > 20);
});
test("every development agent names its tools; reviewers cannot edit, and none can reach the owner's other accounts", () => {
  const d = path.join(root, ".claude/agents"), OK = new Set("Read Grep Glob Edit Write Bash WebSearch WebFetch Agent SendMessage TaskCreate TaskUpdate TaskList TaskGet".split(" ")), all = {};
  for (const f of fs.readdirSync(d)) { const m = fs.readFileSync(path.join(d, f), "utf8").split("---")[1].match(/^tools: (.+)$/m); assert.ok(m, f + " has no tools line"); all[f] = m[1].split(", "); for (const t of all[f]) assert.ok(OK.has(t), f + ": " + t); }
  assert.strictEqual(Object.keys(all).length, 12); for (const f of ["qa.md", "red-team.md"]) assert.ok(!all[f].includes("Edit") && !all[f].includes("Write"), f); assert.ok(!all["researcher.md"].includes("Bash"));
});
(async () => { let bad = 0; for (const [n, f] of tests) try { await f(); } catch (e) { bad++; console.error("FAIL " + n + "\n  " + (e.stack || e)); } if (bad) process.exit(1); console.log("ok: " + tests.length + " upkeep tests pass"); })();
