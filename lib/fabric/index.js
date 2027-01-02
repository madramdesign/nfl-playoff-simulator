// The NFL data fabric: every external read goes through here (docs/ARCHITECTURE.md). It merges the sources allowed by
// `scopes` into one /api/universe payload (lib/contract.js), turning what it sees into events with provenance.
"use strict";
const { polite } = require("./polite"), { writeWhole } = require("../files");
const { attention } = require("../../src/universe/05-attention.js");
const fs = require("fs");
const path = require("path");
const { AsyncLocalStorage } = require("async_hooks");
const { createSource, fetchWithRetry } = require("./source");
const savedWx = require("./saved-weather");
const pub = require("./adapters/public");
const espn = require("./adapters/espn");
const media = require("./adapters/media");
const sleeper = require("./adapters/sleeper");
const CHECK = require("./checks"), CLOCK = require("./clocks"), { findConflicts } = require("./conflicts");
const lineHistory = require("./lines");
const reporters = require("./reporters");
const nws = require("./adapters/nws");
const oddsApi = require("./adapters/oddsapi");
const oddsScores = require("./adapters/oddsscores");
const { ABBRS, team } = require("./entities");
const { hash, newsImportance, confidence, injuryWeight, teamBurden, starterQbOut, clusterNews } = require("./score");
const AV = require("./availability");
const POOL = require("./pool"), TXN = require("./transactions");
// Files committed under shared/ that the free agents page reads (F60); without one, what needs it is left out.
const sharedFiles = {};
function sharedJson(name) { if (!(name in sharedFiles)) { try { sharedFiles[name] = JSON.parse(fs.readFileSync(path.join(ROOT, "shared", name), "utf8")); } catch (_) { sharedFiles[name] = null; } } return sharedFiles[name]; }

const ROOT = path.join(__dirname, "..", "..");
const MIN = 60000, HOUR = 60 * MIN;
const seasonFor = (t) => { const d = new Date(t); return d.getUTCMonth() >= 2 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; };
const plain = (s) => String(s || "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").replace(/[^a-z]/g, "");
const lastName = (s) => plain(String(s || "").replace(/\b(Jr|Sr|II|III|IV|V)\b\.?/g, "").trim().split(/\s+/).pop());
const TX_IMPORTANCE = { traded: 60, placed_ir: 35, activated: 30, released: 25, claimed: 20, waived: 15, signed: 15, promoted: 10, other: 10 };
const WX_IMPORTANCE = { snow: 50, wind: 45, rain: 30, cold: 25 };
// an official warning outranks a forecast flag; by NWS's own severity
const NWS_IMPORTANCE = { Extreme: 85, Severe: 70, Moderate: 50, Minor: 35, Unknown: 30 };
const GAME_EVENT_KEEP = 36 * HOUR;
// The fantasy block: Sleeper's most added and dropped players, named and placed on a team through nflverse's roster
// crosswalk (sleeper_id). A player the crosswalk does not know is counted, never guessed at. Null without Sleeper data.
function fantasyBlock(sl, ro) {
  if (!sl) return null;
  const by = (ro && ro.bySleeper) || {}, missed = { adds: 0, drops: 0 };
  const name = (kind) => (sl[kind] || []).map((x) => {
    if (x.defense) { const tm = team(x.defense); return { name: (tm ? tm.name : x.defense) + " defense", team: x.defense, pos: "DEF", count: x.count, sleeperId: x.sleeperId, gsisId: null }; }
    const p = by[x.sleeperId]; if (!p) { missed[kind]++; return null; }
    return { name: p.name, team: p.team, pos: p.pos, count: x.count, sleeperId: x.sleeperId, gsisId: p.gsisId };
  }).filter(Boolean);
  return { source: "sleeper-trending", lookbackHours: sleeper.LOOKBACK_HOURS, week: sl.state ? sl.state.week : null, adds: name("adds"), drops: name("drops"),
    unmatched: missed, crosswalk: ro ? "nflverse-rosters" : null };
}
// A game window: a game in progress, or one due to start within 15 minutes and not over (up to 4 hours after its
// scheduled kickoff, so a late start or a delay still counts).
function liveWindow(games, t) {
  return (games || []).some((g) => {
    if (g.state === "in") return true;
    const k = Date.parse(g.kickoff);
    return g.state === "pre" && Number.isFinite(k) && k - t <= 15 * MIN && t - k <= 4 * HOUR;
  });
}
// When a game change happened, given that it was not in data fetched at `lo` and was in data fetched at `hi` (ms).
// anchor: a known planned time (the scheduled kickoff), used when it falls inside the gap. Gaps of up to two minutes
// (the server checking on its own during games) count as exact; longer ones are marked as an estimate, with the gap.
const EXACT_GAP_MS = 2 * MIN;
function gameTime(lo, hi, anchor) {
  if (!Number.isFinite(hi)) hi = Date.now();
  if (!Number.isFinite(lo) || lo > hi) lo = hi;
  const ts = Number.isFinite(anchor) ? Math.min(hi, Math.max(lo, anchor)) : hi;
  const data = hi - lo > EXACT_GAP_MS ? { tsEstimated: true, between: [new Date(lo).toISOString(), new Date(hi).toISOString()] } : {};
  return { ts: new Date(ts).toISOString(), data };
}

// Sources a quick answer always waits for: without the schedule (or the live scoreboard: ESPN locally, The Odds API's
// scores on the hosted server) there is nothing to show.
const MUST_WAIT = new Set(["nflverse-games", "espn-scoreboard", "odds-scores"]);
// Who a game's state came from, for the kickoff, score and final events.
const GAME_PUBLISHER = { "espn-scoreboard": "ESPN", "odds-scores": "The Odds API", "nflverse-games": "nflverse" };
// Why a source is switched off where it is (FABRIC_OFF), shown with its status.
const OFF_NOTES = {
  "rss-fox": "Off here: FOX's terms bar using its content to train AI, so its headlines are not given to AI tools (DEC-067). The site shows them.",
  "rss-espn": "Off on GitHub's servers: ESPN's network answers them with an empty HTTP 202 (seen Nov. 24-25, 2026). The hosted and local servers read it.",
  "odds-api": "Off here (FABRIC_OFF): set on the hosted server, whose restarts would forget the 11 hours kept between paid looks (DEC-027). The published page's consensus line comes from the daily snapshot.",
  "sleeper-trending": "Shown on the live site only: not saved here until Sleeper's terms of Dec. 22, 2026 have been read (DEC-053).",
  "odds-scores": "Live scores are never part of a saved snapshot.",
};

function createFabric(opts = {}) {
  const scopes = (opts.scopes || ["public", "local"]).slice().sort();
  const now = opts.now || (() => Date.now());
  const season = opts.season || seasonFor(now());
  // One cache folder per scope set, so a public-only run can never read a cache written with local data (DEC-006).
  const cacheRoot = opts.cacheDir === undefined ? path.join(ROOT, ".cache", "fabric") : opts.cacheDir;
  const cacheDir = cacheRoot ? path.join(cacheRoot, scopes.join("+")) : null;
  const root = opts.root || ROOT;
  const fetchImpl = polite(opts.fetchImpl || fetch, { now, file: cacheDir ? path.join(cacheDir, "waits.json") : null });
  // opts.receipts: note what each source's requests brought (the saved snapshot's run manifest, DEC-054)
  // opts.context(id, data): what the permanent record knows of a source, for its checks (DEC-055); opts.known: the same for conflicts
  const guard = sharedJson("publish-guard.json") || {}, holding = (opts.checks || guard.checks) === "hold", accepted = opts.accepted || guard.accepted;
  const registry = new Map(((sharedJson("sources.json") || {}).sources || []).map((x) => [x.id, x])), factRules = Object.entries((sharedJson("sources.json") || {}).facts || {});
  const receipts = opts.receipts || holding ? new AsyncLocalStorage() : null, asking = new AsyncLocalStorage(), received = {};
  const get = (url, o = {}) => { const mine = receipts && receipts.getStore(); return fetchWithRetry(url, Object.assign({ fetchImpl }, mine ? { onReceipt: (r) => mine.push(r) } : {}, asking.getStore() ? { onDated: (d) => { const a = asking.getStore(); if (!a.dated || d > a.dated) a.dated = d; } } : {}, o)); };
  // opts.keepDir: files the page's build also needs are kept there as received, so one run downloads them once (DEC-054)
  const keep = (id, o) => (opts.keepDir && receipts ? Object.assign(o, { onText: (t) => { asking.getStore().text = t; } }) : o);
  const keepText = (id, t) => { try { fs.mkdirSync(opts.keepDir, { recursive: true }); writeWhole(path.join(opts.keepDir, id + ".csv"), t); } catch (_) {} };   // once it has passed
  const defs = [];
  // Sources switched off where they cannot work (FABRIC_OFF or opts.off: source ids; DEC-024): reported "disabled" with
  // the reason, never fetched, and no cached copy read, so nothing old is shown, and nothing is carried forward.
  const off = new Set((opts.off || String(process.env.FABRIC_OFF || "").split(",")).map((x) => String(x).trim()).filter(Boolean));
  // Every fresh answer is checked. While the checks only report, what they find travels with the data and is named; when
  // they hold, a file that fails is refused, so the last good one stays with its real age and the word "held".
  const checked = (id, x, dated) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return x;
    let f = []; try { f = CHECK.checkSource(id, x, Object.assign({ season, now: now() }, opts.context ? opts.context(id, x) : {})); } catch (err) { f = [{ rule: "check", level: "note", detail: "could not run: " + String(err && err.message).slice(0, 120) }]; }
    const all = CHECK.holds(f), bad = all[0];
    if (holding && bad) { const got = (received[id] || []).filter((r) => r.ok); if (!CHECK.isAccepted(accepted, id, got.length === 1 ? got[0].sha256 : null, all, now())) throw new Error("held: " + bad.rule + ": " + bad.detail); }
    if (holding) CHECK.dropLines(id, x);
    if (f.length) x.checks = f.slice(0, 12); if (dated) x.fileDated = dated;
    return x;
  };
  const add = (d) => {
    const L = (registry.get(d.id) || {}).limits; if (L && L.checkedH) d = Object.assign({}, d, { maxStaleSec: L.checkedH * 3600 });   // the owner's limits (docs/DATA_RULES.md section 2)
    { const load = d.load; d = Object.assign({}, d, { load: async () => { const a = {}, x = checked(d.id, await asking.run(a, load), a.dated || null); if (a.text != null) keepText(d.id, a.text); return x; },
      // a copy saved while the checks only reported may be a bad one
      accept: (x) => { if (!holding || !x || typeof x !== "object") return true; try { const all = CHECK.holds(CHECK.checkSource(d.id, x, { season, now: now() })); return !all.length || CHECK.isAccepted(accepted, d.id, null, all, now()); } catch (_) { return false; } } }); }
    if (receipts) { const load = d.load; d = Object.assign({}, d, { load: () => { received[d.id] = []; return receipts.run(received[d.id], load); } }); }
    if (scopes.includes(d.scope)) defs.push(off.has(d.id) ? Object.assign({}, d, { enabled: false, cacheDir: null }) : d);
  };

  add({ id: "nflverse-games", label: "nflverse schedule and lines", scope: "public", tier: 2, ttlMs: 30 * MIN, maxStaleSec: 26 * 3600,
    load: async () => pub.normalizeGames(await get(pub.URLS.games, keep("nflverse-games", { as: "text", timeoutMs: 30000 })), season, now()) });
  add({ id: "nflverse-injuries", label: "nflverse injury report", scope: "public", tier: 2, ttlMs: 3 * HOUR, maxStaleSec: 30 * 3600,
    load: async () => pub.normalizeInjuries(await get(pub.URLS.injuries(season), keep("nflverse-injuries", { as: "text", timeoutMs: 30000 })), season) });
  // depth charts: a season file that grows every day (94 MB by Dec. 31), so at most twice a day; its own snapshot times
  // say how current each chart is. Both season files are read as they arrive, never held whole: read whole, they took
  // the hosted server past its 512 MB at every start, and Render restarted it (DEC-049).
  add({ id: "nflverse-depth", label: "nflverse depth charts", scope: "public", tier: 2, ttlMs: 12 * HOUR, maxStaleSec: 48 * 3600,
    load: async () => get(pub.URLS.depthCharts(season), { as: "csv", reader: () => pub.depthChartReader(), timeoutMs: 120000 }) });
  add({ id: "nflverse-rosters", label: "nflverse weekly rosters (player ids)", scope: "public", tier: 2, ttlMs: 12 * HOUR, maxStaleSec: 48 * 3600,
    load: async () => get(pub.URLS.rosters(season), { as: "csv", reader: () => pub.rosterReader(season), timeoutMs: 60000 }) });
  // Transactions (NU-033, DEC-074): a file made twice a day (07:00 and 17:00 UTC), about 0.7 MB. The file's season starts in March and its name
  // changes with it; until the new one exists and has rows, the finished season's is the current one.
  add({ id: "nflverse-transactions", label: "nflverse transactions", scope: "public", tier: 2, ttlMs: 6 * HOUR, maxStaleSec: 30 * 3600,
    load: async () => {
      const read = (y) => get(pub.URLS.transactions(y), { as: "csv", reader: () => TXN.transactionReader(y, now()), timeoutMs: 60000 });
      try { return await read(season); }
      catch (e) { if (!/answered 404|no transactions for season/.test(String(e && e.message)) || new Date(now()).getUTCMonth() !== 2) throw e; return read(season - 1); }
    } });
  // The player pool (F59): who was on a roster in the last seasons but is on none now, and season totals. Both files are
  // cut to the tracked positions as they arrive.
  add({ id: "nflverse-players", label: "nflverse player list", scope: "public", tier: 2, ttlMs: 24 * HOUR, maxStaleSec: 72 * 3600,
    load: async () => POOL.normalizePlayers(await get(pub.URLS.players, { as: "text", timeoutMs: 60000 }), season) });
  add({ id: "nflverse-player-stats", label: "nflverse player season totals", scope: "public", tier: 2, ttlMs: 12 * HOUR, maxStaleSec: 72 * 3600,
    load: async () => {
      const seasons = {};
      for (let y = season; y >= season - POOL.LOOKBACK; y--) {
        try { seasons[y] = POOL.normalizeStats(await get(pub.URLS.playerStats(y), { as: "text", timeoutMs: 30000 }), y); }
        catch (e) { if (y !== season || !/answered 404/.test(String(e && e.message))) throw e; }   // no file yet before week 1
      }
      return { seasons };
    } });
  // Sleeper: three small read-only calls an hour (their limit is 1,000 a minute)
  add({ id: "sleeper-trending", label: "Sleeper trending players", scope: "public", tier: 2, ttlMs: HOUR, maxStaleSec: 6 * 3600,
    load: async () => ({ state: sleeper.normalizeState(await get(sleeper.URLS.state, { timeoutMs: 15000 })),
      adds: sleeper.normalizeTrending(await get(sleeper.URLS.trending("add"), { timeoutMs: 15000 })),
      drops: sleeper.normalizeTrending(await get(sleeper.URLS.trending("drop"), { timeoutMs: 15000 })) }) });
  add({ id: "open-meteo", label: "Open-Meteo forecast", scope: "public", tier: 2, ttlMs: 30 * MIN, maxStaleSec: 3 * 3600,
    load: async () => {
      // targets come from the public schedule only, never from local sources
      const r = sources["nflverse-games"] ? await sources["nflverse-games"].get({ now: now() }) : null;
      const targets = r && r.data ? pub.weatherTargets(r.data.games.concat(r.data.next ? r.data.next.games : []), now()) : [];
      if (!targets.length) return { forecasts: {}, note: r && r.data ? "No outdoor games in the next 8 days; nothing requested" : "Schedule unavailable; nothing requested" };
      return { forecasts: pub.normalizeWeather(await get(pub.weatherUrl(targets), { timeoutMs: 10000 }), targets), note: null };
    } });
  // Open-Meteo's forecast as the last data fetch saved it, for when it refuses this server (DEC-051). Only where asked for.
  if (opts.savedWeather) add({ id: "open-meteo-saved", label: "Open-Meteo forecast saved by the data fetch", scope: "public", tier: 2, ttlMs: 30 * MIN, maxStaleSec: savedWx.MAX_AGE_MS / 1000,
    load: async () => {
      const om = sources["open-meteo"] ? await sources["open-meteo"].get({ now: now() }) : null;
      if (om && om.data && now() - om.at < 3 * HOUR) return { savedAt: null, forecasts: {}, kickoffs: {}, note: "Not requested: Open-Meteo answers this server" };
      return Object.assign(savedWx.normalizeSaved(await get(savedWx.URL_LATEST, { timeoutMs: 15000 })), { note: null });
    } });
  // Backup weather: the National Weather Service, asked only for outdoor games Open-Meteo has no current forecast for
  // (Open-Meteo's free limit is counted per network address, so shared hosts can be refused). US stadiums only.
  const nwsGrid = new Map();   // "lat,lon" -> hourly forecast address; a stadium's grid cell does not change
  add({ id: "nws", label: "National Weather Service forecast (backup)", scope: "public", tier: 1, ttlMs: 60 * MIN, maxStaleSec: 6 * 3600,
    load: async () => {
      const r = sources["nflverse-games"] ? await sources["nflverse-games"].get({ now: now() }) : null;
      if (!r || !r.data) return { forecasts: {}, note: "Schedule unavailable; nothing requested" };
      const targets = pub.weatherTargets(r.data.games, now());
      const om = sources["open-meteo"] ? await sources["open-meteo"].get({ now: now() }) : null;
      const have = om && om.data && (om.mode === "live" || om.mode === "cached") ? om.data.forecasts || {} : {};
      const need = targets.filter((t) => !have[t.id]);
      if (!need.length) return { forecasts: {}, note: targets.length ? "Not requested: Open-Meteo has a current forecast for every outdoor game" : "No outdoor games in the next 8 days; nothing requested" };
      const forecasts = {}, o = { timeoutMs: 10000, headers: { accept: "application/geo+json" } };
      let failed = 0, outside = 0, last = null;
      for (const t of need) {
        const key = t.at[0].toFixed(4) + "," + t.at[1].toFixed(4);
        try {
          if (!nwsGrid.has(key)) nwsGrid.set(key, pub.nwsHourlyUrl(await get(pub.URLS.nwsPoint(t.at[0], t.at[1]), o)));
          const w = pub.normalizeNws(await get(nwsGrid.get(key), o), t);
          if (w) forecasts[t.id] = w;
        } catch (err) { if (/answered 404/.test(String(err && err.message))) outside++; else { failed++; last = err; } }
      }
      if (failed && !Object.keys(forecasts).length) throw last;
      const bits = [outside ? outside + " outside the United States" : null, failed ? failed + " not answered" : null].filter(Boolean);
      return { forecasts, note: "Backup for " + need.length + " game" + (need.length > 1 ? "s" : "") + " without a current Open-Meteo forecast" + (bits.length ? " (" + bits.join(", ") + ")" : "") };
    } });
  // National Weather Service alerts (F29): outdoor games in the next two days, three stadiums at a time; a point outside
  // NWS coverage (a neutral site abroad) answers 4xx and is skipped, not counted as a failure
  add({ id: "nws-alerts", label: "National Weather Service alerts", scope: "public", tier: 1, ttlMs: 30 * MIN, maxStaleSec: 3 * 3600,
    load: async () => {
      const r = sources["nflverse-games"] ? await sources["nflverse-games"].get({ now: now() }) : null, t0 = now();
      const targets = r && r.data ? pub.weatherTargets(r.data.games.concat(r.data.next ? r.data.next.games : []), t0).filter((x) => Date.parse(x.kickoff) - t0 < 2 * 86400000) : [];
      const alerts = {}, pages = {}, failed = [], outside = [];
      for (let i = 0; i < targets.length; i += 3) {
        await Promise.all(targets.slice(i, i + 3).map(async (tg) => {
          pages[tg.id] = nws.pageFor(tg.at[0], tg.at[1]);
          try { alerts[tg.id] = nws.normalizeAlerts(await get(nws.alertsUrl(tg.at[0], tg.at[1]), { timeoutMs: 10000, headers: { accept: "application/geo+json" } })).filter((x) => nws.overlapsGame(x, tg.kickoff)); }
          catch (e) { (/answered 4\d\d/.test(String(e && e.message)) ? outside : failed).push(tg.id); }
        }));
      }
      if (targets.length && failed.length === targets.length) throw new Error("no answer from NWS for any stadium");
      return { alerts, pages, checked: targets.length, failed, outside,
        note: !targets.length ? (r && r.data ? "No outdoor games in the next two days; nothing requested" : "Schedule unavailable; nothing requested") : failed.length ? "No answer for " + failed.length + " of " + targets.length + " stadiums" : null };
    } });
  for (const [id, [url, publisher]] of Object.entries(pub.URLS.rss))
    add({ id, label: publisher + " NFL RSS", scope: "public", tier: 2, ttlMs: 10 * MIN, maxStaleSec: 2 * 3600,
      load: async () => pub.normalizeRss(await get(url, { as: "text" }), id, publisher) });
  add({ id: "curated-news", label: "Curated news (data/news.json)", scope: "public", tier: 2, ttlMs: 10 * MIN, maxStaleSec: 4 * 86400,
    load: async () => pub.normalizeCurated(pub.readCurated(root), now()) });
  // official media (docs/MEDIA_ARCHITECTURE.md): one failing channel or show is reported, not fatal
  add({ id: "youtube-official", label: "Official NFL and team YouTube channels", scope: "public", tier: 1, ttlMs: 30 * MIN, maxStaleSec: 6 * 3600,
    load: async () => {
      const chans = media.channelList(), failed = [];
      const lists = await media.pool(chans, 4, async (c) => {
        try { return media.normalizeYoutubeFeed(await get(media.YT_FEED(c.channelId), { as: "text", timeoutMs: 10000, retries: 0 }), c); }
        catch (_) { failed.push(c.name); return []; }
      });
      if (chans.length && failed.length === chans.length) throw new Error("no channel feed answered");
      return { videos: lists.flat(), failed };
    } });
  // NFL TV (DEC-022): whether each candidate (the teams' newest press sessions, the league's newest videos) may be embedded, from YouTube's oEmbed
  // endpoint (no key), three at a time. Answers are remembered (`known`: id -> true or false), so a video is checked once;
  // a refusal (401, 403) or a missing video (404) is a "no", not a failure. The payload's reel is built from the current
  // feed with these answers, so a check made on an older copy of the feed never names videos that are no longer there.
  add({ id: "youtube-reel", label: "NFL TV: official videos that may be embedded", scope: "public", tier: 1, ttlMs: 30 * MIN, maxStaleSec: 6 * 3600,
    load: async () => {
      // the feeds as fresh as they are about to be: when they are being fetched now, wait for that answer
      const yt = sources["youtube-official"];
      let r = yt ? await yt.get({ now: now() }) : null;
      if (yt && yt._state.inflight) { await yt._state.inflight; r = { data: yt._state.data }; }
      const cands = r && r.data ? media.reelCandidates(r.data.videos, leagueChannel()) : [];
      const held = (sources["youtube-reel"] && sources["youtube-reel"]._state.data) || {}, known = {};
      for (const v of cands) if (held.known && typeof held.known[v.videoId] === "boolean") known[v.videoId] = held.known[v.videoId];
      if (!cands.length) return { known, reel: [], checked: 0, failed: 0, note: r && r.data ? "No press sessions or league videos to check" : "YouTube feeds unavailable; nothing checked" };
      const todo = cands.filter((v) => !(v.videoId in known)), failed = [];
      await media.pool(todo, 3, async (v) => {
        try { await get(media.OEMBED(v.videoId), { timeoutMs: 8000, retries: 0 }); known[v.videoId] = true; }
        catch (e) { if (/answered (401|403|404)\b/.test(String(e && e.message))) known[v.videoId] = false; else failed.push(v.videoId); }
      });
      if (todo.length && failed.length === todo.length && !Object.keys(known).length) throw new Error("no answer from YouTube's embed check");
      const no = cands.filter((v) => known[v.videoId] === false).length;
      return { known, reel: cands.map((v) => v.videoId).filter((id) => known[id] === true), checked: todo.length, failed: failed.length,
        note: no ? no + " of the " + cands.length + " videos picked do not allow embedding" : failed.length ? "No answer for " + failed.length + " of " + todo.length : null };
    } });
  add({ id: "podcasts-nfl", label: "Official NFL podcasts", scope: "public", tier: 1, ttlMs: 6 * HOUR, maxStaleSec: 2 * 86400,
    load: async () => {
      const failed = [];
      const lists = await media.pool(media.PODCASTS, 2, async ([show, url]) => {
        try { return media.normalizePodcastFeed(await media.readHead(url, { items: 6, fetchImpl }), show, 4, media.feedProgram(url)); }
        catch (_) { failed.push(show); return []; }
      });
      if (failed.length === media.PODCASTS.length) throw new Error("no podcast feed answered");
      return { episodes: media.dedupeEpisodes(lists.flat()), failed };
    } });
  // The Odds API (F04/F23): off unless the owner sets ODDS_API_KEY. 3 credits a look, at most one look every 11 hours
  // per place it runs (the local server; GitHub's data fetch, whose cache carries the last look between runs): about
  // 13 credits a day in all, under the free 500 a month. Each book's prices reach the payload only when the local scope
  // is on; without it they are dropped as soon as they arrive, so no public run or its cache holds them (terms: no
  // re-serving the raw feed; GitHub caches of a public repository can be read by pull requests).
  const oddsKey = opts.oddsApiKey !== undefined ? String(opts.oddsApiKey || "") : String(process.env.ODDS_API_KEY || "").trim();
  add({ id: "odds-api", label: oddsKey ? "The Odds API (US sportsbooks)" : "The Odds API (off: no key)", scope: "public", tier: 2, ttlMs: 11 * HOUR, maxStaleSec: 26 * 3600,
    enabled: !!oddsKey, maxFailures: 2, cooldownMs: 6 * HOUR, minIntervalMs: 11 * HOUR,
    load: async () => {
      const t0 = now(), held = sources["odds-api"] && sources["odds-api"]._state.data, prevCredits = held ? held.credits : null;
      if (!oddsApi.budgetAllows(prevCredits, t0)) throw new Error("credit floor reached: " + prevCredits.remaining + " left this month");
      const r = await oddsApi.fetchOdds(oddsKey, t0, { fetchImpl }), n = oddsApi.normalizeOdds(r.json, t0);
      if (!scopes.includes("local")) n.games = n.games.map((g) => Object.assign({}, g, { books: [] }));
      return Object.assign(n, { credits: r.credits });
    } });
  // The Odds API live scores (F57, DEC-027): licensed live scores for the hosted server, which may not read ESPN
  // (DEC-006, DEC-018). Off unless both ODDS_API_KEY and LIVE_SCORES=odds-api are set; the snapshot scripts pass
  // liveScores: "" so these scores never reach a published file, and a switched-off source reads no cached copy.
  // Calls only while a game is in its window (oddsscores.plan), one every 30 s, slower as the credits left fall,
  // paused below the reserve kept for the odds. Scores only: no quarter or clock (games carry clockKnown: false).
  const liveScores = opts.liveScores !== undefined ? String(opts.liveScores || "") : String(process.env.LIVE_SCORES || "").trim();
  const scoresOn = !!oddsKey && liveScores === "odds-api";
  add(Object.assign({ id: "odds-scores", label: scoresOn ? "The Odds API live scores (no game clock)" : "The Odds API live scores (off)", scope: "public", tier: 2,
    ttlMs: 30000, maxStaleSec: 10 * 60, enabled: scoresOn, maxFailures: 3, cooldownMs: 10 * MIN, minIntervalMs: 30000,
    load: async () => {
      const t0 = now(), st = sources["odds-scores"]._state, held = st.data;
      const r = sources["nflverse-games"] ? await sources["nflverse-games"].get({ now: t0 }) : null;
      const sched = r && r.data ? [].concat(r.data.prev ? r.data.prev.games : [], r.data.games || [], r.data.next ? r.data.next.games : []) : null;
      const p = oddsScores.plan({ schedule: sched, held, nowMs: t0 });
      st.ttlMs = st.minIntervalMs = 30000;
      if (p.why === "paused") throw new Error("paused: " + held.credits.remaining + " credits left, under the " + oddsScores.RESERVE + " kept for the odds; one look every 6 hours until they renew");
      if (!p.call) return Object.assign({ games: [], pendingFinal: [], unmatched: 0, unscored: 0, credits: null, calledAt: null }, held || {},
        { idle: true, note: p.why === "no-schedule" ? "Schedule unavailable, so no game window is known; nothing requested" : "No game on; nothing requested" });
      const res = await oddsScores.fetchScores(oddsKey, t0, { daysFrom: p.daysFrom, fetchImpl });
      const next = oddsScores.fold(held, oddsScores.normalizeScores(res.json), { nowMs: t0, daysFrom: p.daysFrom });
      st.ttlMs = st.minIntervalMs = oddsScores.intervalFor(res.credits);
      return Object.assign(next, { credits: res.credits, calledAt: new Date(t0).toISOString(), daysFrom: p.daysFrom, idle: false, note: null });
    } }, scoresOn ? {} : { cacheDir: null }));
  add({ id: "espn-scoreboard", label: "ESPN scoreboard (local only)", scope: "local", tier: 2, ttlMs: 15000, maxStaleSec: 10 * 60,
    load: async () => espn.normalizeScoreboard(await get(espn.URLS.scoreboard)) });
  add({ id: "espn-news", label: "ESPN news (local only)", scope: "local", tier: 2, ttlMs: 5 * MIN, maxStaleSec: HOUR / 1000,
    load: async () => espn.normalizeNews(await get(espn.URLS.news)) });
  add({ id: "espn-injuries", label: "ESPN injuries (local only)", scope: "local", tier: 2, ttlMs: 30 * MIN, maxStaleSec: 3 * 3600,
    load: async () => espn.normalizeInjuries(await get(espn.URLS.injuries, { timeoutMs: 20000 })) });
  add({ id: "espn-transactions", label: "ESPN transactions (local only)", scope: "local", tier: 2, ttlMs: 30 * MIN, maxStaleSec: 6 * 3600,
    load: async () => espn.normalizeTransactions(await get(espn.URLS.transactions)) });

  const sources = Object.fromEntries(defs.map((d) => [d.id, createSource(Object.assign({ cacheDir }, d))]));
  function leagueChannel() { return (media.channelList().find((c) => c.team == null) || {}).channelId; }

  // Persisted state: first-seen times (the point-in-time clock) and recent game events (kickoffs, scores), which are
  // only observable as changes between polls and must not vanish after the poll that saw them.
  const stateFile = cacheDir ? path.join(cacheDir, "state.json") : null;
  // firstData: when each source first had data in this folder. Items with no time of their own that were first seen
  // then were already there when watching began: their real time is unknown and before that moment, so they are marked
  // (data.beforeWatch) instead of looking brand new after every fresh start.
  let seen = {}, gameEvents = [], firstData = {}, lineHist = {};
  if (stateFile) try {
    const s = JSON.parse(fs.readFileSync(stateFile, "utf8")); seen = s.seen || {}; gameEvents = s.gameEvents || []; firstData = s.firstData || {}; lineHist = s.lines || {};
    if (!s.firstData) {   // a folder from before firstData existed: its earliest first-seen time is when watching began
      const v = Object.values(seen).map(Date.parse).filter(Number.isFinite);
      if (v.length) { const start = new Date(Math.min(...v)).toISOString(); for (const d of defs) firstData[d.id] = start; }
    }
  } catch (_) {}
  const seenAt = (id) => (seen[id] = seen[id] || new Date(now()).toISOString());
  function saveState() {
    if (!stateFile) return;
    const t = now();
    for (const [k, v] of Object.entries(seen)) if (Date.parse(v) < t - 45 * 86400000) delete seen[k];
    gameEvents = gameEvents.filter((e) => Date.parse(e.ts) >= t - GAME_EVENT_KEEP);
    try { fs.mkdirSync(cacheDir, { recursive: true }); writeWhole(stateFile, JSON.stringify({ seen, gameEvents, firstData, lines: lineHist })); } catch (_) {}
  }
  // The start of watching, when event e's only time is its first-seen time and it was first seen in the first
  // computation that had its source's data; otherwise null. Game events are changes seen live, never a backlog.
  const WATCH_START_MS = 10000;
  function beforeWatch(e) {
    if (e.type === "game") return null;
    const s = Date.parse(seen[e.id]), f = Date.parse(firstData[e.source]), ts = Date.parse(e.ts);
    if (!Number.isFinite(s) || !Number.isFinite(f) || !Number.isFinite(ts)) return null;
    return Math.abs(ts - s) < 2000 && s - f >= -1000 && s - f < WATCH_START_MS ? firstData[e.source] : null;
  }

  function toGame(e) {
    const st = team(e.home).stadium;
    return { id: e.id, gid: null, week: null, kickoff: e.kickoff, away: e.away, home: e.home, state: e.state, period: e.period, clock: e.clock, awayScore: e.awayScore, homeScore: e.homeScore,
      situation: e.situation, venue: e.venue || { name: st.name, city: st.city, indoor: st.roof === "dome" || st.roof === "fixed", neutral: false }, broadcast: e.broadcast,
      odds: e.odds, weather: null, winProb: e.winProb, source: "espn-scoreboard" };
  }

  const prevState = new Map();   // game id -> {state, awayScore, homeScore, at: when that data was fetched}
  let memo = null, lastGameIds = new Set();
  const inflight = { full: null, quick: null };

  // fresh: fetch every source now instead of serving cache while refreshing (used by the daily snapshot).
  // waitMs: answer within about this long (the page's requests): a source still loading then is left out and reported
  // "pending", and keeps loading for the next answer. The schedule and the live scoreboard are always waited for. A
  // server that has just started (after a deploy, or Render's free plan waking up) needs up to half a minute to read
  // every source, longer than the page waits (DEC-025).
  function universe({ fresh = false, waitMs = 0 } = {}) {
    const t = now(), mode = !fresh && waitMs > 0 ? "quick" : "full";
    if (!fresh && memo && t - memo.at < 5000 && (mode === "quick" || memo.complete)) return Promise.resolve(memo.u);
    if (inflight[mode]) return inflight[mode];           // one computation at a time per mode; concurrent callers share it
    inflight[mode] = compute(t, fresh, mode === "quick" ? waitMs : 0).finally(() => { inflight[mode] = null; });
    return inflight[mode];
  }

  async function compute(t, fresh, waitMs = 0) {
    const got = {}, cut = new Set();
    let timer = null;
    const deadline = waitMs > 0 ? new Promise((ok) => { timer = setTimeout(ok, waitMs); if (timer.unref) timer.unref(); }) : null;
    await Promise.all(Object.entries(sources).map(async ([id, s]) => {
      const p = s.get({ now: t, force: fresh });
      if (!deadline || MUST_WAIT.has(id)) { got[id] = await p; return; }
      const r = await Promise.race([p.then((v) => ({ v })), deadline.then(() => null)]);
      if (r) got[id] = r.v; else { got[id] = { data: null, at: 0, mode: "pending" }; cut.add(id); }
    }));
    clearTimeout(timer);
    const data = (id) => (got[id] && got[id].data) || null;
    const at = (id) => (got[id] && got[id].at ? new Date(got[id].at).toISOString() : new Date(t).toISOString());
    for (const id of Object.keys(sources)) if (!firstData[id] && data(id)) firstData[id] = new Date(t).toISOString();

    // games: nflverse base, ESPN overlay joined on the ESPN event id nflverse records, weather from Open-Meteo
    const nv = data("nflverse-games"), sb = data("espn-scoreboard"), os = data("odds-scores");
    // one week's nflverse games with ESPN's scoreboard laid over them; ESPN games nflverse does not list are added when
    // they fall within that week, but never a game the schedule has in another week (ESPN keeps showing last week's
    // games for a day or two after the schedule moves on)
    const sameGame = (x, e) => x.id === e.id || (x.away === e.away && x.home === e.home && Math.abs(Date.parse(x.kickoff) - Date.parse(e.kickoff)) < 4 * 86400000);
    const scheduled = nv ? [].concat(nv.prev ? nv.prev.games : [], nv.games, nv.next ? nv.next.games : []) : [];
    const withScoreboard = (base) => {
      const list = (base || []).map((g) => Object.assign({}, g));
      const kicks = list.map((g) => Date.parse(g.kickoff));
      const inWindow = (k) => !list.length || (k >= Math.min(...kicks) - 3 * 86400000 && k <= Math.max(...kicks) + 3 * 86400000);
      if (sb) for (const e of sb.games) {
        const g = list.find((x) => sameGame(x, e));
        if (!g) { if (inWindow(Date.parse(e.kickoff)) && !scheduled.some((x) => sameGame(x, e))) list.push(toGame(e)); continue; }
        Object.assign(g, { id: e.id, state: e.state, period: e.period, clock: e.clock, awayScore: e.awayScore, homeScore: e.homeScore, situation: e.situation,
          winProb: e.winProb, broadcast: e.broadcast || g.broadcast, source: "espn-scoreboard", odds: e.odds || g.odds, kickoff: e.kickoff || g.kickoff });
        if (e.venue) g.venue = Object.assign({}, g.venue, { indoor: g.venue.indoor || e.venue.indoor });
      }
      // The Odds API's live scores (hosted server): only on scheduled games ESPN did not cover, and never over a final
      // the schedule already records. Score and state only; the clock is unknown, not zero.
      if (os) for (const s of os.games || []) {
        if (s.state === "pre") continue;
        const g = list.find((x) => oddsScores.sameGame(x, s));
        if (!g || g.source === "espn-scoreboard" || g.state === "post") continue;
        const flip = oddsScores.reversed(g, s);   // listed with home and away the other way round: scores swap with them
        Object.assign(g, { state: s.state, awayScore: flip ? s.homeScore : s.awayScore, homeScore: flip ? s.awayScore : s.homeScore, period: null, clock: null, clockKnown: false, situation: null, winProb: null,
          scoreAt: s.scoreAt || null, checkedAt: s.checkedAt, source: "odds-scores" });
      }
      return list;
    };
    let games = withScoreboard(nv ? nv.games : []), week = nv ? nv.week : sb ? sb.week : null, seasonType = nv ? nv.seasonType : "regular", ended = null;
    // Week rollover: the moment the live feed shows every game of the schedule's week final (or ESPN's scoreboard has
    // already moved to the next regular-season week), the next week is shown, instead of waiting hours for the schedule
    // file to record the last score. The finished week's games still give their finals (events, recentFinals).
    if (nv && nv.next && nv.next.games.length) {
      const ofWeek = games.filter((g) => g.week === nv.week && g.gid);
      const allFinal = ofWeek.length > 0 && ofWeek.every((g) => g.state === "post");
      const espnAhead = sb && nv.seasonType === "regular" && nv.next.seasonType === "regular" && sb.week === nv.next.week;
      if (allFinal || espnAhead) { ended = ofWeek; games = withScoreboard(nv.next.games); week = nv.next.week; seasonType = nv.next.seasonType; }
    }
    // the last week's finals, so the page can count a result its simulation data does not have yet: the week just rolled
    // past, else the schedule's previous week
    const finalGames = (ended || (nv && nv.prev ? nv.prev.games : [])).filter((g) => g.state === "post" && Number.isFinite(g.awayScore) && Number.isFinite(g.homeScore));
    // a current Open-Meteo forecast first, then the one the data fetch saved (if newer than ours), then the backup, then
    // an older Open-Meteo forecast
    const wx = (data("open-meteo") || {}).forecasts || {}, wxB = (data("nws") || {}).forecasts || {};
    const wxNow = got["open-meteo"] && (got["open-meteo"].mode === "live" || got["open-meteo"].mode === "cached");
    for (const g of games) g.weather = g.venue.indoor ? null : (wxNow && wx[g.id]) || savedWx.savedFor(data("open-meteo-saved"), g, t, (got["open-meteo"] && got["open-meteo"].at) || 0) || wxB[g.id] || wx[g.id] || null;
    // NWS alerts (F29) in force around a game's kickoff
    const nwsData = data("nws-alerts") || {};
    for (const g of games) {
      const al = nwsData.alerts && nwsData.alerts[g.id];
      if (al && al.length) g.alerts = al.map((x) => Object.assign({}, x, { source: "nws-alerts", url: (nwsData.pages && nwsData.pages[g.id]) || null }));
    }
    // The Odds API: the median line across US books on each game; each book's own prices only on the local server
    const oa = data("odds-api");
    if (oa) for (const m of oa.games || []) {
      const g = games.find((x) => x.home === m.home && x.away === m.away && Math.abs(Date.parse(x.kickoff) - Date.parse(m.kickoff)) < 36 * HOUR);
      if (!g) continue;
      g.market = Object.assign({ source: "odds-api", provider: "The Odds API", at: at("odds-api") }, m.consensus);
      if (scopes.includes("local")) g.books = m.books.map((b) => Object.assign({ source: "odds-api" }, b));
    }
    // line history (F23): each source's line, stamped with when that source's data was fetched
    lineHist = lineHistory.observeLines(lineHist, games, (sid) => at(sid), t);
    games.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
    lastGameIds = new Set(games.concat(finalGames).map((g) => g.id));

    const events = [];
    const push = (e) => events.push(Object.assign({ subtype: null, players: [], url: null, sourceCount: 1, gameId: null, data: {} }, e, { seenAt: seenAt(e.id) }));
    const stamp = (id) => seen[id] || new Date(t).toISOString();

    for (const g of games.concat(ended || [])) {
      const label = g.away + " " + g.awayScore + ", " + g.home + " " + g.homeScore;
      const prev = prevState.get(g.id);
      const keep = (e) => { if (!gameEvents.some((x) => x.id === e.id)) gameEvents.push(Object.assign({}, e, { seenAt: seenAt(e.id) })); };
      // A change is only known to have happened between the last data that did not show it (prev.at) and the first
      // that did (seenNow, the source's own fetch time). gameTime() dates it inside that gap and says how sure it is.
      const seenNow = Date.parse(g.checkedAt || at(g.source)), publisher = GAME_PUBLISHER[g.source] || "nflverse";
      if (prev && prev.state === "pre" && g.state === "in") { const id = "game-" + hash(g.id, "kickoff");
        const w = gameTime(prev.at, seenNow, Date.parse(g.kickoff));
        keep({ id, type: "game", subtype: "kickoff", ts: seen[id] || w.ts, teams: [g.away, g.home], title: "Kickoff: " + g.away + " at " + g.home, source: g.source, publisher,
          importance: 30, confidence: 0.99, sourceCount: 1, sources: [], players: [], url: null, gameId: g.id, data: w.data }); }
      if (prev && g.state === "in" && (prev.awayScore !== g.awayScore || prev.homeScore !== g.homeScore)) {
        const da = g.awayScore - prev.awayScore, dh = g.homeScore - prev.homeScore, id = "game-" + hash(g.id, g.awayScore, g.homeScore);
        // one team up by at most a touchdown with a two-point try is one score; anything else may be several, so the
        // title does not name a scorer it cannot be sure of
        const one = (da === 0) !== (dh === 0) && Math.max(da, dh) > 0 && Math.max(da, dh) <= 8, who = dh > da ? g.home : g.away;
        const w = gameTime(prev.at, seenNow, null);
        keep({ id, type: "game", subtype: "score", ts: seen[id] || w.ts, teams: [g.away, g.home], title: (one ? who + " scores: " : "Score update: ") + label + (g.period != null ? " (Q" + g.period + " " + g.clock + ")" : ""), source: g.source,
          publisher, importance: 35, confidence: 0.99, sourceCount: 1, sources: [], players: [], url: null, gameId: g.id, data: w.data });
      }
      prevState.set(g.id, { state: g.state, awayScore: g.awayScore, homeScore: g.homeScore, at: Number.isFinite(seenNow) ? seenNow : t });
      if (g.state === "post") {
        // dated by when the game was played (kickoff plus a typical 3 h 15 min), not by when a feed first reported it
        const id = "game-" + hash(g.id, "final"), ended = Math.min(t, Date.parse(g.kickoff) + 3.25 * HOUR);
        push({ id, type: "game", subtype: "final", ts: new Date(Number.isFinite(ended) ? ended : t).toISOString(), teams: [g.away, g.home], title: "Final: " + label, source: g.source,
          publisher, importance: 45, confidence: 0.99, sources: [], gameId: g.id, data: { tsEstimated: true } }); }
      const o = g.odds;
      if (o && o.spread.open != null && o.spread.current != null && g.state === "pre") {
        const d = o.spread.current - o.spread.open, id = "odds-" + hash(g.id, o.spread.current);
        if (Math.abs(d) >= 1.5) push({ id, type: "odds_move", subtype: "spread", ts: stamp(id), teams: [g.away, g.home],
          title: g.away + " at " + g.home + ": home spread moved " + o.spread.open + " to " + o.spread.current, source: o.source, publisher: o.provider,
          importance: Math.min(100, Math.round(30 + 10 * Math.abs(d))), confidence: 0.9, sources: [], gameId: g.id, data: { open: o.spread.open, current: o.spread.current } });
      }
      if (g.weather && g.weather.flags.length && g.state === "pre") {
        const w = g.weather, id = "wx-" + hash(g.id, w.flags.join(","));
        const wPub = w.source === "nws" ? ["National Weather Service", "https://www.weather.gov/"] : ["Open-Meteo", "https://open-meteo.com/"];
        push({ id, type: "weather", subtype: w.flags[0], ts: seen[id] || w.savedAt || at(w.source), teams: [g.away, g.home],
          title: g.away + " at " + g.home + ": " + [w.windMph != null ? "wind " + Math.round(w.windMph) + " mph" + (w.gustMph ? ", gusts " + Math.round(w.gustMph) : "") : null,
            w.precipProb != null ? "precipitation chance " + w.precipProb + "%" : null, w.tempF != null ? Math.round(w.tempF) + "°F" : null].filter(Boolean).join(", ") + " at kickoff",
          source: w.source, publisher: wPub[0], importance: Math.max(...w.flags.map((f) => WX_IMPORTANCE[f] || 20)), confidence: 0.7,
          sources: [{ publisher: wPub[0], url: wPub[1] }], gameId: g.id, data: Object.assign({ flags: w.flags }, w.savedAt ? { savedAt: w.savedAt } : {}) });
      }
      // NWS alerts: the warning's own words and issue time, credited to the National Weather Service
      for (const al of (g.state !== "post" && g.alerts) || []) {
        const id = "nws-" + hash(al.id, g.id), until = al.ends ? " until " + new Date(al.ends).toISOString() : "";
        push({ id, type: "weather", subtype: "nws-alert", ts: al.sent || at("nws-alerts"), teams: [g.away, g.home],
          title: al.event + " at " + (g.venue && g.venue.city ? g.venue.city : g.home) + " for " + g.away + " at " + g.home + (al.headline ? ": " + al.headline : until),
          url: al.url, source: "nws-alerts", publisher: "National Weather Service", importance: NWS_IMPORTANCE[al.severity] || 30, confidence: 0.95,
          sources: [{ publisher: "National Weather Service", url: al.url }], gameId: g.id, data: { severity: al.severity, onset: al.onset, ends: al.ends } });
      }
    }
    // saved game events come back only from sources switched on here: a public run that once had live scores switched
    // on (they share the public cache folder) must not replay them into a snapshot made with them off
    for (const e of gameEvents) if (Date.parse(e.ts) >= t - GAME_EVENT_KEEP && sources[e.source] && sources[e.source]._state.enabled) push(e);

    // injuries: nflverse's weekly report (public) and ESPN's list (local), compared player by player. Quarterback
    // starters come from nflverse's record of who started each team's last game.
    const injuries = {};
    const nvInj = data("nflverse-injuries"), esInj = data("espn-injuries"), starters = (nv && nv.starters) || {};
    // same full name, or same first initial and last name ("C.J." / "CJ"); a shared last name alone is not enough
    const initLast = (s) => plain(String(s || "").trim().charAt(0)) + "|" + lastName(s);
    const lastStart = (a, p) => (p.pos === "QB" && starters[a] ? plain(p.name) === plain(starters[a]) || initLast(p.name) === initLast(starters[a]) : p.starter);
    // The team's current depth chart decides first: first in any offensive or defensive slot (or kicker, punter, long
    // snapper) is a starter; a lower rank is not. Matched by the player's nflverse or ESPN id, else by full name on the
    // same team. Players not on the chart (often those on injured reserve) fall back to the older rules.
    const depth = data("nflverse-depth");
    const ST_STARTERS = new Set(["PK", "P", "LS"]), NOT_PLAYING = new Set(["Out", "Doubtful", "Injured Reserve", "Reserve", "Suspended", "Physically Unable to Perform"]);
    const sameMan = (r, p) => (p.gsisId && r.gsisId === p.gsisId) || (p.espnId && r.espnId === String(p.espnId)) || (!p.gsisId && !p.espnId && plain(r.name) === plain(p.name));
    // One list of names per place on the field. Three wide receivers start, each in a place of his own (pos_slot), though
    // the chart numbers all receivers in one run (1 to 7): the first named in each place is that place's starter (DEC-082).
    const placeOf = (r) => r.slot + "|" + (r.place == null ? "" : r.place);
    const depthPlace = (a, p) => {
      const rows = ((depth && depth.teams[a]) || []).filter((r) => r.group !== "Special Teams" || ST_STARTERS.has(r.slot));
      const spots = rows.filter((r) => sameMan(r, p)).map((r) => { const line = rows.filter((x) => placeOf(x) === placeOf(r)).sort((x, y) => x.rank - y.rank), ahead = line.filter((x) => x.rank < r.rank).length;
        const places = new Set(rows.filter((x) => x.slot === r.slot).map(placeOf)).size;   // a second-stringer with no first named is still not the starter
        return { slot: r.slot, rank: !ahead && r.rank > places ? r.rank : 1 + ahead, line }; });
      return spots.sort((x, y) => x.rank - y.rank)[0] || null;
    };
    // Who the chart names next behind a starter, passing over those who are out themselves. down(row): that player's own
    // listing, or null. Read from the chart as it stands: who a coach will really play is not known.
    const nextUp = (a, spot, down) => {
      const behind = spot.line.filter((r) => r !== spot.line[0]).map((r) => ({ name: r.name, status: down(r), row: r })), k = behind.findIndex((x) => !NOT_PLAYING.has(x.status));
      // the man may already be first in another place, so he cannot simply step in
      const other = k < 0 ? null : depthPlace(a, behind[k].row), first = other && other.rank === 1 && placeOf(other.line[0]) !== placeOf(spot.line[0]) ? other.slot : null;
      return { ...(first ? { first } : {}), name: k < 0 ? null : behind[k].name, status: k < 0 ? null : behind[k].status, skipped: (k < 0 ? behind : behind.slice(0, k)).map((x) => x.name).slice(0, 4) };
    };
    const isStarter = (a, p) => {
      const spot = depthPlace(a, p);
      if (spot) { p.depthRank = spot.rank; p.slot = spot.slot; p.starterSource = "depth chart"; return spot.rank === 1; }
      const s = lastStart(a, p); p.starterSource = s == null ? null : p.pos === "QB" && starters[a] ? "last start" : p.source === "espn-injuries" ? "ESPN" : null;
      return s;
    };
    const pubName = (src) => (src === "espn-injuries" ? "ESPN" : "nflverse");
    // availability history (F56, DEC-026): official designations by week, joined by nflverse id only. ESPN-listed
    // players get their id through the roster crosswalk (ESPN id); a player with no id gets no history.
    const ro = data("nflverse-rosters");
    const espnToGsis = {}, byTeamName = {};
    if (ro && ro.byGsis) for (const r of Object.values(ro.byGsis)) {
      if (r.espnId) espnToGsis[String(r.espnId)] = r.gsisId;
      const k = r.team + "|" + plain(r.name); (byTeamName[k] = byTeamName[k] || []).push(r.gsisId);
    }
    // the same rule as the depth chart's: full name on the same team, and only when exactly one roster player has it
    const idFor = (a, p) => {
      if (p.gsisId) return [p.gsisId, "id"];
      if (p.espnId && espnToGsis[String(p.espnId)]) return [espnToGsis[String(p.espnId)], "ESPN id"];
      const c = byTeamName[a + "|" + plain(p.name)]; return c && c.length === 1 ? [c[0], "name on the team's roster"] : [null, null];
    };
    const avUpTo = Math.max((nvInj && nvInj.hist && nvInj.week) || 0, (ro && ro.reserve && ro.week) || 0);
    const avHistory = (a, gsis) => (avUpTo ? AV.history({ gsis, team: a, upTo: avUpTo, hist: nvInj && nvInj.hist, reserve: ro && ro.reserve, onRoster: ro && ro.onRoster, played: nv && nv.played }) : null);
    for (const a of ABBRS) {
      const list = [];
      for (const p of (esInj && esInj.teams[a]) || []) list.push(Object.assign({}, p));
      for (const p of (nvInj && nvInj.teams[a]) || []) {
        let m = list.find((x) => plain(x.name) === plain(p.name));
        if (!m) {   // nicknames ("Gabe" / "Gabriel"): same last name and position, and only one such player
          const c = list.filter((x) => !x.also && x.source !== p.source && lastName(x.name) === lastName(p.name) && (!x.pos || !p.pos || x.pos === p.pos));
          if (c.length === 1) m = c[0];
        }
        if (!m) { list.push(Object.assign({}, p)); continue; }
        m.also = { source: p.source, status: p.status, practice: p.practice, week: nvInj.week };
        if (!m.gsisId && p.gsisId) m.gsisId = p.gsisId;
        if (m.status !== p.status && !(m.status === "Injured Reserve" && p.status === "Out")) m.disagree = true;
      }
      // the newest roster week's reserve lists, minus players already listed (ESPN lists injured reserve itself)
      for (const p of list) { const [g, how] = idFor(a, p); if (g && !p.gsisId) { p.gsisId = g; p.idMatch = how; } }
      const listed = new Set(list.map((p) => p.gsisId).filter(Boolean));
      const reserve = ((ro && ro.reserveNow && ro.reserveNow[a]) || []).filter((r) => !listed.has(r.gsisId))
        .map((r) => Object.assign({}, r, { source: "nflverse-rosters", history: avHistory(a, r.gsisId) }));
      if (!list.length && !reserve.length) continue;
      for (const p of list) {
        const hst = avHistory(a, p.gsisId); if (hst) p.history = hst;
        p.starter = isStarter(a, p);
        const w = injuryWeight(p.status, p.pos, p.starter);
        if (w * 100 >= 25 || (p.disagree && w * 100 >= 10)) {
          const id = "inj-" + hash(a, plain(p.name), p.status);
          push({ id, type: "injury", subtype: p.status, ts: p.date || stamp(id), teams: [a], players: [{ name: p.name, pos: p.pos }],
            title: p.name + " (" + (p.pos || "?") + ") listed " + p.status + (p.disagree ? " (nflverse's week " + p.also.week + " report: " + p.also.status + ")" : ""),
            source: p.source, publisher: pubName(p.source), importance: Math.round(Math.min(100, w * 100)), confidence: p.disagree ? 0.6 : p.also ? 0.92 : 0.85,
            sourceCount: p.also ? 2 : 1, sources: [{ publisher: pubName(p.source), url: null }].concat(p.also ? [{ publisher: pubName(p.also.source), url: null }] : []),
            data: { status: p.status, starter: p.starter, disagree: !!p.disagree, other: p.also || null } });
        }
      }
      // a reserve player the depth chart no longer lists has no known role (null), except a quarterback who did not start last
      for (const r of reserve) { const c = Object.assign({}, r), s = isStarter(a, c); if (s != null) r.starter = s; if (c.slot) r.slot = c.slot; }
      const down = (row) => { const l = list.find((p) => sameMan(row, p)); return l ? l.status : reserve.some((p) => sameMan(row, p)) ? "Reserve" : null; };
      for (const p of /** @type {any[]} */ (list).concat(reserve)) if (p.starter === true && p.slot) p.nextUp = nextUp(a, depthPlace(a, p), down);
      injuries[a] = { burden: teamBurden(list, reserve), out: list.filter((p) => p.status === "Out").length, doubtful: list.filter((p) => p.status === "Doubtful").length,
        questionable: list.filter((p) => p.status === "Questionable").length, ir: list.filter((p) => p.status === "Injured Reserve").length,
        // true only when the quarterback who started the team's last game is out; unknown starters do not count
        qbOut: starterQbOut(list, reserve),
        reportWeek: nvInj ? nvInj.week : null, depthAsOf: depth && depth.asOf[a] ? depth.asOf[a] : null, players: list,
        reserve, rosterWeek: ro && ro.reserve ? ro.week : null };
    }

    // the player pool, before the transactions: each roster move takes the words and day of the transaction behind it
    /** @type {any} */ const pool = POOL.buildPool({ season, roster: data("nflverse-rosters"), players: data("nflverse-players"), stats: (data("nflverse-player-stats") || {}).seasons || null, depth: data("nflverse-depth"),
      coaches: (nv && nv.coaches) || null, records: (nv && nv.records) || null, history: sharedJson("nfl_history.json"), staff: sharedJson("staff.json"), fit: sharedJson("pool_fit.json"), injuries });
    const tx = data("nflverse-transactions"), named = TXN.nameMoves(pool && pool.moves, tx, nv ? TXN.weekStarts(nv.week, nv.games.map((g) => g.kickoff)) : null,
      Date.parse((ro && ro.fileDated) || "") || t, (ro && ro.pool) || []);
    if (pool && pool.moves) { pool.moves = named.moves; if (named.compared) pool.txDay = tx.newest; }   // txDay: the list and the rosters were compared

    // transactions: ESPN's on the local server, where they come with a time and sooner; nflverse's, by day, everywhere else
    const txWeight = (x) => Math.min(100, Math.round((TX_IMPORTANCE[x.kind] || 10) * (/\bQB\b/.test(x.text) ? 1.6 : 1)));
    const posOf = {}; for (const p of (data("nflverse-players") || {}).list || []) posOf[p.gsisId] = p.pos;   // on no roster this season; the rosters' own word goes over it
    for (const p of (ro && ro.pool) || []) posOf[p.gsisId] = p.pos;
    for (const p of Object.values((ro && ro.byGsis) || {})) if (p.pos) posOf[p.gsisId] = p.pos;
    const filed = tx ? TXN.recent(tx, { nowMs: t, posOf: (id) => posOf[id] || null, weight: txWeight }) : null;
    for (const x of (filed && filed.items) || []) if (named.undone.has(x.id)) delete x.latest;   // the rosters show him gone from that team since
    const transactions = (data("espn-transactions") || (filed && filed.items) || []).slice().sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
    for (const x of transactions) {
      const imp = txWeight(x);
      if (x.source === "nflverse-transactions") {
        push({ id: x.id, type: "transaction", subtype: x.kind, ts: x.date, teams: [x.team].concat(x.from || []), players: [{ name: x.name, pos: x.pos }], title: x.text, source: x.source, publisher: "nflverse",
          importance: imp, confidence: 0.9, sources: [{ publisher: "nflverse", url: null }], data: Object.assign({ kind: x.kind, dateOnly: true, list: x.list, gsisId: x.gsisId, latest: !!x.latest }, x.waivedOn ? { waivedOn: x.waivedOn } : {}, x.cleared ? { cleared: x.cleared } : {}, x.same ? { same: true } : {}, named.used[x.id] ? { move: named.used[x.id] } : {}) });
        continue;
      }
      push({ id: "tx-" + hash(x.team, x.text, x.date), type: "transaction", subtype: x.kind, ts: x.date, teams: [x.team], title: x.text, source: x.source, publisher: "ESPN",
        importance: imp, confidence: 0.95, sources: [{ publisher: "ESPN", url: null }], data: { kind: x.kind } });
    }

    // headlines: clustered across publishers and scored. An item with no publication time takes the time we first saw
    // it. A story keeps the id it was first recorded under even if the feed's representative copy changes.
    const items = [];
    for (const id of ["rss-yahoo", "rss-espn", "rss-fox", "espn-news"]) for (const it of data(id) || []) {
      const iid = "item-" + hash(it.url);
      items.push(Object.assign({}, it, { iid, ts: it.ts || seenAt(iid) }));
    }
    for (const c of data("curated-news") || []) {
      if (c.kind === "qb_change") push({ id: "cur-" + hash(c.url), type: "qb_change", subtype: null, ts: c.ts, teams: c.teams, title: c.title, url: c.url, source: "curated-news",
        publisher: c.publisher, importance: 85, confidence: confidence(2), sources: [{ publisher: c.publisher, url: c.url }], data: { dateOnly: true } });
      else items.push(Object.assign({}, c, { iid: "item-" + hash(c.url) }));
    }
    for (const cl of clusterNews(items)) {
      const pubs = [...new Map(cl.members.map((m) => [m.publisher, { publisher: m.publisher, url: m.url }])).values()];
      const ids = cl.members.map((m) => "news-" + hash(m.url)).sort();
      const id = ids.find((x) => seen[x]) || ids[0];
      // a named reporter's item (his byline in a feed, or a headline crediting him) is marked as a report and raised
      // (DEC-035); it stays a reported claim and changes no official status
      const report = reporters.reportOf(cl.members);
      const workouts = cl.members.flatMap((m) => m.workouts || []);
      const imp = newsImportance({ title: cl.title, tier: cl.tier, sourceCount: pubs.length, ts: cl.ts, teams: cl.teams, now: t });
      push({ id, type: "news", subtype: report ? "report" : null, ts: cl.ts, teams: cl.teams, title: cl.title, url: cl.url, source: cl.source, publisher: cl.publisher,
        importance: Math.min(100, imp + reporters.reportBoost(report)), confidence: confidence(cl.tier, pubs.length),
        sourceCount: pubs.length, sources: pubs, data: Object.assign(cl.dateOnly ? { dateOnly: true } : {}, report ? { report } : {}, workouts.length ? { workouts } : {}) });
    }

    const byId = new Map(); for (const e of events) if (!byId.has(e.id)) byId.set(e.id, e);
    for (const e of byId.values()) { const b = beforeWatch(e); if (b) e.data = Object.assign({}, e.data, { beforeWatch: b }); }
    // newest first; items whose time is unknown (already there when watching began) after every item with a real time
    const evs = [...byId.values()].sort((x, y) => (x.data.beforeWatch ? 1 : 0) - (y.data.beforeWatch ? 1 : 0) || Date.parse(y.ts) - Date.parse(x.ts)).slice(0, 500);
    saveState();
    // status describes the data actually used in this payload, not a refresh that landed afterwards
    const st = {}; for (const [id, s] of Object.entries(sources)) st[id] = s.status(t, got[id]);
    // left out of this answer: still loading (even if it finished a moment after the deadline)
    for (const id of cut) st[id] = Object.assign({}, st[id], { status: "pending", lastOk: null, ageSec: null });
    if (st["open-meteo"] && data("open-meteo")) st["open-meteo"].note = data("open-meteo").note || null;
    // its age is the forecast's, not that of our reading the file
    if (st["open-meteo-saved"] && data("open-meteo-saved")) {
      const d = data("open-meteo-saved"), x = st["open-meteo-saved"], at0 = Date.parse(d.savedAt); x.note = d.note || null;
      if (Number.isFinite(at0)) { x.lastOk = d.savedAt; x.ageSec = Math.max(0, Math.round((t - at0) / 1000)); if (x.ageSec > x.maxStaleSec) { x.status = "stale"; x.note = "Too old to use"; } }
      else if (!d.note) { x.lastOk = null; x.ageSec = null; x.status = "down"; x.note = "The last data fetch had no Open-Meteo forecast"; }
    }
    if (st["nws-alerts"] && data("nws-alerts")) st["nws-alerts"].note = data("nws-alerts").note || null;
    if (st["odds-api"]) {
      const d = data("odds-api"), c = d && d.credits;
      st["odds-api"].note = !oddsKey ? "Off: set ODDS_API_KEY on the server to switch it on" : [c && c.remaining != null ? c.remaining + " credits left this month (" + oddsApi.CREDITS_PER_CALL + " a look)" : null,
        d && d.unmatched ? d.unmatched + " games with team names not recognised" : null].filter(Boolean).join("; ") || null;
    }
    if (st["odds-scores"]) {
      const d = data("odds-scores"), c = d && d.credits, every = Math.round(sources["odds-scores"]._state.minIntervalMs / 1000);
      st["odds-scores"].note = !scoresOn ? (oddsKey ? "Off: set LIVE_SCORES=odds-api on the hosted server to switch it on" : "Off: needs ODDS_API_KEY and LIVE_SCORES=odds-api on the hosted server")
        : [d && d.note ? d.note : "Scores only, no game clock; one look every " + (every >= 3600 ? Math.round(every / 3600) + " h" : every + " s") + " while a game is on",
          c && c.remaining != null ? c.remaining + " credits left" + (c.remaining < oddsScores.RESERVE ? " (paused: under the " + oddsScores.RESERVE + " kept for the odds)" : "") : null,
          d && d.unmatched ? d.unmatched + " games with team names not recognised" : null, d && d.unscored ? d.unscored + " finished games without both scores" : null].filter(Boolean).join("; ");
      // idle (no game on, nothing asked for): the age is that of the last real call, so a panel listing this source
      // does not read fresher than its data
      if (d && d.idle) Object.assign(st["odds-scores"], { lastOk: d.calledAt || null, ageSec: d.calledAt ? Math.max(0, Math.round((t - Date.parse(d.calledAt)) / 1000)) : null });
    }
    if (st["nflverse-transactions"] && tx) st["nflverse-transactions"].note = TXN.noteOf(tx, filed);
    if (st["nws"] && data("nws")) st["nws"].note = data("nws").note || null;
    // both clocks, what the checks found, and what each source may be called (DEC-055)
    const asOf = {}, weeks = {};
    for (const [id, x] of Object.entries(st)) {
      const reg = registry.get(id) || {}, d = data(id), facts = cut.has(id) || x.status === "disabled" ? null : CLOCK.judge(id, CLOCK.factsAt(id, d, d && d.fileDated), reg.limits, d, t);
      if (facts) { x.facts = facts; if (facts.at) asOf[id] = facts.at; }
      if (d && ["nflverse-injuries", "nflverse-rosters"].includes(id)) weeks[id] = d.week;
      x.kind = reg.label || "reported"; if (reg.by) x.by = reg.by; if (reg.limits) x.everySec = Math.round(reg.limits.everyH * 3600);
      const leads = factRules.filter(([, r]) => r.lead === id && r.authority).map(([k]) => k); if (leads.length) x.leads = leads;
    }
    const together = CHECK.checkTogether({ asOf, weeks, week: nv ? nv.week : null, now: t });
    for (const [id, x] of Object.entries(st)) { const f = ((data(id) || {}).checks || []).concat(together[id] || []), bad = CHECK.holds(f)[0]; if (f.length && x.status !== "disabled") { x.checks = f; if (bad) x.problem = bad.rule + ": " + bad.detail; } }
    for (const id of ["youtube-official", "podcasts-nfl"]) { const d = data(id); if (st[id] && d && d.failed && d.failed.length) st[id].note = "No answer from: " + d.failed.join(", "); }
    if (st["youtube-reel"] && data("youtube-reel")) st["youtube-reel"].note = data("youtube-reel").note || null;
    // last, so no source's own note (The Odds API's says "set ODDS_API_KEY") hides why it is switched off here
    for (const id of off) if (st[id]) st[id].note = OFF_NOTES[id] || "Off here (FABRIC_OFF)";

    // media: official channels (configuration), their latest videos, and the latest podcast episodes
    let mediaBlock;
    if (sources["youtube-official"] || sources["podcasts-nfl"]) {
      const seenVid = new Set();
      const unique = ((data("youtube-official") || {}).videos || []).filter((v) => !seenVid.has(v.videoId) && seenVid.add(v.videoId));
      const videos = media.quota(unique, { perChannel: 8, shorts: 3 });   // every channel keeps its newest videos
      const podcasts = ((data("podcasts-nfl") || {}).episodes || []).slice().sort((x, y) => Date.parse(y.published) - Date.parse(x.published)).slice(0, 30);
      // the contract is enforced here, at the boundary: an item that fails it is dropped, not served
      // NFL TV: this feed's candidates that the embed check has said yes to
      const known = (data("youtube-reel") || {}).known || {};
      const reel = media.reelCandidates(unique, leagueChannel()).map((v) => v.videoId).filter((id) => known[id] === true);
      mediaBlock = require("../contract").cleanMedia({ channels: media.channelList(), videos, podcasts, reel });
    }
    const u = { v: 1, generatedAt: new Date(t).toISOString(), season, week, seasonType,
      sources: st, games, events: evs, injuries, transactions, lines: Object.fromEntries(games.filter((g) => lineHist[g.id]).map((g) => [g.id, lineHist[g.id]])) };
    if (finalGames.length) u.recentFinals = finalGames.map((g) => ({ id: g.id, gid: g.gid || null, week: g.week, kickoff: g.kickoff, away: g.away, home: g.home,
      awayScore: g.awayScore, homeScore: g.homeScore, source: g.source }));
    const known = opts.known ? opts.known() : {};
    u.conflicts = findConflicts(Object.assign({ now: t, season, week, games, finals: finalGames, sources: st, injuries, events: evs, odds: (oa && oa.games) || [], scores: (os && os.games) || [], weather: [wx, wxB],
      rosters: data("nflverse-rosters"), players: data("nflverse-players") }, known));
    if (known.open) u.conflictsOver = known.open.filter((k) => u.conflicts.agreed.has(k));
    u.conflicts = [...u.conflicts];
    if (mediaBlock) u.media = mediaBlock;
    const fantasy = fantasyBlock(data("sleeper-trending"), data("nflverse-rosters"));
    if (fantasy) u.fantasy = fantasy;
    require("./workouts").tagWorkouts(u.events, pool);
    if (pool) u.pool = Object.assign(pool, { rostersAt: at("nflverse-rosters") });
    memo = { at: t, u, complete: !cut.size };
    return u;
  }

  // For the run manifest and the permanent record (DEC-054): what each public source gave, before the page's own trimming.
  function record() {
    return Object.fromEntries(Object.entries(sources).filter(([, s]) => s._state.scope === "public").map(([id, s]) => [id, { data: s._state.data, at: s._state.at, tried: s._state.lastTry, received: received[id] || [] }]));
  }
  // attention: what the running server itself can see; jobs, corrections and gaps are in the page's saved report (DEC-057)
  function health() { const t = now(), src = Object.fromEntries(Object.entries(sources).map(([id, s]) => [id, s.status(t)])); return { generatedAt: new Date(t).toISOString(), attention: attention({ sources: src, now: t, needReport: false }), sources: src }; }

  // /api/game/<id>: local scope only (ESPN summary), only for games in the current payload, cached per game
  const summaries = new Map();
  async function game(id) {
    id = String(id);
    if (!scopes.includes("local") || !/^\d{6,12}$/.test(id)) return null;
    if (!lastGameIds.has(id)) await universe();
    if (!lastGameIds.has(id)) return null;
    if (!summaries.has(id)) {
      if (summaries.size >= 40) summaries.delete(summaries.keys().next().value);
      summaries.set(id, createSource({ id: "espn-summary-" + id, label: "ESPN game summary", scope: "local", tier: 2, ttlMs: 15000, maxStaleSec: 600, cacheDir: null,
        // the contract is enforced here: a box-score part that fails it is left out, not served
        load: async () => require("../contract").cleanGameDetail(espn.normalizeSummary(await get(espn.URLS.summary(id)), id, now()), ABBRS) }));
    }
    const r = await summaries.get(id).get({ now: now() });
    return r.data ? Object.assign({}, r.data, { mode: r.mode }) : null;
  }

  async function teamSlice(abbr) {
    const a = ABBRS.find((x) => x === String(abbr).toUpperCase()); if (!a) return null;
    const u = await universe();
    return { v: 1, generatedAt: u.generatedAt, team: team(a), injuries: u.injuries[a] || null, games: u.games.filter((g) => g.away === a || g.home === a),
      events: u.events.filter((e) => e.teams.includes(a)), transactions: u.transactions.filter((x) => x.team === a), sources: u.sources };
  }

  // The server's own heartbeat. Without it the fabric refreshes only when a page asks, so after a quiet spell its
  // first answer is old data and a kickoff or score is dated by when someone next looked. During a game window it
  // recomputes every liveMs (scores, kickoffs and their events stay current with no page open); otherwise every idleMs,
  // which is enough to notice the next window opening. timers: injectable for tests.
  function startWatch({ liveMs = 20000, idleMs = 5 * MIN, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    let timer = null, stopped = false;
    const tick = async () => {
      if (stopped) return;
      let next = idleMs;
      try { const u = await universe(); if (liveWindow(u.games, now())) next = liveMs; } catch (_) { /* the next tick tries again */ }
      if (!stopped) { timer = setTimer(tick, next); if (timer && timer.unref) timer.unref(); }
    };
    timer = setTimer(tick, 0); if (timer && timer.unref) timer.unref();
    return { stop() { stopped = true; clearTimer(timer); } };
  }

  return { universe, health, record, game, team: teamSlice, sources, scopes, cacheDir, startWatch };
}

module.exports = { createFabric, seasonFor, liveWindow, gameTime };
