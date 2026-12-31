// The Open-Meteo forecasts in the last published snapshot (DEC-051), for a server Open-Meteo refuses: its free limit is
// counted per network address, and a shared host uses it up. Only the running server reads this. The snapshot script
// never does, so a saved forecast cannot be saved again under a newer time. Pure: no files, no clock.
"use strict";

const URL_LATEST = "https://raw.githubusercontent.com/madramdesign/nfl-playoff-simulator/main/data/fabric/latest.json";
const MAX_AGE_MS = 12 * 3600000;   // the fetches are up to 11 hours apart
const FLAGS = new Set(["wind", "rain", "snow", "cold"]);
const num = (v) => (Number.isFinite(v) ? v : null);

// snap: the published snapshot. Returns {savedAt, forecasts: {gameId: weather}, kickoffs: {gameId: ISO}}; savedAt is
// when Open-Meteo itself last answered, which is older than the file when the forecast was carried forward.
function normalizeSaved(snap) {
  if (!snap || typeof snap !== "object" || !Array.isArray(snap.games) || !snap.sources) throw new Error("not a published snapshot");
  const s = snap.sources["open-meteo"], at = Date.parse(s && s.lastOk), forecasts = {}, kickoffs = {};
  if (!Number.isFinite(at)) return { savedAt: null, forecasts, kickoffs };
  const savedAt = new Date(at).toISOString();
  for (const g of snap.games) {
    const w = g && g.weather;
    if (!w || w.source !== "open-meteo" || w.savedAt || typeof g.id !== "string" || !Number.isFinite(Date.parse(g.kickoff))) continue;
    forecasts[g.id] = { source: "open-meteo", tempF: num(w.tempF), windMph: num(w.windMph), gustMph: num(w.gustMph), precipProb: num(w.precipProb), precipIn: num(w.precipIn), snowIn: num(w.snowIn),
      summary: typeof w.summary === "string" ? w.summary.slice(0, 80) : null, flags: (Array.isArray(w.flags) ? w.flags : []).filter((f) => FLAGS.has(f)), savedAt };
    kickoffs[g.id] = g.kickoff;
  }
  return { savedAt, forecasts, kickoffs };
}

// The saved forecast for a game, or null: none, over 12 hours old, no newer than the server's own (ownAt, ms), or made
// for another kickoff time.
function savedFor(d, g, t, ownAt = 0) {
  const at = Date.parse(d && d.savedAt);
  if (!Number.isFinite(at) || at > t + 60000 || t - at > MAX_AGE_MS || at <= ownAt) return null;
  return d.forecasts[g.id] && Date.parse(d.kickoffs[g.id]) === Date.parse(g.kickoff) ? d.forecasts[g.id] : null;
}

module.exports = { URL_LATEST, MAX_AGE_MS, normalizeSaved, savedFor };
