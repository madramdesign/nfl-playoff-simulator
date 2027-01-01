// Who a team has called in for a workout, tryout or visit (F61, DEC-043), read from a news feed item: its headline and
// the article text the feed itself carries. Only the fact is kept (name, team), never the text, and no publisher's page
// is opened. A reported claim: names count only when they match a player on the free agents list (tagWorkouts).
"use strict";
const { teamsInText, TEAMS } = require("./entities");
const LOOK = /\b(work(?:ed|ing|s)?[ -]?outs?|try-?outs?|tr(?:y|ied|ies|ying) out)\b|\bfor an? (?:visit|look)\b|\b(?:free[- ]agent|official) visits?\b|\bvisit(?:ed|ing|s)? with the\b/i;
const HOSTED = /\b(hosted|hosts?|hosting|brought in|bring(?:s|ing)? in)\b/i;
// not a workout for a job now: a maybe, a denial, an earlier one, draft season, or a deal or a gym session
const NOT = /\b(could|should|would|might|may|if|perhaps|ideal|candidates?|(?:did|has|have|was|were|is|are)(?:n[’']t| not)|never|declin(?:ed|es)|last (?:season|year|month|spring|summer|offseason)|months? ago|years? ago|earlier this (?:season|year|month)|back in|in (?:19|20)\d\d|pre-?draft|pro day|combine|rookie minicamp|training camp|offseason|contract|trade|extension|(?:pregame|pre-game|before the game|prior to))\b/i;
// a sentence that says who they were, right after one about the workout
const WHO = /^(?:Those|These|They|The (?:rest|others?|group|list|players)|Here)\b|\bthe (?:(?:two|three|four|five|six|seven|eight|nine|ten) )?(?:players|kickers|punters|quarterbacks|QBs|linemen|tackles|receivers|(?:running |defensive )?backs|cornerbacks|safeties|linebackers|tight ends)\b[^.]{0,30}\b(?:are|were|include[ds]?)\b/;
const strip = (h) => String(h || "").replace(/<(script|style|figcaption|blockquote)[^>]*>[\s\S]*?<\/\1>/gi, " ");
const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#(?:39|8217|x27);|&rsquo;|&apos;/g, "’").replace(/\s+/g, " ").trim();
// paragraphs and list items in order: {li, t}
function parts(html) {
  const out = []; let li = 0;
  for (const x of strip(html).split(/(<\/?(?:p|li|ul|ol|h[1-6]|div|br)(?:\s[^>]*)?\/?>)/i)) {
    if (/^<li[\s>]/i.test(x)) li = 1; else if (/^<\/(?:li|ul|ol)>/i.test(x)) li = 0;
    else if (!/^<\/?(?:p|ul|ol|h[1-6]|div|br)(?:\s[^>]*)?\/?>$/i.test(x)) { const t = text(x); if (t) out.push({ li: !!li, t }); }
  }
  return out;
}
// not after an initial, "Jr." or "St."
const sentences = (t) => t.split(/(?<=[a-z0-9)”"’]{2}[.!?])(?<!\b(?:Jr|Sr|St|No|vs)\.)\s+(?=[A-Z“"])/);
// every run of two or three capitalised words: most are not names, the player list decides
function names(t) {
  const out = new Set(), w = t.replace(/[’']s\b/g, "").split(/\s+/).map((x) => x.replace(/^[("“]+|[)"”,;:!?]+$/g, "")), end = t.split(/\s+/).map((x) => /[,;:!?)]$/.test(x)), cap = (x) => /^\p{Lu}[\p{L}.’'-]*$/u.test(x || "");
  for (let i = 0; i < w.length; i++) for (const n of [2, 3]) {
    const run = w.slice(i, i + n); if (run.length < n || !run.every(cap) || end.slice(i, i + n - 1).some(Boolean)) continue;
    out.add(run.join(" ").replace(/’/g, "'").replace(/(?<!\b(?:Jr|Sr))\.$/, ""));
  }
  return [...out];
}
const FOR = TEAMS.map((t) => [new RegExp("\\b(?:for|with|by) the (?:[A-Z][A-Za-z.]+ ){0,2}" + t.nick + "\\b"), t.a]);
// The team doing the looking: named with "for/with/by the ...", else the one the headline is about, else the only one named.
function lookingTeam(s, titleTeams) {
  const said = FOR.filter(([rx]) => rx.test(s)).map((x) => x[1]); if (said.length === 1) return said[0];
  if (titleTeams.length === 1) { const here = teamsInText(s); return !here.length || here.includes(titleTeams[0]) ? titleTeams[0] : here.length === 1 ? here[0] : null; }
  const here = teamsInText(s); return here.length === 1 ? here[0] : null;
}
// -> [{name, team}], possible names only
function workoutsIn(title, html) {
  const tt = teamsInText(title), about = LOOK.test(title) || (HOSTED.test(title) && /free agent|\b(kickers?|QBs?|quarterbacks?|tackles?|linemen|linebackers?|receivers?|backs?|corners?|safet(?:y|ies))\b/i.test(title)), out = new Map();
  const add = (s, team) => { if (team) for (const n of names(s)) out.set(n + "|" + team, { name: n, team }); };
  if (LOOK.test(title) && !NOT.test(title)) add(title, lookingTeam(title, tt));
  let list = null, prev = null, left = 0;     // the team a list was opened for; the team of the last workout sentence, for the two after it
  for (const p of parts(html)) {
    if (p.li && list) { add(p.t, list); continue; }
    if (!p.li) list = null;
    for (const s of sentences(p.t)) {
      const look = LOOK.test(s) || (about && HOSTED.test(s)), ok = look && !NOT.test(s), team = ok ? lookingTeam(s, tt) : null;
      if (ok) { add(s, team); prev = team; left = 2; }
      else if (prev && left > 0 && !NOT.test(s) && WHO.test(s)) { add(s, prev); left--; }
      else { left--; continue; }
      if (prev && /:$/.test(p.t)) list = prev;
    }
  }
  return [...out.values()];
}
// Keeps, on each news event, only the players the list has without a team, once each and with their id.
function tagWorkouts(events, pool) {
  const key = (n) => String(n).toLowerCase().replace(/[.']/g, "").replace(/ (jr|sr|ii|iii|iv)$/, ""), by = new Map();
  for (const p of (pool && pool.players) || []) if (p.group !== "practice" && !p.namesake) { const k = key(p.name); by.set(k, by.has(k) ? null : p); }
  for (const e of events) {
    if (!e.data || !e.data.workouts) continue;
    const seen = new Set(), l = [];
    for (const w of e.data.workouts) { const p = by.get(key(w.name)); if (!p || seen.has(p.gsisId + w.team)) continue; seen.add(p.gsisId + w.team); l.push({ id: p.gsisId, name: p.name, team: w.team }); }
    if (l.length) e.data.workouts = l; else delete e.data.workouts;
  }
  return events;
}
module.exports = { workoutsIn, tagWorkouts };
