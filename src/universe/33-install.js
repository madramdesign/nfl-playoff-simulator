// The site as an app on a phone or computer, and the saved copy when offline (F39, DEC-089). Only where our own server
// answers: a copy of the page published elsewhere has no icons or sw.js, so nothing is asked for there.
// What to say about a page that came from the saved copy. Pure; "" for a page fresh from the server.
function savedNote(iso, now) {
  var t = Date.parse(iso || ""); if (isNaN(t)) return ""; var h = Math.max(0, Math.round(((now || Date.now()) - t) / 36e5));
  return "You are seeing the copy saved on this device " + (h < 1 ? "less than an hour ago" : h < 48 ? h + (h === 1 ? " hour ago" : " hours ago") : Math.round(h / 24) + " days ago") + ", because the site did not answer. Forecasts, news and injuries are as of then.";
}
NFLU.savedNote = savedNote;
var installAsk = null;
function buildSavedNote() {
  var n = savedNote(document.documentElement.getAttribute("data-saved")), top = byId("uTop"); if (!n || !top) return;
  top.parentNode.insertBefore(el("div", { class: "u-saved", role: "status" }, [el("span", { text: n }), " ", el("button", { type: "button", class: "u-linkb", text: "Try again", onclick: function () { location.reload(); } })]), top.nextSibling);
}
// The site answers after all (it was starting up): what is current on this page then, and what is not.
NFLU.savedLive = "The site is answering again, so news and injuries are current. The forecast here is still from the copy saved on this device.";
function savedAnswered() { var s = document.querySelector(".u-saved span"), b = document.querySelector(".u-saved button"); if (s && s.textContent !== NFLU.savedLive) { s.textContent = NFLU.savedLive; b.textContent = "Load the new one"; } }
// Called after every good answer from /api/universe; asks once.
function offerInstall() {
  if (HAS_DOM) savedAnswered();
  if (offerInstall.done || !HAS_DOM || !("serviceWorker" in navigator) || !ROOT.isSecureContext) return; offerInstall.done = true;
  [["manifest", "app.webmanifest"], ["apple-touch-icon", "icons/180.png"], ["icon", "icons/192.png"]].forEach(function (x) { var l = document.createElement("link"); l.rel = x[0]; l.href = x[1]; document.head.appendChild(l); });
  navigator.serviceWorker.register("sw.js").then(function () { return navigator.serviceWorker.ready; }).then(function (r) { r.active.postMessage("save"); }).catch(function () { /* the site works the same without it */ });
}
if (HAS_DOM && ROOT.addEventListener) {
  ROOT.addEventListener("beforeinstallprompt", function (e) { installAsk = e; var b = byId("uInstall"); if (b) b.hidden = false; });
  ROOT.addEventListener("appinstalled", function () { installAsk = null; var b = byId("uInstall"); if (b) b.hidden = true; });
}
function installButton() { return el("button", { type: "button", class: "u-btn", id: "uInstall", hidden: installAsk ? null : "", text: "Install as an app", onclick: function () { if (installAsk) { installAsk.prompt(); installAsk = null; byId("uInstall").hidden = true; } } }); }
