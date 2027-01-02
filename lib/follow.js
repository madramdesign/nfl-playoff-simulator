// Calendars, news feeds and saved digests for the server (F09, F40; DEC-078, DEC-079). The words come from
// src/universe/27-digest.js and the data from the page on disk, so they say what the page says.
"use strict";
const fs = require("fs"), path = require("path");
const { calendarOf, atomOf } = require("../src/universe/27-digest.js");
const ROOT = path.join(__dirname, ".."), PAGE = path.join(ROOT, "public", "index.html"), DIGESTS = path.join(ROOT, "data", "digest"), DAY = /^\d{4}-\d\d-\d\d$/;
/** The page's engine, by the script block every other tool reads. @param {string} html @returns {any} */
function loadPage(html) {
  const m = html.match(/<script id="engine">([\s\S]*?)<\/script>/); if (!m) throw new Error("no engine in the page");
  return new Function(m[1] + ";return {D,TM,GAMES,FIELD,simulate,certain,changeWatch,explainChange,blendProb,matchProb,postWinner}")();
}
/** @type {{mtime: number, E: any} | null} */
let page = null;
async function engine(file = PAGE) {      // only the parts the writers read are kept, so the whole page's data is not held twice
  const t = (await fs.promises.stat(file)).mtimeMs; if (page && page.mtime === t) return page.E;
  const x = loadPage(await fs.promises.readFile(file, "utf8")), d = x.D, E = { TM: x.TM, D: { built: d.built, sched: d.sched, played: d.played, post: d.post, news: d.news, moves: d.moves } };
  page = { mtime: t, E }; return E;
}
/** @returns {Promise<string[]>} */
async function days(folder = DIGESTS) { return (await fs.promises.readdir(folder).catch(() => /** @type {string[]} */ ([]))).filter((f) => f.endsWith(".json") && DAY.test(f.slice(0, -5))).map((f) => f.slice(0, -5)).sort().reverse(); }
async function readDay(day, folder = DIGESTS) { try { return JSON.parse(await fs.promises.readFile(path.join(folder, day + ".json"), "utf8")); } catch (_) { return null; } }
/** One saved digest with the list of days there are. @param {string} day a date or "latest" */
async function digest(day, folder = DIGESTS) {
  const all = await days(folder), want = day === "latest" ? all[0] : day; if (!want || !DAY.test(want) || !all.includes(want)) return null;
  const d = await readDay(want, folder); return d && { v: 1, days: all.slice(0, 60), digest: d };
}
/** @param {string} team @param {string} origin */
async function calendar(team, origin) { return calendarOf(await engine(), team, origin); }
/** @param {string | null} team @param {string} origin */
async function feed(team, origin) {
  const ds = (await Promise.all((await days()).slice(0, 14).map((d) => readDay(d)))).filter((d) => d && d.v === 1 && d.teams);
  return atomOf(await engine(), ds, team, origin);
}
module.exports = { loadPage, calendar, feed, digest, days };
