// The team view of the Free agents page (F60, ?view=pool&fit=NYG&pos=QB): who a team might sign at a position. The
// order comes from what past in-season signings had in common with the team (21-fit.js), then from what headlines say.
// The first half is pure (tested in test/universe.test.js). It is an order with its reasons, never a chance of signing.
var FIT_ROLE = { HC: "head coach", OC: "offensive coordinator", DC: "defensive coordinator", QB: "quarterbacks coach" };
// What the headlines add to the fitted score. No past season's headlines are on file to fit these on: they are
// judgement, kept smaller than a coaching tie so a rumour alone does not lead the list.
// A workout is a step past reported interest and about equal to having been with the team this season (DEC-043).
var FIT_NEWS = { signing: 4, workout: 2.5, interest: 1.5, talk: 0.5, denied: -1.5 };
var FIT_SHOWN = 8, WORKOUT_DAYS = 14;
var FIT_POS_RX = { QB: /\bQBs?\b|quarterbacks?/i, RB: /\bRBs?\b|running backs?/i, WR: /\bWRs?\b|receivers?|wideouts?/i, TE: /\bTEs?\b|tight ends?/i, OL: /\b(OL|OTs?|OG|LT|RT)\b|offensive line|offensive tackles?|guards?|\bcenters?\b/i, DL: /\b(DL|DTs?|DEs?|EDGE)\b|defensive (line|end|tackle)|pass rusher/i,
  LB: /\bLBs?\b|linebackers?/i, DB: /\b(CBs?|DBs?)\b|cornerbacks?|safety|safeties|defensive backs?/i, K: /\bkickers?\b/i, P: /\bpunters?\b/i, LS: /long snappers?/i };
var FIT_SEARCH_RX = /\b(free[- ]agents?|options?|targets?|replacements?|sign(s|ed|ing)?|workouts?|tryouts?|practice squad)\b/i;

// What a headline naming both the player and the team says about them: a signing, interest, a denial, talk, or null.
// A denial beats interest in the same headline ("considered adding him, but a signing doesn't appear likely").
function linkKind(title, name) {
  var s = String(title || "");
  if (claimsSigning(s, name)) return "signing";
  if (/\b(won[\u2019']t|will not|not (expected|likely|interested|planning|signing|going to)|unlikely|no (interest|plans)|rul(es?|ed|ing) out|dismiss(es|ed)?|pass(es|ed)? on|shoots? down|den(y|ies|ied)|(doesn|don|isn|aren)[\u2019']t (appear|seem|expect|plan|interested|likely|looking))\b/i.test(s)) return "denied";
  if (/\b(work(s|ed|ing)?[ -]?outs?|try-?outs?|tr(y|ies|ied) out)\b/i.test(s) && !/\?|\b(could|should|might|may|would|if)\b/i.test(s)) return "workout";
  if (/\?|\b(could|should|might|may|would|speculation|rumou?rs?|options?|fits?|ideal|match|reunion|landing spots?|if)\b/i.test(s)) return "talk";
  if (/\b(interest(ed)?|contact(ed)?|in talks|talks with|looking (into|at)|consider(s|ed|ing)?|visit(s|ed|ing)?|meet(s|ing)?( with)?|met with|target(s|ed|ing)?|pursu(e|es|ed|ing)|in the mix|eye(s|ing)|linked|host(s|ed|ing)?)\b/i.test(s)) return "interest";
  return null;
}
function namesPlayer(title, name) { return new RegExp("(^|[^A-Za-z])" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z])", "i").test(title || ""); }
function aboutTeam(e, ti) { return (e.teams || []).indexOf(ti) >= 0 || new RegExp("\\b" + TEAMS[ti].nick + "\\b").test(e.title || ""); }
function recentNews(events, now) { return (events || []).filter(function (e) { var t = itemTime(e); return e.type === "news" && t <= now + FUTURE_SKEW_MS && now - t <= REPORT_DAYS * 86400000; }).sort(function (a, b) { return itemTime(b) - itemTime(a); }); }
function yearsText(a, b) { return a === b ? String(a) : a + "\u2013" + b; }

// Reported workouts, newest first: [{id, name, team, event}], one per player and team, from feed items (lib/fabric/workouts.js).
function poolWorkouts(events, now) {
  var out = [], have = dict();
  (events || []).filter(function (e) { var t = itemTime(e); return e.type === "news" && e.data && Array.isArray(e.data.workouts) && t <= now + FUTURE_SKEW_MS && now - t <= WORKOUT_DAYS * 86400000; }).sort(function (a, b) { return itemTime(b) - itemTime(a); })
    .forEach(function (e) { e.data.workouts.forEach(function (w) { if (TIDX[w.team] == null || have[w.id + w.team]) return; have[w.id + w.team] = 1; out.push({ id: w.id, name: w.name, team: w.team, event: e }); }); });
  return out;
}
// What the news ties a player to a team with: headlines naming both, and workouts. [{kind, event}]
function newsLinks(p, abbr, news, looks) {
  var l = p.namesake ? [] : news.filter(function (e) { return namesPlayer(e.title, p.name) && aboutTeam(e, TIDX[abbr]); }).map(function (e) { return { kind: linkKind(e.title, p.name), event: e }; }).filter(function (x) { return x.kind; });
  looks.forEach(function (w) { if (w.id === p.gsisId && w.team === abbr && !l.some(function (x) { return x.event === w.event; })) l.push({ kind: "workout", event: w.event }); });
  return l;
}
// What ties a player to a team: {exThis, exPast, ties: staff he was with elsewhere, reasons: [text]}
function tieFacts(p, abbr, staff, season) {
  var spans = readSpans(p.was), reasons = [], nick = TEAMS[TIDX[abbr]].nick, past = spans.filter(function (s) { return s[0] === abbr; }), exThis = (p.teams || []).indexOf(abbr) >= 0;
  var ties = staff.map(function (s) { return { s: s, at: sharedSeasons(spans, readSpans(s.was), abbr) }; }).filter(function (x) { return x.at.length; });
  ties.forEach(function (x) { x.at.forEach(function (a) { reasons.push((x.s.role === "HC" ? "Played for " + x.s.name + " (head coach)" : "Was with " + x.s.name + " (" + FIT_ROLE[x.s.role] + ")") + " on the " + TEAMS[TIDX[a[0]]].nick + ", " + yearsText(a[1], a[2])); }); });
  if (exThis) reasons.push("Was with the " + nick + " earlier this season");
  if (past.length) reasons.push("Was with the " + nick + " in " + past.map(function (s) { return yearsText(s[1], s[2]); }).join(", "));
  return { old: exThis || past.length > 0, exThis: exThis, exPast: past.some(function (s) { return s[2] >= season - 3; }), ties: ties, reasons: reasons };
}
function staffFor(pool, abbr, pos) { return ((pool.staff || {})[abbr] || []).filter(function (s) { return roleFits(s.role, pos); }); }
// Why a team may need the position, from roster files and the injury report. need: its row of needTable.
function needReasons(n, need, group) {
  var l = [], names = function (x) { return x.slice(0, 3).join(", ") + (x.length > 3 ? " and " + (x.length - 3) + " more" : ""); }; if (!n) return l;
  if (n.hurt && n.hurt.length) l.push("Newly on a reserve list: " + names(n.hurt));
  if (n.out && n.out.length) l.push("Ruled out or doubtful: " + names(n.out));
  if (n.lost && n.lost.length) l.push("Just off the active roster: " + names(n.lost));
  if (need.short >= 1) l.push("Fewer active at the position than most teams (" + n.active + ")");
  if (group !== "practice" && need.squadShort >= 1) l.push("Fewer on the practice squad at the position than most teams (" + n.squad + ")");
  return l;
}
// Players the depth chart lists first who cannot play now: on a reserve list, ruled out or gone. Shown, not counted: in
// past signings it added nothing to the injury and roster signals (DEC-042).
function chartGaps(pool, abbr, pos) {
  var c = ((pool.charts || {})[abbr] || {})[pos], n = (pool.needs && pool.needs[abbr] || {})[pos] || {}, room = ((pool.rooms || {})[abbr] || {})[pos] || {}; if (!c) return [];
  var gone = (room.reserve || []).concat(n.hurt || [], n.out || [], n.lost || []); return c.first.filter(function (x) { return gone.indexOf(x) >= 0; });
}
// Where a team stands: out for certain, or its record and, when a simulation has run, its playoff chance (0 to 1).
function raceText(r, po) {
  if (!r) return null; var rec = r.w + "\u2013" + r.l + (r.t ? "\u2013" + r.t : "");
  return r.out ? "Out of the playoff race (" + rec + ")" : rec + (po == null ? "" : ", " + fmtPct(po) + " to make the playoffs in our forecast");
}
// The teams most likely to sign one listed player, best first (DEC-040): [{team, old: he has played for them, score,
// reasons, links}]. Only teams with
// a reason to show. Empty when he is reported signed, may be on a team already, or is his club's own No. 1.
function fitTeams(p, pool, events, games, now, tables) {
  var w = pool.fit && pool.fit.teams && pool.fit.teams[p.group === "practice" ? "practice" : "free"]; if (!w || !pool.needs) return [];
  if ((p.conflict && p.conflict.team) || (p.group === "practice" && p.depthRank === 1) || reportedSigning(p, pool, events, now)) return [];
  var need = (tables && tables[p.pos]) || needTable(pool.needs, p.pos), opp = p.group === "practice" ? nextOppRule(p.team, games, now) : null; if (tables) tables[p.pos] = need;
  var free = p.group === "free", before = p.stats.filter(function (s) { return s.season < pool.season && s.season >= pool.season - 2; }).reduce(function (n, s) { return n + (num(s.games) || 0); }, 0);
  // a release is listed the week after his last one with the team
  var vet = free && isVet(p.active || 0, before), gap = free ? pool.rosterWeek + 1 - (p.lastWeek - (/^(cut|left practice squad)$/.test(p.last) ? 1 : 0)) : 0;
  var news = p.namesake ? [] : recentNews(events, now).filter(function (e) { return namesPlayer(e.title, p.name); }), looks = poolWorkouts(events, now);
  return Object.keys(need).filter(function (t) { return TIDX[t] != null && !(p.group === "practice" && t === p.team) && !(opp && opp.blocked && opp.opp === t); }).map(function (t) {
    var f = tieFacts(p, t, staffFor(pool, t, p.pos), pool.season), kinds = dict();
    var links = newsLinks(p, t, news, looks); links.forEach(function (l) { kinds[l.kind] = 1; });
    var race = (pool.race || {})[t], gaps = chartGaps(pool, t, p.pos), why = f.reasons.concat(needReasons(pool.needs[t][p.pos], need[t], p.group));
    return { team: t, old: f.old, links: links, out: !!(race && race.out), reasons: why.concat(why.length && gaps.length ? ["First on its depth chart but not available: " + gaps.join(", ")] : []),
      score: teamScore(teamFeatures({ behind: raceBehind(race, pool.rosterWeek + 1, vet), vet: vet, gap: gap, exThis: f.exThis, exPast: f.exPast, coach: f.ties.length > 0 }, need[t]), w.weights) + Object.keys(kinds).reduce(function (n, k) { return n + FIT_NEWS[k]; }, 0) };
  }).filter(function (x) { return x.links.length || (x.score > 0 && x.reasons.length); }).sort(function (a, b) { return b.score - a.score || (a.team < b.team ? -1 : 1); });
}

// Every listed player at the position a team could turn to, best fit first: [{p, score, reasons: [text], links: [{kind,
// event}], down: why he is listed last, or null}]. to: "active" (its roster) or "squad" (its practice squad).
function fitList(pool, abbr, pos, to, events, games, now) {
  var ti = TIDX[abbr], w = pool.fit && pool.fit.weights && pool.fit.weights[to]; if (ti == null || !w) return [];
  var staff = staffFor(pool, abbr, pos), news = recentNews(events, now), looks = poolWorkouts(events, now), main = poolMain(pos)[0], nick = TEAMS[ti].nick;
  // a player who has since signed to another team's practice squad is no longer this team's own, so it could sign him too
  var movedOn = function (p) { var s = filedSigning(p, pool, events, now); return !!(s && s.squad && s.squad !== abbr); };
  return pool.players.filter(function (p) { return p.pos === pos && !(p.group === "practice" && (to === "squad" || (p.team === abbr && !movedOn(p)))); }).map(function (p) {
    var facts = tieFacts(p, abbr, staff, pool.season), reasons = facts.reasons, ties = facts.ties, exThis = facts.exThis, exPast = facts.exPast;
    var before = p.stats.filter(function (s) { return s.season < pool.season && s.season >= pool.season - 2; }).reduce(function (n, s) { return n + (num(s.games) || 0); }, 0);
    if (p.active) reasons.push("On an active roster for " + p.active + (p.active === 1 ? " week" : " weeks") + " this season");
    if (before) reasons.push(before + (before === 1 ? " game" : " games") + " in the two seasons before");
    var links = newsLinks(p, abbr, news, looks);
    var kinds = dict(); links.forEach(function (l) { kinds[l.kind] = 1; });
    var add = Object.keys(kinds).reduce(function (n, k) { return n + FIT_NEWS[k]; }, 0), down = null, rep = reportedSigning(p, pool, events, now), from = rep && rep.squad && to === "active" && rep.squad !== abbr ? rep.squad : null, opp = from || p.group === "practice" ? nextOppRule(from || p.team, games, now) : null;
    if (from) reasons.unshift("On another team\u2019s practice squad, by the transaction list: " + rep.event.title);
    if (rep && rep.filed && !from) down = (rep.event.teams[0] === TIDX[abbr] ? "Already theirs, by the transaction list: " : "No longer available, by the transaction list: ") + rep.event.title;
    else if (rep && !from && !kinds.signing) down = "A headline says he has signed elsewhere: " + rep.event.title;
    else if (p.conflict && p.conflict.team && p.conflict.team !== abbr && p.conflict.team !== from) down = "Sources disagree: he may already be with " + p.conflict.team;
    else if (p.group === "practice" && p.depthRank === 1 && !from) down = "No. 1 on " + p.team + "'s depth chart, so they would likely keep him";
    else if (opp && opp.blocked && opp.opp === abbr) down = "Cannot be signed this week: the " + nick + " play his team next";
    return { p: p, reasons: reasons, links: links, down: down, ties: ties.length, use: main === "act" ? num(p.active) || 0 : poolTotals(p.stats)[main], score: fitScore(fitFeatures({ group: p.group, exThis: exThis, exPast: exPast, coach: ties.length > 0, weeks: p.active, games: before }), w) + add };
  }).sort(function (a, b) { return (a.down ? 1 : 0) - (b.down ? 1 : 0) || b.score - a.score || b.use - a.use || a.p.name.localeCompare(b.p.name); });
}
// Headlines about the team looking at the position that are not already under a listed player.
function fitStories(abbr, pos, list, events, now) {
  var ti = TIDX[abbr], used = dict(); list.forEach(function (x) { x.links.forEach(function (l) { used[l.event.title] = 1; }); });
  return recentNews(events, now).filter(function (e) { return aboutTeam(e, ti) && FIT_SEARCH_RX.test(e.title) && FIT_POS_RX[pos].test(e.title) && !used[e.title]; }).slice(0, 5);
}
Object.assign(NFLU, { poolWorkouts: poolWorkouts, chartGaps: chartGaps, raceText: raceText, fitTeams: fitTeams, needReasons: needReasons, linkKind: linkKind, fitList: fitList, fitTheirs: fitTheirs, fitStories: fitStories });

// ---- the page ----
// The list's "Most likely teams" cell: up to three teams he has not played for, then up to two he could go back to
// (DEC-041), each opening its team view, with the reasons behind a click.
var FIT_TEAMS = 3;
function fitTeamsCell(p, pool, evs, games, now, tables, opened) {
  var all = fitTeams(p, pool, evs, games, now, tables), fresh = all.filter(function (x) { return !x.old; }), l = fresh.slice(0, FIT_TEAMS), back = all.filter(function (x) { return x.old; }).slice(0, 2), also = fresh.slice(FIT_TEAMS).filter(function (x) { return x.links.length; }).slice(0, 2), td = el("td", { class: "u-fitteams", "data-l": "Most likely teams" });
  if (!all.length) { td.appendChild(el("span", { class: "u-note", text: !pool.needs || !pool.fit || !pool.fit.teams ? "Not known yet" : reportedSigning(p, pool, evs, now) ? (reportedSigning(p, pool, evs, now).squad ? "On the " + reportedSigning(p, pool, evs, now).squad + " practice squad, by the transaction list" : reportedSigning(p, pool, evs, now).filed ? "Signed, by the transaction list" : "Reported signed") : p.conflict && p.conflict.team ? "May already be with " + p.conflict.team : p.group === "practice" && p.depthRank === 1 ? p.team + " likely keep him: No. 1 on their chart" : "No team stands out" })); return td; }
  var row = function (list) { return el("div", { class: "u-fitrow" }, list.map(function (x) {
    return el("button", { type: "button", class: "u-fitteam", "data-fk": "ft-" + p.gsisId + x.team, "aria-label": "Who the " + TEAMS[TIDX[x.team]].name + " might sign", title: TEAMS[TIDX[x.team]].name, onclick: function () { poolF.allFits = false; store.set({ fit: x.team }); window.scrollTo(0, 0); } }, [helmetIcon(TIDX[x.team], false, 24), x.team, x.out ? el("i", { text: "out", title: "Out of the playoff race" }) : null]); })); };
  if (l.length) td.appendChild(row(l));
  if (back.length) { td.appendChild(el("span", { class: "u-note u-fitback", text: l.length ? "Or back to" : "Back to" })); td.appendChild(row(back)); }
  if (also.length) td.appendChild(el("span", { class: "u-note", text: "Also in his news: " + also.map(function (x) { return x.team; }).join(", ") }));
  var d = el("details", { class: "u-fitwhy" }, [el("summary", { "data-fk": "fw-" + p.gsisId, text: "Why" })].concat(l.concat(back, also).map(function (x) {
    return el("div", {}, [el("b", { text: TEAMS[TIDX[x.team]].nick }), el("ul", { class: "u-list" }, x.links.slice(0, 2).map(function (k) { return el("li", {}, [FIT_KIND[k.kind] + ": "].concat(newsLink(k.event, now))); }).concat(x.reasons.concat(raceText((pool.race || {})[x.team], poOf(x.team)) || []).map(function (r) { return el("li", { text: r }); })))]); })));
  d.open = !!opened[p.gsisId]; d.addEventListener("toggle", function () { opened[p.gsisId] = d.open; }); td.appendChild(d);
  return td;
}
function poOf(abbr) { var s = store.get().sim, r = s && s.r; return r ? r.po[TIDX[abbr]] / r.n : null; }
// Players at the position this team has signed, claimed or traded for, by the transaction list, that the weekly rosters do
// not show yet: [{p, event}]. They are told with the team's own players, not in the order, whose end is cut off.
function fitTheirs(pool, abbr, pos, events, now) {
  return pool.players.filter(function (p) { return p.pos === pos; }).map(function (p) { var s = filedSigning(p, pool, events, now); return s && (s.event.teams || [])[0] === TIDX[abbr] ? { p: p, event: s.event } : null; }).filter(Boolean);
}
var FIT_KIND = { signing: "Reported signing", workout: "Reported workout", interest: "Reported interest", talk: "Talk", denied: "Reported against" };
function drawFit(box, pool, abbr, pos, evs, games, now) {
  var ti = TIDX[abbr], t = TEAMS[ti], w = POS_WORDS[pos], room = ((pool.rooms || {})[abbr] || {})[pos] || {}, chart = ((pool.charts || {})[abbr] || {})[pos] || {}, staff = staffFor(pool, abbr, pos), needs = pool.needs && pool.needs[abbr] ? needReasons(pool.needs[abbr][pos], needTable(pool.needs, pos)[abbr], "free") : [];
  box.appendChild(el("div", { class: "u-fithead" }, [helmetIcon(ti, false, 52), el("h2", { text: "If the " + t.nick + " sign " + (/^o/.test(w[0]) ? "an " : "a ") + w[0] })]));
  var theirs = fitTheirs(pool, abbr, pos, evs, now);
  var line = function (k, l) { return l && l.length ? el("li", {}, [el("b", { text: k + ": " }), l.join(", ")]) : null; };
  box.appendChild(el("ul", { class: "u-list u-fitroom" }, [line("Playoff race", [raceText((pool.race || {})[abbr], poOf(abbr))].filter(Boolean)), line("First on the depth chart", chart.first), line("Behind them", chart.next), line("First on the chart but not available", chartGaps(pool, abbr, pos)), line("Active roster", room.active), line("Practice squad", room.squad), line("On a reserve list", room.reserve), line("Already theirs, by the transaction list", theirs.map(function (x) { return x.event.title + " (" + fmtDateUTC(x.event.ts) + ")"; })), line("Staff", staff.map(function (s) { return s.name + " (" + FIT_ROLE[s.role] + ")"; })), needs.length ? el("li", {}, [el("b", { text: "Signs of need: " }), needs.join(". ")]) : null]));
  if (!pool.fit) { box.appendChild(el("p", { class: "u-state u-empty", text: "The signing history this view needs is not in the data yet." })); return; }
  box.appendChild(el("div", { class: "u-seg", role: "group", "aria-label": "Signed to" }, [["active", "To the active roster"], ["squad", "To the practice squad"]].map(function (x) {
    return el("button", { type: "button", "data-fk": "fit-" + x[0], "aria-pressed": poolF.to === x[0] ? "true" : "false", text: x[1], onclick: function () { poolF.to = x[0]; poolF.allFits = false; renderPool(); } }); })));
  var list = fitList(pool, abbr, pos, poolF.to, evs, games, now).filter(function (x) { return !theirs.some(function (y) { return y.p === x.p; }); }), shown = poolF.allFits ? list.slice(0, 40) : list.slice(0, FIT_SHOWN);
  box.appendChild(el("ol", { class: "u-fitlist" }, shown.map(function (x) {
    var p = x.p, s = poolStatus(p, pool, games, now, evs), pi = p.team != null ? TIDX[p.team] : null;
    return el("li", { class: x.down ? "is-down" : "" }, [helmetIcon(pi, p.group !== "practice", 34), el("div", {}, [
      el("b", { text: p.name }), el("span", { class: "u-note", text: poolBio(p, ageOn(p.born, now)) }), el("span", { class: "u-fitst", text: s.status }),
      x.down ? el("span", { class: "u-poolwarn", text: x.down }) : null,
      el("ul", { class: "u-list" }, x.links.slice(0, 4).map(function (l) { return el("li", {}, [el("span", { class: "u-chip" + (l.kind === "denied" ? "" : " is-report"), text: FIT_KIND[l.kind] })].concat(" ", newsLink(l.event, now))); }).concat(
        x.reasons.map(function (r) { return el("li", { text: r }); }), s.notes.filter(function (n) { return n.warn && !/^(Sources disagree|No\. 1 on )/.test(n.text); }).map(function (n) { return el("li", { class: "u-fitwarn", text: n.text }); })))])]);
  })));
  if (list.length > FIT_SHOWN) box.appendChild(el("button", { type: "button", class: "u-btn u-small", "data-fk": "fit-more", text: poolF.allFits ? "Show the first " + FIT_SHOWN : "Show " + Math.min(40, list.length), onclick: function () { poolF.allFits = !poolF.allFits; renderPool(); } }));
  var stories = fitStories(abbr, pos, shown, evs, now);
  if (stories.length) box.appendChild(el("div", { class: "u-fitnews" }, [el("h3", { text: "Also in the news" }), el("ul", { class: "u-list" }, stories.map(function (e) { return el("li", {}, newsLink(e, now)); }))]));
  var a = pool.fit[poolF.to], pc = function (v) { return Math.round(v * 100) + "%"; };
  box.appendChild(el("div", { class: "u-poolnotes" }, [el("h2", { text: "How this order is made" }), el("ul", { class: "u-list" }, [
    el("li", { text: "From the in-season signings of " + pool.fit.fit.join(" and ") + ": past work with the head coach, earlier time with the team, playing time and where he is now. It is an order, not a chance of signing." }),
    el("li", { text: "Tested on " + a.n + " signings of " + pool.fit.test + " it had not seen: the player signed was in its top 5 " + pc(a.top5) + " of the time, against " + pc(a.chance5) + " by chance. That is all positions together, on the head coach only and without headlines." }),
    el("li", { text: "Coordinators and quarterbacks coaches count the same as a head coach. Their names and past teams were looked up on " + (pool.staffAsOf || "an unknown date") + " and can be out of date or incomplete." }),
    el("li", { text: "Headlines from the last " + REPORT_DAYS + " days move a player up or down by a set amount we chose, not one measured. They are sorted by their wording and are reports, not facts." }),
    el("li", { text: "How badly the team needs the position, its depth chart and its place in the playoff race do not change this order, only which teams the whole-league list names." }),
    el("li", { text: "It does not know his health, his price, whether he wants to sign, or whether the team is looking." })]),
    el("p", { class: "u-credit", text: "Rosters, schedule and season totals: NFL data via nflverse. Not part of the forecast." })]));
}
