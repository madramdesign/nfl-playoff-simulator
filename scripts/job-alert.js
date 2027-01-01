// Tells the owner when a scheduled job fails, and says so when it works again (DEC-047). Runs as its own small job after
// each workflow's main job (`needs`, `if: always()`), so a failure, a time-out or a broken checkout there cannot skip it.
// One open issue per fault: a repeat adds a comment only when it says something new or a day has passed; a success
// closes it. Reads the environment only: JOB_KEY, JOB_NAME, JOB_RESULT, RUN_URL, GH_TOKEN, GITHUB_REPOSITORY; optional
//   GUARD_RAN, GUARD_CHECKED   the guard step's outcome ("skipped" when it was not due) and its own "true" once it finished
//   GUARD_STOPS, GUARD_REPORT  the publish guard's outputs (scripts/publish-guard.js)
//   DEGRADED, SUMMARY          refresh-status.js's outputs (the backup refresh)
//   LATE, LATE_REPORT          run-watch.js's outputs
//   HC_PING_KEY                a Healthchecks.io ping key: every result is also reported there, so a job that never
//                              starts is noticed from outside GitHub. Without it nothing is sent.
"use strict";
const crypto = require("crypto");
const DAY = 86400000, FOOT = "\n\n_Written by this repository's own workflow (`scripts/job-alert.js`)._";
const LABELS = { "job-failure": "A scheduled job failed or did not run", "data-refresh": "Daily data refresh problems", "publish-guard": "Data or a page that looked wrong when it was published" };

// Pure: what to do about each fault this run knows about. close: the comment to close with, or null to leave alone.
function plan(env) {
  const key = env.JOB_KEY, name = env.JOB_NAME || key, res = env.JOB_RESULT, run = env.RUN_URL ? " [This run](" + env.RUN_URL + ")." : "", out = [];
  if (res === "failure" || res === "cancelled") out.push({ label: "job-failure", fault: key, title: "Scheduled job failing: " + name,
    raise: "**" + name + "** " + (res === "failure" ? "failed." : "was stopped before it finished (it ran out of time, or someone cancelled it).") + run + " What was published before stays as it was. This issue closes by itself after the next run that works.", id: res });
  else if (res === "success") out.push({ label: "job-failure", fault: key, close: "**" + name + "** worked again." + run });
  if (Number(env.GUARD_STOPS) > 0) out.push({ label: "publish-guard", fault: null, title: "Something published looked wrong", raise: String(env.GUARD_REPORT || "") + "\n\nFound by **" + name + "**." + run, id: String(env.GUARD_REPORT) });
  // a guard that crashes finds nothing, which must not pass for a clean week
  if (env.GUARD_RAN === "success" && env.GUARD_CHECKED !== "true") out.push({ label: "job-failure", fault: "guard", title: "The publish guard is not working", raise: "The publish guard ran in **" + name + "** but did not finish, so nothing was checked." + run, id: "guard" });
  else if (env.GUARD_CHECKED === "true") out.push({ label: "job-failure", fault: "guard", close: "The publish guard finished its check again." });
  if (env.DEGRADED === "true") out.push({ label: "data-refresh", fault: null, title: "Daily data refresh degraded", raise: String(env.SUMMARY || ""), id: String(env.SUMMARY) });
  else if (env.DEGRADED === "false" && res === "success") out.push({ label: "data-refresh", fault: null, close: "Today's refresh had no such problem. " + String(env.SUMMARY || "") });
  if (env.LATE === "true") out.push({ label: "job-failure", fault: "late", title: "A scheduled job has not run", raise: String(env.LATE_REPORT || ""), id: String(env.LATE_REPORT).replace(/\d+(\.\d+)? hours/g, "") });
  else if (env.LATE === "false" && res === "success") out.push({ label: "job-failure", fault: "late", close: "Every scheduled job has run recently again." });
  return out;
}
const hash = (x) => crypto.createHash("sha256").update(String(x)).digest("hex").slice(0, 12);

async function alert(env, { fetchImpl = fetch, now = Date.now(), log = console.log } = {}) {
  const repo = env.GITHUB_REPOSITORY;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || "")) throw new Error("GITHUB_REPOSITORY is not set");
  const api = async (method, where, body) => {
    const r = await fetchImpl("https://api.github.com/repos/" + repo + where, { method, headers: { authorization: "Bearer " + env.GH_TOKEN, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "nfl-universe" },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { const e = new Error("GitHub answered " + r.status + " to " + method + " " + where); e.status = r.status; throw e; }
    return r.json();
  };
  const done = [];
  for (const p of plan(env)) {
    const mark = p.fault ? "<!-- fault:" + p.fault + " -->" : null;
    const open = (await api("GET", "/issues?state=open&per_page=100&labels=" + p.label)).filter((i) => !i.pull_request && (!mark || String(i.body).includes(mark)));
    if (p.close) {
      for (const i of open) { await api("POST", "/issues/" + i.number + "/comments", { body: p.close + FOOT }); await api("PATCH", "/issues/" + i.number, { state: "closed", state_reason: "completed" }); done.push("closed " + i.number); }
      continue;
    }
    const seen = "<!-- seen:" + hash(p.id) + " -->", body = p.raise + FOOT + "\n\n" + (mark ? mark + "\n" : "") + seen;
    if (!open.length) {
      try { await api("POST", "/labels", { name: p.label, color: "B60205", description: LABELS[p.label] }); } catch (e) { if (e.status !== 422) throw e; }   // 422: it exists
      done.push("opened " + (await api("POST", "/issues", { title: p.title, labels: [p.label], body })).number); continue;
    }
    const i = open[0], quiet = now - Date.parse(i.updated_at) < DAY;
    const known = String(i.body).includes(seen) || (quiet && (await api("GET", "/issues/" + i.number + "/comments?per_page=100")).some((c) => String(c.body).includes(seen)));
    if (known && quiet) { done.push("already told in " + i.number); continue; }
    await api("POST", "/issues/" + i.number + "/comments", { body }); done.push("added to " + i.number);
  }
  if (env.HC_PING_KEY) {
    const ok = env.JOB_RESULT === "success";
    try {
      const r = await fetchImpl("https://hc-ping.com/" + encodeURIComponent(env.HC_PING_KEY) + "/" + encodeURIComponent(env.JOB_KEY) + (ok ? "" : "/fail") + "?create=1", { method: "POST", signal: AbortSignal.timeout(10000) });
      done.push("Healthchecks answered " + r.status);
    } catch (_) { done.push("Healthchecks could not be reached"); }   // the error is not printed: its text could hold the key
  }
  log("job alert: " + (done.join("; ") || "nothing to tell"));
  return done;
}

module.exports = { plan, alert };
if (require.main === module) alert(process.env).catch((e) => { console.error("::error::job alert failed: " + e.message); process.exit(1); });
