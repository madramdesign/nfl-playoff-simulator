// Pure logic of the command center (src/universe/*), loaded from the built page with no DOM. Run: node test/universe.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
const builtEngine = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
// The fixtures' matchups are checked against the engine's remaining games, so the season data is pinned to the build
// they were written against (test/fixtures/README.md). The code under test is still the current build's.
assert.ok(/^var D=.*$/m.test(builtEngine), "the engine script carries its data on one `var D=` line");
new Function(builtEngine + ";return simulate")();   // the current build's own data still loads
const pinnedData = fs.readFileSync(path.join(__dirname, "fixtures", "engine-data.js"), "utf8").trim();
const engine = builtEngine.replace(/^var D=.*$/m, () => pinnedData);
const universe = html.match(/<script id="universe">([\s\S]*?)<\/script>/)[1];
assert.ok(html.indexOf('<script id="engine">') < html.indexOf('<script id="universe">'), "the engine stays the first script");
assert.ok(!/document|window/.test(engine.replace(/^var D=.*$/m, "")), "the engine script does not touch the DOM");
const E = new Function(engine + "\n" + universe + "\n;return {GAMES, TM, simulate, setTweak, BW, BL, BT, RATE, RATE2, SHRINK, HFA, NFLU: globalThis.NFLU, D}")();
const U = E.NFLU;
assert.ok(U && !U.booted, "NFLU is exposed and does not boot without a DOM");
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "universe.sample.json"), "utf8"));
const pub = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "universe.public.json"), "utf8"));
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// ---- URL state ----
const allow = { teams: E.TM.map((t) => t.a), layers: U.LAYER_IDS };
const full = { view: "sim", mode: "intel", layers: ["teams", "news"], timeRange: "48h", team: "NYG", game: "2026_12_NYG_IND" };
eq(U.parseUrlState(U.serializeUrlState(full, {}), allow), full, "URL state round-trips");
const defaults = { view: "universe", mode: "geo", layers: U.DEFAULT_LAYERS, timeRange: U.DEFAULT_RANGE };
eq(U.serializeUrlState(Object.assign({}, defaults), defaults), "", "defaults leave the URL clean");
eq(U.parseUrlState(U.serializeUrlState({ layers: [] }, defaults), allow), { layers: [] }, "no layers round-trips as layers=none");
eq(U.parseUrlState("?view=evil&mode=3d&timeRange=2y&team=XXX&game=%3Cscript%3E&layers=bogus,%22x", allow), {}, "every bad value is dropped");
eq(U.parseUrlState("?layers=teams,bogus,teams&team=nyg", allow), { layers: ["teams"], team: "NYG" }, "valid parts kept, duplicates and unknown ids dropped, team upper-cased");
eq(U.parseUrlState("?layers=none", allow), { layers: [] }, "layers=none means none");
ok(U.serializeUrlState({ view: "sim" }, defaults, [["utm", "x"], ["view", "old"]]) === "?utm=x&view=sim", "foreign parameters are kept, ours replaced");
const st = U.initialState("?mode=div&timeRange=6h", { mode: "intel", timeRange: "30d", layers: ["teams", "bogus"] });
ok(st.mode === "div" && st.timeRange === "6h", "the URL wins over saved preferences");
eq(st.layers, ["teams", "helmets"], "saved layers are allowlisted too; a save from before the helmets layer existed gains it (on by default)");
eq(U.initialState("", { layers: ["teams"], layersKnown: U.LAYER_IDS }).layers, ["teams"], "a viewer who saved after the helmets layer existed, without it, keeps it off");
eq(U.initialState("", { layers: [], layersKnown: ["teams"] }).layers.sort(), U.DEFAULT_LAYERS.filter((id) => id !== "teams").sort(), "every default layer unknown at the save is switched on");

// ---- focus: league, conference, division, team ----
eq(U.FOCUS.confs.map((c) => c.id), ["AFC", "NFC"], "two conferences, AFC first");
ok(U.FOCUS.confs.every((c) => c.teams.length === 16 && c.divs.length === 4 && c.divs.every((d) => d.teams.length === 4)), "each conference has four divisions of four teams");
eq(U.FOCUS.confs[0].divs.map((d) => d.short), ["East", "North", "South", "West"], "divisions are listed East, North, South, West");
ok(U.FOCUS.ids.length === 2 + 8 + 32 && new Set(U.FOCUS.ids).size === 42, "42 distinct focus ids: conferences, divisions, teams");
ok(E.TM.every((t, i) => { const f = U.focusInfo(t.a); return f.level === "team" && f.team === i && f.conf === (t.c ? "NFC" : "AFC") && U.FOCUS.byId[f.div].label === t.dn && U.FOCUS.byId[f.div].teams.includes(i); }), "every team sits in the engine's own conference and division");
eq(U.focusInfo("NOPE").level, "league", "an unknown focus is the whole league");
eq(U.focusInfo("constructor").level, "league", "built-in property names are not scopes");
ok(U.focusSet(null) === null && Object.keys(U.focusSet("NFC")).length === 16 && Object.keys(U.focusSet("AFC-EAST")).length === 4 && Object.keys(U.focusSet("NYG")).length === 1, "the team set for each level");
const fNYG = E.TM.findIndex((t) => t.a === "NYG"), fBUF = E.TM.findIndex((t) => t.a === "BUF");
const fItems = [{ teams: [fNYG] }, { teams: [fBUF, fNYG] }, { teams: [fBUF] }, { teams: [] }, { team: fNYG, teams: [] }];
eq(U.focusEvents(fItems, U.focusSet("NYG")).length, 3, "items tagged with a team in focus are kept; untagged ones are left out");
eq(U.focusEvents(fItems, null).length, 5, "no focus keeps everything, untagged items included");
eq(U.focusGames([{ away: fBUF, home: fNYG }, { away: fBUF, home: fBUF }], U.focusSet("NFC-EAST")).length, 1, "a game is in focus when either side is");
eq(U.focusTeamList("NYG").slice().sort(), U.FOCUS.byId["NFC-EAST"].teams.slice().sort(), "one team in focus lists its whole division");
ok(U.focusTeamList(null).length === 32 && U.focusTeamList("AFC").length === 16, "the league and a conference list their own teams");
ok(U.focusPhrase(null) === "" && U.focusPhrase("AFC-EAST") === " for the AFC East" && U.focusPhrase("NYG") === " for the Giants", "empty-state wording names the focus");
const fAllow = { teams: E.TM.map((t) => t.a), layers: U.LAYER_IDS, focus: U.FOCUS.ids };
eq(U.parseUrlState("?focus=afc-east", fAllow), { focus: "AFC-EAST" }, "focus is read from the URL in any letter case");
eq(U.parseUrlState("?focus=AFC-CENTRAL", fAllow), {}, "a division that does not exist is dropped");
eq(U.parseUrlState("?focus=%3Cscript%3E", {}), {}, "a malformed focus is dropped even without a list");
eq(U.parseUrlState(U.serializeUrlState({ focus: "NFC", team: "NYG" }, {}), fAllow), { focus: "NFC", team: "NYG" }, "focus round-trips next to an open team");
eq(U.initialState("?focus=nyg", {}).focus, "NYG", "the page starts in the URL's focus");
eq(U.initialState("", {}).focus, null, "no focus by default");

// ---- time ranges ----
const now = Date.parse("2026-11-22T19:30:00Z"), H = 3600e3;
const at = (ms) => ({ ts: new Date(now - ms).toISOString() });
ok(U.filterByTime([at(6 * H)], "6h", now).length === 1, "an item exactly at the range edge is included");
ok(U.filterByTime([at(6 * H + 1)], "6h", now).length === 0, "one millisecond past the edge is excluded");
ok(U.filterByTime([at(-4 * 60e3)], "1h", now).length === 1 && U.filterByTime([at(-6 * 60e3)], "1h", now).length === 0, "up to five minutes of clock skew allowed, not more");
ok(U.filterByTime([at(31 * 60e3), { state: "in", ts: new Date(now - 3 * H).toISOString() }], "live", now).length === 1, "live keeps in-progress games and drops items older than 30 minutes");
ok(U.filterByTime([at(400 * 24 * H), { ts: "not a date" }], "season", now).length === 2, "season keeps everything");
ok(U.filterByTime([at(23 * H)], "bogus", now).length === 1, "an unknown range falls back to the default (7 days)");
ok(U.filterByTime([{ tsMs: now - H }], "1h", now).length === 1, "numeric times work");
eq(U.TIME_RANGES, ["live", "1h", "6h", "12h", "24h", "48h", "7d", "30d", "season"], "the shared range list");

// ---- layer registry ----
eq(U.validateLayerRegistry(U.LAYERS, U.DEFAULT_LAYERS), [], "layer registry is sound");
ok(new Set(U.LAYER_IDS).size === U.LAYER_IDS.length, "layer ids are unique");
ok(["teams", "divisions", "live", "upcoming", "final", "injuries", "transactions", "news", "breaking", "weather", "odds", "playoff", "superbowl", "momentum", "qb", "rivalries", "disagree"].every((id) => U.LAYER_IDS.includes(id)), "every required layer exists");
ok(U.validateLayerRegistry(U.LAYERS.concat([U.LAYERS[0]]), ["nope"]).length >= 2, "duplicates and missing defaults are caught");

// ---- model from the fixtures ----
// `live` is the sample as a real server would send it (no _fixture marker); `sample` itself is labelled fixture.
const live = JSON.parse(JSON.stringify(sample)); delete live._fixture;
const pubLive = JSON.parse(JSON.stringify(pub)); delete pubLive._fixture;
const M = U.buildModel(live), MF = U.buildModel(sample), P = U.buildModel(pub), M0 = U.buildModel(null);
const idx = (a) => E.TM.findIndex((t) => t.a === a);
ok(MF.fixture === true && M.fixture === false, "the fixture marker is carried into the model");
const bufGame = M.games.find((g) => g.key === "fx-1");
ok(bufGame && bufGame.gi >= 0 && E.GAMES[bufGame.gi][2] === idx("MIA") && E.GAMES[bufGame.gi][3] === idx("BUF"), "a feed game is matched to the engine's row by its matchup");
const wk = E.GAMES[bufGame.gi][1];
eq(M.games.length, E.GAMES.filter((g) => g[1] === wk).length, "the feed's games plus the rest of that week's engine games, each once");
eq(M.games.filter((g) => g.fromFeed).map((g) => g.key).sort(), sample.games.map((g) => g.id).sort(), "every feed game is present");
ok(M.games[0].key === "fx-1" && M.games[M.games.length - 1].key === "fx-2", "in-progress games sort first, finals last");
ok(M0.games.length === E.GAMES.filter((g) => g[1] === Math.min(...E.GAMES.map((x) => x[1]))).length && M0.games.every((g) => g.state === "pre" && !g.fromFeed), "with no feed, the engine's current week is shown");
const pageNews = (E.D.news || []).filter((n) => /^https:\/\//.test(n.url || "") && /^\d{4}-\d{2}-\d{2}$/.test(n.date || "") && !sample.events.some((e) => e.url === n.url));
eq(M.events.length, sample.events.length + pageNews.length, "feed events plus the curated page news, nothing dropped or invented");
ok(M.events.every((e, k, a) => k === 0 || a[k - 1].ts >= e.ts), "events are newest first");
eq(M.events.filter((e) => e.origin === "page").length, pageNews.length, "page news is marked as such");
ok(P.events.length > 0 && P.events.every((e) => !/^espn-(news|injuries|transactions|scoreboard)$/.test(e.source)), "the public fixture carries no local events");

// ---- data from outside cannot reach built-in properties or blank the model ----
const evil = JSON.parse(JSON.stringify(live));
evil.events.push({ id: "constructor", type: "news", ts: sample.generatedAt, seenAt: sample.generatedAt, teams: ["constructor", "NYG", "__proto__"], players: [null, { name: "A" }],
  title: "x", source: "rss-yahoo", publisher: "P", importance: 10, confidence: 0.5, sourceCount: 1, sources: [null, { publisher: "P", url: "javascript:alert(1)" }, 7] });
evil.injuries.constructor = { burden: 9, players: [] };
evil.games.push(Object.assign({}, sample.games[0], { id: "toString", away: "constructor", home: "BUF" }));
const ME = U.buildModel(evil), bad = ME.events.find((e) => e.id === "constructor");
ok(bad && bad.teams.length === 1 && bad.teams[0] === idx("NYG"), "unknown team keys like 'constructor' are dropped, real ones kept");
ok(bad.sources.length === 1 && bad.sources[0].url === null && bad.players.length === 1, "non-object sources and players are dropped; a javascript: link is not kept");
ok(U.TIDX.constructor === undefined && ME.gameByKey.constructor === undefined && ME.gameByKey.toString === undefined, "lookups have no built-in keys");
eq(Object.keys(ME.injuries).map(Number).sort((a, b) => a - b), Object.keys(sample.injuries).map(idx).sort((a, b) => a - b), "only real teams' injuries are kept");
eq(ME.games.length, M.games.length, "a game with an unknown team is ignored");

// ---- the page refuses non-web links and string handlers ----
const fake = () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k) { this.attrs["listener:" + k] = true; }, style: { setProperty() {} } });
const f1 = fake(); U.setAttrs(f1, { href: "javascript:alert(1)", src: "data:text/html,x", onclick: "alert(1)", onmouseover: "x", formaction: undefined });
eq(Object.keys(f1.attrs), [], "javascript: and data: addresses and string event handlers are refused");
const f2 = fake(); U.setAttrs(f2, { href: "https://example.com/a", "aria-label": "x", onclick: function () {} });
ok(f2.attrs.href === "https://example.com/a" && f2.attrs["aria-label"] === "x" && f2.attrs["listener:click"], "web links, plain attributes and real handlers are kept");

// ---- freshness and the status pill ----
const meta = (o) => Object.assign({ payload: live, origin: "live", fetchedAt: now, fails: 0 }, o);
ok(U.freshness(["open-meteo"], meta(), now).label === "Checked 25m ago", "a healthy live source says when it was last checked");
eq(U.freshness(["rss-espn"], meta(), now).state, "stale", "a stale source reads STALE");
eq(U.freshness(["espn-transactions"], meta(), now).label, "UNAVAILABLE", "a down source reads UNAVAILABLE");
eq(U.freshness(["open-meteo"], meta({ fails: 2 }), now).state, "stale", "after a failed poll, live data is marked stale");
{
  const withOff = JSON.parse(JSON.stringify(live));
  withOff.sources["odds-api"] = Object.assign({}, withOff.sources["open-meteo"], { id: "odds-api", label: "The Odds API", status: "disabled", lastOk: null, ageSec: null, note: "Off: set ODDS_API_KEY on the server to switch it on" });
  const off = U.freshness(["open-meteo", "odds-api"], meta({ payload: withOff }), now);
  ok(off.label === "Checked 25m ago" && !off.degraded, "a source switched off on purpose is not counted as degraded");
  const st = U.freshness(["open-meteo", "rss-espn", "odds-api"], meta({ payload: withOff }), now);
  ok(st.short === "25m · 1 degraded" && off.short === null, "a panel's badge is shortened only to make room for a fault");
  ok(st.label === "Checked 25m ago · 1 degraded" && st.degraded === 1, "a stale source still is, beside one switched off");
  withOff.sources["odds-api"].status = "pending";
  const ld = U.freshness(["open-meteo", "rss-espn", "odds-api"], meta({ payload: withOff }), now);
  ok(ld.label === "Checked 25m ago · 1 degraded · 1 loading" && ld.degraded === 1 && ld.loading === 1, "a source still loading after a start is counted as loading, not degraded");
}
eq(U.freshness(["open-meteo"], meta({ payload: pubLive, origin: "snapshot" }), now + 9 * H).label, "SNAPSHOT · 9h old", "a snapshot shows its age");
eq(U.freshness(["open-meteo"], { payload: null, origin: "none" }, now).label, "UNAVAILABLE", "no payload at all reads UNAVAILABLE");
eq(U.freshness([], meta(), now).state, "model", "model-only panels say so");
eq(U.freshness(["espn-scoreboard"], meta({ payload: pubLive, origin: "snapshot" }), now).label, "UNAVAILABLE", "local sources are absent from a public snapshot");
const pill = (o) => U.pillState(meta(o), now);
eq(pill().state, "live", "pill: a healthy live payload is the live state");
ok(pill().label === "Checked 15s ago · 2 degraded", "pill: age of the freshest source and the count of unhealthy ones");
const allStale = JSON.parse(JSON.stringify(live));
Object.values(allStale.sources).forEach((s) => { s.status = "stale"; s.ageSec = 3 * 3600; });
Object.assign(allStale.sources["espn-scoreboard"], { status: "down", breaker: "open" });
eq(pill({ payload: allStale }).state, "stale", "pill: every source stale or down reads STALE, never LIVE");
const allDown = JSON.parse(JSON.stringify(live)); Object.values(allDown.sources).forEach((s) => { s.status = "down"; s.ageSec = null; });
eq(pill({ payload: allDown }).state, "unavailable", "pill: every source down reads UNAVAILABLE");
eq(pill({ fails: 1 }).state, "stale", "pill: a failed poll reads STALE");
ok(pill({ payload: sample }).state === "fixture" && !/LIVE/.test(pill({ payload: sample }).label), "pill: a fixture payload reads FIXTURE, never LIVE");
eq(pill({ payload: pubLive, origin: "snapshot" }).state, "snapshot", "pill: an embedded snapshot reads SNAPSHOT");
eq(U.pillState({ payload: null, origin: "none" }, now).state, "unavailable", "pill: nothing loaded reads UNAVAILABLE");
ok(U.statusSentence(meta(), now).startsWith("live feed connected; 2 sources"), "status sentence: connected, with the degraded count");
ok(U.statusSentence(meta({ payload: allStale }), now).startsWith("server answering, but every source is stale"), "status sentence agrees with a stale pill");
ok(U.statusSentence(meta({ fails: 2, fetchedAt: now - 5 * 60e3 }), now).startsWith("live feed not answering; last data received 5m ago"), "status sentence after failed polls");
ok(/^fixture data/.test(U.statusSentence(meta({ payload: sample }), now)), "status sentence names fixture data");

// ---- what the simulation is told ----
const liveMeta = { origin: "live", fetchedAt: now, fails: 0 };
const fin = U.feedInputs(M, liveMeta, now), chiGame = M.games.find((g) => g.key === "fx-2");
ok(chiGame.gi >= 0 && fin.picks[chiGame.gi] === 2, "a final the home team won (CHI 27, NO 13) becomes a home pick");
eq(fin.picks.filter((p) => p).length, 1, "only the one decisive final is picked");
const flip = JSON.parse(JSON.stringify(live)), fg = flip.games.find((g) => g.id === "fx-2");
fg.awayScore = 30; fg.homeScore = 10;
eq(U.feedInputs(U.buildModel(flip), liveMeta, now).picks[chiGame.gi], 1, "a final the away team won becomes an away pick");
fg.awayScore = fg.homeScore = 20;
const tie = U.feedInputs(U.buildModel(flip), liveMeta, now);
ok(tie.picks[chiGame.gi] === 0 && tie.ties === 1 && tie.finals === 0, "a tied final is left to the simulation and counted as a tie");
ok(fin.lives === 1 && fin.feedLive === 1 && fin.liveP[bufGame.gi] === 0.78, "a live game with an ok, recent source uses the feed's in-game chance");
ok(U.feedInputs(M, { origin: "snapshot", fetchedAt: null, fails: 0 }, now).liveP === null, "a snapshot's in-progress game is not fed to the simulation as live");
ok(U.feedInputs(M, Object.assign({}, liveMeta, { fails: 1 }), now).liveP === null, "nor after a failed poll");
ok(U.feedInputs(M, liveMeta, now + 10 * 60e3).liveP === null, "nor when the scoreboard data is more than three minutes old");
const sbStale = JSON.parse(JSON.stringify(live)); sbStale.sources["espn-scoreboard"].status = "stale";
const fst = U.feedInputs(U.buildModel(sbStale), liveMeta, now);
ok(fst.liveP === null && fst.staleLive === 1, "nor when the game's source is not ok; it is counted as out of date instead");
ok(U.gameIsLive(bufGame, M, liveMeta, now) && !U.gameIsLive(bufGame, U.buildModel(sbStale), liveMeta, now) && !U.gameIsLive(bufGame, M, { origin: "snapshot" }, now), "the interface's live test follows the same rule");
const noWp = JSON.parse(JSON.stringify(live)); noWp.games.find((g) => g.id === "fx-1").winProb = null;
const Mn = U.buildModel(noWp), p0 = U.feedInputs(Mn, liveMeta, now).liveP[bufGame.gi];
const tw = []; tw[idx("BUF")] = 7; E.setTweak(tw);
const p1 = U.feedInputs(Mn, liveMeta, now).liveP[bufGame.gi]; E.setTweak([]);
ok(p0 > 0.5 && p0 < 1 && Math.abs(p0 - p1) < 1e-12, "with no feed chance, this page's in-game model is used, never with the simulator's what-if");
// a live score with no game clock (The Odds API on the hosted server, DEC-027): shown, never given a made-up time
{
  const nc = JSON.parse(JSON.stringify(live)), g1 = nc.games.find((g) => g.id === "fx-1"), gen = Date.parse(nc.generatedAt);
  nc.sources["odds-scores"] = Object.assign({}, nc.sources["espn-scoreboard"], { id: "odds-scores", label: "The Odds API live scores (no game clock)", scope: "public" });
  Object.assign(g1, { source: "odds-scores", winProb: null, situation: null, period: null, clock: null, clockKnown: false, checkedAt: new Date(gen - 20e3).toISOString(), scoreAt: new Date(gen - 40e3).toISOString() });
  const Mc = U.buildModel(nc), cg = Mc.games.find((g) => g.id === "fx-1"), inp = U.feedInputs(Mc, liveMeta, now);
  ok(cg.clockKnown === false && cg.period === null && cg.checkedAt === g1.checkedAt && cg.scoreAt === g1.scoreAt, "the game keeps clockKnown, a null period, checkedAt and scoreAt");
  ok(bufGame.clockKnown === true && bufGame.checkedAt === null, "an ESPN game's clock is known");
  ok(U.gameIsLive(cg, Mc, liveMeta, now), "it is live: recent, from an ok source");
  ok(inp.noClock === 1 && inp.lives === 0 && inp.liveP === null && inp.picks[chiGame.gi] === 2, "no in-game chance is made, so the simulation keeps the pregame chance; finals still count");
  ok(Math.abs(U.gameHomeProb(cg, true) - U.modeProb(cg.gi)) < 1e-12, "the card shows the pregame chance");
  ok(/before kickoff; the live score comes without a game clock, so no in-game chance is made$/.test(U.gameProbSource(cg, true)), "and says why: " + U.gameProbSource(cg, true));
  ok(/^(Live|In progress)/.test(U.gameStateLabel(cg)) && !/Q[\d?]/.test(U.gameStateLabel(cg)), "the card never shows a made-up quarter");
  ok(/^In progress · not live/.test(U.gameStateLabel(cg)), "with no live data on this page (no store here), it reads In progress with why, not Live");
  ok(/^Score from The Odds API, last checked .*no quarter or game clock/.test(U.noClockTitle(cg)), "its tag says where the score came from, when, and what is missing");
  ok(/1 live game simulated from the pregame chance: the live score comes without a game clock/.test(U.simSummary({ mode: 2, noClock: 1 }, 2)), "the simulation note says so");
  const old = JSON.parse(JSON.stringify(nc)); old.games.find((g) => g.id === "fx-1").checkedAt = new Date(gen - 10 * 60e3).toISOString();
  const Mo = U.buildModel(old), og = Mo.games.find((g) => g.id === "fx-1");
  ok(!U.gameIsLive(og, Mo, liveMeta, now) && U.feedInputs(Mo, liveMeta, now).staleLive === 1, "a game its source stopped listing 10 minutes ago is out of date, however fresh the source");
  ok(U.gameDataAge(og, Mo, liveMeta, now) >= 600, "and its age says so");
}
// ---- live scores switched off: a game past kickoff says why it has no score ----
{
  const offNote = "Off: needs ODDS_API_KEY and LIVE_SCORES=odds-api on the hosted server";
  const src = (o) => ({ v: 1, generatedAt: new Date().toISOString(), games: [], events: [], sources: o });
  eq(U.liveScoresOff({ payload: null, origin: "none" }), { why: "none", note: null }, "no data loaded: no live scores");
  eq(U.liveScoresOff({ payload: sample, origin: "snapshot" }), { why: "snapshot", note: null }, "a saved snapshot is never live, whatever its sources");
  eq(U.liveScoresOff({ payload: pub, origin: "live" }), { why: "off", note: null }, "a server with neither live-score source has none");
  eq(U.liveScoresOff({ payload: src({ "nflverse-games": { status: "ok" }, "odds-scores": { status: "disabled", note: offNote } }), origin: "live" }), { why: "off", note: offNote }, "the hosted server without its key: off, with the server's reason");
  ok(U.liveScoresOff({ payload: sample, origin: "live" }) === null, "the ESPN scoreboard on the owner's computer: live scores are on");
  ok(U.liveScoresOff({ payload: src({ "odds-scores": { status: "ok" } }), origin: "live" }) === null, "The Odds API's scores switched on: on");
  ok(U.liveScoresOff({ payload: src({ "odds-scores": { status: "down" }, "espn-scoreboard": { status: "stale" } }), origin: "live" }) === null, "a live-score source that is on but failing is not off (its games show as out of date)");
  ok(U.liveScoresOff({ payload: src({ "espn-scoreboard": { status: "disabled" }, "odds-scores": { status: "disabled" } }), origin: "live" }).why === "off", "both switched off: off");
  const behind = U.kickoffTag(null);
  ok(behind.text === "not updated" && behind.warn && /out of date/.test(behind.title), "with a live-score source on, a game past kickoff is out of date");
  const offTag = U.kickoffTag({ why: "off", note: offNote });
  ok(offTag.text === "no live scores" && !offTag.warn && /^Kickoff has passed\. This site has no live scores/.test(offTag.title) && !/out of date|ODDS_API_KEY/.test(offTag.title), "without one, it says this site has no live scores, in visitors' words");
  ok(/saved snapshot/.test(U.kickoffTag({ why: "snapshot" }).title) && /No live data is loaded/.test(U.kickoffTag({ why: "none" }).title), "a snapshot and no data each say so");
  ok(U.liveOffFoot(null, "Nov. 26") === "", "the Games footer says nothing about live scores when they are on");
  ok(U.liveOffFoot({ why: "none" }, "Nov. 26") === "No live scores: schedule and lines as built Nov. 26. ", "no data: as before, the build date");
  ok(/^No live scores on this site: /.test(U.liveOffFoot({ why: "off", note: offNote }, "x")) && /^No live scores: a saved snapshot/.test(U.liveOffFoot({ why: "snapshot" }, "x")), "the hosted server without live scores, and a snapshot, each say so");
}
eq(U.recordOf(idx("CHI"), M), { w: E.BW[idx("CHI")] + 1, l: E.BL[idx("CHI")], t: E.BT[idx("CHI")], feed: 1 }, "records count this week's feed finals for the winner");
eq(U.recordOf(idx("NO"), M), { w: E.BW[idx("NO")], l: E.BL[idx("NO")] + 1, t: E.BT[idx("NO")], feed: 1 }, "and for the loser");

// ---- lines: sign and source ----
const lt = U.lineText(bufGame);
ok(lt.text.startsWith("BUF −16.5 (open −14.5), total 44.5 (open 45.5)") && / open → now$/.test(lt.short), "a home-side spread is shown as given (−16.5: BUF favored), with its opening line");
const mv = U.gameLineMove(bufGame);
ok(mv.size > 0 && mv.label === "BUF ▲3", "home win chance 86% to 89% moves toward the home team");
const spOnly = JSON.parse(JSON.stringify(bufGame)); spOnly.odds.homeProb = null;
const mv2 = U.gameLineMove(spOnly);
ok(mv2.size > 0 && mv2.label === "BUF 2.0 pts", "a home spread from −14.5 to −16.5 moves toward the home team");
spOnly.odds.spread = { open: -3, current: 1 };
const mv3 = U.gameLineMove(spOnly);
ok(mv3.size < 0 && mv3.label === "MIA 4.0 pts", "a home spread from −3 to +1 moves toward the away team");
const nygLine = U.lineText(M.games.find((g) => g.key === "fx-4"));
ok(nygLine.text === "NYG +6.0, total 46.5" && nygLine.short === "nflverse, one book, current", "nflverse: one current line, no opening line shown");

// ---- simulation labels ----
ok(U.simSummary({ mode: 2 }, 0).startsWith("Win chances: Blend (rerunning in Sportsbooks"), "numbers are labelled with the mode they were computed in, not the page's current one");
ok(U.simSummary({ mode: 0 }, 0) === "Win chances: Sportsbooks.", "same mode: no rerun note");
ok(/1 tied final simulated instead/.test(U.simSummary({ mode: 2, ties: 1 }, 2)) && /1 live game at the feed's in-game chance/.test(U.simSummary({ mode: 2, lives: 1, feedLive: 1 }, 2)), "ties and live games are described");
ok(U.savedSimMode('{"m":0}') === 0 && U.savedSimMode('{"m":2,"f":3}') === 2 && U.savedSimMode('{"m":5}') === null && U.savedSimMode("nope") === null && U.savedSimMode(null) === null, "the simulator's saved mode is read safely");

// ---- the brief's ranking functions ----
const te = U.topEvent(M.events);
ok(te && te.id === sample.events.slice().sort((a, b) => b.importance - a.importance)[0].id, "the top development is the highest-importance event");
const bi = U.biggestInjury(M.injuries);
ok(bi && bi.team === idx("NYG") && bi.burden === 1.42 && bi.qbOut.length === 1, "biggest injury burden: the fixture's NYG, with a quarterback out");
const mm = U.biggestMarketMove(M.games, null);
ok(mm && mm.game.key === "fx-1" && mm.kind === "prob" && Math.abs(mm.size - 0.03) < 1e-9, "biggest market move: open to current on the one game with an opening line");
ok(U.biggestMarketMove(P.games, null) === null, "nflverse lines (current only) give no movement");
ok(U.topEvent([]) === null && U.biggestInjury({}) === null, "empty inputs give no answer rather than a made-up one");
if (E.D.history) {
  const hm = U.biggestHistoryMove(E.D.history), po = E.D.history.po, L = po.length;
  ok(hm && Math.abs(hm.delta) === Math.max(...po[L - 1].map((v, i) => Math.abs(v - po[L - 2][i]))), "biggest weekly move is the largest absolute change");
}
const r = E.simulate(E.GAMES.map(() => 0), 0, 2000, null, false, M.games.filter((g) => g.gi >= 0).map((g) => g.gi));
const ig = U.mostImportantGame(r.watch);
ok(ig && ig.swing > 0 && M.games.some((g) => g.gi === ig.gi), "most important game is one of this week's watched games");
let maxSwing = 0;
for (const k in r.watch) { const w = r.watch[k]; let s = 0; for (let t = 0; t < 32; t++) s += Math.abs(w.H[t] / w.nH - w.A[t] / w.nA); maxSwing = Math.max(maxSwing, s); }
ok(Math.abs(maxSwing - ig.swing) < 1e-12, "no watched game swings more than the chosen one");
// model disagreement, recomputed independently from the ratings and the posted lines
const rb = (g) => 1 / (1 + Math.pow(10, -(E.SHRINK * ((E.RATE[g[3]] + E.RATE2[g[3]]) / 2 - (E.RATE[g[2]] + E.RATE2[g[2]]) / 2) + (g[4] ? 0 : E.HFA)) / 400));
const expDis = E.GAMES.map((g, i) => [i, g]).filter(([, g]) => g[6] != null && Math.abs(rb(g) - g[6]) >= 0.08).map(([i]) => i).sort((a, b) => a - b);
eq(U.disagreementGames().map((d) => d.gi).sort((a, b) => a - b), expDis, "model disagreement lists exactly the games 8+ points apart");
// who is likely to start at quarterback (D.qbStart): an estimate, worded as one
{
  const board = { asOf: "2026-12-04", seasons: [2019, 2025], teams: { 5: { gameId: "g", week: 13, phase: "early", n: 82, situation: "a fill-in has started the last game; the regular starter was out or doubtful last week",
    last: { name: "Fill In", p: 0.626 }, primary: { name: "Regular Starter", p: 0.276 }, other: 0.098,
    scenarios: { about: "Regular Starter", rows: [{ if: "no game status", last: 0.214, primary: 0.742, other: 0.045, n: 28 }, { if: "out or doubtful", last: 0.777, primary: 0.025, other: 0.198, n: 64 }, { if: "not on the report", last: 0.72, primary: 0.17, n: 18 }, { bad: 1 }] } },
    6: { week: 13, phase: "final", n: 440, last: { name: "Sure Thing", p: 0.965 }, primary: null, other: 0.035 } } };
  const v = U.qbStartView(board, 5);
  ok(v && v.headline === "Likely to start in week 13 (estimate): Fill In 63%, Regular Starter 28%, someone else 10%." && v.settled === false && v.final === false, "the likeliest starter comes first and the headline says it is an estimate");
  ok(/Before this week.s injury report is final/.test(v.basis) && /82 team games like it, 2019 to 2025/.test(v.basis), "the basis says what was and was not used, and how many past cases");
  eq(v.scenarios.map((x) => x.text), ["If Regular Starter is listed with no game status: Regular Starter 74%, Fill In 21%", "If Regular Starter is out or doubtful: Fill In 78%, Regular Starter 3%", "If Regular Starter is not on the report: Fill In 72%, Regular Starter 17%"], "each possible report is spelled out; a malformed row is dropped");
  const s6 = U.qbStartView(board, 6);
  ok(s6.settled === true && s6.final === true && s6.scenarios.length === 0 && /Sure Thing 97%, someone else 4%/.test(s6.headline) && /Uses this week.s official injury report/.test(s6.basis), "a settled case after the final report has no scenarios");
  // who cannot start is named with the reason and never given a chance; a report is passed along beside the estimate
  const rule = (last, primary, other, more) => U.qbStartView({ seasons: [2019, 2025], teams: { 5: Object.assign({ week: 17, phase: "final", n: 64, situation: "x", last, primary, other }, more) } }, 5);
  const r1 = rule({ name: "Fill In", p: 0.8 }, { name: "Hurt Starter", p: 0, ruledOut: "on a reserve list" }, 0.2);
  ok(/: Fill In 80%, someone else 20%\.$/.test(r1.headline) && /Left out: Hurt Starter is on a reserve list\./.test(r1.basis) && r1.reported === null, "a starter on a reserve list gets no chance, and the page says why");
  const r2 = rule({ name: "Hurt Starter", p: 0, ruledOut: "on a reserve list" }, null, 1, { reported: { name: "New Man", source: "ESPN", date: "2026-12-29" } });
  ok(/someone else \(Hurt Starter is on a reserve list\)\.$/.test(r2.headline) && !/100%|0%/.test(r2.headline) && !/Rate from|Situation/.test(r2.basis) && r2.top === null && r2.settled === false && r2.reported === "Reported starter: New Man (ESPN, 2026-12-29).", "with nobody left the page says so instead of a 0% or 100%");
  ok(U.qbStartView(null, 5) === null && U.qbStartView(board, 7) === null && U.qbStartView({ teams: { 5: { last: { name: "X", p: "0.5" } } } }, 5) === null && U.qbStartView({ teams: { constructor: {} } }, "constructor") === null, "no board, no team, malformed numbers and built-in names give nothing");
}
// FantasyPros's read on a team's quarterbacks (D.fpStatus): a second opinion, one line each
{
  const board = { week: 13, fetched: "2026-12-04T10:00:00+00:00", teams: { 5: [{ name: "Fill In", status: "Questionable", injury: "Ankle", practice: ["Limited", "Limited", null], playChance: 0.69 },
    { name: "No Report", status: null, injury: null, practice: [], playChance: null }, { name: "" }, null] } };
  const ls = U.fpStatusLines(board, 5);
  eq(ls.map((x) => x.text), ["Fill In: Questionable, ankle, practice Limited, Limited; 69% to play.", "No Report: no game status."], "status, injury, practice days and their chance to play; rows with no name are dropped");
  ok(ls[0].chance === 0.69 && ls[1].chance === null, "a missing chance stays missing, never shown as 0%");
  eq([U.fpStatusLines(null, 5), U.fpStatusLines(board, 6), U.fpStatusLines({ teams: { 5: "x" } }, 5), U.fpStatusLines({ teams: { constructor: [] } }, "constructor")], [[], [], [], []], "no board, no team or a malformed entry gives nothing");
}
const brief = U.buildBrief({ M, payload: live, sim: r, events: M.events });
eq(brief.map((l) => l.id), ["development", "injury", "team", "playoff", "market", "disagree", "game", "uncertain", "overlooked", "redteam"].filter((id) => id !== "team" || E.D.history).filter((id) => id !== "playoff" || E.D.prev).filter((id) => id !== "overlooked" || U.overlookedFactor()), "the brief has its lines in order");
ok(/Intelligence gaps: .*transactions \(down\)/.test(brief.find((l) => l.id === "redteam").text), "the red-team line names the down transactions feed");
// the brief narrowed to a focus: every ranked answer stays inside it
const fAFC = U.focusSet("AFC"), briefAFC = U.buildBrief({ M, payload: live, sim: r, focus: fAFC, scope: "the AFC", events: U.focusEvents(M.events, fAFC) });
ok(briefAFC.filter((l) => l.team != null).every((l) => fAFC[l.team]), "a focused brief names only teams in focus");
ok(briefAFC.filter((l) => l.gi != null).every((l) => fAFC[E.GAMES[l.gi][2]] || fAFC[E.GAMES[l.gi][3]]), "and only games involving them");
ok(U.biggestInjury(M.injuries, U.focusSet("AFC")) === null || U.biggestInjury(M.injuries, U.focusSet("AFC")).team !== idx("NYG"), "the biggest injury burden is looked for inside the focus");
eq(U.biggestInjury(M.injuries, U.focusSet("NFC-EAST")).team, idx("NYG"), "and found when the team is in it");
const bu1 = U.biggestUncertainty(U.focusSet("KC")); ok(bu1 && bu1.team === idx("KC"), "one team in focus answers about that team");
const igF = U.mostImportantGame(r.watch, U.focusSet("NYG"));
ok(igF === null || [E.GAMES[igF.gi][2], E.GAMES[igF.gi][3]].includes(idx("NYG")), "the most important game is one the focused team plays in");
// map labels: a crowded cluster gets labels that do not sit on each other
const tight = [[100, 100], [108, 100], [104, 108], [100, 116], [300, 300]], names5 = ["NYG", "NYJ", "PHI", "BAL", "KC"];
const labs = U.placeLabels(tight, 6.5, names5, null);
const overlapArea = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
let labHits = 0; labs.forEach((a, i) => labs.forEach((b, j) => { if (i < j) labHits += overlapArea(a.box, b.box); }));
ok(labHits === 0, "labels in a tight cluster do not overlap each other");
ok(labs[4].anchor === "start" && labs[4].x === 300 + 6.5 + 3, "an uncrowded team keeps its label on the right");
ok(U.placeLabels(tight, 6.5, names5, null, 10)[4].x === 300 + 16.5 + 3, "room is left for the count badges around a dot");
eq(U.placeLabels(tight, 6.5, names5, (i) => i === 1)[1], null, "a skipped team gets no label");
eq(U.intelligenceGaps(null).length, 5, "with no payload every kind of source is a gap");
const pw = U.proveWrong(idx("NYG"), M);
ok(pw.length >= 2 && pw.every((x, k, a) => k === 0 || a[k - 1].w >= x.w) && pw[pw.length - 1].kind === "sample", "prove-this-wrong is sorted, ends with the sample-size caveat");
ok(pw.some((x) => x.kind === "qb"), "the fixture's quarterback-out flag shows up as counter-evidence");

// ---- deep run sums ----
const a = E.simulate(E.GAMES.map(() => 0), 0, 500, null, false, [0], 1), b = E.simulate(E.GAMES.map(() => 0), 0, 500, null, false, [0], 2);
const sum = U.addSimCounts(U.addSimCounts(null, a), b);
ok(sum.n === 1000 && Math.abs(Array.from(sum.po).reduce((x, y) => x + y, 0) - 14 * 1000) < 1e-6, "summed batches keep 14 playoff teams per season");
ok(sum.po.every((v, i) => v === a.po[i] + b.po[i]) && sum.watch[0].nH === a.watch[0].nH + b.watch[0].nH, "counts add batch by batch");
ok(sum.lev === null && sum.hist === null, "focus-team figures (lev, hist) are never carried in command-center results");
const lo = U.leagueOnly(E.simulate(E.GAMES.map(() => 0), 0, 200, null, false, null, 3));
ok(lo.lev === null && lo.hist === null && lo.po.length === E.TM.length && U.leagueOnly(null) === null, "leagueOnly drops them and keeps the league-wide counts");
ok(U.nextPollDelay(false, 0, "closed") === 30e3 && U.nextPollDelay(true, 0, "closed") === 20e3 && U.nextPollDelay(true, 5, "closed") === 80e3 && U.nextPollDelay(false, 5, "closed") === 120e3 && U.nextPollDelay(false, 1, "open") === 300e3, "poll timing: 20 s live, 30 s idle, backoff capped at 4x, breaker cool-down");
ok(U.nextPollDelay(false, 0, "closed", true) === 15e3 && U.nextPollDelay(false, 1, "closed", true) === 30e3 && U.nextPollDelay(true, 0, "closed", true) === 15e3 && U.nextPollDelay(false, 1, "open", true) === 300e3,
  "no live answer yet, or sources still loading: again within 15 s (doubling after a failure); the breaker still rules");
ok(U.anyLoading({ sources: { a: { status: "ok" }, b: { status: "pending" } } }) && !U.anyLoading({ sources: { a: { status: "ok" }, b: { status: "disabled" } } }) && !U.anyLoading(null), "a payload with sources still loading");

// ---- feed filter and ticker (expected counts computed from the fixture, not from the code under test) ----
const inRange = (e, span) => Date.parse(e.ts) >= now - span && Date.parse(e.ts) <= now + 5 * 60e3;
const expInj = sample.events.filter((e) => e.type === "injury").length + pageNews.filter((n) => n.kind === "injury").length;
const injList = U.filterFeed(M.events, ["injury"], "season", now, "");
ok(expInj >= 2 && injList.length === expInj && injList.every((e) => e.type === "injury"), "type chips filter to exactly the matching events");
const expBreak = sample.events.filter((e) => e.importance >= U.BREAKING_MIN).length;
ok(expBreak > 0 && U.filterFeed(M.events, ["breaking"], "season", now, "").length === expBreak, "breaking narrows to the high-importance events");
{ // DEC-066: a second chip adds to the first, it never takes away
  const ids = (chips) => U.filterFeed(M.events, chips, "season", now, "").map((e) => e.id), both = ids(["news", "breaking"]), one = new Set(ids(["news"]).concat(ids(["breaking"])));
  ok(both.length === one.size && both.every((id) => one.has(id)) && one.size > ids(["breaking"]).length && one.size > ids(["news"]).length, "News and Breaking together show all the news and everything breaking");
}
{ // DEC-066: older stories give way in the ticker and the brief's first line; the score itself stays
  const day = 86400e3, old = { id: "old", type: "qb_change", importance: 85, ts: now - 4 * day, teams: [0], title: "Old", publisher: "P" }, fresh = { id: "fresh", type: "news", importance: 69, ts: now - 2 * H, teams: [1], title: "Fresh", publisher: "P" };
  ok(U.topEvent([old, fresh], now).id === "fresh" && U.tickerEvents([old, fresh], "7d", now)[0].id === "fresh", "a four-day-old 85 ranks below today's 69");
  ok(U.topEvent([Object.assign({}, old, { ts: now - 20 * H }), fresh], now).id === "old" && old.importance === 85, "within a day the score alone decides");
  // the brief says so when nothing moved, and counts players on reserve lists
  const rec = { burden: 3, out: 1, doubtful: 0, questionable: 0, ir: 1, players: [{ name: "A", status: "Out" }], reserve: [{ name: "B" }, { name: "C" }] };
  const line = (id, D2) => { const keep = E.D.prev, sim = { n: 100, po: new Array(32).fill(50), wSB: new Array(32).fill(3), watch: {} }; E.D.prev = D2; try { return U.buildBrief({ now, M: { injuries: { 0: rec }, games: [], sources: {} }, payload: null, sim, events: [] }).find((l) => l.id === id).text; } finally { E.D.prev = keep; } };
  const prev = (v) => ({ date: "2027-01-01", playoffs: new Array(32).fill(0.5).map((x, i) => (i === 3 ? v : x)), lines: {} });
  ok(/^No team's playoff chance has moved by 3 points/.test(line("playoff", prev(0.49))) && /Jan 1\.$/.test(line("playoff", prev(0.49))), "a move inside the noise is not presented as the biggest move");
  const fsim = { n: 100, po: new Array(32).fill(50), wSB: new Array(32).fill(3), watch: {} }, keep = E.D.prev; E.D.prev = prev(0.2);
  const foc = {}; foc[7] = 1; const ft = U.buildBrief({ now, M: { injuries: { 7: rec }, games: [], sources: {} }, payload: null, sim: fsim, events: [], focus: foc, scope: "the Xs" }); E.D.prev = keep;
  ok(/^For the Xs, no playoff chance has moved/.test(ft.find((l) => l.id === "playoff").text) && !/Only \d/.test(ft.find((l) => l.id === "injury").text), "with a focus the brief speaks for the focus, not the league");
  ok(/from 40% .* \(\+10 points\)/.test(line("playoff", prev(0.4))), "a real move is, with points that match the percentages");
  ok(/1 out, 3 on reserve lists/.test(line("injury", null)), "reserve lists are counted in the brief");
}
{ // DEC-066: a division name keeps off the dots and labels it is given
  const taken = [[90, 90, 110, 110]], at = U.clearSpot(100, 104, 40, taken), b = taken[1];
  ok(taken.length === 2 && (b[3] <= 90 || b[1] >= 110 || b[2] <= 90 || b[0] >= 110) && Math.hypot(at[0] - 100, at[1] - 104) < 60, "a name moves to the nearest free spot");
}
ok(U.filterFeed(M.events, ["news"], "season", now, "").some((e) => e.type === "qb_change"), "the News chip includes quarterback changes");
const exp1h = sample.events.filter((e) => inRange(e, H)).length;
ok(exp1h > 0 && U.filterFeed(M.events, [], "1h", now, "").length === exp1h, "the time range filters the feed");
const expGiants = sample.events.filter((e) => e.teams.includes("NYG") || /giants/i.test(e.title)).length + pageNews.filter((n) => n.team === idx("NYG") || /giants/i.test(n.headline || n.summary || "")).length;
ok(expGiants >= 2 && U.filterFeed(M.events, [], "season", now, "giants").length === expGiants, "search matches team or title");
eq(U.feedEmptyText(["injury"], "6h", ""), "No injuries in the last 6 hours.", "empty-state wording");
const tk = U.tickerEvents(M.events, "7d", now);
ok(tk.length > 0 && tk.length <= 12 && tk[0].id === te.id && tk.every((e, k, x) => k === 0 || x[k - 1].importance >= e.importance), "the ticker shows the top events by importance");


// ---- media center (M8): expected lists come from the fixture's own fields ----
const MD = M.media, SV = sample.media.videos;
ok(MD.present && MD.channels.length === sample.media.channels.length && MD.videos.length === SV.length && MD.podcasts.length === sample.media.podcasts.length, "the media block is read in full");
const byNewest = (list) => list.slice().sort((x, y) => Date.parse(y.published) - Date.parse(x.published)).map((v) => v.videoId);
const vids = (kind, shorts, range, q) => U.filterVideos(MD.videos, kind, shorts, range, now, q || "").map((v) => v.videoId);
eq(vids("all", false, "season"), byNewest(SV.filter((v) => v.kind !== "short")), "All: newest first, Shorts hidden");
eq(vids("all", true, "season"), byNewest(SV), "Shorts appear only when chosen");
ok(SV.some((v) => v.kind === "short") && vids("all", false, "season").length === SV.length - SV.filter((v) => v.kind === "short").length, "the fixture's Short is the one left out");
["press", "highlights", "preview"].forEach((k) => eq(vids(k, true, "season"), byNewest(SV.filter((v) => v.kind === k)), "kind chip: " + k));
ok(vids("press", false, "season").length === 1, "the press chip finds the fixture's press conference");
eq(vids("all", false, "1h"), byNewest(SV.filter((v) => v.kind !== "short" && inRange({ ts: v.published }, H))), "videos respect the time range (1 hour)");
eq(vids("all", true, "6h"), byNewest(SV.filter((v) => inRange({ ts: v.published }, 6 * H))), "videos respect the time range (6 hours)");
ok(vids("all", false, "1h").length === 1, "exactly one non-Short video in the last hour");
eq(vids("all", true, "season", "chiefs"), byNewest(SV.filter((v) => (v.teams || []).includes("KC") || /chiefs/i.test(v.title + v.channel))), "search matches team, title or channel");
const tv = (a) => U.teamVideos(MD.videos, idx(a)).map((v) => v.videoId);
eq(tv("BUF"), byNewest(SV.filter((v) => v.team === "BUF" || (v.teams || []).includes("BUF"))), "team videos: own channel or named in the title, newest first");
ok(tv("BUF").length === 2 && tv("KC").length === 2 && tv("NYG").length === 0, "team matching on the fixture");
eq(U.gameVideos(MD.videos, idx("MIA"), idx("BUF"), now).map((v) => v.videoId), byNewest(SV.filter((v) => (v.teams || []).includes("MIA") && (v.teams || []).includes("BUF"))), "game videos: both teams named");
const syn = [{ videoId: "either-new", teams: [idx("DAL")], ts: now - H, tsMs: now - H }, { videoId: "both-old", teams: [idx("DAL"), idx("TEN")], ts: now - 5 * H, tsMs: now - 5 * H },
  { videoId: "other", teams: [idx("SEA")], ts: now - H, tsMs: now - H }, { videoId: "too-old", teams: [idx("DAL"), idx("TEN")], ts: now - 8 * 24 * H, tsMs: now - 8 * 24 * H }];
eq(U.gameVideos(syn, idx("TEN"), idx("DAL"), now).map((v) => v.videoId), ["both-old", "either-new"], "both teams first, then either; other teams and anything older than 7 days left out");
eq(U.gameVideos(MD.videos, idx("MIA"), idx("BUF"), now + 8 * 24 * H), [], "nothing older than 7 days");
eq(U.channelOrder(MD.channels, null).map((c) => c.team), [null, idx("BUF"), idx("KC")], "channels: NFL first, then teams");
eq(U.channelOrder(MD.channels, idx("KC")).map((c) => c.team), [idx("KC"), null, idx("BUF")], "a selected team's channel goes first");
const vc = U.videoCounts(U.filterVideos(MD.videos, "all", true, "season", now, ""));
ok(vc[idx("BUF")] === 2 && vc[idx("MIA")] === 2 && vc[idx("KC")] === 2 && vc[idx("NYG")] === undefined, "map layer counts each team's videos");
eq(U.filterPodcasts(MD.podcasts, "6h", now, "").map((p) => p.id), sample.media.podcasts.filter((p) => inRange({ ts: p.published }, 6 * H)).map((p) => p.id), "podcasts respect the time range");
eq(U.filterPodcasts(MD.podcasts, "season", now, "giants").map((p) => p.id), ["pod-2"], "podcast search matches the team named");
ok(U.LAYERS.some((l) => l.id === "video" && l.group === "Intelligence" && !l.defaultOn && l.sourceIds.includes("youtube-official")), "the Video map layer is registered, off by default");

// ---- media allowlists: anything else is not rendered ----
ok(U.safeEmbedSrc("https://www.youtube-nocookie.com/embed/fxVideo0001") && U.safeEmbedSrc("https://www.youtube.com/embed/fxVideo0001"), "YouTube video embeds (privacy-enhanced, standard) are accepted");
ok(U.safeEmbedSrc("https://www.youtube.com/embed/live_stream?channel=UCDVYQ4Zhbm3S2dlz7P1GBDg") === null, "the live_stream embed is not used (it showed 'unavailable' in testing); live is a link");
["javascript:alert(1)", "http://www.youtube.com/embed/fxVideo0001", "https://evil.example/embed/fxVideo0001", "https://www.youtube.com.evil.example/embed/fxVideo0001",
  "https://www.youtube.com/embed/fxVideo0001?autoplay=1", "https://www.youtube.com/watch?v=fxVideo0001", "//www.youtube.com/embed/fxVideo0001", " https://www.youtube.com/embed/fxVideo0001",
  "https://www.youtube.com/embed/live_stream?channel=x", "data:text/html,<script>", null, 42].forEach((u) => ok(U.safeEmbedSrc(u) === null, "player refuses " + String(u)));
ok(U.safeThumbSrc("https://i.ytimg.com/vi/fxVideo0001/mqdefault.jpg") === "https://i.ytimg.com/vi/fxVideo0001/mqdefault.jpg", "YouTube thumbnails are accepted");
["http://i.ytimg.com/vi/x/mq.jpg", "https://i.ytimg.com.evil.example/x.jpg", "https://img.youtube.com/vi/x/0.jpg", "javascript:alert(1)", "https://i.ytimg.com/vi/../../x.jpg", "https://i.ytimg.com/vi/x.jpg?y=1"].forEach((u) => ok(U.safeThumbSrc(u) === null, "image refuses " + u));
const OMNY = "https://podtrac.com/pts/redirect.mp3/traffic.omny.fm/d/clips/e73c998e-6e60-432f-8610-ae210140c5b1/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-0000000000a1/audio.mp3?utm_source=Podcast";
ok(U.safeAudioSrc(OMNY) === OMNY, "a clip of the NFL's Omny account is accepted");
ok(U.PODCAST_AUDIO_RE.source === require(path.join(__dirname, "..", "lib", "contract.js")).PODCAST_AUDIO.source, "the page's audio rule is identical to the contract's");
["https://example.com/fixture/pod1.mp3", "https://127.0.0.1:1/x.mp3", OMNY.replace("e73c998e-6e60-432f-8610-ae210140c5b1", "00000000-0000-0000-0000-000000000000"), OMNY + '"', OMNY.replace("https://", "https://evil.example/")].forEach((u) => ok(U.safeAudioSrc(u) === null, "audio refuses " + u.slice(0, 60)));
ok(U.safeHttpsLink("https://omny.fm/shows/fixture/ep-1") && !U.safeHttpsLink("https://evil.example/ep") && !U.safeHttpsLink("https://omny.fm/shows/x?\"onclick"), "episode links: omny.fm show pages only");
const FA = U.playerFrameAttrs("https://www.youtube-nocookie.com/embed/fxVideo0001", "T");
ok(FA.referrerpolicy === "strict-origin-when-cross-origin" && !/autoplay/.test(FA.allow + FA.src) && FA.allowfullscreen === true && /YouTube player/.test(FA.title), "the video player sends a referrer and never autoplays");
const AA = U.audioAttrs(OMNY, "Show: title");
ok(AA.preload === "none" && AA.controls === true && !("autoplay" in AA) && AA.referrerpolicy === "no-referrer" && AA["data-label"] === "Show: title", "podcast audio: no preloading, no autoplay, no referrer");
["http://example.com/a.mp3", "javascript:alert(1)", "data:audio/mp3;base64,AAAA", "https://user:pw@example.com/a.mp3", "https://example.com/a b.mp3", "ftp://example.com/a.mp3"].forEach((u) => ok(U.safeAudioSrc(u) === null, "audio refuses " + u));
ok(U.safeYouTubeLink("https://www.youtube.com/watch?v=fxVideo0001") && U.safeYouTubeLink("https://www.youtube.com/channel/UCDVYQ4Zhbm3S2dlz7P1GBDg") && U.safeYouTubeLink("https://www.youtube.com/channel/UCDVYQ4Zhbm3S2dlz7P1GBDg/live") && !U.safeYouTubeLink("https://evil.example/watch?v=fxVideo0001") && !U.safeYouTubeLink("javascript:alert(1)") && !U.safeYouTubeLink("https://www.youtube.com/channel/UCDVYQ4Zhbm3S2dlz7P1GBDg/videos"), "YouTube links: watch, channel and channel live pages only");
const MDc = U.buildModel(live).media.channels;
ok(MDc.length >= 3 && MDc.every((c) => c.live === "https://www.youtube.com/channel/" + c.channelId + "/live"), "every channel links to its own live page");
const swapM = JSON.parse(JSON.stringify(live)); swapM.media.channels[0].liveUrl = "https://www.youtube.com/channel/" + swapM.media.channels[1].channelId + "/live";
ok(U.buildModel(swapM).media.channels.find((c) => c.channelId === swapM.media.channels[0].channelId).live === null, "a live link to another channel is dropped");
const evilM = JSON.parse(JSON.stringify(live));
Object.assign(evilM.media.videos[0], { embedUrl: "https://evil.example/embed/fxVideo0001", thumb: "http://i.ytimg.com/vi/x/mq.jpg" });
evilM.media.podcasts[0].audioUrl = "javascript:alert(1)"; evilM.media.podcasts[0].url = "http://example.com/x";
evilM.media.channels[0].liveUrl = "https://evil.example/live";
evilM.media.videos.push(Object.assign({}, evilM.media.videos[1]), null, { title: "no date", videoId: "abcdefghijk" });
const EM = U.buildModel(evilM).media, ev0 = EM.videos.find((v) => v.videoId === "fxVideo0001");
ok(ev0.embed === null && ev0.thumb === null && ev0.url === "https://www.youtube.com/watch?v=fxVideo0001", "a bad embed or image address is dropped; the YouTube link stays");
ok(EM.podcasts.find((p) => p.id === "pod-1").audio === null && EM.podcasts.find((p) => p.id === "pod-1").url === null, "a bad audio or episode address is dropped");
ok(EM.channels.find((c) => c.team === null).live === null && EM.videos.length === SV.length, "bad live links dropped; duplicates and malformed videos skipped");
const noMedia = JSON.parse(JSON.stringify(live)); delete noMedia.media; delete noMedia.sources["youtube-official"]; delete noMedia.sources["podcasts-nfl"];
const NM = U.buildModel(noMedia).media;
ok(NM.present === false && NM.channels.length === 0 && NM.videos.length === 0 && NM.podcasts.length === 0 && U.buildModel(null).media.present === false, "a payload without media gives an empty, marked media block");
eq(U.filterVideos(NM.videos, "all", true, "season", now, ""), [], "and no videos");
eq(U.freshness(["youtube-official", "podcasts-nfl"], meta({ payload: noMedia }), now).label, "UNAVAILABLE", "the Media badge reads UNAVAILABLE without its sources");
ok(U.freshness(["youtube-official", "podcasts-nfl"], meta(), now).label.startsWith("Checked 15m ago"), "and reflects them when present");

// ---- items already there when the server started watching (data.beforeWatch): time unknown, so listed last and
// left out of the ticker and the brief, however important ----
const bw = JSON.parse(JSON.stringify(live)), bwStart = new Date(now - 30 * 60e3).toISOString();
bw.events.forEach((e, k) => { if (k % 2 === 0) Object.assign(e, { ts: bwStart, importance: 100, data: Object.assign({}, e.data, { beforeWatch: bwStart }) }); });
bw.events[1].data = Object.assign({}, bw.events[1].data, { beforeWatch: "not a time" });
const MB = U.buildModel(bw), kb = MB.events.findIndex((e) => e.before != null), nb = bw.events.filter((e, k) => k % 2 === 0).length;
ok(nb >= 2 && MB.events.filter((e) => e.before != null).length === nb, "each marked item carries its start-of-watching time; a malformed mark is ignored");
ok(kb > 0 && MB.events.slice(kb).every((e) => e.before === Date.parse(bwStart)), "items with an unknown time are listed after every item with a real time");
const tkB = U.tickerEvents(MB.events, "7d", now);
ok(tkB.length > 0 && tkB.every((e) => e.before == null), "the ticker leaves them out, even at importance 100");
ok(U.topEvent(MB.events) && U.topEvent(MB.events).before == null, "the brief's biggest development is never one of them");
ok(U.filterFeed(MB.events, [], "7d", now, "").some((e) => e.before != null), "the feed still lists them");

// ---- helmets: where teams play today (our own drawing in team colours) ----
const loc = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi).getTime();   // local time, as the viewer sees it
const gm = (key, away, home, state, kick) => ({ key, away: idx(away), home: idx(home), state, kickoff: new Date(kick).toISOString() });
const MON = loc(2026, 10, 23, 18, 0);
const day = [gm("a", "CIN", "WAS", "pre", loc(2026, 10, 23, 20, 15)), gm("b", "MIN", "SF", "post", loc(2026, 10, 22, 20, 20)), gm("c", "NYJ", "LAC", "pre", loc(2026, 10, 24, 0, 30)),
  gm("d", "KC", "DEN", "in", loc(2026, 10, 22, 23, 50)), gm("e", "BUF", "MIA", "pre", loc(2026, 10, 23, 13, 0)), { key: "f", away: null, home: idx("NE"), state: "pre", kickoff: new Date(MON).toISOString() }];
eq(U.todaysGames(day, MON).map((x) => x.key), ["d", "e", "a"], "today: games kicking off on the viewer's calendar day, plus any still in progress, in kickoff order; tomorrow's, yesterday's finals and incomplete rows left out");
eq(U.todaysGames([], MON), [], "no games today");
eq(U.todaysGames(null, MON), [], "no data");
const UTJ = require(path.join(__dirname, "..", "shared", "teams.json")).teams;
eq(U.helmetColors(U.TEAMS[idx("WAS")]), { shell: UTJ[idx("WAS")].color, trim: UTJ[idx("WAS")].alt }, "the page's team entries carry both colours (Washington: maroon with gold trim)");
eq(U.helmetColors(U.TEAMS[idx("CIN")]).trim, UTJ[idx("CIN")].alt, "Cincinnati: orange with black trim");
eq(U.helmetColors({ color: "#101820", alt: "#0b1620" }).trim, "#ffffff", "a trim too close to the shell colour becomes white");
eq(U.helmetColors({ color: "#f5f5f5", alt: "#ffffff" }).trim, "#1b1f27", "and dark on a light shell");
eq(U.helmetColors({ color: "red", alt: "javascript:x" }), { shell: "#8b95a7", trim: "#ffffff" }, "anything but a #rrggbb colour falls back to neutral");
ok(U.helmetScale(false, 1) === 0.95 && U.helmetScale(true, 1) === 1.15, "normal size on a full-size map; a little larger zoomed in");
ok(Math.abs(U.helmetScale(false, 0.37) * 24 * 0.37 - 18) < 1e-9, "on a phone-size map a helmet is still 18 px wide");
ok(U.helmetScale(false, 0.05) === 2.4 && U.helmetScale(false, NaN) === 0.95 && U.helmetScale(false, 0) === 0.95, "capped, and safe with no measurement");
ok(U.LAYERS.some((l) => l.id === "helmets" && l.defaultOn && l.modes.join() === "geo" && l.group === "Teams"), "the Helmets layer is registered, on by default, geographic map only");

// ---- Sleeper fantasy trends and depth-chart starters ----
const fanPayload = { fantasy: { source: "sleeper-trending", lookbackHours: 24, week: 11, unmatched: { adds: 1, drops: 0 },
  adds: [{ name: "Fixture Passer", team: "NYG", pos: "QB", count: 500 }, { name: "Nobody", team: "XXX", pos: "QB", count: 9 }, { name: "", team: "NYG", count: 1 }, { name: "Denver Broncos defense", team: "DEN", pos: "DEF", count: 40 }],
  drops: [{ name: "Fixture Wideout", team: "BUF", pos: "WR", count: 300 }, { name: "NaN count", team: "NYG", count: "x" }] } };
const FN = U.normFantasy(fanPayload);
ok(FN.present && FN.week === 11 && FN.lookbackHours === 24 && FN.unmatched.adds === 1, "the fantasy block is read");
eq(FN.adds.map((x) => [x.name, x.rank]), [["Fixture Passer", 1], ["Denver Broncos defense", 2]], "unknown teams, empty names and bad counts are dropped; ranks count what is kept");
eq(U.teamFantasy(FN, idx("NYG")).adds.map((x) => x.name), ["Fixture Passer"], "one team's entries");
eq(U.teamFantasy(FN, idx("BUF")).drops.map((x) => x.count), [300], "and its drops");
ok(U.normFantasy(null).present === false && U.normFantasy({}).adds.length === 0 && U.buildModel(live).fantasy.present === false, "no block: marked absent");
eq([U.starterNote({ starter: true, starterSource: "depth chart" }), U.starterNote({ starter: false, starterSource: "depth chart" }), U.starterNote({ starter: true, starterSource: "last start" }), U.starterNote({ starter: null }), U.starterNote({ starter: true }), U.starterNote(null)],
  [" · starter (depth chart)", " · backup (depth chart)", " · starter (started last game)", "", " · starter", ""], "starter labels say where they come from");
// ---- availability history (F56, DEC-026) ----
eq(U.availabilitySummary({ weeks: "QL-OR", missed: 1, teamGames: 3, throughWeek: 4, lastReport: { week: 4, practice: "DNP", bodyPart: "Knee" } }),
  "Listed out or on a reserve list in 1 of the team's 3 games through week 4 (official reports); latest listing on the weekly report: week 4, Knee, practice DNP.", "availability counts games and names its source");
eq(U.availabilitySummary({ weeks: "..", missed: 0, teamGames: 2, throughWeek: null, lastReport: null }), "Listed out or on a reserve list in 0 of the team's 2 games (official reports).", "no report: counts only");
ok(["", ""].every((x, k) => U.availabilitySummary([null, { weeks: 5 }][k]) === x), "no history, no sentence");
ok(!/prone|risk|fragile|healthy/i.test(U.availabilitySummary({ weeks: "OOOO", missed: 4, teamGames: 4, throughWeek: 4, lastReport: null })), "no person-level labels (DEC-026)");

// ---- NWS alerts (F29) ----
const CA = U.cleanAlerts([{ event: "Wind Advisory", severity: "Moderate", headline: "Wind Advisory until 7 PM", onset: "2026-11-22T15:00:00Z", ends: "2026-11-23T00:00:00Z", url: "https://forecast.weather.gov/MapClick.php?lat=42.7&lon=-78.7" },
  { event: "Blizzard Warning", severity: "Apocalyptic", url: "javascript:alert(1)" }, { severity: "Severe" }, null]);
ok(CA.length === 2 && CA[0].ends === Date.parse("2026-11-23T00:00:00Z") && CA[0].url && CA[1].severity === "Unknown" && CA[1].url === null, "alerts checked: unknown severity named Unknown, unsafe links dropped, nameless alerts left out");
ok(U.cleanAlerts(undefined).length === 0, "no alerts");

// ---- The Odds API consensus and books ----
const MK = U.cleanMarket({ source: "odds-api", provider: "The Odds API", at: "2026-11-21T16:00:00Z", books: 3, spread: -14.5, total: 44.5, homeProb: 0.852 });
eq(U.marketText(MK, "BUF"), "Median of 3 US sportsbooks: BUF −14.5, total 44.5, BUF 85% to win (margin removed).", "the consensus in words");
eq(U.marketText(U.cleanMarket({ at: "2026-11-21T16:00:00Z", books: 1, spread: 3, homeProb: 7 }), "SF"), "Median of 1 US sportsbook: SF +3.", "one book; an impossible chance dropped");
ok(U.cleanMarket({ at: "2026-11-21T16:00:00Z", books: 0, spread: 3 }) === null && U.cleanMarket({ at: "x", books: 2, spread: 3 }) === null && U.cleanMarket({ at: "2026-11-21T16:00:00Z", books: 2 }) === null && U.cleanMarket(null) === null && U.marketText(null, "SF") === null,
  "no books, no time or no number: nothing shown");
const BK = U.cleanBooks([{ title: "FanDuel", spread: -14, total: 45, homePrice: -900, awayPrice: 600, homeProb: 0.863 }, { title: "", spread: 1 }, { spread: 2 }, null, { title: "X", spread: "7", homeProb: 3 }]);
ok(BK.length === 2 && BK[0].homePrice === -900 && BK[1].spread === null && BK[1].homeProb === null, "books checked: nameless left out, non-numbers dropped");
ok(U.cleanBooks(undefined).length === 0, "no books");

// ---- why the playoff chance moved (F04) ----
{
  const g0 = E.GAMES[0], A0 = E.TM[g0[2]].a, H0 = E.TM[g0[3]].a;
  const WX = { team: idx("BUF"), was: 0.6, now: 0.68, total: 0.08, own: 0.09, others: -0.01, lines: 0.004, ratings: -0.0003, rest: -0.0037,
    results: [{ away: idx("MIA"), home: idx("BUF"), awayScore: 10, homeScore: 31, effect: 0.09 }, { away: idx("BUF"), home: idx("KC"), awayScore: 20, homeScore: 20, effect: 0 }],
    moves: [{ gi: 0, kind: "lines", was: 0.5, now: 0.55, effect: 0.004 }] };
  const WR = U.whyRows(WX, "2026-11-24");
  eq(WR.head, "Since the forecast saved on Nov 24: 60% → 68% (+8.0 points).", "the change in one line");
  eq(WR.rows.map((r) => r[1]), ["+9.0", "−1.0", "+0.4", "0", "−0.4"], "each part in points; under 0.05 shown as 0");
  eq(WR.rows[0][2], "W 31–10 vs MIA (+9.0); T 20–20 at KC (0)", "own results from the team's side");
  eq(WR.rows[2][2], A0 + " at " + H0 + ": " + H0 + " 50% → 55% (+0.4)", "a moved line named with the home team's chance");
  ok(U.whyRows(null) === null, "nothing to explain");
}
// ---- the game view (DEC-028) ----
{
  eq([U.gameTabFor({ state: "pre" }), U.gameTabFor({ state: "in" }), U.gameTabFor({ state: "post" }), U.gameTabFor({ state: "post" }, "box"), U.gameTabFor({ state: "pre" }, "nonsense")],
    ["forecast", "summary", "summary", "box", "forecast"], "Forecast before kickoff, Summary once it starts, the viewer's choice kept");
  const g = (key, labels, rows) => ({ key, title: key, labels, rows: rows.map((r) => ({ name: r[0], jersey: null, stats: r.slice(1) })), totals: null });
  const box = { away: [g("passing", ["C/ATT", "YDS", "TD", "INT", "RTG"], [["Passer A", "21/31", "331", "3", "1", "121.8"]]), g("rushing", ["CAR", "YDS", "TD"], [["Runner A", "10", "46", "0"], ["Passer A", "3", "15", "1"]]),
      g("receiving", ["REC", "YDS", "TD"], [["Catcher A", "11", "200", "2"]])],
    home: [g("passing", ["C/ATT", "YDS", "TD", "INT", "RTG"], [["Passer B", "19/28", "291", "2", "1", "110.9"]]), g("rushing", ["CAR", "YDS", "TD"], [["Runner B", "29", "101", "2"]]),
      g("receiving", ["REC", "YDS", "TD"], [["Runner B", "3", "22", "1"], ["Catcher B", "7", "1,134", "0"]])] };
  eq(U.topPerformers(box).map((p) => [p.label, p.value, p.name, p.side]), [["Pass yds", 331, "Passer A", "away"], ["Rush yds", 101, "Runner B", "home"], ["Rec yds", 1134, "Catcher B", "home"], ["Scrimmage TD", 3, "Runner B", "home"]],
    "the game's leaders across both teams; scrimmage touchdowns add rushing and receiving per player; thousands read");
  eq(U.topPerformers(null), [], "no box score, no leaders");
  eq(U.passerLine(box.away), { name: "Passer A", jersey: null, cmp: "21/31", yds: "331", td: "3", int: "1", rtg: "121.8" });
  ok(U.passerLine([]) === null, "no passing table");
  eq([U.statValue("possessionTime", "24:59"), U.statValue("thirdDownEff", "3-10"), U.statValue("redZoneAttempts", "4-4"), U.statValue("totalPenaltiesYards", "8-86"), U.statValue("totalYards", "369"), U.statValue("totalYards", "--")],
    [1499, 0.3, 1, 8, 369, null], "possession in seconds, efficiencies as rates, penalties by count");
  const ks = U.keyTeamStats([{ key: "turnovers", label: "Turnovers", away: "1", home: "1" }, { key: "totalYards", label: "Total Yards", away: "369", home: "416" }, { key: "possessionTime", label: "Possession", away: "24:59", home: "35:01" }, { key: "odd", label: "Odd", away: "1", home: "2" }]);
  eq(ks.map((k) => [k.key, k.label, k.share == null ? null : +k.share.toFixed(3)]), [["totalYards", "Total yards", 0.47], ["possessionTime", "Possession", 0.416], ["turnovers", "Turnovers", 0.5]], "the compared stats in a fixed order, with the away side's share");
  const div = U.divisionTable(0, null);
  ok(div.length === 4 && div.every((r) => U.TEAMS[r.i].c === U.TEAMS[0].c && U.TEAMS[r.i].d === U.TEAMS[0].d) && div.every((r, k) => k === 0 || div[k - 1].pct >= r.pct), "a division's four teams, best record first");
}

// ---- NFL TV (DEC-022) ----
{
  const A = "aaaaaaaaaa1", B = "aaaaaaaaaa2", Cc = "aaaaaaaaaa3";
  eq(U.tvQueue([A, "bad id", B, A, "x\"><script>", 42, Cc], { [B]: 1 }), [A, Cc], "well-formed ids, each once, minus those known not to play here");
  ok(U.tvQueue(null).length === 0 && U.tvQueue("nope").length === 0, "nothing to play from a malformed reel");
  eq(U.tvStep([A, B, Cc], -1, {}), 0, "the first video first");
  eq(U.tvStep([A, B, Cc], 0, { [B]: 1 }), 2, "a video that will not play here is skipped");
  eq(U.tvStep([A, B, Cc], 2, {}), 0, "after the last, round to the first");
  eq(U.tvStep([A, B, Cc], 1, { [Cc]: 1, [A]: 1 }), 1, "the only one left plays again");
  eq(U.tvStep([A, B, Cc], 0, { [A]: 1, [B]: 1, [Cc]: 1 }), -1, "none left: -1, and the panel shows links");
  eq(U.tvStep([], -1, {}), -1, "an empty reel has no next video");
  eq(U.tvVars(false, true), { autoplay: 1, mute: 1, playsinline: 1, rel: 0 }, "by itself: muted");
  eq(U.tvVars(true, true).mute, 0, "started by a tap: with sound");
  eq(U.tvVars(false, false).autoplay, 0, "out of view: loaded, not started");
  ok(U.tvInView(0.51, 360, 203, false) && U.tvInView(1, 200, 200, false), "more than half on screen, at least 200 by 200: may start by itself");
  ok(!U.tvInView(0.5, 360, 203, false) && !U.tvInView(1, 360, 199, false) && !U.tvInView(1, 199, 300, false) && !U.tvInView(1, 360, 203, true),
    "not at exactly half, not under 200 pixels either way, not while the page is hidden (YouTube's Required Minimum Functionality)");
  ok(U.tvNotYetLive(-1, true) && U.tvNotYetLive(5, true), "a live stream that has not begun (shown as \"Live in 4 hours\")");
  ok(!U.tvNotYetLive(-1, false) && !U.tvNotYetLive(1, true) && !U.tvNotYetLive(3, true) && !U.tvNotYetLive(2, true) && !U.tvNotYetLive(-1, undefined),
    "not a video waiting for a tap, nor a live stream playing, loading or paused by the viewer");
  ok([100, 101, 150].every(U.tvLasting) && ![2, 5, 153, undefined, "150"].some(U.tvLasting), "remembered only when the owner refuses this site or the video is gone");
  eq(U.tvRemember([A, "junk", B], [A, Cc]), [B, A, Cc], "each once, newest last, junk dropped");
  const many = Array.from({ length: 70 }, (_, k) => ("v" + String(k).padStart(10, "0")).slice(0, 11));
  eq(U.tvRemember(many, [A]).length, 60, "at most 60 remembered");
  eq(U.tvRemember(many, [A]).slice(-1)[0], A, "the oldest go first");
  const env = { wide: true, reducedMotion: false, saveData: false, off: false, blocked: false, closed: false, count: 3 };
  ok(U.tvAutoplay(env), "a wide screen with nothing against it starts by itself");
  for (const k of ["reducedMotion", "saveData", "off", "blocked", "closed"]) ok(!U.tvAutoplay(Object.assign({}, env, { [k]: true })), "never by itself when " + k);
  ok(!U.tvAutoplay(Object.assign({}, env, { wide: false })) && !U.tvAutoplay(Object.assign({}, env, { count: 0 })) && !U.tvAutoplay(null), "not on phones, not with nothing to play");
  const tvPayload = JSON.parse(JSON.stringify(live));
  const vids = (tvPayload.media && tvPayload.media.videos) || [];
  if (vids.length >= 2) {
    tvPayload.media.reel = [vids[1].videoId, vids[0].videoId, vids[1].videoId, "zzzzzzzzzzz"];
    if (vids.length >= 3) { tvPayload.media.videos[2].embedUrl = "https://evil.example/embed/x"; tvPayload.media.reel.push(vids[2].videoId); }
    const mm = U.buildModel(tvPayload).media;
    ok(vids.length < 3 || !mm.reel.some((v) => v.videoId === vids[2].videoId), "a reel video without an allowed player address is left out");
    eq(mm.reel.map((v) => v.videoId), [vids[1].videoId, vids[0].videoId].filter((id) => mm.videos.some((v) => v.videoId === id && v.embed)), "the reel keeps the payload's order, once each, only known videos with an embed address");
  }
  ok(U.buildModel(Object.assign({}, live, { media: Object.assign({}, live.media || {}, { reel: "nope" }) })).media.reel.length === 0, "a malformed reel is empty");
}

// ---- recent finals: a result the build does not have yet still counts after the week moves on ----
{
  const g0 = E.GAMES[0], A0 = E.TM[g0[2]].a, H0 = E.TM[g0[3]].a;
  const pay = { v: 1, generatedAt: "2026-11-24T05:00:00Z", season: 2026, week: g0[1] + 1, sources: {}, games: [], events: [],
    recentFinals: [{ id: "x1", gid: g0[0], week: g0[1], kickoff: "2026-11-24T01:15:00Z", away: A0, home: H0, awayScore: 20, homeScore: 22, source: "espn-scoreboard" },
      { id: "x2", gid: "2025_01_A_B", week: 1, kickoff: "2026-09-10T00:00:00Z", away: "NYG", home: "DAL", awayScore: 7, homeScore: 3, source: "nflverse-games" },
      { id: "x3", away: "XXX", home: H0, awayScore: 1, homeScore: 2 }, { id: "x4", away: A0, home: H0, awayScore: -1, homeScore: 2 }] };
  const RM = U.buildModel(pay);
  ok(RM.recentFinals.length === 1 && RM.recentFinals[0].gi === 0 && RM.recentFinals[0].state === "post" && RM.recentFinals[0].homeScore === 22, "only a final the engine still simulates, checked again");
  ok(U.resultGames(RM).length === RM.games.length + 1 && RM.gameByKey[g0[0]] === RM.recentFinals[0], "counted with this week's games and findable by its id");
  const inp = U.feedInputs(RM, { origin: "live", fetchedAt: Date.now(), fails: 0 }, Date.now());
  ok(inp.picks[0] === 2 && inp.finals === 1, "the simulation takes the home win as a result");
  const rec = U.recordOf(g0[3], RM), base = U.recordOf(g0[3], U.buildModel(Object.assign({}, pay, { recentFinals: [] })));
  ok(rec.w === base.w + 1 && rec.feed === 1, "the team's record includes it");
  const both = U.buildModel(Object.assign({}, pay, { games: [{ id: "g1", gid: g0[0], week: g0[1], kickoff: "2026-11-24T01:15:00Z", away: A0, home: H0, state: "post", awayScore: 20, homeScore: 22, period: 4, clock: "0:00", source: "espn-scoreboard", venue: {} }] }));
  ok(both.recentFinals.length === 0 && U.feedInputs(both, {}, Date.now()).finals === 1, "never counted twice when this week's games already have it");
  // the page showing the final's own week from its schedule: a placeholder for the game must not hide the final
  const same = U.buildModel(Object.assign({}, pay, { week: g0[1] }));
  ok(same.games.some((x) => x.gi === 0 && !x.fromFeed) && same.recentFinals.length === 1 && same.gameByKey[g0[0]] === same.recentFinals[0] && U.feedInputs(same, {}, Date.now()).picks[0] === 2,
    "a schedule placeholder does not hide the final, and the lookup finds the final");
}

// ---- who is favored, by how much (game cards) ----
{
  const cin = idx("CIN"), was = idx("WAS");
  const a = U.winSplit(0.28, cin, was);
  ok(Math.abs(a.away - 0.72) < 1e-9 && a.home === 0.28 && a.fav === cin && a.text === "CIN favored, 72%", "the away team favored");
  const b = U.winSplit(0.85, cin, was);
  ok(b.fav === was && b.text === "WAS favored, 85%", "the home team favored");
  const c = U.winSplit(0.504, cin, was);
  ok(c.fav === null && c.text === "Even: 50% each", "a game both round to 50% has no favorite");
  ok(U.winSplit(0.996, cin, was).text === "WAS favored, >99%" && U.winSplit(0.506, cin, was).text === "WAS favored, 51%", "the page's percent rules");
  ok([null, undefined, NaN, -0.1, 1.2].every((v) => U.winSplit(v, cin, was) === null), "no chance (a final, or bad data): nothing shown");
}

// ---- model events (F22) ----
{
  eq([U.builtDay("Nov. 23, 2026"), U.builtDay("Sept. 3, 2026"), U.builtDay("May 1, 2026"), U.builtDay("yesterday"), U.builtDay(null)],
    [Date.UTC(2026, 10, 23), Date.UTC(2026, 8, 3), Date.UTC(2026, 4, 1), null, null], "the build's date as a day");
  const DAY = Date.UTC(2026, 10, 25), buf = idx("BUF"), nyg = idx("NYG"), mia = idx("MIA");
  const PV = { date: "2026-11-24", sims: 20000, teams: E.TM.map((t) => t.a), playoffs: E.TM.map(() => 0.5) };
  const now = E.TM.map(() => 0.5); now[buf] = 0.57; now[nyg] = 0.52; now[mia] = 0.465;
  // an old forecast: chances only, no split
  const old = U.playoffMoveEvents(PV, { unavailable: "old", now, n: 20000 }, DAY);
  eq(old.map((e) => e.teams[0]), [buf, mia], "moves of 3 points or more beyond noise; 2 points is left out");
  const eb = old[0];
  eq(eb.title, "Bills playoff chance 50% → 57% (+7 points) since the forecast saved on Nov 24", "the move in words, no split without one");
  ok(eb.type === "playoff_move" && eb.subtype === "up" && eb.origin === "model" && eb.dateOnly === true && eb.ts === DAY && eb.url === null && eb.publisher === "This page's simulation" && eb.importance <= 65 && eb.importance >= 40,
    "a dated model estimate, never breaking");
  eq(U.playoffMoveEvents(Object.assign({}, PV, { sims: 1000 }), { unavailable: "old", now, n: 1000 }, DAY).map((e) => e.teams[0]), [buf], "small runs: a 3.5-point move is inside the noise");
  // a version-2 comparison: the split names the two biggest parts
  const split = { teams: E.TM.map((t, i) => ({ team: i, was: 0.5, now: now[i], total: now[i] - 0.5, own: i === buf ? 0.02 : 0, others: i === buf ? 0.04 : now[i] - 0.5, lines: i === buf ? 0.012 : 0, ratings: i === buf ? -0.004 : 0, rest: i === buf ? 0.002 : 0 })), n: 20000 };
  eq(U.playoffMoveEvents(PV, split, DAY)[0].title, "Bills playoff chance 50% → 57% (+7 points) since the forecast saved on Nov 24: other teams' results +4, own results +2", "the two biggest parts named, biggest first");
  eq(U.playoffMoves(PV, null), [], "no comparison run: nothing");
  // model and market
  const mg = U.marketGapEvents(DAY, null), dg = U.disagreementGames();
  ok(mg.length === dg.length && mg.every((e) => e.type === "model" && e.origin === "model" && e.gameId && e.teams.length === 2 && e.importance <= 65 && /^Model and market disagree on [A-Z]{2,3} at [A-Z]{2,3}: the ratings give the /.test(e.title)),
    "one event per game where the ratings and the line differ by 8 points or more (" + mg.length + " now)");
  if (dg.length) {
    const g0 = E.GAMES[dg[0].gi], fakeM = { gameByKey: { [g0[0]]: { state: "post" } } };
    ok(U.marketGapEvents(DAY, fakeM).length === dg.length - 1, "a game the feed shows as started or over is left out");
  }
  // in the model: replaced, never duplicated, in feed order, and never the top story
  const M0 = U.buildModel(live), base = M0.events.length;
  const M1 = U.withModelEvents(M0, { unavailable: "old", now, n: 20000 }), M2 = U.withModelEvents(M1, { unavailable: "old", now, n: 20000 });
  const nModel = (M) => M.events.filter((e) => e.origin === "model").length;
  ok(nModel(M1) >= mg.length && M2.events.length === M1.events.length && M1.events.length - base === nModel(M1), "added once; a second pass replaces them");
  ok(M1.events.every((e, k, a) => k === 0 || (a[k - 1].before != null ? 1 : 0) <= (e.before != null ? 1 : 0)), "items with unknown times stay last");
  ok(U.withModelEvents(M0, { unavailable: "error" }).events.filter((e) => e.type === "playoff_move").length === 0, "a failed run gives no moves");
  const top = U.topEvent(M1.events);
  ok(!top || top.origin !== "model", "a model estimate is never the biggest development");
  ok(U.topEvent([Object.assign({}, eb, { importance: 99 })]) === null, "even with a high score");
}

// ---- what the feed had between two looks at a line ----
{
  const T0 = Date.parse("2026-11-23T12:00:00Z"), H = 3600000, mia = idx("MIA"), buf = idx("BUF"), nyg = idx("NYG");
  const LL = [{ at: null, open: true, source: "espn-scoreboard", spread: -11.5, total: 47.5 }, { at: T0, source: "espn-scoreboard", spread: -14.5, total: 47.5 },
    { at: T0 + 2 * H, source: "espn-scoreboard", spread: -15, total: 47.5 }, { at: T0 + 6 * H, source: "espn-scoreboard", spread: -15, total: 44.5 }, { at: T0 + 7 * H, source: "nflverse-games", spread: -9, total: 40 }];
  const ev = (id, type, ts, teams, importance, extra) => Object.assign({ id, type, ts, teams, importance, title: id, url: null, publisher: "x", before: null, dateOnly: false }, extra || {});
  const EVS = [ev("qb-out", "injury", T0 - 5 * H, [mia], 70), ev("old", "news", T0 - 8 * 86400000, [mia], 90), ev("other-team", "news", T0 - H, [nyg], 99),
    ev("unknown-time", "news", T0 - H, [buf], 99, { before: T0 - 2 * H }), ev("a-score", "game", T0 - H, [buf], 99), ev("wind", "weather", T0 + 4 * H, [buf], 50), ev("day-only", "news", T0 + 3 * H, [buf], 60, { dateOnly: true })];
  const BL = U.betweenLooks(LL, EVS, [mia, buf]);
  eq(BL.map((m) => [m.dSpread, m.dTotal, m.openWindow]), [[0, -3, false], [-3, 0, true]], "big moves only, from the main source, newest first");
  eq(BL[1].events.map((e) => e.id), ["qb-out"], "the opening-line window is the 7 days before: older items, other teams, unknown times and game events left out");
  eq(BL[0].events.map((e) => e.id), ["wind"], "the later move gets what came between its own two looks; a date-only item is left out");
  eq(U.betweenLooks(LL.slice(0, 1), EVS, [mia, buf]), [], "one look: nothing to compare");
  eq(U.betweenLooks([{ at: T0, source: "s", spread: -3 }, { at: T0 + H, source: "s", spread: -3.5 }], EVS, [mia, buf]), [], "a small move is not listed");
}

// ---- line history (F23) ----
const LH = U.normLines({ lines: {
  g1: [{ at: null, open: true, source: "espn-scoreboard", provider: "DraftKings", spread: -11.5, total: 47.5 }, { at: "2026-11-20T12:00:00Z", source: "espn-scoreboard", provider: "DraftKings", spread: -14.5, total: 45.5 },
    { at: "2026-11-21T12:00:00Z", source: "espn-scoreboard", provider: "DraftKings", spread: -15, total: 45.5 }, { at: "2026-11-21T12:00:00Z", source: "nflverse-games", spread: -14 },
    { at: "not a time", source: "x", spread: 1 }, { at: null, source: "x", spread: 2 }, { at: "2026-11-21T12:00:00Z", source: "y" }],
  g2: "nonsense" } });
ok(LH.g1.length === 4 && !LH.g2, "bad entries dropped: no time without being an opening line, no line at all, not a list");
const lhText = U.lineHistoryText(LH.g1, "BUF");
ok(/^Line history, BUF spread \(DraftKings\): open −11\.5 → .+ −14\.5 ▲ → .+ −15\. Net move −3\.5 points, toward BUF\. ▲ marks a move of 1\.5 points or more/.test(lhText), "the main source's series in words, big moves marked: " + lhText);
ok(U.lineHistoryText(LH.g1.slice(0, 1), "BUF") === null && U.lineHistoryText(null, "BUF") === null, "nothing to say with fewer than two points");

// ---- line movement (19-linechart.js): the home team's win chance over time, with what the feed carried ----
{
  ok(LH.g1.every((o) => "homeProb" in o && o.homeProb === null), "a line look with no win chance keeps a blank, not a zero");
  const withP = U.normLines({ lines: { g: [{ at: "2026-12-01T05:00:00Z", source: "odds-api", spread: 6, homeProb: 0.297 }, { at: "2026-12-02T05:00:00Z", source: "odds-api", spread: 6.5, homeProb: 1.4 }] } }).g;
  ok(withP[0].homeProb === 0.297 && withP[1].homeProb === null, "the win chance is kept when it is a real probability");
  const T = (s) => Date.parse(s), nowL = T("2026-12-04T15:00:00Z");
  const trail = [["2026-11-25", 0.283], ["2026-11-27", 0.282], ["2026-11-30", 0.307], ["2026-12-03", 0.281], ["2026-12-09", 0.5], ["bad", 0.3], ["2026-12-01", 7]];
  const hist = [{ at: T("2026-12-01T05:51:00Z"), source: "odds-api", homeProb: 0.297 }, { at: T("2026-12-04T04:27:00Z"), source: "odds-api", homeProb: 0.276 },
    { at: T("2026-12-02T02:49:00Z"), source: "nflverse-games", homeProb: 0.286 }, { at: T("2026-12-04T14:57:00Z"), source: "nflverse-games", homeProb: 0.273 }, { at: null, open: true, source: "nflverse-games", homeProb: 0.3 }, { at: T("2026-12-03T00:00:00Z"), source: "odds-api", homeProb: null }];
  const ev = (ts, over) => Object.assign({ type: "news", ts: T(ts), teams: [3], title: "t " + ts, publisher: "P", url: "https://example.test/x", importance: 40 }, over || {});
  const evs = [ev("2026-11-27T22:45:00Z", { importance: 67, title: "Starter ruled out" }), ev("2026-11-30T00:40:00Z", { type: "game", importance: 45 }), ev("2026-11-20T00:00:00Z", { importance: 99 }), ev("2026-12-02T00:00:00Z", { teams: [9] }),
    ev("2026-12-01T00:00:00Z", { type: "weather", importance: 90 }), ev("2026-12-01T12:00:00Z", { dateOnly: true, importance: 90 }), ev("2026-12-03T12:00:00Z", { url: "javascript:alert(1)", importance: 50 })];
  const m = U.lineMovement(trail, hist, evs, [3, 4], nowL);
  eq(m.series.map((s) => [s.id, s.points.length]), [["one", 5], ["many", 2]], "daily points, then only the timed one-book looks after the last daily point; the median series beside it");
  ok(m.series[0].points.every((p, k, a) => k === 0 || a[k - 1].t < p.t) && m.series[0].points[4].v === 0.273, "points are in time order and a future-dated or malformed daily point is dropped");
  eq(m.events.map((e) => [e.n, e.title]), [[1, "Starter ruled out"], [2, "t 2026-11-30T00:40:00Z"], [3, "t 2026-12-03T12:00:00Z"]], "items about either team inside the period, numbered in time order; other teams, other periods, weather and undated items left out");
  ok(m.events[2].url === null && m.events[0].url === "https://example.test/x", "only https links are kept");
  ok(Math.abs(m.change - (0.273 - 0.283)) < 1e-9 && m.top.v === 0.307 && m.low.v === 0.273, "net change, high and low come from the one-book series");
  const txt = U.lineMovementText(m, "Giants");
  ok(/a 28% chance to win on Nov 25 and 27% at the latest look \(Dec 4\), 1 point away from the Giants\./.test(txt) && /ranged from 27% \(Dec 4\) to 31% \(Nov 30\)/.test(txt), "the movement in words: " + txt);
  ok(U.lineMovement([["2026-12-03", 0.28]], [], evs, [3, 4], nowL) === null && U.lineMovement(null, null, null, [3, 4], nowL) === null, "fewer than two looks: nothing to draw");
  const flat = U.lineMovement([["2026-12-01", 0.5], ["2026-12-03", 0.5]], [], [], [3, 4], nowL);
  ok(/so little net change\.$/.test(U.lineMovementText(flat, "Giants")) && flat.events.length === 0 && flat.series.length === 1, "a flat line says so; no items is an empty list, not an error");
  const many = U.lineMovement(trail, hist, Array.from({ length: 20 }, (_, k) => ev("2026-12-0" + (1 + k % 3) + "T0" + (k % 9) + ":00:00Z", { importance: k })), [3, 4], nowL);
  ok(many.events.length === 8 && many.events.every((e) => e.importance >= 12), "at most eight items, the most prominent ones");
  const pick = U.lineMovement(trail, hist, Array.from({ length: 9 }, (_, k) => ev("2026-12-02T0" + k + ":00:00Z", { importance: 60, title: "Roster note " + k })).concat([ev("2026-12-01T10:00:00Z", { importance: 50, title: "Team names its starter at quarterback" }), ev("2026-12-01T11:00:00Z", { type: "injury", importance: 35, title: "Passer listed" })]), [3, 4], nowL);
  ok(pick.events.some((e) => /starter at quarterback/.test(e.title)) && pick.events.some((e) => e.type === "injury"), "injury reports and quarterback headlines are kept ahead of routine items of slightly higher importance");
}

// ---- reports from named reporters (DEC-035): labelled as reported claims ----
{
  const nowR = Date.parse("2026-12-04T15:00:00Z"), rev = (over, rep) => Object.assign({ type: "news", ts: nowR - 3600e3, teams: [3], title: "t", importance: 80, data: rep === null ? {} : { report: Object.assign({ reporter: "Adam Schefter", outlet: "ESPN", how: "byline", claim: "out" }, rep || {}) } }, over || {});
  const l = U.reportLabel(rev());
  ok(l.text === "Report: Adam Schefter \u00b7 player out" && /^Written by Adam Schefter \(ESPN\)\. A reported claim, not an official designation/.test(l.title), "the label names the reporter and says it is a claim");
  ok(U.reportLabel(rev({}, { how: "credited", claim: null })).text === "Report: Adam Schefter" && /^The headline credits/.test(U.reportLabel(rev({}, { how: "credited" })).title), "a credit is worded as a credit; no claim, no claim words");
  ok(U.reportLabel(rev({}, null)) === null && U.reportLabel({ data: { report: { reporter: 5 } } }) === null && U.reportLabel(null) === null && U.reportLabel(rev({}, { claim: "constructor" })).claim === null, "no report, a malformed one or an unknown claim word is not labelled as a claim");
  const list = [rev({ title: "old", ts: nowR - 9 * 86400e3 }), rev({ title: "move" }, { claim: "move" }), rev({ title: "other team", teams: [9] }), rev({ title: "plain" }, null), rev({ title: "newer", ts: nowR - 60e3 }, { claim: "returning" }), rev({ title: "out" })];
  eq(U.teamReports(list, 3, nowR, 7).map((e) => e.title), ["newer", "out"], "a team's reports about availability from the last week, newest first; roster moves, other teams, old and unlabelled items left out");
  eq(U.filterFeed(list, ["report"], "season", nowR, "").map((e) => e.title).sort(), ["move", "newer", "old", "other team", "out"], "the Reports filter keeps every labelled report and nothing else");
}

// ---- estimated event times (data.tsEstimated): flagged, with the gap when the feed gives one ----
ok(U.estimateNote({ data: {} }) === null && U.estimateNote({}) === null && U.estimateNote(null) === null && U.estimateNote({ data: { tsEstimated: "yes" } }) === null, "only a real estimate flag counts");
ok(U.estimateNote({ data: { tsEstimated: true } }) === "Estimated time.", "an estimate without a gap");
ok(/^Estimated time: this happened between .+ and .+, when the server next checked\.$/.test(U.estimateNote({ data: { tsEstimated: true, between: ["2026-11-22T17:50:00Z", "2026-11-22T18:12:00Z"] } })), "an estimate with the gap it fell in");
ok(U.estimateNote({ data: { tsEstimated: true, between: ["x", "y"] } }) === "Estimated time.", "a malformed gap is ignored");

// ---- hosts that refuse outside media (claude.ai's artifact viewer): refusals switch videos and episodes to links ----
const cspv = (d, uri) => ({ effectiveDirective: d, blockedURI: uri });
[cspv("img-src", "https://i.ytimg.com/vi/fxVideo0001/mqdefault.jpg"), cspv("img-src", "https://i.ytimg.com"), cspv("frame-src", "https://www.youtube-nocookie.com/embed/fxVideo0001"),
  cspv("child-src", "https://www.youtube.com"), cspv("media-src", OMNY), cspv("media-src", "https://pdrl.fm/abcd/traffic.omny.fm/x"), cspv("media-src", "https://www.podtrac.com/pts/redirect.mp3/x"),
  cspv("media-src", "https://claritaspod.com/measure/x"), { violatedDirective: "default-src 'self'", blockedURI: "https://i.ytimg.com/vi/x/mq.jpg" }, { effectiveDirective: "img-src", blockedURL: "https://i.ytimg.com/x" }]
  .forEach((e) => ok(U.isMediaBlock(e) === true, "a refusal of " + (e.effectiveDirective || e.violatedDirective) + " for " + (e.blockedURI || e.blockedURL) + " switches media to links"));
[cspv("img-src", "https://evil.example/x.png"), cspv("img-src", "https://ytimg.com.evil.example/x"), cspv("img-src", "https://notyoutube.com/x"), cspv("script-src", "https://www.youtube.com/iframe_api"),
  cspv("connect-src", "https://i.ytimg.com/x"), cspv("img-src", "inline"), cspv("img-src", ""), {}, null, "img-src", cspv("style-src", "https://omny.fm/x")]
  .forEach((e, k) => ok(U.isMediaBlock(e) === false, "refusal " + k + " (another host, another kind of resource, or malformed) changes nothing"));
const vPlay = { embed: "https://www.youtube-nocookie.com/embed/fxVideo0001", url: "https://www.youtube.com/watch?v=fxVideo0001" };
eq([U.videoAction(vPlay, false), U.videoAction(vPlay, true), U.videoAction({ embed: null, url: vPlay.url }, false), U.videoAction({ embed: vPlay.embed, url: null }, true), U.videoAction({}, false)],
  ["play", "link", "link", "text", "text"], "videos play in the page unless the host blocks players; then they link to YouTube, or show as text with no link");
const pPlay = { audio: OMNY, url: "https://omny.fm/shows/fixture/ep-1" };
eq([U.podcastAction(pPlay, false), U.podcastAction(pPlay, true), U.podcastAction({ audio: OMNY, url: null }, true), U.podcastAction({ audio: null, url: pPlay.url }, false), U.podcastAction({}, true)],
  ["play", "page", "file", "page", "none"], "episodes play in the page unless the host blocks audio; then the episode page, else the feed's own audio file");

// ---- [S-C time machine] replaying the feed as of an earlier moment (src/universe/18-history.js); synthetic events only ----
{
  const T0 = Date.parse("2025-11-22T18:00:00Z"), HR = 3600e3, isoAt = (h) => new Date(T0 + h * HR).toISOString();
  // tsH: when it happened, seenH: when this system first saw it (hours from T0; null = no first-seen time recorded)
  const rawEv = (id, tsH, seenH, teams, extra) => Object.assign({ id, type: "news", ts: isoAt(tsH), teams, title: "Synthetic " + id, url: "https://example.test/" + id,
    source: "rss-fixture", publisher: "Fixture", importance: 50, confidence: 0.7, sourceCount: 1, sources: [] }, seenH == null ? {} : { seenAt: isoAt(seenH) }, extra || {});
  const rawList = [rawEv("seen-before", -3, -2, ["NYG"]), rawEv("happened-before-seen-after", -5, 1, ["DAL"]), rawEv("old", -30, -29, ["BUF"]), rawEv("later", 2, 2, ["NYG"]),
    rawEv("no-seen", -4, null, ["NYG"]), rawEv("seen-at-T", -1, 0, ["PHI"]), rawEv("afc", -3, -2, ["BUF"], { importance: 90 })];
  const evs = U.historyEvents(null, [], rawList, []), ids = (l) => l.map((e) => e.id).sort();

  // asOf in the URL: strict form, canonical minute, nothing malformed, nothing in the future
  const nowT = T0 + 10 * HR;
  eq(U.parseAsOf("2025-11-22T18:00Z", nowT), "2025-11-22T18:00Z", "a UTC minute is a valid replay time");
  eq([U.parseAsOf("2025-11-22T18:00:59Z", nowT), U.parseAsOf("2025-11-22T18:00:59.999Z", nowT)], ["2025-11-22T18:00Z", "2025-11-22T18:00Z"], "seconds are dropped, never rounded up");
  ok(U.asOfMs("2025-11-22T18:00Z") === T0 && U.toAsOf(T0 + 59999) === "2025-11-22T18:00Z", "the canonical form converts to and from milliseconds");
  ["2025-11-22", "2025-11-22T18:00", "2025-11-22T18:00+01:00", "2025-11-22 18:00Z", "2025-02-31T10:00Z", "2025-11-22T25:00Z", "2025-13-01T00:00Z", "1999-12-31T23:59Z", "yesterday", "", " 2025-11-22T18:00Z",
    "2025-11-22T18:00Z<script>", "2025-11-22T18:00Z\n", "1763834400000", 1763834400000, null, undefined, {}, ["2025-11-22T18:00Z"]]
    .forEach((v) => ok(U.parseAsOf(v, nowT) === null, "malformed replay time dropped: " + JSON.stringify(v)));
  ok(U.parseAsOf(U.toAsOf(nowT + 60e3), nowT) === null && U.parseAsOf("2999-01-01T00:00Z") === null, "a replay time in the future is dropped");
  ok(U.parseAsOf(U.toAsOf(nowT), nowT) === U.toAsOf(nowT), "the present minute is allowed");
  const allowT = Object.assign({ now: nowT }, allow);
  eq(U.parseUrlState("?asOf=2025-11-22T18:00Z&timeRange=24h", allowT), { timeRange: "24h", asOf: "2025-11-22T18:00Z" }, "?asOf= is read from the URL");
  eq(U.parseUrlState(U.serializeUrlState({ asOf: "2025-11-22T18:00Z", focus: "NYG" }, defaults), allowT), { focus: "NYG", asOf: "2025-11-22T18:00Z" }, "asOf round-trips through the URL beside the focus");
  eq(U.serializeUrlState(Object.assign({ asOf: null }, defaults), defaults), "", "no replay leaves the URL clean");
  eq([U.parseUrlState("?asOf=2025-11-22T18%3A00Z", allowT).asOf, U.parseUrlState("?asOf=2025-11-23T09:00Z", allowT).asOf, U.parseUrlState("?asOf=now", allowT).asOf, U.parseUrlState("?asOf=", allowT).asOf],
    ["2025-11-22T18:00Z", undefined, undefined, undefined], "an encoded colon is fine; a future or malformed asOf is dropped");
  eq([U.initialState("?asOf=2025-11-22T18:00Z", {}).asOf, U.initialState("?asOf=2999-01-01T00:00Z", {}).asOf, U.initialState("?asOf=%3Cscript%3E", {}).asOf, U.initialState("", {}).asOf],
    ["2025-11-22T18:00Z", null, null, null], "the page starts in a replay only for a valid past asOf; otherwise now");
  ok(U.initialState("?asOf=2025-11-22T18:00Z&focus=NFC-EAST&timeRange=24h", {}).focus === "NFC-EAST", "asOf sits beside focus and time range in the initial state");

  // the leakage rule: shown only if first seen at or before T; the event time alone never qualifies
  const at = U.replayFilter(evs, T0);
  eq(ids(at.events), ["afc", "old", "seen-at-T", "seen-before"], "shown at T: exactly the items first seen at or before T");
  ok(evs.some((e) => e.id === "happened-before-seen-after" && e.ts < T0 && e.seen > T0) && !at.events.some((e) => e.id === "happened-before-seen-after"), "an item that happened before T but was first seen after T is hidden");
  eq([at.later, at.unknown], [2, 1], "two items first seen later are hidden; one with no first-seen time is left out and counted");
  ok(at.events.every((e) => e.seen <= T0), "nothing shown was seen after T");
  eq(ids(U.replayFilter(evs, T0 + 1 * HR).events).length, 5, "an hour later, the late-arriving item has arrived");
  eq([U.replayFilter(evs, T0 - 100 * HR).events.length, U.replayFilter(evs, NaN).events.length, U.replayFilter(null, T0).events.length, U.replayFilter([null, {}, { seen: "x" }], T0).unknown], [0, 0, 0, 3], "before the record, a bad time, no list and malformed items all show nothing");

  // ranges count back from T, not from the real now
  eq(ids(U.replayWindow(evs, T0, "24h")), ["afc", "seen-at-T", "seen-before"], "24 hours means the 24 hours before T: the 30-hour-old item is out");
  eq(ids(U.replayWindow(evs, T0, "48h")), ["afc", "old", "seen-at-T", "seen-before"], "48 hours before T reaches it");
  eq(ids(U.replayWindow(evs, T0, "1h")), ["seen-at-T"], "the last hour before T");
  eq(U.filterByTime(U.replayFilter(evs, T0).events, "24h", T0 + 400 * HR), [], "the same items fall outside 24 hours counted from a later now, which is why T is the reference");
  ok(U.replayWindow(evs, T0, "season").length === 4 && U.replayWindow(evs, T0, "bogus").length === 4, "season keeps everything seen by T; an unknown range falls back to the default");

  // composition with focus, type chips and search
  eq(ids(U.focusEvents(U.replayWindow(evs, T0, "24h"), U.focusSet("NFC-EAST"))), ["seen-at-T", "seen-before"], "focus narrows the replay; the NFC East item seen later stays hidden");
  eq(ids(U.focusEvents(U.replayWindow(evs, T0, "48h"), U.focusSet("AFC"))), ["afc", "old"], "another focus, same replay");
  eq(ids(U.focusEvents(U.filterFeed(U.replayFilter(evs, T0).events, ["breaking"], "24h", T0, ""), U.focusSet("BUF"))), ["afc"], "feed chips, range from T and focus compose");
  eq(ids(U.filterFeed(U.replayFilter(evs, T0).events, [], "7d", T0, "giants")), ["seen-before"], "search composes with the replay");
  eq(U.tickerEvents(U.focusEvents(U.replayFilter(evs, T0).events, U.focusSet("NYG")), "24h", T0).map((e) => e.id), ["seen-before"], "the ticker reads the same replayed list");

  // the archive merge: one record per id, the earliest first-seen record wins whole
  const first = rawEv("dup", -6, -5, ["NYG"], { title: "As first recorded", sourceCount: 1 }), revised = rawEv("dup", -6, 3, ["NYG"], { title: "Revised later", sourceCount: 4 });
  const merged = U.mergeSeen([[revised, rawEv("solo", -1, -1, [])], [first, first], [null, "x", { title: "no id" }], "not a list"]);
  eq(merged.map((e) => e.id), ["dup", "solo"], "duplicates by id collapse; malformed entries are ignored");
  ok(merged[0].seenAt === isoAt(-5) && merged[0].title === "As first recorded" && merged[0].sourceCount === 1, "the earliest seenAt wins, with the record as it stood then");
  eq(U.mergeSeen([[first], [revised]])[0].title, "As first recorded", "whatever the order of the lists");
  eq(U.mergeSeen([[rawEv("t", 0, 1, [], { title: "first list" })], [rawEv("t", 0, 1, [], { title: "second list" })]])[0].title, "first list", "on a tie the earlier list is kept");
  eq(U.mergeSeen([[rawEv("m", 0, null, [])], [rawEv("m", 0, 2, [], { title: "has a seen time" })]])[0].title, "has a seen time", "a record with a first-seen time beats one without");
  eq([U.mergeSeen(null), U.mergeSeen([])], [[], []], "nothing in, nothing out");
  // the embedded archive: full records, and {id, seenAt} references into the snapshot beside it
  const snap = [rawEv("in-snap", -2, 4, ["DAL"], { title: "Body from the snapshot" })];
  const arc = { v: 1, events: [rawEv("arch-only", -8, -7, ["BUF"]), { id: "in-snap", seenAt: isoAt(-1) }, { id: "gone", seenAt: isoAt(-1) }, null, { seenAt: isoAt(-1) }] };
  eq(U.expandArchive(arc, snap).map((e) => [e.id, e.seenAt, e.title]), [["arch-only", isoAt(-7), "Synthetic arch-only"], ["in-snap", isoAt(-1), "Body from the snapshot"]], "a reference takes its body from the snapshot and its first-seen time from the archive; a dangling one is dropped, not invented");
  eq([U.expandArchive(null, snap), U.expandArchive({ v: 2, events: [] }, snap), U.expandArchive({ v: 1 }, snap)], [[], [], []], "a missing or unknown archive yields nothing");
  const all = U.historyEvents(arc, snap, [rawEv("in-snap", -2, 5, ["DAL"]), rawEv("live-only", -1, -0.5, ["NYG"]), { id: "bad", seenAt: isoAt(0) }], []);
  eq(ids(all), ["arch-only", "in-snap", "live-only"], "archive, snapshot and current payload merge into one list; a record with no title is skipped");
  ok(all.find((e) => e.id === "in-snap").seen === T0 - HR, "and the archive's earlier first-seen time is the one used");
  eq(ids(U.replayFilter(all, T0).events), ["arch-only", "in-snap", "live-only"], "so the item counts as seen at T although the live payload saw it later");
  const span = U.historySpan(all);
  ok(span.from === T0 - 7 * HR && span.to === T0 - 0.5 * HR && span.n === 3 && U.historySpan([]) === null && U.historySpan([{ seen: NaN }]) === null, "the record's span is its first and last first-seen times; an empty record has none");
  // the page's own curated news has a date but no first-seen time: left out of a replay and counted, unless the record has the same link
  const pageA = { id: "page-news-0", type: "news", ts: T0 - 40 * HR, tsMs: T0 - 40 * HR, seen: T0 - 40 * HR, teams: [], players: [], title: "Curated", url: "https://example.test/curated", origin: "page", dateOnly: true, importance: null };
  const pageB = Object.assign({}, pageA, { id: "page-news-1", url: "https://example.test/arch-only" });
  const withPage = U.historyEvents(arc, snap, [], [pageA, pageB]), rp = U.replayFilter(withPage, T0);
  ok(withPage.length === 3 && rp.unknown === 1 && !rp.events.some((e) => e.origin === "page"), "a dated-only curated item is never placed in the replay by its date; a duplicate link is dropped");
  ok(pageA.seen === T0 - 40 * HR, "and the model's own item is not altered");

  // wording: the banner says what is and is not replayed, where the record begins and what was left out
  eq(U.replayRangePhrase("7d", null), "in the last 7 days", "the usual range wording when not replaying");
  eq([U.replayRangePhrase("7d", "Nov 22, 1:00 PM"), U.replayRangePhrase("season", "Nov 22, 1:00 PM")], ["in the 7 days before Nov 22, 1:00 PM", "this season up to Nov 22, 1:00 PM"], "ranges are worded from the replay time");
  const bt = U.replayBannerText({ when: "Sat, Nov 22, 1:00 PM EST", from: "Fri, Nov 21, 11:06 AM EST", shown: 4, unknown: 2, before: false });
  eq(bt.main, "Replaying the feed as of Sat, Nov 22, 1:00 PM EST", "the banner names the replay time");
  ok(/the intelligence feed, the ticker and the map's news, transaction and breaking badges/.test(bt.info) && /Not replayed, still current, because no dated copies of them exist: scores, lines, injuries, the simulation and playoff chances/.test(bt.info), "it lists what is replayed and what stays current");
  ok(/record begins Fri, Nov 21, 11:06 AM EST/.test(bt.info) && /4 items had been seen by then\./.test(bt.info) && /2 items with no recorded first-seen time are left out\./.test(bt.info), "it gives the record's start, the count seen and the count left out");
  const bt1 = U.replayBannerText({ when: "x", from: "y", shown: 0, unknown: 1, before: true });
  ok(/before the record begins, so nothing is shown/.test(bt1.info) && /1 item with no recorded first-seen time is left out/.test(bt1.info) && !/had been seen/.test(bt1.info), "a time before the record says so");
  ok(/No dated event record is available/.test(U.replayBannerText({ when: "x", from: null, shown: 0, unknown: 0 }).info), "and so does a page with no record");
  eq(U.feedEmptyText([], "24h", "", U.replayRangePhrase("24h", "Nov 22, 1:00 PM")), "No events in the 24 hours before Nov 22, 1:00 PM.", "the feed's empty message is worded from the replay time");
  eq(U.feedEmptyText([], "24h", ""), "No events in the last 24 hours.", "and unchanged otherwise");
}
// ==== S-D intelligence depth (src/universe/17-watch.js): watchlist alerts, what changed, conflicting reports. Self-contained block. ====
{
  const W = U.WATCH, T0 = Date.parse("2026-11-23T12:00:00Z"), MIN = 60e3, DAY = 24 * H, iBUF = idx("BUF"), iNYG = idx("NYG"), iKC = idx("KC");
  let seq = 0;
  const mk = (o) => Object.assign({ id: "t-" + (++seq), type: "news", ts: T0, seen: T0 + MIN, teams: [iBUF], title: "Item " + seq, url: null, publisher: "Pub", importance: 80, dateOnly: false, origin: "feed" }, o);
  const watching = (...abbrs) => U.sanitizeWatch({ since: T0, teams: abbrs.map((a) => ({ a, at: T0 })) });
  const base = watching("BUF");

  // -- first visit: the baseline is "now" and nothing alerts, then or later, for what was already there --
  const fresh = U.toggleWatch(U.emptyWatch(), "BUF", T0 - 10 * MIN), firstEvs = [mk({ seen: T0 - MIN }), mk({ seen: T0 + MIN })];
  const first = U.planAlerts(firstEvs, fresh, T0, {});
  eq([first.fired.length, first.merged.length, first.state.alerts.length, first.state.since], [0, 0, 0, T0], "first visit: the baseline becomes now and nothing alerts");
  eq(U.planAlerts(firstEvs, first.state, T0 + 5 * MIN, {}).fired.length, 0, "and what was on the page at the first visit never alerts afterwards");
  eq(U.planAlerts([mk({ seen: T0 - MIN })], base, T0 + MIN, {}).state, base, "an item first seen before the baseline is ignored and leaves the state untouched");

  // -- dedupe: once per event id, also after a reload --
  const e1 = mk({ title: "Bills place tackle on injured reserve", type: "transaction", importance: null });
  const r1 = U.planAlerts([e1], base, T0 + 2 * MIN, {});
  eq([r1.fired.length, r1.fired[0].team, r1.fired[0].count, r1.fired[0].title, r1.fired[0].read], [1, "BUF", 1, e1.title, false], "a new item for a watched team raises one alert carrying the source's own headline");
  const r2 = U.planAlerts([e1], r1.state, T0 + 30 * MIN, {});
  ok(r2.fired.length === 0 && r2.merged.length === 0 && r2.state === r1.state, "the same event id never alerts twice");
  const reloaded = U.sanitizeWatch(JSON.parse(JSON.stringify(r1.state)));
  eq(reloaded, r1.state, "the stored state survives a save and reload unchanged");
  eq(U.planAlerts([e1], reloaded, T0 + DAY, {}).fired.length, 0, "and the event stays silent after a reload");
  eq([U.unreadCount(r1.state), U.unreadCount(U.markRead(r1.state, r1.fired[0].id)), U.unreadCount(U.markRead(r1.state, "nope")), U.clearAlerts(r1.state).alerts.length], [1, 0, 1, 0], "unread count, mark read and clear");
  eq(U.alertText(r1.fired[0]).head, "New for the Bills: transaction", "a single alert names the team and the kind");

  // -- cooldown: a burst for one team is one alert that says how many --
  const burst = [mk({ importance: 72 }), mk({ type: "injury", importance: 30, title: "Lead by type alone" }), mk({ type: "qb_change", importance: 91, title: "Most important item" })];
  const b1 = U.planAlerts(burst, base, T0 + 2 * MIN, {});
  eq([b1.fired.length, b1.fired[0].count, b1.fired[0].title, b1.state.alerts.length], [1, 3, "Most important item", 1], "three items for one team in one pass collapse into one alert led by the most important");
  eq(U.alertText(b1.fired[0]).head, "3 new items for the Bills", "and the alert says how many");
  const b2 = U.planAlerts(burst.concat([mk({ type: "injury", importance: 20 })]), U.markRead(b1.state, null), T0 + 7 * MIN, {});
  eq([b2.fired.length, b2.merged.length, b2.state.alerts.length, b2.state.alerts[0].count, b2.state.alerts[0].read, b2.state.alerts[0].title], [0, 1, 1, 4, false, "Most important item"], "inside the cooldown a later item joins the same alert (count 4, unread again) without a new toast");
  const b3 = U.planAlerts([mk({ type: "injury" })], b2.state, T0 + 2 * MIN + W.COOLDOWN_MS, {});
  eq([b3.fired.length, b3.state.alerts.length, b3.state.alerts[0].count], [1, 2, 1], "after the cooldown the next item raises a new alert");
  const two = U.planAlerts([mk({ teams: [iBUF, iKC] }), mk({ teams: [iKC] }), mk({ teams: [iNYG] })], watching("BUF", "KC"), T0 + 2 * MIN, {});
  eq(two.fired.map((a) => [a.team, a.count]), [["BUF", 1], ["KC", 1]], "the cooldown is per team; an item tagged with two watched teams fires once; an unwatched team stays silent");

  // -- importance and type rules --
  eq([mk({ importance: W.MIN_IMPORTANCE - 1 }), mk({ importance: W.MIN_IMPORTANCE }), mk({ importance: null }), mk({ type: "game", importance: 45 }), mk({ type: "injury", importance: 5 }),
    mk({ type: "transaction", importance: null }), mk({ type: "qb_change", importance: null }), mk({ type: "weather", importance: 99 })].map(U.alertWorthy),
  [false, true, false, false, true, true, true, true], "injuries, quarterback changes and transactions always count; anything else needs the breaking score");
  ok(W.MIN_IMPORTANCE === U.BREAKING_MIN && W.TYPES.join() === "injury,qb_change,transaction", "the threshold is the feed's own breaking score");
  const quiet = U.planAlerts([mk({ importance: 40 }), mk({ type: "game", importance: 45 })], base, T0 + 2 * MIN, {});
  eq([quiet.fired.length, quiet.state.seen.length], [0, 2], "low-importance news raises nothing but is remembered as seen");

  // -- watching starts when the star is set; stale items stay silent --
  const eKC = mk({ teams: [iKC], type: "injury" }), unw = U.planAlerts([eKC], base, T0 + 2 * MIN, {});
  const starred = U.toggleWatch(unw.state, "KC", T0 + 3 * MIN);
  eq([unw.fired.length, U.planAlerts([eKC], starred, T0 + 4 * MIN, {}).fired.length], [0, 0], "an item seen before its team was starred does not alert once it is");
  eq(U.planAlerts([mk({ teams: [iKC], type: "injury", seen: T0 + 2 * MIN })], U.toggleWatch(base, "KC", T0 + 3 * MIN), T0 + 4 * MIN, {}).fired.length, 0, "nor does an unseen item first seen before the star");
  eq(U.planAlerts([mk({ teams: [iKC], type: "injury", seen: T0 + 5 * MIN })], starred, T0 + 6 * MIN, {}).fired.map((a) => a.team), ["KC"], "one first seen after the star does");
  ok(U.isWatched(starred, "KC") && !U.isWatched(U.toggleWatch(starred, "KC", T0), "KC") && U.toggleWatch(base, "XXX", T0) === base, "toggling stars and unstars; an unknown team is ignored");
  eq(U.planAlerts([mk({ type: "injury", ts: T0 - W.MAX_AGE_MS - H })], base, T0 + 2 * MIN, {}).fired.length, 0, "an item that happened more than a week ago is stale and does not alert, even when newly seen");

  // -- fixture data never alerts (and the same data without the fixture mark would) --
  const old = U.sanitizeWatch({ since: Date.parse("2026-11-20T00:00:00Z"), teams: [{ a: "NYG", at: Date.parse("2026-11-20T00:00:00Z") }] });
  const fx = U.planAlerts(MF.events, old, now, { fixture: MF.fixture });
  ok(MF.fixture === true && fx.fired.length === 0 && fx.state === old, "fixture data raises no alert and is not remembered");
  const nfx = U.planAlerts(M.events, old, now, { fixture: M.fixture });
  ok(M.fixture === false && nfx.fired.length === 1 && nfx.fired[0].team === "NYG" && nfx.fired[0].title === "Fixture QB One (QB) listed Out", "the same items without the fixture mark alert, led by the most important");

  // -- the seen set is bounded, and what leaves it cannot alert again --
  const many = []; for (let k = 0; k < W.SEEN_CAP + 100; k++) many.push(mk({ id: "bulk-" + k, type: "injury", seen: T0 + (k + 1) * 1000, ts: T0 }));
  const big = U.planAlerts(many, base, T0 + H, {});
  eq([big.state.seen.length, big.state.since, big.fired.length, big.fired[0].count], [W.SEEN_CAP, T0 + 100 * 1000, 1, W.SEEN_CAP + 100], "the seen set is capped; the baseline moves up to the newest id dropped");
  const again = U.planAlerts(many, big.state, T0 + 2 * H, {});
  ok(again.fired.length === 0 && again.merged.length === 0 && again.state === big.state, "ids dropped from the bounded set never alert again");
  let cap = base; for (let k = 0; k < W.ALERT_CAP + 5; k++) cap = U.planAlerts([mk({ type: "injury", seen: T0 + H + k })], cap, T0 + H + k * (W.COOLDOWN_MS + 1), {}).state;
  eq(cap.alerts.length, W.ALERT_CAP, "the alert list is bounded too");

  // -- the page's own dated news: keyed by link (its ids are list positions), counted through the end of its day --
  const pg = (id) => mk({ id, origin: "page", url: "https://example.com/story", type: "qb_change", importance: null, dateOnly: true, ts: Date.parse("2026-11-23T00:00:00Z"), seen: Date.parse("2026-11-23T00:00:00Z") });
  const pg1 = U.planAlerts([pg("page-news-0")], base, T0 + MIN, {});
  eq([pg1.fired.length, U.planAlerts([pg("page-news-1")], pg1.state, T0 + H, {}).fired.length], [1, 0], "a curated item dated today alerts once, and not again when its list position changes");

  // -- stored state is untrusted --
  eq(U.sanitizeWatch("x"), U.emptyWatch(), "garbage becomes an empty watchlist");
  const dirty = U.sanitizeWatch({ since: "soon", teams: [{ a: "BUF", at: 1 }, { a: "BUF", at: 2 }, { a: "constructor" }, { a: "XXX" }, null], seen: [["a", 1], ["a", 2], ["b", "x"], "c", ["d".repeat(999), 3]], cool: { BUF: 5, KC: 6, __proto__: 7 },
    alerts: [{ team: "BUF", at: 9, title: "t", url: "javascript:alert(1)", type: "bogus", count: -3 }, { team: "XXX", at: 9, title: "t" }, { team: "BUF", at: 9 }, null] });
  eq(dirty, { teams: [{ a: "BUF", at: 1 }], since: null, seen: [["a", 1]], cool: { BUF: 5 }, alerts: [{ id: "a9-BUF", team: "BUF", at: 9, count: 1, type: "news", title: "t", url: null, publisher: "", imp: null, ts: null, dateOnly: false, read: false }] },
    "unknown teams, duplicates, bad shapes and unsafe links are dropped from stored state");

  // -- visits --
  const poRec = { at: now - 3 * H, mode: 2, n: 10000, v: E.TM.map(() => 0.5) };
  eq(U.rollVisit(undefined, now), { last: now, prev: null, po: null, prevPo: null }, "a first visit has no earlier visit");
  eq(U.rollVisit({ last: now - 3 * H, po: poRec }, now), { last: now, prev: now - 3 * H, po: null, prevPo: poRec }, "coming back later makes the previous visit the baseline and keeps its simulation");
  eq(U.rollVisit({ last: now - 5 * MIN, prev: 123, po: poRec, prevPo: null }, now), { last: now, prev: 123, po: poRec, prevPo: null }, "a reload within the same visit keeps the earlier baseline");
  eq(U.rollVisit({ last: now + DAY, po: { at: 1, mode: 7, v: [] } }, now).prev, null, "a time from the future or a malformed record is not trusted");

  // -- what changed: grouping by type, in the window and the focus --
  const liveMetaWC = { has: true, origin: "live", generatedAt: now, fetchedAt: now, fails: 0, fixture: false };
  const wc = (o) => U.whatChanged(Object.assign({ win: "24h", now, visit: { prev: null }, events: M.events, focus: null, meta: liveMetaWC, sim: null, prev: E.D.prev, history: E.D.history }, o));
  const in24 = M.events.filter((e) => e.ts >= now - DAY && e.ts <= now + 5 * MIN), c24 = wc({});
  const countBy = (list) => { const o = {}; list.forEach((e) => { o[e.type] = (o[e.type] || 0) + 1; }); return o; };
  ok(in24.length > 3 && c24.events.state === "ok" && c24.events.total === in24.length, "24 hours: every event in the window is counted (" + in24.length + ")");
  eq(Object.fromEntries(c24.events.groups.map((g) => [g.type, g.count])), countBy(in24), "and grouped by type with the right counts");
  const order = ["qb_change", "injury", "transaction", "news", "odds_move", "game", "weather", "playoff_move", "model"];
  ok(c24.events.groups.every((g, k, a) => k === 0 || order.indexOf(a[k - 1].type) < order.indexOf(g.type)) && c24.events.groups.every((g) => g.top.length === Math.min(3, g.count) && g.top.every((e, k) => k === 0 || (g.top[k - 1].importance || -1) >= (e.importance || -1))),
    "groups come in a fixed order, each with its three most important items");
  eq([c24.scope.label, c24.scope.level, c24.since], ["NFL", "league", now - DAY], "no focus is labelled NFL");
  const cNYG = wc({ focus: "NYG" }), expNYG = in24.filter((e) => e.teams.includes(iNYG));
  eq([cNYG.scope.label, cNYG.scope.level, cNYG.events.total], ["New York Giants", "team", expNYG.length], "a focus narrows the events and is labelled");
  eq(Object.fromEntries(cNYG.events.groups.map((g) => [g.type, g.count])), countBy(U.focusEvents(in24, U.focusSet("NYG"))), "by the same rule as the rest of the page (focusEvents)");
  const cAFC = wc({ focus: "AFC", win: "7d" });
  ok(cAFC.scope.label === "AFC" && cAFC.events.total === U.focusEvents(M.events.filter((e) => e.ts >= now - 7 * DAY && e.ts <= now + 5 * MIN), U.focusSet("AFC")).length && cAFC.events.total < wc({ win: "7d" }).events.total, "a conference focus with the 7-day window composes the same way");

  // -- what changed: no dated data is said, not shown as zero --
  const cFirst = wc({ win: "visit", sim: { po: E.D.prev.playoffs, mode: 2, n: 1 } });
  eq([cFirst.since, cFirst.events.state, cFirst.events.total, cFirst.forecast.state, cFirst.forecast.why], [null, "no-baseline", 0, "no-baseline", "first-visit"], "since my last visit with no earlier visit: nothing to compare with, for events and forecast alike");
  const vPrev = now - 2 * H, cVisit = wc({ win: "visit", visit: { prev: vPrev } });
  eq(cVisit.events.total, M.events.filter((e) => (e.dateOnly ? e.seen + DAY - 1 : e.seen) > vPrev).length, "since my last visit counts what was first seen after it");
  ok(cVisit.events.total > 0 && cVisit.events.total < M.events.length, "which is some of the events, not all");
  const snapMeta = (age) => ({ has: true, origin: "snapshot", generatedAt: now - age, fetchedAt: null, fails: 0, fixture: false });
  eq([wc({ events: [], meta: snapMeta(3 * DAY) }).events.state, wc({ events: [], meta: snapMeta(2 * H) }).events.state, wc({ events: [], meta: snapMeta(2 * H) }).events.partial, wc({ events: [] }).events.state, wc({ events: [], meta: { has: false } }).events.state],
    ["not-covered", "none", true, "none", "no-feed"], "an empty window reads: snapshot older than the window, covered up to the snapshot, nothing new (live), or no feed at all");
  ok(wc({ meta: snapMeta(2 * H) }).events.state === "ok" && wc({ meta: snapMeta(2 * H) }).events.partial === true && c24.events.partial === false, "a snapshot inside the window is marked as covering only part of it");
  eq(wc({ meta: Object.assign({}, liveMetaWC, { fixture: true }) }).fixture, true, "fixture data is carried through for the label");

  // -- what changed: playoff movement against a dated forecast --
  ok(E.D.prev && E.D.prev.date === "2026-11-21" && E.D.history && E.D.history.po.length >= 2, "the pinned data carries a saved forecast dated Nov. 21 and a weekly history");
  const poNow = E.D.prev.playoffs.slice(); poNow[iNYG] = Math.max(0, poNow[iNYG] - 0.1); poNow[iKC] += poNow[iKC] > 0.5 ? -0.01 : 0.01;
  const simNow = { po: poNow, mode: 2, n: 10000 }, f24 = wc({ sim: simNow }).forecast;
  eq([f24.state, f24.baseline.kind, f24.baseline.rel, f24.moved, f24.movers.map((m) => m.team), f24.noise, f24.modeDiffers], ["ok", "saved", "start", 2, [iNYG, iKC], false, false], "24 hours: compared with the forecast saved the day the window starts; the movers are exactly the teams that moved");
  ok(Math.abs(f24.movers[0].delta + 0.1) < 1e-9 && f24.movers[0].from === E.D.prev.playoffs[iNYG], "with the saved and current values");
  const fKC = wc({ sim: simNow, focus: "KC" }).forecast;
  eq([fKC.movers.map((m) => m.team), fKC.noise], [[iKC], true], "the focus narrows the movers; a one-point move is flagged as simulation noise");
  eq(wc({ sim: simNow, focus: "BUF" }).forecast.movers, [], "a team that did not move is not listed");
  const f7 = wc({ sim: simNow, win: "7d" });
  eq([f7.forecast.state, f7.forecast.baseline.rel], ["ok", "inside"], "7 days: the saved forecast is from inside the window, and says so");
  const Hh = E.D.history, hk = Hh.po.length; let hBest = -1, hMax = 0;
  for (let t = 0; t < E.TM.length; t++) { const d = Math.abs(Hh.po[hk - 1][t] - Hh.po[hk - 2][t]); if (d > hMax) { hMax = d; hBest = t; } }
  eq([f7.weekly.week, f7.weekly.prevWeek, f7.weekly.movers[0].team], [Hh.weeks[hk - 1], Hh.weeks[hk - 2], hBest], "7 days also lists the last weekly step, recomputed here from the history");
  ok(wc({ sim: simNow }).weekly === null && wc({ sim: simNow, win: "7d", history: null }).weekly === null, "the weekly step is not offered for other windows or without a history");
  const fV = wc({ sim: simNow, win: "visit", visit: { prev: now - H } }).forecast;
  eq([fV.state, fV.why, fV.baseline.kind], ["no-baseline", "too-far", "saved"], "a visit an hour ago: the day-old saved forecast is too far from the window, so no movement is claimed");
  const vPo = { at: now - H - 5 * MIN, mode: 2, n: 10000, v: E.D.prev.playoffs.slice() };
  const fV2 = wc({ sim: simNow, win: "visit", visit: { prev: now - H, prevPo: vPo } }).forecast;
  eq([fV2.state, fV2.baseline.kind, fV2.baseline.rel, fV2.movers[0].team], ["ok", "visit", "start", iNYG], "with the simulation kept from that visit, the comparison is against it");
  eq(wc({ sim: simNow, win: "visit", visit: { prev: now - H, prevPo: Object.assign({}, vPo, { mode: 1 }) } }).forecast.state, "no-baseline", "a kept simulation in another win-chance mode is not compared");
  eq([wc({ sim: simNow, prev: null }).forecast, wc({}).forecast, wc({ sim: simNow, prev: { date: "bad", playoffs: [] } }).forecast], [{ state: "no-baseline", why: "none" }, { state: "waiting" }, { state: "no-baseline", why: "none" }],
    "no dated forecast on the page, or no simulation yet, is stated rather than shown as no movement");
  const older = U.pickBaseline([{ kind: "saved", lo: now - 3 * DAY, hi: now - 2 * DAY, dateOnly: true, po: [], mode: 2 }], now - DAY, now);
  eq([older.rel, older.tooFar, U.pickBaseline([], now - DAY, now), U.pickBaseline([older], null, now)], ["older", false, null, null], "a forecast from before the window is used and marked older; none, or no window start, gives nothing");

  // -- conflicting injury reports: both kept, neither chosen --
  const two2 = JSON.parse(JSON.stringify(live)), corner = two2.injuries.NYG.players.find((p) => p.name === "Fixture Corner");
  corner.also = { source: "nflverse-injuries", status: "Questionable", practice: "Limited Participation in Practice", week: 12 }; corner.disagree = true;   // exactly what lib/fabric/index.js writes
  const v2 = U.injuryReports(corner, two2.sources);
  eq(v2, { name: "Fixture Corner", pos: "CB", agree: false, reports: [{ source: "espn-injuries", publisher: "ESPN", status: "Out", detail: "Hamstring" },
    { source: "nflverse-injuries", publisher: "nflverse", status: "Questionable", detail: "week 12 report · practice: Limited Participation in Practice" }] }, "a disagreeing injury keeps both reports, each with its publisher and status");
  ok(Object.keys(v2).sort().join() === "agree,name,pos,reports" && v2.reports.length === 2 && v2.reports[0].status !== v2.reports[1].status, "and no field picks a winner or merges the two statuses");
  const same = Object.assign({}, corner, { disagree: undefined, also: Object.assign({}, corner.also, { status: "Out" }) });
  ok(U.injuryReports(same, two2.sources).agree === true && U.injuryReports(two2.injuries.NYG.players[0], two2.sources) === null && U.injuryReports({ name: "x", also: "nflverse" }, {}) === null && U.injuryReports(null) === null,
    "matching reports are marked as agreeing; one report alone, or a malformed second one, gives no comparison");
  eq(U.injuryReports({ name: "x", source: "mystery-src", status: "Out", also: {} }, {}).reports.map((r) => [r.publisher, r.status]), [["mystery-src", "Out"], ["unnamed source", "status not given"]], "a missing publisher or status is said, not guessed");
  eq(U.injuryCompareSummary(two2.injuries.NYG, two2.sources), { sources: ["nflverse", "ESPN"], comparable: true, both: 1, differ: 1 }, "team summary: two sources, one player in both, one differing");
  const pubTeam = Object.keys(pubLive.injuries)[0];
  eq(U.injuryCompareSummary(pubLive.injuries[pubTeam], pubLive.sources), { sources: ["nflverse"], comparable: false, both: 0, differ: 0 }, "public data has one injury source: nothing to compare, and it says so");
  eq(U.injuryCompareSummary({ players: [{ name: "x" }, null] }, null), { sources: [], comparable: false, both: 0, differ: 0 }, "no named source at all is handled");
  two2.events.push({ id: "inj-conflict", type: "injury", subtype: "Out", ts: new Date(now - H).toISOString(), seenAt: new Date(now - H).toISOString(), teams: ["NYG"], players: [{ name: "Fixture Corner", pos: "CB" }],
    title: "Fixture Corner (CB) listed Out (nflverse's week 12 report: Questionable)", url: null, source: "espn-injuries", publisher: "ESPN", importance: 40, confidence: 0.6, sourceCount: 2,
    sources: [{ publisher: "ESPN", url: null }, { publisher: "nflverse", url: null }], gameId: null, data: { status: "Out", starter: true, disagree: true, other: corner.also } });
  const M2 = U.buildModel(two2), ce = U.eventReports(M2.events.find((e) => e.id === "inj-conflict"), two2.sources);
  eq([ce.agree, ce.reports.map((r) => [r.publisher, r.status]), ce.name], [false, [["ESPN", "Out"], ["nflverse", "Questionable"]], "Fixture Corner"], "the feed's injury event carries the same two reports side by side");
  ok(U.eventReports(M.events.find((e) => e.id === "fx-ev-1"), live.sources) === null && U.eventReports(M.events.find((e) => e.type === "news"), live.sources) === null, "an event with one report has no comparison");
}
// ==== end S-D ====

// ==== the Free agents page (F59) ====
{
  const at = Date.parse("2026-12-31T15:00:00Z"), i = (a) => E.TM.findIndex((t) => t.a === a);
  const P = (o) => Object.assign({ gsisId: o.name, pos: "QB", group: "free", team: "PIT", born: "1990-12-31", exp: 5, college: "Tech", squad: null, last: "cut", lastWeek: 12, lastSeason: 2026, conflict: null, depthRank: null, stats: [] }, o);
  const s1 = { season: 2026, games: 2, att: 40, cmp: 30, yds: 300, td: 3, int: 0, sacks: 0, epa: 20 }, s2 = { season: 2025, games: 9, att: 200, cmp: 120, yds: 1400, td: 8, int: 6, sacks: 20, epa: -22 };
  const raw = { season: 2026, pool: { positions: ["QB"], rosterWeek: 17, seasonsBack: 2, retired: [], players: [P({ name: "Small Sample", stats: [s1] }), P({ name: "Big Sample", team: "NYG", stats: [s2] }), P({ name: "No Passes", group: "unsigned", last: null, lastSeason: 2025 }), { name: 5 }, null, P({ name: "Odd", group: "constructor" })] } };
  const pool = U.normPool(raw);
  eq(pool.players.length, 3, "malformed players are left out"); ok(U.normPool({}) === null && U.normPool({ pool: { players: 1 } }) === null && U.normPool(null) === null, "no usable block: null");
  const t = U.poolTotals([s1, s2]); ok(t.att === 240 && t.ypa === 1700 / 240 && Math.abs(t.epaPlay + 2 / 260) < 1e-12, "totals add up; EPA is per pass or sack");
  const z = U.poolTotals([]); ok(z.ypa === null && z.epaPlay === null && z.cmpPct === null, "no passes: no rates");
  ok(U.ageOn("1990-12-31", at) === 36 && U.ageOn("1991-01-01", at) === 35 && U.ageOn(null, at) === null, "age turns over on the birthday");
  const names = (f) => U.poolRows(pool, f, at).map((r) => r.p.name);
  eq(names({ sort: "att" }), ["Big Sample", "Small Sample", "No Passes"], "most passes first"); eq(names({ sort: "recent" }), ["Small Sample", "Big Sample", "No Passes"], "newest season first");
  eq(names({ sort: "epaPlay" }), ["Big Sample", "Small Sample", "No Passes"], "a small sample never leads a rate"); eq(names({ q: "giants" }), ["Big Sample"], "search by team name"); eq(names({ group: "unsigned" }), ["No Passes"], "group filter");
  const games = [{ state: "pre", away: i("DET"), home: i("ATL"), kickoff: "2027-01-03T18:00:00Z" }, { state: "post", away: i("ATL"), home: i("NO"), kickoff: "2026-12-27T18:00:00Z" }];
  eq(U.nextOppRule("ATL", games, Date.parse("2026-12-28T20:59:00Z")), { opp: "DET", blocked: false }, "before 4 p.m. Eastern six days ahead: still allowed");
  eq(U.nextOppRule("ATL", games, Date.parse("2026-12-28T21:00:00Z")), { opp: "DET", blocked: true }, "from 4 p.m.: the next opponent may not sign him");
  ok(U.nextOppRule("KC", games, at) === null && U.nextOppRule("XX", games, at) === null, "no next game known: no claim");
  const st = U.poolStatus(P({ name: "S", group: "practice", team: "ATL", squad: "veteran", last: null, depthRank: 1 }), pool, games, at);
  ok(st.status === "ATL practice squad" && st.notes.length === 2 && /depth chart/.test(st.notes[0].text) && /^DET cannot/.test(st.notes[1].text), "practice squad: chart place and the opponent rule");
  ok(/waivers/.test(U.poolStatus(P({ name: "F", newest: true }), pool, [], at).notes[0].text) && /No release/.test(U.poolStatus(P({ name: "G", last: "reserve list" }), pool, [], at).notes[0].text), "doubts are said");
  ok(/disagree/.test(U.poolStatus(P({ name: "C", conflict: { kind: "depth chart", team: "SEA" } }), pool, [], at).notes[0].text), "a conflict is named");
  const evs = [{ type: "news", title: "Big Samples of data", ts: "2026-12-30T00:00:00Z" }, { type: "news", title: "Team signs Big Sample", ts: "2026-12-29T00:00:00Z" }, { type: "odds_move", title: "Big Sample", ts: "2026-12-31T00:00:00Z" }];
  eq(U.headlineFor("Big Sample", evs).title, "Team signs Big Sample", "only a headline with the whole name"); ok(U.headlineFor("A.J. (x", evs) === null, "odd characters in a name are harmless");
  // reported signings (DEC-038): real headlines from the project's own archive, and what they must not be read as
  [["Falcons sign Daniel Jones to 53-man roster", "Daniel Jones"], ["Giants sign QB Jake Haener to their active roster", "Jake Haener"], ["Clayton Tune joins practice squad of Buffalo Bills", "Clayton Tune"], ["Bears sign former All-Pro linebacker Matt Milano ahead of playoffs", "Matt Milano"],
    ["Joe Mixon signing with the Seahawks' practice squad", "Joe Mixon"], ["Von Miller claimed by NY Giants after being waived by Dallas Cowboys", "Von Miller"], ["Tyrique Stevenson signs with Dolphins after Bears release", "Tyrique Stevenson"], ["Aaron Rodgers agrees to one-year deal with Giants", "Aaron Rodgers"]]
    .forEach((x) => ok(U.claimsSigning(x[0], x[1]), "a signing: " + x[0]));
  [["Could Browns sign Aaron Rodgers after Deshaun Watson injury?", "Aaron Rodgers"], ["Giants won't sign Aaron Rodgers, per report. Which QBs could they target?", "Aaron Rodgers"], ["Giants looking into signing Aaron Rodgers", "Aaron Rodgers"], ["Reports: Aaron Rodgers is not expected to join the Giants", "Aaron Rodgers"],
    ["Aaron Rodgers claims he was \u2018barred\u2019 from Steelers facility", "Aaron Rodgers"], ["Jerry Jones defends Mike McCarthy's Cowboys tenure after Aaron Rodgers claims", "Aaron Rodgers"], ["Seahawks sign safety following Ty Okada injury", "Ty Okada"], ["Keenan Allen unleashes on refs after loss, Kyle Shanahan agrees", "Kyle Shanahan"],
    ["Ashton Jeanty joins Christian McCaffrey in remarkably exclusive NFL company", "Ashton Jeanty"], ["Patriots add QB Tommy DeVito to injury report as full participant", "Tommy DeVito"], ["Giants sign Big Samples", "Big Sample"], ["", "Big Sample"]]
    .forEach((x) => ok(!U.claimsSigning(x[0], x[1]), "not a signing: " + x[0]));
  const ne = (title, ts, teams) => ({ type: "news", title: title, ts: ts, teams: teams || [] }), pr = P({ name: "Big Sample", group: "practice", team: "ATL" }), rp = { rostersAt: "2026-12-31T12:00:00Z" };
  ok(U.reportedSigning(P({ name: "Big Sample" }), rp, [ne("Giants sign Big Sample", "2026-12-31T10:00:00Z")], at).late === false, "a fresh report");
  ok(U.reportedSigning(P({ name: "Big Sample" }), rp, [ne("Giants sign Big Sample", "2026-12-28T10:00:00Z")], at).late === true, "a report the file has had time to show");
  ok(U.reportedSigning(P({ name: "Big Sample" }), rp, [ne("Giants sign Big Sample", "2026-12-20T10:00:00Z"), ne("Giants sign Big Sample", "2027-01-05T10:00:00Z")], at) === null, "too old, or dated in the future");
  ok(U.reportedSigning(pr, rp, [ne("Falcons sign Big Sample to the practice squad", "2026-12-30T10:00:00Z", [i("ATL")])], at) === null, "already shown on that practice squad");
  ok(U.reportedSigning(pr, rp, [ne("Falcons sign Big Sample to active roster", "2026-12-30T10:00:00Z", [i("ATL")])], at), "a promotion would be news");
  // the team view (F60)
  [["Giants looking into signing Aaron Rodgers", "interest"], ["Aaron Rodgers in contact with Giants", "interest"], ["Giants won't sign Aaron Rodgers, per report. Which QBs could they target?", "denied"], ["Giants reportedly considered adding Aaron Rodgers but a signing doesn't appear likely", "denied"],
    ["Reports: Aaron Rodgers is not expected to join the Giants", "denied"], ["Could Browns sign Aaron Rodgers after Deshaun Watson injury?", "talk"], ["John Harbaugh has telling response to Giants-Aaron Rodgers speculation", "talk"], ["Giants sign QB Aaron Rodgers", "signing"], ["Aaron Rodgers beats Giants with three touchdowns", null]]
    .forEach((x) => eq(U.linkKind(x[0], "Aaron Rodgers"), x[1], "headline: " + x[0]));
  const fp = (o) => P(Object.assign({ active: 0, teams: [], was: "" }, o)), fpool = { season: 2026, rostersAt: "2026-12-31T12:00:00Z", fit: { weights: { active: { squad: 3.5, free: 3.5, exThis: 2.4, exPast: 1.6, coach: 2, weeks: 2.6, games: 1.6 }, squad: { free: 4 } } },
    staff: { NYG: [{ role: "HC", name: "Head Man", was: "BAL:2019-2025" }, { role: "DC", name: "Def Man", was: "DET:2020-2025" }] }, players: [fp({ name: "Plain" }), fp({ name: "Coached", was: "BAL:2021-2022,DET:2023" }), fp({ name: "Ours", group: "practice", team: "NYG" }), fp({ name: "Starter", group: "practice", team: "ATL", depthRank: 1, active: 12, was: "NYG:2024" }),
      fp({ name: "Talked About" }), fp({ name: "Gone Man" }), fp({ name: "Blocked", group: "practice", team: "DET", was: "BAL:2021" }), fp({ name: "Lineman", pos: "DL", was: "DET:2021" })] };
  const fev = [ne("Giants looking into signing Talked About", "2026-12-31T10:00:00Z", [i("NYG")]), ne("Bears sign Gone Man", "2026-12-31T10:00:00Z", [i("CHI")]), ne("Giants QB options after the injury", "2026-12-31T09:00:00Z", [i("NYG")])], fg = [{ state: "pre", away: i("DET"), home: i("NYG"), kickoff: "2027-01-03T18:00:00Z" }];
  const fl = U.fitList(fpool, "NYG", "QB", "active", fev, fg, at);
  eq(fl.filter((x) => !x.down).map((x) => x.p.name), ["Coached", "Talked About", "Plain"], "a coaching tie, then a report, then nothing known; the team's own squad is not listed");
  eq(fl.filter((x) => x.down).map((x) => x.p.name).sort(), ["Blocked", "Gone Man", "Starter"], "another club's starter, a player reported signed, and this week's opponent's player go last"); ok(fl.slice(0, 3).every((x) => !x.down), "last means last");
  eq(fl[0].reasons, ["Played for Head Man (head coach) on the Ravens, 2021\u20132022"], "the defensive coordinator does not count for a quarterback"); eq(U.fitList(fpool, "NYG", "DL", "active", [], [], at)[0].ties, 1);
  ok(U.fitList(fpool, "NYG", "QB", "squad", [], [], at).every((x) => x.p.group !== "practice") && U.fitList({ players: [] }, "NYG", "QB", "active", [], [], at).length === 0 && U.fitList(fpool, "XXX", "QB", "active", [], [], at).length === 0, "one squad cannot take from another; nothing without the weights or the team");
  // the other way round (DEC-040): the teams most likely to sign one player
  const nd = {}; U.TEAMS.forEach((t) => { nd[t.a] = { QB: { active: 3, squad: 1 } }; }); nd.CLE = { QB: { active: 1, squad: 1, hurt: ["Hurt Man"], out: ["Out Man"] } }; nd.SEA = { QB: { active: 2, squad: 0, lost: ["Gone QB"] } };
  const tw = { exThis: 2.6, exPast: 1, coach: 1, short: 0.1, squadShort: 0.3, out: 0.2, hurt: 0.4, lost: 0.3 }, tp = Object.assign({}, fpool, { needs: nd, fit: { weights: fpool.fit.weights, teams: { free: { weights: tw }, practice: { weights: tw } } } }), who = (n) => tp.players.find((p) => p.name === n), ft = (n, e, g) => U.fitTeams(who(n), tp, e || [], g || [], at);
  eq(ft("Plain").map((x) => x.team), ["CLE", "SEA"], "no ties: only teams with a need, the hurt one first"); eq(ft("Plain")[0].reasons, ["Newly on a reserve list: Hurt Man", "Ruled out or doubtful: Out Man", "Fewer active at the position than most teams (1)"]);
  eq(ft("Coached")[0].team, "DET", "time with a team counts within three seasons"); ok(ft("Coached").some((x) => x.team === "NYG" && /Head Man/.test(x.reasons[0])), "and so does a coach now elsewhere");
  eq(ft("Talked About", fev)[0].team, "NYG", "reported interest moves a team up"); eq(ft("Gone Man", fev), [], "reported signed: no list"); eq(ft("Starter"), [], "another club's No. 1: no list");
  ok(!ft("Blocked", [], fg).some((x) => x.team === "NYG" || x.team === "DET") && ft("Blocked", [], []).some((x) => x.team === "NYG"), "not his own club, nor its next opponent while the rule holds");
  eq(ft("Coached").filter((x) => x.old).map((x) => x.team), ["DET"], "teams he has played for are marked, to be listed apart (DEC-041)"); ok(ft("Plain").every((x) => !x.old));
  { const w2 = Object.assign({}, tw, { vetBack: -0.6, lateBack: -0.6 }), pl = (o) => fp(Object.assign({ name: "Vet", group: "free", team: "ATL", teams: ["ATL"], lastWeek: 12, last: "cut", active: 10, stats: [{ season: 2025, games: 17 }] }, o)), sc = (p) => Math.round(100 * U.fitTeams(p, Object.assign({}, tp, { rosterWeek: 17, fit: { teams: { free: { weights: w2 }, practice: { weights: w2 } } } }), [], [], at).find((x) => x.team === "ATL").score) / 100;
    eq([sc(pl({})), sc(pl({ active: 3 })), sc(pl({ lastWeek: 17 })), sc(pl({ active: 3, lastWeek: 17 }))], [1.4, 2, 2, 2.6], "going back counts for less for an established player, and after weeks on no team"); }
  // workouts (DEC-043)
  { const wk = (ts, l) => ({ type: "news", title: "Seahawks work out two passers", ts: ts, teams: [i("SEA")], data: { workouts: l } }), pool2 = Object.assign({}, tp, { players: [fp({ name: "Tried Out", gsisId: "00-9" }), fp({ name: "Other", gsisId: "00-8" })] }), look = wk("2026-12-22T10:00:00Z", [{ id: "00-9", name: "Tried Out", team: "SEA" }, { id: "00-7", name: "X", team: "ZZ" }]), t2 = (p, e) => U.fitTeams(p, pool2, e, [], at);
    eq(t2(pool2.players[0], [look])[0].team, "SEA", "a workout ten days ago puts the team first, though the headline names nobody"); eq(t2(pool2.players[0], [look])[0].links[0].kind, "workout"); eq(t2(pool2.players[1], [look])[0].team, "CLE", "for him only");
    eq(U.poolWorkouts([look, wk("2026-12-30T10:00:00Z", look.data.workouts), wk("2026-12-10T10:00:00Z", [{ id: "00-6", name: "Old", team: "SEA" }])], at).map((w) => [w.name, w.event.ts.slice(8, 10)]), [["Tried Out", "30"]], "newest, once; not after two weeks; an unknown team is dropped");
    eq(U.fitList(pool2, "SEA", "QB", "active", [look], [], at)[0].p.name, "Tried Out", "and in the team view");
    [["Vikings worked out Darius Slayton", "workout"], ["Could Vikings work out Darius Slayton?", "talk"], ["Vikings not planning Darius Slayton workout", "denied"]].forEach((x) => eq(U.linkKind(x[0], "Darius Slayton"), x[1], x[0])); }
  // the playoff race and the depth chart (DEC-042)
  { const rc = (o) => Object.assign({ w: 5, l: 11, t: 0, left: 1, behind: 4, out: true }, o), sc = (p, week, w) => U.fitTeams(p, Object.assign({}, tp, { rosterWeek: week, race: { CLE: rc({}) }, fit: { teams: { free: { weights: Object.assign({ behind: w }, tw) } } } }), [], [], at).find((x) => x.team === "CLE");
    const pl = fp({ name: "Depth", group: "free", team: "ATL", teams: ["ATL"], lastWeek: 17, last: "cut", active: 2 }), vet = fp({ name: "Vet", group: "free", team: "ATL", teams: ["ATL"], lastWeek: 17, last: "cut", active: 10, stats: [{ season: 2025, games: 17 }] }), d = (p, week) => Math.round(100 * (sc(p, week, 0.1).score - sc(p, week, 0).score)) / 100;
    eq([d(pl, 17), d(pl, 7), d(vet, 17)], [0.2, 0, 0], "a team out of the race moves up for a depth player, not early in the season and not for an established one"); ok(sc(pl, 17, 0.1).out === true && ft("Plain")[0].out === false, "out is marked; an unknown race is not");
    eq(U.raceText(rc({}), 0.2), "Out of the playoff race (5\u201311)"); eq(U.raceText(rc({ out: false, t: 1 }), 0.2), "5\u201311\u20131, 20% to make the playoffs in our forecast"); eq([U.raceText(rc({ out: false }), null), U.raceText(null, 0.5)], ["5\u201311", null], "no simulation yet, or no records");
    const cp = { charts: { CLE: { QB: { first: ["Hurt Man"], next: ["Next Man"] } } }, needs: nd, rooms: {} }; eq(U.chartGaps(cp, "CLE", "QB"), ["Hurt Man"]); eq([U.chartGaps(cp, "SEA", "QB"), U.chartGaps({}, "CLE", "QB")], [[], []], "no chart: nothing said");
    ok(U.fitTeams(who("Plain"), Object.assign({}, tp, cp), [], [], at)[0].reasons.some((r) => r === "First on its depth chart but not available: Hurt Man"));
    ok(U.deadlineText(2026, Date.parse("2026-11-10T20:59:00Z")) === null && /passed on Nov\. 10|passed on Nov 10/.test(U.deadlineText(2026, at)) && U.deadlineText(2031, at) === null, "the deadline is mentioned only once it has passed, and only for a season it was looked up for"); }
  eq(U.fitTeams(who("Plain"), Object.assign({}, tp, { needs: null }), [], [], at), [], "needs not known: nothing is guessed");
  eq(U.fitStories("NYG", "QB", fl, fev, at).map((e) => e.title), ["Giants QB options after the injury"], "stories about the opening that name no listed player");
  eq(U.parseUrlState("?view=pool&fit=nyg&pos=OL", { teams: ["NYG"] }), { view: "pool", pos: "OL", fit: "NYG" }); eq(U.parseUrlState("?fit=ZZZ&pos=XX", { teams: ["NYG"] }), {}, "unknown team or position: ignored");
  const pn = U.poolNews([ne("Live", "2026-12-31T10:00:00Z")], [{ headlines: [{ id: "h1", title: "Falcons sign Big Sample to active roster", ts: "2026-12-30T10:00:00Z", teams: ["ATL", "XX"], url: "javascript:x" }, null] }, { headlines: [{ id: "h1", title: "again", ts: "2026-12-30T10:00:00Z" }] }, null]);
  ok(pn.length === 2 && pn[1].url === null && pn[1].teams.length === 1 && U.reportedSigning(pr, rp, pn, at).event.id === "h1", "a headline the feed has dropped still counts, once, and only with a web address");
  const mv = (o) => Object.assign({ id: o.name, pos: "QB", kind: "joined", team: "SEA", week: 17, from: null, fromPlace: null, to: "squad", seen: null }, o), live = { moves: [mv({ name: "Old", week: 3 }), mv({ name: "Known" }), mv({ name: "New" }), mv({ name: "Wide", pos: "WR" })] };
  const pm = U.poolMoves(live, { moves: [{ id: "Known", seen: "2026-12-30T00:00:00Z" }, { id: "Old", seen: null }] }, "QB");
  eq(pm.map((x) => [x.name, x.fresh, x.seen]), [["New", true, null], ["Known", false, "2026-12-30T00:00:00Z"], ["Old", false, null]], "newest first; the saved copy gives the dates");
  ok(U.poolMoves(live, { players: [] }, "QB").every((x) => !x.fresh) && U.poolMoves({}, null, "QB").length === 0, "no saved moves: nothing is called new");
  eq(U.moveText(mv({ name: "A", from: "IND" })), "Joined SEA's practice squad (last with IND)"); eq(U.moveText(mv({ name: "A", kind: "released", fromPlace: "active" })), "Released by SEA from the active roster"); eq(U.moveText(mv({ name: "A", kind: "unlisted" })), "No longer listed by SEA; no release on file");
  eq(U.parseUrlState("?view=pool", {}), { view: "pool" }, "the page has its own address");
}

// ---- the TV screen and casting (F62, DEC-050) ----
{
  const g = (id, state, kickoff) => ({ key: id, state, kickoff, away: 0, home: 1 }), at = Date.parse("2026-12-31T20:00:00Z");
  const list = [g("f", "post", "2026-12-27T18:00:00Z"), g("late", "pre", "2027-01-03T21:00:00Z"), g("tbd", "pre", null), g("early", "pre", "2027-01-03T18:00:00Z"), g("live", "in", "2027-01-03T18:00:00Z")];
  eq(U.castGames(list).map((x) => x.key), ["live", "early", "late", "tbd", "f"], "live first, then by kickoff (no time last), finals at the end");
  eq(U.castGames(null), [], "no games");
  const seven = Array.from({ length: 7 }, (_, i) => g("g" + i, "pre", null)), ids = (...a) => U.castSlides(...a).map((s) => s.id);
  eq([ids(seven, null, 6), ids(seven, null, 4), ids(seven, null, 3).length], [["games-0", "games-1", "race-AFC", "race-NFC"], ["games-0", "games-1", "race-AFC", "race-NFC"], 5], "a page for each few games, then both races");
  eq(ids([], null, 4), ["race-AFC", "race-NFC"], "no games: never an empty round");
  eq(U.castRaceRows([1, 2, 3, 4, 5, 6], 3, null), [1, 2, 3]); eq(U.castRaceRows([1, 2, 3, 4, 5, 6], 3, { 2: 1, 6: 1 }), [1, 2, 6], "a team in focus is always listed");
  eq(U.castRaceRows([1, 2, 3, 4], 2, { 1: 1, 2: 1, 3: 1, 4: 1 }), [1, 2], "more in focus than fit: the best placed");
  eq([U.castLineGame({ state: "pre", away: 0, home: 1, awayScore: 0, homeScore: 0 }).as, U.castLineGame({ state: "post", away: 0, home: 1, awayScore: 0, homeScore: 3 }).as], [null, "0"], "no score before kickoff; a shutout is a score");
  // the main video (F63, DEC-052)
  { const vid = (id, kind, h, teams) => ({ videoId: (id + "___________").slice(0, 11), kind, ts: at - h * H, teams: teams || [], embed: "x" }), names = (q) => q.map((v) => v.videoId.replace(/_+$/, ""));
    const vs = [vid("sh", "short", 1), vid("p1", "press", 1), vid("p2", "press", 2, [5]), vid("v1", "video", 1), vid("v2", "highlights", 3), vid("old", "video", 24 * 9), Object.assign(vid("ne", "video", 1), { embed: null }), vid("reel", "video", 24 * 9)], md = { videos: vs, reel: [vs[7]] };
    eq(names(U.castQueue(md, null, at)), ["reel", "p1", "v1", "p2", "v2"], "shows take turns with press sessions, checked ones first; no Shorts, old or unplayable videos");
    eq(names(U.castQueue(md, { 5: 1 }, at)).slice(0, 2), ["reel", "p2"], "the team in focus first"); eq(U.castQueue(null, null, at), [], "no media");
    const q = U.castQueue(md, null, at), k = (i) => q[i].videoId, pick = (pl, bad, cur) => { const r = U.castPick(q, pl, bad, cur); return [r.v && names([r.v])[0], r.round]; };
    eq(pick({}, {}, null), ["reel", false]); eq(pick({ [k(0)]: 1 }, { [k(1)]: 1 }, k(0)), ["v1", false], "a refused video is passed over");
    const all = Object.fromEntries(q.map((v) => [v.videoId, 1])); eq(pick(all, {}, k(4)), ["reel", true], "all played: round again, so it never ends"); eq(pick(all, all, k(4)), [null, false], "all refused: nothing");
    eq(U.castPick([q[0]], all, {}, k(0)).v.videoId, k(0), "a single video repeats");
    eq([U.castUnstick(1, 1e6, true), U.castUnstick(2, 1e6, true), U.castUnstick(-1, 2000, true), U.castUnstick(-1, 6000, true), U.castUnstick(3, 6000, true), U.castUnstick(-1, 6000, false), U.castUnstick(-1, 16000, false)], ["ok", "ok", "wait", "mute", "wait", "wait", "skip"], "sound refused: muted first; still not started: skipped; a viewer's pause is left alone"); }
  eq([ids([], "NYG", 4), ids([], "AFC-EAST", 4)], [["race-NFC"], ["race-AFC"]], "a focus leaves the other conference out");
  const ev = (id, h, o) => Object.assign({ id, type: "news", origin: "feed", ts: at - h * H, importance: 50, teams: [], title: id }, o);
  eq(U.castNews([ev("a", 1), ev("b", 2, { importance: 90 }), ev("old", 60), ev("model", 1, { origin: "model" }), ev("odds", 1, { type: "odds_move" }), ev("undated", 1, { before: at })], at).map((e) => e.id), ["b", "a"], "dated headlines of two days, most important first");
  eq(U.castNews([ev("old", 60), ev("older", 24 * 8)], at).map((e) => e.id), ["old"], "a quiet spell reaches back a week, not further");
  eq(U.castNews(null, at), [], "no feed");
  const loc = (u) => new URL(u), HOSTED = "https://nfl-universe.onrender.com/?view=tv";
  eq(U.castUrl(loc("http://localhost:3000/?view=universe&team=NYG&utm=x#y"), "NYG"), "http://localhost:3000/?view=tv&focus=NYG", "the TV gets only the view and the focus");
  eq(U.parseUrlState("?view=tv&focus=NYG", fAllow), { view: "tv", focus: "NYG" }, "the TV screen has its own address");
  eq([U.castTypedUrl(loc("http://localhost:3000/"), null, false), U.castTypedUrl(loc("https://x.example/p"), null, true)], [HOSTED, HOSTED], "an address no other device can open is never suggested");
  eq(U.castTypedUrl(loc("https://x.example/p"), "AFC", false), "https://x.example/p?view=tv&focus=AFC");
  eq([U.castWay("Mozilla (Windows NT 10.0)", true, true, 0), U.castWay("Mozilla (Windows NT 10.0)", true, false, 0), U.castWay("Mozilla (Linux; Android 16)", true, true, 5), U.castWay("Mozilla (iPhone)", false, true, 5), U.castWay("Mozilla (Macintosh)", false, true, 5), U.castWay("Mozilla (Macintosh)", false, true, 0), U.castWay()],
    ["send", "other", "android", "apple", "apple", "other", "other"], "sending is offered only where the browser can do it (an iPad calls itself a Mac)");
  ok(/no TV was chosen/.test(U.castError("NotAllowedError")) && /same Wi-Fi/.test(U.castError("NotFoundError")) && /could not be reached/.test(U.castError(undefined)), "a cast that did not start says why");
}

console.log("ok: command center logic passes (" + n + " checks)");
