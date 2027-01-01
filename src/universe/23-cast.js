// The TV screen (?view=tv) and the Cast button (F62, F63; DEC-050, DEC-052). The screen is laid out like a sports news
// broadcast: a main video that always plays (24-castvideo.js), a rail of games and playoff races beside it, headlines
// below and scores along the bottom. With no video to play, the rail's pages take the video's place. The Cast dialog sends it to a TV with the
// browser's own Presentation API: Chrome on a computer draws the address off screen and streams it to a Chromecast, so
// no Google script and no registered Cast app is needed. Where that is missing (phones, Safari, a sandboxed frame) the
// dialog says how to get the same screen on the TV another way. Not the "NFL TV" video panel (16-tv.js).
var CAST_SLIDE_MS = 15e3, CAST_PER_PAGE = 6, CAST_RAIL_N = 3, CAST_RACE_N = 8, CAST_NEWS_N = 8, CAST_LINE_MS = 8e3, CAST_TICK_N = 3, CAST_IDLE_MS = 4e3;
var CAST_HOSTED = "https://nfl-universe.onrender.com/";
var CAST_NEWS_TYPES = { news: "News", injury: "Injury", transaction: "Transaction", qb_change: "Quarterback" };
var castState = { i: 0, id: null, paused: false, timer: 0, clock: 0, idle: 0, lock: null, conn: null, busy: false, msg: "", lastFocus: null, on: false, line: 0, lineTimer: 0 };

// ---- pure parts ----
// Live games first, then the ones still to come in kickoff order (no time last), then the finals.
function castGames(games) {
  var rank = { "in": 0, pre: 1, post: 2 };
  return (games || []).slice().sort(function (a, b) {
    return (rank[a.state] == null ? 1 : rank[a.state]) - (rank[b.state] == null ? 1 : rank[b.state]) || (Date.parse(a.kickoff) || Infinity) - (Date.parse(b.kickoff) || Infinity) || 0;
  });
}
// The headlines of the last two days, most important first; of the last seven when there were none. Nothing the page
// worked out itself, and nothing whose time is unknown.
function castNews(events, now) {
  var ev = (events || []).filter(function (e) { return hasOwn(CAST_NEWS_TYPES, e.type) && e.origin !== "model"; });
  var top = tickerEvents(ev, "48h", now);
  return (top.length ? top : tickerEvents(ev, "7d", now)).slice(0, CAST_NEWS_N);
}
// The pages in order: [{id, kind, ...}], with `per` games on each. A focus on a conference, division or team leaves the
// other conference out.
function castSlides(games, focus, per) {
  var out = [], list = castGames(games), n = Math.ceil(list.length / per), f = focusInfo(focus);
  for (var p = 0; p < n; p++) out.push({ id: "games-" + p, kind: "games", games: list.slice(p * per, (p + 1) * per), page: p + 1, pages: n });
  FOCUS.confs.forEach(function (c) { if (!f.conf || f.conf === c.id) out.push({ id: "race-" + c.id, kind: "race", conf: c.id }); });
  return out;
}
// The teams the narrow race table lists: the first n, and any team in focus further down in place of the last ones.
function castRaceRows(ids, n, set) {
  var top = ids.slice(0, n), low = set ? ids.slice(n).filter(function (i) { return set[i]; }) : [];
  if (low.length) top = top.filter(function (i) { return set[i]; }).length + low.length > n ? top : dropLast(top, low.length, set).concat(low);
  return top;
}
function dropLast(list, k, keep) { var out = list.slice(); for (var j = out.length - 1; j >= 0 && k > 0; j--) if (!keep[out[j]]) { out.splice(j, 1); k--; } return out; }
// One game on the bottom line: "BAL 17, CIN 20 · Final", "BAL at CIN · Sun 1:00 PM".
function castLineGame(x) {
  var sc = x.state !== "pre" && x.awayScore != null && x.homeScore != null;
  return { a: teamAbbr(x.away), h: teamAbbr(x.home), as: sc ? String(x.awayScore) : null, hs: sc ? String(x.homeScore) : null };
}
function castIsLocal(host) { return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(host || ""); }
// The address to send: this page's own, with only what the TV needs (it has none of this browser's saved settings).
function castUrl(loc, focus) { return loc.origin + loc.pathname + serializeUrlState({ view: "tv", focus: focus || null }, {}); }
// The address to type into a TV's browser: this one when another device can open it, else the hosted copy.
function castTypedUrl(loc, focus, framed) {
  return loc.protocol === "https:" && !framed && !castIsLocal(loc.hostname) ? castUrl(loc, focus) : CAST_HOSTED + serializeUrlState({ view: "tv", focus: focus || null }, {});
}
// How this browser can reach a TV: "send" (straight to a Chromecast), "android", "apple" (screen mirroring) or "other".
function castWay(ua, hasApi, secure, touch) {
  if (/Android/i.test(ua || "")) return "android";
  if (/iPhone|iPad|iPod/i.test(ua || "") || (/Macintosh/.test(ua || "") && touch > 1)) return "apple";
  return hasApi && secure ? "send" : "other";
}
function castError(name) {
  return name === "NotAllowedError" ? "Nothing was sent: no TV was chosen." :
    name === "NotFoundError" ? "No Chromecast or Google TV was found. Check that it is on and on the same Wi-Fi as this computer." :
    name === "InvalidStateError" || name === "OperationError" ? "A cast is already being set up. Finish or close it, then try again." :
    "The TV could not be reached. Try again, or use one of the other ways below.";
}
Object.assign(NFLU, { castGames: castGames, castNews: castNews, castSlides: castSlides, castRaceRows: castRaceRows, castLineGame: castLineGame, castUrl: castUrl, castTypedUrl: castTypedUrl, castWay: castWay, castError: castError });

// ---- the screen ----
function castHelmet(i) {
  var svg = svgEl("svg", { viewBox: "0 0 26 20", class: "u-chelm", "aria-hidden": "true" });
  drawHelmet(svg, 13, 20, i, false, 0.95);
  return svg;
}
function castGameCard(x, off) {
  var ws = winSplit(gameHomeProb(x), x.away, x.home), live = x.state === "in" && isLiveGame(x), kt = kickoffPassed(x) ? kickoffTag(off) : null;
  var row = function (t, score, other) {
    var known = score != null && x.state !== "pre";
    return el("div", { class: "u-cteam" + (x.state === "post" && known && other != null && score < other ? " is-loser" : "") }, [castHelmet(t), el("b", { text: TEAMS[t].nick }),
      el("span", { class: "u-cpct", text: ws ? fmtPct(t === x.home ? ws.home : ws.away) : "" }), known ? el("span", { class: "u-cscore", text: String(score) }) : null]);
  };
  // one word for what the percentages are; a game whose in-game data is out of date or has no clock keeps its pregame chance
  var chance = !ws ? "" : x.state === "in" && live && x.clockKnown !== false ? "Win chance now" : "Pregame win chance";
  return el("div", { class: "u-cgame is-" + (live ? "live" : x.state) }, [
    el("div", { class: "u-cstate" }, [live ? el("span", { class: "u-livedot", "aria-hidden": "true" }) : null, el("span", { text: gameStateLabel(x) + (kt ? " · " + kt.text : "") }), el("small", { text: chance })]),
    row(x.away, x.awayScore, x.homeScore), row(x.home, x.homeScore, x.awayScore)]);
}
function castRace(conf, st) {
  var r = st.sim && st.sim.r, f = focusInfo(st.focus), inFocus = f.level === "div" || f.level === "team" ? focusSet(st.focus) : null;
  if (!r) return el("p", { class: "u-cempty", text: st.simError ? "The forecast could not be worked out on this device." : "Simulating the season…" });
  var ids = FOCUS.byId[conf].teams.slice().sort(function (a, b) { return r.po[b] - r.po[a] || r.dv[b] - r.dv[a] || r.wSB[b] - r.wSB[a] || teamPower(b) - teamPower(a); });
  if (castHasVideo()) return el("table", { class: "u-crace is-short" }, [el("thead", {}, [el("tr", {}, ["Team", "Record", "Playoffs"].map(function (h) { return el("th", { scope: "col", text: h }); }))]),
    el("tbody", {}, castRaceRows(ids, CAST_RACE_N, inFocus).map(function (i) {
      return el("tr", { class: inFocus && inFocus[i] ? "is-focus" : "" }, [el("td", {}, [castHelmet(i), el("b", { text: TEAMS[i].nick })]), el("td", { text: recStr(recordOf(i, st.model)) }), el("td", { class: "u-cbig", text: fmtPct(r.po[i] / r.n) })]);
    }))]);
  var half = function (list) {
    return el("table", { class: "u-crace" }, [el("thead", {}, [el("tr", {}, ["Team", "Record", "Playoffs", "Division", "SB win"].map(function (h) { return el("th", { scope: "col", text: h }); }))]),
      el("tbody", {}, list.map(function (i) {
        return el("tr", { class: inFocus && inFocus[i] ? "is-focus" : "" }, [el("td", {}, [castHelmet(i), el("b", { text: TEAMS[i].nick })]), el("td", { text: recStr(recordOf(i, st.model)) }),
          el("td", { class: "u-cbig", text: fmtPct(r.po[i] / r.n) }), el("td", { text: fmtPct(r.dv[i] / r.n) }), el("td", { text: fmtPct(r.wSB[i] / r.n) })]);
      }))]);
  };
  return el("div", { class: "u-craces" }, [half(ids.slice(0, 8)), half(ids.slice(8))]);
}
function castHasVideo() { return castVid.state !== "none"; }
// The headline bar and the bottom line change together, every few seconds, each going through its own list.
function castLine() {
  var st = store.get(), M = st.model, set = focusSet(st.focus), now = Date.now(), news = castNews(focusEvents(M ? M.events : [], set), now), e = news.length ? news[castState.line % news.length] : null;
  var bar = clearNode(byId("uCastNews")), tick = clearNode(byId("uCastTick"));
  if (e) addKids(bar, [el("span", { class: "u-cslab", text: e.report ? "Reported" : CAST_NEWS_TYPES[e.type] }), e.teams.length ? el("span", { class: "u-chelms" }, e.teams.slice(0, 2).map(castHelmet)) : null,
    el("div", { class: "u-cstory" }, [el("b", { text: e.title }), el("span", { text: [e.publisher, fmtRel(e.ts, now, e.dateOnly)].filter(Boolean).join(" · ") })])]);
  else addKids(bar, [el("span", { class: "u-cslab", text: "News" }), el("div", { class: "u-cstory" }, [el("b", { text: "No headlines from the last seven days" + focusPhrase(st.focus) + "." })])]);
  // the whole league's scores, whatever the focus
  var list = castGames(M ? M.games : []), n = Math.max(1, Math.ceil(list.length / CAST_TICK_N)), p = castState.line % n;
  tick.appendChild(el("span", { class: "u-cslab", text: M && M.week != null ? weekName(M.week) : "Scores" }));
  list.slice(p * CAST_TICK_N, (p + 1) * CAST_TICK_N).forEach(function (x) {
    var g = castLineGame(x), live = x.state === "in" && isLiveGame(x);
    tick.appendChild(el("span", { class: "u-cline" + (live ? " is-live" : "") }, [el("b", { text: g.as == null ? g.a + " at " + g.h : g.a + " " + g.as + "  " + g.h + " " + g.hs }), el("span", { text: gameStateLabel(x).replace(/ [A-Z]{2,4}$/, "") })]));
  });
}
function castLineTimer() { clearInterval(castState.lineTimer); castState.lineTimer = castState.on && !castState.paused ? setInterval(function () { castState.line++; castLine(); }, CAST_LINE_MS) : 0; }
function castNow() {
  var st = store.get(), M = st.model, set = focusSet(st.focus);
  return castSlides(M ? focusGames(M.games, set) : [], st.focus, castHasVideo() ? CAST_RAIL_N : CAST_PER_PAGE);
}
// Draws the page being shown. Pages come and go (a headline arrives, a week ends), so it is followed by its id.
function renderCast() {
  var host = byId("tvView"); if (!host || !store || store.get("view") !== "tv") return;
  var st = store.get(), M = st.model, slides = castNow(), at = -1;
  slides.forEach(function (s, k) { if (s.id === castState.id) at = k; });
  castState.i = at >= 0 ? at : Math.min(castState.i, slides.length - 1);
  var s = slides[castState.i], fresh = s.id !== castState.shown, off = liveScoresOff({ payload: st.payload, origin: st.origin });
  castState.id = castState.shown = s.id;
  var title = s.kind === "games" ? (M.week != null ? weekName(M.week) : "This week") + (s.pages > 1 ? " · " + s.page + " of " + s.pages : "") : s.conf + " playoff race";
  var body = byId("uCastBody"), note = byId("uCastNote");
  byId("uCastTitle").textContent = title + focusPhrase(s.kind === "race" ? null : st.focus);
  clearNode(body);
  try {
    if (s.kind === "games") body.appendChild(el("div", { class: "u-cgames" }, s.games.map(function (x) { return castGameCard(x, off); })));
    else body.appendChild(castRace(s.conf, st));
  } catch (e) { uReport("TV screen", e); body.appendChild(el("p", { class: "u-cempty", text: "This page could not be drawn." })); }
  body.classList.remove("is-in"); if (fresh) { void body.offsetWidth; body.classList.add("is-in"); }
  note.textContent = s.kind === "race" ? (st.sim ? "Our forecast, not a certainty: " + st.sim.n.toLocaleString() + " simulated seasons. Win chances: " + MODE_NAMES[st.sim.mode] + "." : "")
    : liveOffFoot(off, D.built);
  var dots = clearNode(byId("uCastDots"));
  slides.forEach(function (x, k) { dots.appendChild(el("i", { class: k === castState.i ? "is-on" : "" })); });
  castLine(); castStatus();
}
function castStatus() {
  var b = byId("uCastStatus"); if (!b) return;
  b.textContent = statusText(); b.setAttribute("data-state", overallFreshness(Date.now()).state);
  byId("uCastClock").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
function castStep(d) { var n = castNow(); castState.i = (castState.i + d + n.length) % n.length; castState.id = n[castState.i].id; renderCast(); castTimer(); }
function castTimer() { clearInterval(castState.timer); castState.timer = 0; if (castState.on && !castState.paused) castState.timer = setInterval(function () { castStep(1); }, CAST_SLIDE_MS); }
function castPause() { castState.paused = !castState.paused; byId("uCastPause").textContent = castState.paused ? "Turn pages" : "Hold page"; castTimer(); castLineTimer(); }
// The controls show while someone is using the screen, and hide after a few seconds so a TV shows only the page.
function castWake() {
  var host = byId("tvView"); host.classList.add("is-awake");
  clearTimeout(castState.idle); castState.idle = setTimeout(function () { host.classList.remove("is-awake"); }, CAST_IDLE_MS);
}
// Keeps a mirrored phone or laptop from dimming. Browsers without it, or on an insecure page, do what they always do.
function castLock() {
  try {
    if (!castState.on || castState.lock || document.hidden || !ROOT.navigator.wakeLock) return;
    ROOT.navigator.wakeLock.request("screen").then(function (l) {
      if (!castState.on) { l.release(); return; }
      castState.lock = l; l.addEventListener("release", function () { castState.lock = null; });
    }).catch(function () { /* refused, for example on low battery */ });
  } catch (e) { /* not available */ }
}
function castFull(on) {
  try {
    var d = document, e = d.documentElement, p = on ? (e.requestFullscreen || e.webkitRequestFullscreen).call(e) : d.fullscreenElement ? d.exitFullscreen() : null;
    if (p && p.catch) p.catch(function () { /* refused: the screen still fills the window */ });
  } catch (x) { /* not available (iPhone) */ }
}
// Called by applyView whenever the view changes.
function castView(on) {
  if (on === castState.on) return;
  castState.on = on;
  clearInterval(castState.clock);
  if (on) { castState.clock = setInterval(castStatus, 5000); castVideo(true); renderCast(); castWake(); castLock(); }
  else { castVideo(false); clearTimeout(castState.idle); if (castState.lock) castState.lock.release(); castFull(false); }
  castTimer(); castLineTimer();
}
function castExit() { store.set({ view: "universe" }); }
function castKey(e) {
  if (!castState.on || e.altKey || e.ctrlKey || e.metaKey) return;
  castWake();
  var onButton = e.target && e.target.tagName === "BUTTON";
  if (e.key === "ArrowRight") castStep(1);
  else if (e.key === "ArrowLeft") castStep(-1);
  else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "n") cvNext();
  else if (e.key === "m") cvSound(!castVid.sound);
  else if (e.key === "Escape") castExit();
  else if (e.key === "Enter" && !onButton && castVid.state === "play" && !castVid.sound) cvSound(true);   // OK on a remote
  else if ((e.key === " " || e.key === "Enter") && !onButton) castPause();
  else return;
  e.preventDefault();
}

// ---- the Cast dialog ----
function castApi() { return typeof ROOT.PresentationRequest === "function" && !!ROOT.navigator.presentation; }
function castFramed() { try { return ROOT.top !== ROOT.self; } catch (e) { return true; } }
function castSay(msg) { castState.msg = msg; renderCastDialog(); }
function castStart() {
  if (castState.busy || castState.conn) return;
  var req;
  try { req = new ROOT.PresentationRequest([castUrl(location, store.get("focus"))]); }
  catch (e) { castSay(castFramed() ? "This page is inside another site, which does not allow casting. Use one of the other ways below." : castError(e && e.name)); return; }
  castState.busy = true; castSay("Choose your TV in the browser's list.");
  req.start().then(function (c) {
    castState.busy = false; castState.conn = c;
    var ended = function () { if (castState.conn !== c) return; castState.conn = null; castSay("Casting has stopped."); };
    c.onterminate = ended; c.onclose = ended;
    castSay("");
  }).catch(function (e) { castState.busy = false; castSay(castError(e && e.name)); });
}
function castStop() { var c = castState.conn; if (!c) return; castState.conn = null; try { c.terminate(); } catch (e) { uReport("cast", e); } castSay("Casting has stopped."); }
function renderCastDialog() {
  var b = byId("uCast"); if (b) { b.textContent = castState.conn ? "Casting" : "Cast"; b.classList.toggle("is-on", !!castState.conn); }
  var m = byId("uCastBox"); if (!m || m.hidden) return;
  var box = m.querySelector(".u-mbox"), focus = store.get("focus"), nav = ROOT.navigator, way = castWay(nav.userAgent, castApi(), ROOT.isSecureContext !== false, nav.maxTouchPoints || 0);
  var typed = castTypedUrl(location, focus, castFramed()), own = typed.indexOf(location.origin + "/") === 0;
  var here = el("button", { type: "button", class: way === "send" ? "u-btn" : "u-ask", "data-fk": "cast-here", text: "Open the TV screen here", onclick: function () { closeCast(); castFull(true); store.set({ view: "tv" }); } });
  keepFocus(box, function () {
    clearNode(box);
    addKids(box, [el("div", { class: "u-mhead" }, [el("h2", { id: "u-cast-title", text: "Watch on your TV" }), el("button", { type: "button", class: "u-x", "data-fk": "cast-x", "aria-label": "Close", text: "\u00d7", onclick: closeCast })]),
      el("p", { text: "A sports news screen: official NFL and team videos one after another, with games, the playoff race, headlines and scores around them" + (focus ? ", led by news" + focusPhrase(focus) + " (your Focus)" : "") + "." })]);
    if (way === "send") addKids(box, [el("p", {}, [castState.conn ? el("button", { type: "button", class: "u-ask", "data-fk": "cast-go", text: "Stop casting", onclick: castStop })
      : el("button", { type: "button", class: "u-ask", "data-fk": "cast-go", disabled: castState.busy, text: "Send to Chromecast or Google TV", onclick: castStart })]),
      castState.conn ? el("p", { text: "On your TV now. Keep this tab open: closing it ends the cast." }) : null]);
    addKids(box, [el("p", { class: "u-note", role: "status", text: castState.msg }), el("h3", { text: way === "send" ? "Other ways" : "How to" }),
      el("ul", { class: "u-list" }, [
        way === "apple" ? el("li", { text: "Apple TV or an AirPlay TV: open the TV screen here, then Control Center, Screen Mirroring, and pick the TV. Turn the phone sideways." })
          : way === "android" ? el("li", { text: "Chromecast or Google TV: open the TV screen here, then Quick Settings, Cast (Smart View on Samsung), and pick the TV. Turn the phone sideways." })
          : el("li", { text: "Mirror this computer: open the TV screen here, then use Screen Mirroring (Mac), Windows key + K (Windows) or an HDMI cable." }),
        way === "other" ? el("li", { text: "Chromecast: open this page in Chrome on a computer to send it straight to the TV." }) : null,
        el("li", {}, ["The TV's own browser: go to ", el("a", { href: typed, target: "_blank", rel: "noopener", text: typed.replace(/^https?:\/\//, "") }), own ? "" : " (the public site; this copy cannot be opened from another device)", ". On the remote, OK turns the sound on and down plays the next video."])]),
      el("p", {}, [here])]);
  });
}
function openCast() { var m = byId("uCastBox"); castState.lastFocus = document.activeElement; m.hidden = false; renderCastDialog(); m.querySelector(".u-x").focus(); }
function closeCast() { var m = byId("uCastBox"); if (m.hidden) return; m.hidden = true; if (castState.lastFocus && castState.lastFocus.focus) castState.lastFocus.focus(); }

function buildCast() {
  var host = byId("tvView"), btn = function (id, text, fn) { return el("button", { type: "button", id: id, text: text, onclick: fn }); };
  addKids(host, [el("header", { class: "u-chead" }, [el("h1", { class: "u-cslab", text: "NFL Universe" }), el("p", { id: "uCastNow" }), el("span", { id: "uCastHint" }), el("span", { id: "uCastClock" })]),
    el("div", { class: "u-cmain" }, [el("div", { id: "uCastVideo" }),
      el("section", { class: "u-crail" }, [el("h2", { id: "uCastTitle" }), el("div", { id: "uCastBody" }), el("div", { id: "uCastDots", "aria-hidden": "true" }), el("p", { id: "uCastNote" }),
        el("p", { class: "u-cterms" }, [ytTerms()])])]),
    el("div", { id: "uCastNews" }),
    el("div", { class: "u-cbottom" }, [el("div", { id: "uCastTick" }), el("span", { class: "u-cstatus", id: "uCastStatus" })]),
    el("div", { class: "u-cctl", role: "group", "aria-label": "TV screen controls" }, [btn("uCastSound", "Sound on", function () { cvSound(!castVid.sound); }), btn("uCastSkip", "Next video", cvNext), btn("uCastPause", "Hold page", castPause), btn("uCastNext", "Next page", function () { castStep(1); }),
      document.fullscreenEnabled ? btn("uCastFull", "Full screen", function () { castFull(!document.fullscreenElement); }) : null, btn("uCastExit", "Exit", castExit)])]);
  ["mousemove", "touchstart", "focusin"].forEach(function (t) { host.addEventListener(t, castWake, { passive: true }); });
  document.addEventListener("keydown", castKey);
  document.addEventListener("visibilitychange", castLock);
  byId("uCast").addEventListener("click", openCast);
  var m = byId("uCastBox");
  m.addEventListener("click", function (e) { if (e.target === m) closeCast(); });
  document.addEventListener("keydown", function (e) { if (m.hidden) return; if (e.key === "Escape") closeCast(); else trapFocusIn(m, e); });
  // on the TV's side: taking the connection tells the sending page that the screen is up
  try { if (ROOT.navigator.presentation && ROOT.navigator.presentation.receiver) ROOT.navigator.presentation.receiver.connectionList.catch(function () { /* the cast still shows */ }); } catch (e) { /* not a cast */ }
}
