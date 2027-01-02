// One player's regular seasons from the saved statistics (data/stats, DEC-065), for his page (DEC-088). Found by his
// league id only, never by name. A season's file is parsed only when his id is in it, so one answer stays cheap.
"use strict";
const fs = require("fs"), path = require("path"), FOLDER = path.join(__dirname, "..", "data", "stats");
const TABLES = ["passing", "rushing", "receiving", "defense", "kicking", "punting", "returns", "snaps"], ID = /^\d\d-\d{7}$/;
const kept = new Map();   // id -> {stamp, text}: the last players asked for and the ids nobody has, dropped when a file changes
// One look at a time: the files are 10 MB together, and the free server has little memory.
let last1 = Promise.resolve(), waiting = 0;
function player(id, folder = FOLDER) {
  if (!ID.test(String(id))) return Promise.resolve(null);      // the only part that comes from outside; it is never part of a path
  if (waiting >= 60) return Promise.reject(Object.assign(new Error("busy"), { busy: true }));
  waiting++; const mine = last1.then(() => look(id, folder)); last1 = mine.catch(() => {}).then(() => { waiting--; }); return mine;
}
async function look(id, folder) {
  const files = (await fs.promises.readdir(folder)).filter((f) => /^(19|20)\d\d\.json$/.test(f)).sort(), last = files[files.length - 1]; if (!last) return null;
  const st = await fs.promises.stat(path.join(folder, last)), stamp = folder + "|" + last + "|" + st.mtimeMs + "|" + st.size, had = kept.get(id); if (had && had.stamp === stamp) return had.text;
  const seasons = []; let name = null, pos = null;
  for (const f of files) {
    const raw = await fs.promises.readFile(path.join(folder, f)); if (!raw.includes('"' + id + '"')) continue;      // bytes, not text: half the memory
    const s = JSON.parse(raw.toString("utf8")), p = s.players && s.players[id]; if (!p) continue;
    const tables = {}; for (const t of TABLES) { const T = s.tables[t], r = T && T.rows.find((x) => x[T.cols.indexOf("id")] === id); if (r) tables[t] = Object.fromEntries(T.cols.map((c, i) => [c, r[i]]).filter(([c, v]) => c !== "id" && v != null)); }
    if (!Object.keys(tables).length) continue;
    name = p[0]; pos = p[1]; seasons.push({ y: s.season, through: s.through, team: p[2], tables });
  }
  const text = seasons.length ? JSON.stringify({ v: 1, id, name, pos, seasons }) : null;
  if (kept.size > 300) kept.clear(); kept.set(id, { stamp, text });
  return text;
}
module.exports = { player };
