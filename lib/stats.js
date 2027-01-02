// The saved statistics of one season (data/stats, written by scripts/stats.py; DEC-065), as text ready to send: the files
// are large and already JSON, so they are not parsed here. null when there is no such season.
"use strict";
const fs = require("fs"), path = require("path");
const FOLDER = path.join(__dirname, "..", "data", "stats");
async function season(y, folder = FOLDER) {
  if (!/^(19|20)\d\d$/.test(String(y))) return null;      // the only part of a path that comes from outside
  const read = (f) => fs.promises.readFile(path.join(folder, f), "utf8").catch((e) => { if (e.code === "ENOENT") return null; throw e; });
  const [stats, charting] = await Promise.all([read(y + ".json"), read(path.join("charting", y + ".json"))]);
  return stats && '{"v":1,"stats":' + stats.trim() + ',"charting":' + (charting ? charting.trim() : "null") + "}";
}
module.exports = { season };
