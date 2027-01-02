// The real page in a real browser (DEC-058): `npm run test:browser`. It builds the page from the code as it is now, with
// the data already in public/index.html, opens every view at desktop and phone width, and fails on any script error, an
// empty view, a simulator that does not answer a pick, or a page wider than the phone. Nothing outside this computer is
// reached. No packages: Chrome is driven over its own debugging socket, which needs Node 22 or newer.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), { spawn, execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nflu-browser-")), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p) && fs.statSync(p).isFile());

// Chrome's debugging protocol, the little that is needed
async function connect(url) {
  const ws = new WebSocket(url), waiting = new Map(), on = []; let n = 0;
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(new Error("no connection to Chrome")); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data), w = waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } else on.forEach((f) => f(d)); };
  return { send: (method, params = {}, sessionId) => new Promise((ok, bad) => { waiting.set(++n, [ok, bad]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); }), on: (f) => on.push(f), close: () => ws.close() };
}
async function launch() {
  const p = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--no-proxy-server", "--remote-debugging-port=0", "--user-data-dir=" + path.join(tmp, "profile"), "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, bad) => { let s = ""; const t = setTimeout(() => bad(new Error("Chrome did not start: " + s.slice(-300))), 20000); p.stderr.on("data", (d) => { s += d; const m = s.match(/DevTools listening on (ws:\S+)/); if (m) { clearTimeout(t); ok(m[1]); } }); p.on("exit", (c) => bad(new Error("Chrome stopped (" + c + "): " + s.slice(-300)))); });
  return { p, c: await connect(url) };
}
// Opens one page; returns {errors, run(expression), until(expression, what)}. errors: what a visitor's console would show
// as a fault in our code; a picture or video that cannot be reached here is not one.
async function open(c, url, [width, height] = [1500, 1000]) {
  const { targetId } = await c.send("Target.createTarget", { url: "about:blank" }), { sessionId } = await c.send("Target.attachToTarget", { targetId, flatten: true }), errors = [], S = (m, p) => c.send(m, p, sessionId);
  c.on((d) => {
    if (d.sessionId !== sessionId) return;
    if (d.method === "Runtime.exceptionThrown") { const e = d.params.exceptionDetails; errors.push((e.exception && e.exception.description) || e.text); }
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.description || a.value).join(" "));
  });
  await S("Runtime.enable"); await S("Page.enable"); await S("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 }); await S("Page.navigate", { url });
  const run = async (expression) => { const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(expression.slice(0, 80) + ": " + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text)); return r.result.value; };
  const until = async (expression, what, ms = 20000) => { for (const end = Date.now() + ms; ;) { let v; try { v = await run(expression); } catch (e) { v = null; } if (v) return v; if (Date.now() > end) throw new Error("never happened: " + what + (errors.length ? "; errors: " + errors.join(" | ").slice(0, 400) : "")); await sleep(100); } };
  return { errors, run, until, close: () => c.send("Target.closeTarget", { targetId }) };
}

async function main() {
  if (!CHROME || typeof WebSocket !== "function") { const why = CHROME ? "this Node has no WebSocket (22 or newer is needed)" : "no Chrome found (set CHROME_BIN)"; if (process.env.CI) throw new Error(why); console.log("SKIPPED, nothing was checked: " + why); return 0; }
  const file = path.join(tmp, "index.html"); execFileSync("python3", [path.join(root, "scripts", "build.py"), "--reuse", "--out", file], { stdio: ["ignore", "ignore", "inherit"] });
  const page = fs.readFileSync(file, "utf8"), payload = fs.readFileSync(path.join(root, "data/fabric/latest.json"), "utf8"), P = JSON.parse(payload);
  // the forecast accuracy card (DEC-060) with planted numbers: a usual one, and one where every forecast was 50-50
  const sc = (right, picked, range) => ({ n: 2, picked, right, range, brier: 0.2, logLoss: 0.6, home: 1, ahead: [9, 10, 12] }), base = { v: 1, since: "2026-11-24", through: "2026-12-31", files: 3, few: 100, left: { ties: 1, waiting: 0, other: 0 }, games: [["2026_14_PIT_BAL", "2026-12-13", 1, 0.5, "2026-12-01", 0.6], ["2026_14_KC_LV", "2026-12-13", 0, null, null, 0.3]] };
  const CARD = Object.assign({}, base, { own: sc(1, 2, [0.1, 0.9]), last: sc(2, 2, [0.3, 1]), same: { own: sc(1, 2, [0.1, 0.9]), books: sc(2, 2, [0.3, 1]) }, favorites: [{ lo: 0.8, hi: 1, n: 2, said: 0.85, won: 1 }] }), CARD50 = Object.assign({}, base, { own: sc(0, 0, null), last: sc(0, 0, null), same: null, favorites: [] });
  const planted = (more) => page.replace(/^var D=(\{.*\});$/m, (_, d) => { const x = JSON.parse(d); return "var D=" + JSON.stringify(Object.assign(x, more(x))).replace(/</g, "\\u003c") + ";"; }), withCard = (card) => planted(() => ({ accuracy: card }));
  // roster moves and saved chances (NU-032), planted because the built page may be older than they are
  const NU32 = (x) => ({ moves: { v: 1, season: 2026, since: "2026-09-02", through: "2026-12-31", codes: [["add", "Signed to the roster"], ["reserve", "Placed on injured reserve"]], skipped: 0, rows: Array.from({ length: 20 }, (_, i) => ["2026-12-" + (30 - i), x.teams.findIndex((t) => t.a === "NYG"), null, i % 2, "Player <b>" + i]) },
    card: { v: 1, teams: x.teams.map((t) => t.a), saved: ["2026-11-20", "2026-12-02"].map((date, k) => ({ date, week: 12 + k, po: x.teams.map((t, i) => i / 31), dv: x.teams.map((t, i) => i / 62), sb: x.teams.map(() => 0.03) })) } });
  // /live/: a server that answers; /static/: a copy with none; /broken/ and /late/: planted faults this test must see
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"), send = (type, t) => { r.writeHead(200, { "content-type": type }); r.end(t); };
    if (u.pathname === "/static/" || u.pathname === "/live/") return send("text/html; charset=utf-8", page);
    if (u.pathname === "/dead/") return send("text/html; charset=utf-8", page);
    if (u.pathname === "/acc/") return send("text/html; charset=utf-8", withCard(CARD));
    if (u.pathname === "/acc50/") return send("text/html; charset=utf-8", withCard(CARD50));
    if (u.pathname === "/nu32/") return send("text/html; charset=utf-8", planted(NU32));
    if (u.pathname === "/broken/") return send("text/html; charset=utf-8", page.replace("<script id=\"engine\">", "<script id=\"engine\">var x = ;"));
    if (u.pathname === "/late/") return send("text/html; charset=utf-8", page.replace("</body>", "<script>setTimeout(function () { null.x; }, 50);</script></body>"));
    // /troubled/: a server with one news source down
    if (u.pathname === "/troubled/") return send("text/html; charset=utf-8", page);
    if (u.pathname === "/troubled/api/universe") { const t = JSON.parse(payload); Object.assign(t.sources["rss-yahoo"], { status: "down", lastError: "planted" }); return send("application/json", JSON.stringify(t)); }
    if (u.pathname === "/live/api/universe") return send("application/json", payload);
    r.writeHead(404); r.end();
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const at = "http://127.0.0.1:" + srv.address().port;
  const { p, c } = await launch(); let bad = 0, n = 0;
  const shown = (id, min) => `(function(){var e=document.getElementById(${JSON.stringify(id)});return !!e&&!e.hidden&&e.getClientRects().length>0&&e.innerText.trim().length>=${min}})()`;
  const fits = "document.documentElement.scrollWidth<=innerWidth+1", game = ((P.games || [])[0] || {}).id, PHONE = [390, 844];
  const view = (q, id, min, more) => async (o) => { await o.until(shown(id, min), id + " is shown with text in it"); if (more) await more(o); };
  // After the regular season there is nothing left to pick week by week: the same cases then check the bracket's pages (DEC-063).
  const over = (o) => o.run("GAMES.length===0");
  const sim = async (o) => {
    if (await over(o)) return o.until("/%|Out|Won/.test(document.getElementById('tPo').textContent)&&document.getElementById('needCard').hidden&&document.querySelectorAll('#brOdds tr').length===14", "the bracket leads the simulator");
    await o.until("/%/.test(document.getElementById('tPo').textContent)", "the simulator gives a playoff chance");
    const before = await o.run("document.querySelectorAll('.seg [aria-pressed=true], .seg .on').length"); await o.run("document.getElementById('fav').click()");
    await o.until("/%/.test(document.getElementById('tPo').textContent)&&document.querySelectorAll('.seg [aria-pressed=true], .seg .on').length>0", "picking every favourite marks the games (" + before + " before)");
  };
  const cases = [
    ["command center, static copy", "/static/", null, view("", "uBody", 400)], ["command center, live server", "/live/", null, view("", "uBody", 400, (o) => o.until("(function(t){return t&&!/snapshot|unavailable|loading/i.test(t)})(document.getElementById('uStatus').textContent)", "the status stops saying snapshot"))],
    ["a team", "/static/?team=PIT", null, view("", "u-panel-teams", 200)], ["simulator", "/static/?view=sim", null, view("", "simView", 400, sim)],
    ["free agents", "/static/?view=pool", null, view("", "poolView", 200)], ["TV screen", "/static/?view=tv", null, view("", "tvView", 100)],
    ["system health", "/static/", null, view("", "uBody", 400, (o) => o.until("!!document.querySelector('#u-panel-health .u-hstatus')&&/attention/.test(document.querySelector('#u-panel-health .u-hstatus').textContent)", "the health list"))],
    ["command center, phone", "/static/", PHONE, view("", "uBody", 100, (o) => o.until(fits, "nothing is wider than the phone"))], ["simulator, phone", "/static/?view=sim", PHONE, view("", "simView", 400, (o) => o.until(fits, "nothing is wider than the phone"))],
    ["statistics", "/static/?view=stats", null, view("", "statsView", 400, (o) => o.until("document.querySelectorAll('#uStatBody .u-stat tbody tr').length===32&&document.querySelectorAll('#uStatBody .u-stat tfoot tr').length===1&&!/NaN|undefined/.test(document.getElementById('statsView').textContent)", "32 teams"))],
    ["statistics coverage, phone", "/static/?view=stats&stat=about", PHONE, view("", "statsView", 400, (o) => o.until(fits + "&&document.querySelectorAll('.u-statsec').length===5&&!/NaN|undefined/.test(document.getElementById('statsView').textContent)", "the coverage, no wider than the phone"))],
    ["player statistics, phone", "/static/?view=stats&stat=passing", PHONE, view("", "statsView", 200, (o) => o.until(fits + "&&document.querySelectorAll('#uStatBody .u-stat tbody tr').length>10", "the table, no wider than the phone"))],
    ["free agents, phone", "/static/?view=pool", PHONE, view("", "poolView", 200, (o) => o.until(fits, "nothing is wider than the phone"))],
  ];
  const acc = (o) => o.until("(function(){var c=document.getElementById('accCard');return !c.hidden&&document.querySelectorAll('#accGames tr').length===2&&!/NaN|undefined|null/.test(c.textContent)&&document.querySelectorAll('#perf tr').length>0})()", "the accuracy card is filled and the sections after it too").then(() => o.until(fits, "nothing is wider than the phone"));
  cases.push(["forecast accuracy, phone", "/acc/?view=sim", PHONE, view("", "simView", 400, acc)], ["forecast accuracy, every forecast 50-50", "/acc50/?view=sim", null, view("", "simView", 400, acc)]);
  // what a team needs (F02): every team and goal in the simulator without an error, and the same section in a team's panel
  const words = "(function(t){return t.length>20&&!/NaN|undefined|null|Infinity/.test(t)})", run = (o) => o.until("(function(){var s=document.getElementById('team'),t=document.querySelector('section.tiles');if(!window.__n)window.__n=1;if(window.__n>32)return !window.__bad;if(window.__w&&document.getElementById('title').textContent.indexOf(s.selectedOptions[0].textContent)<0)return false;if(!" + words + "(t.textContent)||!/%|Out|Won/.test(document.getElementById('tPo').textContent))window.__bad=1;window.__n++;if(window.__n<=32){window.__w=1;s.selectedIndex=window.__n-1;s.dispatchEvent(new Event('change'))}return false})()", "every team's place in the playoffs is given"),
    need = async (o) => (await over(o)) ? run(o).then(() => o.until(fits, "nothing is wider than the phone")) : o.until("(function(){var s=document.getElementById('team'),c=document.getElementById('needCard');if(!window.__n){window.__n=1;window.__bad='';}if(window.__n>32)return !window.__bad;" +
    "if(window.__w&&document.getElementById('needTitle').textContent.indexOf(s.selectedOptions[0].textContent)<0)return false;[0,1,2].forEach(function(k){document.getElementById('needGoals').children[k].click();if(!" + words + "(c.textContent)||!document.getElementById('needHead').textContent)window.__bad+=s.value+' '});" +
    "window.__n++;if(window.__n<=32){window.__w=1;s.selectedIndex=window.__n-1;s.dispatchEvent(new Event('change'))}return false})()", "every team's needs are worked out").then(() => o.until(fits, "nothing is wider than the phone"));
  cases.push(["what every team needs, phone", "/static/?view=sim", PHONE, view("", "simView", 400, need)], ["what a team needs, in its panel", "/static/?team=NYG", null, view("", "uDrawer", 100, async (o) => (await over(o)) ? o.until("(function(){var e=document.getElementById('u-run');return !!e&&" + words + "(e.textContent)})()", "the playoff run is filled in") : o.until("(function(){var e=document.getElementById('u-need');return !!e&&!/Working it out/.test(e.textContent)&&" + words + "(e.textContent)&&/simulated seasons/.test(e.textContent)})()", "the section is filled in"))]);
  cases.push(["playoff bracket, phone", "/static/?view=sim", PHONE, (o) => { const n = "document.querySelectorAll('#brGames button[aria-pressed=true]').length", all = "document.querySelectorAll('#brOdds tr').length"; return o.until("(function(){var b=document.getElementById('brFav');if(!b||" + all + "!==14)return false;if(!window.__b){window.__b=1;b.click()}return " + n + "===document.querySelectorAll('#brGames button:not([disabled])').length/2&&/champion/.test(document.getElementById('brCount').textContent)})()", "picking the favorites fills the bracket down to a champion")
    .then(() => o.until("(function(){if(!window.__c){window.__c=1;document.querySelector('#brGames button[aria-pressed=true]').click()}return !/champion/.test(document.getElementById('brCount').textContent)&&!/NaN|undefined|null/.test(document.getElementById('brCard').textContent)})()", "taking back a first-round pick takes back what hung on it")).then(() => o.until(fits, "nothing is wider than the phone")); }]);
  cases.push(["practice report, phone", "/static/?team=NYG", PHONE, view("", "uDrawer", 100, (o) => o.until("(function(){var e=document.getElementById('u-practice');if(!e)return false;var b=e.querySelectorAll('.u-seg button');if(b.length>1&&!window.__p){window.__p=1;b[0].click();return false}return e.querySelectorAll('tbody tr').length>0&&!/NaN|undefined|null|Invalid/.test(e.textContent)})()", "the practice report is filled, for another week too").then(() => o.until(fits, "nothing is wider than the phone")))]);
  cases.push(["a server that stopped answering is not called live", "/dead/", null, view("", "uBody", 400, (o) => o.until("/snapshot|unavailable/i.test(document.getElementById('uStatus').textContent)", "the status says snapshot"))]);
  // the panels' places (DEC-066): none may cover another, the news keeps room for a few headlines, and a large map names its teams
  const placed = (labels) => (o) => o.until("(function(){var b=Array.prototype.filter.call(document.querySelectorAll('#uZoneRight>.u-host'),function(e){return e.getClientRects().length>0}).map(function(e){return e.getBoundingClientRect()}),f=document.getElementById('uFeedHost').getBoundingClientRect();" +
    "return b.length>2&&f.height>=319&&b.every(function(p,i){return b.every(function(q,j){return j<=i||p.right<=q.left+1||q.right<=p.left+1||p.bottom<=q.top+1||q.bottom<=p.top+1})})&&document.querySelectorAll('.u-nodelab').length===" + labels + "&&!!document.querySelector('.u-lsw-helm path')})()", "panels apart, room for the news, " + labels + " team names on the map");
  cases.push(["panels on a wide screen", "/static/", [1708, 943], view("", "uBody", 400, placed(32))], ["panels on a laptop", "/static/", [1366, 768], view("", "uBody", 400, placed(0))]);
  const titles = (o) => o.until("(function(){var h=document.querySelector('#uFeedHost .u-phead');window.__t=Array.prototype.map.call(document.querySelectorAll('#uZoneRight .u-phead'),function(e){var q=e.querySelector('h2');return q.textContent+' '+q.scrollWidth+'/'+q.clientWidth+' ['+e.querySelector('.u-badge').textContent+']'}).join('; ');return /degraded/.test(h.textContent)&&Array.prototype.every.call(document.querySelectorAll('#uZoneRight .u-phead h2'),function(e){return e.scrollWidth<=e.clientWidth})})()", "a fault is shown and every panel's name still fits").catch(async (e) => { throw new Error(e.message + " " + await o.run("window.__t")); });
  cases.push(["panel names with a source down, wide screen", "/troubled/", [1708, 943], view("", "uBody", 400, titles)], ["panel names with a source down, laptop", "/troubled/", [1366, 768], view("", "uBody", 400, titles)]);
  // the full team page (DEC-071), picks in a link (DEC-069) and the report card (DEC-070)
  const clean = "!/NaN|undefined|\\bnull\\b/.test(document.getElementById('uTeamPage').textContent)", teamPage = (o) => o.until("document.querySelectorAll('#uTeamPage .u-sched tbody tr').length>=17&&document.querySelectorAll('#uTeamPage .u-mvlist li').length===12&&!document.querySelector('#uTeamPage .u-mvlist li b b')&&!!document.querySelector('#uTeamPage .u-tile, #uTeamPage #u-run')&&" + clean + "&&" + fits, "the schedule, twelve moves and the chances")
    .then(() => o.run("document.querySelector('[data-fk=mv-reserve]').click()")).then(() => o.until("document.querySelectorAll('#uTeamPage .u-mvlist li').length===10", "only the reserve-list moves"))
    .then(() => o.until("(function(){var s=document.getElementById('uTeamPick');if(!window.__t){window.__t=1;window.__bad=''}if(window.__t>32)return !window.__bad;if(window.__t>1&&(!(" + clean + ")||document.querySelector('#uTeamPage .u-error')))window.__bad+=s.value+' ';s.selectedIndex=window.__t-1;s.dispatchEvent(new Event('change'));window.__t++;return false})()", "every team's page is drawn"));
  cases.push(["full team page", "/nu32/?view=team&team=NYG", null, view("", "teamView", 400, teamPage)], ["full team page, phone", "/nu32/?view=team&team=NYG", PHONE, view("", "teamView", 400, teamPage)]);
  cases.push(["a team page with no list of moves says so", "/static/?view=team&team=DAL", null, view("", "teamView", 400, (o) => o.until("!!document.querySelector('#uTeamPage #u-moves')&&(!!D.moves||/could not be read/.test(document.querySelector('#uTeamPage #u-moves').textContent))", "it is not shown as no moves"))]);
  cases.push(["from the team panel to its page, and back without the panel", "/static/?team=NYG", null, view("", "uDrawer", 100, (o) => o.until("(function(){var b=document.querySelector('#uDrawer [data-fk=team-page]');if(b){b.click();return true}})()", "the button").then(() => o.until(shown("uTeamPage", 400) + "&&document.getElementById('uDrawer').hidden&&document.querySelectorAll('#u-prove').length<2", "the page, and no panel over it"))
    .then(() => o.run("document.querySelector('[data-view=universe]').click()")).then(() => o.until(shown("uBody", 400) + "&&document.getElementById('uDrawer').hidden", "the command center alone")))]);
  cases.push(["picks in a link, phone", "/static/?view=sim", PHONE, view("", "simView", 400, async (o) => {
    await o.until("(function(){var f=document.getElementById(GAMES.length?'fav':'brFav');if(!f)return false;f.click();return true})()", "the favourites are picked"); await sleep(300);
    const link = await o.run("packPicks({focus:0,mode:2,picks:GAMES.map(function(g,i){return i%2+1}),bracket:{}})"), mine = await o.run("localStorage.getItem('nfl-picks-2026')");
    await o.run("location.search='?view=sim&picks=" + link + "'"); await sleep(500);
    if (await o.until("document.readyState==='complete'&&typeof GAMES!=='undefined'?(GAMES.length?1:2):0", "the page again") === 2) return;
    await o.until(shown("shCard", 40) + "&&localStorage.getItem('nfl-picks-2026')===" + JSON.stringify(mine) + "&&" + fits, "shared picks are shown and mine are kept");
    await o.run("document.getElementById('shBack').click()"); await o.until("document.getElementById('shCard').hidden&&!/picks=/.test(location.search)&&localStorage.getItem('nfl-picks-2026')===" + JSON.stringify(mine), "back to my own picks"); })]);
  // Keep with a link that has only one kind of pick leaves the other kind alone; picks that no longer fit are not counted
  cases.push(["keeping a link with no bracket picks leaves my bracket", "/static/?view=sim", null, view("", "simView", 400, async (o) => {
    await o.until("(function(){var f=document.getElementById('brFav');if(!f)return false;f.click();return true})()", "a bracket of my own"); await sleep(300); const mine = await o.run("localStorage.getItem('nfl-bracket-2026')"), g = await o.run("GAMES.length");
    await o.run("location.search='?view=sim&picks='+packPicks({focus:1,mode:2,picks:GAMES.map(function(){return 1}),bracket:{}})"); await sleep(700); await o.until(shown("shCard", 40), "the shared picks"); await o.run("document.getElementById('shKeep').click()"); await sleep(700);
    await o.until("document.readyState==='complete'&&document.getElementById('shCard').hidden&&localStorage.getItem('nfl-bracket-2026')===" + JSON.stringify(mine) + (g ? "&&/1/.test(localStorage.getItem('nfl-picks-2026'))" : ""), "my bracket is as it was"); })]);
  cases.push(["bracket picks in a link, counted as they apply", "/static/?view=sim", null, view("", "simView", 400, async (o) => {
    await o.until("!!document.getElementById('brFav')", "the page"); const q = await o.run("(function(){var s=FIELD?FIELD.seeds:seedsToday(),b={},B=bracketOf(s,FIELD?postWinner:function(){return null}),n=0;B.forEach(function(g){if(g.hi!=null&&g.lo!=null&&g.w==null){b[pairKey(g.hi,g.lo)]=g.hi;n++}});b[pairKey(s[0][0],s[1][6])]=s[0][0];return {n:n,t:packPicks({focus:0,mode:2,picks:GAMES.map(function(){return 0}),bracket:b})}})()");
    await o.run("location.search='?view=sim&picks=" + q.t + "'"); await sleep(700); await o.until("/: " + q.n + " picks? (is|are) filled in/.test(document.getElementById('shText').textContent)&&/no longer meet/.test(document.getElementById('shText').textContent)", q.n + " picks counted, one left out"); })]);
  cases.push(["a game's panel does not come back after a team page", "/static/?game=" + game, null, async (o) => { await o.until(shown("uBody", 100), "the page"); await o.run("document.querySelector('[data-view=team]').click()"); await o.until(shown("uTeamPage", 400) + "&&!/game=/.test(location.search)", "the team page"); await o.run("document.querySelector('[data-view=universe]').click()"); await sleep(400); await o.until("document.getElementById('uDrawer').hidden", "no panel"); }]);
  cases.push(["no simulated chance is written as 0% or 100%", "/static/?view=team&team=KC", null, view("", "teamView", 400, (o) => o.until("(function(){var t=document.querySelector('#uTeamPage .u-table tr.is-me');if(!t||/\u2026/.test(t.textContent))return false;var s=t.closest('table').textContent+' '+Array.prototype.map.call(document.querySelectorAll('#uTeamPage .u-tile'),function(e){return e.textContent}).join(' ');return !/(^|[^0-9.])(0|100)%/.test(s)})()", "the division table and the tiles"))]);
  cases.push(["a damaged picks link", "/static/?view=sim&picks=1*NYG*2*<b>", null, view("", "simView", 400, (o) => o.until("/%|Out|Won/.test(document.getElementById('tPo').textContent)", "the simulator still works"))]);
  cases.push(["season report card, phone", "/nu32/?view=sim", PHONE, view("", "simView", 400, (o) => o.until("(function(){var c=document.getElementById('repCard');if(!c||c.hidden)return false;document.getElementById('repAll').open=true;return document.querySelectorAll('#repTeams tr').length>=32&&!/NaN|undefined|null/.test(c.textContent)})()&&" + fits, "all 32 teams"))]);
  if (game) cases.push(["a game", "/static/?game=" + game, null, view("", "uDrawer", 100)]);
  const one = async ([name, url, size, f]) => { const o = await open(c, at + url, size || undefined); try { await f(o); await sleep(400); if (o.errors.length) throw new Error("script errors: " + o.errors.join(" | ").slice(0, 600)); } finally { await o.close().catch(() => {}); } };
  const check = async (name, f) => { n++; const t = Date.now(); try { await f(); console.log("ok   " + name + " (" + (Date.now() - t) + " ms)"); } catch (e) { bad++; console.error("FAIL " + name + "\n     " + e.message); } };
  try {
    for (const x of cases) await check(x[0], () => one(x));
    // the test itself: a page with a broken script, and one that fails a moment later, must both be caught
    for (const k of ["broken", "late"]) await check("a planted fault is caught (" + k + ")", async () => { const o = await open(c, at + "/" + k + "/"); try { for (let i = 0; i < 50 && !o.errors.length; i++) await sleep(100); if (!o.errors.length) throw new Error("the fault was not seen"); } finally { await o.close().catch(() => {}); } });
  } finally { const gone = new Promise((r) => p.once("exit", r)); await c.send("Browser.close").catch(() => {}); await Promise.race([gone, sleep(5000)]); c.close(); p.kill(); srv.closeAllConnections && srv.closeAllConnections(); srv.close(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* Chrome may still be writing its profile; the folder is temporary */ } }
  console.log(bad ? bad + " of " + n + " browser checks failed" : "ok: " + n + " browser checks pass"); return bad ? 1 : 0;
}
main().then((code) => process.exit(code), (e) => { console.error("FAIL " + e.message); process.exit(1); });
