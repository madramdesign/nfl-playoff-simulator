// Waiting as long as a provider asks (DEC-058). A 429 or 503 answer may say "Retry-After"; until then no request goes to
// that host from any source, and the reason names the time. Kept in a file where there is a folder, so a restart or the
// next scheduled run waits too. An answer without the header changes nothing here (the source's own breaker applies).
"use strict";
const fs = require("fs"), path = require("path"), { writeWhole } = require("../files");
const SHORT_MS = 3000, LONGEST_MS = 24 * 3600e3;   // a short wait is waited out; no answer can silence a source for longer than a day
const hostOf = (url) => { try { return new URL(String(url)).host; } catch (_) { return null; } };
// "120" or an HTTP date -> ms to wait, 0 when there is none or it cannot be read
function retryAfterMs(res, now) {
  const v = res && res.headers && res.headers.get && res.headers.get("retry-after"); if (!v) return 0;
  const ms = /^\s*\d+\s*$/.test(v) ? Number(v) * 1000 : Date.parse(v) - now; return ms > 0 ? Math.min(ms, LONGEST_MS) : 0;
}
// fetchImpl, with the waits kept. now: () => ms.
function polite(fetchImpl, { now = () => Date.now(), file = null, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const until = new Map();
  if (file) try { for (const [h, t] of Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))) if (Number.isFinite(t) && t > now() && t <= now() + LONGEST_MS) until.set(h, t); } catch (_) { /* none yet */ }
  return async (url, o) => {
    const host = hostOf(url), left = (until.get(host) || 0) - now();
    if (left > SHORT_MS) throw Object.assign(new Error(host + " asked us to wait until " + new Date(until.get(host)).toISOString().slice(0, 16).replace("T", " ") + " UTC"), { final: true });
    if (left > 0) await sleep(left);
    const res = await fetchImpl(url, o);
    if (host && (res.status === 429 || res.status === 503)) {
      const ms = retryAfterMs(res, now());
      if (ms) { until.set(host, Math.max(until.get(host) || 0, now() + ms)); if (file) try { fs.mkdirSync(path.dirname(file), { recursive: true }); writeWhole(file, JSON.stringify(Object.fromEntries([...until].filter(([, t]) => t > now())))); } catch (_) {} }
    }
    return res;
  };
}
module.exports = { polite, retryAfterMs };
