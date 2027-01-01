// The main video of the TV screen (F63, DEC-052): official NFL and team videos in YouTube's own player, one after another
// without end. It uses NFL TV's pure rules (16-tv.js) with a player of its own, because the panel is not drawn on this
// screen and only one player on a page may start by itself; the panel's stops while the TV screen is open. Nothing is
// ever drawn over the player (YouTube's Required Minimum Functionality): headlines and controls sit beside and below it.
var CV_MAX = 40, CV_TICK_MS = 2000, CV_MUTE_MS = 6000, CV_STUCK_MS = 16000, CV_RETRY_MS = 5 * 60e3;
var castVid = { on: false, state: "idle", player: null, ready: false, id: null, played: dict(), sound: false, stuck: 0, tick: 0, retry: 0, seq: 0 };

// Pure: what to play, in order. Shows, highlights and previews take turns with press sessions; in each, a team in focus
// comes first, then the videos already checked as embeddable (the reel), then the newest. Shorts are upright, so they are
// left out. A video nobody has checked is worth trying: the player says at once when its owner refuses it.
function castQueue(media, set, now) {
  var reel = dict(), out = [];
  ((media && media.reel) || []).forEach(function (v, i) { reel[v.videoId] = i + 1; });
  var inSet = function (v) { return !!set && v.teams.some(function (t) { return set[t]; }); };
  var all = ((media && media.videos) || []).filter(function (v) { return v.kind !== "short" && v.embed && TV_ID_RE.test(v.videoId) && (reel[v.videoId] || (v.ts <= now + FUTURE_SKEW_MS && now - v.ts <= RANGE_MS["7d"])); });
  all.sort(function (a, b) {
    var ra = reel[a.videoId] || 99, rb = reel[b.videoId] || 99;
    return (inSet(b) ? 1 : 0) - (inSet(a) ? 1 : 0) || ra - rb || b.ts - a.ts;
  });
  var press = all.filter(function (v) { return v.kind === "press"; }), shows = all.filter(function (v) { return v.kind !== "press"; });
  for (var i = 0; i < Math.max(press.length, shows.length); i++) { if (shows[i]) out.push(shows[i]); if (press[i]) out.push(press[i]); }
  return out.slice(0, CV_MAX);
}
// Pure: the next video: the first that has not played and is not known to be refused; once all have, round again.
function castPick(queue, played, bad, current) {
  var ok = queue.filter(function (v) { return !bad[v.videoId]; }), fresh = ok.filter(function (v) { return !played[v.videoId] && v.videoId !== current; });
  if (fresh.length) return { v: fresh[0], round: false };
  var again = ok.filter(function (v) { return v.videoId !== current; })[0] || ok[0] || null;
  return { v: again, round: !!again };
}
// Pure: what to do about a player that is not playing. state: YouTube's (-1 not started, 0 ended, 1 playing, 2 paused,
// 3 loading, 5 ready); ms: for how long. A browser that refuses sound without a click leaves the video unstarted: it is
// muted first, and skipped only if it still will not start (a scheduled stream, for one). A pause is the viewer's.
function castUnstick(state, ms, sound) {
  if (state === 1 || state === 2) return "ok";
  if (sound && state !== 3 && ms >= CV_MUTE_MS) return "mute";
  return ms >= CV_STUCK_MS ? "skip" : "wait";
}
Object.assign(NFLU, { castQueue: castQueue, castPick: castPick, castUnstick: castUnstick });

function cvQueue() { return castQueue(mediaRefs(), focusSet(store.get("focus")), Date.now()); }
// A cast is a page of its own that nobody can click, and browsers let it play with sound; so does a click on this page.
function cvReceiver() { try { return !!(ROOT.navigator.presentation && ROOT.navigator.presentation.receiver); } catch (e) { return false; } }
function cvMaySound() { try { return cvReceiver() || !!(ROOT.navigator.userActivation && ROOT.navigator.userActivation.hasBeenActive); } catch (e) { return false; } }
function cvSet(state) {
  if (castVid.state !== state) { castVid.state = state; byId("tvView").classList.toggle("has-video", state !== "none"); renderCast(); }
  cvCaption();
}
function cvCaption() {
  var box = byId("uCastNow"), v = castVid.id ? mediaRefs().videos.filter(function (x) { return x.videoId === castVid.id; })[0] : null;
  clearNode(box);
  if (castVid.state !== "none") addKids(box, [el("b", { text: v ? v.channel || "YouTube" : "Video" }), " " + (v ? v.title : "Loading…")]);
  byId("uCastHint").textContent = castVid.state === "play" && !castVid.sound ? "Press OK or M for sound" : "";
  byId("uCastSound").textContent = castVid.sound ? "Mute" : "Sound on";
  byId("uCastSound").hidden = byId("uCastSkip").hidden = castVid.state === "none";
}
// Starts or stops with the TV screen.
function castVideo(on) {
  if (on === castVid.on) return;
  castVid.on = on;
  if (!on) { castVid.seq++; cvDestroy(); clearTimeout(castVid.retry); castVid.id = null; castVid.state = "idle"; return; }
  castVid.sound = cvMaySound();
  cvStart();
}
function cvDestroy() {
  clearInterval(castVid.tick); castVid.tick = 0;
  var p = castVid.player; castVid.player = null; castVid.ready = false;
  if (p && p.destroy) { try { p.destroy(); } catch (e) { /* already gone */ } }
  clearNode(byId("uCastVideo"));
}
// No video can play here now: the pages take the whole screen, and the videos are tried again later.
function cvNone() {
  cvDestroy(); castVid.id = null; cvSet("none");
  clearTimeout(castVid.retry);
  castVid.retry = setTimeout(function () { castVid.played = dict(); tvState.failed = dict(); if (tvApi.state === "failed") tvApi.state = "idle"; if (castVid.on) cvStart(); }, CV_RETRY_MS);
}
function cvStart() {
  if (!castVid.on || castVid.player || castVid.state === "load") return;
  var pick = mediaBlocked() ? null : castPick(cvQueue(), castVid.played, tvBad(), null);
  if (!pick || !pick.v) { cvNone(); return; }
  clearTimeout(castVid.retry);
  var seq = ++castVid.seq;
  cvSet("load");
  tvLoadApi(function (ok) {
    if (!castVid.on || seq !== castVid.seq) return;
    if (!ok) { cvNone(); return; }
    var slot = el("div", {}); clearNode(byId("uCastVideo")).appendChild(slot);
    castVid.id = pick.v.videoId; castVid.played[castVid.id] = 1; castVid.stuck = 0;
    castVid.player = new ROOT.YT.Player(slot, { host: TV_HOST, width: "100%", height: "100%", videoId: castVid.id, playerVars: tvVars(castVid.sound, !document.hidden || cvReceiver()),
      events: {
        onReady: function (e) { castVid.ready = true; try { e.target.getIframe().title = "Official NFL and team videos (YouTube player)"; } catch (x) { /* cosmetic */ } },
        onStateChange: function (e) { if (e && e.data === 0) cvNext(); },
        onError: function (e) { cvFail(e && e.data); } } });
    castVid.tick = setInterval(cvTick, CV_TICK_MS);
    cvSet("play");
  });
}
function cvNext() {
  if (!castVid.player) return;
  var pick = castPick(cvQueue(), castVid.played, tvBad(), castVid.id);
  if (!pick.v) { cvNone(); return; }
  if (pick.round) castVid.played = dict();
  castVid.id = pick.v.videoId; castVid.played[castVid.id] = 1; castVid.stuck = 0;
  try { castVid.player.loadVideoById(castVid.id); } catch (e) { uReport("TV screen video", e); }
  cvCaption();
}
// Refused or broken: not tried again on this visit, or in this browser at all when its owner does not allow it.
function cvFail(code) {
  var id = castVid.id; if (!id || !castVid.player) return;
  tvState.failed[id] = 1;
  if (tvLasting(code)) lsSet({ tvBad: tvRemember(lsGet().tvBad, [id]) });
  cvNext();
}
function cvTick() {
  var p = castVid.player; if (!p || !castVid.ready || (document.hidden && !cvReceiver())) return;
  var st; try { st = p.getPlayerState(); } catch (e) { return; }
  castVid.stuck = st === 1 || st === 2 ? 0 : castVid.stuck + CV_TICK_MS;
  var act = castUnstick(st, castVid.stuck, castVid.sound);
  if (act === "skip") cvFail(null);
  else if (act === "mute") cvSound(false);
  else if (act === "wait" && (st === -1 || st === 5)) { try { p.playVideo(); } catch (e) { /* next look */ } }   // held back while the page was hidden
}
function cvSound(on) {
  castVid.sound = on;
  var p = castVid.player;
  try { if (p && castVid.ready) { if (on) p.unMute(); else p.mute(); p.playVideo(); } } catch (e) { uReport("TV screen video", e); }
  // a browser that does not accept the click pauses the video instead: go back to playing it muted
  if (on) setTimeout(function () { try { if (castVid.player === p && castVid.sound && p.getPlayerState() === 2) cvSound(false); } catch (e) { /* gone */ } }, 1200);
  cvCaption();
}
// New data arrived: a screen without a video looks again. One that is playing carries on; the next pick uses the new list.
function castVideoData() { if (castVid.on && castVid.state === "none" && !mediaBlocked() && tvApi.state !== "failed" && castPick(cvQueue(), castVid.played, tvBad(), null).v) cvStart(); else if (castVid.on && castVid.state !== "none" && mediaBlocked()) cvNone(); }
