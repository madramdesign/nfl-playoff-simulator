// One finished game as scripts/games.py saved it (DEC-077), as text ready to send; null when there is no such file.
"use strict";
const fs = require("fs"), path = require("path");
const FOLDER = path.join(__dirname, "..", "data", "games");
/** @param {string} id @param {string} [folder] @returns {Promise<string | null>} */
async function pastGame(id, folder = FOLDER) {
  const m = /^((?:19|20)\d\d)_\d\d_[A-Z]{2,3}_[A-Z]{2,3}$/.exec(String(id)); if (!m) return null;      // the only part of a path that comes from outside
  return fs.promises.readFile(path.join(folder, m[1], id + ".json"), "utf8").catch((e) => { if (e.code === "ENOENT") return null; throw e; });
}
module.exports = { pastGame };
