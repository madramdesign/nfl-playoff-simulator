// Line movement for one game: the home team's chance to win as the betting line gave it over time, with numbered
// markers for what the feed carried about either team. A record of what the line was and what was reported around
// then; the page does not claim any item caused a move, and nothing here feeds the forecast.
var LM_COLORS = ["var(--u-s1)", "var(--u-s2)"];   // validated pair (dataviz skill): light #1746c4/#c8641a, dark #6b8ff0/#d97a2c
var LM_EVENT_TYPES = ["news", "injury", "qb_change", "transaction", "game"], LM_MAX_EVENTS = 8, DAY = 86400e3;
// Which items to mark when there are more than eight: the feed's own importance, raised for the kinds of news a
// betting line usually answers to (injury reports, quarterback changes, results, and headlines about who is playing).
// A way of choosing what to show, not a claim about what moved the line.
var LM_WORDS = /quarterback|\bqb\b|\bstart(s|ing|er)?\b|\bout\b|ruled|injur|questionable|doubtful|inactive|\bir\b|suspend/i;
function lmWeight(e) { return (e.importance || 0) + (e.type === "injury" || e.type === "qb_change" ? 30 : e.type === "game" ? 30 : 0) + (LM_WORDS.test(String(e.title || "")) ? 15 : 0); }

// Pure. gid: the engine's game id; trail: D.lineTrail[gid] ([[date, chance]]); hist: normLines()[feed id];
// events: model-shaped events (ts in ms, teams as indexes); teams: [away index, home index]; now: ms.
// Returns null when there are fewer than two points to draw.
function lineMovement(trail, hist, events, teams, now) {
  var one = [], many = [];
  (Array.isArray(trail) ? trail : []).forEach(function (p) {
    // a daily forecast is saved in the morning, Eastern time; the file carries a date only, so noon UTC stands for it
    var t = Array.isArray(p) && typeof p[0] === "string" ? Date.parse(p[0] + "T12:00:00Z") : NaN, v = Array.isArray(p) ? num(p[1]) : null;
    if (isFinite(t) && t <= now + DAY && v != null && v > 0 && v < 1) one.push({ t: t, v: v, daily: true });
  });
  var lastDaily = one.length ? one[one.length - 1].t : -Infinity;
  (Array.isArray(hist) ? hist : []).forEach(function (o) {
    if (!o || o.at == null || !isFinite(o.at) || o.homeProb == null) return;
    if (o.source === "odds-api") many.push({ t: o.at, v: o.homeProb });
    else if (o.source === "nflverse-games" && o.at > lastDaily) one.push({ t: o.at, v: o.homeProb });   // timed looks after the last daily point
  });
  var byT = function (a, b) { return a.t - b.t; };
  one.sort(byT); many.sort(byT);
  var series = [];
  if (one.length >= 2) series.push({ id: "one", label: "One sportsbook (nflverse)", points: one });
  if (many.length >= 2) series.push({ id: "many", label: "Median of several books (The Odds API)", points: many });
  if (!series.length) return null;
  var all = series.reduce(function (a, s) { return a.concat(s.points); }, []);
  var from = Math.min.apply(null, all.map(function (p) { return p.t; })), to = Math.max.apply(null, all.map(function (p) { return p.t; }));
  var lo = Math.min.apply(null, all.map(function (p) { return p.v; })), hi = Math.max.apply(null, all.map(function (p) { return p.v; }));
  var evs = (events || []).filter(function (e) {
    return e && LM_EVENT_TYPES.indexOf(e.type) >= 0 && !e.dateOnly && isFinite(e.ts) && e.ts >= from - DAY / 2 && e.ts <= to && Array.isArray(e.teams) && e.teams.some(function (t) { return teams.indexOf(t) >= 0; });
  }).sort(function (a, b) { return lmWeight(b) - lmWeight(a) || b.ts - a.ts; }).slice(0, LM_MAX_EVENTS).sort(function (a, b) { return a.ts - b.ts; })
    .map(function (e, k) { return { n: k + 1, t: e.ts, title: String(e.title || ""), publisher: e.publisher || "", url: safeUrl(e.url), type: e.type, importance: e.importance == null ? null : e.importance }; });
  var main = series[0].points, first = main[0], last = main[main.length - 1], d = last.v - first.v;
  var top = main.reduce(function (m, p) { return p.v > m.v ? p : m; }, main[0]), low = main.reduce(function (m, p) { return p.v < m.v ? p : m; }, main[0]);
  return { series: series, events: evs, from: from, to: to, lo: lo, hi: hi, first: first, last: last, change: d, top: top, low: low };
}
// Pure: the movement in one sentence. home: the home team's short name.
function lineMovementText(m, home) {
  if (!m) return "";
  var day = function (t) { return fmtDateUTC(t); }, pts = Math.round(Math.abs(m.change) * 100);
  var s = "The line gave the " + home + " a " + fmtPct(m.first.v) + " chance to win on " + day(m.first.t) + " and " + fmtPct(m.last.v) + " at the latest look (" + day(m.last.t) + ")";
  s += pts < 1 ? ", so little net change." : ", " + pts + " point" + (pts === 1 ? "" : "s") + (m.change > 0 ? " toward " : " away from ") + "the " + home + ".";
  if (m.top.v - m.low.v >= 0.015 && (m.top !== m.last && m.top !== m.first || m.low !== m.last && m.low !== m.first))
    s += " In between it ranged from " + fmtPct(m.low.v) + " (" + day(m.low.t) + ") to " + fmtPct(m.top.v) + " (" + day(m.top.t) + ").";
  return s;
}
NFLU.lineMovement = lineMovement; NFLU.lineMovementText = lineMovementText;

// ---- drawing ----
function lineMovementChart(m, home) {
  var W = 440, H = 220, ml = 40, mr = 14, mt = 12, mb = 46, pw = W - ml - mr, ph = H - mt - mb;
  var pad = Math.max(0.01, (m.hi - m.lo) * 0.25), y0 = Math.max(0, Math.floor((m.lo - pad) * 100) / 100), y1 = Math.min(1, Math.ceil((m.hi + pad) * 100) / 100);
  var span = Math.max(m.to - m.from, 3600e3);
  var X = function (t) { return ml + pw * (t - m.from) / span; }, Y = function (v) { return mt + ph * (1 - (v - y0) / (y1 - y0)); };
  var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "u-lm", role: "img", "aria-label": "Line chart: the " + home + "' chance to win from the betting line over time. " + lineMovementText(m, home) });
  // recessive grid: three levels, labelled in percent
  [y0, (y0 + y1) / 2, y1].forEach(function (v) {
    svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: Y(v), y2: Y(v), class: "u-grid" }));
    svg.appendChild(svgEl("text", { x: ml - 6, y: Y(v) + 3.5, "text-anchor": "end", class: "u-tick", text: Math.round(v * 100) + "%" }));
  });
  // date ticks: at most five, on whole days
  var days = Math.max(1, Math.round(span / DAY)), step = Math.max(1, Math.ceil(days / 5));
  for (var d0 = Math.ceil(m.from / DAY) * DAY; d0 <= m.to; d0 += step * DAY) svg.appendChild(svgEl("text", { x: X(d0), y: H - mb + 14, "text-anchor": "middle", class: "u-tick", text: fmtDateUTC(d0) }));
  m.series.forEach(function (s, k) {
    svg.appendChild(svgEl("polyline", { points: s.points.map(function (p) { return X(p.t).toFixed(1) + "," + Y(p.v).toFixed(1); }).join(" "), class: "u-lm-line", style: "stroke:" + LM_COLORS[k] }));
    // a small dot at every look, so a stretch with no looks reads as a gap in the record, not a steady drift
    s.points.forEach(function (p) { svg.appendChild(svgEl("circle", { cx: X(p.t), cy: Y(p.v), r: 2.2, style: "fill:" + LM_COLORS[k] })); });
    var last = s.points[s.points.length - 1];
    svg.appendChild(svgEl("circle", { cx: X(last.t), cy: Y(last.v), r: 4, class: "u-lm-end", style: "fill:" + LM_COLORS[k] }));
  });
  // news markers: numbered, in the text color, on a rail under the plot (identity by number, not by color)
  var rail = H - mb + 30, lastX = -99;
  m.events.forEach(function (e) {
    var x = Math.max(ml, Math.min(W - mr, X(e.t)));
    if (x - lastX < 13) x = lastX + 13;          // keep neighbours readable; the list below gives the exact times
    lastX = x;
    svg.appendChild(svgEl("line", { x1: X(e.t), x2: X(e.t), y1: mt, y2: H - mb, class: "u-lm-ev" }));
    svg.appendChild(svgEl("circle", { cx: x, cy: rail, r: 7, class: "u-lm-evdot" }));
    svg.appendChild(svgEl("text", { x: x, y: rail + 3.5, "text-anchor": "middle", class: "u-lm-evnum", text: String(e.n) }));
  });
  // hover and keyboard: a crosshair and a readout of the nearest look in each series
  var cross = svgEl("line", { y1: mt, y2: H - mb, class: "u-lm-cross", visibility: "hidden" }), hit = svgEl("rect", { x: ml, y: mt, width: pw, height: ph, fill: "transparent", tabindex: "0", class: "u-lm-hit", "aria-label": "Move across the chart to read each look at the line" });
  svg.appendChild(cross); svg.appendChild(hit);
  var readout = el("p", { class: "u-note u-lm-read", "aria-live": "polite", text: "Point at the chart, or focus it and use the arrow keys, to read a look at the line." });
  var looks = m.series[0].points.concat(m.series[1] ? m.series[1].points : []).map(function (p) { return p.t; }).sort(function (a, b) { return a - b; }), cur = looks.length - 1;
  var show = function (t) {
    cross.setAttribute("x1", X(t)); cross.setAttribute("x2", X(t)); cross.setAttribute("visibility", "visible");
    readout.textContent = new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + ": " + m.series.map(function (s) {
      var near = s.points.reduce(function (b, p) { return Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b; }, s.points[0]);
      return Math.abs(near.t - t) > 1.5 * DAY ? null : (s.id === "one" ? "one book " : "median of books ") + fmtPct(near.v);
    }).filter(Boolean).join(", ") + " for the " + home + ".";
  };
  var nearest = function (t) { var k = 0; looks.forEach(function (x, j) { if (Math.abs(x - t) < Math.abs(looks[k] - t)) k = j; }); return k; };
  hit.addEventListener("pointermove", function (ev) { var r = hit.getBoundingClientRect(); if (!r.width) return; cur = nearest(m.from + span * (ev.clientX - r.left) / r.width); show(looks[cur]); });
  hit.addEventListener("pointerleave", function () { cross.setAttribute("visibility", "hidden"); });
  hit.addEventListener("keydown", function (ev) {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight" && ev.key !== "Home" && ev.key !== "End") return;
    ev.preventDefault(); cur = ev.key === "Home" ? 0 : ev.key === "End" ? looks.length - 1 : Math.max(0, Math.min(looks.length - 1, cur + (ev.key === "ArrowRight" ? 1 : -1))); show(looks[cur]);
  });
  hit.addEventListener("focus", function () { show(looks[cur]); });
  return { svg: svg, readout: readout };
}
// The whole section for the game detail, or null when there is nothing to draw.
function lineMovementSection(x) {
  if (!x || x.gi < 0 || x.state === "post") return null;
  var st = store.get(), M = st.model, gid = GAMES[x.gi][0], home = TEAMS[x.home].nick;
  var m = lineMovement(D.lineTrail && hasOwn(D.lineTrail, gid) ? D.lineTrail[gid] : null, M && M.lines ? M.lines[x.id] : null, histAll(st).list, [x.away, x.home], refNow());
  if (!m) return null;
  var c = lineMovementChart(m, home), kids = [el("p", { text: lineMovementText(m, home) })];
  // a legend whenever there are two series; one series is named by the caption
  kids.push(el("div", { class: "u-lm-legend" }, m.series.map(function (s, k) { return el("span", {}, [el("i", { style: { background: LM_COLORS[k] } }), s.label + ": " + fmtPct(s.points[s.points.length - 1].v) + " now"]); })));
  kids.push(c.svg); kids.push(c.readout);
  var when = function (t) { return new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
  if (m.events.length) {
    kids.push(el("p", { class: "u-note", text: "Numbered on the chart: items the feed carried about either team in this period, chosen for prominence and for being the kind of news a line answers to (injury reports, quarterback news, results). Each dot on a line is one look at it. They happened around these moves; the feed does not say what caused a move, and a line also moves on money and on news this page never saw." }));
    kids.push(el("ol", { class: "u-list u-lm-evlist" }, m.events.map(function (e) {
      return el("li", {}, [el("span", { class: "u-note", text: when(e.t) + " · " }), e.title + " ", e.url ? el("a", { href: e.url, target: "_blank", rel: "noopener", text: (e.publisher || "source") + " ↗" }) : el("span", { class: "u-note", text: e.publisher })]);
    })));
  } else kids.push(el("p", { class: "u-note", text: "The feed has nothing about either team in this period, which is not the same as nothing having happened." }));
  var tb = el("tbody");
  m.series.forEach(function (s) { s.points.forEach(function (p) { tb.appendChild(el("tr", {}, [el("td", { text: p.daily ? fmtDateUTC(p.t) + " (saved that morning)" : when(p.t) }), el("td", { text: s.id === "one" ? "One book" : "Median of books" }), el("td", { class: "u-num", text: (p.v * 100).toFixed(1) + "%" })])); }); });
  kids.push(el("details", { class: "u-reserve" }, [el("summary", { text: "Every look at the line, as a table" }), el("table", { class: "u-table" }, [el("thead", {}, el("tr", {}, [el("th", { text: "When" }), el("th", { text: "Source" }), el("th", { class: "u-num", text: home + " to win" })])), tb])]));
  kids.push(el("p", { class: "u-note", text: "Win chance from the moneyline with the bookmaker's margin removed. Daily points are the line as saved in each morning's forecast. Not part of the forecast beyond the line the model already uses." }));
  return section("Line movement", kids);
}
