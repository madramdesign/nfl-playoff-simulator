// Corrections and past dates (Phase 4, DEC-056), worked out from the permanent record each time and never stored.
// Three things can look alike: news (a player goes from Questionable to Out before the game), a correction (a value about
// something already over is replaced), and a change first noticed afterwards, where nobody can say which of the two it was.
"use strict";
const fs = require("fs"), H = require("./record"), { seasonFor } = require("./fabric/index.js"), { teamAbbr } = require("./fabric/entities");
const HOUR = 3600e3, GAME = 4 * HOUR;   // a game is taken to be over four hours after kickoff
// What each recorded field speaks about. "moment": a dated event, so a later change is not news. "news": a state that
// simply changes (the source does not say from when), so a change can never be called a correction.
const RULES = { kickoff: "moment", "score.final": "moment", "injury.status": "moment", "injury.practice": "moment", "injury.part": "moment",
  "line.spread": "news", "line.total": "news", "line.homeProb": "news", "coach.head": "news", "roster.team": "news", "roster.status": "news", name: "news", position: "news", depth: "news", conflict: "news" };
const ruleOf = (field) => RULES[field] || RULES[field.split(".")[0]] || null;
const weekOf = (gid) => Number(gid.split("_")[1]), ms = (iso) => Date.parse(iso);

// Pure: when a fact's event was over, by the kickoffs in `state`, or null when that is not known (or the field is news).
// An injury line belongs to the game of the team the player was on that week; not known then (rosters are recorded from
// Dec. 31, 2026), to the week's last game, so that nothing is called over too early.
function overAt(o, state, rosters, teams = gameTimes(state)) {
  if (ruleOf(o.field) !== "moment") return null;
  if (o.entity.startsWith("game:")) { const k = state.get(H.keyOf({ entity: o.entity, field: "kickoff", src: o.src })); return k && k.value ? ms(k.value) + (o.field === "kickoff" ? 0 : GAME) : null; }
  const last = o.week == null ? null : teams.get(o.week + "\t*"); if (last == null) return null;
  const r = (rosters.get(o.entity) || []).filter((x) => ms(x.seen) <= last).pop(), team = r ? r.value : o.entity.includes("|") ? o.entity.split("|").pop() : null;
  return teams.get(o.week + "\t" + team) || last;
}
// Every team a player was seen on, oldest first: entity -> [{seen, value}]
function rostersOf(log) {
  const m = new Map(); for (const { lines } of log) for (const o of lines) if (o.field === "roster.team") (m.get(o.entity) || m.set(o.entity, []).get(o.entity)).push(o);
  for (const l of m.values()) l.sort((a, b) => (a.seen < b.seen ? -1 : a.seen > b.seen ? 1 : 0)); return m;
}
// week + team -> kickoff; week + * -> the week's last kickoff
function gameTimes(state) {
  const m = new Map();
  for (const o of state.values()) if (o.field === "kickoff" && o.value) {
    const p = o.entity.slice(5).split("_"), w = Number(p[1]), t = ms(o.value);
    for (const a of [p[2], p[3]]) m.set(w + "\t" + (teamAbbr(a) || a), t); m.set(w + "\t*", Math.max(t, m.get(w + "\t*") || 0));
  }
  return m;
}
// Pure: log: [{manifest, lines}], oldest first. Returns the corrections, oldest first: {entity, field, week?, was, wasSeen,
// stillHeld, now, seen, src, kind, reason}. kind "corrected": the old value was still being given after the event was over.
// kind "unclear": it was last seen before, so the change may have been ordinary news that we noticed late.
function corrections(log) {
  const state = new Map(), answers = [], out = [], rosters = rostersOf(log);
  for (const { manifest, lines } of log) {
    const before = new Map(state); H.apply(state, lines); let teams = null;
    for (const o of lines) {
      const was = before.get(H.keyOf(o)); if (!was || was.seen > o.seen || ruleOf(o.field) !== "moment" || JSON.stringify(was.value) === JSON.stringify(o.value)) continue;
      teams = teams || gameTimes(state);
      const over = o.field === "kickoff" ? (was.value && o.value ? Math.max(ms(was.value), ms(o.value)) : null) : overAt(o, state, rosters, teams);
      if (o.field !== "score.final" && (over === null || ms(o.seen) <= over)) continue;   // the event had not happened yet: news
      // the last time the source is known to have still said the old thing
      const wk = o.entity.startsWith("game:") ? weekOf(o.entity) : null;
      const held = answers.filter((a) => a.src === o.src && a.at < o.seen && a.at > was.seen && (wk === null || Math.abs(a.week - wk) <= 1)).reduce((x, a) => (a.at > x ? a.at : x), was.seen);
      out.push({ entity: o.entity, field: o.field, ...(o.week == null ? {} : { week: o.week }), was: was.value, wasSeen: was.seen, stillHeld: held, now: o.value, seen: o.seen, src: o.src,
        kind: o.field === "score.final" || ms(held) > over ? "corrected" : "unclear", reason: "not stated" });
    }
    // A file that came too short shows nothing either: its missing values were held back, not confirmed.
    // only real fetches say what was asked; an old snapshot held one week and cannot show that an older value still stood
    if (manifest.method === "fetch") for (const s of manifest.sources || []) if (s.good && !(manifest.held || []).some((h) => h.startsWith(s.id + " ")) && (s.result === "ok" || s.result === "changed" || s.result === "unchanged")) answers.push({ src: s.id, at: s.good, week: manifest.week });
  }
  return out;
}
// Which season's record answers: the one asked for, else the game's own, else the date's, else the newest there is.
function seasonOf(dir, { season = null, who = "", at = null } = {}) {
  const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^\d{4}$/.test(d)).map(Number).filter((y) => H.runs(dir, y).length).sort() : [];
  const want = season || (/^(\d{4})_\d+_/.exec(who) || [])[1] || (at ? seasonFor(ms(at)) : null); if (!want) return have.pop() || null;
  return have.includes(Number(want)) ? Number(want) : season || /^\d{4}_/.test(who) ? null : have.filter((y) => y <= want).pop() || null;
}
const read = (dir, season) => H.runs(dir, season).map((r) => ({ manifest: r.manifest, lines: H.linesOf(dir, season, r) }));

// "2026-12-01" is the whole day in UTC; a time needs its zone, so that nobody's own clock decides.
function instant(at) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(at), d = new Date(day ? at + "T23:59:59.999Z" : at);
  if (!(day || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(at)) || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== at.slice(0, 10)) throw new Error("give a date as 2026-12-01, or a UTC time as 2026-12-01T18:00Z");
  return d.toISOString();
}
// Pure: two answers about one moment, kept apart. `then`: what had been seen by it, nothing later. `now`: the same facts as
// known today, only for events already over by then; for anything else `over` is false and there is no `now` to compare.
// Returns [{entity, field, week?, src, then, thenSeen, over, now?, nowSeen?, differs?}]; `then` is undefined when nothing was known.
/** @param {any[]} log @param {string} at @param {(o: any) => boolean} [keep] */
function onDate(log, at, keep = () => true) {
  const T = instant(at), known = new Map(), latest = new Map();
  for (const { lines } of log) { H.apply(latest, lines); H.apply(known, lines.filter((o) => o.seen <= T)); }
  const teams = gameTimes(latest), rosters = rostersOf(log), out = [];
  for (const [k, n] of latest) {
    if (!keep(n)) continue; const t = known.get(k), over = overAt(n, latest, rosters, teams), settled = over !== null && over <= ms(T); if (!t && !settled) continue;
    out.push(Object.assign({ entity: n.entity, field: n.field, ...(n.week == null ? {} : { week: n.week }), src: n.src, then: t ? t.value : undefined, thenSeen: t ? t.seen : null, over: settled },
      settled ? { now: n.value, nowSeen: n.seen, differs: !t || JSON.stringify(t.value) !== JSON.stringify(n.value) } : {}));
  }
  return out;
}
module.exports = { RULES, ruleOf, seasonOf, corrections, onDate, instant, read };
