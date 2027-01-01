// scripts/always-on.js: the start-up files, and a real supervisor in a scratch checkout with a stand-in server.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { spawn, spawnSync, execFileSync } = require("child_process");
const SRC = path.join(__dirname, "..", "scripts", "always-on.js");
const { plist, startupCmd, stableNode, needsRestart, pickPort, portFree } = require(SRC);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(100); }
  throw new Error("timed out: " + what);
}
const freePort = () => new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });

(async () => {
  const p = plist({ node: "/n", script: "/a & b/<x>.js", args: ["--keep-awake"], envPath: "/bin", log: "/l" });
  assert(p.includes("<string>/a &amp; b/&lt;x&gt;.js</string>") && p.includes("<string>--keep-awake</string>"));
  assert(/SuccessfulExit<\/key><false\/>/.test(p));
  assert(startupCmd({ node: "C:\\Program Files\\n.exe", script: "C:\\50%\\a.js", args: [] }).includes('"C:\\Program Files\\n.exe" "C:\\50%%\\a.js" start\r\n'));
  assert.strictEqual(needsRestart(["public/index.html", "data/fabric/latest.json", "docs/a.md"]), false);
  assert.strictEqual(needsRestart(["public/index.html", "server.js"]), true);
  assert.strictEqual(needsRestart(["data/news.json"]), true);
  assert.strictEqual(fs.realpathSync(stableNode()), fs.realpathSync(process.execPath));
  assert.strictEqual(stableNode("/nowhere/node", ""), "/nowhere/node");

  // a port another program holds is passed over, whichever local address it holds it on
  for (const host of ["127.0.0.1", "0.0.0.0", "::1"]) {
    const other = http.createServer(), up1 = await new Promise((ok) => { other.on("error", () => ok(false)); other.listen(0, host, () => ok(true)); });
    if (!up1) { assert.strictEqual(host, "::1"); continue; }   // no IPv6 on this machine
    const held = other.address().port;
    assert.strictEqual(await portFree(held), false, host);
    assert((await pickPort(held)) > held, host);
    await new Promise((r) => other.close(r));
    assert.strictEqual(await portFree(held), true, host);
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "always-on-"));
  const up = path.join(tmp, "up"), co = path.join(tmp, "my copy");
  const g = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, stdio: "pipe" }).toString().trim();
  const server = (v) => `require("http").createServer((q,r)=>{ if(q.url==="/crash") process.exit(3); r.end("${v}"); }).listen(process.env.PORT,"127.0.0.1");`;
  fs.mkdirSync(path.join(up, "scripts"), { recursive: true }); fs.mkdirSync(path.join(up, "public"));
  fs.copyFileSync(SRC, path.join(up, "scripts", "always-on.js"));
  fs.writeFileSync(path.join(up, ".gitignore"), ".cache/\n"); fs.writeFileSync(path.join(up, "server.js"), server("v1")); fs.writeFileSync(path.join(up, "public", "p"), "1");
  g(up, "init", "-q", "-b", "main"); g(up, "add", "."); g(up, "commit", "-qm", "1");
  g(tmp, "clone", "-q", up, co);
  const PORT = await freePort(), CTL = await freePort();
  const env = { ...process.env, ALWAYS_ON_PORT: String(CTL), ALWAYS_ON_UPDATE_MS: "500" };
  const get = (u = "/") => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.text(), () => null);
  const ctl = (method, route, headers = { "x-nfl-universe": "1" }) => fetch(`http://127.0.0.1:${CTL}${route}`, { method, headers }).then(async (r) => ({ code: r.status, body: await r.json() }), () => null);
  const script = path.join(co, "scripts", "always-on.js");
  const sup = spawn(process.execPath, [script, "run", "--quiet", "--port=" + PORT], { env, stdio: "ignore" });
  const done = new Promise((r) => sup.on("exit", r));
  try {
    await until("server up", async () => (await get()) === "v1");
    // a second copy leaves quietly; a web page cannot stop it
    assert.strictEqual(spawnSync(process.execPath, [script, "run", "--quiet"], { env }).status, 0);
    assert.strictEqual((await ctl("POST", "/stop", {})).code, 403);
    // restarts after a crash
    await get("/crash");
    await until("restart after crash", async () => (await get()) === "v1");
    // a page-only update is pulled without a restart
    const pid = (await ctl("GET", "/status")).body.serverPid;
    fs.writeFileSync(path.join(up, "public", "p"), "2"); g(up, "commit", "-qam", "2");
    await until("page pulled", () => fs.readFileSync(path.join(co, "public", "p"), "utf8") === "2");
    await sleep(700);
    assert.strictEqual((await ctl("GET", "/status")).body.serverPid, pid);
    // a server update restarts it
    fs.writeFileSync(path.join(up, "server.js"), server("v2")); g(up, "commit", "-qam", "3");
    await until("new version", async () => (await get()) === "v2");
    // local edits are never overwritten
    fs.writeFileSync(path.join(co, "public", "p"), "mine");
    await until("edits noticed", async () => /local edits/.test(((await ctl("GET", "/status")).body.lastUpdate || {}).result));
    const head = g(co, "rev-parse", "HEAD");
    fs.writeFileSync(path.join(up, "public", "p"), "3"); g(up, "commit", "-qam", "4");
    await sleep(1500);
    assert.strictEqual(g(co, "rev-parse", "HEAD"), head);
    assert.strictEqual(fs.readFileSync(path.join(co, "public", "p"), "utf8"), "mine");
    // stop ends both
    await ctl("POST", "/stop");
    assert.strictEqual(await done, 0);
    assert.strictEqual(await get(), null);
  } finally { sup.kill(); await sleep(200); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log("always-on: all checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
