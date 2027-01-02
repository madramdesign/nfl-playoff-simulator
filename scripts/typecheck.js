// The type check for the server's code (DEC-073): `npm run typecheck`. TypeScript reads the plain JavaScript in server.js,
// lib/ and mcp/ and reports calls with missing arguments, misspelled fields and wrong kinds of value. It changes no file, and
// nothing of it ships: npm fetches it for the check alone, at the version in package.json.
const { spawnSync } = require("child_process"), path = require("path"), root = path.join(__dirname, "..");
// `npm exec` puts the two packages in one folder of its own and that folder's .bin on the PATH; the Node types are beside it
const bin = String(process.env.PATH || "").split(path.delimiter).find((d) => /node_modules[\\/]\.bin$/.test(d) && require("fs").existsSync(path.join(d, "tsc")));
if (!bin) { console.error("TypeScript not found: run this as `npm run typecheck`"); process.exit(2); }
const r = spawnSync(process.execPath, [path.join(bin, "..", "typescript", "lib", "tsc.js"), "-p", root, "--typeRoots", path.join(bin, "..", "@types")], { cwd: root, stdio: "inherit" });
if (r.status === 0) console.log("ok: the type check found nothing");
process.exit(r.status === null ? 1 : r.status);
