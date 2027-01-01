// The practice report through the week (N5, DEC-062): each listed player's practice day by day, from D.practice
// (lib/practice.js, made at build from the permanent record). In the team panel and, folded, in the game panel.
var PRACTICE_WORDS = { D: ["DNP", "did not practice"], L: ["Limited", "limited practice"], F: ["Full", "full practice"], "-": ["\u2013", "no practice line"] };
var practicePick = null;   // {team, week} chosen in the team panel; another team starts on its own newest week
// Pure: one team's table for a week (none given: the newest in which the team is listed). null when there is none. rows: {name, pos, part, status, last, days: [letter], trend};
// trend compares the first and last day he was listed: "up", "down" or null. A day without a file is not a column.
function practiceView(rep, team, week) {
  if (!rep || rep.v !== 1 || !Array.isArray(rep.weeks) || !rep.weeks.length) return null;
  var W = week == null ? rep.weeks.filter(function (x) { return hasOwn(x.teams, team); }).pop() || rep.weeks[rep.weeks.length - 1] : rep.weeks.filter(function (x) { return x.w === week; })[0], t = W && hasOwn(W.teams, team) ? W.teams[team] : null;
  var out = { noTeam: W ? W.noTeam || 0 : 0, week: W ? W.w : week, weeks: rep.weeks.map(function (x) { return x.w; }), days: [], game: t ? t.game : null, rows: [] };
  if (!t) return out;
  out.days = t.days.map(function (d) { return { date: d, label: new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) }; });
  out.rows = t.p.map(function (r) {
    var l = r[5].split(""), on = l.filter(function (c) { return c !== "-"; }), v = function (c) { return "DLF".indexOf(c); }, d = on.length > 1 ? v(on[on.length - 1]) - v(on[0]) : 0;
    return { name: r[0], pos: r[1], part: r[2], status: r[3], last: r[4], days: l, trend: d > 0 ? "up" : d < 0 ? "down" : null };
  });
  return out;
}
NFLU.practiceView = practiceView;
function practiceMark(c) { var w = PRACTICE_WORDS[c] || PRACTICE_WORDS["-"]; return el("span", { class: "u-pr is-" + (c === "D" ? "d" : c === "L" ? "l" : c === "F" ? "f" : "n"), title: w[1], text: w[0] }); }
function practiceTable(v, played) {
  played = played || v.rows.some(function (r) { return r.status; });   // the team has given its game statuses: no later "so far"
  return el("div", { class: "u-tblwrap" }, el("table", { class: "u-table u-prac" }, [
    el("thead", {}, el("tr", {}, [el("th", { text: "Player" })].concat(v.days.length ? v.days.map(function (d) { return el("th", { text: d.label, title: d.date }); }) : [el("th", { text: "Last listing" })], [el("th", { text: "Game status" })]))),
    el("tbody", {}, v.rows.map(function (r) {
      return el("tr", {}, [el("td", {}, [el("b", { text: r.name }), " " + (r.pos || ""), r.trend ? el("span", { class: "u-prt is-" + r.trend, title: r.trend === "up" ? "Practicing more than at his first listing shown" : "Practicing less than at his first listing shown", text: r.trend === "up" ? " \u25B2 more" : " \u25BC less" }) : null, r.part ? el("div", { class: "u-note", text: r.part }) : null])]
        .concat((v.days.length ? r.days : [r.last]).map(function (c) { return el("td", {}, practiceMark(c)); }), [el("td", { text: r.status || (played ? "none" : "none so far") })]));
    }))]));
}
function practiceNote(v) {
  return el("p", { class: "u-note", text: (v.days.length ? "Each day is the last file published after that day's practices; the source does not date its lines. The same mark two days running can also mean no new report. \u2013 means no practice line for him." :
    v.game && v.game <= "2026-12-30" ? "Only the week's last listing is known: day-by-day tracking began on Dec. 30, 2026." : "No file from a practice day of this week has been read, so only the last listing is shown.") + (v.noTeam ? " " + v.noTeam + " listed player" + (v.noTeam > 1 ? "s" : "") + " league-wide could not be placed on a team." : "") + " From the league's injury report via nflverse, file of " + new Date(D.practice.file).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET. Not part of the forecast." });
}
function practicePlayed(v) { return v.game != null && Date.parse(v.game + "T12:00:00Z") + 864e5 < refNow(); }
function practiceSection(i) {
  if (!D.practice) return null;
  var box = el("div"), a = TEAMS[i].a;
  (function draw() {
    clearNode(box); var v = practiceView(D.practice, a, practicePick && practicePick.team === a ? practicePick.week : null); if (!v) return;
    if (v.weeks.length > 1) box.appendChild(el("div", { class: "u-seg", role: "group", "aria-label": "Week" }, v.weeks.map(function (w) {
      return el("button", { type: "button", "data-fk": "prac-" + w, "aria-pressed": w === v.week ? "true" : "false", text: weekName(w), onclick: function () { practicePick = { team: a, week: w }; draw(); var b = box.querySelector("[data-fk='prac-" + w + "']"); if (b) b.focus(); } });
    })));
    box.appendChild(v.rows.length ? practiceTable(v, practicePlayed(v)) : el("p", { class: "u-note", text: "No player of this team is listed for week " + v.week + " in the files read. That is not the same as no injuries." }));
    box.appendChild(practiceNote(v));
  })();
  return section("Practice report", [labelNode({ kind: "reported", text: "Reported by nflverse", why: "The league's official report, as nflverse publishes it. Which day a line speaks about is worked out here." }), box], "u-practice");
}
// Both teams of a game, folded; only when the record holds that week.
function gamePracticeSection(x) {
  if (!D.practice || !D.practice.weeks.some(function (w) { return w.w === x.week; })) return null;
  var vs = [x.away, x.home].map(function (i) { return { a: TEAMS[i].a, v: practiceView(D.practice, TEAMS[i].a, x.week) }; }).filter(function (q) { return q.v && q.v.rows.length; });
  if (!vs.length) return null;
  return section("Practice report", vs.map(function (q) {
    var out = q.v.rows.filter(function (r) { return r.status === "Out" || r.status === "Doubtful"; }).length, dnp = q.v.rows.filter(function (r) { return r.last === "D"; }).length;
    return el("details", { class: "u-reserve" }, [el("summary", { text: q.a + ": " + q.v.rows.length + " listed, " + dnp + " not practicing at the last listing" + (out ? ", " + out + " out or doubtful" : "") }), practiceTable(q.v, practicePlayed(q.v))]);
  }).concat([practiceNote(vs[0].v)]), "u-gpractice");
}
