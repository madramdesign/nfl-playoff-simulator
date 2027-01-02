# Current State

> Update this file at the beginning and end of every substantial work session. Do not invent progress.

## Jan. 2, 2027 (branch `nflverse-transactions`): when a signing is over (NU-033)
- A separate review of the earlier fixes found that "Cleared waivers" holds, but a signing could be told as standing after newer rosters showed the player gone. All six findings are fixed with tests: the rule now reads his newest listing and the one before it (DEC-074); the list's newest day counts rows that only end a waiver; an old team's depth chart no longer counts against a player on a new practice squad, and that old team sees him too; an old release's day is not put on a later exit.
- Checked: all 27 suites with the type check, 53 browser checks, 45 deliberate breaks (every one that changes an answer is caught), and the page replayed over the 2024 to 2026 seasons with the list up to three days behind: 2 signings wrongly told as standing (16 before), both let go by a transaction the late list did not have yet and the rosters did not show; no false "Cleared waivers". Nothing changes for any player in today's data.
- Not checked: these fixes have not been reviewed again; past weeks use each week's final roster file, not what it said mid-week.
- Merged into `main` Jan. 2, 2027 (owner: "Merge and rebuild").

## Jan. 2, 2027 (branch `claude/modest-ritchie-h5y8hw`): draft order, player pages, matchups, app, missing starters (NU-046 to NU-050)
- Added (owner: "Build all five"): DEC-087 to DEC-091. Merged into `main` Jan. 2, 2027 (owner: "Merge to main"); the pages appear with the next forecast rebuild.
- **Open, for the owner:** the Rams and Raiders get no quarterback adjustment (DEC-091); scores during playoff games from The Odds API's free plan (`PLAN_LIVE_SCORES_PUBLIC.md`, section 2).
- Checked: see `docs/INTEGRATION_QUEUE.md`. Not checked: installing on a real phone.

## Jan. 2, 2027 (branch `dashboard-fixes`): starter estimate and four dashboard fixes (NU-045)
- Changed (owner: "Fix all five"): DEC-086. Found in a review of the live site in Chrome.
- Checked: every suite, the browser checks, and the pages in a browser at 1342x955, 1120x720 and 1900x1200. A separate read-only review found two faults to fix (a false sentence when nobody was left, and the cap undone by the next step) and smaller edge cases; fixed with tests, not reviewed again, except one below.
- Limits: a quarterback on a reserve list who is also on the injury report is caught only by a recent move; the estimate is as fresh as the last rebuild (every three hours); on a window about 720 px tall the feed still needs a scroll.
- Merged into `main` on Jan. 2, 2027 (owner: "Put it live").

## Jan. 2, 2027 (branch `data-coverage`): the referee and crew of each finished game (NU-044)
- Added (owner: "Officials"): each finished game names its referee and crew under "Game info" (DEC-085), from nflverse's officials file, by `scripts/games.py` in the data fetch. Nothing else, and not in the forecast.
- Checked: all 241 games have a crew of eight, and nothing else in their files changed; one game (Ravens at Bengals) matches ESPN's list; every suite, the browser checks and the type check; desktop and phone. A separate review found no blocking fault and three small ones (repeated downloads, a file cut short, a slow answer); all three fixed with tests, not reviewed again.
- The step on GitHub: ran after the merge (17:27 UTC, Jan. 2), all 241 games have their crew; not yet seen adding a new game's crew. The live page shows it.
- The first statistics refresh on GitHub, left open on Jan. 1, has run: nothing new at 04:58 UTC on Jan. 2, and newer files read, saved and published at 13:38.
- Merged into `main` on Jan. 2, 2027 (owner: "Publish it").

## Jan. 2, 2027 (branch `claude/modest-ritchie-h5y8hw`): one set of numbers, who is next, seasons over, quick jump (NU-040 to NU-043)
- Added (owner: "Build all six"; phone alerts: "Skip alerts for now"): DEC-081 to DEC-084, and a second review of the last round's fixes: four faults in the digest, all fixed with tests (`test/next.test.js`).
- After a merge: injuries show who is next once the server or the next data fetch runs the new code; the rest with the next forecast rebuild.
- Checked: see `docs/INTEGRATION_QUEUE.md`. The finished-games and digest steps have run on GitHub; the scenarios step has been skipped so far (no new result since).
- Not checked: the simulator beside the front page during a real game.
- Merged into `main` Jan. 2, 2027 (owner: "Merge it to main").

## Jan. 2, 2027 (branch `claude/modest-ritchie-h5y8hw`): the seven (NU-033 to NU-039)
- Added (owner: "Build all seven"): the finished `nflverse-transactions` branch (DEC-074), what can be settled this week (DEC-075), Back and Forward (DEC-076), a page for each finished game (DEC-077), a daily digest (DEC-078), team calendars and feeds (DEC-079), a picture of the picks (DEC-080).
- Checked: 23 suites on today's page and on rehearsed January pages (season over, wild card round played), 46 browser checks, the type check. The scenarios were checked on 15 past weeks (DEC-075). A separate review found the two test files then out of date (already fixed) and eight faults: playoff results missing from the digest, no chances on the season's last day, results told on two days, a digest page that could stick, older digests out of reach, a knocked-out team given a Super Bowl chance in the picture, neutral sites not named, and two scoring lines that hid a two-point return. All fixed with tests, not reviewed again.
- After a merge the features appear with the next forecast rebuild, as always; the page in the branch is main's.
- Not checked: the scenarios step, the finished-games step and the digest step on GitHub (they run there first after a merge); a calendar subscription in a real calendar app; the picture's share sheet on a real phone; nflverse's transaction list after the season.
- Merged into `main` Jan. 2, 2027 (owner: "Merge it to main").

## Jan. 2, 2027 (branch `claude/modest-ritchie-h5y8hw`): scoring, sharing, team pages, moves, type checks (NU-032)
- Added (owner: "build all of these"): playoff games in the saved forecasts and their own row in the accuracy card, picks in a link (DEC-070), the season report card (DEC-071), a full team page and dated roster moves (DEC-072), a type check (DEC-073). A game-day check of the live site is scheduled for Jan. 2, 5:20 PM ET.
- Checked: 20 suites and 38 browser checks on today's page and on rehearsed January pages, and the type check. A separate review found one blocking fault (simulated chances printed as 0% and 100% in the division table, and already in the team panel) and eight smaller ones. Eight are fixed with tests where a test can hold them, not reviewed again; the one left is that the browser's Back button leaves the site, as it always has.
- Not checked: a real playoff game in a saved forecast (the first is about Jan. 15); the report card's final figures (after Jan. 10).
- To settle: overlap with the unmerged branch `nflverse-transactions` (DEC-072).
- Merged into `main` on Jan. 2, 2027 (owner: "Merge it to main").

## Jan. 1, 2027 (branch `data-coverage`): clinching with tiebreakers, and the in-game chance (DEC-069)
- Owner: "Both fixes", to be shown before publishing. Merged into `main` on Jan. 1, 2027 (owner: "Publish both").
- Added: a `clinch` job in `rebuild.yml` (nflseedR), `data/clinch.json`, `D.clinch`, `scripts/clinch.R`, `scripts/clinch_due.py`, `test/clinch.test.js`. Changed: `liveProbFor`, and the live feed passes on who has the ball. Backtest: `scripts/backtest_live.py`.
- Checked: 21 suites and 27 browser checks here; the whole job twice on GitHub without publishing, with a new result (46 s for clinching) and without one (2 s). An earlier trial hung while installing R; the rebuild carried on, and time limits and a second try were added.
- After publishing: GitHub's tests and two rebuilds passed on `main`, and the live site shows all six new flags. The publish guard opened issue 25: the page built on this Mac was dated Jan. 1 (local time), the published one Jan. 2 (GitHub's clock, UTC). The next rebuild, minutes later, replaced it. Pages are now dated by UTC wherever they are built (`built_label` in `scripts/build.py`; owner: "Fix the date").
- Not checked: the in-game chance during a real game; the clinching job with a new result on `main`; the second try at installing R. Not separately reviewed.

## Jan. 1, 2027 (branch `dashboard-fixes`): FOX Sports headlines (DEC-067)
- Follow-up: "to miss" followed by a week, game or stretch of time now ranks as a player being out (`OUT` in `lib/fabric/score.js`; owner: "Fix the ranking").
- A third headline feed, title, link and time only; kept away from the MCP server. Not separately reviewed.
- Merged into `main` on Jan. 1, 2027 (owner: "Add FOX Sports"). FOX answers GitHub's servers, which save the headlines for the static page: 24 items in the data fetch of Jan. 2, 2027, 13:38 UTC.

## Jan. 1, 2027 (branch `dashboard-fixes`): seven dashboard fixes (DEC-066)
- Owner asked for a look at the live site in Chrome, then "Fix all seven": reserve lists counted as injuries, room for the news, feed buttons that add up, older stories giving way, "nothing moved" said as such, team names on the map, "Checked 4m ago" in place of "LIVE".
- Checked: every suite, the browser checks (two new, on the panels' places), and by eye at desktop, laptop and phone width. Reviewed by a separate agent: 9 findings, one left (next line); the fixes were not reviewed again.
- Until the first data fetch with the new code, the saved snapshot keeps the old burden index beside the new reserve counts. The hosted server works it out afresh.
- Merged into `main` on Jan. 1, 2027 (owner: "Put it live").

## Jan. 1, 2027 (branch `data-coverage`): season statistics (NU-031)
- Added (DEC-065): `scripts/stats.py`, `data/stats/` (1999 to 2026), the Statistics page with its sources and coverage, `/api/stats`, a refresh step in the data fetch. Status of every part: `docs/IMPLEMENTATION_STATUS.md`.
- Checked: every suite and the browser checks, on this branch and on a trial merge with `main` at `cf75cae`; six teams against ESPN's totals; desktop, phone and light theme.
- Reviewed by a separate agent: 13 findings, all fixed with tests; the fixes were not reviewed again.
- Not checked: the refresh step on GitHub; a real correction by nflverse.
- Merged into `main` on Jan. 1, 2027 (owner: "Commit and merge").

## Jan. 1, 2027 (branch `yahoo-feed-analysis`): Yahoo headlines scored better (DEC-064)
- Owner asked to add Yahoo's NFL feed and have the site analyze it. It was already on (50 headlines on the hosted site that day); now read at its current address, and player-out and waiver headlines are no longer ranked as filler.
- Merged into `main` on Jan. 1, 2027 (owner: "Put it live"). Not separately reviewed.
- Gap: headlines naming only a player get no team.

## Jan. 1, 2027 (branch `claude/modest-ritchie-h5y8hw`): the playoff bracket (NU-030)
- Added: a playoff bracket with picks and odds in the simulator, playoff results in the forecast, "Playoff run" in team panels (DEC-063). A preview until the regular season ends Jan. 10.
- Checked: 17 suites, 20 browser checks and 5 MCP tests, on today's page and on rehearsed January pages. A separate review found two blocking faults (a late wild-card score hid the bracket and brought beaten teams back; a playoff game without a date stopped the build) and two smaller ones; all four fixed and tested, not reviewed again.
- Not checked: the real 2026 schedule rows (they do not exist yet); look at the page on Jan. 11 and after the first playoff game.
- Merged into `main` on Jan. 1, 2027 (owner: "Merge it to main").

## Jan. 1, 2027 (branch `nflverse-transactions`): roster moves from nflverse's transaction list (NU-033)
- Added: source `nflverse-transactions` (`lib/fabric/transactions.js`, DEC-074), shown on the Free agents page, in the feed and in the team panel. New suite `test/transactions.test.js`.
- Checked: 17 suites and 19 browser checks pass; a live run of the public sources passes the contract; looked at on desktop and phone before the review fixes. A separate review found four blocking faults (wording around matches) and four smaller ones; all fixed with tests, each shown to fail when its fix is undone, not reviewed again. Last January's file has no codes this does not know.
- Checked Jan. 2, 2027: the real file made at 07:01 UTC has the Giants' claim of Carson Wentz (Jan. 1), and the branch states it correctly. It also showed two faults, both fixed with tests: his row still said he may be on waivers, and "Already theirs" in the team view sat past the end of the cut-off list (now in the team's own facts, `fitTheirs`).
- To know: about 20 more events a day go into the event archive, which was already at its size limit, so replay reaches back slightly less far; in final-cuts week (late August) it may drop several days. That week the feed shows 200 moves, claims, trades and signings first.
- Second review, Jan. 2, 2027 (separate agent, read only): one live fault (a player signed to another team's practice squad was called "No longer available"), three rarer ones (a claim forgotten after an injured-reserve row; "Already theirs" for a player let go since; a list that stopped updating still compared with the rosters) and page wiring no test covered. All five fixed with tests, each shown to fail when its fix is undone; not reviewed again.
- The four smaller findings of the same review, fixed Jan. 2, 2027 with tests, not reviewed again: positions come from the player list too, so a player unsigned all season is in "Recent moves"; a step on the way with the same team belongs to its roster change; "Re-signed" on the page as in the feed; a player the list shows cleared waivers is said to have cleared them (five players that day). Merged the same day (owner: "Merge and rebuild").
- The first two commits were merged into `main` on Jan. 2, 2027 (owner approved). The fixes of Jan. 2 were merged the same day (owner: "Merge to main").

## Jan. 1, 2027 (branch `claude/modest-ritchie-h5y8hw`): practice report through the week (NU-029)
- Added: N5 in the team and game panels, from the permanent record (`lib/practice.js`, `src/universe/19-practice.js`, `D.practice`; DEC-062). New suite `test/practice.test.js`, one browser case.
- Checked: 16 suites, 19 browser checks and 5 MCP tests pass; screenshots on desktop and phone. A separate review found one blocking fault (a test that would have stopped every rebuild once the 2027 season's record starts) and six smaller ones; all seven fixed and tested, not reviewed again.
- Not checked: a full week of days (the record has Wednesday and Thursday of week 17 so far).
- Merged into `main` on Jan. 1, 2027 (owner: "Merge it to main").

## Jan. 1, 2027 (branch `claude/modest-ritchie-h5y8hw`): "What does my team need?" and two weather fixes (NU-028)
- Added: F02 on the simulator page and in the team panel; snowfall in the right inches; Buffalo's weather at the new stadium (DEC-061). New suite `test/needs.test.js`, two browser cases.
- Checked: every suite; 18 browser checks (all 32 teams and three goals on a phone-size page); on the real season, all 210 "certain" or "out" claims held in 1,500 random finishes each; no team's odds changed.
- Reviewed by a separate agent: two wording faults (a headline resting on a few seasons; a visitor's picks told as facts) and two smaller points, all fixed; the fixes were tested but not reviewed again.
- Not checked: a live Open-Meteo answer (its daily limit for this machine was used up); a live game window.
- Merged into `main` on the owner's word.

## Jan. 1, 2027 (branch `claude/modest-ritchie-h5y8hw`): upkeep, MCP 2026-07-28, forecast accuracy (NU-027)
- Added: locked workflow actions and Node 24, waiting when a source asks, size limits, files written whole, a browser test, tool limits for the twelve agents (DEC-058); MCP version 2026-07-28 (DEC-059); "How have our forecasts done this season?" on the simulator page (DEC-060).
- Checked: every test suite on Node 22 and Node 24; 16 browser checks; all 35 saved forecasts come out the same on Node 24; a full build with the accuracy card (241 games played, 77 scored).
- Reviewed by a separate agent: five findings, all fixed with tests. The worst came with this change: a download cut off part way would have been taken as whole by the page build. The fixes were tested but not reviewed again.
- Not checked: the workflows on GitHub with the new actions (only `tests.yml` runs on the branch); an MCP client that speaks only the new version.
- Merged into `main` on the owner's word. Left from the upkeep list: type checks for the server code, a licence (owner).

## Jan. 1, 2027 (branch `claude/modest-ritchie-h5y8hw`): Phase 5, Data Health (NU-026)
- Added (DEC-057): a "what needs attention" list at the top of System health, and folded blocks for jobs, disagreements, corrections, checks, gaps and the trend; `lib/health.js`, `scripts/health.js` (`npm run health`), `src/universe/05-attention.js`, `test/health.test.js`; the data fetch saves `data/fabric/jobs.json`.
- Checked: all thirteen test suites and the assistant's own tests; twenty-one planted faults; the page in Chromium at desktop and phone width with today's data; `/api/health` on a local server; the job list against GitHub's real answers.
- Today it lists one thing: the official YouTube feeds did not answer the last fetch.
- Reviewed by a separate agent: ten findings and one recommendation, all fixed with tests. Most were cases where something broken or unknown looked fine (no data at all, a stopped server, a job GitHub gave no answer for, a fetch that left no record, a damaged record file) or a false alarm (the months before a season, a moved game, a tab left open). The fixes were tested but not reviewed again.
- Not checked: the new step on GitHub itself; a page rebuilt there with the report. The published page has no report until its first rebuild after the merge, and says so.
- Merged into `main` on the owner's word. Phases 6 to 8 are not approved.

## Jan. 1, 2027 (branch `claude/modest-ritchie-h5y8hw`): Phase 4, corrections and past dates (NU-025)
- Added (DEC-056): `lib/history.js`, `scripts/forecast-trace.js` (`npm run trace`), `scripts/archive.js` (`npm run archive`), `--on` and `--corrections` in `npm run record`, the assistant tool `get_history`, `test/history.test.js`. Saved forecasts now name their input files by hash.
- Checked: all twelve test suites and the assistant's own tests; all 35 saved forecasts made again from git with the same numbers; 40 past moments of the real record with no later knowledge in the answer; the archive read back (162 files).
- Found: no proven correction yet; 13 changes noticed after the event, among them the two known kickoffs, where correction and late news cannot be told apart.
- Reviewed by a separate agent: ten findings, all fixed, seven of them with new tests. Among them: "now known" shown for things that could still change, the wrong season's record answering after March, a late-filed older answer winning over a newer one (also in `lib/record.js`), and a short file counted as proof. The fixes were tested but not reviewed again.
- Not checked: a daily refresh that saves a forecast with the new fields; a real correction (only in tests). Nothing of this is on the page yet (Phase 5).
- Merged into `main` on the owner's word. Phases 5 to 8 are not approved.

## Dec. 31, 2026 (branch `claude/modest-ritchie-h5y8hw`): Phase 3, checks, freshness, conflicts and labels (NU-024)
- Added (DEC-055): `lib/fabric/checks.js`, `clocks.js`, `conflicts.js`, `src/universe/04-labels.js`, `test/checks.test.js`. The checks only report; nothing is held.
- Checked: all eleven test suites and the assistant's own tests; two real fetches into a temporary folder (164 of 164 page values match the record, no check raised a hold); a backtest on 109 snapshots (no false conflict); the page in Chromium with a live server. The check for sudden changes ran against today's record only.
- Reviewed by a separate agent: ten findings, all fixed with tests except one, which is a stated limit: hold mode does not yet stop the build from downloading a refused file itself. Fixed among them: false "closed" lines in the record, "Verified" on an old page or on last week's report. The fixes themselves were tested but not reviewed again.
- Corrected: the "11 lines 3 points apart" in three documents were percentage points of win chance, and timing rather than disagreement.
- Not checked: a live week of reports; a real conflict (none exists in today's data, only in tests); the comparison with The Odds API (no credits until January).
- Merged into `main` on the owner's word, Jan. 1, 2027. Phases 4 to 8 are not approved.

## Dec. 31, 2026 (branch `claude/modest-ritchie-h5y8hw`): Phase 2, the permanent record (NU-023)
- Added (DEC-054): `lib/record.js`, `scripts/record.js` (`npm run record`), `data/fabric/log/`, `test/record.test.js`. Every data fetch writes a manifest and one line per change; 6,085 lines were filled in from 109 stored snapshots (Nov. 21 to Dec. 31, 1.2 MB). The build reuses the run's own downloads.
- Checked: all test suites; the record rebuilds all 109 snapshots exactly (53,567 values); two real fetches into a temporary folder: the first wrote 24,956 lines (3.4 MB, once a season), the second none; a real build with the shared files.
- Reviewed by a separate agent: five findings, all fixed (bye weeks read as mass releases, an older cached answer, a half-written run, a page that differed on every build, the backfill's end).
- First run on GitHub, Dec. 31, 21:51 UTC (started by hand): 22,164 lines, 164 of 164 page values match, no Sleeper data. The Odds API was not asked: 14 credits left, under the floor of 15, until January.
- Not checked: 14 days of the record matching the page (`npm run record -- --check` counts them). Growth is an estimate: 20 to 40 MB a year.
- Merged into `main` on the owner's word. Phases 3 to 8 are not approved.

## Dec. 31, 2026 (branch `claude/modest-ritchie-h5y8hw`): Phase 1, the data rules (NU-022)
- Added (DEC-053): `docs/DATA_RULES.md`, `shared/sources.json`, `test/sources.test.js`. Sleeper's trending list is no longer saved, only shown live. Merged into `main` on the owner's word.
- Checked: all test suites. Not checked: a real data fetch with the change. Not independently reviewed.
- Decided: the public repository is the permanent record. All Phase 1 decisions are made. Phases 2 to 8 are not approved.
- Depth charts from six other sites were asked about: none can be read automatically (see the source registry).

## Dec. 31, 2026 (branch `claude/beautiful-darwin-8l90ih`): saved weather when Open-Meteo refuses the hosted site
- Added (DEC-051): `lib/fabric/saved-weather.js`, source `open-meteo-saved`, on the server only. To check after the merge: the hosted site's games carry gusts with a "saved forecast" age.

## Dec. 31, 2026 (branch `docs/healthchecks-live`): Healthchecks.io is on, documents only
- The owner opened a free Healthchecks.io account and saved its ping key as the secret `HEALTHCHECKS_PING_KEY`. Eight checks exist, one per `JOB_KEY`; their limits are in DEC-047.
- Checked: a Watch run started by hand was answered 200 and its check turned green (run 53036069693). The run before it was answered 400: the saved value did not have the shape of a ping key (22 characters).
- Not checked: a real alert email, and the other seven checks. A check stays silent until its job has reported once.

## Dec. 31, 2026 (branch `claude/optimistic-sagan-k4k0c9`): the TV screen as a sports news broadcast
- Changed (F63, DEC-052), on the owner's word: the TV screen has a main video that always plays (official NFL and team videos, one after another), a rail of games and playoff races, a headline bar and a bottom line of scores. `src/universe/23-cast.js`, `24-castvideo.js`.
- With no video that can play (YouTube unreachable, or a host that blocks players), the games and races take its place and the videos are tried again every five minutes.
- Checked: all test suites; in Chromium with a stand-in for YouTube's player (refused videos, refused sound, ended videos, no player at all) at 1280x720, 1440x900, 1920x1080 and phone size.
- Not checked: YouTube's real player on this screen (its host is not reachable from here), a real TV or Chromecast, sound over a cast, Safari, Firefox. Not independently reviewed.

## Dec. 31, 2026 (branch `claude/optimistic-sagan-k4k0c9`): a TV screen and a Cast button
- Added (F62, DEC-050): `?view=tv`, scores, both playoff races and headlines in large type, one page every 15 seconds; and a "Cast" button that sends it to a Chromecast from Chrome on a computer, or says how to mirror it (`src/universe/23-cast.js`).
- Fixed on the way: between 1100 and 1366 px wide the top bar's second row covered the Focus bar.
- Checked: all test suites; in Chromium at 1280x720, 1920x1080 and phone size, with today's public data and with the live-game fixture; the cast start and stop with a stand-in TV.
- Not checked: a real Chromecast or any real TV (none reachable here), Safari, Firefox, TV browsers. Not independently reviewed.
- Merged into `main` on the owner's word, before a try on a real TV.
- Next: the owner tries it on the TV.

## Dec. 31, 2026 (branch `claude/beautiful-darwin-8l90ih`): keep it running on the owner's computers
- Added (DEC-044): `scripts/always-on.js` (install, status, uninstall) for Mac and Windows, its test, and a GitHub check that installs it on both systems when it changes.
- Checked on GitHub's Mac and Windows machines: install, page, crash restart, uninstall. Not checked: a real reboot and sign-in.
- First install on the owner's Mac failed: another program held port 3000. The install now picks the next free port and says which.
- To do: the owner reruns the install on the Mac, then installs on the PC.

## Dec. 31, 2026 (branch `claude/modest-ritchie-h5y8hw`): Phase 0, repairs (NU-021)
- Merged into `main` on the owner's word. Phases 1 to 8 are not approved.
- Memory (DEC-049): the fix is merged here; a full start peaks at 195 MB instead of 653 MB with the same output.
- Tests no longer crash when the regular season is over (about Jan. 10); every rebuild and refresh would have stopped then.
- Time machine (DEC-045): the archive is back in a trial build (564 events).
- Publish guard (DEC-046): report-only. Alerts, run watch, tests on every change (DEC-047). Weekly copy of the history (DEC-048).
- For the owner: block forced pushes and deletion of `main`. (The Healthchecks.io key was added later on Dec. 31.)
- Independent review: nothing blocking; its eight smaller findings are fixed. `tests.yml` ran on GitHub and passed.
- Not checked: the other new workflows and alert jobs have never run on GitHub (they start only from `main`); Render after the merge.
- Next: after a full live week, read the `publish-guard` issues and decide whether it may block. After 14 days, check Render for memory notices.

## Dec. 31, 2026 (branch `claude/modest-ritchie-h5y8hw`): technical audit and data-foundation plan (NU-020), documents only
- Phase 0 was approved afterwards (see above); phases 1 to 8 are not. Start at [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md); decisions needed are in its §8.
- New: `TECHNICAL_AUDIT.md`, `DATA_FOUNDATION_AUDIT.md`, `DATA_QUALITY_AND_PROVENANCE.md` (proposed design), `DATA_SOURCE_REGISTRY.md` (guide to the registry), `NFL_DATA_SOURCES.md`, `TECHNOLOGY_RESEARCH.md`, `AI_AGENTS_AND_PLUGINS.md`, `FEATURE_OPPORTUNITIES.md`, `IMPROVEMENT_ROADMAP.md`; reusable rules in `research/TECHNOLOGY_EVALUATION_RULES.md`; evidence in `research/technical-audit-2026-12/`.
- Faults found on `main` at `cb355d1`, all still open:
  - today's page has no time machine archive (two scripts count its size differently);
  - the server's start-up peaked at 766 MB against Render's 512 MB; the fix is on `claude/fix-memory-restarts`, not merged;
  - failed refresh and rebuild jobs do not open an issue;
  - an older page could replace a newer one (first written here as having happened on Nov. 25; it had not);
  - the publish check accepted all 12 damaged snapshots tried, and an empty answer replaces good data;
  - practice statuses, repeat injury designations and corrections are overwritten.
- Checked: `npm test` and `node test/mcp.test.js` passed; hosted `/api/health` answered. Not checked: a live game window, Safari, Firefox, and any commercial price or term on the provider's own page.

## Dec. 31, 2026 (branch `claude/fix-memory-restarts`): hosted server going over its memory
- Render has restarted `nfl-universe` for exceeding its 512 MB since Dec. 22 (latest notice Dec. 30 07:24 UTC; a health-check timeout during a start on Dec. 31 07:20 UTC). Cause: a start loads the depth-chart file (94 MB, growing daily), the weekly rosters, and since Dec. 30 the player list and season totals, each parsed whole. A local start on Dec. 31's files peaks at 738 MB on `main`.
- Fix (DEC-049): those files are read a record at a time and only the rows and columns used are kept; the same start peaks at 183 MB, with identical output (including the `/api/pool` payload). Checked: `npm test`.
- Not yet merged; after merge, the next deploy is the test (no memory notice from Render after it).

## Dec. 31, 2026 (branch `claude/affectionate-edison-09ee2u`): depth chart, playoff race and trade deadline on the free agents page
- Added (F60, DEC-042): each suggested team shows its record and playoff chance, and is marked "out" when eliminated; the team view shows its depth chart at the position; the page says the trade deadline has passed. Only the playoff race moves the order, a little, and only for depth players.
- Added (F61, DEC-043): a "Called in for a workout" list, read from the Yahoo feed's own text, and a workout moves that team up his list. The weight is judgement; coverage is partial.
- To do each season: look up the trade deadline and add it to `TRADE_DEADLINE` in `src/universe/20-pool.js`.

## Dec. 31, 2026 (merged as PR #19): new teams and possible returns listed apart
- Changed (F60, DEC-041): "Most likely teams" lists teams the player has not played for, then "Or back to" old ones. Going back counts for less for established players and after four weeks on no team.

## Dec. 31, 2026 (merged as PR #18): the teams most likely to sign each player
- New (F60, DEC-040): the free agent list has a "Most likely teams" column: up to three teams per player with their reasons, from injuries and roster gaps at his position, coaches and past teams, and headlines. A team opens its own view, which now shows signs of need.
- `teamNeeds` in `lib/fabric/pool.js` works it out from the roster files and injury report; it updates whenever those do. The same code is used by the test.
- Tested on 2026: the signing team was in the top 5 51% of the time for free agents (46% without needs, 16% by chance), 33% for practice-squad players (26%, 16%).

## Dec. 31, 2026 (merged as PR #17): every position, and who a team might sign
- New (F59): the Free agents page covers all eleven position groups, each with its own columns; each player has his team's (or last team's) helmet. Fixed: a team on its bye had its whole roster counted as released.
- New (F60, DEC-039): `?view=pool&fit=NYG&pos=QB`, an ordered list of who a team might sign, with the reasons: coaching ties, earlier time with the team, playing time, and headlines. `src/universe/21-fit.js` (score), `22-fitview.js` (view), `scripts/pool-fit.js` (fit and test).
- Tested on 2026 signings the fit had not seen: signed player in the top 5 48% of the time for active-roster signings (chance 7%), 42% for practice squads (chance 3%).
- The list has its own address, `/api/pool`; `/api/universe` no longer carries `pool`.
- Upkeep: `shared/staff.json` (coordinators, quarterbacks coaches) is researched by hand and dated; it must be updated after a staff change. `npm run pool-fit` rebuilds `shared/nfl_history.json` and `shared/pool_fit.json` once a year; change `FIT` and `TEST` in the script first.
- Not checked: Safari and Firefox. Missing posts: Chargers quarterbacks coach, Buccaneers defensive coordinator (Todd Bowles calls it).

## Dec. 31, 2026 (branch `claude/affectionate-edison-09ee2u`): roster moves and reported signings on the Free agents page
- New (F59, DEC-038): a "Recent moves" section (who joined, was released, or changed lists, by roster week, with the date a published snapshot first showed it) and a "Reported signing" label on a listed player whose name is in a headline that says he signed.
- `seasonMoves` and `stampMoves` in `lib/fabric/pool.js`; `claimsSigning`, `reportedSigning`, `poolMoves` in `src/universe/20-pool.js`; payload field `pool.moves`.
- First-seen dates start with the second data snapshot after this reaches `main`; earlier moves have only their roster week.
- The page of the entry below is on the hosted site (checked Dec. 31: 61 quarterbacks).

## Dec. 31, 2026 (branch `claude/affectionate-edison-09ee2u`): the Free agents page, quarterbacks first
- New (F59, DEC-037): `?view=pool`, a third view beside the command center and simulator. It lists quarterbacks on practice squads, released this season, or unsigned all season (`lib/fabric/pool.js`, `src/universe/20-pool.js`; payload block `pool`; sources `nflverse-players` and `nflverse-player-stats`).
- Checked: all test suites; the real nflverse files through the local server (61 quarterbacks: 15 practice squad, 9 released, 37 unsigned); in the browser at 1280 px and phone width.
- Not checked: Safari and Firefox; the page on the hosted site. The static page has no list until the first data fetch and rebuild after this reaches `main`; the hosted server builds it itself.
- Next: other positions. Add the position to `POSITIONS` and `STATS` in `pool.js`; the page's stat columns are the passing ones, so they need a set per position.

## Dec. 5, 2026 (branch `claude/kind-bohr-75erpe`, pull request #10): a follow-up headline was being hidden
- Found from the owner's question about Brock Purdy: Yahoo's later headline ("...announcement puts 49ers plans on hold", Dec. 5 00:23 UTC) was folded by `clusterNews` into its earlier one ("...to start at QB for the 49ers"), so the feed showed only the outdated headline. Fix: two headlines from the same publisher are never grouped (`lib/fabric/score.js`), with a test.
- Checked: `npm test` (103 fabric tests); the local server against the live feeds now lists the later headline.
- Still true: the report itself (not traveling, questionable for personal reasons) was a reporter's social post. Neither feed carried it by or crediting him; ESPN's feed at the time still had "good to go". The official injury file had no 49ers quarterback line yet.
- Seen in passing, not fixed: a headline naming only a player ("Brock Purdy gets good news ahead of pivotal Giants game") is tagged with the opponent only, because headlines are matched to teams by team words, not by player names.

## Dec. 4, 2026 (branch `claude/kind-bohr-75erpe`): faster updates
- New (DEC-036): `.github/workflows/rebuild.yml` rebuilds and tests the page every three hours and commits it; the page asks the server every 30 seconds when no game is live (was 2 minutes).
- Hosted site on Dec. 4 (its own health report): every public source ok except Open-Meteo (429; the National Weather Service backup answering); `odds-scores` and `odds-api` disabled there (no key on Render; DEC-027's two gates are still open), so no live scores and one line series in the line chart.
- Checked: `npm test` (102 fabric tests; a new test pins the workflow's rules); the workflow's two commands dry-run in the cloud session (full build with downloads, then all eight suites pass).
- Not checked: the workflow on GitHub itself; its first scheduled or manual run is the test.

## Dec. 4, 2026 (branch `claude/kind-bohr-75erpe`): reports from a named reporter
- New (DEC-035): feed items by or crediting Adam Schefter are marked as reports (`lib/fabric/reporters.js`), labelled in the feed, filterable ("Reports"), and listed in a team center when they speak to who is available. Reported claims only.
- The owner asked for ESPN's contributor page to be followed. It is not read: ESPN's terms and its network's refusal (empty HTTP 202 from the cloud session on Dec. 4).
- Checked: `npm test` (101 fabric tests, 538 command-center checks); the live ESPN and Yahoo feeds through the local server (both answered; no item by or crediting him at that moment); the labels and filter in a browser at phone width using two demo items marked as not real.
- Not checked: a real report arriving through a feed.

## Dec. 4, 2026 (branch `claude/kind-bohr-75erpe`): line movement chart
- New (DEC-034): "Line movement" in the game detail: the home team's win chance from the line over time, two sources, with numbered markers for items about either team. `src/universe/19-linechart.js`, `D.lineTrail` from `scripts/build.py`, `homeProb` kept by `normLines`.
- Checked: `npm test` (533 command-center checks, 12 new); the 49ers at Giants game at 1440 px and phone width, from the local server and from the static page (which has both line sources): no page errors, no overflow; pointer readout tried.
- Limits: news markers reach back only as far as the event record (about a week); two snapshot days (Nov. 28 and 29) are missing, so the chart shows a gap there; keyboard readout and Safari and Firefox not tried.

## Dec. 4, 2026 (branch `claude/kind-bohr-75erpe`, after pull request #4 merged): FantasyPros quarterback status
- New (DEC-033): a second FantasyPros API call writes `data/fantasypros/qb_status.json`; `D.fpStatus`; shown in the team center under the starter estimate, credited.
- Checked: `npm test` (eight `ok` lines; 18 new checks in `test/fantasypros_status.test.py`, 3 in the command-center suite); the derivation run on rows shaped like FantasyPros's own (taken from its public page for the check only, not committed) and viewed in the 49ers team center at phone width.
- Not checked: the real API answer. The key is a GitHub secret, so the first run of "Fetch FantasyPros data" after this reaches `main` is the test; its log prints the answer's field names.
- Also: a compiled Python cache file that had been committed by mistake in pull request #4 is removed.

## Last updated
- Date: 2026-12-02
- Branches:
  - `main`: milestone 1 (`8bd0cff`) and the M8 media center (`0523d28`), each merged on Nov. 21, 2026 as one squash commit; pull requests #1 to #3 from `claude/kind-bohr-75erpe` (Nov. 23: fixture pinning, public hosting, focus bar); then, on Nov. 23, one squash commit of the integration branch with the Nov. 22 work below (feed fix, panel layout, live check notes); a second on Nov. 23 (live-data heartbeat, honest game-event times, logo research, map helmets); a third on Nov. 23 (depth charts, player crosswalk, Sleeper trends); the feature-research docs (`a85f25c`, from the research session); a fourth squash on Nov. 23 (snapshot carry-forward, F01); a fifth on Nov. 23 (reliability batch: F31, F01 parts 3–4, F30); a sixth on Nov. 23 (more odds sources: line history, NWS stadium alerts, The Odds API adapter switched off until a key is set, what moved the odds); a seventh on Nov. 23 (model events in the feed, F22); an eighth on Nov. 23 (the panel layout's second review fixes); a ninth on Nov. 23 (the preview reads the owner's environment; The Odds API's first real call recorded); a tenth on Nov. 24 (the daily data fetch on GitHub Actions, DEC-021); an eleventh on Nov. 24 (both teams' win chances on the game cards); a twelfth on Nov. 25 (week rollover with recent finals; data fetch every 3 hours); a thirteenth on Nov. 25 (FantasyPros keeps only each team's top-projected quarterback); a fourteenth on Nov. 25 (quarterback names compared without suffixes); a fifteenth on Nov. 25 (NFL TV, DEC-022); a sixteenth on Nov. 25 (NFL TV skips live streams not yet started); a seventeenth on Nov. 25 (docs brought up to date; the refresh starts the data fetch itself, DEC-023); an eighteenth on Nov. 25 (`npm run refresh` asks for the fetch when the snapshot is stale); a nineteenth on Nov. 25 (ESPN's feed off on GitHub's servers, DEC-024); a twentieth on Nov. 25 (the status bar no longer counts switched-off sources as degraded); a twenty-first on Nov. 25 (quick answers after a restart; Render skips data-only commits, DEC-025); the NU-018 research docs (`841ef60`) and a twenty-second squash on Nov. 26 (player availability history, F56, DEC-026); a twenty-third on Nov. 26 (licensed live scores, F57, DEC-027, off until the key is set on Render); the box-score game view (F58, DEC-028) on Dec. 2, from another session; the "no live scores" game label on Dec. 2; plus the daily data refresh, the data fetch and the FantasyPros job. Commit hashes quoted elsewhere in these docs belong to the branch histories they came from.
  - `worktree-nfl-universe` (worktree `.claude/worktrees/nfl-universe`): integration branch for the next milestones; kept in step with `main`.
- Commit: see `git log -1` on each branch.

## Dec. 2, 2026: games past kickoff say when the site has no live scores (on `main` since Dec. 2)
- Why: on Nov. 26 the owner saw the hosted site show CHI at DET as not started, tagged "not updated", during the game. The hosted site has no live scores until Gates A and B of F57 are done (checked again on Dec. 3, 02:59 UTC: the score source was still off for a missing key), but nothing on the page said so.
- What: `liveScoresOff` (01-data.js) says whether any live-score source is on; with none, or on a saved snapshot, a game past kickoff is tagged "no live scores" with the reason, the Games footer says so, and the game panel explains it. The game panel's "The game has not started" is kept for before kickoff only.
- Checked: `npm test` (95 fabric tests, 365 page checks, layout 147, engine, MCP); browser against a local server set up like Render, with the page's clock moved past a kickoff. Branch `live-off-label` (worktree `.claude/worktrees/live-off-label`), merged into the integration branch and released to `main` on the owner's "Merge and push".

## Nov. 29, 2026: box-score game view (on `main` since Dec. 2)
- DEC-028, backlog F58: records and line score in the game drawer's header; Summary, Box score, and Forecast and odds tabs. Data on the owner's computer from ESPN's game summary (`normalizeSummary` now keeps the box score; `cleanGameDetail` at the server's boundary). Tests: fabric 95, page 351 checks, layout 147, all passing; ten deliberate breakages all caught. Checked in the browser on the real PHI at DAL game at 1440 px and 375 px.
- Phase 2 (hosted site and published page from nflverse play-by-play) not started.
- Note for checks: the preview pane now runs the server from the main folder. To see the integration branch, use a temporary launch entry that runs `cd <worktree> && exec node server.js`.

## What is left (Nov. 25, 2026)
Checked against the repository, GitHub's run history and the live sources on Nov. 25, 2026, 16:45 UTC.

**Reliability (do first)**
1. **GitHub is skipping the scheduled data fetch.** No scheduled run from Nov. 24, 18:48 UTC to Nov. 25, 17:20 UTC (seven 3-hour slots). Today's source check (due 11:41 UTC) and FantasyPros run (due 08:10 UTC) had not started by 16:43 UTC either. This morning's refresh kept the 05:23 UTC snapshot from a run started by hand. **Fixed (DEC-023, on `main`):** `npm run refresh` first pushes a fetch request to `main` when the snapshot there is over 8 hours old, which starts the data fetch and FantasyPros at once, and waits for the snapshot. Tested live on Nov. 25 (snapshot on `main` 17 seconds after the request). First use by the 4:35 AM refresh: Nov. 26; check its report.
2. **ESPN's headline feed refuses GitHub's servers** (since Nov. 24 evening): ESPN's CloudFront answers them HTTP 202 with no content, whatever the request looks like; Render and the owner's Mac read it normally. Fixed and on `main` (DEC-024): switched off in the three GitHub workflows with the reason shown, never worked around; the published page's headlines then come from Yahoo and the curated news until another source that GitHub can reach is added (F54). Issue #5 closes when the source check next passes.
3. ~~FantasyPros file on `main` still lists free agents~~: rewritten by the live test's run on Nov. 25 (32 teams).
4. **Old worktrees on disk**: `agent-ad1ce008d0e55eb4f`, `agent-adaeb813e8038ab4d` (both merged Nov. 21) and `panel-layout` (taken by hand Nov. 23). Remove them with the owner's OK.

5a. **Render cold starts** (DEC-025, on `main`): the server answers the page within 6 s while slow sources load, the page asks again within 15 s, and data-only commits no longer redeploy Render. The owner stays on Render's free plan. To see after the merge: a cold start on Render, and a data fetch commit that Render skips.

**Checks that need a real game**
5. Follow a game from kickoff to final with the heartbeat: kickoff and score events without the "~" estimate mark, the helmets' live pulse and score, and a full slate on the map. Next chance: the Thanksgiving games, Nov. 26.
6. NFL TV during a live press conference was seen once on Render (Jaguars, Nov. 25); the claude.ai copy has not been opened inside the real viewer.

**Features (order in `FEATURE_ROADMAP.md`)**
7. Phase 1 left: F35 honest uncertainty, F17 injury claims, F40 daily digest then F09 feeds and calendars, F20 live playoff odds (after the game check), F23's sparkline and anomaly flags.
8. Phase 2: F05 forecast ledger, F07 one simulation state, F08 alerts, F06 and F34; F04's split of division and Super Bowl chances. F02 ("What does my team need?") is on hold: the owner said "Not now" on Nov. 25.
9. Live news on the front page (owner asked on Nov. 25, World Monitor style): NFL TV covers video; a fuller live news panel with more sources was proposed and not yet chosen (backlog F54).

**Owner decisions**: see "Decisions waiting on the owner" below.

**From the data-universe research (NU-018, Nov. 25 evening; docs only)**
10. Fixes found, not made (code or contract files): (both fixed Jan. 1, 2027, DEC-061:) snowfall shown about 2.5 times too small (`lib/fabric/adapters/public.js` divides inches by 2.54 again); Buffalo's stadium coordinates are the old stadium's and `neutralSites` lacks the 2026 international venues (`shared/teams.json`, orchestrator); the FantasyPros call passes a `scoring` parameter the projections endpoint does not have (check what the stored points mean); pin the nflfastR model version before storing EPA or win probability (every season was recalculated on Nov. 25).
11. F55 Gate A (contracts), answered by the research: OverTheCap's terms bar "any systematic retrieval ... to create or compile any database" without express written consent and allow personal use only; they offer an embed for single figures and licences on request. nflverse's contracts are scraped from OverTheCap's pages. So: ask OverTheCap for permission, use its embed, or keep contracts local (registry, "OverTheCap").
12. Flagged, not urgent: NFL.com's terms (§8) allow links only to its home page without permission; `data/news.json` holds one NFL.com article link and NFL TV links the NFL Channel page (FEATURE_RESEARCH open question 6 already raised deep links).

## Nov. 26, 2026: licensed live scores for the hosted site (F57, DEC-027), on `main`, off until the key is set
- **Why.** During GB at LAR (Nov. 25 ET) the hosted site showed 0–0 "not updated", while the owner's local server followed the game every 20 s from ESPN. This is by design: Render serves public sources only (DEC-018), and ESPN is for local use only (DEC-006). The owner said "Yes, plan it", then "Yes, build it".
- **Where.** Built on branch `f57-live-scores` (worktree `.claude/worktrees/f57-live-scores`), from `worktree-nfl-universe`; merged into the integration branch and released to `main` on Nov. 26 after the owner's "Merge and push". The hosted site shows no live scores until Gates A and B below are done.
- **What it does.** Plan, with an "As built" section: `PLAN_LIVE_SCORES_PUBLIC.md`.
    - New source `odds-scores` (The Odds API `/scores`). It is on only with `ODDS_API_KEY` and `LIVE_SCORES=odds-api`, which `render.yaml` sets for Render only.
    - It calls only inside game windows: every 30 s, slower as credits fall, paused under a 500-credit reserve. One `daysFrom` call collects each final.
    - Cards say "Live" or "In progress" with a "no clock" tag and when the score was checked. The win chance stays pregame, labelled so. The simulator tab uses only finals from it.
    - The public snapshot refuses these scores, and the snapshot scripts keep the source off.
- **Checked.**
    - `npm test`: 94 fabric tests, 343 command-center checks, the engine, layout and MCP.
    - Browser: a stand-in `/scores` feed (no key, no credits) with the fabric's clock set to Thursday 19:10 UTC.
    - An independent review found one blocking bug (saved events replayed into a snapshot), five risks and five smaller points. All are fixed with tests except two, left as they are with the reasons in the plan: a same-origin check on `/api/live`, and a direct test of the simulator tab's `applyFeed`.
- **Not done; the owner's steps.**
    - Gate A: buy The Odds API's 20K plan ($30 a month).
    - Gate B: add `ODDS_API_KEY` by hand in Render's Environment settings. Render ignores `sync: false` on an existing Blueprint.
    - Then the first real game window checks the plan's §1 unverified items: lag against ESPN, score format, overtime and how finals appear.

## Nov. 25, 2026 (evening): NFL data and API universe research (NU-018, docs only)
- New folder `docs/research/nfl-data-universe/`: blueprint (`NFL_API_UNIVERSE.md`), catalog of 369 source records, a 334-row comparison matrix, architecture (pipeline, dependency graph, canonical tables, refresh intervals, security), recommended stacks and a cost model from $0 to $1,000+ a month, backup chains for 45 data categories, derived-metric recipes, gaps, and the research log; the ten track reports and two verification reports are in `tracks/`.
- How: ten read-only research agents (one per domain), then two verification agents on the claims most at risk; a usage limit interrupted the first session, and the merge and verifications were finished in a second session the same evening. No code changed.
- Main findings for this project: nflverse is a republisher (depth charts are ESPN's data since Aug. 3, 2025; Next Gen Stats scraped from the NFL's site; contracts scraped from OverTheCap; Sleeper and other ids from GPL DynastyProcess data); Sleeper's terms changed on Nov. 17, 2026; `nfeloqb` has no licence; the official NFL podcast feeds forbid text and data mining; FOX Sports' RSS is a lawful second national headline feed; The Odds API's `/scores` gives licensed live scores at $30 a month. The registry was updated to match.
- Not verified: GitHub runners' access to FOX, Bluesky and GDELT; FTN's API price; Polymarket US terms; vendor latency (documentation only). Each is marked UNVERIFIED in the catalog.

## Nov. 25, 2026: player availability history (on `main` since Nov. 26)
- **Rules:** health-data rules approved by the owner as DEC-026: official designations only, no diagnoses, no labels about a player, not a model input.
- **Data:** `lib/fabric/availability.js` plus small additions to the nflverse games, injuries and rosters adapters. Each listed player gets a week-by-week history (`history`), and each team a reserve list (`reserve`); `lib/contract.js` checks both. No new downloads: the files were already fetched.
- **Page:** the team drawer shows a strip of letters per player, the "listed out or on a reserve list in N of M games" count, the latest listing on the report, and an "On reserve lists" section.
- **Checked:**
  - `npm test` passes (81 fabric tests, 328 interface checks, 147 layout checks, MCP, engine).
  - Real sources through a server on port 3056: 201 of 201 listed players with a history, 34 of them joined by name; contract clean.
  - The browser at 1440 px and 375 px, with no horizontal scroll.
  - The published page shows the history only once the next data fetch writes a snapshot with this code.
- **Not built yet:**
  - snap share after a return;
  - past seasons;
  - an MCP tool;
  - team totals;
  - the injury-factor backtest (M4).

## Nov. 25, 2026: NFL TV (on `main`)
- Panel `tv` (`src/universe/16-tv.js`), fabric source `youtube-reel`, payload `media.reel`, the page policy's `script-src` gains `https://www.youtube.com` (DEC-022). Tests: fabric 73, page 320 checks, layout 147, all passing; eleven deliberate breakages of the new code all caught.
- Checked in the browser on localhost: muted autoplay, skipping and remembering refused videos, links when none can play, tap to play on a phone-width screen, pause when scrolled out of view.
- Owner decisions (YouTube API Services policies, DEC-022): a privacy-policy agreement that says the page uses YouTube API Services (III.A.2), and Made for Kids checks for embedded videos (III.E.4.j, needs a YouTube Data API key). Both apply to the media panel's player since M8 as well.
- Render (checked after the merge): five of twelve played, the same four refused and skipped, three were live streams scheduled for later that left the panel waiting. Fixed and on `main`: scheduled streams go last in the reel, and the page skips one that has not started after 12 seconds on screen.

## Nov. 23, 2026: daily refresh unblocked (branch `claude/kind-bohr-75erpe`, on `main` via pull request #1)
- The Nov. 23 refresh did not commit. Running `npm run refresh` by hand showed why: the MCP and command-center suites checked the synthetic fixtures' matchups against the live build, and Sunday's results turned those matchups into played games.
- Fix: both suites now pin the engine's season data to `test/fixtures/engine-data.js` (the Nov. 22 build; `NFLU_ENGINE_DATA` for the MCP server). See `test/fixtures/README.md`. `test/run.js` still runs on the current data.
- Checked: `npm test` passes on the committed Nov. 22 data and on a fresh Nov. 23 build. The fresh build was not committed (five sources were unreachable from the cloud container), so the data on `main` is still Nov. 22 until the scheduled refresh runs with this fix merged.

## Nov. 23, 2026: public hosting prepared (branch `claude/kind-bohr-75erpe`)
- `render.yaml` plus server guards for public hosting (DEC-018): `/api/live` is off without the local scope, per-client API request cap, Render hostname allowed automatically. Tests added in `test/fabric.test.js`.
- Checked: `npm test` passes; the server was started with the hosted settings in the cloud container and served the page, `/api/universe` (public sources only), 404 on `/api/live` and 403 for a foreign Host.
- Not done: the deploy itself. It needs the owner's Render sign-in. Not verified on Render. (Since done: https://nfl-universe.onrender.com, redeployed on every push to `main`; checked Nov. 25.)

## Nov. 23, 2026: focus bar (branch `claude/kind-bohr-75erpe`)
- New `src/universe/05-focus.js` and a focus bar under the top bar: NFL, then conference, division and team. The choice is in the URL (`?focus=AFC`, `AFC-EAST`, `NYG`) and narrows the map (teams outside are dimmed; the geographic map frames a division or team), the feed, the ticker, this week's games, the teams panel and media. Items with no team tag are left out while a focus is on. The team center has a "Focus on this team" button.
- Not narrowed by focus: the "What is happening in the NFL?" brief, system health and the simulator view.
- Checked: `npm test` (217 command-center checks, 20 of them new) and a browser run at desktop and phone widths against the local server.

## Dec. 4, 2026 (branch `claude/kind-bohr-75erpe`, pull request #4): merged with `main`; likely starting quarterback
- `main` was merged into the branch (21 conflict regions; `main`'s version kept wherever the two overlapped). The branch's decisions are now DEC-029 to DEC-031.
- New: who is likely to start at quarterback (DEC-032): `scripts/qb_starter.py`, `data/qb_starter_model.json`, `D.qbStart`, shown in the team center and the simulator's reasoning panel. Not a model input.
- `test/run.js`: the line-move check on `main` picked the first game with a mid-range line; once that game's home team was locked in or out the check failed (it did on Dec. 4 data). It now picks a game whose home team's playoff chance is open.
- Checked: `npm test`, seven `ok` lines, on a full build of Dec. 4 data; the merged page and the 49ers team center in a browser at 1440 and 390 px, no page errors or overflow.
- Not checked: the estimate in its `final` phase on live data (no team's final report was in at build time); whether weighting the quarterback adjustment by it would help (no backtest yet).

## Work from branch `claude/kind-bohr-75erpe`, merged with `main` on Dec. 4, 2026 (entries as written on the branch; decision numbers updated)

### Nov. 23, 2026: weather and the cloud refresh fixed (branch `claude/kind-bohr-75erpe`)
- Cause and fix in DEC-029: hosts allowed on the cloud environment, the refresh now goes through the proxy, and `nws` (National Weather Service) backs up Open-Meteo.
- Checked: `npm test` (39 fabric tests, 3 new); `npm run refresh` in the cloud container: nflverse, both RSS feeds, curated news, YouTube (127 videos), podcasts (18) and `nws` all ok; Open-Meteo down with "answered 429"; the one unfinished outdoor game carries a National Weather Service forecast.
- Not checked: the backup with several games at once (only one outdoor game was left this week), an international game, and the scheduled task's own next run.
- Where the daily refresh runs is now known: the cloud scheduled task "NFL simulator daily refresh", 4:35 a.m. Eastern, in the Default cloud environment.

### Nov. 23, 2026: focus follow-ups (branch `claude/kind-bohr-75erpe`)
- The brief ("What is happening...") now answers for the focus: every ranked line is looked for inside it, and the button and title name the scope.
- Map labels no longer sit on each other or on count badges (`placeLabels` in `07-layers.js`); a focused division is always zoomed far enough to be labelled.
- Checked: `npm test` (227 command-center checks) and a browser look at the NFC East.
- Four streams dispatched to agents in worktrees: see `docs/AGENT_COORDINATION.md`.

### Nov. 23, 2026: tiebreakers and calibration merged (branch `claude/kind-bohr-75erpe`)
- S-A: net points in common games (division ties) and in conference games (wild-card ties) are now applied in their official positions. Net touchdowns stays skipped. Same-seed results on the real season were identical before and after over 600,000 seasons; not checked against nflseedR.
- S-B: `scripts/calibration.py` (`npm run calibration`, test in `npm test`) scores saved forecasts against results with a date-level leakage rule. Real run: 11 games, too few to read anything from.
- Follow-up done by the orchestrator: `scripts/snapshot.js` now saves every remaining game's home-win chance in each mode (`probs`), and the calibration script scores those as `model: <mode>` series. Before this, snapshots held only the sportsbook probability.
- `npm test` now has six `ok` lines (late tiebreakers and calibration added).

### Nov. 23, 2026: time machine merged (branch `claude/kind-bohr-75erpe`)
- S-C: "Replay the feed as of" control in the left rail and `?asOf=` in the URL (DEC-030). New `src/universe/18-history.js` and `scripts/event-archive.js`; the build embeds `D.eventArchive`.
- Checked after merge: `npm test` (42 fabric tests, 296 command-center checks) and a browser look at a replay combined with a focus. Not tested: Safari and Firefox date inputs.
- The brief and the team drawer still list current events during a replay; the banner says so.

### Nov. 23, 2026: intelligence depth merged; all four streams integrated (branch `claude/kind-bohr-75erpe`)
- S-D: watchlist stars, a bell with in-page alerts, a "What changed" panel and conflicting injury reports side by side (DEC-031). New `src/universe/17-watch.js`.
- Merge conflicts were the two expected appends (CSS and tests); both blocks kept.
- Teams table on wide screens now shows abbreviations only so every column fits.
- Checked after the last merge: `npm test`, six `ok` lines (42 fabric tests, 365 command-center checks, 65 calibration checks); the page at 1440 and 390 px with a focus, a starred team and the simulator view: no page errors, no horizontal overflow.
- Not exercised: an alert raised by a real poll (alerts were driven through the store), a real two-source injury conflict, screen readers, Safari and Firefox.
- Open: add a disagreeing injury to `test/fixtures/make-fixtures.js`; a replay marker in the brief and team drawer; compare tiebreakers with nflseedR; the hosted Render site is unverified.

### Repository reality
- Stack: plain JavaScript page built into one HTML file, dependency-free Node server, standard-library Python build, numpy only for offline evaluation.
- What runs: `npm start` serves the page and the APIs on http://localhost:3000 (this machine only). The page opens on the command center; `?view=sim` is the original simulator.
- No Sleeper code. The FantasyPros fetch has never run.
- Tests: `npm test` runs four suites: engine and feed parser, 37 data-fabric tests, 4 MCP tests, 197 command-center checks. All pass on the integration branch, and the fabric and interface suites were each checked to fail against deliberately broken code.

## Repository reality (Nov. 25, 2026)
- Stack: plain JavaScript page built into one HTML file (about 710 KB with the embedded data), dependency-free Node server, standard-library Python build, numpy only for offline evaluation.
- What runs: `npm start` serves the page and the APIs on http://localhost:3000 (this machine only; the preview pane uses 3001 when 3000 is taken). The page opens on the command center; `?view=sim` is the original simulator. Public copies: the hosted server on Render (https://nfl-universe.onrender.com, public sources only, DEC-018) and the static page on claude.ai, rebuilt by the daily refresh.
- Sleeper: read-only trending adds and drops (`sleeper-trending`); no league access. FantasyPros: one call a day on GitHub Actions, only each team's top-projected quarterback committed. The Odds API: on, from the owner's Mac and the GitHub secret (DEC-019).
- Tests: `npm test` runs five suites: engine and feed parser, 5 MCP tests, 73 data-fabric tests, 322 command-center checks, 147 layout checks. All pass on `main` (Nov. 25).
- Scheduled jobs: the claude.ai daily refresh (4:35 AM Eastern); on GitHub, the data fetch (every 3 hours), FantasyPros (3:10 AM Eastern), the source check (6:41 AM Eastern) and the backup refresh (1:23 PM Eastern). GitHub starts them hours late or skips them (see "What is left").

## Built this session (integration branch)
- **Project operating system:** constitution in `CLAUDE.md`, `.claude/agents/` (12), `.claude/rules/` (6), and the living docs, all filled from evidence.
- **Contracts:** `shared/teams.json`, `lib/contract.js` (universe payload, public snapshot, game detail), synthetic fixtures.
- **Data fabric (`lib/fabric/`):**
  - Public sources: nflverse schedule, lines and injury report; Open-Meteo; ESPN and Yahoo RSS; curated news.
  - Local-only sources: ESPN JSON (DEC-006).
  - Breakers, last-good caches (separate per scope), events with first-seen times, injury-report comparison, headline clustering.
  - API: `/api/universe`, `/api/health`, `/api/game/<id>`, `/api/team/<abbr>`.
  - Public daily snapshot and event record in `data/fabric/`.
- **Command center (`src/universe/`):** map (geographic, divisions, intelligence), 17 layers, URL state, time ranges, intelligence feed, games strip, ticker, team and game panels, system health, rule-based brief, simulation in a Web Worker (20,000 seasons, 100,000 on request).
- **MCP server (`mcp/`):** 14 read-only tools over stdio.
- **Server hardening:** localhost binding, Host check on the API, malformed-request handling, `<` escaped in embedded data.

## Nov. 23 (on `main`): depth charts, player crosswalk, Sleeper trends
- New public sources `nflverse-depth`, `nflverse-rosters`, `sleeper-trending` (registry rows with terms and Nov. 23 checks). Injured players get starter or backup from the current depth chart; each team panel shows its players among Sleeper's 25 most added and dropped (24 hours), credited to Sleeper.
- Checked: real sources in a fresh run (4.3 s; contract and public-snapshot checks clean; 142 of 143 injured players matched by id; all 50 trending players named); the Raiders panel in the browser.
- Not done: an MCP tool for the trends; the depth charts shown as charts (only used for starter labels so far); the 80 MB depth file has not been tried from the cloud refresh, which already could not reach some sources.

## Nov. 23 (on `main`): helmets on the map
- New default layer on the geographic map: on a game day both teams' helmets at the stadium, facing each other; live games pulse and show the score; teams not playing are at home. Our own helmet drawing in team colours (club logos are not openly licensed: `NFL_DATA_SOURCE_REGISTRY.md`). Code: `src/universe/07-helmets.js`; the page's team entries now carry the second colour (`alt`).
- Checked in the browser on Nov. 23 with the Monday night game (CIN at WAS, before kickoff): the pair stands in Landover, MD, in the right colours on dark and light backgrounds, at least 16 px wide on a 375 px phone, with no horizontal scroll. Not yet seen: a live game's pulse and score, and a full Sunday slate (crowding in the Northeast).
- Tests: 13 new page checks (today's games, colours, sizes, saved layers).

## Nov. 23 (on `main`): the two live weaknesses
- **Heartbeat:** the server now checks on its own (`startWatch` in `lib/fabric/index.js`, started by `server.js` where the live scoreboard is read; `FABRIC_WATCH=0` turns it off): every 20 seconds during a game window (a game in progress, or one due within 15 minutes and not over), every 5 minutes otherwise. Scores and game events stay current with no page open.
- **Honest game-event times:** a kickoff or score is known only to have happened between the last data that did not show it and the first that did. Kickoffs are dated by the scheduled kickoff when it falls in that gap. A gap over two minutes marks the time as an estimate (`data.tsEstimated`, `data.between`), shown with a "~" and the gap on hover.
- **Merged scores:** when the change between two looks could be more than one score, the event reads "Score update: …" instead of naming one scorer.
- Tests: 2 new fabric tests and 1 extended, 4 new page checks; each new rule was shown to fail against deliberately broken code.

## Nov. 22 (integration branch; on `main` since Nov. 23)
- **Feed after a fresh start:** items with no time of their own that were already there when a server started (injury statuses, line moves, weather flags) used to show as brand new and bury real headlines. They are now marked `data.beforeWatch`, listed last as "before <time>", and left out of the ticker and the brief.
- **Panels that move, hide and resize:** merged here from `worktree-panel-layout` (see "Panel layout" below), reviewed and fixed.
- **Live game window, first check (Nov. 22, 1:12 pm ET, seven games in the first quarter):** the server's payload, the page and `/api/live` all showed every game in progress with score, clock, down and distance and ESPN's win probability. The page showed LIVE, live scores on the map and the games strip, and kickoff and score events in the feed. The game panel showed the live chance used by the simulation next to the page's own in-game model (KC 93% from ESPN, 96% from ours). Two weaknesses: (1) the server refreshes only when asked, so after a quiet spell its first answer is the old data, labelled stale, and kickoff and score events take the time the server noticed them, not when they happened; (2) several scores between two checks become one score event. ESPN and nflverse disagree on two kickoff times (PIT at PHI, JAX at NYG); ESPN's were right.

## Media center (M8), on `main` since Nov. 21 (`0523d28`)
- Official YouTube channels of the NFL and all 32 teams (evidence level recorded per team in `shared/teams.json`), six official NFL podcasts.
- Media panel with latest videos, live-page links and podcast players; videos in team and game panels; Video map layer.
- Checked in the browser: an official press conference played in the page; a podcast kept playing through panel redraws; YouTube's live-stream embed does not work, so live is a link (DEC-017).
- Independent review: all findings fixed.
- Published copy (claude.ai artifact): the viewer blocks outside images, players and audio, so the page now detects the refusal and shows videos and episodes as links that open on YouTube or the episode page. Merged into `main` on Nov. 21, 2026, so the daily republish keeps it; also published by hand as version 20. Not yet seen inside the real viewer (the browser pane was not signed in to claude.ai); checked in a local copy under the same kind of policy.
- Ten team channel ids rest on directory listings plus feed content (ATL, CAR, CIN, CLE, GB, IND, MIN, NYJ, PHI, TB); a quick manual check from each team's website is worthwhile.

## Panel layout (Nov. 22; reviewed; on `main` since Nov. 23)
- Checked with the focus bar after merging it in (Nov. 23): focus and panels work together at 1440 px and 375 px wide, no horizontal scroll; all five test suites pass (222 command-center and 128 layout checks).
- Independent review: nothing blocking; four non-blocking findings, all fixed and checked in the browser. The top bar covered the drawer's close button when it wrapped; it now rises above the drawer only while the Panels menu is open. Resize handles made the columns scroll; they now sit inside their panel. A drop could land in the scrolled-away part of the left column; drops now use the zone's visible part. The menu stayed open behind a player or drawer; focus leaving it now closes it. Four source checks guard these (128 layout checks).
- Left open from the review: no DOM-level tests of the page side (hiding, held renders, tabs, drag and resize handlers); a second touch on a resize handle adds a second set of listeners; divider arrow keys still change the saved share at the column's limits.
- Re-checked by the orchestrator in the browser at 1440 px and 375 px wide: hide and show, menu and header-drag reordering, keyboard and mouse resizing, the divider, reload persistence, phone tabs without horizontal scroll, Reset layout, and `?view=sim`.
- What the viewer can do:
  - move panels by dragging a header, or with the grip and arrow keys;
  - hide and show panels, and reorder them, from the Panels menu in the top bar;
  - resize panels from the bottom and right edges (arrow keys too; double-click resets);
  - drag the divider between the map and the panel column (wide screens);
  - reset everything with Reset layout.
- How it works:
  - Wide screens have three zones: left column, panel column, bottom row. A zone wide enough for two or more 300 px columns becomes a grid, where panels can span columns.
  - Phones keep the tab layout; the tab order is kept separately and hiding applies to both.
  - Hidden panels are not drawn until shown again. One panel always stays shown.
  - Saved per browser as `layout` in `nflu-v1`, sanitised against the known panel ids. Blocked or broken storage gives the defaults.
- Code: `src/universe/17-layout.js` (pure logic plus the page side), with small changes to `06-panel.js`, `15-shell.js`, `99-boot.js` (one line), the CSS and the shell markup.
- Tests: `test/layout.test.js`, 124 checks at hand-back (128 after the review fixes), now part of `npm test`. Eight deliberately broken copies of the logic were each caught.
- Checked in the browser pane, against the local server with real data:
  - at 1440 px: drag reorder across zones, hide and show, height and width resize, divider, keyboard moves, reset, survival across reloads;
  - at 1100 px: the divider stops at its limits;
  - at 375 px: tabs follow the order and the hidden panels, no horizontal scroll;
  - `?view=sim` is unchanged.
- Not checked: touch dragging on a real tablet; the published claude.ai copy.

## Reviews
- **Data fabric:** independent review found 3 blocking and 9 non-blocking issues. All fixed; the tests now include negative cases checked against deliberately broken code.
- **Command center:** independent review found 3 blocking and 8 non-blocking issues, plus tests that passed broken code. All fixed and merged:
  - by the orchestrator: build escaping (`d7cfad3`), final-game times, the sportsbook label;
  - by the frontend agent (`c5e93fd`): honest live status, mode labels, robustness, focus, ticker, deep-run race, labels, accessibility, and 104 checks.
  - One accepted leftover: a synthetic fixture payload can still show a live dot (development only; fixtures never reach the real page).

## Checked in the browser (Nov. 21, real data through the local server)
- **Desktop 1440 px:** the full layout; brief with 10 findings; Giants deep link (69% playoffs from 20,000 seasons); game detail with the win-probability chart; simulator view intact with its live feed.
- **Phone 375 px:** no horizontal scroll. Snapshot-then-live status works.
- **In-progress games:** first seen on Nov. 22 (see above).

## Open items
- Team labels collide in the Northeast; Network and Schedule map modes and History are placeholders.
- The page is about 710 KB (no minification; the snapshot is embedded).
- Not built yet: depth charts in injury weights beyond the quarterback; player canonical ids (candidate crosswalk is GPL data, owner decision); net touchdowns as a tiebreaker (no touchdown model for unplayed games); sportsbook futures.
- Not verified: a full game from kickoff to final (only the first quarter, Nov. 22); touch dragging of panels on a real tablet; the claude.ai copy inside the real viewer.
- Verified since: the project's agents and rules load in a session opened in this worktree (Nov. 25: the 12 agents are offered and the rules are read); the daily refresh runs as a claude.ai routine and the data fetch on GitHub Actions (DEC-021).

## Decisions waiting on the owner
1. Language-model provider and cost ceiling, or none (DEC-009). Gates F11, F12, F13.
2. YouTube API Services policies (DEC-022): a privacy policy that visitors agree to and that says the page uses YouTube API Services (III.A.2), and Made for Kids checks of embedded videos (III.E.4.j, needs a YouTube Data API key). They apply to the media panel's player since M8 and to NFL TV.
3. Official club news feeds (F14): write to the clubs for permission, link to club home pages only, or drop.
4. Sleeper "my league" (F18): whether to connect a league, read-only and local.
5. Storing Web Push subscriptions (F10 stage 2, F39).
6. Removing the three finished worktrees (see "What is left").
7. nflverse datasets whose upstream owners restrict reuse (NU-018): whether the public snapshot keeps depth-chart starter labels (ESPN's data via nflverse) and the Sleeper-trend names resolved through weekly-roster ids (from GPL-3.0 DynastyProcess data). Options: keep with attribution, keep only derived labels, or resolve from other sources. Next Gen Stats, Pro Football Reference-sourced tables and OverTheCap contracts: local analysis only unless their owners allow more.
8. Sleeper's General Terms of Nov. 17, 2026 (§11.1, §11.3) require written consent for automated access, while its API page still says "free to use for non-commercial purposes": keep the trending block, ask Sleeper for written confirmation, or drop it.
9. `nfeloqb/qb_elos.csv`, read by every build, has no licence: ask nfelo, or switch to nfelo's licensed outputs or our own quarterback metric.
10. Licensed live scores on the hosted site (F57, DEC-027; plan `PLAN_LIVE_SCORES_PUBLIC.md`). Built Nov. 26 after the owner's "Yes, build it"; on `main` since the owner's "Merge and push" the same day. Steps left to the owner:
    - Gate A: buy The Odds API's 20K plan, $30 a month. The free 500 credits cover about 4 hours of game time a month.
    - Gate B: add `ODDS_API_KEY` by hand in Render's Environment settings.
- Settled since Nov. 23: The Odds API key (on the owner's Mac in `~/.zshenv` and as the GitHub secret `ODDS_API_KEY`, Nov. 25; DEC-019); where the server runs (Render, public sources only; DEC-018); where the refresh runs (claude.ai routine plus GitHub Actions; DEC-021); the FantasyPros key (GitHub secret, Nov. 25).

## Effects of the Nov. 21 merge (seen since)
- The daily refresh runs `scripts/fabric-snapshot.js` and the test suites, and the page it publishes opens on the command center with the public snapshot and its age, never ESPN data. Its workspace reaches only GitHub, so the snapshot now comes from the GitHub data fetch (DEC-021).

## Nov. 23, 2026: feature research (docs only, no code changed)
- New living documents: `FEATURE_RESEARCH.md` (baseline, competitors, open-source, technology and data research, scoring of 39 candidates, top 20, top 5, rejected ideas), `FEATURE_BACKLOG.md` (one entry per candidate), `FEATURE_ROADMAP.md` (P0–P2 and order).
- Found while researching:
  - The Nov. 23 refresh published a degraded public snapshot. Open-Meteo, both RSS feeds, YouTube and podcasts all failed with `fetch failed`, and the run overwrote the previous good data. There is no event file for Nov. 22. Backlog F01, fixed on Nov. 23 (see below).

## Nov. 23 (on `main`): more odds sources and what moved the odds
- Owner asked for more betting-odds sources, more news that moves odds, and a view of what moved them. Order: research (club news feeds, The Odds API terms, NWS: running), line history (done), NWS stadium alerts, The Odds API adapter (switched on by the owner's key), club news feeds where allowed, then model events (F22) and "what moved the odds" (F04).
- Line history (F23, first part): `lib/fabric/lines.js`; `lines` block in the payload and contract; the game panel lists it. Checked live on CIN at WAS. Tests: 3 new fabric tests, 3 page checks.
- A slip found only in the browser (the game panel referenced a variable outside its scope) was fixed; page-level browser tests remain backlog F33.
- NWS stadium alerts: `lib/fabric/adapters/nws.js`, source `nws-alerts` (public, 30 min, outdoor stadiums with a game within 2 days, 3 at a time; 4xx answers counted as outside coverage). `games[].alerts` in the payload and contract (public snapshot refuses alerts from local sources); the game panel's Weather section shows them first; feed events typed `weather`. Tests: 2 new fabric tests, page checks for `cleanAlerts`. Real call: 6 stadiums, none under an alert.
- Club news feeds (F14): all 32 clubs publish RSS, but every club's terms reserve the content; not wired without permission (registry section "Official club news feeds").
- The Odds API (F24, DEC-019): `lib/fabric/adapters/oddsapi.js`, source `odds-api`, off until `ODDS_API_KEY` is set (status "disabled" with a note saying so). `games[].market` (median across books, published) and `games[].books` (each book, local server only; the public-snapshot check refuses it) in the payload and contract; the consensus enters the line history and is carried by the snapshot for games not yet started. Credit floor 15, every 8 h plus the daily snapshot. The backup refresh passes the optional secret `ODDS_API_KEY`. Tests: 5 new fabric tests (key never in a URL, payload, cache file or error; floor; carry), 6 page checks; the panel checked in the browser with test values put into the page. Not yet run against the real API (no key). (Since: first real call Nov. 23 from the owner's Mac; on GitHub from Nov. 25, see below.)
- What moved the odds (F04 first part, DEC-020): snapshot version 2 (`probs`, `gaps`, `games`; about 8 KB a day); engine `changeWatch` and `explainChange`; "Why it moved" in the team panel (one extra blend simulation per page load, run when a team panel first opens); `why` per mover in MCP `get_what_changed`; the game panel's "Seen in the feed between two looks" for big line moves (checked on real data: CIN at WAS, four items). Tests: engine checks with an upset and a moved line in copies of the data (parts add up; own results within 1 point of both teams' change), 2 page-check groups, 1 MCP test; nine deliberately broken versions each caught. Until a version-2 forecast exists the panel says the saved one predates the figures. Not built: division and Super Bowl splits; the simulator page's card.
- First real runs (Nov. 25, GitHub): The Odds API ok (16 of 16 games with a consensus of 8 books; 485 credits left); FantasyPros ok (77 quarterbacks, 32 teams). Fix (on `main`): name suffixes ignored when comparing quarterbacks (`_plain` in `build.py`; the Chiefs were falsely flagged), `FA` dropped.
- FantasyPros (on `main`): key set as a GitHub secret on Nov. 25. `scripts/fetch_fantasypros.py` makes one call and writes only `data/fantasypros/qb_top.json` (top-projected quarterback per team, nflverse team codes, credited); `build.py` reads it; the workflow commits that file only; `.gitignore` keeps raw files out. 1 new fabric test (runs the Python script on a saved answer and the build function); eight deliberately broken versions, seven caught at first and the eighth after a check was added. The real API was first called on Nov. 25 (see the line above); the field names matched.
- Data fetch timing (on `main`; DEC-021 amended): every 3 hours, keep window 8 hours, `actions/cache` of `.cache/fabric/public`, `minIntervalMs` in `lib/fabric/source.js` (The Odds API 11 h), public runs drop book prices on arrival; FantasyPros workflow skips without its key. Tests: 2 new fabric tests and workflow checks; seven deliberately broken versions, all caught.
- Week rollover and recent finals (on `main`): `normalizeGames` returns `prev` and `next` weeks; the fabric rolls to the next week when every game of the schedule's week is final in the live feed or ESPN is on the next regular-season week; weather and NWS targets include the next week; ESPN games the schedule places in another week are not added; optional `recentFinals` in the payload and contract (public snapshot: public sources only); the page's `recentFinalGames`/`resultGames` count them in records and the simulation (matched by game id, never twice). Tests: 3 new fabric tests, 6 page checks; eleven deliberately broken versions, nine caught at first and two after checks were added; the leftover-games fix's own check was strengthened until it failed against the old code. Checked on real data: week 12 with 16 games, 14 with the sportsbook consensus, Washington's win counted (nflverse had scored it by then, so the live-feed rollover itself was exercised only in tests).
- Game cards show both teams' win chances (on `main`): `winSplit` in `10-games.js`, the game panel's sentence names both teams; 5 page checks; checked live in the browser on CIN at WAS.
- Daily data fetch on GitHub Actions (on `main` from Nov. 24; DEC-021): `.github/workflows/data-fetch.yml` (07:05 UTC, optional `ODDS_API_KEY` secret, commits `data/fabric/`); `npm run refresh` keeps a contract-valid snapshot under 4 hours old (`scripts/fabric-snapshot.js --keep-if-fresh 4`, with `main`, `keepHours`, `isFresh`). Found: the claude.ai refresh (a Cowork task) reaches only GitHub and package registries, which is why its Nov. 23 snapshot lost every non-GitHub source. Tests: 1 new fabric test; eight deliberately broken versions, seven caught at first and the eighth after the test was strengthened. Real run from the owner's Mac into a temporary folder: every public source ok, contract clean, The Odds API on (488 credits left), no book prices and no key in the file. The `ODDS_API_KEY` secret was added on Nov. 25.
- Panel layout, second review (on `main`): from `a6cd2b7` on `worktree-panel-layout`, taken by hand: pointer tracking that ends on a missed release, Escape cancelling a resize or divider drag, default spans with no empty column, map share up to 90% with the divider's value in range, the grab cursor; the top-bar and menu-focus parts were already in (first review, `1d36569`) and were left as they are. Checked in the browser at 1440 px: Escape and a missed release each put the width back and clear the resize cursor; a normal release saves. 141 layout checks.
- F22 model events (on `main`): `playoffMoveEvents`, `marketGapEvents` and `withModelEvents` in `01-data.js`; the comparison run now starts after the first simulation, and with an older forecast still gives each team's chance now. Model events are left out of the brief's top story, the map's breaking rings and the team panel's news list. Checked in the browser on real data: 11 playoff moves since Nov. 22 and 3 disagreements in the Model filter; clicks open the team and the game. Tests: 14 page checks; eight deliberately broken versions: six caught at first, a seventh after a check was strengthened; the eighth changes nothing (it removes a guard the data already makes unreachable).

## Nov. 23 (on `main`): reliability batch (F31, F01 parts 3–4, F30)
- F31 items 1–7: `/api/live` timeout, retry wait and shared request; the `public/` containment check; a Content-Security-Policy on the page (inline scripts by hash, worker from blob:, Google Fonts, YouTube thumbnails and player, podcast audio over https); the simulator checks live games (`cleanLiveGame`) and news links (`safeHttpsUrl`), times out and backs off its poll; dead `openLive` removed; focus-team figures dropped from command-center results. Item 8 (one constants table) left out.
- F01 parts 3–4: `.github/workflows/refresh-backup.yml` (daily 1:23 PM Eastern) runs `npm run refresh` only when today's has not run, commits, and keeps one GitHub issue labelled `data-refresh` when today's snapshot lost or carried two or more sources (`scripts/refresh-status.js`). It does not republish the claude.ai page.
- F30: `.github/workflows/source-check.yml` (daily 6:41 AM Eastern) checks every public source twice when something fails and keeps one issue labelled `source-drift`, closed when all pass (`scripts/source-check.js`).
- Checked: all five suites pass (6 new fabric tests, engine and page checks); nine deliberately broken versions each caught; in the browser with the policy on, the map, helmets, fonts, thumbnails, the simulation worker, the YouTube player and the simulator's live poll all work with no blocked-resource errors; both workflow files parse; both scripts ran against the real sources.
- Independent review: nothing blocking; five findings fixed. A hanging test could end the run as a pass, so the runner now gives each test 60 s and fails until the last one finishes. The status check now also reads the published `latest.json` and flags a refresh that wrote no fabric snapshot, so it works even if `runs.json` is not committed; on Nov. 23's real data it reports the five sources lost that day. The backup steps aside when the scheduled refresh lands meanwhile, never fails on a rebase conflict, and runs only from `main`. The source check compares contract messages without array positions and closes its issue only when the last check passed. Scripts are hashed with line breaks normalised, as the browser does. Two nits also fixed (a fetch that throws at once; apostrophes in links).
- Not yet: either workflow has run on GitHub (both are on `main` from Nov. 23; they can also be started by hand from the Actions tab). (Since: the source check ran on Nov. 24, 21:28 UTC, and opened issue #5 for ESPN's RSS feed; the backup refresh ran on Nov. 25, 02:37 UTC, about 8 hours after its time.)

## Nov. 23 (on `main`): the snapshot keeps a failed source's data (F01, parts 1 and 2)
- `lib/fabric/carry.js`: in the daily snapshot, a public source that fails for the whole run keeps its part of the previous published snapshot (headlines, weather, injuries, games, videos, episodes, fantasy trends), reported `stale` with its original `lastOk`, its true age and `carriedFrom`. Never from a local source, never older than 7 days; sources that only shape other parts (depth charts, the roster crosswalk) are not carried, and their parts fall back to the older rules.
- `scripts/fabric-snapshot.js` keeps a report of its last 60 runs in `data/fabric/runs.json` (ok, stale, down, carried, events added) and logs what it carried. The daily refresh must commit `data/fabric/runs.json` along with `latest.json` and the event file for the report to survive between runs.
- Checked: 2 new fabric tests (the merge, and the script end to end in a temporary folder), five deliberately broken versions each caught; a real run with Yahoo's feed made to fail kept 47 Yahoo headlines, shown stale.
- Parts 3 and 4 followed the same day (see the reliability batch below).
  - Small robustness and security fixes, listed in backlog F31.
  - The "Model" feed filter can never show anything: nothing emits `model` or `playoff_move` events (F22).

## Next actions
See "What is left" at the top of this file.

## Commands actually run (Nov. 21 session)
| Command | Result |
|---|---|
| `npm test` | Pass, 4 suites |
| `python3 scripts/build.py --reuse` | Pass |
| `node scripts/fabric-snapshot.js` | Public snapshot written, public sources only |
| Every API route against real sources (spare port) | 200s; bad ids 404; foreign Host 403 |
| MCP live stdio session | `initialize`, `get_source_health`, `get_injuries` answered from real sources |
| Browser pane: desktop and phone checks | As above |
| Deliberately broken validator, clustering, page escaping | Each caught by a test or a check |
