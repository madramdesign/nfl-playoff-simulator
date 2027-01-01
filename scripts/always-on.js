#!/usr/bin/env node
// Keeps NFL Universe running on this computer (Mac or Windows): starts at sign-in, restarts after a crash, and follows
// GitHub's main. No packages, no administrator rights (docs/DECISIONS.md DEC-044).
//   node scripts/always-on.js install [--keep-awake] [--port=3001]   start now and at every sign-in
//   node scripts/always-on.js status | uninstall
// Without --port it takes 3000, or the next free port when another program has that one.
// --keep-awake also asks the hosted copy for its health every 10 minutes, so Render's free plan does not put it to sleep.
// The server keeps its default of listening on this computer only: it reads ESPN, which is for local use (DEC-006).
const fs = require("fs");
const http = require("http");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn, execFile, execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const SELF = path.join(ROOT, "scripts", "always-on.js");
const LOG = path.join(ROOT, ".cache", "always-on.log");
const LABEL = "com.nfl-universe.server";
const HOSTED = "https://nfl-universe.onrender.com/api/health";
const DEFAULT_PORT = Number(process.env.PORT || 3000);
const CONTROL_PORT = Number(process.env.ALWAYS_ON_PORT || 39417);
const UPDATE_MS = Number(process.env.ALWAYS_ON_UPDATE_MS || 30 * 60000);
const AWAKE_MS = 10 * 60000;   // Render sleeps after 15 minutes without a request

const plistFile = () => path.join(os.homedir(), "Library", "LaunchAgents", LABEL + ".plist");
const startupFile = () => path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "nfl-universe.cmd");
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function plist({ node, script, args, envPath, log }) {
  const list = [node, script, "run", ...args].map((a) => `    <string>${xml(a)}</string>`).join("\n");
  // KeepAlive only after a failure, so "uninstall" and a second copy (both exit 0) stay stopped
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${list}
  </array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(envPath)}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict>
</plist>
`;
}

function startupCmd({ node, script, args }) {
  const q = (s) => '"' + String(s).replace(/%/g, "%%") + '"';
  return ["@echo off", "chcp 65001 >nul", [q(node), q(script), "start", ...args].join(" "), ""].join("\r\n");
}

// The node to start at sign-in. Homebrew's real path names a version and disappears at the next upgrade, so prefer the
// link on PATH that leads to it.
function stableNode(exec = process.execPath, envPath = process.env.PATH || "") {
  const name = path.basename(exec);
  for (const dir of envPath.split(path.delimiter).filter(Boolean)) {
    const p = path.join(dir, name);
    try { if (fs.realpathSync(p) === fs.realpathSync(exec)) return p; } catch (_) {}
  }
  return exec;
}

// The page is read from disk on every request; only these can change without a restart.
const NO_RESTART = /^(public|docs|test|data\/(fabric|fantasypros|snapshots)|\.github|\.claude)\//;
const needsRestart = (files) => files.some((f) => !NO_RESTART.test(f));

const portArg = (args) => { const a = args.find((x) => /^--port=\d+$/.test(x)); return a ? Number(a.slice(7)) : null; };
// Free means nothing answers on either address "localhost" can mean, and this computer lets us listen there. Listening
// alone is not proof: macOS allows it beside a program that holds the same port on all addresses.
const taken = (port, host) => new Promise((resolve) => {
  const s = net.connect({ port, host }), end = (v) => { s.destroy(); resolve(v); };
  s.setTimeout(1000, () => end(true)); s.on("connect", () => end(true)); s.on("error", () => end(false));
});
const canListen = (port) => new Promise((resolve) => {
  const s = net.createServer(); s.on("error", () => resolve(false)); s.listen(port, "127.0.0.1", () => s.close(() => resolve(true)));
});
const portFree = async (port) => !(await taken(port, "127.0.0.1")) && !(await taken(port, "::1")) && canListen(port);
async function pickPort(from, tries = 50) {
  for (let p = from; p < from + tries && p < 65536; p++) if (await portFree(p)) return p;
  throw new Error(`no free port found from ${from} on; choose one with --port=NUMBER`);
}

let quiet = false;
function log(msg) {
  const line = new Date().toISOString() + " " + msg + "\n";
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1e6) fs.renameSync(LOG, LOG + ".old");
    fs.appendFileSync(LOG, line);
  } catch (_) {}
  if (!quiet) process.stdout.write(line);
}

const git = (...args) => new Promise((resolve, reject) => {
  execFile("git", args, { cwd: ROOT, timeout: 120000, windowsHide: true, maxBuffer: 1 << 24, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } },
    (err, out, stderr) => (err ? reject(new Error((stderr || err.message).trim())) : resolve(out.trim())));
});

// Fast-forward to GitHub's main. Leaves a checkout on another branch, or with edits, exactly as it is.
async function update() {
  if ((await git("rev-parse", "--abbrev-ref", "HEAD")) !== "main") return { skipped: "not on main" };
  if (await git("status", "--porcelain", "--untracked-files=no")) return { skipped: "there are local edits" };
  await git("fetch", "--quiet", "origin", "main");
  const files = (await git("diff", "--name-only", "HEAD...FETCH_HEAD")).split("\n").filter(Boolean);
  if (!files.length) return { files };
  await git("merge", "--ff-only", "--quiet", "FETCH_HEAD");
  return { files };
}

// The control address doubles as the lock: only one copy can hold it. Web pages cannot send the header without
// permission this server never gives, and the host check stops a rebound DNS name.
function control(method, route) {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: CONTROL_PORT, path: route, method, headers: { "x-nfl-universe": "1" }, timeout: 3000 }, (res) => {
      let body = ""; res.on("data", (d) => (body += d)); res.on("end", () => { try { resolve(res.statusCode === 200 ? JSON.parse(body) : null); } catch (_) { resolve(null); } });
    });
    req.on("timeout", () => req.destroy()); req.on("error", () => resolve(null)); req.end();
  });
}

function run(args) {
  const keepAwake = args.includes("--keep-awake"), port = portArg(args) || DEFAULT_PORT;
  const state = { app: "nfl-universe", pid: process.pid, serverPid: null, port, startedAt: new Date().toISOString(), restarts: 0, lastUpdate: null, keepAwake };
  let child = null, stopping = false, failures = 0;

  const start = () => {
    if (stopping) return;
    const began = Date.now();
    child = spawn(process.execPath, [path.join(ROOT, "server.js")], { cwd: ROOT, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PORT: String(port) } });
    const me = child;
    state.serverPid = me.pid || null;
    me.stdout.on("data", (d) => log("server: " + String(d).trim()));
    me.stderr.on("data", (d) => log("server: " + String(d).trim()));
    me.on("error", (e) => log("could not start the server: " + e.message));
    me.on("close", (code) => {
      state.serverPid = null;
      if (stopping) return;
      failures = me.planned || Date.now() - began > 60000 ? 0 : failures + 1;
      const wait = me.planned ? 0 : Math.min(60000, 1000 * 2 ** Math.min(failures, 6));
      state.restarts++;
      log(me.planned ? "restarting on the new version" : `the server stopped (code ${code}); starting it again in ${wait / 1000} s`);
      setTimeout(start, wait);
    });
  };
  const stop = () => {
    if (stopping) return;
    stopping = true; log("stopping");
    const end = () => process.exit(0);
    if (!child || child.exitCode !== null || child.signalCode) return setTimeout(end, 100);
    child.once("close", end); child.kill(); setTimeout(end, 5000);
  };
  const refresh = async () => {
    try {
      const r = await update();
      state.lastUpdate = { at: new Date().toISOString(), result: r.skipped ? "not updated: " + r.skipped : r.files.length ? "updated" : "already current" };
      if (r.files && r.files.length) {
        log(`updated from GitHub (${r.files.length} files)`);
        if (needsRestart(r.files) && child) { child.planned = true; child.kill(); }
      }
    } catch (e) { state.lastUpdate = { at: new Date().toISOString(), result: "failed: " + e.message.split("\n")[0] }; log("update failed: " + e.message); }
    setTimeout(refresh, UPDATE_MS);
  };
  const ping = () => fetch(HOSTED, { signal: AbortSignal.timeout(90000) }).then((r) => r.arrayBuffer()).catch((e) => log("hosted copy: " + e.message));

  const ctl = http.createServer((req, res) => {
    const ok = req.headers["x-nfl-universe"] === "1" && req.headers.host === "127.0.0.1:" + CONTROL_PORT;
    const reply = (code, obj) => { res.writeHead(code, { "content-type": "application/json", connection: "close" }); res.end(JSON.stringify(obj)); };
    if (!ok) return reply(403, {});
    if (req.method === "GET" && req.url === "/status") return reply(200, state);
    if (req.method === "POST" && req.url === "/stop") { reply(200, { stopping: true }); return stop(); }
    reply(404, {});
  });
  ctl.on("error", (e) => {
    if (e.code === "EADDRINUSE") { log("already running"); process.exit(0); }
    log("control address: " + e.message); process.exit(1);
  });
  ctl.listen(CONTROL_PORT, "127.0.0.1", () => {
    log("always-on started");
    start(); refresh();
    if (keepAwake) { ping(); setInterval(ping, AWAKE_MS); }
  });
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const answers = (port) => fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
const launchctl = (...a) => execFileSync("launchctl", a, { stdio: "pipe" });

async function stopRunning() {
  if (!(await control("POST", "/stop"))) return false;
  for (let i = 0; i < 40 && (await control("GET", "/status")); i++) await sleep(200);
  return true;
}
function background(args) {
  spawn(process.execPath, [SELF, "run", "--quiet", ...args], { cwd: ROOT, detached: true, windowsHide: true, stdio: "ignore" }).unref();
}

async function install(args) {
  const node = stableNode();
  if (process.platform === "darwin") {
    const home = os.homedir();
    if (["Desktop", "Documents", "Downloads"].some((d) => ROOT.startsWith(path.join(home, d) + path.sep)))
      throw new Error("macOS does not let background programs read Desktop, Documents or Downloads. Keep the project in " + path.join(home, "nfl-universe") + " and run this again there.");
  } else if (process.platform !== "win32") throw new Error("install supports Mac and Windows; on Linux run: node scripts/always-on.js run");
  const before = await control("GET", "/status"), asked = portArg(args);
  await stopRunning();
  if (asked && !(await portFree(asked))) throw new Error(`another program is using port ${asked}. Choose a different one, or leave --port out to have one chosen.`);
  const want = asked || (before && before.port) || DEFAULT_PORT, port = asked || await pickPort(want);
  if (port !== want) console.log(`Another program is using port ${want}, so NFL Universe will use ${port}.`);
  args = args.filter((a) => !a.startsWith("--port=")).concat("--port=" + port);
  if (process.platform === "darwin") {
    const file = plistFile(), domain = "gui/" + process.getuid();
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.writeFileSync(file, plist({ node, script: SELF, args: ["--quiet", ...args], envPath: process.env.PATH || "/usr/bin:/bin", log: LOG }));
    try { launchctl("bootout", domain + "/" + LABEL); await sleep(1000); } catch (_) { /* was not installed */ }
    launchctl("bootstrap", domain, file);
  } else {
    fs.mkdirSync(path.dirname(startupFile()), { recursive: true });
    fs.writeFileSync(startupFile(), startupCmd({ node, script: SELF, args }));
    background(args);
  }
  for (let i = 0; i < 40; i++) {
    if ((await control("GET", "/status")) && (await answers(port))) return console.log(`NFL Universe is running at http://localhost:${port} and will start whenever you sign in to this computer.`);
    await sleep(500);
  }
  throw new Error("installed, but the server did not answer within 20 seconds. See " + LOG);
}

async function uninstall() {
  await stopRunning();
  if (process.platform === "darwin") {
    try { launchctl("bootout", "gui/" + process.getuid() + "/" + LABEL); } catch (_) { /* was not loaded */ }
    fs.rmSync(plistFile(), { force: true });
  } else if (process.platform === "win32") fs.rmSync(startupFile(), { force: true });
  console.log("Stopped, and it will no longer start at sign-in. The project folder is untouched.");
}

async function status() {
  const s = await control("GET", "/status");
  if (!s) { console.log("Not running."); process.exitCode = 1; return; }
  const port = s.port || DEFAULT_PORT;
  console.log(`Running since ${s.startedAt}. http://localhost:${port} ${(await answers(port)) ? "answers" : "does NOT answer"}. Restarts: ${s.restarts}.`);
  console.log("Updates from GitHub: " + (s.lastUpdate ? `${s.lastUpdate.result} (${s.lastUpdate.at})` : "not checked yet"));
  console.log("Keeping the hosted copy awake: " + (s.keepAwake ? "yes" : "no") + "\nLog: " + LOG);
}

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  const known = (a) => a === "--keep-awake" || /^--port=\d+$/.test(a), args = rest.filter(known);
  quiet = rest.includes("--quiet");
  const bad = rest.find((a) => !known(a) && a !== "--quiet") || (portArg(args) !== null && !(portArg(args) > 0 && portArg(args) < 65536));
  const fn = !bad && { run: () => run(args), start: () => background(args), install: () => install(args), uninstall, status }[cmd];
  if (!fn) { console.error("usage: node scripts/always-on.js install [--keep-awake] [--port=3001] | status | uninstall"); process.exit(2); }
  Promise.resolve().then(fn).catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { plist, startupCmd, stableNode, needsRestart, pickPort, portFree };
