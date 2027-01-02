// The saved copy of the page (F39, DEC-089): the last page this device loaded, shown when the network or the server does
// not answer. Only the page itself is saved. Nothing under /api/ is ever touched, so no old score, line or status can be
// passed off as a fresh answer. The saved copy carries the time it was saved, and the page says so (33-install.js).
// To switch it off for everyone: publish a sw.js whose install handler deletes CACHE and calls registration.unregister().
"use strict";
const CACHE = "nflu-page-1", KEY = "/", WAIT_MS = 8000;
self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("nflu-page-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
const isPage = (html) => /<html lang="en">/.test(html.slice(0, 200)) && html.includes('id="uBody"') && html.trimEnd().endsWith("</html>");   // whole, and ours: never a host's "starting up" page
async function keep(res) {
  const html = await res.text(); if (!isPage(html)) return;
  await (await caches.open(CACHE)).put(KEY, new Response(html.replace("<html ", '<html data-saved="' + new Date().toISOString() + '" '), { headers: res.headers }));
}
async function page(event) {
  const saved = () => caches.open(CACHE).then((c) => c.match(KEY));
  const net = fetch(event.request).then((res) => {
    if (res.ok && !res.redirected) event.waitUntil(keep(res.clone()).catch(() => {}));
    return res;
  });
  event.waitUntil(net.catch(() => {}));
  const late = new Promise((go) => setTimeout(go, WAIT_MS, null));
  try { const res = await Promise.race([net, late]); if (res && res.status < 500) return res; } catch (e) { /* no network */ }
  return (await saved()) || net;
}
// From the page, once it runs: on a first visit the page came before this helper did, so nothing is saved yet.
self.addEventListener("message", (e) => { if (e.data === "save") e.waitUntil(caches.open(CACHE).then((c) => c.match(KEY)).then((had) => had || fetch("/", { cache: "force-cache" }).then((res) => res.ok && !res.redirected && keep(res))).catch(() => {})); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.mode === "navigate" && e.request.method === "GET" && u.origin === self.location.origin && (u.pathname === "/" || u.pathname === "/index.html")) e.respondWith(page(e));
});
