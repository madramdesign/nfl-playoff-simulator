# C — NFL data providers: delta since Nov. 25, 2026 and decision table (Dec. 31, 2026)

Read-only research. All access dates are 2026-12-31. Baseline: `docs/research/nfl-data-universe/` (NU-018) and `docs/NFL_DATA_SOURCE_REGISTRY.md`.

## 0. How far to trust each line

| Tag | Meaning |
|---|---|
| **[M]** | Measured today from the file itself (curl / `python3 -I`), or read from a file on raw.githubusercontent.com |
| **[S]** | Search-index extract of the provider's own page. The session's network policy blocked **every commercial provider, terms and weather host**, so I did **not** open these pages. Extracts are summarised by a tool, can be old, and are not contract-grade |
| **[R]** | The repo's own page reading of Nov. 25, not re-verified today |
| **NV** | Not verified |

**Consequence:** no commercial price or term below was re-verified on the live page. [S] only says "nothing in the index contradicts it" or "the index shows a change". Re-open the page before paying for or relying on anything tagged [S] or [R].

## 1. What changed since the repo's documents

### 1a. nflverse: large changes in December (strong evidence)

| # | Repo says | Now | Effect |
|---|---|---|---|
| 1 | No free transactions source; "nflverse trades only" (GAPS §2, BACKUP rows 21, 91, 199) | **New `transactions` release, 1990 on, one CSV a season.** 2026: 6,655 rows, 743 KB, 2026-03-11 to 2026-12-30, zero duplicate rows, `gsis_id` null 0.1%, 55 trades after 2026-04-17. [M] [file](https://github.com/nflverse/nflverse-data/releases/download/transactions/transactions_2026.csv). Built from the NFL through the non-public `nflapi`; every run rebuilds the whole season [M] [script](https://raw.githubusercontent.com/nflverse/nflverse-rosters/main/exec/update_transactions.R) | Closes the biggest free gap. Documented holes: reserve/future deals, activations from reserve, practice-squad releases, non-football lists, so it **cannot rebuild a roster for a given day** [M] [doc](https://raw.githubusercontent.com/nflverse/nflreadr/main/R/load_transactions.R). Date only, no time |
| 2 | Officials dead for 2026 after week 1 | **Rebuilt**: 2001 on, 2026 weeks 1–16 complete (8 per game), rewritten today. Extracted from NFL game reports; `game_key` gone, new `official_id`, old joins break [M] [file](https://github.com/nflverse/nflverse-data/releases/download/officials/officials.csv), [NEWS](https://raw.githubusercontent.com/nflverse/nflreadr/main/NEWS.md) | Registry verdict "No for 2026" is out of date. `official_id` identifies a *spelling of a name*, not a checked person [M] [script](https://raw.githubusercontent.com/nflverse/nflverse-rosters/main/exec/update_officials.R) |
| 3 | "nflfastR 6.0.0.9001" model rebuild on Nov. 25 | Now **7.0.0** with development version 7.0.0.9003. NEWS: "please don't mix data built with nflfastR 7.0.0 with older data". A play's `epa` moves 0.13 on average for one EP change and 0.08 for another [M] [NEWS](https://raw.githubusercontent.com/nflverse/nflfastR/master/NEWS.md), [DESCRIPTION](https://raw.githubusercontent.com/nflverse/nflfastR/master/DESCRIPTION) | Pin model version. The parquet metadata now carries `nflverse_nflfastR_version` ([NEWS](https://raw.githubusercontent.com/nflverse/nflverse-data/main/NEWS.md)); CSV does not |
| 4 | Injuries carry no warning about time | **`date_modified` is missing from the 2025 and 2026 files** (2024 has it; it exists but is empty in the 2009 row sampled) [M]. Upstream issue [#100](https://github.com/nflverse/nflverse-rosters/issues/100) dates it to a change merged 2026-08-06 [S]; whether it is still open: NV | No upstream event time for injuries. Our own dated captures are the only evidence of what was known when |
| 5 | Contracts CSV stale since 2022-05-29 | `historical_contracts.csv.gz` was rewritten 2026-12-31 07:01 UTC; 54,330 rows, 4,567 signed in 2026 [M] | "Stale trap" is over; the OverTheCap rights problem is **not** (verdict stays No for publishing). CSV omits nested columns |
| 6 | Snap counts only from Pro Football Reference | New parallel `snap_counts_new_<season>.csv`, from NFL game books; 2026 and 2012 both exist (the PFR 2012 file is still 154 bytes, header only) [M]. Planned to replace the PFR file in the offseason [S] [post](https://opensourcefootball.com/posts/2026-12-11-nflverse-news/), [PR](https://github.com/nflverse/nflverse-pbp/pull/111) | Agrees with PFR: 22,411 player-games in both, 1 offence and 1 defence count different, 5 only in new, 2 only in old [M]. Removes the Sports Reference dependency, not the NFL one |
| 7 | nfldata `games.csv` is the schedule source | nflreadr now loads the `schedules` release [M] [NEWS](https://raw.githubusercontent.com/nflverse/nflreadr/main/NEWS.md). Today both files hold the same 7,548 games; the only true difference is 93 `surface` cells in 2021 (trailing space, `"grass "`) [M] | Move the URL to the `schedules` release (CC-BY-labelled repo; nfldata has no licence), keep nfldata as fallback; trim strings |
| 8 | No mention of an archive | **`nflverse-data-archives` exists** with dated full RDS copies: see §3 | Changes our versioning design |
| 9 | Third-party roster ids come from GPL DynastyProcess | nflverse's post says roster ids now come from its own players data and rosters since 1999 were repaired, about 45,000 missing PFR ids filled [S]. But the code on `main` still shows the DynastyProcess join [M] [file](https://raw.githubusercontent.com/nflverse/nflverse-rosters/main/R/utils_roster_ids.R), and `sleeper_id` is still 29.3% null against 0.4% for `espn_id` [M] | ESPN/PFR ids are probably clean now; **Sleeper ids are still GPL-derived as far as I can tell** (`players.csv` has none). NV |
| 10 | Update times by cron | Rosters, depth, injuries, officials and transactions run in one workflow; files show about 07:00 and 17:00 UTC [M] [workflow](https://raw.githubusercontent.com/nflverse/nflverse-rosters/main/.github/workflows/update_data.yaml). Live status: https://status.nflverse.com/ | Fetch after 17:15 UTC as well as in the morning |

Unchanged and re-measured [M]: nfldata `referee`/`temp`/`wind` still empty after 2026 week 4; `trades` still ends 2026-04-17 (use `transactions`); no 2026 participation file; `JAX00` still on the Tottenham game (week 5); Melbourne, Paris and Munich still labelled `dome`.

### 1b. Commercial and terms (weaker evidence, see §0)

| Provider | Finding | Change? |
|---|---|---|
| SportsDataIO | Free trial data is scrambled / intentionally inaccurate, not for analysis or display [S] [trial](https://sportsdata.io/free-trial), [developers](https://sportsdata.io/developers). Commercial price: quote; no reselling the raw feed [S] [pricing](https://sportsdata.io/pricing). Discovery Lab: last season free and real; personal, non-commercial; **public-facing products need a commercial licence** [S] [rights FAQ](https://sportsdata.io/help/data-rights-and-licensing-questions). $99/$99/$149 a month, $599/$599/$899 a season [R]; price today NV. Archive keeps only the latest revision, no as-of queries [S] [FAQ](https://sportsdata.io/help/stat-corrections-faq) | Repo said public display was "not clearly permitted"; now an explicit no. No-history point is new |
| Sportradar | Trial 30 days, 1,000 requests, 1 a second [S] [account](https://developer.sportradar.com/football/docs/football-ig-account-maintenance) (an older page says 90 days). Trial is for internal testing only [S] [terms](https://developer.sportradar.com/sportradar-updates/page/master-terms-and-conditions-for-non-betting-services). Game box score cached 3 s in play [S] [cadence](https://developer.sportradar.com/football/docs/nfl-ig-update-frequencies). Price: quote | None found |
| MySportsFeeds | NFL non-live from $39 a month commercial, $5 personal; commercial "free for first year" offer [S] [pricing](https://www.mysportsfeeds.com/feed-pricing/). Repo records C$; currency, live price and API licence NV | First-year offer is new; confirm |
| API-Sports / API-NFL | 100 requests a day free; $15 / 7,500, $25 / 75,000, $35 / 150,000 a day [S] [NFL page](https://api-sports.io/sports/nfl). **Terms: grants no right to use the data in apps or websites; user must get permission from rights holders; resale barred** [S] [terms](https://api-sports.io/terms). First season NV | Repo had this mostly unverified; now a clearer "avoid" |
| Tank01 (RapidAPI) | 1,000 calls a month free; $10 / 1,000 a day, $25 / 15,000, $100 / 500,000, $0.01 overage [S] [listing](https://rapidapi.com/tank01/api/tank01-nfl-live-in-game-real-time-statistics-nfl). Data source not named; ESPN ids seen [R] | None |
| BALLDONTLIE | Free 5/min; $9.99, $39.99, $299.99 [S] [site](https://www.balldontlie.io/). Terms allow publishing and resale but say permission "does not provide clearance of third-party rights" and origin is not guaranteed [S] [terms](https://www.balldontlie.io/terms.html). First NFL season 2002 [R], not found today | None |
| Highlightly | Free 100 a day (no odds); $7.99 / 7,500, $18.99 / 25,000, $44.99 / 65,000 a day; home page says "from $5.99" [S] [NFL](https://highlightly.net/nfl-api/). Display and storage allowed, re-serving barred [S] [terms](https://highlightly.net/terms/) | Price inconsistency is new |
| The Odds API | Free 500; $30 / 20K; $59 / 100K; $119 / 5M; $249 / 15M [S] [site](https://the-odds-api.com/). One other index snapshot showed 100K at $119 and 5M at $249: **check at checkout.** History from 2020-06-06 (10 min; 5 min from Sept. 2022), props from 2023-05-03, 10 credits × market × region, paid plans only [S] [docs](https://the-odds-api.com/liveapi/guides/v4/). Display, storage, model training allowed; no standalone data product or downloadable files; terms revised 2026-08-31 [S] [terms](https://the-odds-api.com/terms-and-conditions.html) | None confirmed |
| SportsGameOdds | Free 2,500 objects a month; Rookie $99 **only if billed yearly ($149 month to month)**; Pro $299 yearly (**$499 monthly**); history from Pro [S] [pricing](https://sportsgameodds.com/pricing) | **Yes: repo's $99/$299 are the annual rates** |
| OddsPapi | Free 250 requests; paid is a calculator or custom. **History on the free plan, finished games only, from about 2026-01-13, three books a call** [S] [blog](https://oddspapi.io/blog/historical-odds-api/). Terms NV | **Yes, new**: possible free 2026 closing-line source, blocked until its terms are read |
| Kalshi | Agreement text now found: API only for a member's own trading; no storing or sharing [S] [v1.1 PDF](https://assets.kalshi.com/Kalshi-Developer-Agreement.pdf). A site showing Kalshi prices needs a **separate data licence** [S] [builders](https://kalshi.com/builders) | **Yes: repo's "unverifiable" becomes a supported No** |
| Polymarket | International: bars redistribution to "Capital Market Clients" and data distributors [S] [tos](https://polymarket.com/tos). **US exchange: data is proprietary, no redistribution without permission** [S] [rulebook](https://polymarketexchange.com/files/legal/latest/rulebook) | **Yes: US terms were unread; now No** |
| Open-Meteo | Free non-commercial, 10,000 a day / 5,000 an hour / 600 a minute, CC BY 4.0. Limits are per IP, and **Render is named as a host that may be limited early** [S] [terms](https://open-meteo.com/en/terms), [pricing](https://open-meteo.com/en/pricing). $29 / $99 a month only from third parties: NV | Shared-IP warning is new and applies to this project's host |
| NWS | User-Agent required; API key system planned "eventually"; alerts no more than every 30 s [S] [FAQ](https://weather-gov.github.io/api/general-faqs). Public-domain status [R] | None |
| Sleeper | **General Terms updated again, Dec. 22, 2026** [S] [terms](https://support.sleeper.com/en/articles/5486620-general-terms-of-use). Third-party data clause appears as §12.3 (was §11.3) and needs a separate written agreement; an extract shows a carve-out for automation "at a scale consistent with ordinary human use". Docs still say free for non-commercial use [S] [docs](https://docs.sleeper.com/) | **Yes: repo cites Nov. 17.** Whether "or other approval" survives: NV. Owner should read §§11–12 or ask Sleeper |
| ESPN / Disney | Subscriber Agreement covering Disney+, ESPN and Hulu updated 2026-10-22, bars automated extraction, data mining, building datasets [S] [agreement](https://www.disneyplus.com/legal/subscriber-agreement). Whether the general Disney terms (May 24, 2024 in repo) changed: NV | DEC-006 (local only) stands |
| NFL.com | Systematic retrieval barred without written consent [S] [terms](https://support.nfl.com/hc/en-us/articles/35869743904916-NFL-com-Terms-and-Conditions). Separate subscription terms (header date 2026-09-04) bar scraping [S] [terms](https://www.nfl.com/legal/subscriptions_terms) | None for the main terms |
| NFL Pro / Next Gen Stats | NFL Pro comes only with NFL+ Premium, $14.99 a month or $99.99 a year; no API [S] [price](https://support.nfl.com/hc/en-us/articles/35869716246804-How-much-does-NFL-cost-Monthly-and-Annual-Regular-and-Premium) | Personal viewing only |
| Big Data Bowl 2027 | CC BY-NC 4.0, use limited to the competition, Kaggle forums and academic research/education; no passing data to non-participants [S] [rules](https://www.kaggle.com/competitions/nfl-big-data-bowl-2027/rules) | 2027 edition (combine tracking), entries due 2027-01-06 [S, third party]. Not usable on the page |
| FTN / DVOA | DVOA in FTN stats plans and NFL Pro/GOAT; FTN Pro page $109.99 a year; historical archive for subscribers [S] [pricing](https://ftnfantasy.com/pricing?sport=all), [archive](https://ftnfantasy.com/nfl/historical-dvoa-archive). DVOA licensing is an enterprise add-on, by quote [S] [data](https://ftnfantasy.com/stats/sports-data) | API "$3,000–5,000" in the repo remains NV |
| Sports Reference | No AI training, prompting or instructing; 20 requests a minute for PFR, 10 for FBref/Stathead; custom data from $5,000 [S] [data use](https://www.sports-reference.com/data_use.html), [bots](https://www.sports-reference.com/bot-traffic.html). Block is an hour or a day depending on the page | None |
| PFF | Personal, non-commercial, non-public; no generative-AI input [S] [terms](https://www.pff.com/terms). New detail: a narrow allowance for "Derived Data" from the user's own models and for a personal developer API. $9.99 a month / $99.99 a year; PFF Pro $199.99 a year [S] [subscribe](https://www.pff.com/subscribe) | Still No for the public page |

## 2. nflverse files, measured 2026-12-31 about 18:50 UTC [M]

Base: `https://github.com/nflverse/nflverse-data/releases/download/`. `404` on the year before is how "first" was found.

| Dataset file | Size (CSV unless noted) | Last-Modified (UTC) | 2026? | First season | State |
|---|---|---|---|---|---|
| pbp/play_by_play_2026 | 84.0 MB; gz 16.8; parquet 19.1 | Dec 31 10:01 | yes, wk 1–16, 240 games, 41,761 plays | 1999 (1999 file untouched since 2025-04-30) | no duplicate play keys |
| stats_player/stats_player_week_2026 | 7.4 MB | Dec 31 10:02 | wk 1–16, 16,610 rows | 1999 | no nulls, no duplicates |
| stats_team/stats_team_week_2026 | 194 KB | Dec 31 10:02 | wk 1–16, 480 rows | 1999 | clean |
| player_stats/ (old tag) | 1.7 MB (2024) | 2025-05-06 | **404 for 2025 and 2026** | — | dead: do not use |
| snap_counts/snap_counts_2026 | 2.0 MB | Dec 29 12:01 | wk 1–16 | 2013 (2012 header only) | clean |
| snap_counts/snap_counts_new_2026 | 2.5 MB | Dec 29 10:03 | wk 1–16 | 2012 exists; 2001 is 404; others not probed | clean |
| injuries/injuries_2026 | 632 KB | **Dec 31 17:01** | wk 1–17, 5,538 rows | 2009 | no null or duplicate ids |
| weekly_rosters/roster_weekly_2026 | 14.0 MB | Dec 31 17:02 | wk 1–17, 41,895 rows | 2002 | 17 null `gsis_id` |
| rosters/roster_2026 | 1.0 MB | Dec 31 17:02 | 3,112 players | 1920 | 3 null |
| depth_charts/depth_charts_2026 | 94.3 MB; gz 19.0; **parquet 4.3** | Dec 31 17:01 | latest snapshot 17:01 today | 2001 | about 2,480 rows a snapshot; 82 of 31,426 sampled rows lack an id |
| pbp_participation | 49.1 MB (2025) | 2026-02-10 | **no (404)** | 2016 | after the postseason only |
| ftn_charting/ftn_charting_2026 | 6.9 MB | Dec 30 14:01 | wk 1–16, all games | 2022 | clean |
| nextgen_stats/ngs_{passing,receiving,rushing} | 1.9 / 3.1 / 1.2 MB | Dec 31 07:01 | wk 0–16 (week 0 = season) | 2016 | clean; filter week 0 |
| pfr_advstats/advstats_week_{pass,rush,rec,def}_2026 | 60 / 168 / 334 / 786 KB | Dec 31 12:03 | wk 1–16 | 2018 | — |
| players/players | 7.7 MB | Dec 31 08:09 | 26,515 | — | no null or duplicate `gsis_id`; no duplicated ESPN/PFR/PFF/OTC id |
| trades/trades | 287 KB | 2026-05-19 | to 2026-04-17 | 2002 | stale |
| transactions/transactions_2026 | 743 KB | Dec 31 17:01 | to 2026-12-30 | 1990 (15% null `gsis_id` in 1990) | 132 rows have an id absent from `players` |
| contracts/historical_contracts | gz 2.1 MB; parquet 11.5 | Dec 31 07:01 | yes | — | see §1a |
| officials/officials | 3.4 MB | Dec 31 17:01 | wk 1–16 | 2001 | clean |
| schedules/games | 2.2 MB | Dec 31 18:45 | 272 games, 240 scored | 1999 | see §1a |

**Do injuries really update?** Yes. The file was rewritten today; week 17 has 330 rows for 30 teams (Green Bay and Houston not yet listed) and only 9 game statuses, all from the Thursday teams (Cincinnati 5, Baltimore 4). Final designations for the rest arrive later in the week, so "null status" midweek means *not decided yet*, not *healthy*.

**Do datasets disagree?**

| Check | Result |
|---|---|
| Player-week stats vs weekly roster, team | 0 of 16,610 differ; none missing |
| Same, position | **7,181 of 16,610 differ** (granularity differs between the files): never join or conflict-flag on raw position |
| Injury report vs roster, team | 1 of 5,538 (Joey Porter Jr., week 4: PIT vs DAL) |
| Snap counts vs roster, team | 0 of 22,413 |
| `players.latest_team` vs week-17 roster | 11 of 2,646 (the 9 with a team in both are listed as retired in the roster); status differs for 70 |
| NGS vs stats: pass, rush and receiving yards | 0 differences (482 / 494 / 1,107 rows) |
| Sum of players vs team: passing yards, rushing yards, targets | 0 of 480 differ |
| Same, `receiving_air_yards` | **328 of 480 team-weeks differ** (mean −7.4, extreme −105). Cause NV: use one source for air yards, do not reconcile |

These are mostly not independent sources (stats derive from play-by-play; NGS and rosters are NFL). Agreement shows consistent plumbing, not independent verification.

## 3. Overwrites, corrections and versioning

**Files are overwritten in place.** One URL per season; `Last-Modified` moves; old bytes are gone from that URL. `depth_charts` is the exception: each run appends a timestamped snapshot ([schedule doc](https://raw.githubusercontent.com/nflverse/nflreadr/main/vignettes/articles/nflverse_data_schedule.Rmd)).

**But dated archives exist** [M]: `https://github.com/nflverse/nflverse-data-archives/releases/download/archive-YYYY-MM-DD/<file>.rds`. Its [README](https://raw.githubusercontent.com/nflverse/nflverse-data-archives/main/README.md) promises *quarterly*; observed: weekly on Thursdays in season (2025-09-04 to 2026-01-29 wherever probed, 2026-09-03 to 2026-12-24), some from 2024-11-21, but 2026-12-03 is missing (a Friday 2026-12-11 exists) and none of the seven offseason dates I probed between February and August. Useful, not guaranteed, RDS only (needs R or `pyreadr`).

**Measured corrections** (ten consecutive archives of `stats_player_week_2026` against today):

| Interval | Changed stat cells |
|---|---|
| Typical week (Oct 15 to Dec 17) | 0 to 5 cells, always in the week just before; tackles, assists, QB hits, one target |
| **Dec 24 to Dec 31** | 5 rows removed; 14 target, 64 solo-tackle, 93 assist, 17 QB-hit, 18 pass-defended cells, **spread over weeks 1 to 15** |
| Nov 12 to Nov 26 | `passing_epa` changed in 316, then 350 player-weeks (model change; the first came *before* the Nov. 25 date the repo gives) |
| Already-final 2026 games in `games` | 0 changes to scores, spread, total, moneyline, temp, wind, checked for Dec 24 to 31; 0 in the earlier intervals too |
| Injuries, past weeks | 0 changes ever |
| Injuries, **current** week, Thursday to final | 79–121 of about 250–300 rows changed `practice_status`; 24–96 rows added |

I did not see a passing, rushing or receiving *yards* or touchdown correction in these intervals. That is a small sample, not a guarantee.

**Timing.** nflverse: refresh Thursday after the update that starts at 5 AM New York time; it holds the corrections the NFL "usually makes from Monday to Wednesday"; later ones follow a week later ([doc](https://raw.githubusercontent.com/nflverse/nflreadr/main/vignettes/articles/nflverse_data_schedule.Rmd), [M]). SportsDataIO: public early Thursday, some as late as Friday; mostly tackles and assists [S] ([guide](https://sportsdata.io/developers/workflow-guide/nfl)). No NFL or Elias statement of a schedule was found.

**FTN** is also revised in place: 2026 weeks 1–3 and 5–12 were re-pulled Dec. 17, weeks 4, 13 and 14 on Dec. 29 [M]. `date_pulled` is the last pull, not first publication.

**2025 injuries are not point-in-time.** The file is absent from all six 2025-season archives checked (Sept. 2025 to mid-Jan. 2026) and first seen 2026-09-03, without `date_modified`. It was backfilled. Any 2025 backtest using it must assume final-report knowledge only.

### Design implications
1. **Store by content hash.** For each fetch keep URL, retrieval time, `Last-Modified`, SHA-256, rows, max week, and for play-by-play the nflfastR version. Write a new version only when the hash changes.
2. **Two times per fact:** `effective` (week/game) and `observed` (our retrieval). Never derive the second from the first.
3. **Injuries: capture at least daily, twice if possible.** Upstream keeps one practice status per player-week, so each day is overwritten. This is the only irreplaceable feed.
4. **Row-level change log** keyed `(player_id, week)`, with a cause: `stat_correction` (few cells, recent week), `upstream_rebuild` (many weeks at once, as on Dec. 24–31), `model_change` (only EPA/WP columns). Deletions are changes too.
5. **"Final" is a state, not a time:** provisional until the Thursday update after the game, then settled; still re-check the whole season weekly.
6. **Do not mirror restricted datasets** (NGS, PFR, OverTheCap) into the public repo to get history. Keep hashes and counts there; use nflverse's archives for recovery.
7. **Schema guard:** required-column check per file. `date_modified`, `game_key` and the old `player_stats` tag all vanished within about a year.

## 4. Provider table

Effort: S = under a day of agent work, M = a few days, L = contract or more. (Judgement.)

| Provider | Coverage / first season | Completeness | Cadence | Limits | Price | Licence & redistribution | Reliability evidence | Effort | Recommendation |
|---|---|---|---|---|---|---|---|---|---|
| **nflverse core** (pbp, stats, schedules, injuries, rosters, players) | 1999 / 1999 / 1999 / 2009 / 2002 / all | High, §2 | pbp after game windows; rosters and injuries about 07 and 17 UTC | None published for release files | Free | [CC-BY-4.0](https://github.com/nflverse/nflverse-data/blob/master/LICENSE.md) label; upstream NFL rights not cleared [R] | Measured §2–3; wrappers non-public, so one upstream failure stops a feed | In use | **Primary**, with hashes and schema guard |
| **nflverse transactions** | 1990 | Good; documented holes | Same runs | — | Free | As injuries (NFL facts) | New this month: short record | S | **Add** (Conditions, "NFL via nflverse") |
| **nflverse officials** | 2001 | Full 2026 | Daily | — | Free | From NFL game reports | Broke Sept–Dec, rebuilt | S | **Add**, descriptive |
| **FTN charting via nflverse** | 2022 | Full to wk 16 | Several checks a day; weekly batches | — | Free | CC-BY-SA 4.0, "FTN Data via nflverse" [R] | §2 | S | **Add** in a separately licensed section |
| nflverse participation | 2016 | Yearly | After postseason | — | Free | CC-BY-SA from 2023 | — | S | History only |
| nflverse NGS, PFR, contracts | 2016 / 2018 / — | Good | Daily | — | Free | Scraped upstreams [R] | — | S | Local analysis only; not published |
| **Open-Meteo** | Forecast | Good | Hourly | 10,000/day per IP | Free non-commercial | CC BY 4.0 + link | In use | In use | Primary; cache for the shared-IP risk |
| **NWS** | US, 7 days | US only | Hourly | Unpublished limit | Free | US government [R] | In use | In use | Backup, alerts |
| Sleeper trending | Current | — | Live | <1,000/min [R] | Free non-commercial | Terms changed Dec. 22 | In use | In use | **Owner decision**, ask Sleeper |
| ESPN JSON | Live | High | Seconds | None published | Free | Disney terms bar automation | — | In use | Local only |
| **The Odds API** | Lines 2020-06, props 2023-05 | Multi-book | 60 s / 40 s live [R] | Credits | $0 / $30 / $59 / $119 / $249 | Display and storage yes; no feed or file | In use | S | **Best first paid step** ($30) |
| OddsPapi | About 2026-01 | NV | NV | 250/month | Free; paid by calculator | **Terms NV** | Vendor claims only | M | Read terms before any call |
| SportsGameOdds | Pro only | NV | NV | 2,500 objects/month free | $149 / $499 monthly; $99 / $299 yearly | Display yes, no raw feed | Vendor pages | M | Backup odds, not now |
| Kalshi, Polymarket | Current | High | Live | — | Free API | Data licence / no redistribution | — | — | **Avoid**; link out |
| BALLDONTLIE | 2002 [R] | NV | "Real time" [R] | 5 / 60 / 600 per min | $0 / $9.99 / $39.99 | Permissive, upstream not cleared | NV | S | Optional cross-check only, never provenance |
| MySportsFeeds | NV | NV | NV | NV | From $39 non-live | NV | NV | M | Ask only if a cheap second source is needed |
| Highlightly | NV | NV | NV | 100/day free | $7.99–44.99 | Display yes | NV | S | Skip |
| API-Sports | NV | NV | NV | 100/day free | $15–35 | No grant to use in apps | NV | S | **Avoid** |
| Tank01 | Current [R] | NV | NV | 1,000/month free | $10–100 | None found [R] | Unnamed source | S | **Avoid** |
| SportsDataIO | "Decades" [R] | High [R] | Live | By contract | Quote; Discovery Lab $99–149 [R] | Display under commercial licence | No past revisions kept | L | Funded phase |
| Sportradar | NV | High [R] | 3 s live | By contract | Quote | Display on named properties [R] | Corrections daily | L | Funded phase; quote beside SportsDataIO |
| PFF, DVOA (FTN), PFR direct | — | — | — | — | Subscriptions / quote | No public or AI use (PFF, PFR); DVOA licence by quote | — | — | **No**; compute our own |

## 5. Analytics: what supplies each

`pbp` = play_by_play. First seasons for columns were sampled today from 1999, 2005 and 2006 files [M].

| Metric | Dataset and columns | From | Caveat |
|---|---|---|---|
| EPA, success rate | pbp `epa`, `qb_epa`, `success`, `posteam`, `defteam`, `pass`, `rush` | 2001 (1999–2000 exist on old models: exclude) | Store model version |
| DVOA alternative | Opponent-adjusted EPA/success from the above | 2001 | Our own metric: do not call it DVOA. DVOA itself: not legally available free |
| Red zone | pbp `yardline_100` ≤ 20, `drive_inside20`, `fixed_drive`, `fixed_drive_result` | 1999 | Count drives, not plays |
| Third down | pbp `down`, `third_down_converted`, `third_down_failed` | 1999 | |
| Snap counts | `snap_counts_new` `offense_snaps`, `offense_pct`, … (NFL game books); PFR file as check | 2012 | Prefer the new file; not promised stable until the offseason switch |
| Target share | stats_player_week `targets`, `target_share` | 1999 file; **targets missing in 2003–2008** ([NEWS](https://raw.githubusercontent.com/nflverse/nflfastR/master/NEWS.md)) | Use 2009 on |
| Air yards, aDOT, WOPR, CPOE | pbp `air_yards`, `cpoe`; stats `receiving_air_yards`, `air_yards_share`, `wopr`, `passing_cpoe` | 2006 (0% filled in 2005) | Player and team sums disagree, §2 |
| Personnel, formation, coverage, man/zone, routes | participation `offense_personnel`, `offense_formation`, `defense_personnel`, `defense_man_zone_type`, `defense_coverage_type`, `route`, `time_to_throw`, `was_pressure` | 2016 | **Not available in season**. In-season needs an FTN licence |
| Formation proxies in season | pbp `shotgun`, `no_huddle`; FTN `qb_location`, `n_offense_backfield`, `n_defense_box`, `is_motion`, `is_play_action`, `is_rpo`, `n_blitzers`, `n_pass_rushers` | 1999 / 2022 | FTN share-alike |
| Coaching tendencies | pbp `pass_oe`, `xpass`, `no_huddle`, plus FTN flags; `home_coach`, `away_coach` | `pass_oe` 2001, FTN 2022 | Head coach only; play-callers have no source beyond `shared/staff.json` |
| Fourth down | pbp `fourth_down_converted`, `fourth_down_failed`, `ydstogo`, `wp`. "Should have gone" needs the nfl4th models (R; new models this month [S]) | 1999 / models NV | Build only simple go-rates first |
| Win probability | pbp `wp`, `vegas_wp`, `wpa` | 2001 | `vegas_wp` uses the spread: never test it against the market. Overtime values moved 9–11 points in 7.0.0 |
| Pressure | pbp `sack`, `qb_hit`; FTN `n_pass_rushers`; PFR `times_pressured` local only | 1999 / 2022 / 2018 | |
| Line movement | Our own snapshots; The Odds API history | Nov. 2026 / June 2020 (paid) | Free sources give one line per game |
| CLV | Our stored line at forecast time against the last pre-kickoff snapshot | Nov. 2026 free; 2020 paid | nfldata `spread_line` (1999) is **not documented as a closing line**, so CLV from it must be labelled approximate. Moneylines: complete from 2007 except 2008 (72%) and 2009 (95%) |
| Tracking (speed, separation) | NGS weekly aggregates, local only | 2016 | Raw tracking: not legally available |

## 6. Recommendation (confidence)
1. Build versioning and schema guards around nflverse first (**high**: measured).
2. Start twice-daily injury capture now; every day missed is lost (**high**).
3. Add `transactions` and `officials`; switch schedules to the release URL; correct the registry rows in §1 (**high** on data, **medium** on rights: NFL-owned facts through a private wrapper).
4. Read depth charts from parquet or `.csv.gz` (4 or 19 MB, not 94) (**high**; the project has no dependencies, so gz is the easy one).
5. If any money is spent, The Odds API $30 for one month of closing-line history (**medium**: price not seen live).
6. Do not buy cheap aggregators; none names or clears its source (**medium-high**).

## 7. Open questions
- Live prices and terms for every [S]/[R] row: needs those hosts allowed, or the owner's browser. First: Sleeper §§11–12, The Odds API plan cards, OddsPapi terms.
- Is nflverse issue #100 (`date_modified`) going to be fixed?
- Are `sleeper_id`s still from DynastyProcess (GPL-3.0)?
- When does `snap_counts_new` replace the PFR file, and does its name change?
- Why do player and team air yards differ?
- Did the general Disney Terms of Use change in 2026?

## 8. Commands
Work folder `/tmp/claude-0/s/817263662196/scratchpad/`; 84 MB kept, under 100 MB downloaded.
```
bash scripts/probe.sh <tag/file>...            # curl -sIL: status|bytes|Last-Modified   -> pages/probe.txt
curl -sSfL -o nflverse/<file> https://github.com/nflverse/nflverse-data/releases/download/<tag>/<file>
curl -sL -r 0-3000000 .../depth_charts_2026.csv     # sample only; also pbp 1999, 2005, 2006 .csv.gz
python3 -I scripts/measure.py nflverse         # rows, weeks, nulls, duplicates          -> pages/measure.txt
python3 -I scripts/cross.py   nflverse         # dataset against dataset                 -> pages/cross.txt
python3 -I scripts/arch.py    nflverse         # ten dated archives against today        -> pages/arch.txt
python3 -I scripts/arch2.py   nflverse         # corrections by week; PFR vs game-book snaps -> pages/arch2.txt
```
Note: in `cross.txt` ("diff cells") and the last `games` line of `arch.txt`, large counts are type artefacts (missing vs missing, 28 vs 28.0); the numeric re-check is in `arch2.txt` and in §1a row 7. `pyreadr` was installed in the session with pip, outside the repo.
