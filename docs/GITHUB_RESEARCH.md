# GitHub and open-source research

Research stream WS3, Nov. 21, 2026. Stars and last-push dates from read-only GitHub queries that day. The nflverse and ffverse R packages show "Other" on GitHub; their `DESCRIPTION` files say `MIT + file LICENSE`. Terms-of-use findings are in [NFL_DATA_SOURCE_REGISTRY.md](NFL_DATA_SOURCE_REGISTRY.md); this page covers projects and odds sources.

Reuse key: **Data** = use as a data source. **Ref** = read for design or endpoint details. **Code** = copy code with its license notice. **Avoid**.

License rule for this project: MIT, Apache and CC-BY material is usable with its notice. GPL and AGPL code is not copied: the page is published as a static file, which distributes its JavaScript. Repositories with no license are reference only.

## Projects

| Project | License | Stars / last push | Useful to NFL Universe | Risks | Reuse |
|---|---|---|---|---|---|
| [nflverse/nflverse-data](https://github.com/nflverse/nflverse-data) | CC-BY-4.0 | 448 / 2026-11-01 | Release files already used by the build | Underlying NFL data owners keep their rights | Data |
| [nflverse/nfldata](https://github.com/nflverse/nfldata) | none | 381 / 2026-11-21 | The games file the build reads, including lines | No license; the lines' source and timing (open or close) are not documented | Data, with credit |
| [nflverse/nflreadpy](https://github.com/nflverse/nflreadpy) | MIT | 252 / 2026-10-30 | Release URLs, dataset list, caching approach | Needs polars and pydantic, so not usable directly in the stdlib build | Ref; small code with notice |
| [nflverse/nflreadr](https://github.com/nflverse/nflreadr) | MIT | 117 / 2026-09-17 | Field dictionaries for every dataset (`data-raw/dictionary_*.csv`) | R | Ref |
| [nflverse/nfl_data_py](https://github.com/nflverse/nfl_data_py) | MIT | 442 / archived 2025-09-25 | Superseded by nflreadpy | Archived | Avoid |
| [nflverse/nflfastR](https://github.com/nflverse/nflfastR) | MIT | 558 / 2026-11-20 | Expected-points and win-probability models; the win-probability model uses timeouts, down, distance, second-half kickoff and the spread ([write-up](https://www.opensourcefootball.com/posts/2020-09-28-nflfastr-ep-wp-and-cp-models/)). Addresses the simulator's known gap: the in-game model ignores possession and timeouts | R and xgboost; would need refitting here and a backtest | Ref |
| [nflverse/nflseedR](https://github.com/nflverse/nflseedR) | MIT | 35 / 2026-11-16 | Season simulator whose [tiebreaker reference](https://nflseedr.com/articles/tiebreaker.html) documents the three steps this engine skips (net points in common games, conference games, net touchdowns); clinching validated against official flags | Code not compared with its docs yet | Ref; port with attribution |
| [ffverse/ffscrapr](https://github.com/ffverse/ffscrapr) | MIT | 97 / 2024-11-01 | Clients for Sleeper, ESPN, MFL, Fleaflicker | Quiet since 2024 | Ref |
| [dynastyprocess/data](https://github.com/dynastyprocess/data) | GPL-3.0 | 115 / 2026-11-21 | Player-id crosswalk (ESPN, Sleeper, GSIS and more): the missing piece for canonical players | GPL applied to data is unclear; some fields derive from FantasyPros | Data with caution, kept as a separate file; owner decision before use |
| [sportsdataverse/sportsdataverse-js](https://github.com/sportsdataverse/sportsdataverse-js) | MIT | 89 / 2026-11-21 | JavaScript wrapper over ESPN endpoints | npm dependencies; ESPN terms still apply | Ref |
| [aaronweldy/espn-openapi](https://github.com/aaronweldy/espn-openapi) | none | 18 / 2026-09-07 | OpenAPI specs and sample responses for ESPN endpoints | No license | Ref |
| [akeaswaran ESPN gist](https://gist.github.com/akeaswaran/b48b02f1c94f873c6655e7129910fc3b), [nntrn NFL gist](https://gist.github.com/nntrn/ee26cb2a0716de0947a0a4e9a157bc1c) | none | gists, updated Nov. 2026 | Community catalogues of ESPN endpoints, including an odds-movement path | Unofficial | Ref |
| [dtsong/sleeper-api-wrapper](https://github.com/dtsong/sleeper-api-wrapper) | MIT | 102 / 2026-11-21 | Every Sleeper endpoint | | Ref |
| [gtonic/nfl_mcp](https://github.com/gtonic/nfl_mcp) | MIT | 28 / 2026-11-21 | NFL MCP server over ESPN, Sleeper, nflverse, Open-Meteo; scheduled CI check that alerts when a source changes shape | Fantasy-focused; Python and Docker | Ref for MCP tool design and source-drift checks |
| [cyanheads/sports-mcp-server](https://github.com/cyanheads/sports-mcp-server) | Apache-2.0 | 2 / 2026-11-20 | Reports failed sources inside answers (`unavailableSources`) and pages results | Young | Ref for MCP answer shapes |
| [greerreNFL/nfelo](https://github.com/greerreNFL/nfelo) | custom | 66 / 2026-11-21 | Ratings and quarterback values; outputs may be republished with credit | License forbids running, importing or modifying the code | Data (already used); Avoid code |
| [LordOfTheSnow/nfl-playoff-rankings-mc-sim](https://github.com/LordOfTheSnow/nfl-playoff-rankings-mc-sim) | GPL-3.0 | 2 / 2026-11-17 | Browser playoff Monte Carlo with tiebreakers: the closest project to ours | GPL | Ref only; compare outputs |
| [vasqued2/ha-teamtracker](https://github.com/vasqued2/ha-teamtracker) | GPL-3.0 | 396 / 2026-10-14 | Mature live-game state handling on ESPN data | GPL | Ref only |
| [jclarke0000/MMM-MyScoreboard](https://github.com/jclarke0000/MMM-MyScoreboard) | MIT | 76 / 2024-07-18 | Plain-JavaScript scoreboard | Inactive | Ref |
| [nflverse/nflverse-injurybot](https://github.com/nflverse/nflverse-injurybot) | MIT-style | 1 / 2025-02-10 | Injury-report posting bot | Minimal | Ref |
| [AndrewRook/NFLWin](https://github.com/AndrewRook/NFLWin) | MIT | 24 / 2023-07-06 | Early open win-probability model | Stale | Ref |
| [JacobiusMakes/odds-api-benchmarks](https://github.com/JacobiusMakes/odds-api-benchmarks) | MIT | 1 / 2026-11-16 | Stdlib probes and a free-tier comparison of six odds APIs | Maintained by a competing vendor's founder (disclosed) | Ref |
| [BurntSushi/nflgame](https://github.com/BurntSushi/nflgame) | Unlicense | 1,313 / 2019-10-23 | Old NFL GameCenter client | Inactive; feed's existence not verified | Avoid |

Gaps: no maintained open-source NFL news aggregator or injury tracker was found. `pseudo-r/Public-ESPN-API`, often cited, no longer resolves; its owner now keeps per-league repositories without a license.

## Odds sources

| Source | Auth | Free limits | Line history | Terms for this project |
|---|---|---|---|---|
| [The Odds API](https://the-odds-api.com/) | key | 500 credits a month; one NFL call for moneyline, spread and total in one region costs 3, so about 166 pulls a month | Historical snapshots from June 2020 on paid plans only | [Terms](https://the-odds-api.com/terms-and-conditions.html) allow showing and storing the data in an app; re-serving it as a raw feed or API is not allowed |
| [TheRundown](https://therundown.io/pricing/api) | key | 20,000 data points a day, 3 books, 5-minute delay | Paid plans | Free tier is for internal or personal display; a public page needs a paid plan |
| [SportsGameOdds](https://sportsgameodds.com/pricing) | key | 2,500 objects a month, 9 books | Per-book open and close on some plans | Terms not verified |
| [OddsPapi](https://oddspapi.io/blog/free-odds-api-350-bookmakers/) | key | 250 requests a month | Historical endpoint on free tier, 3 books per call | NFL coverage and terms not verified |
| [SharpAPI](https://sharpapi.io/pricing) | key | 2 books, 60-second delay | Enterprise only | Not verified |
| ESPN (scoreboard and core API) | none | none stated | One book, open and current on the scoreboard; a community-documented movement endpoint returned 403 to the researcher | Disney Terms of Use bar automated access (see the registry) |
| nflverse games file | none | | One line per game, timing and source undocumented | Already used, with credit |
| Kalshi, Polymarket | none for market data | | Price-history endpoints | Prediction markets, not sportsbooks; NFL coverage and data terms not verified |
| Pinnacle | | Public API closed July 23, 2025 | | Not an option |

Conclusion: no free source gives multi-book line history for a public page. The cheapest workable route is The Odds API's free tier with our own snapshots (open, close and movement come from recording them). That needs a key, so it is the owner's decision.

## What this changes in the plan
- **Tiebreakers:** two of the three skipped steps were implemented on Nov. 23, 2026 from the NFL procedure (net points in common and in conference games); net touchdowns remains. A comparison against nflseedR's documented procedure (MIT) is still open.
- **Live win probability:** refit a model in the nflfastR style (possession, timeouts, down, distance) only with a backtest, per the house rule.
- **Players:** a canonical player table needs an id crosswalk; the best candidate is GPL-licensed data, so it waits for an owner decision.
- **MCP:** follow gtonic/nfl_mcp's idea of a scheduled check that alerts when a source's shape changes, and cyanheads' habit of listing unavailable sources inside each answer.

## Second search, Jan. 1, 2027

22 searches, 234 repositories, 203 of them new to these notes. Most are student projects, fantasy-draft tools, betting bots or Big Data Bowl entries (player tracking, which we have no licensed data for). Stars and dates read from GitHub that day. **Nothing was installed.** Verdicts are proposals.

| Project | License | Stars / last push | For this project | Verdict |
|---|---|---|---|---|
| [nflverse/nflseedR](https://github.com/nflverse/nflseedR) 2.1, `nfl_clinching_status()` | MIT | 40 / 2026-12-29 | Proves who has clinched or is out, tiebreakers included. Its authors report agreement with the NFL's flags for every week of 2006 to 2025. **Today our page misses six:** Denver, Chicago and Detroit are in, the Jets, Texans and Raiders are out. Our simulator found all six at 200,000 of 200,000 or 0 | **EXPERIMENT**, first. Run it unchanged in a GitHub job that writes one small file; its C++ is about 200 KB, too much to port. Needs R in that job. Marked experimental by its authors; not run here (no R on this machine) |
| nflverse in-game model (in [nflfastR](https://github.com/nflverse/nflfastR) 7) | MIT | 565 / 2027-01-01 | Measured against ours: see `BACKTESTING.md`, last section. Two small corrections to our formula get most of the gain | Fix our formula first (**no new software**); the full model is **WATCH** until there is a public feed with a clock |
| [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | MPL-2.0 | 8,110 / 2027-01-01 | Accessibility checks inside the browser test we already run. Development only | **EXPERIMENT**, small. Benefit not measured |
| [nflverse/nflverse-games](https://github.com/nflverse/nflverse-games) | MIT | 0 / 2026-12-25 | Likely successor to the games file we build from. Same 7,548 games and columns (less `pff` and `nfl_detail_id`), but 2026 lines differ in 52 games and it calls itself work in progress | **WATCH**: switch when nflreadr uses it |
| [nflverse/dictionary](https://github.com/nflverse/dictionary) | none stated | 1 / 2027-01-01 | Describes every column of 29 nflverse tables; could warn when a column changes | **WATCH**: no license yet |
| [nflverse/nflverse-data-archives](https://github.com/nflverse/nflverse-data-archives) | none stated | 1 / 2026-12-31 | Quarterly copies of nflverse's files | Reference: a fallback if a file is lost |
| [SubwooferLullaby/scoreline](https://github.com/SubwooferLullaby/scoreline) | MIT | 2 / 2026-12-31 | Plays replayed on a small animated field | **WATCH**: needs a play-by-play feed the public site does not have |
| [minimallysufficient/NFLWinProb](https://github.com/minimallysufficient/NFLWinProb) | MIT | 1 / 2026-08-21 | Plays the rest of a game out, play by play | Rejected: Julia, one author, one day of commits |
| [AwfulGitGuy/Road-to-the-Super-Bowl](https://github.com/AwfulGitGuy/Road-to-the-Super-Bowl) | all rights reserved | 0 / 2027-01-02 | Closest project to ours. Used once as an independent check: its playoff chances and ours agree within about 3 points for every team | Look only; copy nothing |
| [sports-data-hq/nfl-mcp-server](https://github.com/sports-data-hq/nfl-mcp-server) and about ten other NFL or Sleeper MCP servers | mostly MIT | under 50 | We have our own MCP server; most wrap a vendor's API or fantasy leagues | Rejected |
| [ERGO-Code/highs-js](https://github.com/ERGO-Code/highs-js) | MIT | 100 / 2026-12-17 | A solver that could prove clinching in the browser | Rejected: tiebreakers would have to be written by hand; nflseedR has them |
