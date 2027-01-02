# NFL Universe — Project Constitution

## Mission
Build NFL Universe as an intelligence command center by extending this repository's working NFL playoff simulator rather than replacing it. The product combines reliable NFL data, live game intelligence, news, rosters, injuries, analytics, forecasting, simulations, media analysis, and an AI assistant in a World Monitor-inspired interface.

This repository reads only Sleeper's public trending adds and drops (`sleeper-trending`, shown live and never saved: DEC-053); it has no league access (see `docs/NFL_UNIVERSE_AUDIT.md`). Further Sleeper work starts from the source registry, not from existing code.

## Mandatory startup procedure
At the start of every substantial task:
1. Read this file, including the repository specifics at the end.
2. Read `docs/CURRENT_STATE.md`, `docs/MASTER_PLAN.md`, `docs/AGENT_COORDINATION.md`, `docs/WORKSTREAMS.md`, `docs/INTEGRATION_QUEUE.md`, and relevant decision/source documents.
3. Inspect the actual repository, current branch, git status, existing architecture, tests, and available scripts. Never assume documentation is current.
4. Identify existing functionality to preserve. Do not rewrite or replace working systems without evidence and an approved migration plan.
5. Update the coordination documents before dispatching parallel work.

## Non-negotiable rules
- Preserve the existing project and its working features. Prefer incremental, reversible changes.
- Research before choosing APIs, libraries, data providers, or architecture. Verify current availability, terms, cost, rate limits, and licensing.
- Never treat technical accessibility as permission to use data or media. Use lawful public/authorized sources and comply with terms, copyright, privacy, and attribution requirements.
- Never bypass DRM, paywalls, authentication, access controls, or rebroadcast restrictions. Media features must use authorized embeds, official streams, public press conferences, permitted transcripts/captions, or licensed feeds.
- Every ingested fact must retain provenance: source, retrieval time, event/effective time when known, and confidence/quality metadata.
- Distinguish confirmed facts, reported claims, model estimates, projections, and speculation in both data and UI.
- Never fabricate live scores, odds, injuries, roster status, timestamps, citations, or source coverage. Display stale/unknown states explicitly.
- Prevent future-data leakage in historical analysis and backtests.
- Use validated contracts at system boundaries (`lib/contract.js`; the project is plain JavaScript, so contracts are runtime validators rather than TypeScript types), deterministic tests, and documented migrations.
- Keep secrets in environment variables or secret stores. Never commit credentials or private tokens.
- Do not make real Sleeper league transactions or other external side-effecting actions without explicit user authorization and appropriate confirmation.
- Do not claim a forecast or betting edge is guaranteed. Show uncertainty, assumptions, and model-vs-market differences.
- Avoid collecting or storing unnecessary personal data.

## Multi-agent operating model
- The orchestrator owns planning, task decomposition, dependency management, integration, and final acceptance.
- Use specialized subagents (`.claude/agents/`) for bounded research or implementation tasks. Implementation agents must use isolated Git worktrees/branches when concurrent edits are needed.
- Never have two agents edit the same worktree or shared file concurrently.
- Define task scope, files allowed to change, dependencies, expected outputs, and test commands before dispatch.
- Agents must inspect existing code and local instructions before editing.
- Agents must report changed files, decisions, tests run, failures, risks, and remaining work (`docs/AGENT_HANDOFF_TEMPLATE.md`).
- Integrate through a reviewed merge queue. Do not blindly merge agent branches.
- If worktree isolation is unavailable, serialize conflicting work rather than simulate parallel editing.

## Engineering workflow
For each change: inspect → plan → implement → test → self-review → independent review for material changes → integrate → regression test → update docs/state.
Run the narrowest relevant tests first, then build and broader tests as appropriate. Never report a check as passing unless it was actually run.
Prefer small, coherent commits. Do not discard user changes. Check `git status` before and after work.

## Data and intelligence standards
- Maintain a source registry in `docs/NFL_DATA_SOURCE_REGISTRY.md`.
- Normalize external data into canonical entities and events; retain raw source payloads when lawful and useful.
- Resolve identity carefully across teams, players, games, coaches, venues, and seasons. Track aliases and unresolved matches.
- Model source disagreement rather than silently choosing a value. Prioritize authoritative sources and expose confidence.
- Store timestamps in UTC and render in the user's chosen/local timezone.
- Make data freshness visible. Use caching, retries, rate limits, circuit breakers, and stale-cache fallbacks where appropriate.
- Separate ingestion, normalization, storage, analytics, AI reasoning, and presentation.

## Required living documents
Keep these current as work progresses:
- `docs/CURRENT_STATE.md` — truthful snapshot and next actions.
- `docs/MASTER_PLAN.md` — product scope, requirements, phases, acceptance criteria.
- `docs/AGENT_COORDINATION.md` — agents, worktrees, tasks, dependencies, blockers.
- `docs/WORKSTREAMS.md` — ownership boundaries and interfaces.
- `docs/INTEGRATION_QUEUE.md` — review/merge status.
- `docs/DECISIONS.md` — significant technical/product decisions and rationale.
- `docs/NFL_DATA_SOURCE_REGISTRY.md` — verified data and media sources.
- `docs/BOOTSTRAP_CHECKLIST.md` — setup and validation status.

## Definition of done
A task is done only when its acceptance criteria are met, relevant checks are run, errors/limitations are disclosed, documentation is updated, and the resulting work is integrated or clearly handed off. Update `docs/CURRENT_STATE.md` before ending a substantial session.

## Scope discipline
Do not start a large feature before completing the project audit, architecture/source research, dependency map, and phased plan. Do not introduce a new framework or replace the current stack merely because it is fashionable. Explain tradeoffs and prefer the smallest reliable solution.

---

# Repository specifics (notes for Claude)

These predate NFL Universe and remain binding.

- Edit `src/template.html`, never `public/index.html`. Rebuild with `npm run build` (downloads data) or `python3 scripts/build.py --csv <file>`.
- The engine lives in `<script id="engine">` and must stay free of DOM access so `test/run.js` can load it. Run `npm test` after any engine or server change.
- Game rows in the data are `[id, week, awayIdx, homeIdx, neutral, dateLabel, homeWinProbOrNull, totalLineOrNull]`. Picks are 0 simulate, 1 away, 2 home.
- The page must keep working with no `/api/live` (it is also published as a static page), so live-feed code fails silently.
- `/api/universe` answers within `API_WAIT_MS` (6 s): sources still loading are reported "pending" and filled in on later requests; the schedule and the live scoreboard are always waited for (DEC-025). Render ignores data-only commits (`buildFilter` in `render.yaml`): if the server ever reads another file under `data/`, take its folder out of that list.
- The live feed has not been verified against the real ESPN endpoint from the sandbox this was built in. First thing to check on a machine with open internet: `npm start`, then open `/api/live` during a game window. (Nov. 21, 2026: the scoreboard endpoint answered from this machine with the expected shape; still unverified during a live game window.)
- Tiebreakers follow the NFL order through net points in all games (`divBreak`, `wildBreak`); net points in common games (division) and conference games (wild card) use real scores plus the engine's simulated margins (`net` in `ensureScores`).
- Known gaps: one rarely reached tiebreaker step is skipped (net touchdowns: no touchdown data in `D` and no touchdown model for simulated games); ties cannot be picked; in-game model ignores field position, down and timeouts.
- Win chances have three modes (`setMode`): 0 sportsbooks, 1 results-based ratings, 2 an even blend (default). `GD` is rebuilt from `GDM` and `GDR` when the mode changes.
- Ratings are built in `scripts/build.py` (`rate` market, `rate2` results). Change weights only after rerunning `scripts/backtest.py`; rest-day effects were tested there and were too noisy to add.
- Clinched/eliminated flags (`status()` in the page script) combine simple arithmetic with nflseedR's tiebreaker-aware result (DEC-069); for what can settle it this week see DEC-075.
- Sportsbook futures are not used: no dependable current source for all eight divisions was found.
- Read `docs/PLAYOFF_PREDICTOR_AUDIT.md` and `docs/ROADMAP.md` before adding features. House rule from the brief: no factor goes into the model without a backtest showing an out-of-sample gain; record rejections in `scripts/evaluate.py`'s `rejected` list.
- The reasoning panel (`whyPanel`) must only state things computed from `D` or a `simulate` result.
- `npm run refresh` rebuilds from fresh data, runs the tests and saves a dated snapshot in `data/snapshots/`. It first runs `scripts/request-fetch.js --if-stale 8` (DEC-023): when `main`'s data snapshot is over 8 hours old it pushes `data/fabric/fetch-request.json` to `main`, which starts the GitHub data fetch, and waits for it; never on GitHub Actions, with `NFLU_FETCH_REQUEST=0`, or from a checkout with commits not on GitHub's `main`. A scheduled task runs it daily, republishes the page and commits the result; do not hand-edit snapshots.
- Between daily refreshes, `.github/workflows/rebuild.yml` rebuilds and tests the page every three hours and commits `public/index.html`, `data/clinch.json`, `data/scenarios.json` and `data/digest/` only (DEC-036, DEC-075, DEC-078). It saves no dated snapshot and does not republish the claude.ai page.
- **Where the keys are (owner, Nov. 25, 2026):** the FantasyPros and The Odds API keys are GitHub repository secrets (Settings > Secrets and variables > Actions), named `FANTASYPROS_API_KEY` and `ODDS_API_KEY`. Keyed data is therefore fetched by GitHub Actions on `main` (`data-fetch.yml` for the fabric snapshot including The Odds API, `fantasypros.yml`), which commit the results under `data/`; the build and the page read those files. Do not ask the owner for these keys again, and do not build a second fetch path for either source.
- **Check `origin/main` before saying what exists.** The owner also pushes to `main` from other sessions, so a cloud checkout can be days behind. `git fetch origin main` first; if GitHub cannot be reached, say the answer is from a checkout of a given date.
- API keys never go in the repository. FantasyPros data is fetched by `.github/workflows/fantasypros.yml` using the secret `FANTASYPROS_API_KEY` (limits: 1 call a second, 500 a day on the owner's plan, personal and non-commercial, attribution required). It first ran against the real API on Nov. 25, 2026; only each team's top-projected quarterback (`data/fantasypros/qb_top.json`) is committed, never the raw answer.
- Named reporters (DEC-035): `lib/fabric/reporters.js` marks a feed item as a report when a listed reporter (Adam Schefter) is its RSS byline or is credited in the headline; `data.report` carries the reporter and what the headline claims. Reports are labelled reported claims and change no official status or forecast. Reporters' pages on publishers' websites are not read.
- FantasyPros quarterback status (DEC-033): the same workflow's second call (`/nfl/injuries`) writes `data/fantasypros/qb_status.json` (quarterbacks' game status, practice lines, chance of playing); the build embeds it as `D.fpStatus` and the team center shows it as a second opinion. Not a model input and not an input to the starter estimate.
- Likely starting quarterback (DEC-032): `scripts/qb_starter.py` fits frequency tables from 2019 on (`data/qb_starter_model.json`, rebuilt by hand with `npm run qb-starter`); `build.py` embeds each team's estimate as `D.qbStart`. It is shown, not used: the ratings still assume the last starter. Weighting the quarterback adjustment by it needs a backtest first. Before the week's final injury report only last week's report is used.
- `data/news.json` holds league news (own-words summary, source link, team). A `qb_change` item makes `to` the team's current starter in `qb_shift`. Never invent an item: each needs a real source URL.
- Build inputs can be passed as files (`--csv --team-stats --injuries --qb`) or left to download.
- News effects are computed, never typed in: `newsEffect` multiplies the line move since before the news by each team's conditional playoff gap for that game (`simulate(..., watch)`). No pre-news line means no estimate is shown.

## NFL Universe specifics
Milestone 1 (squash commit `8bd0cff`) and the M8 media center (`0523d28`) were merged into `main` on Nov. 21, 2026, so everything below exists on `main`. Media rules: `docs/MEDIA_ARCHITECTURE.md`.
- Command-center code lives in `src/universe/*.js` and `*.css`; `scripts/build.py` inlines them into the page in file-name order inside one closure. `python3 scripts/build.py --reuse` re-renders the page without downloading data.
- Canonical team entities and provider ids: `shared/teams.json` (index order matches `D.teams`). The `/api/universe` payload contract: `lib/contract.js`, described in `docs/DATA_MODEL.md`. Change either only through the orchestrator.
- The data fabric (`lib/fabric/`) is the only code that calls external sources; the page reads `/api/universe` or the snapshot embedded at build (`D.fabric`).
- Descriptive indexes (injury burden, weather flags, news importance) are not model inputs until a backtest says otherwise (`docs/DECISIONS.md`).
- New NFL Universe work happens on an integration branch (currently `worktree-nfl-universe`) with agents in their own worktrees; it reaches `main` only after review, passing tests and the owner's approval. The daily refresh commits to `main` and now also runs `scripts/fabric-snapshot.js` and the full test suite.
- Free agents page (F59 to F61; DEC-037 to DEC-043): `?view=pool`, `lib/fabric/pool.js`, `src/universe/20-pool.js`, `21-fit.js` (also loaded by node) and `22-fitview.js`; data at `/api/pool`. It reports what roster files show, never that a player is available as fact, and orders who a team might sign, never with a chance. `shared/staff.json` is researched by hand: update it after a coordinator change. Change the fit only by rerunning `npm run pool-fit`.
- TV screen and Cast button (F62, F63; DEC-050, DEC-052): `?view=tv`, `src/universe/23-cast.js` and `24-castvideo.js` (the main video); not the NFL TV panel (`16-tv.js`), which stops while it is open. Never draw anything over the video (YouTube's rules).
- Data rules (DEC-053): `docs/DATA_RULES.md`. A new outside source or address needs an entry in `shared/sources.json` first, or `test/sources.test.js` fails.
- Permanent record (DEC-054): `data/fabric/log/`, written by `scripts/fabric-snapshot.js` through `lib/record.js`. Never edit, delete or rewrite a file there (`test/record.test.js` fails, and so does every rebuild). Look things up with `npm run record -- "<player, team or game id>"`, check it with `npm run record -- --check`. Not to be confused with `scripts/history.js`, the past-season forecasts.
- Upkeep (DEC-058): workflow actions are locked to exact commits with the version beside them, and jobs run Node 24 (`test/upkeep.test.js` checks both). Sources fetch through `polite` (waits when asked) with size limits; published files are written with `writeWhole`. After changing the page run `npm run test:browser`. A new agent in `.claude/agents/` needs a `tools:` line.
- What a team needs (F02, DEC-061): `need` in `simulate`, `needView`, `needHead` and `certain` in the engine, shown by the simulator and the team panel. A simulated share is never written as 0% or 100%; "certain", "out" and "clinched" only from `certain()`.
- Playoff bracket (DEC-063): `D.post` holds the schedule file's playoff games; `playoffField`, `bracketOf` and `simBracket` in the engine. `FIELD` is null until no regular-season game is left; only an official field uses results and lines. Never guess a matchup: a schedule that does not fit is shown as such.
- Clinching (DEC-069): `D.clinch` comes from `data/clinch.json`, written by nflseedR in the `clinch` job of `rebuild.yml` (`scripts/clinch.R`); never edit it by hand. The build drops it when a result it used has changed.
- Practice report (DEC-062): `lib/practice.js` works the days out from the permanent record at build (`D.practice`); never store or hand-write a day, and never fill one in. Shown by `src/universe/19-practice.js`.
- Forecast accuracy (DEC-060): `season_card` in `scripts/calibration.py`, embedded as `D.accuracy` by a full build; always keep our own estimates apart from posted lines, and show the game counts.
- System health (DEC-057): what needs attention is decided only in `src/universe/05-attention.js` (page, `/api/health`, assistant, `npm run health`); a new kind of fault goes there, with a planted case in `test/health.test.js`. `lib/health.js` makes the saved report at build (`D.health`); unknown is never shown as zero. `data/fabric/jobs.json` is written by the data fetch only.
- Corrections and past dates (DEC-056): `lib/history.js` works them out from the permanent record; never store or hand-write one, and never call a change a correction when its kind is "unclear". For "what did we know on a date" use `npm run record -- <who> --on <date>` (its first value, never "now known"). A new recorded field needs a rule in `RULES`. `npm run trace -- <date>` shows what a past forecast was made from and makes it again (`--all` for every one); `npm run archive` packs the season.
- Checks, clocks, conflicts, labels (DEC-055): `lib/fabric/checks.js` only reports until `shared/publish-guard.json` says `"checks": "hold"`, which needs the owner's yes; never add to `accepted` yourself. Labels come from `src/universe/04-labels.js` and `authority` in `shared/sources.json`; never type "Verified" into a page or an answer, and show no confidence percentage. Two lines read hours apart are timing, not a conflict.
- Publish guard and alerts (DEC-046, DEC-047): `lib/guard.js` checks new data and pages against the published ones; it only reports until `shared/publish-guard.json` says `block`, which needs the owner's yes. Every scheduled workflow ends with an `alert` job; a new one needs it too (a test checks) and a line in `scripts/run-watch.js`.
- Season statistics (DEC-065): `?view=stats`, `scripts/stats.py` (`npm run stats`), `data/stats/`, `shared/stat_defs.json`. Never edit `data/stats/` or `docs/STATISTICAL_COVERAGE.md` by hand (`npm run stats -- --docs` writes the latter). Keep FTN columns in `data/stats/charting/` (share-alike). A new column needs a definition with its kind, source, formula and first season. Not a forecast input.
- Team page and roster moves (DEC-072): `?view=team`, `src/universe/26-team.js`; it draws the panel's own sections (`renderTeamCenter(i, body, true)`), so change them in `11-teams.js`. `D.moves` is made by `moves_block` in `build.py`; never use it to say who is on a team today, and never join two rows without a player id.
- Picks in a link and report card (DEC-070, DEC-071): `packPicks`, `unpackPicks` and `reportCard` in the engine. While shared picks are open (`SH`), nothing may be written to the visitor's saved picks. A change to the link's format needs a new version number. Playoff games enter a saved forecast only when `FIELD.official`.
- Type check (DEC-073): `npm run typecheck` after changing `server.js`, `lib/` or `mcp/`. Fix a complaint with a JSDoc type, not by switching the check off.
- What can be settled this week (DEC-075): `scripts/scenarios.R` in the `clinch` job, `data/scenarios.json`, `D.scen`, `weekScenarios` in the engine. Every line is proved by nflseedR; never add a simulated or hand-written one.
- Back button (DEC-076): change pages through the store (`store.set`), never by setting `location`; `placeOf` decides what counts as a step.
- Finished games (DEC-077): `scripts/games.py`, `data/games/`, `/api/past/`. Never edit those files by hand, and never store the league's play descriptions.
- Digest, calendars, feeds (DEC-078, DEC-079): `27-digest.js` is pure and also loaded by node; a day's file closes at the end of that UTC day. Publishers' headlines never go into a feed.
- One forecast (DEC-081): the simulator (template) runs through `NFLU.simShared` and, with nothing picked, shows the front page's counts. Never give it its own seed, season count or live chances.
- Who is next (DEC-082): `nextUp` and `slot` on injury rows, made in `lib/fabric/index.js`. Say what the chart lists, never who will play; not a model input. A receiver's place is `pos_slot`, not his number.
- Season over (DEC-083) and quick jump (DEC-084): `29-offseason.js`, `30-jump.js`; each has a pure half tested in `test/next.test.js`. A new page needs a line in `JUMP_PAGES`.
- Draft order (DEC-087): `draftTie` in the engine, held to nflseedR by `test/seeding.test.js`; its coin has its own random numbers, so never draw from `rnd()` there.
- Player pages and matchups (DEC-088, DEC-089): `31-player.js`, `32-matchup.js`, `lib/players.js`. Join by league id only; `playerLink(id, name)` wherever an id is known. "On no report" is never "fit"; a mismatch is never a forecast.
- App and saved copy (DEC-090): `public/sw.js` saves the page only, never `/api/`. Test a change to it with `npm run test:browser`; a broken one stays on visitors' devices.
- Missing starters were tested and left out (DEC-091).
- `el()` drops any `href` that is not http(s), `#`, `?` or a path: set `blob:` and `webcal:` as a property.
