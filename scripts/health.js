// The saved health report (DEC-057). scripts/build.py embeds it in the page as D.health.
//   npm run health              what needs attention, in words, from the saved files
//   node scripts/health.js --json   the report itself
"use strict";
const fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), { load } = require("../lib/health"), { attention } = require("../src/universe/05-attention.js");
if (require.main === module) {
  const r = load(root);
  if (process.argv.includes("--json")) process.stdout.write(JSON.stringify(r));
  else {
    const u = JSON.parse(fs.readFileSync(path.join(root, "data/fabric/latest.json"), "utf8")), now = Date.now(), l = attention({ sources: u.sources, base: (now - Date.parse(u.generatedAt)) / 1000, conflicts: u.conflicts, report: r, now });
    console.log(l.length ? l.length + " thing" + (l.length > 1 ? "s need" : " needs") + " attention" : "nothing needs attention"); for (const x of l) console.log("  " + (x.level === 1 ? "FAULT " : "look  ") + x.text + (x.why ? " (" + x.why + ")" : ""));
  }
}
