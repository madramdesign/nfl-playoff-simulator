# Integration Queue

| Item | Branch/worktree | Authoring agent | Review status | Checks | Merge status | Notes |
|---|---|---|---|---|---|---|
| Contracts, entities, build assembly (WS0) | `worktree-nfl-universe` | Orchestrator | Self-reviewed | `npm test` pass; fixture validates; `build.py --reuse` pass | Committed on integration branch (`8363f78`) | |
| Owner's bootstrap files (NU-005) | `worktree-nfl-universe` | Orchestrator | Self-reviewed | Claude Code support for `isolation` and `.claude/rules/` confirmed from docs | Committed on integration branch | Templates filled with real content |
| Data fabric (WS1) | `worktree-nfl-universe` | Orchestrator | Independent review: 3 blocking, 9 non-blocking findings, all fixed in `cef8e79` | `npm test` (engine + 25 fabric tests, negative cases verified against deliberately broken code); live run of both scopes passes the contract | Committed | |
| Command-center interface (WS2) | `worktree-agent-adaeb813e8038ab4d` at `c5e93fd` | Frontend | Diff read; independent review: 3 blocking, 8 non-blocking findings, all fixed | `npm test` with 104 interface checks (checked against 16 deliberate breaks); browser on real data at 1440 px and 375 px, before and after the fixes | Merged (`315c558`, `64525d6`) | |
| Project instructions and docs to `main` | `main` | Orchestrator | Self-reviewed | Docs and config only; no application code | See `CURRENT_STATE.md` | Owner asked for `CLAUDE.md` to be committed in the project root |
| MCP server (WS4) | `worktree-agent-ad1ce008d0e55eb4f` at `f1962b5` | MCP | Diff read: only owned files; no writes, fetches or code execution beyond loading the page's engine | `npm test` with 4 MCP tests; one live stdio session | Merged `ef668bc`; quarterback rule aligned in `aaef0b3` | |
| M8 media center | `worktree-nfl-universe` (agent branch `worktree-agent-adaeb813e8038ab4d` at `d0ee0fe` merged) | Orchestrator, frontend, researcher | Diff read; browser check of real playback; independent review: 3 blocking and 11 non-blocking findings, all fixed (`e2e607e`) | `npm test`: engine, 37 fabric, 4 MCP, 174 interface checks; podcast-survives-refresh and live links checked in the browser | Squash-merged into `main` as `0523d28` (owner approved, Nov. 21) | Staged tree identical to the tested branch; `npm test` passed in the main checkout |
| Integration branch into `main` | `worktree-nfl-universe` at `d72f306` | Owner approved (Nov. 21) | Staged tree identical to the tested branch | `npm test` (4 suites) passed in the main checkout before committing | Squash-merged as `8bd0cff` | Squashed so the ESPN-derived fixture from early in the session is not in `main`'s history (DEC-006) |
| Player availability history (F56, DEC-026) | `f56-availability` (worktree `.claude/worktrees/f56-availability`) at `3bcc6d2` | Feature-research session | Self-reviewed; each new rule shown to fail against deliberately broken code; no independent review yet | `npm test` (82 fabric tests, 331 interface checks, 147 layout checks) on the merged result; real sources through a local server (201 of 201 listed players with a history, contract clean); browser at 1440 px and 375 px | Fast-forward merged into `worktree-nfl-universe` (Nov. 25); released to `main` Nov. 26 | Renumbered from DEC-025, which the cold-start change had taken |
| Licensed live scores on the hosted site (F57, DEC-027) | `f57-live-scores` (worktree `.claude/worktrees/f57-live-scores`), branched from `worktree-nfl-universe` at `71475ab` | Orchestrator | Self-reviewed; independent review (qa agent): 1 blocking bug, 5 risks and 5 nits, all fixed with tests except the same-origin check suggested for `/api/live`, which is left out (`PLAN_LIVE_SCORES_PUBLIC.md`, "As built") | `npm test` (94 fabric tests, 343 command-center checks, engine, layout, MCP); browser check against a stand-in `/scores` feed (no key, no credits) | Fast-forward merged into `worktree-nfl-universe` (Nov. 26); released to `main` Nov. 26 (owner: "Merge and push") | Goes live only after Gates A ($30 plan) and B (key on Render) |
| Games past kickoff say when the site has no live scores | `live-off-label` (worktree `.claude/worktrees/live-off-label`), from `worktree-nfl-universe` | Orchestrator | Self-reviewed; the new rule shown to fail against deliberately broken code | `npm test` (95 fabric tests, 365 page checks, layout, engine, MCP); browser against a local server set up like Render | Fast-forward merged into `worktree-nfl-universe` (Dec. 2); released to `main` Dec. 2 (owner: "Merge and push") | Follows the owner's Nov. 26 report of the hosted site showing a game in play as not started |
| Phase 2 permanent record (NU-023; DEC-054) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test` (all suites) | Merged into `main` (owner approved) | A scheduled fetch after the merge; 14 days of the record matching the page |
| Playoff scoring, picks in a link, report card, team page, roster moves, type check (NU-032; DEC-070 to DEC-073) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review: 1 blocking and 8 smaller findings, all but one fixed, not reviewed again | `npm test`, `npm run test:browser`, `npm run typecheck`, rehearsal of January | Merged Jan. 2, 2027 | The first saved playoff forecasts about Jan. 15; settle the overlap with `nflverse-transactions` |
| Starter estimate and four dashboard fixes (NU-045; DEC-086) | `dashboard-fixes` | One session | Separate read-only review: 2 faults to fix and smaller edge cases, fixed with tests except one noted in `CURRENT_STATE.md`, not reviewed again | `npm test`, `npm run test:browser`, `npm run typecheck` | Merged Jan. 2, 2027 (owner: "Put it live") | The live pages after the merge |
| Referee and crew of each finished game (NU-044; DEC-085) | `data-coverage` | One session | Separate read-only review: nothing blocking, 3 small findings, all fixed with tests, not reviewed again | `npm test`, `npm run test:browser`, `npm run typecheck` | Merged Jan. 2, 2027 (owner: "Publish it") | The first data fetch on GitHub after the merge |
| Scenarios, Back button, finished games, digest, calendars and feeds, picture (NU-034 to NU-039; DEC-075 to DEC-080) | `claude/modest-ritchie-h5y8hw` (includes `nflverse-transactions`) | One session | Separate read-only review | `npm test`, `npm run test:browser`, `npm run typecheck`, rehearsal of January | Merged Jan. 2, 2027 (owner approved) | The first data fetch and rebuild on GitHub after the merge |
| One set of numbers, who is next, seasons over, quick jump, digest fixes (NU-040 to NU-043; DEC-081 to DEC-084) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review: 10 findings, 4 to fix before a merge; all fixed with tests where a test can hold them, not reviewed again | `npm test`, `npm run test:browser`, `npm run typecheck`, rehearsal of January | Merged Jan. 2, 2027 (owner approved) | Injury lines after the first data fetch; the simulator beside the front page during a game |
| Draft order, player pages, matchups, app, missing starters (NU-046 to NU-050; DEC-087 to DEC-091) | `claude/modest-ritchie-h5y8hw` | One session; the backtest by an agent | Separate read-only review: 9 findings, 4 to fix before a merge (wrong site for a swapped playoff game, old team named, last week's injuries called current, server memory); all nine fixed, tested where a test can hold them, not reviewed again | `npm test`, `npm run test:browser`, `npm run typecheck`, rehearsal of January | Merged Jan. 2, 2027 (owner approved) | Installing on a real phone |
| Dashboard fixes (DEC-066) | `dashboard-fixes` | One session | Separate read-only review: 9 findings, 8 fixed; the fixes were not reviewed again | `npm test`, `npm run test:browser` | Merged Jan. 1, 2027 (owner approved) | The injury index after the first data fetch |
| Season statistics (NU-031; DEC-065) | `data-coverage` | One session | Separate read-only review: 13 findings, all fixed with tests; the fixes were not reviewed again | `npm test`, `npm run test:browser` | Merged Jan. 1, 2027 (owner approved) | The first data fetch on GitHub |
| Playoff bracket (NU-030; DEC-063) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test`, `npm run test:browser`, rehearsal of January | Merged Jan. 1, 2027 | Look at it on Jan. 11 |
| Practice report through the week (NU-029; DEC-062) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test`, `npm run test:browser` | Merged Jan. 1, 2027 | Friday's and Saturday's columns appear by themselves |
| Roster moves: when a signing is over, and the rest of the second review (NU-033; DEC-074) | `nflverse-transactions` | One session | Fixes all six findings of a separate read-only review of `3a28658` and `fd524a4`, and its test gaps; these fixes are not reviewed again | all 27 suites with the type check, 53 browser checks, 45 deliberate breaks (every one that changes an answer is caught), and the page replayed over the 2024 to 2026 seasons with the list up to three days behind: 2 signings wrongly told as standing (16 before), both let go by a transaction the late list did not have yet and the rosters did not show; no false "Cleared waivers" | Merged Jan. 2, 2027 (owner approved) | |
| Roster moves: positions, steps on the way, re-signed, cleared waivers (NU-033; DEC-074) | `nflverse-transactions` | One session | The four smaller findings of the Jan. 2 review, fixed with tests; not reviewed again | `npm test`, `npm run test:browser`, `npm run typecheck` | Merged Jan. 2, 2027 (owner approved) | |
| Roster moves: whether a claim still stands, practice-squad signings, already theirs (NU-033; DEC-074) | `nflverse-transactions` (worktree `.claude/worktrees/nflverse-transactions`), with `main` of Jan. 2, 2027 | One session | Separate read-only review of the whole branch: 1 live fault, 3 rarer ones and a test gap, all fixed with tests, not reviewed again; 4 smaller findings left | `npm test`, `npm run test:browser`, `npm run typecheck` | Merged Jan. 2, 2027 (owner approved) | The next claim or practice-squad signing in the real file |
| Roster moves from nflverse transactions (NU-033; DEC-074) | `nflverse-transactions` (worktree `.claude/worktrees/nflverse-transactions`) | One session | Separate read-only review: 4 blocking and 4 smaller findings, all fixed with tests, not reviewed again | `npm test`, `npm run test:browser` | Merged Jan. 2, 2027 (owner approved) | See the Wentz claim once nflverse's next file has it |
| What my team needs (F02) and weather fixes (NU-028; DEC-061) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test`, `npm run test:browser` | Merged into `main` (owner approved) | A game window with live scores |
| Upkeep, MCP 2026-07-28, forecast accuracy (NU-027; DEC-058 to DEC-060) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test`, `npm run test:browser` | Merged into `main` (owner approved) | The first data fetch and rebuild on Node 24 with the locked actions |
| Phase 5 Data Health (NU-026; DEC-057) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test` (all suites) | Merged into `main` (owner approved) | The first data fetch that saves the job list, and the page built after it |
| Phase 4 corrections, past dates, traces, archive (NU-025; DEC-056) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test` (all suites) | Merged into `main` (owner approved) | The first daily forecast saved with its input hashes |
| Phase 3 checks, clocks, conflicts, labels (NU-024; DEC-055) | `claude/modest-ritchie-h5y8hw` | One session | Separate read-only review | `npm test` (all suites) | Merged into `main` (owner approved) | A live week of check reports before anything may be held |
| Phase 1 data rules (NU-022; DEC-053) | `claude/modest-ritchie-h5y8hw` | One session | Self-reviewed | `npm test` (all suites) | Merged into `main` (owner approved) | A real data fetch after the merge |
| Phase 0 repairs (NU-021; DEC-045 to DEC-049) | `claude/modest-ritchie-h5y8hw` | One session | Self-reviewed; independent review (qa): 0 blocking, 7 non-blocking and 1 nit, all fixed | `npm test` (all suites); guard replayed over 109 snapshots and 136 pages; trial build | Merged into `main` (owner approved) | First runs of the new workflows to be watched |

### Releases to `main`, Nov. 23 – Dec. 2, 2026
Each is one squash commit of the integration branch on top of the latest `main`, made on the owner's "Merge and push": the built page is taken from `main` and rebuilt with `build.py --reuse`, `npm test` passes on the result before the push, and `main` is then merged back so both branches hold the same files.

| `main` commit | What | Checks before the push |
|---|---|---|
| `51d632d` | Movable panels, feed fix for fresh starts, live check notes | `npm test` |
| `b005ba2` | Map helmets, live-data heartbeat, honest game-event times | `npm test` |
| `45de1af` | Depth charts, player crosswalk, Sleeper trends | `npm test` |
| `c82413f` | Snapshot carry-forward (F01 parts 1–2) | `npm test` |
| `4ac195f` | Reliability batch (F31, F01 parts 3–4, F30) | `npm test`, independent review |
| `8273924` | More odds sources and what moved the odds (F23, NWS, F24, F04) | `npm test` |
| `4e8a71b` | Model events in the feed (F22) | `npm test` |
| `90b8d07` | Panel layout: second review's fixes | `npm test` |
| `aacfd1c` | Preview reads the owner's environment; first real Odds API call recorded | `npm test` |
| `41b5c0d` | Daily data fetch on GitHub Actions; the refresh keeps a fresh snapshot (DEC-021) | `npm test` |
| `826b110` | Game cards: both teams' chances to win, favorite marked | `npm test` |
| `e8a88fa` | Week rollover with recent finals; data fetch every 3 hours | `npm test` |
| `e22830b` | FantasyPros: only each team's top-projected quarterback | `npm test` |
| `564ea6a` | FantasyPros: names compared without suffixes; free agents dropped | `npm test` |
| `e29dcd6` | NFL TV (DEC-022) | `npm test`; browser on localhost |
| `783c7b7` | NFL TV: live streams not yet started go last and are skipped | `npm test` (one rerun after a 25-second timer tripped under load); browser on Render after the push |
| `82bc0c6` | Player availability history (F56, DEC-026) | `npm test` on `main`'s data with the page rebuilt by `build.py --reuse` |
| `1b26df6` | Licensed live scores on the hosted site (F57, DEC-027), off until the key is set on Render | `npm test` on `main`'s data with the page rebuilt by `build.py --reuse`; independent review |
| `e47b3f1` | Box-score game view (F58, DEC-028) | Released by another session; see `CURRENT_STATE.md` |
| (this commit) | Games past kickoff say when the site has no live scores | `npm test` on `main`'s data with the page rebuilt by `build.py --reuse` |

## Review checklist
- [ ] Scope and acceptance criteria satisfied
- [ ] Diff reviewed; no unrelated changes
- [ ] No user changes overwritten
- [ ] Types/schema/contracts remain compatible (`lib/contract.js`)
- [ ] Tests run and results recorded
- [ ] Lint/typecheck/build run where relevant (`python3 scripts/build.py --reuse`; there is no linter or type checker in this project)
- [ ] Security, licensing, and data provenance reviewed
- [ ] Docs and current state updated
- [ ] Merge performed in dependency order
- [ ] Post-merge regression checks completed

## Queue, Nov. 23, 2026
| Order | Stream | Branch | Review | Merged |
|---|---|---|---|---|
| 1 | S-A tiebreakers | `worktree-agent-a46ce6d7bb3789620` (`9d22ae8`) | diff read by the orchestrator; `npm test` after merge | yes, Nov. 23 |
| 2 | S-B calibration | `worktree-agent-a71a23f748c18a6f0` (`8e8fe41`) | diff read by the orchestrator; `npm test` after merge | yes, Nov. 23 |
| 3 | S-D intelligence depth | `worktree-agent-ab81df869f212a854` (`c29dbb6`) | shared-file diffs read by the orchestrator; conflicts in CSS and tests resolved by keeping both; `npm test` and a browser check after merge | yes, Nov. 23 (last) |
| 4 | S-C time machine | `worktree-agent-aad54c9f774786bcb` (`552d48f`) | shared-file diffs read by the orchestrator; `npm test` and a browser check after merge | yes, Nov. 23 (before S-D, which was still running) |


## Dec. 31, 2026
| Work | Branch | Review | Merged |
|---|---|---|---|
| F62 TV screen and casting | `claude/optimistic-sagan-k4k0c9` | self-review, all tests; no independent review; not tried on a real TV | yes, Dec. 31, on the owner's word |
| F63 main video on the TV screen | `claude/optimistic-sagan-k4k0c9` | self-review, all tests; no independent review; not tried with YouTube's real player | yes, on the owner's word, Dec. 31, 2026 |
