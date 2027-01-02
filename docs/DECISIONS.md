# Architecture and Product Decisions

Record significant decisions with date, status, context, options, decision, rationale, and consequences. Newest last.

## Decision template

### DEC-XXX — Short title
- Date:
- Status: Proposed / Accepted / Superseded
- Context:
- Options considered:
- Decision:
- Rationale:
- Consequences / follow-up:
- Sources:

## Decisions

### DEC-001 — Build on the existing simulator; keep its stack
- Date: 2026-11-21. Status: Accepted.
- Context: the brief asks for a World Monitor-style command center; the repository is a working, tested, dependency-free simulator published as one static page.
- Options considered: TypeScript and Vite; forking World Monitor's stack (Vite, deck.gl, MapLibre, Redis, protobuf); keep plain JavaScript, Node built-ins and standard-library Python.
- Decision: keep the existing stack.
- Rationale: the page works, is tested and ships as one static file; with no package installs, a cold machine and the daily refresh have nothing to break. World Monitor's heavy pieces solve problems of 1,000+ feeds and global map data, not 32 teams and about 16 games a week.
- Consequences / follow-up: contracts are runtime validators (`lib/contract.js`), not types. Revisit if the interface outgrows hand-written modules.

### DEC-002 — Clean-room implementation of World Monitor's ideas
- Date: 2026-11-21. Status: Accepted.
- Decision: no World Monitor code or assets are copied. Details: [OPEN_SOURCE_LICENSE_DECISION.md](OPEN_SOURCE_LICENSE_DECISION.md).

### DEC-003 — One page, two views
- Date: 2026-11-21. Status: Accepted.
- Options considered: a separate `universe.html`; a new default view in the same page.
- Decision: the command center is the default view; the simulator stays whole as the `sim` view (`?view=sim`).
- Rationale: the brief forbids disconnected mini-apps, and the simulator's engine, data and picks produce the command center's playoff numbers.

### DEC-004 — Interface code in modules, inlined at build
- Date: 2026-11-21. Status: Accepted.
- Decision: `src/universe/*.js` and `*.css` are concatenated into the template by `scripts/build.py` in file-name order inside one closure; `--reuse` re-renders without downloading data.
- Rationale: several agents can work on separate files; the output stays one self-contained file.

### DEC-005 — Server aggregates; the page never calls third parties
- Date: 2026-11-21. Status: Accepted.
- Decision: every external call goes through a source adapter in `lib/fabric/` with a timeout, retries, a circuit breaker and a last-good cache. The page reads only `/api/universe` or the snapshot embedded at build.
- Rationale: one failing feed must not blank the page; browsers would hit cross-origin limits; per-source health becomes visible in one place.

### DEC-006 — Whether to use ESPN's JSON endpoints
- Date: 2026-11-21. Status: **Accepted: option 1, personal local use** (owner's choice, Nov. 21, 2026). First drafted as "Accepted" before the terms research, reopened the same day, then decided by the owner.
- Context: ESPN's scoreboard, news, injuries, transactions and depth-chart JSON all answered on Nov. 21 and would cover most of the live layer. WS3 found they fall under the Disney Terms of Use, whose section 2.B(x) bars automated access, data mining and building datasets, and ESPN has licensed no public API since 2014. The existing simulator already reads the scoreboard through `/api/live`. Under this project's constitution, technical access is not permission.
- Options considered:
  1. **Personal, local use only.** Keep ESPN behind the local server at low volume, never commit or publish ESPN-derived data (no ESPN content in the embedded snapshot or in committed fixtures), and drop it on request. The owner accepts the terms risk.
  2. **Permitted sources only.** Use nflverse (daily, not live), Yahoo and ESPN RSS headlines under their RSS terms, Open-Meteo, api.weather.gov, Sleeper and curated news. Live scores, injuries within the day, transactions and odds movement are then missing or a day late.
  3. **Licensed feed.** A commercial provider (for example SportsDataIO or Sportradar) under contract. Paid.
- Recommendation: option 1 for the owner's own machine, combined with option 2 for anything published or committed; revisit option 3 if the project is ever shared publicly or used commercially.
- Consequences of option 1:
  - Every source has a `scope` (`public` or `local`) in `lib/contract.js`. ESPN JSON sources are `local`: they run only behind the local server.
  - Anything committed or published (the snapshot embedded in the page, `data/fabric/` files, fixtures) is built from public sources only and must pass `validatePublicSnapshot`.
  - The ESPN-derived fixture from earlier that day was replaced by synthetic fixtures (`test/fixtures/make-fixtures.js`). Its first version remains in the integration branch's local history (commit `8363f78`); squash-merge or rewrite before that branch is ever pushed. `test/sample-scoreboard.json` on `main` is hand-made, not ESPN data.
  - `/api/live` keeps working as before; it was always local.
  - The MCP server, being a local tool for the owner's own agents, may expose local sources; each answer names its source and scope.
- Sources: [Disney ToU](https://disneytermsofuse.com/english/), `NFL_DATA_SOURCE_REGISTRY.md`.

### DEC-007 — Descriptive indexes are not model inputs
- Date: 2026-11-21. Status: Accepted.
- Decision: injury burden, weather flags, news importance and any composite team index are shown as descriptions and do not change a win probability until a backtest shows an out-of-sample gain (house rule in `CLAUDE.md`). The interface says so where they appear.

### DEC-008 — Headlines and links only
- Date: 2026-11-21. Status: Accepted.
- Decision: news adapters keep headline, link, publisher, time and matched teams and players. No article bodies, RSS descriptions or injury-report commentary.
- Rationale: copyright; link to the original.

### DEC-009 — No language model until the owner chooses one
- Date: 2026-11-21. Status: Accepted (open question for the owner).
- Decision: "What is happening in the NFL?", "What am I missing?" and "Prove this wrong" are computed by rules from the data and labelled that way.
- Rationale: a model-written brief needs a paid API key and a choice of provider and cost.

### DEC-010 — Adopt the project operating system from the owner's bootstrap files
- Date: 2026-11-21. Status: Accepted.
- Context: the owner supplied a project constitution (`CLAUDE.md`), agent definitions (`.claude/agents/`), rules (`.claude/rules/`) and living-document templates.
- Decision: merged them. The constitution heads `CLAUDE.md`; the repository's earlier notes are kept intact below it. Templates were filled with the audit and research results instead of being left blank. Earlier versions of `AGENT_COORDINATION.md`, `WORKSTREAMS.md`, `INTEGRATION_QUEUE.md` and this file were folded into the templates' structure.
- Corrections made while merging: the templates assume an existing Sleeper integration; this repository has none, and `CLAUDE.md` now says so. "Typed contracts" reads as runtime validators for this plain-JavaScript project.
- Sources: Claude Code docs confirm `.claude/rules/*.md` load every session and `isolation: worktree` is a supported subagent field (code.claude.com/docs/en/memory, /sub-agents).

### DEC-011 — Agent worktrees start from `main`; agents merge the integration branch first
- Date: 2026-11-21. Status: Accepted.
- Context: Claude Code creates subagent worktrees from the default branch, not from the orchestrator's branch.
- Decision: every implementation agent's first step is `git merge worktree-nfl-universe` in its own worktree; the orchestrator merges the agent's branch back after review.

### DEC-012 — News feeds only where their terms allow display
- Date: 2026-11-21. Status: Accepted.
- Context: WS3 found explicit display terms for ESPN RSS and Yahoo RSS (unmodified, credited, linked, no ads, non-commercial). NBC Sports (ProFootballTalk) and CBS Sports publish only general terms that bar aggregation and redistribution.
- Decision: wire ESPN RSS and Yahoo RSS when news ingestion starts; leave ProFootballTalk and CBS out unless the owner obtains permission. Headlines are shown exactly as published, with publisher and link.

### DEC-013 — Attribution shown beside the data
- Date: 2026-11-21. Status: Accepted.
- Decision: the page credits each source where its data appears: Open-Meteo (link required next to weather), Sleeper (trending data), nflverse (and "FTN Data via nflverse" if FTN charting is used), nfeloapp.com (already shown), each RSS publisher on every headline.

### DEC-014 — Plan approved; remaining owner choices defaulted
- Date: 2026-11-21. Status: Accepted.
- Context: the owner chose ESPN option 1 when asked which option building should restart with, which restarts M1 (data fabric) and M3 (command center) under `MASTER_PLAN.md`.
- Defaults until the owner says otherwise: no language model (rule-based brief, DEC-009); no keyed odds source (nflverse lines publicly, ESPN's single book locally); the server runs only on the owner's machine; the integration branch is not merged into `main`.

### DEC-015 — Optional seed for the simulation engine
- Date: 2026-11-21. Status: Accepted.
- Decision: `simulate(picks, focus, n, liveProbs, now, watch, seed)`; leaving `seed` out keeps the fixed seed, so every existing caller gets identical results (tested). Independent batches for 100,000-season runs pass different seeds.

### DEC-016 — Milestone 1 merged into `main` as one squash commit
- Date: 2026-11-21. Status: Accepted (owner approved the merge).
- Context: the integration branch's history includes, in one early commit, a test fixture built from ESPN responses; DEC-006 forbids committing ESPN-derived data where it may be published, and `main` is the branch that gets pushed.
- Decision: squash-merge (`8bd0cff`) so `main` carries the final tree only; then merge `main` back into the integration branch so later merges have a common base.
- Consequences: commit hashes quoted in the docs refer to the integration branch, which stays local. The M8 media center was merged the same way (`0523d28`). The early fixture remains in that local branch's history; do not push that branch as it is.

### DEC-017 — Media: official channels only; live is a link, not an embed
- Date: 2026-11-21. Status: Accepted.
- Context: M8 adds video and podcasts. Channel names are not unique on YouTube; YouTube's live-stream embed form showed "This video is unavailable" in testing even for a channel streaming all day.
- Decision: channel ids come only from configuration (`shared/teams.json`), each with its evidence level; single videos play click-to-load in the privacy-enhanced player; a channel's live stream is a link to its live page on YouTube; podcasts play the feed's own audio file; nothing is downloaded or re-hosted; no game broadcasts.
- Consequences: knowing whether a channel is live before opening it needs a YouTube Data API key (owner decision). Ten team channel ids rest on directory listings plus feed content and are worth a manual check from each team's website.

### DEC-018 — Public hosting of the server on Render, public sources only
- Date: 2026-11-23. Status: Accepted by the owner ("host it where you can do it for me"); the deploy itself needs the owner's Render sign-in.
- Context: the published page is a static file rebuilt once a day. The owner asked for a dynamic site. `server.js` has no dependencies and is configured by environment variables. DEC-006 limits ESPN's JSON endpoints to personal, local use.
- Options considered: (1) public host with public sources only; (2) private host with ESPN on; (3) a licensed live feed.
- Decision: option 1, on Render's free web service plan through `render.yaml`. `FABRIC_SCOPES=public`; `/api/live` answers 404 without the local scope; API requests are capped per client (`RATE_LIMIT`, default 240 a minute); the service's own hostname is allowed automatically (`RENDER_EXTERNAL_HOSTNAME`).
- Checked on Nov. 23, 2026 (render.com docs): free web services have 512 MB of memory, no persistent disk, 750 instance hours a month per workspace, and spin down after 15 minutes without traffic (about a minute to wake).
- Consequences: no live scores, same-day injuries or transactions on the hosted site. The fabric's cache and first-seen event times are lost at each spin-down or redeploy, so `seenAt` on the hosted site restarts then; the committed daily event record is unaffected. Each push to `main` (including the daily refresh) redeploys. Revisit option 3 if live scores are wanted publicly.

### DEC-019 — The Odds API: consensus published, each book's prices local only
- Date: 2026-11-23. Status: Accepted (owner asked for more betting-odds sources; the key is the owner's to add).
- Context: The Odds API's terms allow showing and storing its data in an app but not re-serving it as a raw feed or API. The free tier gives 500 credits a month; a look at moneyline, spread and total for US books costs 3. The published page and `data/fabric/latest.json` are public files.
- Options considered: (1) local only, so nothing reaches the published page; (2) public with every book's prices, a re-served feed in effect; (3) one look feeds both: each book's prices on the local server, a derived consensus (median spread and total, median no-vig home chance, number of books) in public payloads.
- Decision: option 3. Source `odds-api`, public scope, off unless `ODDS_API_KEY` is set. The key travels in the `x-api-key` header and is scrubbed from error text, so it reaches no URL, log, cache file or payload. Each book's prices are attached only when the local scope is on, and `validatePublicSnapshot` refuses any `games[].books`. Every 8 hours on the server, once in the daily snapshot; calls stop below 15 credits until the next calendar month. The consensus is descriptive: it does not feed the simulation until a backtest says otherwise (house rule).
- Consequences: the published page shows a consensus line once the owner's key is set where the daily refresh runs (and, optionally, as the GitHub secret `ODDS_API_KEY` for the backup refresh). Not yet run against the real API; field names come from the v4 guide.

### DEC-020 — Explaining playoff-chance changes to first order (F04)
- Date: 2026-11-23. Status: Accepted (the owner chose "show what moved the odds").
- Context: F04 proposed re-running the engine with one input swapped at a time. That needs the full state of each saved forecast (results, ratings, lines, quarterback shifts) and an engine that can be rebuilt from it, and the order of swaps changes the answer.
- Decision: a first-order split. A team's playoff chance is exactly linear in any one game's home chance, so each finished game contributes its surprise (result minus the chance it had in the saved forecast) times what it was worth to the team then (saved per game for the next two weeks), and each remaining game contributes its change in chance times what it is worth now (measured in one extra simulation that watches only the moved games). Remaining games are labelled "lines" when a line is posted now, else "ratings" (which include quarterback changes). Whatever is left (effects between games, results without saved figures, the two simulations' noise) is shown as its own row and never hidden.
- Consequences: saved forecasts grow by about 8 KB a day; older ones are read as before and explained as "predates the figures". In tests, one upset in a copy of the data is explained to within 1 point for both its teams, and a moved line to within 2. Injuries and weather appear only through the lines they move; the game panel lists what the feed had between two looks at a moving line, labelled as timing, not cause.

### DEC-021 — The daily data fetch runs on GitHub Actions; the claude.ai refresh keeps it
- Date: 2026-11-24. Status: Accepted (owner: "Yes, move it").
- Context: the daily refresh is a claude.ai Cowork scheduled task ("NFL simulator daily refresh", 4:35 AM Eastern). Its workspace reaches only GitHub and package registries, so in its snapshot run every public source not hosted on GitHub failed with "fetch failed" (Open-Meteo, the ESPN and Yahoo feeds, YouTube, podcasts on Nov. 23), and The Odds API would fail the same way. Cowork tasks do not offer the cloud-environment settings (network access, environment variables) that Claude Code cloud tasks have.
- Decision: `.github/workflows/data-fetch.yml` runs `node scripts/fabric-snapshot.js` on GitHub's servers at 07:05 UTC (about 2:05 AM Eastern, 3:05 AM in summer) with the optional `ODDS_API_KEY` secret, and commits `data/fabric/` (snapshot, event record, run report). `npm run refresh` now runs the script with `--keep-if-fresh 4`: a published snapshot that passes the contract and is under 4 hours old is kept, so the claude.ai task builds the page from GitHub's complete data without changing its own instructions. The workflow shares the backup refresh's queue (`data-refresh`) and runs only from `main`.
- Consequences: if the GitHub job is late or fails, the refresh fetches on its own as before (degraded, with carry-forward). The backup refresh at 1:23 PM Eastern fetches again, since the morning snapshot is then older than 4 hours. The run report `data/fabric/runs.json` is now committed every day by the workflow.
- Amended 2026-11-25: GitHub started the scheduled jobs hours late on Nov. 24 (the data fetch 11 h 43 min after 07:05 UTC, the backup refresh 8 h, the source check 10 h), so the 4:35 AM refresh found no fresh snapshot, fetched from its own workspace and carried five sources from the earlier one. The data fetch now runs every 3 hours (`17 */3 * * *`) and the refresh keeps a snapshot under 8 hours old. To keep The Odds API's credits, the job restores the fabric's public cache between runs (`actions/cache`) and the source has an 11-hour minimum interval that holds even for fresh runs (`minIntervalMs`); a public run drops each book's prices as they arrive, so the cache of this public repository never holds them. About 13 credits a day at most (GitHub and the local server). Each run commits the snapshot, so `main` gets up to eight data commits a day.

### DEC-022 — NFL TV: team press sessions that play by themselves, muted; YouTube's player API skips the blocked ones
- Date: 2026-11-25. Status: Accepted (owner: "i want something playing at page load", then "Yes, switch it"). Amends DEC-017's "no autoplay" for this one panel.
- Context: the owner asked for something playing when the page opens, pointing at the NFL Channel on NFL.com. NFL.com offers no embed for it, and the NFL turns embedding off for its YouTube game streams. A first version played the league channel's newest videos: YouTube's oEmbed check said each could be embedded, but the player showed "the video contains content from NFL, who has blocked it from display on this website" on this site, in both YouTube's standard and privacy-enhanced players. That block depends on the site showing the video, so only the player finds out, at playback; team videos with NFL game footage are blocked the same way, while team press sessions mostly play.
- Decision: a panel, NFL TV, at the top of the right column. The `youtube-reel` source picks the teams' newest press conferences and media sessions (at most two a team, ten in all, newest first) and then the league channel's two newest videos, each checked once with oEmbed (no key; a 401, 403 or 404 leaves it out). The page plays them one after another with YouTube's official IFrame Player API (`https://www.youtube.com/iframe_api`, privacy-enhanced host), loaded only when the panel plays. When the player reports a video it cannot play here, the page moves to the next one; error codes 100, 101 and 150 are remembered in this browser (at most 60 ids, so they are not tried again), other errors only for the visit. With nothing left, the panel lists the videos as links to YouTube. The NFL Channel and the NFL's YouTube live page are always links.
- When it starts by itself, muted: a wide screen, no request for reduced motion or reduced data, not turned off by the viewer (a "Turn off NFL TV" button, remembered), the panel open, a host that allows outside players. Elsewhere, a tap starts it with sound; no YouTube script loads before that tap.
- YouTube's rules for its player, checked on Nov. 25, 2026 (API Services Developer Policies; Required Minimum Functionality): automatic playback starts only while more than half of the player is on screen (an IntersectionObserver, which also sees the columns' own scrolling) and the page is showing; a muted video that leaves the screen pauses and resumes when it is back, and the next video is only made ready while off screen; the player is never under 200 by 200 pixels; it is the only player on the page that starts by itself; nothing covers it; it sends the page's origin as the referrer. YouTube is named as the source, with links to YouTube's Terms of Service and Google's Privacy Policy beside this player and the media panel's (III.A.1, III.F.2.a).
- Options considered: (1) links only, which plays nothing; (2) the plain embedded player with a playlist, which stops at the first blocked video and cannot tell the page; (3) YouTube's undocumented messages between page and player, which avoid loading a script but may change without notice; (4) the official API. Option 4.
- Costs: the page's policy now allows scripts from `https://www.youtube.com` (only that address; nothing else outside), and that script runs with the page's own access. The page holds no keys, sign-ins or personal data; it shows the owner's local ESPN data on the owner's computer (DEC-006). Loading it contacts YouTube (with YouTube's cookies, where the browser sends them), only when NFL TV plays. The published page on claude.ai refuses outside scripts and players, so it shows links there.
- Checked in the browser on Nov. 25, 2026 (localhost): of the 12 videos picked, two Steelers press conferences and both league videos were refused by the player and skipped; the Browns, Lions, Bears and others played, muted, by themselves; a reload did not try the refused four again; with every video refused the panel showed links and loaded no YouTube script; on a phone-width screen it waited for a tap and then played with sound; scrolled out of its column it paused and resumed when back. A Browns press conference that the plain player had shown as blocked played through the API's player.
- Render, checked on Nov. 25, 2026 after the merge: the same four videos were refused as on localhost and skipped; five played (Browns, Lions, Bears twice, Dolphins); three were team press conferences posted as live streams scheduled for later that day (Falcons twice, Jaguars). The player shows those as "Live in 4 hours" with no error, so NFL TV stood still on the first one. Two fixes: the feed reader marks a video `upcoming` when YouTube's feed shows it with no views (every scheduled stream had 0; every other video thousands), and the reel puts those last, behind every press session that has happened; and the page skips, for that visit only, a live stream that is still not started after 12 seconds on screen.
- Open: the policies also ask an API client to have users agree to a privacy policy that says it uses YouTube API Services (III.A.2) and to check each embedded video's Made for Kids status (III.E.4.j, which needs the YouTube Data API and a key). Both already applied to the media panel's player since M8; they are the owner's decisions, recorded in `CURRENT_STATE.md`.

### DEC-023 — The daily refresh starts the data fetch itself, with a push
- Date: 2026-11-25. Status: Accepted and in force (owner: "Yes, find one", then "Yes, put it in place").
- Context: the daily refresh on claude.ai (4:35 AM Eastern) reaches only GitHub, so it relies on the snapshot GitHub's data fetch commits (DEC-021). GitHub's scheduler started that job hours late on Nov. 24 and then not at all from Nov. 24, 18:48 to Nov. 25, 17:20 UTC (seven 3-hour slots); the source check and FantasyPros were late or missing the same day. GitHub's documentation says scheduled runs "can be delayed" under load and queued jobs "may be dropped". GitHub's status page showed no incident that explains it.
- Options considered: (1) an outside cron service calling GitHub's "run workflow" API with a personal access token (cron-job.org is free, but its terms put secrets in headers at the user's risk and it promises no punctuality; a Cloudflare Worker keeps the token encrypted, but needs a new account, a deploy tool and a token); (2) a second scheduled task, in Claude Code's cloud, that starts the workflow or fetches itself (needs a new task, its runs use the owner's plan, and whether `gh workflow run` passes its GitHub proxy is not documented); (3) a scheduler on the owner's Mac (only while it is awake); (4) a push from the refresh itself.
- Decision: option 4. A push starts a workflow at once, with no scheduler involved. `scripts/request-fetch.js` commits `data/fabric/fetch-request.json` (only that file) to `main` and pushes it with the refresh's own GitHub access; "Daily data fetch" and "Fetch FantasyPros data" run on a push to `main` that touches that file. The script then checks `main` every 20 seconds, for up to 10 minutes, for a snapshot made after the request (a minute's clock skew allowed), and brings the clone up to date, keeping the refresh's uncommitted news edit. It never fails: when the request cannot be pushed or nothing arrives in time it says so, and `npm run refresh` decides as before. The 3-hour schedule stays as a backup.
- Also: the FantasyPros job now runs only from `main` (a manual run on another branch could have pushed that branch to `main`), never runs twice at once, and retries a push that races the data fetch.
- Costs: one small "Request a data fetch" commit on `main` a day (Render redeploys on it, as on every push); the data fetch's own commits are made with GitHub's job token, which starts no further workflow, so there is no loop.
- Checked: a test runs the script against a local stand-in for GitHub (a bare repository, the refresh's clone with an uncommitted edit, a clone playing the data fetch): the request commit holds only its file, the clone gets the new snapshot, the edit survives; it gives up quietly after the timeout and when the remote cannot be reached. Eight deliberately broken versions of the script and workflows were each caught.
- Live on GitHub (Nov. 25, 17:46 UTC, from a fresh clone of `main`): the pushed request started "Daily data fetch" and "Fetch FantasyPros data" within 3 seconds; the new snapshot was on `main` 17 seconds after the request, and FantasyPros's file followed (32 teams, free agents gone).
- How it is wired: `npm run refresh` runs `node scripts/request-fetch.js --if-stale 8` first, so the claude.ai task needs no new instructions. Its stored instructions sit in two copies inside about 150 KB of settings, and rewriting them through the API risked breaking the next run. The script asks only when it should: never on GitHub Actions (the backup refresh fetches the sources itself there) or with `NFLU_FETCH_REQUEST=0`; never from a checkout with commits that are not on GitHub's `main` (so nothing but the request file is ever pushed); and not when `main` already has a snapshot under 8 hours old, in which case the checkout is brought up to it. Six deliberately broken guards were each caught by the tests.

### DEC-024 — ESPN's RSS feed is off on GitHub's servers, which ESPN refuses
- Date: 2026-11-25. Status: Accepted (owner: "Fix the ESPN headlines first").
- Context: since Nov. 24 evening every GitHub run reported `rss-espn` as "not an RSS document", and the published snapshot carried the Nov. 24 headlines forward (F01), for 7 days at most; the source check opened issue #5. A one-off read-only workflow on a temporary branch (deleted after it ran) showed what GitHub's servers get: ESPN's CloudFront answers HTTP 202 with an empty body ("Error from cloudfront"), the same with our user agent, a browser's, and an RSS accept header, for the NFL feed and ESPN's top-news feed. The runner was on Azure in Virginia. The same request answers normally from the owner's Mac (30 items) and from the Render server.
- Options considered: (1) leave it failing (the page shows week-old ESPN headlines marked stale, then none, and the issue stays open); (2) relay the headlines to the GitHub run through our Render server or another network (a way around ESPN's refusal, which the project's rules forbid); (3) switch the feed off where it is refused and say why.
- Decision: option 3. `FABRIC_OFF=rss-espn` is set in the data fetch, backup refresh and source check workflows. A source listed there is reported "disabled" with the reason in its note, is never asked, reads no cached copy, and is not carried forward, so the published page shows no old ESPN headlines and the source check no longer counts it. The fabric also names an empty 202 plainly ("answered 202 with no content (the provider's network held the request back)") instead of a parse error.
- Consequences: the published page's headlines come from Yahoo's feed and the curated news until another lawful source that GitHub can reach is added (backlog F54). The hosted site and the owner's local server still read ESPN's feed. If ESPN lifts the refusal, remove `rss-espn` from `FABRIC_OFF` in the three workflows; a manual run of the source check without it shows whether it answers again.

### DEC-025 — A server that has just started answers the page at once; data-only commits do not restart Render
- Date: 2026-11-25. Status: Accepted (owner: "Yes, look into it", then "Stay on free" when offered Render's $7 always-on plan).
- Context: after a redeploy the hosted page showed "SNAPSHOT · live feeds unavailable". On Render's free plan a cold server took 28 s to read the depth charts and 19 s the rosters (Nov. 25 latencies); the page gives up on a request after 10 s and then backed off to 4 minutes before asking again. Render also restarted the server on every push to `main`, including the data fetch, FantasyPros and fetch-request commits (several a day), and the free plan sleeps after 15 minutes without visitors, so many visits met a cold server.
- Options considered: Render's Starter plan ($7 a month, always on, five times the CPU); Fly.io (about $5.19 a month with a 10 GB volume), a DigitalOcean server ($6) or Railway (about $5-10), each a move; staying on the free plan with the changes below. The owner chose to stay on the free plan.
- Decision: (1) `/api/universe` answers within 6 s (`API_WAIT_MS`; 0 waits for everything): a source still loading then is left out and reported "pending", and keeps loading for the next answer; the schedule and the live scoreboard are always waited for. Callers without a deadline (the live watcher, the daily snapshot) never share a partial answer. (2) A public server starts reading every source as soon as it starts. (3) The page asks again within 15 s while it has no live answer yet or the last one had sources loading (doubling after a failure; the circuit breaker is unchanged), and the status bar counts such sources as "loading", not "degraded". (4) `render.yaml` sets a build filter that ignores `data/fabric/**`, `data/fantasypros/**` and `data/snapshots/**`, which the server does not read; the daily refresh, which changes the page and `data/news.json`, still redeploys.
- Checked: tests (a held source left out as pending while a slower schedule is still waited for; a full caller not given the partial answer; the page's timing and labels; the API's limit; the build filter), seven deliberately broken versions each caught; a cold local server in the public scope went live in the page within seconds. Not yet seen on Render: a cold start there, and Render skipping a data-only commit (its dashboard shows skipped deploys).

### DEC-026 — Player health data: official designations only
- Date: 2026-11-25. Status: Accepted (owner: "Approve, start F56").
- Context: backlog F56 adds each player's availability history. Health information about named people is sensitive, and the constitution asks for no unnecessary personal data and no fabricated or speculative claims.
- Decision: NFL Universe shows only the league's public, mandated designations:
  - game status on the official injury report (Out, Doubtful, Questionable);
  - practice participation (did not participate, limited, full);
  - the body part as listed on that report;
  - roster reserve lists (nflverse roster status RES, PUP, RSN).

  The source and report week go with every status. Rules:
  1. No diagnoses, severity guesses, rumours or inference beyond the listed body part. Health claims in news stay headlines with links.
  2. No person-level labels such as "injury-prone", and no health risk score for a named player. Factual counts such as "listed Out or on a reserve list in N of the team's M games, per official reports" are allowed.
  3. Team-level aggregates are allowed.
  4. Keep only the derived history the features use. Nothing beyond the public nflverse files is stored.
  5. Descriptive only (DEC-007): nothing enters the forecast without a point-in-time backtest showing an out-of-sample gain.
- Sources: nflverse `injuries` and `weekly_rosters` (CC-BY-4.0), already wired as `nflverse-injuries` and `nflverse-rosters`. Plan: `PLAN_CONTRACTS_AND_AVAILABILITY.md` §2.

### DEC-027 — Licensed live scores on the hosted site from The Odds API's `/scores`
- **Date:** 2026-11-26.
- **Status:** Accepted (owner: "Yes, plan it", then "Yes, build it", Nov. 26). Built the same day on branch `f57-live-scores` and released to `main` on the owner's "Merge and push". It goes live only after Gate A (the owner buys the 20K plan) and Gate B (the key set on Render). Plan: `PLAN_LIVE_SCORES_PUBLIC.md`. Backlog: F57.
- **Context:** DEC-018 left the hosted site without live scores (option 3, "a licensed live feed", to revisit). During GB at LAR on Nov. 25 the hosted site showed 0–0 "not updated" while the owner's local server, which reads ESPN, followed the game. NU-018 found The Odds API's `/scores` endpoint to be the cheapest licensed source of live scores. Its terms (Aug. 31, 2026) allow display in a website and storage, and bar redistributing the data as an API, feed or downloadable files.
- **Options considered:**
  1. Label the hosted site "live scores on the owner's copy only" ($0).
  2. The Odds API `/scores` on the 20K plan ($30 a month).
  3. A feed with a game clock: Sportradar or SportsDataIO, quote only, with the lowest published live price $599 a month.
  4. BALLDONTLIE GOAT ($39.99), whose upstream is undisclosed.
  5. ESPN on Render, which DEC-006 forbids.
- **Decision:** option 2, implemented as follows.
  - **The `odds-scores` source:**
    - public scope;
    - on only with `ODDS_API_KEY` and `LIVE_SCORES=odds-api`, which are set on Render only;
    - called only inside game windows from the nflverse schedule;
    - one call every 30 s, slowing to 60 or 90 s and pausing as the account's remaining credits fall (a 500-credit reserve for the odds source; 60 s when an answer lacks the credits header);
    - one `daysFrom=1` call to collect each final.
  - **Games:** ESPN stays primary wherever it runs. Games from this source carry `period: null`, `clock: null`, `clockKnown: false` and the provider's update time.
  - **No in-game chance.** The page computes no in-game chance for a game without a clock: it keeps its pregame chance. A game clock estimated from wall-clock time would be a model input and needs a backtest first.
  - **Never in the snapshot.** The public snapshot refuses these games, so the scores never reach a downloadable file.
  - **Odds source off on Render.** The pre-game odds source stays off there with `FABRIC_OFF=odds-api`, because the free plan's restarts forget its 11-hour spacing.
- **Evidence (checked Nov. 26, 2026 on the-odds-api.com):**
  - Cost: 1 credit a call, 2 with `daysFrom`.
  - Without `daysFrom`, completed games are not returned.
  - Updates arrive about every 30 s.
  - No quarter or clock.
  - Plans: $30 for 20,000 credits, $59 for 100,000; the free tier gives 500.
- **Budget:** from the 2026 schedule, polling every 30 s through merged game windows needs at most about 13,900 calls in a month (November). With finals and the existing odds looks, that is about 14,500 of 20,000 credits.
- **Consequences:**
  - The hosted site shows live scores marked "no clock", with when the score was last checked (in the tag, the card's accessible label and the game panel) and "Live scores: The Odds API" in the footer, up to about 80 s behind television. A game the feed stopped listing reads "In progress" with its age.
  - It shows no quarter, clock or in-game chances.
  - The owner's local copy is unchanged.
  - Cost: about $30 a month in season. Whether the plan can be cancelled month to month is unverified.
  - The lag, kickoff and final detection, credits per hour and the score format are checked in the first live window, then this entry is closed.
- **Contract change (orchestrator):**
  - `period` may be null when `clockKnown` is false;
  - new optional fields `clockKnown` and `scoreAt`.

### DEC-028 — A box-score game view, laid out like StatMuse's, filled from our own sources
- Date: 2026-11-29. Status: Accepted (owner: "I like the game view to look like this", pointing at StatMuse's page for PHI at DAL, Nov. 26, 2026; then "Yes, build it").
- Context: the game drawer showed the forecast (chances, line, weather, models, what the game is worth) and, on the owner's computer, a small win-probability chart and the last 8 scoring plays. StatMuse's game page leads with what happened: line score, scoring plays, drives, top performers, a quarterback matchup, team stats, standings, game information, and a box score.
- Decision: the drawer keeps its header and score, adds both teams' records and the line score, and splits into three tabs: Summary (win-probability chart, every scoring play, top performers worked out from both box scores, quarterbacks side by side, key team stats with bars and the full list, drives, division standings from this page's own records, game information), Box score (each team's passing, rushing, receiving, defense, interceptions, fumbles, kicking, punting and return tables), and Forecast and odds (everything the drawer showed before, unchanged). It opens on Forecast before kickoff and on Summary once the game starts; a tab the viewer picks is kept while the drawer is open. StatMuse's page is the layout reference only: none of its code, styling, wording or data is used.
- Data: phase 1 is the owner's computer, from ESPN's game summary (DEC-006: local only, never committed or published), which the fabric now normalizes into the fields above and serves through `cleanGameDetail`. Elsewhere the Summary and Box score tabs say where their data would come from and still show standings and game information. Phase 2, not built: box scores on the hosted site and the published page from nflverse's play-by-play (the registry allows derived values credited to nflverse), the day after each game, after checking file sizes and terms.
- Checked: tests on made-up summaries (no ESPN data committed): normalization, size caps, the contract and the clean step, and the page's pure helpers; ten deliberately broken versions each caught. In the browser against the real PHI at DAL summary on the owner's computer: line score 0-10-7-22 and 14-14-3-7, records 4-7 and 5-7, 13 scoring plays, the four top performers, both box scores, at 1440 px and 375 px with no horizontal page scroll; an upcoming game opens on Forecast. Found while checking: the preview pane now starts the server from the main folder, not this worktree, so a check of the integration branch needs a launch entry that changes into the worktree first.
- Limits: the drawer opens only this week's and upcoming games (played games leave the page's schedule), and ESPN's summary is read only for games in the current payload.

### DEC-029 — National Weather Service as the backup weather source; the refresh runs through the cloud proxy
- Date: 2026-11-23 (numbered DEC-019 on its branch; renumbered at the merge with `main` on Dec. 4, where DEC-019 to DEC-028 were already taken). Status: Accepted (owner asked for weather to be fixed). Since then `main` moved the data fetch to GitHub Actions (DEC-021, DEC-023), where Open-Meteo answers, so this backup now matters mainly for a server on a shared address.
- Context: the Nov. 23 cloud refresh saved a snapshot with five sources down. Three causes were found, in order: the cloud environment's network policy blocked the hosts (the proxy answered 403); Node's built-in `fetch` does not use the proxy unless `NODE_USE_ENV_PROXY=1` is set; and, once reachable, Open-Meteo answered 429 "Daily API request limit exceeded", because its free limit is counted per network address and cloud containers share theirs.
- Decision: (1) the owner allowed `api.open-meteo.com`, `sports.yahoo.com`, `www.espn.com`, `www.youtube.com`, `www.omnycontent.com` and `api.weather.gov` on the Default cloud environment; (2) `npm run refresh` and `npm run fabric-snapshot` set `NODE_USE_ENV_PROXY=1`; (3) a new public source `nws` (api.weather.gov, already listed as permitted in the registry) is asked only for outdoor games that have no current Open-Meteo forecast. Open-Meteo stays the first choice.
- Consequences: backup forecasts cover United States stadiums and about six and a half days ahead; they carry no gusts and no rain or snow amounts, so those fields stay null and the snow flag comes from the forecast's own wording. Every forecast and weather event names the source that gave it, with its credit link. Open-Meteo is still reported down when it refuses. The same limit may apply on a shared host such as Render's free plan. Still a description only, not a model input (DEC-007).

### DEC-030 — Time machine: replay from an embedded event archive, no server route
- Date: 2026-11-23. Status: Accepted (owner asked for the time machine; design by stream S-C, reviewed by the orchestrator).
- Decision: the build embeds the last 7 days of the public event record (`data/fabric/events/`) as `D.eventArchive`, capped at 200,000 bytes (oldest day dropped first), built and checked by `scripts/event-archive.js`. The page replays from that archive, the embedded snapshot and the live payload merged by id; no `/api/history` route was added.
- Rule against future-data leakage: at replay time T an item shows only if it was first seen at or before T (`seenAt`), never because its own event time is earlier; time ranges count back from T; an item with no first-seen time is left out and counted. On a duplicate id the earliest sighting supplies the whole record.
- Consequences: only the feed, the ticker and the map's event badges are replayed. Scores, lines, injuries, the simulation, the brief, team and game pages and media stay current, and a banner says so, because no dated copies of them exist. Replay is no finer than the snapshot cadence. Page size grew by about 68 KB on Nov. 23 (48 KB of archive).

### DEC-031 — Watchlist alerts, "what changed" and conflicting reports (M5)
- Date: 2026-11-23. Status: Accepted (owner asked for the M5 items; rules by stream S-D, reviewed by the orchestrator).
- Alerts: in the page only (no browser notifications, sound or network). Injuries, quarterback changes and transactions for a watched team always alert; anything else needs importance at or above the feed's "Breaking" line (70). One alert per event id, remembered across reloads in a bounded set (400); a 10-minute cooldown per team collapses a burst into one alert with a count. The first visit sets the baseline and alerts nothing; starring a team watches from that moment; items more than 7 days old never alert; fixture data never alerts.
- What changed: windows are since my last visit (a new visit starts after 30 minutes away), 24 hours and 7 days. Playoff movement is stated only against a dated forecast near the window's start, and the panel says when there is none rather than showing zero. It follows the focus.
- Conflicting reports: both reports are shown with publisher and status and no winner is chosen. The burden index still uses the report listed first, and the page says so. The public hosted site has one injury source, so it says there is nothing to compare.
- Storage: the watchlist, seen ids and the last 30 alerts live in this browser only (`nflu-v1`); with storage blocked everything works in memory. Nothing here feeds the forecast.
- Known limits: alert timing compares the fabric's first-seen time with the browser's clock; two open tabs can each show the same alert once; the real two-source path was exercised only with an injected payload.

### DEC-032 — Who is likely to start at quarterback: past frequencies, shown beside the forecast
- Date: 2026-12-04. Status: Accepted as a displayed estimate (owner asked for the model to predict the likely starter). Not a model input.
- Context: the ratings assume the quarterback who started a team's last game starts the next one. The owner asked who starts for the 49ers; the sources disagreed (nflverse's schedule file and FantasyPros said Purdy, nfelo said Jones) and the model had no view.
- Decision: `scripts/qb_starter.py` builds small tables from 2019 to 2025 (nflverse starters and official injury reports, 3,518 team games): how often the last starter started again, the regular starter returned, or someone else started, given the two quarterbacks' report lines. Two phases: `final` (this week's report is in) and `early` (before it; only last week's report and the length of the fill-in's run are used, because the public file keeps only each week's final line, so a blank status midweek means "not designated yet"). `scripts/build.py` embeds the estimate for each team's next game as `D.qbStart`; the team center and the simulator's reasoning panel show it, with what each possible final report would change.
- Evidence (each season scored with the other seasons' tables): final phase log loss 0.261 against 0.357 with no situation used, likeliest pick right 92.1% against 88.9% for "the last starter starts again"; where a fill-in started last, 76.9% against 71.1%. Early phase: log loss 0.349 against 0.357 and no gain in picks (88.8% against 88.9%). So the early estimate is little better than the base rate, and the page says which phase it is in.
- Not done, on purpose: weighting the quarterback adjustment in the results rating by these chances. That changes win chances and needs its own backtest in `scripts/backtest_qb.py` first (house rule). Depth charts, FantasyPros projections and news are not inputs either: there is no history of them to test against.
- Consequences: `data/qb_starter_model.json` is committed and rebuilt by hand once a season (`npm run qb-starter`); the estimate is skipped when the file or the injury report is missing. Cells with few past cases are pulled toward the case-wide rate (weight 4) and show their count.

### DEC-033 — FantasyPros quarterback status and chance of playing, as a second opinion
- Date: 2026-12-04. Status: Accepted (the owner sent FantasyPros's "Are They Playing?" page and chose the API route).
- Context: the starter estimate (DEC-032) is weakest before the week's final injury report, because the public injury file has no midweek game status or daily practice. FantasyPros publishes both, plus its own chance that a player plays. The same fields are in its API's `/nfl/injuries` endpoint (`include_probabilities=true`), read from the public API specification on Dec. 4; the owner's key covers the API. Reading the web page automatically was ruled out: the site's terms could not be loaded to check, and the API is the licensed route.
- Decision: `scripts/fetch_fantasypros.py` makes a second call per run and writes `data/fantasypros/qb_status.json`: quarterbacks only, with game status, injury, each day's practice line and the chance of playing, credited. The raw answer is never written into the repository. `scripts/build.py` embeds it as `D.fpStatus` (dropped when over two days old or for another week) and the team center shows it under the starter estimate.
- Not a model input, and not an input to the starter estimate: there is no history of these chances to test against. "Plays" means suits up, which is not the same as starts, and the page says so.
- Consequences: two API calls a run instead of one (the plan allows 500 a day). If the injuries call fails, the projections file is still written and the status file is left to go stale. The field names come from the specification and from rows of that shape; the first real run on GitHub is the test.

### DEC-034 — Line movement chart with what the feed carried, context and not cause
- Date: 2026-12-04. Status: Accepted (owner asked how a line had moved, for a chart of it and for the news that might have affected it).
- Decision: the game detail gets a "Line movement" section (`src/universe/19-linechart.js`): the home team's chance to win from the moneyline (margin removed) over time, as two series where both exist: one sportsbook (nflverse), from each morning's saved forecast (`D.lineTrail`, built from `data/snapshots/`, 28 days) continued by the fabric's timed looks, and the median of several books (The Odds API) from the fabric's line history. `normLines` now keeps the win chance of each look.
- News: up to eight numbered markers for items the feed carried about either team in the period, drawn from the same record the time machine uses (so about a week back). When there are more, they are chosen by the feed's importance, raised for injury reports, quarterback changes, results and headlines about who is playing. The text says the items happened around the moves and that the feed does not say what caused one; this keeps the rule already used by the "between two looks" list.
- Chart rules followed: one axis, a legend for two series, a dot at every look so gaps in the record show, markers identified by number and not color, a crosshair readout by pointer or arrow keys, a table of every look, and series colors checked for color-blind separation and contrast on both the light and dark surfaces.
- Not a model input: it draws lines the model already uses or shows. Daily points carry a date only (the forecast is saved in the morning, Eastern), so they are drawn at noon UTC.

### DEC-035 — A named reporter's items are marked as reports, from feeds we may read; his web page is not read
- Date: 2026-12-04. Status: Accepted in this form (the owner asked to follow Adam Schefter's ESPN contributor page and use his reports as players out and other news).
- Context: the contributor page is a page of ESPN's website, not a feed. ESPN's terms bar automated reading of its pages (DEC-006), the display terms we rely on cover its RSS feeds only (DEC-012), and ESPN's network answered an automated request for the page with an empty HTTP 202 on Dec. 4, the same refusal as DEC-024. Reading it through another network would be a way around that refusal, which the project's rules forbid.
- Decision: recognise his reports in sources already allowed. The RSS parser keeps each item's byline; `lib/fabric/reporters.js` marks an item as a report when he is its author in a publisher's feed or a headline credits him by name, and reads from the headline's words whether it claims a player is out, in doubt, returning or starting, or a roster or staff move. Such an event gets `subtype: "report"`, `data.report` and a raised importance (so it reaches the Breaking filter and watchlist alerts). The page labels it "Report: Adam Schefter", has a Reports filter in the feed, and lists a team's availability reports in its team center under the official injury list.
- Reported claims stay claims: headlines are shown as published with their link; a report never changes an official status, the burden index, the starter estimate or the forecast. What a headline "claims" is a reading of its wording and the page says so.
- Consequences and limits: only what reaches those feeds is seen. On Dec. 4 neither ESPN's NFL feed (29 items) nor Yahoo's (50) had an item by or crediting him; much of his reporting goes out as social posts and short news notes that are not in the RSS feed. ESPN's feed is read by the hosted and local servers and not by GitHub's (DEC-024), so the published page sees only headlines elsewhere that credit him. More reporters can be added to the list in `reporters.js`.

### DEC-036 — The forecast is rebuilt every three hours; the page asks the server every 30 seconds
- Date: 2026-12-04. Status: Accepted (owner: "I want all this data to be live", then "do 4 and 5").
- Context: the hosted server already refreshed its sources every 10 to 30 minutes, but everything built into the page (ratings, playoff chances' starting data, the likely-starter estimate, FantasyPros status, line-chart history) changed once a day with the 4:35 a.m. refresh, and an open page asked the server only every 2 minutes outside live games.
- Decision: (1) `.github/workflows/rebuild.yml` runs `python3 scripts/build.py` and `npm test` every three hours and commits `public/index.html` only when the tests pass. It fetches no data snapshot, saves no dated forecast and uses no key; it shares the `data-refresh` queue, and if `main`'s page changed while it ran, `main`'s stands. (2) `POLL_IDLE_MS` goes from 2 minutes to 30 seconds; the server answers from its own caches, so sources are asked no more often.
- Consequences: each rebuilt page is a commit to `main`, which redeploys the Render service (up to eight times a day; DEC-025 keeps a fresh start quick). The claude.ai published page is still republished only by the daily scheduled refresh. GitHub starts scheduled jobs late at busy times, so "every three hours" is a target. Live scores and multi-book odds on the hosted site still wait on the owner's Odds API plan and key (DEC-027).

### DEC-037 — Free agents are read from roster files, in three groups, with every doubt shown
- Date: 2026-12-31. Status: Accepted (owner asked for a page tracking available free agents and signable practice-squad players, quarterbacks first).
- Context: no source allowed here publishes a free-agent list. nflverse's weekly rosters carry each player's status code (practice squad, cut, reserve); its player list says when each player was last on a roster.
- Decision: a player's newest roster row decides his group: `practice`, `free` (listed earlier this season, on no list now) or `unsigned` (on no roster this season, on one in the last two). Players marked retired in either file are left out and named. A newer depth chart or the player list disagreeing is shown as a conflict, never resolved. Season totals come from nflverse's player stats.
- The next-opponent signing limit (CBA Article 33, section 2(b)) is computed from the schedule; the bye-week version is not. The rule's text was read through a web search summary of overthecap.com's copy, not the page itself. A weekly limit on how many practice-squad players a club may protect could not be confirmed, so the page only says such limits are not visible.
- Consequences: a signing since the last roster file is missed until the next one; waiver claims are not visible. ESPN's transactions stay local (DEC-006) and are not used. Descriptive only: not a model input.

### DEC-038 — Moves come from week-to-week roster listings; a reported signing is a label, not a fact
- Date: 2026-12-31. Status: Accepted (owner asked for both).
- Moves: the weekly roster file keeps one listing per player and week, so a move is the difference between two listings. It is dated by roster week. `scripts/fabric-snapshot.js` adds when a published snapshot first had it; with nothing earlier to compare, no date is given. The file does not say signed, claimed or traded, so the page says "joined". A bye week is not a departure.
- Reported signings: a headline counts only when its wording says the player signed, was claimed, was added or joined a team. Questions, denials and maybes are not counted. It is shown as reported, changes no group or status, and after two days without the roster file agreeing it says so.
- Feeds drop a headline within hours, so the snapshot publishes the past week's headlines naming a listed player from the event archive (`pool.headlines`), and the page reads them with the live feed.
- Alternatives: ESPN's transactions feed is faster but local only (DEC-006). Comparing saved snapshots alone would have started with an empty list and lost moves whenever a fetch failed.
- Limits: two moves inside a week show as one; a game-day call-up can look like a move to the active roster; a report in unusual wording is missed.

### DEC-039 — Who a team might sign: an order fitted on past signings, with its reasons, never a chance
- Date: 2026-12-31. Status: Accepted (owner asked who the Giants would most likely sign, by news and coaching staff).
- Evidence: `scripts/pool-fit.js` treats each in-season signing as the team's choice among everyone at the position on no active roster the week before. Fitted on 2024 and 2025, tested on 2026. Active-roster signings (110): the signed player was in the top 5 47.7% of the time (chance 6.6%). Practice-squad signings (386): 41.9% (3.0%). `shared/pool_fit.json` has the full report. Only 18 of the test signings were quarterbacks.
- Coaching ties: 5.5% of players signed to an active roster had played for the head coach elsewhere, against 0.9% of those available. For coordinators there is no past-season list to fit on; checked once on 2026 with today's staff: offensive coordinator 17.9% against 3.8% (56 signings), defensive 9.5% against 3.7% (42), quarterbacks coach 30% against 4% (10). They are given the head coach's weight.
- Headlines: no past headlines are on file, so their weights are judgement, said so on the page, and smaller than a coaching tie. Wording decides the kind (signing, interest, talk, denial).
- Listed last: a player reported signed elsewhere, one another club's chart lists, a club's own No. 1, and a player of this week's opponent.
- Staff: head coaches from the schedule file; coordinators and quarterbacks coaches from `shared/staff.json`, researched from search summaries with a source link each. 94 of 96 posts.
- Pictures: the project's own helmet drawing. Club logos and player photos are not used (no licence; see the source registry).
- Size: the list for every position is about 620 KB, so it has its own address, and unsigned players other than quarterbacks are kept for one season back, not two.

### DEC-040 — The teams most likely to sign a player: his ties and each team's needs, fitted on past signings
- Date: 2026-12-31. Status: Accepted (owner asked for it on the list itself, following roster needs, injuries and coaching staff).
- Method: each in-season signing as a choice among the 32 teams, fitted on 2024 and 2025, tested on 2026, using the roster week and injury report before the signing. Needs: players newly on a reserve list, ruled out or doubtful, just off the active roster, and fewer active or practice-squad players at the position than the middle team.
- Result, real team in the top 5: free agents 51.0% (403 signings; ties alone 45.8%, chance 15.6%); practice-squad players of other teams 33.0% (93; 25.7%, 16.1%). First place is right 30% and 10% of the time. Quarterbacks alone are too few to judge (12 and 6).
- Left out after a look at the same data: open roster spots (its fitted sign made no sense), all players on reserve lists (no effect), how often a team signs anyone (no clear gain). Because several versions were compared on 2026, the test figures may be slightly flattering; test again on 2027.
- Shown as up to three teams with reasons, never as a chance. No list for a player reported signed, one another club's chart names, or a club's own No. 1. Headline weights are judgement, as in DEC-039; a team in his news but outside the top three is named separately.
- Within one team's view, need is the same for every candidate, so it is shown but does not change that order.

### DEC-041 — Teams a player could go back to are listed apart from new ones, and count for less for established players
- Date: 2026-12-31. Status: Accepted (owner doubted that a team takes back a player it cut, seeing Tagovailoa listed with the Falcons and Dolphins).
- Evidence, 2024 to 2026: of released or unsigned players who signed, 492 of 1,417 (35%) went back to a team of that season and 58 (4%) to an earlier one. Of established ones (6 active weeks that season, 17 games in the two before), 14 of 63 (22%) and 4 (6%); 45 joined a team they had never played for. So it happens often, mostly for depth players, and seldom for the names people look at.
- Fit: two features added, going back when established and going back after four or more weeks on no team. Each season held out in turn, the order explained real signings slightly better in all three; the top-5 rate barely moved (51.0% on 2026 before and after).
- Page: up to three new teams first, then up to two old ones. For players who joined a new team in 2026, that team was in the first three 18% of the time (245 signings, chance 10%): better than chance, usually wrong, and the page says so.

### DEC-042 — The playoff race counts a little, for depth players only; the depth chart and the trade deadline are shown, not counted
- Date: 2026-12-31. Status: Accepted (owner asked for the depth chart, whether a team is still in the playoffs, and the passed trade deadline).
- Playoff race: wins short of the seventh-best record in the conference before the signing week, from week 9. With each season held out in turn the order explained real signings better in all three, for free agents (slightly) and practice-squad players (clearly). The sign is the opposite of the intuition: teams further out of the race signed more. Established veterans (63 signings) did not follow that, and a separate weight for them was worse on 2026, so it does not count for them.
- Results on 2026: practice squad top 5 from 33.0% to 38.6% (93 signings); free agents top 5 from 51.0% to 50.1%, top 10 from 62.2% to 63.1% (403). The gain for free agents is small enough to be chance.
- Depth chart: a player listed first in the last three weeks who was newly out, on reserve or gone. No gain over the injury and roster signals in any clear direction, so it is only shown: who is listed first and next, and who of them is not available.
- Trade deadline (Nov. 10, 2026, 4 p.m. ET): the same for all teams. Weights fitted only on signings after it were worse in all three seasons for free agents, so the page states it and what it means (no trades; everyone released goes through waivers) and the order ignores it.
- "Out" uses the simulator's own cautious rule (a division rival and seven teams of the conference already past what it can reach), so a team can be out before the page says so. The playoff chance beside a team is the page's own simulation, shown and not an input.

### DEC-043 — Reported workouts, tryouts and visits move a team up a player's list, by a set amount
- Date: 2026-12-31. Status: Accepted (owner asked to check which free agents get called in, to raise the team's place).
- Source: the Yahoo RSS feed already used. Its items carry the article text, which names players the headline leaves out ("Steelers work out two QBs"). `lib/fabric/workouts.js` reads it as the feed arrives and keeps only the fact (player, team) with the item's link. The text is not stored and no publisher's page is opened by the project. A name counts only if it matches one player on the list with no team; hedged, denied and older mentions are skipped.
- No free, permitted feed of the league's daily workout list was found, so coverage is partial and the page says so. ESPN's feed carries no article text.
- Weight 2.5, above reported interest (1.5) and near having been with the team this season (2.8): judgement, not measured, because no record of past workouts exists. Workouts are archived from now on, so it can be tested after the 2027 season. Shown and counted for 14 days.
- Three workouts of Dec. 22 and 29, 2026 were added by hand to `data/news.json` (kind `workout`, `players`), read from the linked articles, because the feed no longer held them.
- Checked by hand on five real articles: every listed player they named was found and none was wrong. Examples of both outcomes: Minnesota worked out Darius Slayton on Dec. 15 and has him on its practice squad; the Giants worked out Adrian Martinez on Dec. 22 and Philadelphia has him.

### DEC-044 — A copy on each of the owner's computers, beside the free hosted one
- Date: 2026-12-31. Status: Accepted (owner approved the merge; asked for the project always on, from whichever Mac or PC is on, and for free hosting).
- Decision: `scripts/always-on.js` runs the server at sign-in (LaunchAgent on a Mac, Startup folder on Windows), restarts it after a crash and fast-forwards to `main`. Each computer serves itself only. The free public address stays Render (DEC-018); `--keep-awake`, off by default, stops it sleeping while a computer is on.
- Not chosen: one public address served from the owner's computers through a tunnel. Home copies read ESPN, which DEC-006 keeps local, and the address would go down when both computers sleep, which Render does not.
- Render's limits checked Dec. 31, 2026 (render.com/docs/free): sleeps after 15 minutes without traffic, 750 free hours a month per workspace, all free services suspended past that.
- Consequence: code merged into `main` runs on these computers within 30 minutes.

### DEC-049 — The large nflverse files are read a record at a time, and only what is kept is held
- Date: 2026-12-31 (first drafted Dec. 23 as the branch's DEC-037, a number main has since used). Status: Accepted (Phase 0, approved Dec. 31, 2026).
- Context: Render has restarted the hosted service (`nfl-universe`, free plan, 512 MB) for going over its memory limit since Dec. 22, most often a minute or two after a commit to `main` redeployed it, and on Dec. 31 at 07:20 UTC its health check timed out during a start. A start reads every source at once (DEC-025). The depth-chart season file grows by a snapshot of every chart every day (80 MB on Nov. 23, 94 MB on Dec. 31) and was read whole; the weekly-roster file (14 MB) became one object per player per week with all 40-odd columns; since Dec. 30 the player list and three seasons of totals (F59) are parsed the same way. Measured on Dec. 31's files with every other source refused: a start on `main` peaks at 738 MB (576 MB on Dec. 23, before the player pool).
- Decision: `lib/fabric/util.js` `csvReader` reads CSV a piece at a time with the same rules as `parseCsv`; `fetchWithRetry(..., { as: "csv", reader })` feeds a download to it as it arrives. The depth reader keeps only each team's newest snapshot seen so far. The roster reader keeps the season's rows with the 13 columns the code reads (`ROSTER_COLUMNS` in `lib/fabric/adapters/public.js`; a new column read from roster rows must be added there). `rowsFor` in `lib/fabric/pool.js` turns a row down (player list: not recent enough; totals: another season or type) before making its object.
- Checked: identical results to `main` on Dec. 31's real files (`assert.deepStrictEqual` for depth charts, rosters, the player list and each season's totals, also with downloads cut into 997-byte pieces, and the whole `/api/pool` payload byte for byte). The same start now peaks at 183 MB. No plan change and no Render setting changed.
- Checked again in Phase 0 with one set of recorded downloads read by the old and the new code: the whole public payload is identical apart from load times; peak memory at a full start 653 MB before, 195 MB after.
- `claude/kind-bohr-75erpe` fixes the same fault another way and is not merged. Its change to `test/run.js` is taken: checks that need games still to play now run on a frozen mid-season. Without it every build would have failed once the last regular-season game was played (tried: `npm test` crashed with all 272 games finished).

### DEC-045 — The event archive's size is counted as UTF-8 text in both scripts
- Date: 2026-12-31. Status: Accepted (Phase 0, item 0.2).
- `build.py` counted each accented letter, dash and curly quote as a six-character escape, so an archive of 199,706 bytes measured 200,137 and was dropped from the page. `archive_bytes` now counts as `event-archive.js` does. A test builds an archive of exactly 200,000 bytes and measures it in both.
- Limit: the page itself still writes those characters as escapes, so the archive takes slightly more than 200,000 bytes of the page.

### DEC-046 — A publish guard, reporting only at first
- Date: 2026-12-31. Status: Accepted (Phase 0, item 0.4), report-only.
- `lib/guard.js` compares a new snapshot or page with the published one: older data, finished games that no longer are, missing games, a source empty or cut by about half, impossible values. `scripts/publish-guard.js` runs in the data fetch, the rebuild and `npm run refresh`; `watch.yml` runs it after any other push to `main`. A finding opens an issue labelled `publish-guard`, which stays open until someone decides whether it was a false alarm.
- `shared/publish-guard.json` is the switch. It says `report`, so nothing is held back yet. `block` needs a full live week without a false stop, and the owner's yes.
- Before `block`: a stopped snapshot leaves the published one as the yardstick, so a wrong stop would repeat until its cause passes. Agree on an override first. The alert job reports a guard that crashed, so a silent week really is a clean one.
- Tried: all 12 damaged snapshots of the audit are stopped; replayed over the 109 snapshots and 136 pages published so far, no stop. The first version gave six false stops, because the injury report restarts empty in the middle of the page's week; it is now compared only within one report week.
- Only sources that are never rightly small are counted (`COUNTS`). In block mode a stop holds the whole snapshot back, not one source; holding single sources is Phase 3.

### DEC-047 — Failures are told by a separate job, and tests run on every change
- Date: 2026-12-31. Status: Accepted (Phase 0, items 0.3 and 0.5).
- Each scheduled workflow has an `alert` job that runs whatever happened before it (`scripts/job-alert.js`): one open issue per fault, a comment only for news or after a day, closed when the job works again. Only that job may write issues.
- `watch.yml` looks every four hours for a job that has not worked within its limit (30 to 50 hours, above the longest gaps seen) and for old published data. It runs on GitHub's own scheduler, so it cannot notice that stopping. With the secret `HEALTHCHECKS_PING_KEY` each job also reports to Healthchecks.io, which can.
- The key was added on Dec. 31, 2026. The checks are set by hand on Healthchecks.io, not in this repository. Each emails the owner at once when its job reports a failure, or when nothing has come for: `data-fetch`, `rebuild` and `watch` 30 hours; `fantasypros` and `source-check` 40; `refresh-backup` 50; `history-copy` 216. These are the limits in `scripts/run-watch.js` (`watch` has none there; 30 was chosen), so change both together. `watch-push` has no schedule and is set to 365 days.
- `scripts/job-alert.js` creates a missing check by itself (`?create=1`), but with Healthchecks.io's default times, too short for GitHub's late starts: a new job needs its limit set by hand.
- `tests.yml` runs `npm test` on pushes and pull requests, read-only and without secrets. It does not block a merge.

### DEC-048 — A weekly copy of the history, restored once before it is kept
- Date: 2026-12-31. Status: Accepted (Phase 0, item 0.6), in part.
- `history-copy.yml` saves `main` as a git bundle on a dated release (6.7 MB today) and never deletes one. How to restore: `docs/RESTORE.md`. It is the same GitHub account, so it does not cover losing the account.
- Forced pushes and deletion of `main` are not blocked yet: that is a repository setting, refused to this session, for the owner to make.

### DEC-050 — Casting uses the browser's own Presentation API and a screen made for a TV
- Date: 2026-12-31. Status: Accepted (owner asked to cast the page to a TV).
- Decision: `?view=tv` is a read-only screen that turns its own pages. The Cast button opens it on a Chromecast through `PresentationRequest`: Chrome on a computer draws the address off screen and streams it to the TV, so the copy at `localhost` works too and ends when the sending tab closes (w3.org/wiki/Second_Screen/Implementation_Status, read Dec. 31, 2026).
- Not chosen: Google's Cast SDK with our own receiver. It needs a registered app, a Google script on every page (a wider content policy) and a public address, and the TV could not reach a home copy.
- Limits: Chrome on Android sends only registered Cast apps this way, and Safari has no such call, so phones are told how to mirror their screen.
- The screen adds no data and no model: the games, simulation and headlines are the page's own, with the same words for pregame, live and out-of-date chances. A home copy's ESPN data stays on the owner's computer and TV (DEC-006).

### DEC-051 — When Open-Meteo refuses the server, it uses the forecast the data fetch saved
- Date: 2026-12-31. Status: Accepted (owner said yes to it).
- Context: Open-Meteo answers the hosted site with 429 (daily limit per network address; Render's is shared). GitHub's data fetch gets its forecast normally. The National Weather Service backup has no gusts and no rain or snow amounts.
- Decision: the server reads the published `data/fabric/latest.json` from GitHub, only while refused, and prefers its Open-Meteo forecast to the backup when it is under 12 hours old, newer than the server's own and made for the same kickoff. The page says "saved forecast, 5h old"; Open-Meteo is still reported down.
- Read from GitHub, not from disk: Render does not redeploy on data commits (DEC-025), so its own copy can be older.
- A saved forecast must never be saved again as new: the snapshot script does not read it, and `validatePublicSnapshot` refuses it.
- Consequence: such a forecast can be up to 12 hours older than the backup's.

### DEC-052 — The TV screen has a main video that always plays
- Date: 2026-12-31. Status: Accepted (owner: "look like sports center with a main video playing at all times").
- Decision: official NFL and team videos from the feeds already read, in YouTube's own player, one after another without end: shows and highlights take turns with press sessions, a team in focus first, videos already checked as embeddable before unchecked ones. A refused or stuck video is skipped. No ESPN name, logo, graphics or video is used: only the general layout of a sports news program.
- Not possible: a live channel or game. The NFL Channel and live games cannot be embedded (DEC-022), and re-showing them is not authorized (F48).
- YouTube's rules (DEC-022) kept: nothing is drawn over the player, it is far over 200 by 200 pixels, it is the only player on the page (NFL TV stops while this screen is open), and YouTube's terms are linked beside it.
- Sound: on for a cast and after a click; otherwise browsers allow only a muted start, and the screen says which key turns it on. Opening this screen is taken as asking for video, so NFL TV's "turned off" and the reduced-motion setting do not stop it.

### DEC-053 — Data rules, and a source list the code is tested against
- Date: 2026-12-31. Status: Accepted (owner started Phase 1 and approved the starting rules).
- The public repository is the permanent record (owner, Dec. 31, after a comparison with a private one): free, already copied weekly, and others can check what was forecast and when. Only data that may be published goes in; removing something later means rewriting history.
- `docs/DATA_RULES.md` says who leads for each fact, when data is stale, the labels and what may be kept. The code does not apply the new freshness limits or labels yet.
- `shared/sources.json` lists every outside source. `test/sources.test.js` fails when the fabric has a source, or the code an outside address, that is not listed. It cannot see an address put together from parts.
- Sleeper's list is shown on the live site and no longer saved: sources marked "live-only" are switched off in the saved snapshot, so the static page loses its "Fantasy trends" section. Its terms changed on Dec. 22 and are unread.
- Depth charts: every rank may be kept, credited "ESPN via nflverse" (the recommendation was starters only).

### DEC-054 — A permanent record: one line for each change, one manifest for each run
- Date: 2026-12-31. Status: Accepted (owner started Phase 2 and approved the merge).
- Where: `data/fabric/log/<season>/<date>/<time>.obs.ndjson` (changes) and `.run.json` (manifest), not the `data/obs` and `data/runs` of the plan: inside `data/fabric` the fetch already commits it and Render already ignores it. A line is `{entity, field, week?, value, src, seen, by?}`; the run, method and hash stand once in the manifest, not on every line.
- Recorded: kickoffs, final scores, both sources' lines, head coaches, injury status, practice and body part, roster team and status, names and positions, depth-chart order. Taken from what the source sent, not from the page's shorter copy. Only sources marked `yes`, `part` or `derived` in `shared/sources.json` that answered in that run; never Sleeper, ESPN's JSON, nfelo, FantasyPros, or another company's player number.
- `value: null` means the source stopped saying it. When half or more of 20 or more values vanish at once the file is taken to be short: nothing is recorded as gone, and the manifest and the log say so. A player whose whole team is missing from the roster file (a bye, or out of the playoffs) is not recorded as gone. An answer older than the recorded one never replaces it.
- Never edited: files are created only if absent, each manifest holds the hash of its lines and of the run before it, and `test/record.test.js` fails on an edit or a deletion.
- Backfill: the 109 stored snapshots are replayed and marked `backfill`. "Seen" there is when the snapshot's source last answered, up to hours after the source changed. Players listed without an id got one only where a later snapshot gives exactly one for that name and team (`by: "name and team"`).
- Forecast chances are not repeated here: `data/snapshots/` keeps them by day and is not overwritten.
- One download: the fetch keeps the games and injury files it received in `.cache/downloads` (never committed); the build uses one only if the address, the hash and an age under an hour all match, else it downloads as before. `D.inputs` holds the hash of each file the forecast was made from; the time is in the build's log and in the manifest with that hash.
- Not done: the page does not show the record (Phases 4 and 5), and a final score is recorded only while its week is last, this or next week's.

### DEC-055 — Checks, two clocks, conflicts and labels
- Date: 2026-12-31. Status: Accepted (owner started Phase 3 and approved the merge).
- **Checks** (`lib/fabric/checks.js`): every answer is checked before use for missing columns, ids, duplicates, impossible values, a file cut short (under half the median of the last 14 good runs), and too much changing at once (over 20% of one field; 60% for depth charts from April to September, because 48% changed on Sept. 1, 2026). They **only report**: the finding stands in the run's manifest, the job's log and System health, and the data is used. `"checks": "hold"` in `shared/publish-guard.json` makes a failing file be refused, so the last good data stays with its real age; that needs a live week without false alarms and the owner's yes. A person lets a held file through by adding its hash (or a rule and an end date), a reason and a date to `accepted`. So that nothing is held for good, moved kickoffs are only noted (the league sets week 18's times by the dozen) and a mass change that has stood for a day in three fetches is let through.
- **Known limit of hold:** it protects the feed, not yet the forecast. `scripts/build.py` downloads the schedule itself when it has no kept copy, so it could still use a file the feed refused. To be closed before hold is turned on.
- Rosters and depth charts are measured per team, since the weekly roster file leaves out teams on a bye.
- **Two clocks** (`lib/fabric/clocks.js`): "checked" is when we last got a good answer, "facts as of" the newest date the source itself gives; without one the page says unknown. The limits are the owner's (`docs/DATA_RULES.md` section 2). The schedule is not judged by the age of its last result but by whether a result is overdue.
- **Conflicts** (`lib/fabric/conflicts.js`): named with both values, the rule, and which is shown. Kept in the permanent record as `conflict.*` lines from `checks`; closed only when the two values were compared again and agreed; a comparison that could not be made (a late source, a game under way) closes nothing. Lines read more than three hours apart are named "one is older" and not recorded: over 109 snapshots, 749 pairs were read closer together and none differed by the limit, while all 11 differences known before were timing.
- **Labels** (`src/universe/04-labels.js`, used by the page and the assistant): worked out each time from who the source speaks for (`authority` in `shared/sources.json`), its state, its checks and open conflicts. The label ages with the page: a saved copy, or a page whose server stopped, loses "Verified" once a limit passes. An injury report from an earlier week says so, and a source that gives no date for its facts is never "Verified". The confidence percentage is gone from both. Stricter than the approved rule in one way: two sources agreeing is not yet used to give "Verified". The AP story carried by two sites counts once.
- One score without the other no longer makes a game final with a 0.
- Not done: conflicts are not settled by hand anywhere, only opened and closed by the data; no reliability figures for each source; the comparison with The Odds API has not run since it returned no data (14 credits left until January). The server does not read FantasyPros's file or the roster history, so those two comparisons are made only by the data fetch.

### DEC-056 — Corrections, past dates, traceable forecasts, and a season archive
- Date: 2027-01-01. Status: Accepted (owner started Phase 4 and approved the merge).
- Nothing new is stored for corrections or past dates: both are worked out from the permanent record each time (`lib/history.js`), so they cannot drift from it.
- **Three things are kept apart.** News: a value changes before its event is over. **Corrected**: the old value was still being given after the event was over, or a final score changed. **Unclear**: it was last seen before the event and the new one first seen after, so it may have been ordinary news noticed late. Only dated fields can be corrected (kickoff, final score, injury status, practice, body part); rosters, coaches, depth charts, names and lines simply change. No source gives a reason, so each says "not stated".
- Found in the record so far: the two known kickoff changes of Nov. 22 and eleven injury designations of weeks 12 to 16. All are "unclear": no proven correction exists yet. The roadmap called the kickoffs corrections; the record cannot show that.
- **Past dates** (`npm run record -- PIT --on 2026-12-01`): `then` is what had been seen by that moment; `now` is what is known today, only for events already over by then; anything else says it could still change. The record of the game's or the date's own season answers. A date means the end of that day in UTC. Backtests must use `then`.
- **Forecasts** (`npm run trace -- 2026-12-18`): the one in force is the last one saved by then, by the commit's time. The page it came from is in git with every value the model used, so it can be made again: all 35 saved forecasts come out the same, number for number. New ones also hold the hash of each input file, of the page, and the time of its data fetch. For forecasts before Dec. 31, 2026 no input hashes exist.
- The input files themselves are not kept: the games file states no licence, and the page already holds what was used. So the model's step from page to forecast can be repeated; the build's step from files to page can not, only checked by hash.
- **Archive** (`npm run archive`): record, events and saved forecasts in one file with a hash for each, read back after writing (162 files, 0.7 MB today). The check also follows the record's own chain of hashes; the archive's own hash must be kept elsewhere. Plain text, not the planned Parquet, which would need a package. Publishing it in a locked GitHub release waits for the season's end and the owner's word.
- The assistant has one new tool, `get_history`.
- Not done: nothing of this is on the page yet; the corrections list belongs to the Data Health page (Phase 5).

### DEC-057 — System health opens with what needs attention
- Date: 2027-01-01. Status: Accepted (owner started Phase 5 and approved the merge).
- The System health panel stays one panel, with no second dashboard. First a list of what needs attention, worst first: **fault** (wrong or missing now) or **look** (worth checking). The panel's title carries the count, so it shows while folded. All detail is below, folded.
- One rule set (`src/universe/05-attention.js`) serves the panel, `/api/health`, the assistant's `get_source_health` and `npm run health`. No blended score.
- Not listed, so that the list is usually empty: sources switched off on purpose, still loading, or late inside their limit; lines read hours apart; unclear changes (counted under Corrections); a saved page's own ageing until 12 hours.
- What a page cannot see for itself comes from a saved report (`lib/health.js`): scheduled jobs, conflicts opened and closed, corrections, checks, gaps, failures in 7 days, a 30-day trend, and whether the permanent record is whole. It is worked out at each build and embedded as `D.health` (about 7 KB). Everything in it is as of the last data fetch, so the same files give the same page.
- Scheduled jobs: the data fetch asks GitHub when each job last worked and saves `data/fabric/jobs.json` (`scripts/run-watch.js --save`), with read-only access to runs. Limits are those of the run watch (DEC-047). If that fails, the data is not affected and the page says the jobs are unknown.
- From March to mid-September a missing nflverse file for the new season is one "look" line, not a fault: it does not exist until nflverse makes it. A real move of those files in that time would show the same way.
- A fault shows after the next data fetch and page rebuild; a source failing on the live server shows at once. If the rebuild itself stops, the page says so once its last data fetch is over 30 hours old; the emailed alert is sooner.

### DEC-058 — Safety and upkeep
- Date: 2027-01-01. Status: Accepted (owner asked for it and approved the merge).
- **Workflow actions** are locked to exact commits, with the version named beside each (`checkout` 7.0.1, `setup-node` 7.2.0, `setup-python` 7.1.0, `cache` 6.1.0). They no longer update themselves: look for new versions a few times a year. Every job runs Node 24 (Node 22 support ends Apr. 30, 2027). The hosted server's own Node version is not set here.
- **Waiting when asked** (`lib/fabric/polite.js`): after a 429 or 503 with `Retry-After`, no source asks that host again until then, at most a day; waits of up to 3 seconds are waited out. The wait is saved beside the cache, so a restart or the next scheduled fetch keeps it. Without that header nothing changes.
- **Size limits**: 20 MB for JSON, 40 MB for text, 400 MB for files read a piece at a time (depth charts were 95 MB), 60 MB for the page build's inputs, 20 MB for FantasyPros. An answer over its limit is stopped and not asked for again in that run.
- **Files whole or not at all** (`lib/files.js`, `write_whole` in `build.py`, `save` in `fetch_fantasypros.py`): written beside the old file, then renamed. Research scripts run by hand still write directly.
- **Browser test** (`npm run test:browser`, its own job in `tests.yml`): the page built from the current code, every view, desktop and phone, with two planted faults it must catch. No package is installed. It is not part of `npm test`, so the data jobs, which publish a page every three hours, do not depend on Chrome; a page broken by data alone would not be caught by it until the next code change.
- **Development agents** name their tools. None can reach the owner's connected accounts (mail, calendar, hosting and so on); reviewers cannot edit files with the edit tools, though they keep the shell, which they need to run tests; the researcher has no shell.

### DEC-059 — MCP server speaks 2026-07-28
- Date: 2027-01-01. Status: as DEC-058.
- The server now answers both eras: requests that name version 2026-07-28 (no handshake, `server/discover`, `resultType`, cache hints) and older clients that open with `initialize` (2025-11-25 added). Nothing is remembered between the new requests. Same tools, still read-only. Checked against the published specification text and this repository's tests, not with a client that speaks only the new version.

### DEC-060 — This season's forecast accuracy on the page (F05)
- Date: 2027-01-01. Status: as DEC-058. Started ahead of phase 6 at the owner's request.
- `season_card` in `scripts/calibration.py` scores the saved daily forecasts at each full build; the simulator page shows it. One forecast a game, saved before the game's day.
- **Ours and the sportsbooks' are kept apart.** Once a line is posted the page uses it unchanged, so the last forecast before a game says little about our ratings. "Our own estimate" is the last chance saved while no line was posted. The sportsbooks' row uses the same games but a later line, which knew more; the page says "later".
- First figures: ours 43 of 61 (Brier 0.207), sportsbooks 43 of 61 (0.202), last forecast 55 of 77 (0.202). Too few to judge by, and the page says so with the range. Games before Nov. 24 had no saved chances. Playoff chances are not scored: that waits for the season's end (N6).
- Shown only; it does not reach the model.

### DEC-061 — "What does my team need?" (F02) and two weather fixes
- Date: 2027-01-01. Status: Accepted for the build (owner: "Start both"; F02 had been on hold since Nov. 25); the owner approved the merge.
- **What it shows**, in the simulator and in each team's panel: the chance of the playoffs, the division or the No. 1 seed for each way the team's own games can go; what still helps most if it wins them all; and the other games to root for, with the chance if that team loses and if it wins. It opens on the first goal not yet settled.
- **From the same simulation**: `simulate` counts a few more things for the chosen team (`need`) and draws nothing extra, so no forecast changes. `needView` and `needHead` in the engine turn them into figures and sentences for both places.
- **A simulated share is never written as 0% or 100%.** "Certain", "Out", "clinched" appear only when simple arithmetic on wins proves it (`certain`, the same test as the flags in the standings). It misses cases that need tiebreakers, and the page says to check the league. F03 (full clinching scenarios) is not done.
- A game is listed only when its swing is 3 points or more and over 3.5 times the simulation noise. With more than two games left, rows are records ("Go 9-2") instead of game-by-game results.
- The headline says "if they win..." only with at least 100 such seasons or proof behind it, and "With your picks" whenever a visitor's pick, not only finished games, is counted. A game that ends in a tie stays open until the next rebuild, and the page says so.
- The swings compare seasons where a team won with seasons where it lost. A team that wins is also slightly better than thought in those seasons, so a swing can include a little of that.
- **Snowfall** is no longer divided by 2.54: Open-Meteo already sends inches (probed Nov. 25, R5). Besides the amount, light snow could round to nothing and lose the snow flag. **Buffalo's coordinates** are now those of the stadium opened in 2026 (42.7729, -78.7922; OpenStreetMap field outline in R5, Wikipedia within about 15 m). Saved records keep what they recorded.
- Not done: the 2026 international venues are still missing from `neutralSites`; none of the games left is at a neutral site.

### DEC-062 — Practice report through the week (N5)
- Date: 2027-01-01. Status: Accepted and merged into `main` (owner: "yes start", "Merge it to main").
- **What it shows**: in each team's panel, every listed player's practice day by day and his game status, for the newest week and the two before it; in a game's panel, both teams, folded.
- **Where the days come from**: nflverse's injury file keeps one line per player and week, overwrites it and gives no dates. `lib/practice.js` works the days out from the permanent record (DEC-054), which notes every change and the time of each file. Files appear around 2 a.m. and noon Eastern; one from before 2 p.m. Eastern is taken to speak about the day before. The last file for a day decides. A day nobody on the team was listed, and the day before a weekend or Monday game (no report is due), get no column. Nothing is stored and no day is filled in.
- **Limits, said on the page**: two equal marks running can mean no new report; a dash means no practice line. Days exist from Dec. 30, 2026; earlier weeks show the last listing only. It is made at each page build (every three hours), so the live injury list above it can be newer.
- **Checked** against FantasyPros's own daily lines for quarterbacks on Jan. 1: on Sunday teams all eight with both days match on both, and one more (New Orleans) on the only day FantasyPros had. Saturday teams' days are numbered from Tuesday there, so they were not counted.
- Descriptive only: not in the forecast, the burden index or the starter estimate. Practice trends for the starter estimate need a season of days first.

### DEC-063 — The playoff bracket
- Date: 2027-01-01. Status: Accepted and merged into `main` (owner: "Start playoff bracket", "Merge it to main").
- **Found first** (rehearsal on a scratch copy with made-up results for weeks 17 and 18 and a wild-card round): the page kept building and the tests passed, but there was nothing left to pick, and playoff results were never read: every simulated season replayed the whole postseason, so a team already knocked out kept a chance to win the Super Bowl. With no game open the simulator also ran only 200 seasons; it now always runs 8,000.
- **Data**: `playoff_games` in `scripts/build.py` puts the schedule file's playoff games in `D.post`. No new source.
- **Seeds**: our tiebreakers, which give every wild-card matchup of 2020 to 2025 exactly (`test/bracket.test.js`, `test/fixtures/playoffs.json`). Once the league's own matchups are in the file they decide who plays whom, and ours only order the hosts. A score that comes late is no clash: an order stands if the listed later games fit any way the open games can end, and a team listed in the next round counts as having won. Six listed wild-card games mean the regular season is over, even if one of its games never got a score. A schedule that fits no order of seeds (`clash`) is not used and no bracket is shown.
- **Forecast**: `simulate` keeps results fixed, uses a posted line as it stands (as in the regular season) and plays the rest. So knocked-out teams are at zero everywhere the forecast is used. Before the regular season is over nothing changes.
- **Page**: a bracket with picks and each team's chance to reach each round (`simBracket`). Until the regular season is over it is a preview from today's standings and changes no other number; after that it leads the simulator, cards about games still to play are hidden, and team panels show "Playoff run".
- **Limits**: results come with a page rebuild (about three hours), not live. Playoff forecasts are not scored in the accuracy card, and ratings take no account of players returning or resting. A visitor's bracket picks stay in the browser and do not reach the command center.

### DEC-064 — Headlines: more ways of saying a player is out
- Date: 2027-01-01. Status: Accepted; merged into `main` on the owner's word ("Put it live").
- Context: the owner asked for Yahoo's NFL feed (`https://sports.yahoo.com/nfl/rss/`) and for the site to analyze it. The feed was already on (`rss-yahoo`, DEC-012), at an address that redirects to that one. On the day's 50 headlines, "CeeDee Lamb not expected to play" and "Eagles rule out ..." scored the same as filler.
- Decision: read the feed at its current address. In `lib/fabric/score.js`, "rule(s) out", "not expected to play", "will not play", "expected to miss", "sits out" and waiver claims weigh the same as "ruled out" (75); "cleared to play", "good to go" and "injuries" the same as "injury" (45). Talk of not ruling something out, of ruling out a trade or retirement, and of a team missing the playoffs does not count.
- Unchanged: only the title, link and time are used (the feed's article text is left alone); two headlines from one outlet stay separate; a headline is a claim, sorts the feed only, and is not a forecast input.
- Known gap: a headline that names a player but no team gets no team and stays capped at 40.

### DEC-065 — Season statistics from nflverse's files (NU-031)
- Date: 2027-01-01. Status: Accepted; merged into `main` on the owner's word ("Commit and merge").
- **What**: `scripts/stats.py` reads nflverse's play-by-play, team, player, weekly, snap, FTN charting and participation files, and saves one small file a season in `data/stats/` (1999 on). The Statistics page shows them, with the source and formula of each number.
- **Why not an API**: no free NFL API found gives both the depth and the right to publish. nflverse's files do, cost nothing and need no key.
- **Three kinds** are marked everywhere: raw, calculated, estimated. A statistic the source did not record in a season is empty, never zero.
- **Left out on purpose**: nflverse also carries Next Gen Stats, Pro Football Reference, contract and pre-2023 participation data. The upstream sites' terms do not allow republishing them.
- **FTN's charting is share-alike** (CC BY-SA 4.0), so what is derived from it sits in its own files (`data/stats/charting/`) with that licence.
- **Two sources that disagree** are both kept and the difference is shown. Team sacks are counted from the plays, because the team file leaves out sacks credited to no player (nine in 2026); the plays match ESPN for the six teams compared.
- **A changed past number** is logged with both values. A file with fewer games, a missing team or a repeated player is refused and the last good one stays.
- **Refresh**: a step in the data fetch, every three hours, that downloads only files with a newer date. It may fail without costing the data fetch anything.
- **Reviewed** by a separate agent: 13 findings, all fixed with tests, not reviewed again. The worst: penalty plays left out of 1999 and 2000, refused files reported as working, a late team file logged as corrections, and a cut-short charting file replacing a good one.
- **Not in the forecast.** The engine and the model scripts do not read it, and a test checks that. Using any of it needs a backtest first.
- Undo: remove the step, the button and `data/stats/`. Nothing else depends on it.

### DEC-066 — Dashboard fixes from a look at the live site
- Date: 2027-01-01. Status: Accepted by the owner ("Fix all seven"); merged into `main` on the owner's word ("Put it live").
- **Reserve lists count as injuries.** The brief said "0 on injured reserve" for every team, because the public injury report lists nobody there; the roster file does. The brief, the team panel, the map and the MCP answers now count both, each player once. The burden index weighs a reserve player like injured reserve, so its values are higher than before and the order of teams changes. Still descriptive, not a forecast input.
- **Room for the news.** From 1660 px wide the right side has two columns, with the news as tall as NFL TV and the panel under it. Narrower, the news is at least 320 px high and the column scrolls. A saved layout, size or divider still wins.
- **Feed buttons add up.** "News" with "Breaking" shows both. Before, the second choice hid most of the first.
- **Old stories give way.** In the ticker and the brief's first line an item loses 8 points of importance for each day after the first. The saved score, the alerts and the feed do not change.
- **Nothing moved is said as such.** Under 3 points of playoff chance (the simulation's noise) or 2 points of win chance from the lines, the brief says no team or line moved that much.
- **Map.** Team abbreviations show without zooming when the map is drawn large enough to read them; division names keep off dots and labels. The two "soon" buttons, which did nothing, are gone. The helmet in the legend was blank because two files defined `helmetIcon`; every file in `src/universe` shares one scope, so the later one won.
- **"Checked 4m ago" instead of "LIVE · 4m"** on healthy badges: the time is when the source was last checked, which is neither a live score nor proof of something new. Red LIVE marks on games in progress are unchanged.
- **Reviewed** by a separate agent: 9 findings. Fixed: league-wide wording under a focus, two columns beside a visible scrollbar, map names after a resize, a starting quarterback on a reserve list not reported as out, the roster source missing from MCP answers, and three wordings. Left: data saved before this change keeps its old burden until the next data fetch. The fixes were not reviewed again.
- The 8 points a day and the 2-point line threshold are judgment, not measured.

### DEC-067 — FOX Sports headlines
- Date: 2027-01-01. Status: Accepted; merged into `main` on the owner's word ("Add FOX Sports").
- Context: the owner asked whether we read the feeds on rssfinder.app. Of its seven, only ESPN's was in use. FOX's RSS page says its feeds are free for non-commercial use with attribution.
- Decision: read FOX's NFL feed (`rss-fox`) like Yahoo's and ESPN's: a headline is a claim, scored and grouped by the same fixed rules. Only the title, link and time are used. The feed also carries the article text and byline; neither is read, so FOX stories add no workout names, and a reporter is recognized only when the headline names him.
- FOX's general terms bar using its content to train AI, so the MCP server, which hands data to AI tools, does not read this feed.
- Left out: CBS and ProFootballTalk (general terms restrict reuse; the owner chose not to), The Guardian and Yardbarker (terms not read), The Athletic's Cowboys feed (gone).
- Undo: remove the address from `URLS.rss` in `lib/fabric/adapters/public.js` and the entry in `shared/sources.json`.

### DEC-068 — Season statistics stay out of the forecast
- Date: 2027-01-01. Status: Accepted (owner asked for the test). No change to the model.
- None of 14 statistics lowered the error on 14 unseen seasons (`docs/BACKTESTING.md`, last section). The likely reason: point spreads and scoring margin already carry what they say.
- Look again when: FTN charting has about eight seasons, or a forecast is wanted that does not use betting lines.

### DEC-069 — Clinching with tiebreakers, and a corrected in-game chance
- Date: 2027-01-01. Status: shown to the owner, then published ("Publish both").
- **Clinching:** nflseedR 2.1.0 (MIT) runs unchanged in its own job in `rebuild.yml`. It can only read, and its packages are locked to one date. `scripts/clinch.R` writes `data/clinch.json`; the build embeds it as `D.clinch` only if every result it used is unchanged. An older file is still right, only incomplete.
- Checked against the NFL's own flags for 2016 to 2025, weeks 9 to 18 (3,040 team-weeks): nothing missed. Two flags came a week early, both in week 15 of 2022, before the Buffalo and Cincinnati game that was later cancelled and is not in the file.
- `certain()` uses it beside the page's own arithmetic. Visitors' picks only add results, so they cannot undo a clinch. What a pick would settle is still simple arithmetic.
- R is installed only after a new result (`scripts/clinch_due.py`); other runs take seconds. One trial install hung, so each try is stopped after three minutes and made twice.
- A failed clinching job does not stop the rebuild; it has an alert of its own. A season with a cancelled game stops the script (it expects 272 games) and needs a look.
- **In-game chance:** see `BACKTESTING.md`, last section.
- Undo: delete `data/clinch.json` and the `clinch` job; the page goes back to its own arithmetic.

### DEC-070 — Playoff games in the saved forecasts, and picks in a link (NU-032)
- Date: 2027-01-02. Status: Accepted; merged into `main` (owner: "build all of these", "Merge it to main").
- **Playoff games** are added to each day's saved forecast once the league's own matchups are in the schedule file, never from our preview. They are scored apart from the regular season: 13 games a year would only blur its figures. The leakage rule is unchanged (only a file dated before the game's day counts).
- **Picks in a link**: `?view=sim&picks=1*NYG*2*17-NYG-KC*p-DEN.NE`. Version, team, win-chance mode, winners by week, then the bracket (`r` the real field, `p` a preview). Everything is in the address: no account, nothing stored on a server. The reader trusts nothing in it.
- Opening a link never touches the visitor's own picks: they are replaced only on "Keep as my picks". Picks for games already played are left out and counted on the page. A preview bracket is not laid over the real one.

### DEC-071 — Season report card (NU-032)
- Date: 2027-01-02. Status: Accepted; merged into `main`.
- For all 32 teams, the playoff, division and Super Bowl chances saved through the season beside what happened. `odds_card` in `scripts/calibration.py` picks the files (the first saved, then the last before each later week's first game); `reportCard` in the engine works out the outcomes from results. Neither is stored or typed.
- No score is shown until every team's fate is known (after Jan. 10). Before that only certain fates are marked.
- Stated on the page: nothing was saved before Nov. 20, 2026, and one season of 32 linked outcomes proves little. It does not change the model.

### DEC-072 — Full team page and dated roster moves (NU-032)
- Date: 2027-01-02. Status: Accepted; merged into `main`.
- **Team page** (`?view=team&team=NYG`, `src/universe/26-team.js`): the team panel's sections laid out as a page, plus the division, the whole schedule, statistics, draft position and roster moves. It reuses the panel's code, so the two cannot disagree.
- **Roster moves**: nflverse's `transactions` file, read at build into `D.moves`. Days only. The source leaves out activations from a reserve list, practice-squad releases and the non-football lists, and the page says so; it is never used to say who is on a team today. A code we do not know, or whose meaning is not certain (FS01, SU04, EX05), keeps the file's own words. Rows are joined by player id only.
- **Overlap with the live transactions source**: settled in DEC-074.

### DEC-073 — A type check for the server's code (NU-032)
- Date: 2027-01-02. Status: Accepted; merged into `main`.
- TypeScript reads the plain JavaScript in `server.js`, `lib/` and `mcp/` (`npm run typecheck`, `tsconfig.json`) and reports misspelled fields, missing arguments and wrong kinds of value. It runs on every push. The files stay JavaScript and nothing is added to what ships: npm fetches the two packages, at fixed versions, for the check alone.
- The first run gave about 30 complaints, none a real fault; they were settled with comments and a few small edits. Strict mode is off: it would give thousands of complaints for little gain. The page's own modules are not checked: they are joined into one script, which the tool cannot follow.

### DEC-074 — Roster moves from nflverse's transaction list (NU-033)
- Date: 2027-01-01. Status: Accepted (owner: "Build nflverse"). Merged into `main` Jan. 2, 2027.
- **What it adds**: the public site can say a player was claimed, signed, traded, waived or released, and on which day. The source is nflverse's `transactions` release (new Dec. 25, 2026), which takes it from the NFL. Before this, moves came only from weekly rosters, which cannot say "claimed" (DEC-038).
- **The rosters still lead** for which team a player is on. The list adds words and a day to a roster move when player id, team and week agree. A move only on the list is shown apart, as having no matching change in the rosters. Players are matched by id, never by name. When the two could not be compared, nothing is called missing (`pool.txDay` is absent): no schedule, or a list whose newest day is more than 3 days before the day the roster file was made (from September to December of 2024 to 2026 it never went more than 2 days without a row).
- **Whether a claim or signing still stands** (review of Jan. 2, 2027): a later reserve-list, suspension or exemption row with the same team leaves it standing; a waiver, release, retirement, an unknown code or a row with another team ends it. So do rosters that show the team no longer has him, judged by his newest weekly listing and the one before it (`isOver` in `lib/fabric/transactions.js`, second review of Jan. 2, 2027):
  - let go by that team in or after the week of the signing, unless the list dates the exit before the signing, or he was on its practice squad the week before and signed to that practice squad again in the same week (good in 39 of 41 past checks; signed before that week, in none of 15);
  - back on its practice squad from its roster in a week after a signing to the roster;
  - new to another team since, with no day for that on the list;
  - not on the team's next list.
  When in doubt it is not said to stand, and the waiver warning stays. Measured on the 2024 to 2026 seasons (three days a week, the list up to two days behind): 94 more checks where he was in fact gone are now told as over, and 22 where the signing did hold are no longer vouched for. Two kinds of case stay wrong: the 2 in 41 above, and exits neither file shows yet.
- **A practice-squad signing does not take a player off the market**: other teams can still sign him to their roster, so he stays in their order with a note, except for his new team's next opponent. The team whose practice squad he left can sign him too, and its depth chart no longer counts against him.
- **ESPN stays local** (DEC-006). The local server keeps showing ESPN's transactions; nflverse's are used where ESPN's are absent, never both.
- **Label**: "Reported by NFL transactions via nflverse". It is not named as a leading source; that order is the owner's (DEC-053).
- **Limits**: a new file twice a day (about 07:00 and 17:00 UTC), days without times. nflverse says practice-squad releases, returns from reserve and reserve/future deals are missing. In March last season's file is used until the new one has rows.
- Descriptive only: not in the forecast.
- **Beside the team page's roster moves** (DEC-072): those are made at each page build from the same file and go back to the start of the season; this source keeps the last seven days current between builds, for the feed, alerts and Free agents page. The team panel lists older transactions from here only when the page has no dated moves of its own.

### DEC-075 — What can be settled this week (F03, NU-034)
- Date: 2027-01-02. Status: Accepted (owner: "Build all seven"). Merged into `main` Jan. 2, 2027.
- **Every line is proved, none is simulated.** `scripts/scenarios.R` puts combinations of the week's open results into the season and asks nflseedR (MIT) whether the team has clinched or is out whatever happens elsewhere. Up to three results with ties, four without; later sizes only when they fit the time allowed (`upTo` says how far it went). Longer combinations are not looked for, and the page says so.
- **Checked on past seasons**: weeks 16 to 18 of 2021 to 2025, 15 weeks. All 233 lines that came due were true. They foresaw 232 of the 237 things that were settled; the other 5 needed a longer combination.
- Runs in the `clinch` job after `clinch.json` is uploaded, so a failure or time-out cannot cost the clinched flags or the page. The build uses `data/scenarios.json` only when every result it was made from is unchanged and every game it names is still open.

### DEC-076 — The Back button (NU-035)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- A page the visitor opens is a step in the browser's history; a change the page makes by itself replaces the address. A game's panel is its own step. Back never changes saved picks.

### DEC-077 — A page for each finished game (F58 part 2, NU-036)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- **Source**: nflverse's play-by-play and weekly files (CC BY 4.0), by `scripts/games.py` in the data fetch. One file a game in `data/games/<season>/`, served at `/api/past/<id>`; the static copy has no server and says so.
- **Kept**: score by quarter, drives, team statistics, box score, and scoring plays in our own words. Not kept: the play list and the league's descriptions. Where nflverse's own team file has a figure, it is used over ours.
- **A game whose plays do not add up to its final score is left out and named**, not shown. All 241 games of 2026 so far add up.
- No forecast is shown for a finished game here; the accuracy card does that.

### DEC-078 — The daily digest (F40, NU-037)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- Fixed rules, no AI and no cost (`src/universe/27-digest.js`, used by the page and by node). It compares today's forecast with the last one of an earlier day: results, upsets, what was settled, whose chances moved by enough to matter and the main cause, and our own news items with their links.
- `data/digest/<day>.json` may change during its own day (UTC) and never after it.
- Each digest keeps where it left off (`state`), and the next starts there, so nothing is told on two days. In the playoffs it gives results and who is out; chances to make the playoffs are over by then.

### DEC-079 — Team calendars and feeds (F09, NU-038)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- `/calendar/<TEAM>.ics`, `/feed/<TEAM>.xml` and `/feed/all.xml`. A week listed at one and the same time has no times yet and is shown as all-day.
- Publishers' headlines are left out of the feeds: their terms allow showing, not passing on. Only our own summaries with a link to the source, results, chances and roster moves.

### DEC-080 — A picture of the picks (F06, NU-039)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- Drawn in the visitor's browser; nothing is uploaded. It carries the date and says the chances are estimates. No team logos or photographs.

### DEC-081 — One set of numbers (F07, NU-040)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- The simulator and the command center run the same forecast: 20,000 seasons, one seed, the same results and in-game chances, through one worker (`NFLU.simShared` in `03-sim.js`). With nothing picked the simulator shows the front page's counts and says so; with picks or a what-if it says the numbers can differ, and gives the front page's.
- The engine has no state shared between the two beyond that. Where the browser allows no worker both use 8,000. The simulator keeps its own run and its own live feed only for a page where the command center could not start.
- Fixed on the way: the front page's in-game chance ignored who has the ball (a wrong field name), though DEC-069 had added it.
- Cost: a pick takes about 0.6 seconds here (longer on a slow machine), in the background; until it is in, the page keeps the last numbers.
- A game in play or finished can still be picked the other way ("what if they had lost?"). That counts as the visitor's pick, lasts until the game's state changes or the page is reloaded, and taking it back restores the result.

### DEC-082 — Who is next behind an injured starter (F16 in part, NU-041)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- From ESPN's depth chart by nflverse, already read. Shown as what the chart says, never as who will play. Somebody who is out himself is passed over by name; nobody listed is said as such, and so is a next man who already starts elsewhere.
- The chart numbers all receivers in one run (1 to 7) but they fill three places (`pos_slot`). Only number 1 was called a starter; now the first man in each place is. This changes the starter flag of second and third receivers, and with it the descriptive burden index. Neither is a model input.
- Not done: any effect on the forecast. That needs a backtest (F16).

### DEC-083 — A season that is over (F64, NU-042)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- A team that `certain()` says is out, was knocked out, or won it all gets a season review and the next draft in place of settled odds (`29-offseason.js`), in the panel and on its page. Every figure is counted from final scores. The draft place is an estimate until results settle it.
- A place in the division is by record; teams level share it, until the league's tiebreakers decide a winner: whoever is level with the winner is then second.

### DEC-084 — Quick jump (F38, NU-043)
- Date: 2027-01-02. Status: Accepted. Merged into `main` Jan. 2, 2027.
- `/` or the Go to button. It searches only what the page already holds, and sends nothing. A player leads to his statistics, else the Free agents page, else his team; there is no player page to lead to. A team's own name always leads to the team first.
- Not on the TV screen, whose keys have other jobs. Phone alerts (F10) were left out (owner: "Skip alerts for now").

### DEC-085 — The referee and crew of each finished game (NU-044)
- Date: 2027-01-02. Status: Accepted (owner: "Add each game's referee and crew; nothing else, and no forecast change"). Merged into `main` on Jan. 2, 2027 (owner: "Publish it").
- **Source**: nflverse's `officials` file (CC BY 4.0), rebuilt in December 2026 from the NFL's game reports. Read by `scripts/games.py` and kept in each finished game's own file (`info.officials`), which the page already showed for ESPN's games.
- **Finished games only.** The file names a crew after the game, about a day behind; no free source we may use names it before. Nothing is said of a game that has no crew yet.
- **A wrong crew is worse than none**: a game with no referee, two referees or more than ten people gets none. Officials are read after the games are saved, as a small download of their own, so a missing or broken file never costs the games. A crew already saved stays unless the new one is at least as long.
- Kept: name and position. Not kept: jersey number and nflverse's id, which stands for a spelling, not a checked person.
- Descriptive only: no totals by referee, and not in the forecast.

### DEC-086 — The starter estimate leaves out quarterbacks who cannot start; five dashboard fixes (NU-045)
- Date: 2027-01-02. Status: Accepted (owner: "Fix all five"). Changes DEC-032; still shown only, not used in the forecast.
- **The fault**: the estimate read past starts and the injury report only. On Jan. 2 it gave Tyler Shough 74% three days after he went on injured reserve, and Kedon Slovis, listed Out, 82%.
- **Left out**: a quarterback on the team's reserve list in the roster of the very week of the game; one placed on a reserve list since the team's last game, or on injured reserve up to 21 days before the next one (it costs at least four games); one whose latest move with the team is leaving it. The remaining chances keep their proportions. He is named with the reason, never shown as 0%.
- **"Out" is not "cannot start"**: 12 of 287 quarterbacks listed Out since 2019 started after all, so the measured rate stays. Quarterbacks on a reserve list: 7 of 1,085, some of them hurt in that very game.
- **A fill-in who is himself Out or Doubtful** is held to the rate for any last starter with that status. 15 such games from 2019 to 2025, one started; log loss 1.58 before, 0.59 after, each season scored with the other seasons' tables. A small sample.
- **Reports stay apart**: a reported quarterback change (`data/news.json`) since the team's last game is shown above the estimate as a report, and changes no number in it.
- **Live scores**: the simulator uses the same test as the Games panel (`liveScoresOff`), so it no longer says they are on where no source is.
- **Layout**: on windows at least 1100 px wide and at most 1100 px tall the panel column runs down beside the bottom row, so the news has room under NFL TV, which stays on top. The map legend starts closed; the old saved choice is not read, since the page itself could write it.

### DEC-087 — Draft order between equal teams (F28, NU-046)
- Date: 2027-01-02. Status: Accepted (owner: "Build all five"). Merged into `main` Jan. 2, 2027 (owner: "Merge to main").
- The engine was compared with nflseedR on 10,000 random endings of 2021 and 2023 to 2026 (2022 left out: its cancelled game gave two teams 16 games). **Playoff seeds matched in every one.** The draft order did not in about 27%: teams equal on record and on strength of schedule were put in random order.
- Now equal teams go through the NFL's own steps (`draftTie` in the engine). It matches in all but one of the 10,000; that one is tied on everything the engine can check and was not run down. The coin the last step needs has its own random numbers, so no playoff chance changes; the chance of a top-five pick moves by 0.09 points at most.
- `test/seeding.test.js` holds 40 endings, four of them real (`test/fixtures/seeding.json`, made by hand with `scripts/seeding-check.R`). Net touchdowns is still not known for simulated games.

### DEC-088 — A page for every player (F65, NU-047)
- Date: 2027-01-02. Status: Accepted (owner: "Build all five"). Merged into `main` Jan. 2, 2027 (owner: "Merge to main").
- `?view=player&who=<league id>`: status and who is next, this season with ranks, roster moves, every regular season since 1999, week by week. Put together by league id, never by name. The practice report has names only, so it is shown only when exactly one line of his own team's report has the name the injury report gives him.
- Earlier seasons come from `/api/player/<id>` (`lib/players.js`), from the files in `data/stats/`, one look at a time because the free server has little memory. A copy of the page with no server shows this season's leaders only, says so, and gives no ranks.
- "On no injury report" is never written as fit. Box scores have no ids, so there is no game log from them.

### DEC-089 — Two teams side by side (F66, NU-048)
- Date: 2027-01-02. Status: Accepted (owner: "Build all five"). Merged into `main` Jan. 2, 2027 (owner: "Merge to main").
- A "Matchup" tab for every game not finished, and `?view=match&who=BUF-KC` (away first) for any two teams, linked from the playoff bracket. The chance shown is the page's own: the scheduled game's number, else the ratings. Teams of different conferences with no game left on the schedule could meet only in the Super Bowl, so that is a neutral site.
- A "mismatch" is an offense and a defense 16 places or more apart. It describes; it is not in the forecast.
- `D.meet`: finished games of the last five seasons, from the schedule file.

### DEC-090 — The site as an app, and its saved copy (F39, NU-049)
- Date: 2027-01-02. Status: Accepted (owner: "Build all five"). Merged into `main` Jan. 2, 2027 (owner: "Merge to main").
- `public/app.webmanifest`, `public/icons/`, `public/sw.js`, `33-install.js`. Asked for only after our own server has answered, so a copy published elsewhere never looks for them.
- Only the page is saved, never anything under `/api/`: an old score cannot pass for a fresh one. The saved copy is used when the site does not answer, answers with a server error, or takes over 8 seconds, and a bar at the top says how old it is.
- To take it back: publish a `sw.js` that deletes its cache and unregisters itself.

### DEC-091 — Missing starters stay out of the forecast (NU-050)
- Date: 2027-01-02. Status: Accepted (rule set before the first run). Merged into `main` Jan. 2, 2027 (owner: "Merge to main").
- `scripts/backtest_starters.py`: eight ways of counting missing starters other than the quarterback, scored on 2018 to 2025 with weights from earlier seasons only. None passed. Each is worth about 0.7 points against our own ratings, but the betting line already has nearly all of it, and for games two or more weeks away the gain was 0.0004, within the noise. An effect under about half a point a starter could not have been seen. Results: `data/starters_backtest.json`.
- **Found on the way, not changed:** the quarterback file writes the Rams and Raiders as LAR and OAK inside its game ids too, and `qb_shift` in `build.py` (with `evaluate.py` and `backtest_qb.py`) matches on the id. So those two teams get no quarterback adjustment, and their opponents lose those games from theirs. With the ids matched, on 2021 to 2025: later weeks 0.6387 against 0.6384 (slightly worse), next week 0.6162 against 0.6165 (slightly better), both within the noise. Today it would lower the Raiders' results rating by 1.5 points and the Rams' by 0.6. It changes the live forecast, so it waits for the owner.
