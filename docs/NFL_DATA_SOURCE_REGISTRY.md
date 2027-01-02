# NFL Data Source Registry

> Every candidate must be verified before production use. "Publicly accessible" does not automatically mean free to scrape, store, or redistribute.

- **Last verified** means a real request from this project's machine returned the shape described, on that date.
- **Terms** were researched on Nov. 21, 2026 (WS3); links are to the provider's own pages. Rows marked **NU-018** were re-checked on Nov. 25, 2026 by the data-universe research, whose verification passes read the providers' own terms, code and release metadata; the full research (369 sources, most not wired) is in `docs/research/nfl-data-universe/`, and the evidence in its `tracks/V1-*.md` and `tracks/V2-*.md`.
- **Usable?** is this project's reading of those terms for a free, non-commercial fan project: *Yes*; *Conditions* (usable if the listed conditions are met); *Owner decision* (terms do not grant the use; the owner must accept the risk or drop the source); *No*.
- Fabric source ids (`espn-scoreboard` and so on) are the keys used in `/api/universe` `sources`.

> **Dec. 31, 2026 (NU-020):** several rows below are out of date: nflverse officials, transactions, contracts, snap counts and play-by-play models, and the terms of Sleeper, SportsGameOdds, Kalshi and Polymarket. The list is in [DATA_SOURCE_REGISTRY.md](DATA_SOURCE_REGISTRY.md) §3. No verdict has been changed; the commercial ones need checking on the providers' pages first.

## Terms in brief

| Provider | What the terms say | Source |
|---|---|---|
| ESPN (all JSON endpoints) | Covered by the Disney Terms of Use (updated May 24, 2024). Section 2.B(x) bars access by "robot, spider, script, or other automated means", data mining and building datasets. ESPN stopped issuing API keys in 2014, so no public API is licensed. espn.com's robots.txt blocks AI crawlers (including `anthropic-ai`) site-wide | [Disney ToU](https://disneytermsofuse.com/english/), [robots.txt](https://www.espn.com/robots.txt) |
| ESPN RSS | Separate RSS rules: show the feed content unmodified, link to espn.com, credit ESPN, no ads | [ESPN RSS info](https://www.espn.com/espn/news/story?page=rssinfo) |
| Yahoo RSS | Terms §2(o): show feed content unmodified with credit and link, no ads, feeds can be withdrawn; §2(e) bars commercial reuse | [Yahoo ToS](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) |
| NBC Sports (ProFootballTalk) | No RSS-specific terms found. General terms allow personal, non-commercial use and bar scrapers that aggregate content and redistribution without written permission | [NBC Sports terms](https://www.nbcsports.com/terms-use) |
| CBS Sports | No RSS-specific terms found. CBSi terms allow personal, non-commercial use and bar unauthorized scraping and redistribution; whether they cover cbssports.com is not stated | [CBSi terms](https://legal.paramount.com/us/en/cbsi/terms-of-use) |
| nflverse | `nflverse-data` is CC-BY-4.0 with no carve-out, but it covers nflverse's own work, not its upstreams' rights: nflreadr says the data "belong to their respective owners, and are governed by their terms of use". **NU-018:** the upstreams are the NFL's API and Next Gen Stats (through non-public nflverse packages), ESPN (depth charts since 2025-08-03), the NGS website (scraped), Pro Football Reference (through a proxy service), OverTheCap's pages, and DynastyProcess (GPL-3.0) for third-party player ids. FTN charting is CC-BY-SA 4.0, credited "FTN Data via nflverse". Verdicts per dataset: "nflverse datasets by upstream" below | [LICENSE.md](https://github.com/nflverse/nflverse-data/blob/master/LICENSE.md), [nflreadr](https://nflreadr.nflverse.com/) |
| nfldata games file | No license file; its schedules are re-released under nflverse-data's CC-BY-4.0 label (`schedules` tag) (NU-018) | [repo](https://github.com/nflverse/nfldata) |
| nfelo | `nfelo`'s licence (added Nov. 11, 2026, when the model code was removed) allows republishing its `output_data/` with credit; third-party columns excluded. **NU-018: `nfeloqb`, the repository the build reads (`qb_elos.csv`), has no licence** | [LICENSE](https://github.com/greerreNFL/nfelo/blob/main/LICENSE), [nfeloqb](https://github.com/greerreNFL/nfeloqb) |
| Sleeper | API page (last modified Oct. 21, 2026): read-only, no token, "free to use for non-commercial purposes"; stay under 1,000 calls a minute; fetch `/players/nfl` (about 15 MB uncompressed) at most once a day; credit Sleeper for trending data; commercial use by licence. **NU-018:** the General Terms of Use updated Nov. 17, 2026 require "express written consent" for automated access and for commercial use (§11.1) and allow third-party data access only under a written agreement "or other approval given by Sleeper" (§11.3). Whether the API page is that approval is ambiguous | [docs.sleeper.com](https://docs.sleeper.com/), [terms](https://support.sleeper.com/en/articles/5486620-general-terms-of-use) |
| Open-Meteo | Free tier for non-commercial use (Creative Commons definition: no ads or subscriptions); under 10,000 calls a day, 5,000 an hour, 600 a minute, 300,000 a month; data CC BY 4.0 with a link to open-meteo.com next to the data | [terms](https://open-meteo.com/en/terms), [licence](https://open-meteo.com/en/licence) |
| api.weather.gov | Open data, any purpose; User-Agent required (docs suggest an app domain and contact email; this project will not send the owner's email without approval) | [docs](https://www.weather.gov/documentation/services-web-api) |
| The Odds API | Terms of Aug. 31, 2026 (NU-018): displaying the data in a website or app, including for commercial use; storing it indefinitely; training statistical and ML models; attribution not required. Not allowed: reselling or redistributing it as a standalone data product (own API, feed or downloadable files) | [terms](https://the-odds-api.com/terms-and-conditions.html) |
| FOX Sports RSS (NU-018) | RSS page: feeds are "free of charge to use for individuals and non-profit organizations for non-commercial use"; attribution (the feed's copyright line) required. The NFL feed carries full article bodies (`content:encoded`), which the grant does not cover: keep title, link and time only. General terms (Aug. 21, 2025) bar scraping, deep-linking and using content to train AI | [RSS feeds](https://www.foxsports.com/rss-feeds), [terms](https://www.foxsports.com/terms-of-use) |
| Official NFL podcasts on Omny (NU-018) | Each feed's copyright line names iHeartMedia: use "for text and data mining or computational analysis including as training material for artificial intelligence systems is strictly prohibited without express written consent". The feeds publish transcripts (`podcast:transcript`), which this rules out using | the six feeds' `<copyright>` |
| FantasyPros API (NU-018) | Free key: "Non-production use", sample data. Production keys come with the FantasyPros HOF subscription (from $8.99 a month billed annually; personal and non-commercial). Redistribution rights only in the Commercial tier (custom price). API Terms (Oct. 27, 2020): 1 call a second, 100 a day; credit "Data obtained from FantasyPros" | [API](https://www.fantasypros.com/api-data/), [terms (PDF)](https://api.fantasypros.com/public/v2/terms-of-use) |
| Sports Reference (Pro Football Reference) (NU-018) | No API. Data Use page: no websites or tools built on scraped data, and no use "for purposes of training, fine-tuning, prompting, or instructing artificial intelligence"; no competing database. Bots blocked above 20 requests a minute (10 for FBref and Stathead) | [data use](https://www.sports-reference.com/data_use.html), [bot traffic](https://www.sports-reference.com/bot-traffic.html) |
| OverTheCap (NU-018) | "Any systematic retrieval ... to create or compile any database" is prohibited without express written consent; no robots or manual copying; personal use only; an embed is offered "to display data in singular instances"; licences through support@overthecap.com | [terms](https://overthecap.com/terms-and-conditions) |
| NFL.com (NU-018) | Terms of May 16, 2024: personal, non-commercial use; "systematic retrieval" of data barred without written consent (§1.3); links only to the home page without permission (§8) | [terms](https://www.nfl.com/legal/terms/) |
| YouTube | Embeddable player allowed for personal, non-commercial viewing; no sold ads on pages whose main draw is YouTube content; no modification; uploaders can disable embedding | [YouTube ToS](https://www.youtube.com/static?template=terms), [Help](https://support.google.com/youtube/answer/171780) |

## Live and current-season sources

| Source (fabric id) | Data | URL | Auth | Cost | Rate limits (ours / theirs) | Update cadence | Historical depth | Usable? | Reliability | Fallback | Last verified |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ESPN scoreboard (`espn-scoreboard`; also `/api/live` today) | Week's games: state, clock, scores, venue with indoor flag, broadcast, DraftKings spread, total and moneyline with open and current, weather summary | `site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard` | None | Free | 15 s during games, 2 min otherwise / none published | Seconds | Current week | **Owner decision** (Disney ToU). Already used by the existing simulator | Stable for years per community docs; unofficial | nflverse games file (daily) | Nov. 21: 13 games |
| ESPN game summary | Win-probability series, scoring plays, drives, plays, game injuries, odds; since Nov. 29 also the game view's box score (line score, records, team stats, player tables, leaders, drives, venue, attendance, officials; DEC-028) | `.../summary?event=<id>` | None | Free | On demand | Live | Per game | **Owner decision** (local only, DEC-006) | As above | None | Nov. 21: 160 win-probability points on a final game; Nov. 29: PHI at DAL, 10 player tables a team, 24 team stats, 25 drives, 28 KB normalized |
| ESPN news (`espn-news`) | Headlines, times, team tags, links | `.../news?limit=50` | None | Free | 5 min | Minutes | Latest 50 | **Owner decision** (the JSON is not the RSS service) | As above | Yahoo RSS, ESPN RSS | Nov. 21: 50 articles |
| ESPN injuries (`espn-injuries`) | Every team's injury list: status, position, type, return date | `.../injuries` (8.8 MB) | None | Free | 15 min | Hours | Current | **Owner decision** | As above | nflverse `injuries` release (daily) | Nov. 21: 32 teams; 70 Out, 8 Doubtful, 73 Questionable, 49 IR |
| ESPN transactions (`espn-transactions`) | Signings, waivers, releases, trades, IR moves | `.../transactions` | None | Free | 30 min | Daily | 25 per page | **Owner decision** | As above | None found (nflverse has trades only) | Nov. 21: 25 items |
| ESPN depth charts and rosters | Starters and backups by position; names and ids | `sports.core.api.espn.com/.../teams/<id>/depthcharts`, `.../teams/<id>/roster` | None | Free | 12 h | Weekly | Current | **Owner decision** | As above | nflverse `depth_charts`, `weekly_rosters` (daily) | Nov. 21 (Giants) |
| ESPN RSS (`rss-espn`) | Headlines | `www.espn.com/espn/rss/nfl/news` | None | Free | 10 min | Minutes | 30 items (Nov. 25) | **Conditions**: unmodified, linked, credited, no ads | **Refuses GitHub's servers** since Nov. 24 evening: ESPN's CloudFront answers Azure (GitHub Actions, Virginia) with HTTP 202 and no content, whatever the user agent or accept header. Answers normally from the owner's Mac and from Render (Nov. 25). Off in the GitHub workflows (`FABRIC_OFF`, DEC-024); not worked around | Yahoo RSS | Nov. 21; Nov. 25 diagnosis |
| Yahoo Sports NFL RSS (`rss-yahoo`) | Headlines, links, times | `sports.yahoo.com/nfl/rss.xml` | None | Free | 10 min | Minutes | 32 items | **Conditions**: unmodified, credited, linked, no ads, non-commercial | Good | ESPN RSS | Nov. 21: 32 items |
| ProFootballTalk RSS (`rss-pft`) | Headlines | `www.nbcsports.com/profootballtalk.rss` | None | Free | | Minutes | 30 items | **Owner decision** (general terms bar aggregation; ask NBC or skip) | Good | Yahoo RSS | Nov. 21: 30 items |
| CBS Sports NFL RSS (`rss-cbs`) | Headlines | `www.cbssports.com/rss/headlines/nfl/` | None | Free | | Minutes | 36 items | **Owner decision** (as PFT) | Good | Yahoo RSS | Nov. 21: 36 items |
| NFL.com RSS | | `www.nfl.com/rss/rsslanding?searchString=home` | | | | | | **No**: returns an HTML page, not a feed | | | Nov. 21 |
| Open-Meteo (`open-meteo`) | Hourly temperature, wind, gusts, precipitation, snowfall at outdoor stadiums | https://open-meteo.com/en/docs | None | Free non-commercial | One multi-location call per 30 min / 10,000 a day | Hourly | 16-day forecast | **Conditions**: non-commercial, link to open-meteo.com beside the data | Good | api.weather.gov | Nov. 21: 168 hourly rows |
| Open-Meteo, saved (`open-meteo-saved`, server only) | The same forecasts as this repository's last data fetch saved them, used up to 12 hours old when Open-Meteo refuses the server | `raw.githubusercontent.com/madramdesign/nfl-playoff-simulator/main/data/fabric/latest.json` | None | Free | At most every 30 min, only while refused | Each data fetch | Current week | As Open-Meteo: non-commercial, link beside the data | Good | api.weather.gov | Dec. 31 |
| api.weather.gov (`nws`, wired as the forecast backup for Open-Meteo: asked only for outdoor games with no current Open-Meteo forecast; hourly temperature, wind and precipitation chance, no gusts or amounts) | US forecasts | https://www.weather.gov/documentation/services-web-api | None (User-Agent) | Free | Retry after about 5 s on error | Hourly | 7 days | **Yes** | Good | Open-Meteo | Nov. 21: answered |
| api.weather.gov (`nws-alerts`, wired Nov. 23) | Active weather alerts (wind, winter, cold, heat, storms, fog) at outdoor stadiums with a game in the next 2 days; only alerts in force from 3 h before to 4 h after kickoff are kept | `api.weather.gov/alerts/active?point=<lat>,<lon>`; link: `forecast.weather.gov/MapClick.php?lat=..&lon=..` | None (User-Agent) | Free | Every 30 min, 3 stadiums at a time; retry after about 5 s on error | Minutes | Active alerts only | **Yes** (US government work; credited "National Weather Service" with a link) | Good | Open-Meteo forecast (no alerts) | Nov. 23: answered for 6 stadiums, no alerts in force; points outside the US answer 400 and count as outside coverage |
| Sleeper (`sleeper-trending`, wired Nov. 23) | NFL state (season, week), trending adds and drops (24 h, top 25 each); the 5 MB player database is not used, nflverse's roster crosswalk names the players | `api.sleeper.app/v1/state/nfl`, `/players/nfl/trending/add`, `/players/nfl/trending/drop` | None | Free non-commercial | 3 calls an hour / under 1,000 a minute | Real time (trends) | Current | **Owner decision** (NU-018): the API page grants free non-commercial use with credit ("Trending data: Sleeper" in the team panel); the General Terms of Nov. 17, 2026 require written consent for automated access. Today's use (3 unauthenticated calls an hour, credited) is low-risk but not certain; ask Sleeper for written confirmation | Good | Nothing: the block is left out | Nov. 23: week 11; 25 adds and 25 drops, all named through the crosswalk |
| nflverse depth charts (`nflverse-depth`, wired Nov. 23) | Every team's depth chart: player, nflverse and ESPN ids, group, slot, rank; dated snapshots | `github.com/nflverse/nflverse-data/releases/download/depth_charts/depth_charts_<season>.csv` (about 80 MB: a snapshot per team per day since March, not in date order) | None | Free | Every 12 h; only each team's newest snapshot is kept | One or two snapshots a day (two since about Sept. 17, 2026) | Season (ESPN source since 2025-08-03; NFL Data Exchange before) | **Owner decision** (NU-018): the charts are ESPN's data, fetched by a non-public nflverse package and republished under nflverse's CC-BY label; DEC-006 keeps ESPN data local. Recommended: publish only derived starter labels, credited "ESPN via nflverse", never the chart | Good | ESPN injuries' own starter flag; last game's starting quarterback (both ESPN: not independent) | Nov. 23: 2,395 rows, 32 teams, as of 19:11 UTC; 142 of 143 injured players matched by id |
| nflverse weekly rosters (`nflverse-rosters`, wired Nov. 23) | Each week's players with ids on other services (nflverse, ESPN, Sleeper and more): the player crosswalk | `.../weekly_rosters/roster_weekly_<season>.csv` (about 10 MB) | None | Free | Every 12 h | Weekly | Season | **Conditions** for names, team, position and status (NFL data via nflverse); **owner decision** for the id columns (NU-018): `sleeper_id`, `espn_id` and the other third-party ids are joined from DynastyProcess `db_playerids` (GPL-3.0); nflverse `players.csv` has GSIS, ESPN, PFR, PFF and OTC ids without GPL, but no Sleeper id | Good | Unmatched Sleeper players are counted, not named | Nov. 23: week 12, 2,574 players, 1,826 with a Sleeper id |
| nflverse player list (`nflverse-players`, wired Dec. 31, 2026) | Last season, team, status and birth date of every player; only tracked positions from the last three seasons are kept | `.../players/players.csv` (about 8 MB) | None | Free | Every 24 h | Daily | All seasons | **Conditions** (credit) | Names can lag a retirement | None | Dec. 31: 26,514 players |
| nflverse player season totals (`nflverse-player-stats`, wired Dec. 31, 2026) | Regular-season totals per player, three seasons, tracked positions only | `.../stats_player/stats_player_reg_<season>.csv` (about 1 MB each) | None | Free | Every 12 h | Daily in season | Season | **Conditions**: derived from play-by-play, with credit | As nflverse play-by-play | None | Dec. 31: 2024 to 2026 answered |
| Coaching staff (`shared/staff.json`, compiled Dec. 31, 2026) | Coordinators and quarterbacks coaches of each team, with earlier NFL teams | Compiled by hand from web search summaries; each entry links its source (team sites, news, Wikipedia) | None | Free | By hand | By hand | 2018 to 2025 | Facts, own compilation | Can be out of date after a staff change; some histories incomplete | None | Dec. 31: 94 of 96 posts; pages themselves not opened |
| Curated news (`curated-news`) | Hand-checked items with source links; quarterback changes | `data/news.json` | None | Free | | Daily | 10 days | **Yes** (own words, linked) | | | Nov. 21 |
| The Odds API (`odds-api`, built Nov. 23, off until a key is set) | Moneyline, spread and total from each US book, for games not yet started (this week's); the consensus is the median spread and total and the median no-vig home chance. Not wired (NU-018): `/scores`, NFL live scores updated about every 30 s, 1 credit a call (2 with `daysFrom`, at most 3 days back) | `api.the-odds-api.com/v4/sports/americanfootball_nfl/odds/?regions=us&markets=h2h,spreads,totals&oddsFormat=american&commenceTimeFrom=..&commenceTimeTo=..`; key in the `x-api-key` header, never in the URL | Key (`ODDS_API_KEY`) | 500 credits a month free; a look costs markets × regions = 3. Paid (NU-018): $30 (20,000 credits), $59 (100,000), $119 (5M), $249 (15M); historical odds (from June 6, 2020; props from May 3, 2023; 10 credits per region and market) on paid plans only | At most one look every 11 h on the local server and one every 11 h in GitHub's data fetch (its cache carries the last look between runs): about 13 credits a day at most; stops below 15 credits left until the next month; reads `x-requests-remaining` | Minutes | Paid plans only | **Conditions**: show and store in the app; no re-serving as a raw feed. So only the consensus is published; each book's prices only on the local server (the public-snapshot check refuses them) | Good | ESPN scoreboard (one book), nflverse (one book) | Nov. 23 (first real call, owner's key): 14 games not yet started, 8 US books each (DraftKings, FanDuel, BetMGM, BetRivers, BetUS, MyBookie.ag, BetOnline.ag, LowVig.ag), every team matched; 3 credits a look as documented |

## Build-time and historical sources

| Source | Data | URL | Auth | Cost | Update cadence | Historical depth | Usable? | Last verified |
|---|---|---|---|---|---|---|---|---|
| nflverse `nfldata` games | Schedule, scores, one line per game (open or close not documented), rest, roof, weather, starting quarterbacks | `raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv` | None | Free | Committed many times a day | 1999 on (moneylines from 2006, incomplete in 2006 and 2008) | **Yes** with credit for facts (no licence file); the lines' source is undocumented, so label them so. NU-018: `referee`, `temp` and `wind` are empty for 2026 games after week 4; some 2026 international rows carry wrong stadium or roof labels | Used by every daily build |
| nflverse releases | Play-by-play, team and player stats, injuries, depth charts, weekly rosters, snap counts, Next Gen, FTN charting, contracts, draft picks, trades | `github.com/nflverse/nflverse-data/releases` | None | Free | Most several times a day in season | Varies (play-by-play maintained 2001 on; 1999–2000 kept but not rebuilt) | **Per dataset** (NU-018): see "nflverse datasets by upstream" below. Every season's EPA and win probability was recalculated on Nov. 25, 2026 (nflfastR 6.0.0.9001): store the model version with any derived number | Nov. 21: 23 release tags updated within a week; Nov. 25: 25 tags checked asset by asset |
| nfelo quarterback values | Quarterback value per game | `raw.githubusercontent.com/greerreNFL/nfeloqb/main/qb_elos.csv` | None | Free | Weekly | Several seasons | **Owner decision** (NU-018): `nfeloqb` has no licence; nfelo's licence covers only the `nfelo` repository's `output_data/`. Ask nfelo, or switch to those outputs or our own quarterback metric | Used by builds |
| FantasyPros | Quarterback projections; only each team's top-projected quarterback (name, points) is kept | FantasyPros API v2 (`<season>/projections?position=QB&scoring=STD`) | Key (repository secret `FANTASYPROS_API_KEY`, set Nov. 25) | Owner's paid personal key (NU-018: the free key is "non-production use" with sample data; production keys come with the HOF subscription, from $8.99 a month billed annually; redistribution only in the Commercial tier). The published spec of the projections endpoint has no `scoring` parameter; the answer's own `scoring` field says what was returned | Daily, one call | | **Conditions** (Terms of Use, Oct. 27, 2020, read Nov. 25): personal, non-commercial use only; historical player statistics and player image URLs not licensed; key confidential; 1 call a second, 100 a day by default (500 on the owner's plan, the owner's figure; not stated on a public page); cache rather than poll; no giving third parties access to the API materials; no competing with FantasyPros; published work based on the data must conspicuously say it uses "Data obtained from FantasyPros" (the page: "Quarterback projections are based on data obtained from FantasyPros"). The raw answer is not kept in this public repository; only `data/fantasypros/qb_top.json` is committed | Nov. 25 (first real run): answer keys `count, experts, last_updated, last_updated_ts, players, positions, public_api, scoring, season, tier, week`; 77 quarterbacks, week 12; all 32 teams mapped (plus `FA`, free agents, now dropped). Names carry suffixes ("Patrick Mahomes II", "Anthony Richardson Sr."), so names are compared without them |

## Season statistics (NU-031, wired Jan. 1, 2027)

All at `github.com/nflverse/nflverse-data/releases/download/`, no key, no stated limit, downloaded only when the file's date changes. Every address answered on Jan. 1, 2027. Used by `scripts/stats.py`; fields and formulas are in `STATISTICAL_COVERAGE.md`.

| Id | File | Seasons used | Updated | Licence and credit |
|---|---|---|---|---|
| `nflverse-pbp` | `pbp/play_by_play_<season>.csv.gz` | 1999 on | Nightly in season | CC BY 4.0, nflverse |
| `nflverse-team-stats` | `stats_team/stats_team_reg_<season>.csv` | 1999 on | Nightly | CC BY 4.0 |
| `nflverse-player-stats` | `stats_player/stats_player_reg_<season>.csv`, `stats_player_week_<season>.csv` | 1999 on | Nightly | CC BY 4.0 |
| `nflverse-snaps` | `snap_counts/snap_counts_new_<season>.csv` (from game books) | 2012 on | Nightly | CC BY 4.0. The older file without `new` comes from Pro Football Reference and is not used |
| `nflverse-ftn` | `ftn_charting/ftn_charting_<season>.csv` | 2022 on | 2 to 3 days after the games | CC BY-SA 4.0, "FTN Data via nflverse" |
| `nflverse-participation` | `pbp_participation/pbp_participation_<season>.csv` | 2023 on | Once, after the season | As FTN. 2016 to 2022 come from Next Gen Stats and are not used |

## nflverse datasets by upstream (NU-018, verified Nov. 25, 2026)

nflverse's CC-BY-4.0 label licenses its own work, not its sources' rights. Checked in nflverse's own code, workflows and release metadata (evidence: `docs/research/nfl-data-universe/tracks/V1-nflverse-provenance.md`). "Publish" means the committed snapshot and the public page; "local" means analysis on the owner's machine.

| Dataset (release tag) | Upstream | Fetched by | Verdict for this project | Notes |
|---|---|---|---|---|
| `pbp` (play-by-play) | NFL API raw play-by-play + nflfastR models (MIT) | non-public `nflapi` | **Conditions**: derived values with "nflverse" credit | Models replaced and 2001–2026 rebuilt on Nov. 25, 2026 (nflfastR 6.0.0.9001); 1999–2000 not rebuilt; per-play UTC `time_of_day` |
| `schedules` / nfldata `games.csv` | NFL schedule and results; lines, weather, referee of undocumented origin | nfldata (no licence) | **Conditions**: facts with credit; lines labelled "source undocumented" | Referee and weather empty after 2026 week 4 |
| `injuries` | NFL injury report | non-public `nflapi` | **Conditions**: designations with "NFL via nflverse" credit | Daily, September to February only |
| `weekly_rosters`, `rosters` | Next Gen Stats rosters (2016 on) + NFL API | non-public `ngsscrapR`, `nflapi` | **Conditions** (names, team, position, status); **owner decision** for the id columns | Third-party ids, including `espn_id` and `sleeper_id`, joined from DynastyProcess (GPL-3.0) |
| `players` | NFL API, ESPN, PFF, PFR, OverTheCap ids | several, some non-public | **Conditions** | GSIS–ESPN crosswalk without GPL; no Sleeper id |
| `depth_charts` | ESPN (since 2025-08-03); NFL Data Exchange before | non-public `nflverse.espn` | **Owner decision**; recommended: derived starter labels only, credited "ESPN via nflverse" | One or two snapshots a day |
| `ftn_charting` | FTN Data (authorised) | FTN API | **Conditions**: CC-BY-SA 4.0, "FTN Data via nflverse", share-alike on adapted tables | One batch a week, 2–3 days after Monday night |
| `pbp_participation` | NGS (2016–2022), FTN (2023 on) | | **Conditions** (FTN part CC-BY-SA) | Released only after each postseason; no 2026 file |
| `nextgen_stats` | NFL Next Gen Stats website API | scraper with a browser user agent | **No** for publishing; local analysis at the owner's risk | NFL.com terms §1.3 |
| `snap_counts`, `pfr_advstats`, `draft_picks`, `combine` | Pro Football Reference | scraper through a proxy service | **No** for publishing (Sports Reference data-use terms, including AI use) | Snap counts effectively from 2013 (2012 file empty) |
| `trades` | Credited to PFR; compiled in nfldata | not public | **No** | Last trade 2026-04-17 |
| `contracts` | OverTheCap pages | HTML scraper | **No** for publishing; local only with the owner's acceptance | OverTheCap terms bar compiling databases; the CSV asset is stale since 2022-05-29 (use parquet or rds) |
| `officials` | Next Gen Stats | non-public `ngsscrapR` | **No** for 2026 | 2026 has week 1 only; the job got HTTP 403 from 2026-09-03 and was switched off on 2026-09-15 |

Related, outside nflverse: DynastyProcess `db_playerids` (GPL-3.0; owner decision), `nfeloqb/qb_elos.csv` (no licence; owner decision), nfelo `output_data/` (licence allows republishing with credit), Neil Paine's NFL Elo (MIT, 1920–2024: usable), FiveThirtyEight's `nfl_elo` (CC-BY-4.0, archived copy only; the old page now redirects to ABC News).

## Candidates researched Nov. 25, 2026 (NU-018), not wired

The strongest new candidates for this project. Records, prices and terms: `docs/research/nfl-data-universe/NFL_API_CATALOG.md`; recommended use and cost: `NFL_API_RECOMMENDATIONS.md` there.

| Candidate | What it adds | Usable? | Next step |
|---|---|---|---|
| The Odds API `/scores` | Licensed live scores for the public page (about 30 s). Checked Nov. 26 on the-odds-api.com: 1 credit a call, 2 with `daysFrom`; without `daysFrom` completed games are not returned; scores, `completed` and `last_update` only (no quarter or clock) | **Conditions** (same terms as the odds); needs the $30 plan (20,000 credits) for game-day polling, about 13,900 calls in the busiest month at 30 s | Built (source `odds-scores`, branch `f57-live-scores`, not merged): F57, DEC-027, `PLAN_LIVE_SCORES_PUBLIC.md`. Off until the owner's Gates A and B; not yet run against the real endpoint |
| FOX Sports NFL RSS | A second national headline feed GitHub may reach (ESPN's refuses it, DEC-024) | **Conditions**: non-commercial, title, link and time only, credit FOX Sports, no AI use of feed text | One read-only test run from a GitHub runner |
| Bluesky public API (curated insider accounts) | Insider posts without a key | **Conditions** (official embed or link; authors' copyright in post text) | Owner decision on showing post text |
| GDELT DOC API | Story discovery and coverage counts | **Yes** with a citation to the GDELT Project and a link to gdeltproject.org (any use, including commercial); covers GDELT's records, not the articles they point to | Test reach from GitHub; throttle |
| Iowa Environmental Mesonet ASOS archive | Observed game-time weather from the nearest airport station | **Yes** (public data) | Venue-to-station mapping |
| Open-Meteo Previous Runs API | Forecasts as they stood before kickoff (from Jan. 2024), for leakage-free weather backtests | **Conditions** (non-commercial, as Open-Meteo) | Backtest of wind on totals |
| OpenStreetMap (Overpass) | Field outlines, hence field azimuth for wind and sun | **Conditions** (ODbL: attribution, share-alike on the derived table) | One-off venue config |
| Wikidata | Stadium coordinates, capacity, history (CC0); staff are stale | **Yes** for venues; never primary for current staff | One-off venue config |
| Fantasy Football Calculator ADP API | Free ADP ("free for personal and commercial use"), updated daily | **Yes** with a link or mention; call at most daily; FFC's other stats are FantasyData's and not covered | Adapter if ADP is wanted |
| CollegeFootballData.com | College stats and draft data (key; 1,000 calls a month free) | **Conditions** (no redistribution of raw data) | Only if a draft feature is planned |
| Neil Paine NFL Elo | Results and ratings 1920–2024, MIT | **Yes** | Seed and check for our own Elo |

## Depth charts from other sites (owner's question, Dec. 31, 2026), none wired

| Site | What it is | Usable? |
|---|---|---|
| Ourlads | Its own editors' charts | **No.** Terms (read Nov. 25) forbid robots, scrapers and AI, and name monitoring depth-chart changes to build another product. A written licence could be asked for |
| giants.com and the other clubs | Each club's own chart | **No** automated reading. The Giants' terms allow links only to the home page without permission (see the club table below) |
| NFL.com roster | A roster, not a depth chart | **No**: systematic retrieval barred (§1.3), links only to the home page (§8). nflverse's rosters already come from the NFL |
| FantasyPros | Its editors' chart, on its website | **Not through our key**: the documented API lists rankings, projections, player points, players and injuries, no depth charts (docs page read Dec. 31). Copying the web page was not considered; its site terms are unread |
| CBS Sports | Its editors' chart | **No**: terms bar unauthorised scraping and redistribution |
| Big Blue View (SB Nation, Vox Media) | A fan site's chart, Giants only | **No** for now: terms could not be read, and it covers one team |

**A better second check:** nflverse's `snap_counts_new_<season>.csv`, built from the NFL's game books (2026 weeks 1 to 16 present on Dec. 31; a different file from the Pro Football Reference one, which stays "No"). It shows who actually played, so it can test the chart after each game. It does not say who will start next. Not wired; needs its own verdict.

## Official media

| Source | What | Access | Usable? | Last verified |
|---|---|---|---|---|
| NFL YouTube channel | Highlights, previews, The NFL Report | Channel RSS `youtube.com/feeds/videos.xml?channel_id=UCDVYQ4Zhbm3S2dlz7P1GBDg` (no key); YouTube oEmbed for the embed code | **Conditions**: official embeddable player only, no modification, no sold ads; some videos disable embedding or are age-restricted; send a referrer (`strict-origin-when-cross-origin`, not `no-referrer`) or embeds fail with error 153 | Nov. 21: feed listed current videos; oEmbed returned iframes; playback not tested |
| Team YouTube channels | Press conferences and team video | Same RSS and oEmbed pattern per channel | **Conditions**, as above. Confirmed for the Chiefs and Bills; not checked for all 32. Many press-conference uploads come from local broadcasters, so filter on the oEmbed `author_url` | Nov. 21 |
| Team websites | Press conference video | Links only | **Yes** to link | Nov. 21 (Patriots, Bills) |
| Official NFL podcasts | NFL Daily, Good Morning Football, NFL: The Insiders, NFL News Hub, The NFL Report, NFL Game Previews | Public RSS on Omny (feed URLs in `lib/fabric/adapters/media.js`) | **Conditions**: list episodes and link or play the feed's own audio file. NU-018: each feed names iHeartMedia and forbids text and data mining, computational analysis and AI training without written consent, so the published transcripts may not be used (no transcript or claim-extraction feature without iHeartMedia's consent) | Nov. 21: episodes in November; Nov. 25: copyright lines and transcript tags read in all six |

NFL TV (Nov. 25, 2026, DEC-022): fabric source `youtube-reel` asks YouTube's oEmbed endpoint (no key, three at a time, each video once) whether each picked video may be embedded; the page uses YouTube's IFrame Player API (`https://www.youtube.com/iframe_api`), which makes the page an API client under the YouTube API Services Terms and Developer Policies (checked Nov. 25: automatic playback only while more than half of the player is visible, at most one player playing by itself, a viewport of at least 200 by 200 pixels, no overlays, a referrer sent, YouTube named as the source with links to its terms). The NFL blocks its own videos, and team videos with its game footage, on sites it has not approved; oEmbed does not show that block.

Wired in M8 (Nov. 21, 2026) as fabric sources `youtube-official` (the NFL's and all 32 teams' channel feeds, every 30 minutes) and `podcasts-nfl` (six shows, every 6 hours, reading only the start of each feed). Rules and evidence levels: `MEDIA_ARCHITECTURE.md`.

No stream is proxied, downloaded or re-hosted. Live game broadcasts are not available from any authorized free source and are not planned.

## Official club news feeds (checked Nov. 23–24, 2026)

All 32 clubs publish an RSS 2.0 feed at `https://www.<club domain>/rss/news` (up to 100 items, each with a date and a link to the club's own site). Each club has its own terms page; none clearly allows a site to show its headlines with links to the articles:

| Terms pattern | Clubs |
|---|---|
| RSS ("Modular Content") clause, but links only to the home page without written permission | BAL, PIT, HOU, LV, DAL, NYG, PHI, GB, MIN, CAR, NO, SEA; DET and ARI also need express permission per use |
| RSS clause, but no deep links and no automated access at all | SF, LAC, LAR |
| RSS clause, deep-link question open | DEN (no robots clause found), CHI (links allowed but revocable), KC (any link needs written consent) |
| Personal, non-commercial use only, no RSS clause | MIA, NYJ, WAS, TB, JAX (also bars robots) |
| Robots or automated access barred | BUF (any link needs consent), NE, CIN, CLE, TEN (also bans text and data mining) |
| Commercial robots barred only, no RSS or link clause | IND |
| No terms page found; the FAQ asks for written consent for any use | ATL |

**Usable? No, not without permission** (backlog F14). The options are the owner writing to clubs, linking only to each club's home page, or a personal local reader for the few clubs whose terms do not bar automated access. Raw downloads and per-club details are in the Nov. 23 research hand-back.

## Team logos and marks (checked Nov. 23, 2026)

| Candidate | What it is | Usable? |
|---|---|---|
| nflverse `load_teams()` logo columns | Links to images hosted by ESPN and Wikipedia; nflverse's MIT license covers its code, not the images | No: the images are the clubs' trademarks; no license is offered |
| Wikimedia Commons NFL files | Some simple logos are tagged public domain for copyright | No: Commons says trademark restrictions still apply and are the reuser's problem |
| ESPN logo CDN, logo download sites, GitHub "NFL logos" repos | Copies of club logos | No: no right to redistribute them |
| Team names, abbreviations, colours | Facts used to identify a team | Yes (already in `shared/teams.json`); never presented so as to suggest endorsement |
| Generic helmet artwork: our own SVG, or game-icons.net "american-football-helmet" (CC BY 3.0, attribution, confirmed only via Iconify's mirror) | Not any club's design | Yes, coloured with team colours and the abbreviation |

Club logos, helmets and uniform designs belong to the NFL and its clubs, which enforce them. Any use of official logos needs the owner to obtain permission first. Also, claude.ai's viewer blocks images from other sites, so a logo would have to be copied into the page.

## Verification checklist
- [x] Endpoints reached and shapes recorded (Nov. 21, 2026)
- [x] Terms of service reviewed for each source in use or proposed (Nov. 21, 2026)
- [x] License and attribution requirements recorded
- [ ] Storage and redistribution rights confirmed: not granted for ESPN, PFT or CBS; owner decision recorded as open (DEC-006)
- [x] Authentication and rate limits documented where published
- [ ] Coverage and update cadence measured over a full game day
- [ ] Historical depth and known gaps recorded for every source
- [x] Failure behavior and fallback identified
- [x] Last verified date recorded

## Dates looked up by hand

- Trade deadline 2026: Tuesday, Nov. 10, 4 p.m. ET ([NFL important dates](https://operations.nfl.com/calendar-events/nfl-important-dates), found by search on Dec. 31, 2026). After it every released player goes through waivers ([ProFootballTalk](https://profootballtalk.nbcsports.com/2017/11/01/expiration-of-trade-deadline-means-all-released-players-are-subject-to-waivers/)).
