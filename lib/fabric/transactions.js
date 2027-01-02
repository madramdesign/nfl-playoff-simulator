// The NFL's transactions as nflverse publishes them (NU-033, DEC-074): who was claimed, signed, waived, released, traded
// or put on a reserve list, by day. Pure: no files, no network. The file has the day only, never a time, and by nflverse's
// own account it leaves out practice-squad releases, activations from a reserve list and game-day call-ups, so it adds
// words and dates to the weekly rosters (lib/fabric/pool.js) and never replaces them.
"use strict";
const { hash } = require("./score");
const { teamAbbr, team } = require("./entities");
const CHECK = require("./checks");

const DAY = 86400000, ID = /^00-\d{7}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const COLUMNS = ["season", "date", "transaction_code", "description", "gsis_id", "full_name", "from_team", "to_team"];
const WINDOW_DAYS = 7, SHOWN_MAX = 200;   // final cuts bring over a thousand rows in a week: the most notable are kept
const WAIVER_DAYS = 7;                    // a waived player's claim or release follows within days (Dec. 2026: 5 at most)
// What each code means. `kind` is the payload's word; `list` says which list a signing is to. A code not here keeps
// nflverse's own description and is counted, never guessed (EX05, SU04 and FS01 are left out on purpose).
const CODES = {
  AW01: { kind: "claimed" }, TR01: { kind: "traded" },
  FA01: { kind: "signed", list: "active" }, FA02: { kind: "signed", list: "active" }, FA03: { kind: "signed", list: "active" },
  PS01: { kind: "signed", list: "squad" }, PS07: { kind: "signed", list: "squad" },
  WA02: { kind: "waived" }, WA42: { kind: "waived", how: "injured" }, WA46: { kind: "waived", how: "with an injury settlement" },
  RL01: { kind: "released" }, RL09: { kind: "released" }, RL15: { kind: "released" },
  RE01: { kind: "placed_ir" }, RE20: { kind: "placed_ir" },
  RE02: { kind: "other", list: "retired" }, RE04: { kind: "other", list: "pup" }, RE40: { kind: "other", list: "suspended" },
};
// Rows that say something of a player but leave him with his team: a claim still stands after one.
const STAYS = new Set(["RE01", "RE20", "RE04", "RE40", "EX05", "SU04", "FS01"]);
const TOOK = new Set(["claimed", "traded", "signed"]), LEFT = new Set(["waived", "released"]);
const LIST_LAG_DAYS = 3;   // Sep. to Dec. 2024 to 2026 the list never went more than 2 days without a row: further behind the rosters, it has stopped
const OWN_WORDS = new Set(["EX05", "SU04", "FS01"]);   // known codes shown in nflverse's words
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const dayMs = (d) => { const t = DATE.test(d || "") ? Date.parse(d + "T00:00:00Z") : NaN; return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d ? t : NaN; };

// Reads the file a record at a time (DEC-049) and keeps the columns above.
function transactionReader(season, nowMs) {
  let idx = null, header = [], left = { undated: 0, future: 0, noTeam: 0, twice: 0, otherSeason: 0 }, n = 0;
  const rows = [], named = [], seen = new Set(), unknown = {};
  return {
    row(f) {
      if (!idx) {
        header = f; idx = COLUMNS.map((c) => f.indexOf(c));
        const gone = COLUMNS.filter((c, k) => idx[k] < 0); if (gone.length) throw new Error("transactions: missing columns " + gone.join(", "));
        return;
      }
      if (f.length < 2) return;
      n++;
      const r = {}; COLUMNS.forEach((c, k) => { r[c] = String(f[idx[k]] === undefined ? "" : f[idx[k]]).trim(); });
      if (r.season !== String(season)) { left.otherSeason++; return; }
      const t = dayMs(r.date), from = teamAbbr(r.from_team), to = teamAbbr(r.to_team);
      if (r.from_team || r.to_team) named.push(r);
      if (!Number.isFinite(t)) { left.undated++; return; }
      if (t > nowMs + DAY) { left.future++; return; }
      if ((r.from_team && !from) || (r.to_team && !to) || (!from && !to) || !r.full_name) { left.noTeam++; return; }
      const key = [r.gsis_id || r.full_name, r.date, r.transaction_code, from, to].join("|"); if (seen.has(key)) { left.twice++; return; } seen.add(key);
      if (!has(CODES, r.transaction_code) && !OWN_WORDS.has(r.transaction_code)) unknown[r.transaction_code || "(none)"] = (unknown[r.transaction_code || "(none)"] || 0) + 1;
      rows.push({ date: r.date, code: r.transaction_code, words: r.description.slice(0, 120), gsisId: ID.test(r.gsis_id) ? r.gsis_id : null, name: r.full_name, from, to });
    },
    done() {
      if (!idx) throw new Error("transactions: empty file");
      if (!rows.length) throw new Error("no transactions for season " + season);
      const list = stories(rows);
      // the newest day of any row: one that only ends a waiver is no story of its own
      return { season, newest: rows.reduce((n, r) => (r.date > n ? r.date : n), ""), list, noId: rows.filter((r) => !r.gsisId).length, unknown, left,
        quality: CHECK.tally("nflverse-transactions", header, named, { teamOf: teamAbbr, team: (r) => (teamAbbr(r.to_team || r.from_team) && teamAbbr(r.from_team || r.to_team) ? r.to_team || r.from_team : "?") }) };
    },
  };
}

// One item per thing that happened, newest first. Waivers take two rows: the day a player is waived, and days later his
// claim by a team or the end of his contract. The claim keeps the day he was waived; the end of the contract is not
// news of its own, so it only dates when he cleared. `team` is where he now is or, when he left, whom he left.
function stories(rows) {
  const by = new Map(), out = [];
  // within a day: waived, then what came of it; but a team that took him from another team that day can only have let him go after
  const key = (r, t) => [r.gsisId, r.date, t].join("|"), came = new Set(rows.filter((r) => r.gsisId && has(CODES, r.code) && TOOK.has(CODES[r.code].kind) && r.from && r.to && r.from !== r.to).map((r) => key(r, r.to)));
  const order = (r) => (/^WA/.test(r.code) ? 0 : /^(RL|AW)/.test(r.code) ? 1 : 2) + (/^(WA|RL)/.test(r.code) && came.has(key(r, r.from)) ? 3 : 0);
  rows.slice().sort((a, b) => a.date.localeCompare(b.date) || order(a) - order(b)).forEach((r) => {
    const c = has(CODES, r.code) ? CODES[r.code] : { kind: "other" }, mine = by.get(r.gsisId) || [];
    // without an id nothing is joined: two players can share a name
    const waived = r.gsisId && (r.code === "AW01" || r.code === "RL01") ? mine.filter((s) => s.kind === "waived" && s.team === r.from && !s.cleared && !s.claimedBy && Date.parse(r.date) - Date.parse(s.date) <= WAIVER_DAYS * DAY).pop() : null;
    if (waived && r.code === "RL01") { waived.cleared = r.date; return; }
    const s = { id: "tx-" + hash("nflverse", r.gsisId || r.name, r.date, r.code, r.from, r.to), date: r.date, code: r.code, kind: c.kind, list: c.list || null, how: c.how || null, words: r.words,
      gsisId: r.gsisId, name: r.name, team: r.to || r.from, from: r.from && r.to && r.from !== r.to ? r.from : null, same: !!r.from && r.from === r.to };
    if (waived) { s.waivedOn = waived.date; waived.claimedBy = s.team; }
    out.push(s); if (r.gsisId) { mine.push(s); by.set(r.gsisId, mine); }
  });
  // latest: his newest row that says which team he is with; a signing since undone must not read as where he is. A later row
  // that leaves him with the same team (injured reserve) does not take its place; one naming another team does.
  for (const l of by.values()) { let k = l.length - 1; while (k > 0 && STAYS.has(l[k].code) && l[k - 1].team === l[k].team) k--; l[STAYS.has(l[k].code) ? l.length - 1 : k].latest = true; }
  return out.reverse();
}

// The sentence, from the code alone. It names the team that acted: an alert or a player's row shows it with no team beside
// it. pos: his position from the rosters, when known.
function textOf(s, pos) {
  const who = (pos ? pos + " " : "") + s.name, act = actOf(s, who), by = team(s.team).nick;
  return act ? by + " " + act[0].toLowerCase() + act.slice(1) : by + ": " + who + " listed as \u201c" + (s.words || "no description") + "\u201d";
}
function actOf(s, who) {
  const nick = (/** @type {string} */ a) => "the " + team(a).nick;
  if (s.kind === "claimed") return "Claimed " + who + " off waivers" + (s.from ? " from " + nick(s.from) : "");
  if (s.kind === "traded") return "Acquired " + who + " in a trade" + (s.from ? " with " + nick(s.from) : "");
  if (s.kind === "signed") return (s.same ? "Re-signed " : "Signed ") + who + (s.list === "squad" ? " to the practice squad" : s.from ? ", last with " + nick(s.from) : "");
  if (s.kind === "waived") return "Waived " + who + (s.how ? " " + s.how : "");
  if (s.kind === "released") return "Released " + who;
  if (s.kind === "placed_ir") return "Placed " + who + " on injured reserve";
  if (s.list === "retired") return "Placed " + who + " on the reserve/retired list";
  if (s.list === "pup") return "Placed " + who + " on the physically unable to perform list";
  if (s.list === "suspended") return "Placed " + who + " on the suspended list";
  return null;
}

// Over the cap, who went where is kept before who was hurt or let go.
const FIRST = { claimed: 200, traded: 200, signed: 100 };
// The payload's items: the last WINDOW_DAYS, at noon UTC so the day reads right in US time zones, marked as a day only.
/** @param {any} d @param {{nowMs: number, posOf?: (id: string) => any, weight?: (x: any) => number}} o */
function recent(d, { nowMs, posOf = (_) => null, weight = (_) => 0 }) {
  const all = d.list.filter((s) => nowMs - Date.parse(s.date) < (WINDOW_DAYS + 1) * DAY).map((s) => {
    const pos = (s.gsisId && posOf(s.gsisId)) || null;
    return Object.assign({ id: s.id, date: s.date + "T12:00:00.000Z", dateOnly: true, team: s.team, from: s.from, text: textOf(s, pos), kind: s.kind, list: s.list, name: s.name, pos, gsisId: s.gsisId, source: "nflverse-transactions" },
      s.waivedOn ? { waivedOn: s.waivedOn } : {}, s.cleared ? { cleared: s.cleared } : {}, s.same && s.kind === "signed" ? { same: true } : {}, s.latest ? { latest: true } : {});
  });
  const items = all.length <= SHOWN_MAX ? all : all.map((x, k) => [x, k, weight(x) + (FIRST[x.kind] || 0)]).sort((a, b) => b[2] - a[2] || a[1] - b[1]).slice(0, SHOWN_MAX).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return { items, of: all.length };
}

// The Tuesday (UTC) a regular-season or playoff week starts on, from the week now playing and its first kickoff. Weeks
// follow each other without a gap except before the Super Bowl (week 22).
function weekStarts(week, kickoffs) {
  const first = Math.min(...kickoffs.map(Date.parse).filter(Number.isFinite)); if (!Number.isInteger(week) || !Number.isFinite(first)) return null;
  const d = Math.floor(first / DAY), tue = (d - ((new Date(d * DAY).getUTCDay() + 5) % 7)) * DAY, slot = (w) => w + (w >= 22 ? 1 : 0);
  return (w) => tue - (slot(week) - slot(w)) * 7 * DAY;
}
// Which transaction a roster move can be. A move is the difference between two weekly lists, so the transaction has to
// be that player's, by that team, of a fitting kind, and between the two lists. A move with none keeps its plain words
// (a game-day call-up is not in the file, for one).
const FITS = {
  joined: (s, m) => s.kind === "claimed" || s.kind === "traded" || (s.kind === "signed" && (m.to === "reserve" || s.list === m.to)),
  promoted: (s) => s.kind === "signed" && s.list === "active", "to squad": (s) => s.kind === "signed" && s.list === "squad",
  released: (s) => s.kind === "waived" || s.kind === "released", unlisted: (s) => s.kind === "waived" || s.kind === "released",
  retired: (s) => s.list === "retired",
};
// Do the rosters show that team T no longer has the player it took on day s.date, though the list has nothing newer? They
// lead, and give a week and never a day, so it rests on his newest listing (p) and the one before it. Where both readings
// are open the claim is not said to stand. Counted on every such case of 2024 to 2026 (DEC-074).
function isOver(s, l, p, startOf) {
  const at = Date.parse(s.date), week = startOf(p.week), b = p.prior, lo = startOf(p.week - 1) + 2 * DAY;
  // the list itself dates this step at or before the claim, so the claim came last
  const dated = (kinds, a) => l.some((y) => y !== s && kinds.has(y.kind) && y.team === a && y.date <= s.date && Date.parse(y.date) >= lo);
  if (p.team !== s.team) {
    // taken and let go by T on one day, in no known order: the rosters have him elsewhere, so he was let go last
    if (l.some((y) => LEFT.has(y.kind) && y.team === s.team && y.date === s.date)) return true;
    // new to the other team in a later week, or in the same week and still there, with no day for it on the list
    return (at < week || (p.current && p.place !== "out")) && (!b || b.team !== p.team || b.place === "out") && !dated(TOOK, p.team);
  }
  if (p.goneWeek && at < startOf(p.goneWeek)) return true;   // T's next list is without him
  if (at >= week + 7 * DAY) return false;                     // taken after the newest list
  // let go by T that week. He was on its practice squad the week before and then signed to it again: let go, then taken back
  if (p.place === "out") return !dated(LEFT, s.team) && !(s.list === "squad" && at >= week && b && b.team === s.team && b.place === "squad" && b.next);
  // on T's roster the week before, on its practice squad now: a signing to the roster from before that is over
  return p.place === "squad" && s.list !== "squad" && at < week && !!b && b.team === s.team && b.place === "active";
}
// moves: seasonMoves' answer, with each player's id and the week of the listing before. Returns them without those two
// working fields, each with tx {kind, date, from?, waivedOn?, same?} where one fits, and the move each transaction went to.
// rostersMs: when the roster file was made. listings: each player's newest listing and the one before (pool.js
// latestListings). undone: ids of claims and signings the rosters show to be over.
function nameMoves(moves, d, startOf, rostersMs, listings) {
  const by = new Map(), used = {}, weekOf = new Map((moves || []).map((m) => [m.id, m.week]));
  if (d && startOf) for (const s of d.list) if (s.gsisId) { if (!by.has(s.gsisId)) by.set(s.gsisId, []); by.get(s.gsisId).push(s); }
  const out = (moves || []).map((m) => {
    const x = Object.assign({}, m); delete x.gsisId; delete x.prevWeek;
    if (!m.gsisId || !by.has(m.gsisId)) return x;
    // from the Thursday of the week before (its list can be that old: a claim on a Friday shows a week later) to the end of this one
    const lo = startOf(m.prevWeek || m.week - 1) + 2 * DAY, hi = startOf(m.week) + 7 * DAY;
    const s = by.get(m.gsisId).find((y) => { const t = Date.parse(y.date); return !used[y.id] && t >= lo && t < hi && y.team === m.team && FITS[m.kind] && FITS[m.kind](y, m); });
    if (!s) return x;
    used[s.id] = m.id;
    x.tx = Object.assign({ kind: s.kind, date: s.date }, s.from ? { from: s.from } : {}, s.waivedOn ? { waivedOn: s.waivedOn } : {}, s.same && s.kind === "signed" ? { same: true } : {});
    return x;
  });
  // A release cannot explain an exit when the same team took him back after it and an older move already tells that: the
  // exit came later, and its day is not known.
  (moves || []).forEach((m, k) => {
    if (!out[k].tx || !LEFT.has(out[k].tx.kind) || !m.gsisId) return;
    const l = by.get(m.gsisId), s = l.find((y) => used[y.id] === m.id);
    if (l.some((y) => TOOK.has(y.kind) && y.team === m.team && y.date >= s.date && weekOf.get(used[y.id]) < m.week)) { delete used[s.id]; delete out[k].tx; }
  });
  // A waiver or release that the same roster change already tells (waived, then claimed elsewhere or back on the practice
  // squad) belongs to that move too: it is not something the rosters lack. So does a step on the way with the same team
  // (signed to its practice squad, a day later to its roster). A stop with another team in between is something they lack.
  (moves || []).forEach((m, k) => {
    if (!m.gsisId || !by.has(m.gsisId) || !["joined", "to squad", "promoted"].includes(m.kind)) return;
    const lo = startOf(m.prevWeek || m.week - 1) + 2 * DAY, hi = startOf(m.week) + 7 * DAY, tx = out[k].tx;
    for (const s of by.get(m.gsisId)) {
      const t = Date.parse(s.date); if (used[s.id] || t < lo || t >= hi || (!LEFT.has(s.kind) && !TOOK.has(s.kind)) || (tx && s.date > tx.date)) continue;
      if (TOOK.has(s.kind)) { if (tx && s.team === m.team) used[s.id] = m.id; continue; }
      if ((m.from && s.team === m.from) || (s.team === m.team && (tx || m.kind === "to squad"))) used[s.id] = m.id;
    }
  });
  const undone = new Set();
  if (d && startOf) for (const p of listings || []) {
    const l = by.get(p.gsisId), s = l && l.find((y) => y.latest); if (s && TOOK.has(s.kind) && isOver(s, l, p, startOf)) undone.add(s.id);
  }
  // whether the two lists could be compared at all: without the week's dates or the players' ids, or with a list that stopped
  // before the rosters did, nothing may be called missing
  const behind = !!d && Number.isFinite(rostersMs) && rostersMs - Date.parse(d.newest) > (LIST_LAG_DAYS + 1) * DAY;
  return { moves: out, used, undone, compared: !!(d && startOf && moves && !behind && moves.every((m) => m.gsisId)) };
}

// What the source's line in the sources panel says: how far the list goes, when the file was made, and what was left out.
function noteOf(d, shown) {
  const l = d.left || {}, left = (l.undated || 0) + (l.future || 0) + (l.noTeam || 0), codes = Object.keys(d.unknown || {});
  return ["Newest transaction " + d.newest, d.fileDated ? "file made " + d.fileDated.slice(0, 16).replace("T", " ") + " UTC" : null,
    shown && shown.items.length < shown.of ? "the " + shown.items.length + " most notable of " + shown.of + " in the last " + WINDOW_DAYS + " days shown, claims and trades first, then signings" : null,
    d.noId ? d.noId + " without a player id, not matched to the rosters" : null, left ? left + " left out (no team or no usable date)" : null,
    codes.length ? "new codes shown in nflverse's words: " + codes.slice(0, 5).join(", ") : null].filter(Boolean).join("; ");
}

module.exports = { transactionReader, stories, textOf, recent, weekStarts, nameMoves, noteOf, CODES, COLUMNS, WINDOW_DAYS, SHOWN_MAX };
