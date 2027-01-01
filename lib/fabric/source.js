// One external source behind a timeout, retries, a circuit breaker and a last-good cache.
// The pattern follows World Monitor's documented approach (serve cache while refreshing, cool down after repeated
// failures, one recovery probe at a time); the code is written from scratch for this project.
"use strict";
const fs = require("fs");
const path = require("path"), crypto = require("crypto");
const { csvReader } = require("./util"), { writeWhole } = require("../files");

const UA = "nfl-universe/1.0 (independent fan project; non-commercial)";

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// fetch with a hard deadline and a small number of retries with backoff. Throws on the last failure.
// as: "json", "text", or "csv". With "csv", reader() makes a fresh {row(fields), done()} for each try; the body is fed
// to it as it arrives, never held whole, and done()'s result is returned (DEC-049: large season files).
// onReceipt: optional; told what each request brought: {address, at, ok, bytes, sha256, etag, modified} or {.., error}
// (DEC-054). The hash is of the content after any compression is undone. An address is given without its query, which
// can hold a key. onText: optional; given the whole text of an answer that is kept for the build.
const plainAddress = (url) => { try { const u = new URL(url); return u.origin + u.pathname; } catch (_) { return "unreadable address"; } };
// The most one answer may bring, after any compression is undone (DEC-058). On Jan. 1, 2027 the largest were 7.7 MB held
// whole (the player list) and 95 MB read a piece at a time (depth charts, which grow all season).
const MAX_BYTES = { json: 20e6, text: 40e6, csv: 400e6 };
const tooBig = (max) => Object.assign(new Error("answer larger than " + Math.round(max / 1e6) + " MB, stopped"), { final: true });
function counted(body, tally, max) {   // the same stream, counted, hashed if asked, and cut off at max bytes
  return body.pipeThrough(new TransformStream({ transform(chunk, c) { tally.bytes += chunk.byteLength; if (tally.bytes > max) throw tooBig(max); if (tally.hash) tally.hash.update(chunk); c.enqueue(chunk); } }));
}
// A whole answer as text, never more than max bytes. Test doubles without a stream are read by text() or json().
async function readText(res, max = MAX_BYTES.json, tally = { bytes: 0, hash: null }) {
  if (res.body && res.body.getReader) return new Response(counted(res.body, tally, max)).text();
  const t = res.text ? await res.text() : JSON.stringify(await res.json()); tally.bytes = Buffer.byteLength(t); if (tally.bytes > max) throw tooBig(max); if (tally.hash) tally.hash.update(t); return t;
}
async function fetchWithRetry(url, { timeoutMs = 8000, retries = 1, as = "json", headers = {}, fetchImpl = fetch, reader = null, onReceipt = null, onText = null, onDated = null, maxBytes = MAX_BYTES[as] || MAX_BYTES.text } = {}) {
  let last;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { headers: { "user-agent": UA, accept: as === "json" ? "application/json" : "*/*", ...headers }, signal: ctl.signal });
      if (!res.ok) throw new Error("answered " + res.status);
      // 202 with nothing in it: the provider's content network held the request back (ESPN's does this to GitHub's
      // servers, DEC-024). Said plainly, rather than as a parse error further on.
      if (res.status === 202) {
        const text = await readText(res, maxBytes);
        if (!text.trim()) throw new Error("answered 202 with no content (the provider's network held the request back)");
        clearTimeout(timer);
        return as === "json" ? JSON.parse(text) : as === "csv" ? readCsv(reader(), [text]) : text;
      }
      // a response without a readable body (test doubles) is read as text and fed to the reader in one piece
      const dated = Date.parse((res.headers && res.headers.get && res.headers.get("last-modified")) || "");
      if (onDated && Number.isFinite(dated)) onDated(new Date(dated).toISOString());   // the date the provider gives the file (DEC-055)
      const tally = { bytes: 0, hash: onReceipt ? crypto.createHash("sha256") : null };
      let out; if (as === "csv" && res.body && res.body.getReader) out = await readCsv(reader(), counted(res.body, tally, maxBytes));
      else { const t = await readText(res, maxBytes, tally); out = as === "csv" ? readCsv(reader(), [t]) : as === "json" ? JSON.parse(t) : t; if (onText) onText(t); }
      clearTimeout(timer);
      if (onReceipt) {
        const h = (k) => (res.headers && res.headers.get && res.headers.get(k)) || null, m = Date.parse(h("last-modified"));
        onReceipt({ address: plainAddress(url), at: new Date().toISOString(), ok: true, bytes: tally.bytes, sha256: tally.hash.digest("hex"), etag: h("etag"), modified: Number.isFinite(m) ? new Date(m).toISOString() : null });
      }
      return out;
    } catch (err) {
      clearTimeout(timer);
      last = err.name === "AbortError" ? new Error("timeout after " + timeoutMs + " ms") : err;
      const end = attempt === retries || (err && err.final);   // final: asking again now would be rude or pointless
      if (onReceipt && end) onReceipt({ address: plainAddress(url), at: new Date().toISOString(), ok: false, error: String(last && last.message || last).slice(0, 200) });
      if (end) break;
      await sleep(400 * 2 ** attempt);
    }
  }
  throw last;
}

// Feeds a body (a web stream of bytes, or an array of strings) to a CSV reader a piece at a time; returns rd.done().
function readCsv(rd, body) {
  const c = csvReader((f) => rd.row(f));
  if (Array.isArray(body)) { for (const t of body) c.push(t); c.end(); return rd.done(); }
  return (async () => {
    const dec = new TextDecoder("utf-8"), it = body.getReader();
    try {
      for (;;) { const { done, value } = await it.read(); if (done) break; c.push(dec.decode(value, { stream: true })); }
    } catch (err) {
      try { await it.cancel(); } catch (_) {}   // a reader that gave up (bad columns) stops the download too
      throw err;
    } finally { try { it.releaseLock(); } catch (_) {} }
    c.push(dec.decode()); c.end();
    return rd.done();
  })();
}

// createSource({id, label, tier, ttlMs, maxStaleSec, load, cacheDir, maxFailures, cooldownMs, minIntervalMs})
//   minIntervalMs (optional): never fetched more often than this, even when fresh data is asked for (a source with
//   paid or counted calls); within it the last data is served as cached.
//   accept(data) (optional): whether a saved copy may still be used (checks that hold, DEC-055).
//   load(ctx) -> Promise<data>; it does the fetching and normalizing.
// get() returns {data, at, mode} where mode is "live" (just fetched), "cached" (fresh cache), "stale" (old cache served)
// or "unavailable" (nothing to serve). It never throws.
function createSource(def) {
  const s = {
    id: def.id, label: def.label, tier: def.tier || 3, scope: def.scope === "local" ? "local" : "public", ttlMs: def.ttlMs || 60000, maxStaleSec: def.maxStaleSec || 3600,
    maxFailures: def.maxFailures || 3, cooldownMs: def.cooldownMs || 5 * 60000, enabled: def.enabled !== false, minIntervalMs: def.minIntervalMs || 0,
    data: null, at: 0, fails: 0, lastError: null, lastTry: 0, openedAt: 0, latencyMs: null, inflight: null, records: 0,
  };
  const file = def.cacheDir ? path.join(def.cacheDir, def.id + ".json") : null;
  if (file) {
    try { const saved = JSON.parse(fs.readFileSync(file, "utf8")); if (!def.accept || def.accept(saved.data)) { s.data = saved.data; s.at = saved.at; s.records = count(saved.data); } } catch (_) { /* no cache yet */ }
  }
  function count(d) {
    if (Array.isArray(d)) return d.length;
    if (!d || typeof d !== "object") return 0;
    if (Array.isArray(d.games)) return d.games.length;
    if (d.forecasts && typeof d.forecasts === "object") return Object.keys(d.forecasts).length;
    if (Array.isArray(d.videos)) return d.videos.length;
    if (Array.isArray(d.episodes)) return d.episodes.length;
    if (d.teams && typeof d.teams === "object") return Object.values(d.teams).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
    if (Array.isArray(d.list)) return d.list.length;                                       // player list, transactions
    if (typeof d.players === "number") return d.players;                                   // roster crosswalk
    if (Array.isArray(d.reel)) return d.reel.length;                                         // NFL TV: playable videos
    if (typeof d.checked === "number") return d.checked;                                   // NWS: stadiums checked
    if (Array.isArray(d.adds) && Array.isArray(d.drops)) return d.adds.length + d.drops.length;   // Sleeper trending
    return Object.keys(d).length;
  }
  function breaker(now) {
    if (s.fails < s.maxFailures) return "closed";
    return now - s.openedAt >= s.cooldownMs ? "half-open" : "open";
  }
  async function refresh(now) {
    if (s.inflight) return s.inflight;           // one request at a time; callers share it (also the half-open probe)
    s.lastTry = now;
    const t0 = Date.now();
    s.inflight = (async () => {
      try {
        const data = await def.load();
        // times use the caller's clock (`now`), so ages and breaker cooldowns stay consistent with status(now)
        s.data = data; s.at = now; s.fails = 0; s.lastError = null; s.latencyMs = Date.now() - t0; s.records = count(data);
        if (file) { try { fs.mkdirSync(path.dirname(file), { recursive: true }); writeWhole(file, JSON.stringify({ at: s.at, data })); } catch (_) {} }
      } catch (err) {
        s.fails++; s.lastError = String(err && err.message || err).slice(0, 200); s.latencyMs = Date.now() - t0;
        if (s.fails >= s.maxFailures) s.openedAt = now;
      } finally { s.inflight = null; }
    })();
    return s.inflight;
  }
  async function get({ force = false, now = Date.now() } = {}) {
    if (!s.enabled) return { data: s.data, at: s.at, mode: s.data ? "stale" : "unavailable" };
    const age = now - s.at, state = breaker(now);
    if (s.data && s.minIntervalMs && age >= 0 && age < s.minIntervalMs) return { data: s.data, at: s.at, mode: "cached" };
    if (!force && s.data && age < s.ttlMs) return { data: s.data, at: s.at, mode: "cached" };
    if (state === "open") return { data: s.data, at: s.at, mode: s.data ? "stale" : "unavailable" };
    if (s.data && !force) {                      // stale-while-revalidate: answer now, refresh in the background
      refresh(now);
      return { data: s.data, at: s.at, mode: "stale" };
    }
    await refresh(now);
    return s.data ? { data: s.data, at: s.at, mode: s.fails ? "stale" : "live" } : { data: null, at: 0, mode: s.lastTry ? "unavailable" : "pending" };
  }
  // used: optionally the {at, mode} a caller actually served, so the reported age describes that data even if a
  // background refresh has landed since (otherwise old data could be reported with a fresh age).
  function status(now = Date.now(), used = null) {
    const at = used ? used.at : s.at;
    const ageSec = at ? Math.round((now - at) / 1000) : null;
    const st = !s.enabled ? "disabled" : !at && (!s.lastTry || s.inflight) ? "pending" : !at ? "down"
      : breaker(now) === "open" && ageSec > s.maxStaleSec ? "down" : ageSec > s.maxStaleSec || s.fails ? "stale" : "ok";
    return { id: s.id, label: s.label, tier: s.tier, scope: s.scope, status: st, breaker: breaker(now), lastOk: at ? new Date(at).toISOString() : null,
      lastError: s.lastError, ageSec, latencyMs: s.latencyMs, fails: s.fails, records: used && used.data ? count(used.data) : at ? s.records : 0, maxStaleSec: s.maxStaleSec };
  }
  return { id: s.id, get, status, _state: s };
}

module.exports = { createSource, fetchWithRetry, readText, UA };
