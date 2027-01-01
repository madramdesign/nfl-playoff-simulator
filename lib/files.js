// Writes a file whole or not at all (DEC-058): the text goes to a file beside it, which then takes its name. A crash or a
// full disk in the middle leaves the old file as it was. The leftover (*.tmp) is never committed (.gitignore).
"use strict";
const fs = require("fs");
function writeWhole(file, text) {
  const tmp = file + "." + process.pid + ".tmp";
  try { const fd = fs.openSync(tmp, "w"); try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, file); }
  catch (err) { try { fs.unlinkSync(tmp); } catch (_) {} throw err; }
}
module.exports = { writeWhole };
