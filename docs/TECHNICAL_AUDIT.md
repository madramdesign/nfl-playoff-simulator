# Technical Audit (NU-020)

Dec. 31, 2026, on `main` at `cb355d1`. Research only: nothing in the code, data or settings was changed. This audit was made from the code, the data files, the git history, the workflow run records and the hosted site; documents were used only to find things to check. The first audit of the repository is [NFL_UNIVERSE_AUDIT.md](NFL_UNIVERSE_AUDIT.md) (Nov. 21); this one does not repeat its history.

The data layer has its own report: [DATA_FOUNDATION_AUDIT.md](DATA_FOUNDATION_AUDIT.md). What to do about the findings: [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md).

## 1. Verdict

The application is sound and worth extending. The simulator, the command center, the source layer and the tests all work, there are no third-party packages to maintain, and the page is honest about stale data. The weak part is what happens to data after it is fetched: values are not checked for plausibility, history is mostly overwritten, and failed jobs do not reliably tell anyone. None of that calls for a rewrite or a new stack.

## 2. How it was checked

| Check | Result |
|---|---|
| `npm test` | Passed. Includes 116 fabric tests, 635 command-center checks, 147 layout checks, 67 calibration, 18 starting-quarterback, 18 FantasyPros |
| `node test/mcp.test.js` (run separately) | 5 passed |
| Local server and page in Chromium | Page ready in 1.6 s. The only page errors were images blocked by this machine's network |
| Hosted site, `/api/health` | Answers, with the security headers. Open-Meteo is down there (HTTP 429); the National Weather Service backup covers 15 games |
| Fault injection: broken inputs given to the adapters and to the publish check, in memory | See DATA_FOUNDATION_AUDIT §4 |
| Git history: 109 versions of the data snapshot, 145 of the page | See DATA_FOUNDATION_AUDIT §5 |
| GitHub Actions run records | §5 below |

Not checked: Safari and Firefox, a live game window, load under many visitors, the claude.ai copy of the page, and settings only the owner can see (Render, repository secrets).

## 3. What exists

| Layer | What it is | State |
|---|---|---|
| Front end | One static page (about 1.7 MB) from `src/template.html` and `src/universe/*` (plain JavaScript, no framework or bundler) | Works |
| Simulator engine | Pure functions inside the template; seeded; Web Worker | Works |
| Server | Node's own `http`, `server.js`, 220 lines; `/api/universe`, `/api/health`, `/api/game`, `/api/team`, `/api/pool`, `/api/live` | Works; memory problem (§4) |
| Data fabric | `lib/fabric/`: adapters, timeouts, retries, circuit breaker, last-good cache, scopes, carry-forward | Works; no plausibility checks |
| Build | `scripts/build.py`, Python standard library | Works; downloads several files a second time, on its own |
| Storage | JSON files committed to git. No database, Redis, Prisma or Supabase | Works; keeps mostly current state |
| Schedules | Five GitHub Actions workflows and a daily claude.ai refresh | Works; late and under-alerted |
| Hosting | Render free plan, 512 MB, disk wiped on restart | Works; near its limit |
| MCP server | `mcp/`, read-only, over standard input and output | Works |
| Sign-in | None; there are no user accounts | Not needed today |
| AI features | None in the app. DEC-009 keeps a language model out until the owner chooses one | Planned |
| Project agents | 12 definitions in `.claude/agents/` used for development, not by the app | Works |

## 4. Status of each part

**Works properly**
- Season and playoff simulation, tiebreakers through net points, win-chance modes, backtests and the forecast report.
- The command center: map, feed, injuries, weather, line movement, free agents, media, time machine (when its archive is present), watchlist.
- Source isolation: one source failing does not take down the others.
- Scope control: tests confirm local-only sources stay out of committed files.
- Browser and server security basics (§6).

**Partly implemented**
- Provenance: sources and times are on events and games, but not on most values (DATA_FOUNDATION_AUDIT §3).
- Conflict handling: shown for injuries only on the owner's computer, and for depth charts on the free agents page.
- Forecast accuracy: `scripts/calibration.py` works, but is not on the page and its main score covers the sportsbook line.
- Live scores on the hosted site (F57): built, switched off until a paid plan is taken.
- Player identity: nflverse ids are used in places; there is no single player table (F15).
- Event record: useful, but repeat injury designations are never recorded (DATA_FOUNDATION_AUDIT §5).

**Planned, not built**
- F02, F03, F05 to F16 and others in [FEATURE_BACKLOG.md](FEATURE_BACKLOG.md). The observation and conflict tables in `research/nfl-data-universe/NFL_DATA_ARCHITECTURE.md` §4 and §5 are designs only.

**Broken or failing today** (as found; T1 to T5 are worked on in Phase 0, see DEC-044 to DEC-048)

| # | Finding | Evidence |
|---|---|---|
| T1 | The time machine is empty in the current page | The Dec. 31 17:32 UTC rebuild logged "event archive failed the build check, not embedded"; `D.eventArchive` is null. `scripts/event-archive.js` limits the archive to 200,000 bytes counted as UTF-8 (199,706); `scripts/build.py` counts it with escaped characters (200,137) and rejects it. It will come and go with the news |
| T2 | The hosted server needs more memory than it has | Warm-up peaked at 766 MB here against Render's 512 MB. Branch `claude/fix-memory-restarts` (2 commits, not merged) reads the large files as streams; its author measured 738 MB falling to 183 MB and traced three restarts to this. That figure was not re-measured here |
| T3 | Failed jobs do not raise an alarm | In `refresh-backup.yml` the reporting steps are skipped when an earlier step fails. The rebuild failed 18 times from Dec. 16 to 21 and the backup 13 of 36 times, with no new issue opened |
| T4 | An older page could replace a newer one | Nothing checks that a new page is newer. **Corrected Dec. 31:** this row first said it had happened on Nov. 25. It had not: commits `0cdd116` and `240fca4` were on a side branch cut from a Nov. 23 copy, and `main` never showed their page. None of the 136 page versions on `main` steps backwards |
| T5 | No tests run on a push or pull request (`npm test` itself does include the MCP test) | No workflow has those triggers, and `main` is not protected |

**Duplicated**
- Two download paths for schedule, injuries and team statistics: the fabric, and `build.py` on its own. They can disagree within one page.
- Two ESPN scoreboard readers: `server.js` (`/api/live`) and `lib/fabric/adapters/espn.js`.
- Two unmerged branches fix the same memory problem: `claude/fix-memory-restarts` and `claude/kind-bohr-75erpe`.
- Rating code in `build.py` and `evaluate.py` (F32).
- Two roadmaps, `ROADMAP.md` and `FEATURE_ROADMAP.md`. The newer one is the one to follow.

**Out of date**
- "Every three hours" in the documents: the measured rate is about 2.5 runs a day (§5).
- The header of `lib/fabric/score.js` points to `NEWS_ARCHITECTURE.md` and `INJURY_ENGINE.md`; neither file exists.
- `package.json` allows Node 18, which is out of support. The workflows use Node 22, supported until April 30, 2027.
- `actions/checkout@v4` and `actions/setup-node@v4` declare Node 20, which GitHub has reported removing from its machines. Runs still succeed.
- `DATA_MODEL.md` says player ids for Sleeper and nflverse are "not mapped yet"; the roster crosswalk now does this.

**More complicated than it needs to be**
- The constitution asks for eight living documents, and `CURRENT_STATE.md` repeats what `CHANGELOG.md` and `DECISIONS.md` say. Not urgent.
- Three jobs can publish the page (daily refresh, rebuild, backup), each with its own rules. One shared publish step would be simpler and is where the missing guards belong.

**Reusable as they are**
`lib/fabric/source.js`, `lib/contract.js`, `lib/fabric/carry.js`, `shared/teams.json`, `scripts/calibration.py`, the backtest scripts, `mcp/tools.js`, the System Health panel and the source registry.

## 5. Schedules, measured from run records

| Job | Documented | Measured | Failures |
|---|---|---|---|
| Data fetch | Every 3 h (8 a day) | 2.47 a day; middle gap 8.8 h; one in ten above 16.5 h; longest 25.9 h | 0 of 104 |
| Page rebuild | Every 3 h | 2.65 a day; middle gap 8.3 h; longest 19.7 h | 18 in a row, Dec. 16 to 21 |
| Backup refresh | Daily | Daily | 13 of 36 |
| FantasyPros | Daily | Daily | 4 of 55 |
| Source check | Daily | Daily | 0 of 37 |

GitHub starts scheduled jobs when it has room and may drop them. The cause of the December rebuild failures was a test that depended on that day's lines; it was fixed in [pull request 14](https://github.com/madramdesign/nfl-playoff-simulator/pull/14). The cost was permanent: no daily forecast was saved for Nov. 28, Nov. 29, Dec. 4 or Dec. 16 to 20.

## 6. Security

**In good order:** a strict content policy with script hashes; path checks; a host allow-list; a rate limit; keys sent in headers and removed from error text; outside text inserted as text, never as HTML; a read-only MCP server. A search of the git history found no secrets.

**To fix**

| Finding | Risk | Fix |
|---|---|---|
| Workflow actions use movable tags; four workflows can write to the repository | A compromised action could change the site | Upgrade, then pin or lock them; give each job only the rights it needs |
| `main` is unprotected | A bad or forced push removes the only copy of the history | Block forced pushes and deletion |
| `fetchWithRetry` has no limit on answer size | A broken or hostile source can exhaust memory | A size limit per source |
| `Retry-After` is ignored: a 429 asking for an hour was retried at once (tested) | A provider may block the site | Hold the source for the stated time |
| Files are written in place, not written aside and renamed | A crash can leave a half-written file. A damaged cache is ignored safely (tested) | Write, then rename |
| Git is the only backup | One account problem loses everything | A dated archive outside the working tree |
| No licence file in a public repository | Others have no stated rights; contributors neither | Owner's choice |

## 7. Performance

- The page is about 1.7 MB, 1.05 MB of it data; `/api/universe` is about 361 KB. Fine for desktop, heavy for phones on slow links.
- Render sleeps after 15 idle minutes; waking takes about a minute.
- The memory peak (T2) is the only performance problem that affects reliability.
