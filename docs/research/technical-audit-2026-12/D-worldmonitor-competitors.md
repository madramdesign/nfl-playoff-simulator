# D. World Monitor delta, competitors and data-trust exemplars

Research date: Dec 31, 2026. All links accessed that day. Read-only research; nothing from any outside repository was executed.

## How this was checked, and what was not
- **Read directly:** GitHub repositories, through read-only shallow git clones (files, licence, last commit date), and this repository's code.
- **Not opened:** the session's network settings blocked nearly every other website, including rbsdm.com, nfeloapp.com, sumersports.com, pff.com, statmuse.com, playoffpredictors.com, kalshi.com, polymarket.com, retrosheet.org, opensanctions.org, ourworldindata.org, wikidata.org, stlouisfed.org, datasette.io, nytimes.com and worldmonitor.app. Statements about those products are from **web search summaries only** and are marked **[search]**. Treat them as leads.
- **Stars, forks, open issues:** not verified for any project (GitHub API and web pages were refused). "Last commit" is the date of the newest commit on the default branch.
- Firecrawl was not used.
- World Monitor behaviour is described from its source and docs. I did not observe its live site.

## Main conclusions
1. World Monitor's most useful lesson since November is about **what may overwrite last-good data**, not about dashboards. NFL Universe has the same hole today, reproduced below.
2. NFL Universe's freshness measures only when we fetched, not whether the content moved. World Monitor measures both.
3. **nflverse/nfldata's git history is a free revision archive** of the games file the build already reads. I found no project doc proposing it (keyword search of `docs/`; the source registry lists only the current file).
4. A corrections log, a label-change log and a published forecast scorecard are **already done outside the NFL** by World Monitor. A per-game NFL accuracy page is also already done. The claim to uniqueness has to be narrower (Part 3).

---

# Part 1. World Monitor now

## Facts

| Item | Finding | Source |
|---|---|---|
| Commit read | `8452e4d212676730bfd9ad12be8e340c15ee1c1a`, Dec 31, 2026 | https://github.com/koala73/worldmonitor/commit/8452e4d212676730bfd9ad12be8e340c15ee1c1a |
| Version | 2.11.12, dated Dec 27 in the changelog, plus unreleased changes. 2.11.9 is Nov 26, 2.11.10 Dec 5, 2.11.11 Dec 7 | https://github.com/koala73/worldmonitor/blob/8452e4d/CHANGELOG.md |
| Size of change since `38e97006` | 1,695 commits; by title prefix about 1,009 fixes, 202 features, 147 performance. 6,283 files changed. The tree is now 11,437 files | `git rev-list`, `git diff --shortstat` on https://github.com/koala73/worldmonitor |
| Licence | AGPL-3.0-only, unchanged | https://github.com/koala73/worldmonitor/blob/8452e4d/package.json |
| Commercial licence | Offered by the maintainer as an alternative to AGPL terms | https://github.com/koala73/worldmonitor/blob/8452e4d/docs/license.mdx |
| MIT parts | The CLI and the Python, Ruby and Go SDK clients only | same file |
| Trademark | Separate policy. Name, domain, logo and visual identity are not licensed; websites or apps with confusingly similar names are prohibited | https://github.com/koala73/worldmonitor/blob/8452e4d/TRADEMARK.md |
| Third-party code | A script generates notices for the desktop build; `vendor/` holds copies of `braces` and `stream-json`. A full licence inventory was not done | https://github.com/koala73/worldmonitor/tree/8452e4d/vendor |

The November clean-room decision still stands. One addition to `OPEN_SOURCE_LICENSE_DECISION.md` is worth making: the trademark policy covers "visual identity", so "World Monitor-inspired" should stay a description of layout ideas, never a look-alike.

**Caution on "what changed".** Many mechanisms below already existed at `38e97006` (I compared the files); the November analysis just did not cover them. New or materially changed since then: health endpoint (+711/-109 lines), seeder helpers (+136/-73), browser circuit breaker (+297/-183), persistent cache (+211/-58), forecast scorecard (+137/-21), 21 new "lessons learned" notes, 10 more workflows. The provenance contract, freshness assessor and sanctions change feed did not change.

## Reproduced gap in NFL Universe
`lib/fabric/source.js` accepts whatever `load()` returns if it does not throw. Then it replaces the data in memory and on disk, resets the failure count and marks the source fresh.

I tested it in memory with the real adapter: a source holding 3 records was given a valid but empty RSS document. Result: **status `ok`, 0 records, last-good data gone**. An HTML error page is rejected correctly.

Related, from reading the code (not reproduced):
- Nearly all adapter guards are "at least one row". A games, injury or roster file with half its rows would be accepted.
- `carry.js` restores old data only when a source is `down` or `pending`, so an empty-but-`ok` source is never carried forward.
- `scripts/source-check.js` tests for failure and contract problems, not for a drop in count.
- `scripts/refresh-status.js` counts lost sources, so it would not notice either.

## Mechanisms and verdicts

### 1. Publish contract for every feed
- **How it works:** each seeder must declare a validator, how to count records, a schema version, a source version, a time to live and a maximum age. Unknown or missing fields stop the run at start-up. https://github.com/koala73/worldmonitor/blob/8452e4d/scripts/_seed-contract.mjs
- **Improves NFL Universe? Yes, high value, small.** `createSource` already takes a definition object. Add required `validate`, `count` and `minRecords`. This would also replace the guess-the-shape `count()` function.

### 2. Publish only if valid; keep the old clock
- **How it works:** a rejected payload is not written. The old payload's life is extended, and health metadata is copied from the *retained* payload with its original fetch time and count, so age keeps growing. Zero records counts as failure unless the seeder declared zero valid. https://github.com/koala73/worldmonitor/blob/8452e4d/scripts/_seed-utils.mjs
- **Improves? Yes, the top item.** It directly closes the gap above. Zero must stay valid for weather alerts, workouts and odds outside the season.

### 3. Partial data must not replace fuller data
- **How it works, in three places:**
  - Browser: a news digest with zero categories is an error. One with fewer than the live cached copy is shown but not saved as last-good. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/logic-errors/degraded-200-digest-poisoned-the-last-good-cache.md
  - Seeder: regional-only coverage cannot overwrite a global snapshot. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/logic-errors/stale-fallback-key-overwritten-by-weaker-coverage-payload.md
  - Parser (new since November): row-count floors miss a missing small table, so the parser must account for every table and row, and be tested by removing each section in turn. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/logic-errors/scraped-list-that-parses-partially-replaces-the-last-good-rows.md
- **Improves? Yes.** Football gives better checks than a count: 32 teams in rosters and depth charts, the known number of games, all remaining weeks present, no final game reverting to unplayed.

### 4. Drop guard on the *change feed*
- **How it works:** a sanctions diff is held if more than 5% of a list vanishes at once. It records a named gap ("held", "retained", "unavailable", "baseline-unavailable") instead of publishing false removals, and the next diff is held too. https://github.com/koala73/worldmonitor/blob/8452e4d/scripts/_sanctions-changes.mjs
- **Improves? Yes.** The free-agents page derives moves from week-to-week roster files. A short file could look like mass releases. Use a threshold from our own snapshots, not 5%.

### 5. Two clocks: collection and content
- **How it works:** beside "when did we fetch", a feed declares the newest observation inside the payload and a separate budget for it. Future-dated or undatable content counts as stale, and a warning starts at 80% of the budget. A payload built from several sources reports the *oldest* source clock. https://github.com/koala73/worldmonitor/blob/8452e4d/api/_content-age.js and https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/design-patterns/multi-source-freshness-clock-must-reduce-with-min.md
- **Improves? Yes, high value.** nflverse can answer 200 with last week's injury file, and today that reads "ok". Budgets must follow the football week, or byes and the off-season will raise false alarms.

### 6. Health design
- **How it works:** the health endpoint separates a user-facing verdict ("can people still use it") from a strict data verdict, and labels never-configured, blocked, stale fetch, stale content, partial coverage and empty differently. A failure has a cause code, a streak and first-failure time. A stronger verdict outranks a softer one. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/health-endpoints.mdx
- **Improves? Partly.** Take the two verdicts, separate "not configured", and "status describes what is served, not how the last run went". **Do not** take the rest: the handler is 7,848 lines (https://github.com/koala73/worldmonitor/blob/8452e4d/api/health.js), with per-source grace rules. 18 sources do not need it.
- **Rule worth copying as a principle:** a metric with no basis must not show a flattering number; failures stay in the denominator. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/best-practices/a-health-metric-must-report-zero-when-it-has-no-basis.md. For a forecast page I would show "not enough data" rather than zero.

### 7. One freshness rule for every surface
- **How it works:** health and MCP once disagreed because MCP checked age but ignored an error status. They now share the content-age assessor. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/logic-errors/mcp-freshness-ignored-seed-meta-error-status.md
- **Improves? Yes, cheap:** one tested function used by the page, `/api/universe`, the MCP server and the scripts. Whether ours disagree today was not checked.

### 8. Provenance contract
- **How it works:** every claim dimension (publisher, URL, original document, four separate times, revision, supersession, two confidences, corroboration, freshness) is `known`, `unknown` with a reason, or `not_applicable` with a reason. Corrected and superseded records point to their replacement. Publisher authority never supplies a confidence score. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/decision-signal-provenance.mdx
- **Improves? Yes, in reduced form:** known/unknown-with-reason, separate observed/published/fetched times, `supersedes`, and the authority-is-not-confidence rule. The full envelope on every row would swell a page whose fabric snapshot is already about 1 MB. Put source details in a table and reference them by id.

### 9. Conflicts and corroboration
- **How it works:** corroboration counts *publisher families*, not feeds. Their measurement found 33.5% of stories the old rule called corroborated came from one publisher. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/solutions/best-practices/corroboration-counts-publisher-families.md
- **Improves? Yes, small.** Ours counts distinct publishers, but a wire story syndicated to two outlets still counts twice. Group owners and wire copy.
- I found no general "source A says X, source B says Y" viewer in World Monitor. It compares outlet framing and coverage breadth. Not finding one in a tree this size is not proof.

### 10. History
- **How it works:** a daily country record holds scores with a formula identity. Series break at missing days and at formula changes, are never interpolated, and are never backfilled. Kept 365 days. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/methodology/country-history.mdx. Longer history goes to a separate database with its own ingest-health record. https://github.com/koala73/worldmonitor/blob/8452e4d/scripts/_seed-history.mjs
- **Improves? Yes:** put a model version on every daily snapshot and break the playoff-odds line when it changes. This belongs in the planned snapshot v2. Our git-committed files already keep history longer than theirs.

### 11. Corrections and trust page
- **How it works:** a dated table of dataset and method corrections with published effect; an automatic 7-day log of story-label changes; a public error-report form where a person reviews every report. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/corrections.mdx and https://github.com/koala73/worldmonitor/blob/8452e4d/public/trust/index.html
- **Improves? Yes** to the corrections log. Skip the form: it stores personal data. A link to GitHub issues is enough.

### 12. Forecast scorecard: also a warning
- **How it works:** it publishes Brier score, calibration, and voided forecasts. On Oct 7, 2026 it withdrew its July figures: some outcomes were recorded without reading the deciding data, some forecasts were counted twice, and some were scored at a later probability than the one published. https://github.com/koala73/worldmonitor/blob/8452e4d/blog-site/src/content/blog/ai-forecast-accuracy-brier-scorecard-worldmonitor.md
- **Improves? Yes, as design rules for F05:** append-only file, one scored forecast per game and horizon fixed in advance, first published probability frozen, void count shown, scorer version stored.

### 13. Monitoring and tests
- **How it works:** a workflow watches another workflow, because one failed four times unnoticed; it keeps one issue open and updates it. https://github.com/koala73/worldmonitor/blob/8452e4d/.github/workflows/pulse-freshness-monitor.yml. Another calls every read-only MCP tool in production and validates the answer against its schema. https://github.com/koala73/worldmonitor/blob/8452e4d/.github/workflows/mcp-tool-canary.yml
- **Improves? Mostly done here** (`refresh-backup.yml`, `source-check.yml`). Worth adding: extend `source-check.js` to counts and content age, and assert *which* source produced the rows whenever there is a fallback.

### 14. The rest

| Pattern | Now | For NFL Universe |
|---|---|---|
| Circuit breaker | Rewritten parts: bounded recovery probe, late results ignored, clears fence work in flight. https://github.com/koala73/worldmonitor/blob/8452e4d/src/utils/circuit-breaker.ts | Already have the core. No change |
| Cache tiers | Fast, slow, on-demand; small "view" copies beside the full data. https://github.com/koala73/worldmonitor/blob/8452e4d/CONCEPTS.md | Tiers no. A smaller embedded view maybe, if page weight becomes a problem |
| URL state | Layer list now derives from the registry because a hand copy had silently dropped 20 layers. https://github.com/koala73/worldmonitor/blob/8452e4d/src/utils/urlState.ts | Ours are checked against an allowlist; whether that list derives from the layer registry was not checked |
| TypeScript | `strict` plus unchecked-index checks, separate configs, import direction enforced by a script. https://github.com/koala73/worldmonitor/blob/8452e4d/tsconfig.json and https://github.com/koala73/worldmonitor/blob/8452e4d/AGENTS.md | No migration. An import-boundary test is cheap and needs no dependency |
| API contracts | Protobuf generates clients and docs. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/architecture-topics/api-contracts-and-bootstrap.mdx | No. `lib/contract.js` is enough |
| Desktop, PWA | Tauri app; open tabs reload only when a compatibility marker changes. https://github.com/koala73/worldmonitor/blob/8452e4d/docs/architecture-topics/reliability-and-health.mdx | Desktop no. The marker idea only if F39 is built |
| MCP | Recently merged tools: seven operations now sit under six existing tools. https://github.com/koala73/worldmonitor/blob/8452e4d/CHANGELOG.md | Supports keeping ours small and read-only |
| Lessons folder | 281 short post-mortems (problem, what failed, prevention). https://github.com/koala73/worldmonitor/tree/8452e4d/docs/solutions | Yes, light: one page per data incident, linked from the corrections log |

---

# Part 2. Competitors and open source

## A. Data-trust exemplars

| # | Project | What it does / stack | Licence | Last commit | Use here | Risk |
|---|---|---|---|---|---|---|
| 1 | [opensanctions/opensanctions](https://github.com/opensanctions/opensanctions) | Aggregates official lists. Python, YAML | Code MIT; data CC BY-NC 4.0 | Dec 31, 2026 | **Best validation model found.** Each source declares minimum *and* maximum counts and how full key fields must be ([example](https://github.com/opensanctions/opensanctions/blob/main/datasets/us/ofac/us_ofac_sdn.yml)). Unknown source values must crash or warn ([rule](https://github.com/opensanctions/opensanctions/blob/main/zavod/docs/best_practices/strict_interpretation.md)). Manual fixes live in a reviewable file ([lookups](https://github.com/opensanctions/opensanctions/blob/main/zavod/docs/best_practices/datapatch_lookups.md)) | Pattern only; whole framework is far too big |
| 2 | [nflverse/nfldata](https://github.com/nflverse/nfldata) **as a revision archive** | The games file we read, committed by a bot every 10 to 20 minutes in the latest commits | **None stated** | Dec 31, 2026 | See section B | No licence; repo could be rewritten or removed |
| 3 | [chadwickbureau/retrosheet](https://github.com/chadwickbureau/retrosheet) | Baseball history | Retrosheet notice, attribution required | Dec 16, 2026 | Keeps an `official` branch untouched and puts fixes on `master`. Each release lists every file's size, SHA-256 and date ([RELEASE.json](https://github.com/chadwickbureau/retrosheet/blob/master/RELEASE.json)) | Pattern only |
| 4 | Retrosheet discrepancy files **[search]** ([format](https://www.retrosheet.org/Discrepancy%20File%20Format.pdf), not opened) | One row per disagreement: id, player, year, team, stat, game, own value, official value, cause code, and whether the official record accepted it | not verified | not verified | **Best model for a disagreement record:** both values kept, cause coded, outcome tracked, either side can be wrong | Details need checking against the PDF |
| 5 | [CSSEGISandData/COVID-19](https://github.com/CSSEGISandData/COVID-19) | Johns Hopkins case data | not found in the root | Mar 10, 2023. **Ended** | Its [Errata.csv](https://github.com/CSSEGISandData/COVID-19/blob/master/csse_covid_19_data/csse_covid_19_time_series/Errata.csv) is the simplest useful corrections format: date, file, place, field, old, new, comment | Pattern only |
| 6 | [mortada/fredapi](https://github.com/mortada/fredapi) (FRED/ALFRED client) | Python, pandas | Apache-2.0 | Jan 28, 2026 | README explains vintages: each value has its own date plus first and last day it was the known value. "What was known when" is exactly what leak-free backtests need | Do not install; copy the idea |
| 7 | [owid/etl](https://github.com/owid/etl) (Our World in Data) | Python, DVC | MIT code | Dec 31, 2026 | Each raw file has producer, citation, licence, publication date, access date and hash beside it. "Chart diff" shows reviewers what a data change does to charts | Pattern only |
| 8 | [simonw/git-history](https://github.com/simonw/git-history) | Turns a file's git history into SQLite item versions. Python | Apache-2.0 | Dec 21, 2025. Slow | Could read our own 109 commits of `data/fabric/latest.json` offline to find past corrections | Dev tool only |
| 9 | [simonw/datasette](https://github.com/simonw/datasette) | Browse and query SQLite in a browser | Apache-2.0 | Dec 22, 2026 | Owner-side explorer for those histories | Not for the public page |
| 10 | [simonw/csv-diff](https://github.com/simonw/csv-diff) | Row-level CSV diff | Apache-2.0 | Sep 5, 2024. **Dormant** | Behaviour reference; write 40 lines of stdlib instead | Unmaintained |
| 11 | [Wikibase](https://github.com/wikimedia/mediawiki-extensions-Wikibase) (Wikidata's software) | PHP | GPL | Dec 31, 2026 | Statements carry rank (preferred, normal, deprecated), qualifiers and references ([data format](https://github.com/wikimedia/mediawiki-extensions-Wikibase/blob/master/docs/topics/json.md)). Keep the losing value marked deprecated instead of deleting it | Reference only |
| 12 | [catalyst-cooperative/pudl](https://github.com/catalyst-cooperative/pudl) | US energy data. Python, dbt | MIT-style | Dec 31, 2026 | Expected row counts per table *and year* are committed, so any change needs a reviewed diff ([file](https://github.com/catalyst-cooperative/pudl/blob/main/dbt/seeds/etl_full_row_counts.csv)). Ideal for finished NFL seasons | Pattern only |
| 13 | [opentimestamps-client](https://github.com/opentimestamps/opentimestamps-client) | Proves a file existed by a date. Python | LGPL-3.0-or-later | Oct 27, 2026 | Optional proof that a forecast file predates kickoff | Full check needs a Bitcoin node; sends hashes outside. A public git push is probably enough. Later, if ever |
| 14 | [forecastbench](https://github.com/forecastingresearch/forecastbench) and [datasets](https://github.com/forecastingresearch/forecastbench-datasets) | Nightly public forecast scoring. Python | Code MIT; data CC BY-SA 4.0 | Dec 31, 2026 | Layout model: forecasts, resolutions and leaderboard are published | Cloud-heavy |

**Bigger data-quality tools: not recommended.** [great_expectations](https://github.com/great-expectations/great_expectations) (Apache-2.0, Dec 15, 2026), [pandera](https://github.com/unionai-oss/pandera) (MIT, Dec 29, 2026), [frictionless-py](https://github.com/frictionlessdata/frictionless-py) (MIT, Nov 24, 2026), [datacontract-cli](https://github.com/datacontract/datacontract-cli) (MIT, Dec 30, 2026), [OpenLineage](https://github.com/OpenLineage/OpenLineage) (Apache-2.0, Dec 30, 2026), [dolt](https://github.com/dolthub/dolt) (Apache-2.0, Dec 31, 2026). All active, and all would break the no-dependency rule for checks that fit in one small file. [soda-core](https://github.com/sodadata/soda-core) is now Elastic License 2.0, not open source. [splitgraph/sgr](https://github.com/splitgraph/sgr) has a Commons Clause and no commit since Oct 2023: **abandoned**.

## B. The nfldata revision archive (tested)
- The repository has **67,453 commits since Aug 5, 2019**, 12,460 of them in 2026. The games file changed in **4,623 commits since Nov 1, 2026** alone. https://github.com/nflverse/nfldata/commits/master/data/games.csv
- I compared the last version of each day, Nov 1 to Dec 31 (61 days, 7,548 rows in the latest file):
  - **Already-final games:** no score changed and no row disappeared. There were 54 field edits: 34 coach names, 14 PFF ids, 4 surfaces, 1 roof, 1 kickoff time.
  - **Example:** on Nov 10, 2026 coaches of weeks 1 to 6 were corrected, e.g. Buffalo from Sean McDermott to Joe Brady. Our games adapter reads each team's coach from this file (newest played game only), so whether the page ever showed the wrong name was not checked. Either way nothing here would have recorded the change.
  - **Unplayed games:** spread changed 534 times, total 584, home moneyline 1,318, home quarterback 139 (day-to-day differences, so real movement is higher).
- **What it enables:** as-known-then lines and quarterbacks with a public timestamp; a first real corrections list; leak-free backtests.
- **Limits:** commit time is when the file changed, not when the book moved. The bookmaker is still undocumented. How far back line detail goes was not tested.
- **Permission:** the repo states no licence. We already use the file with credit; bulk-copying its history is a further step. Derive facts and link to commits rather than republish, and ask the maintainers first.

**Also from nflverse:** its schedule page says to reload play-by-play on **Thursday** after the morning update, because the NFL usually makes stat corrections Monday to Wednesday. https://github.com/nflverse/nflreadr/blob/main/vignettes/articles/nflverse_data_schedule.Rmd (last commit Dec 30, 2026, MIT per its DESCRIPTION file). So label weekly stats provisional until Thursday and compare before and after. The NFL also has a public stat-corrections page **[search]**: https://fantasy.nfl.com/research/statcorrections (contents and terms not verified).

## C. NFL, betting, visual and AI projects

| # | Project | What / stack | Licence | Last commit | Use here | Risk |
|---|---|---|---|---|---|---|
| 15 | [gmalbert/nfl-predictions](https://github.com/gmalbert/nfl-predictions) | NFL forecasts and performance tracking. React, Python, in-browser models | none | Dec 31, 2026 | Honest README: says older claims are not verified out of sample and that the old pipeline leaked future data. Its build rejects snapshots that miss part of the schedule | No licence: reference only |
| 16 | [greerreNFL/nfelodcm](https://github.com/greerreNFL/nfelodcm) | NFL file loader with a config per file. Python | none found | Nov 14, 2026 | Every column must be declared and typed; per-file freshness limit; checks the source commit | Reference only |
| 17 | [greerreNFL/nfelomarket_data](https://github.com/greerreNFL/nfelomarket_data) | NFL lines file, auto-updated | none found | Dec 31, 2026 | Second opinion on lines | No licence; ask first |
| 18 | [souliN02/linedrift](https://github.com/souliN02/linedrift) | Soccer odds tracker on 500 free credits a month, with closing-line report. TypeScript, Postgres | MIT | Jul 5, 2026. Quiet | Closest match to our Odds API budget; closing-line page design | Soccer; young |
| 19 | [georgedouzas/sports-betting](https://github.com/georgedouzas/sports-betting) | Betting model toolkit. Python | MIT | Dec 31, 2026 | Backtest ideas | Dependencies; betting focus |
| 20 | [penaltyblog](https://github.com/martineastwood/penaltyblog) | Soccer models, ratings, implied odds. Python | MIT-style | Dec 18, 2026 | Reference for removing bookmaker margin | Soccer |
| 21 | [coral-lab-asu/SportSQL](https://github.com/coral-lab-asu/SportSQL) | Questions to SQL over sports data ([paper](https://arxiv.org/abs/2508.17157v1), search only) | Apache-2.0 | Feb 9, 2026 | Test design for F12: compare with executed queries, not prose | Soccer; research code |
| 22 | [xakpc-dev-labs/canary](https://github.com/xakpc-dev-labs/canary) | MCP server monitoring. C# | MIT | Nov 4, 2026 | Idea: fixed arguments, assert on the result, read-only tools only | Hosted service; write our own small test |
| 23 | [observablehq/plot](https://github.com/observablehq/plot) | SVG charts | ISC-style | Dec 12, 2026 | Reference for calibration plots | Dependency; hand-written SVG is enough |
| 24 | [nflverse/nflplotR](https://github.com/nflverse/nflplotR) | NFL charts. R | MIT | Dec 28, 2026 | Chart conventions | R; logos are trademarks |
| 25 | [sportsdataverse/sportypy](https://github.com/sportsdataverse/sportypy) | Field drawings to scale. Python | GPL | Dec 25, 2026 | Check field dimensions | GPL: reference only |
| 26 | [openfootball/football.json](https://github.com/openfootball/football.json) | Soccer results in git | CC0 | Dec 22, 2026 | Example of results as plain public-domain files | Different sport |
| 27 | [PySport/kloppy](https://github.com/PySport/kloppy) | One model over many tracking-data vendors. Python | BSD-3 | Dec 19, 2026 | Adapter design reference | Soccer |

**Abandoned or stale, avoid:** [ptplot](https://github.com/AndrewRook/ptplot) (GPL-3.0, Sep 2021), [sportsipy](https://github.com/roclark/sportsipy) (Mar 2022), [primarysources](https://github.com/wikidata/primarysources) (May 2018), [stitchfix/hamilton](https://github.com/stitchfix/hamilton) (Jul 2023 at that address), [fivethirtyeight/data](https://github.com/fivethirtyeight/data) (Feb 2025, frozen).

**Open agent systems:** I found nothing that beats the existing plan. The transferable points are World Monitor's: few tools, read-only, each answer carrying age and source, tested in production.

## D. Commercial products (search summaries only; none opened)

| Product | What the search showed | Lesson |
|---|---|---|
| PFF | Says grades are provisional until they lock after review ([page](https://pff.com/grades)). A 2022 grade was raised from 64.5 to 81 after complaints ([Yardbarker](https://www.yardbarker.com/nfl/articles/amp/pff_changes_grade_on_jets_dt_quinnen_williams_after_backlash/s1_13132_38018760)). No public change log found | A "provisional, then locked" label is good; silent edits are not |
| SumerSports | SumerBrain combines film, play-by-play and scouting ([page](https://sumersports.com/solutions/nfl/sumerbrain/)). Whether it cites sources: not verified | Do not compete on film |
| StatMuse | Says official statistics from 1932 ([about](https://www.statmuse.com/company/about)). Source and correction policy not found | Opening for sourced answers |
| nfelo | EPA tier pages found ([page](https://nfeloapp.com/nfl-power-ratings/nfl-epa-tiers)); its performance page did not surface. Earlier project research records one | Already does accuracy |
| gidstats | Has an [NFL model accuracy page](https://gidstats.com/nfl/accuracy/) with model Brier against market | Per-game accuracy is not unique |
| OddsShopper | "Every call graded in public" [scoreboard](https://www.oddsshopper.com/articles/prediction-markets/model-verdict-scoreboard) | Same |
| Sharp Football | Advanced box scores and injury tracker ([page](https://www.sharpfootballanalysis.com/analysis/nfl-advanced-box-scores/)) | Commodity content |
| A to Z Sports | 10,000 simulations; betting line if posted, else own ratings ([page](https://atozsports.com/nfl-playoff-predictor/)) | Simulator is a commodity |
| DeFiRate | Kalshi, Polymarket and sportsbook NFL odds, with timed snapshots ([example](https://defirate.com/odds/nfl/snapshot/2026-10-25T1051/)) | Market-against-market comparison exists |
| Pro-Football-Reference | [Sources page](https://www.pro-football-reference.com/about/sources.htm) credits contributors by data type | Source credit exists, but per site |
| cfbtrack (college) | [Data status page](https://cfbtrack.com/data-status) warns that stats can change after corrections | Closest football example of status disclosure |

Searched without useful results: rbsdm.com, Playoff Predictors, The Athletic, NYT, FTN, TruMedia. **Not verified**, not "absent".

---

# Part 3. What would set NFL Universe apart

"Not found" means: not in the searches and repositories above. It is not proof that nobody does it.

| Feature | Already done where I looked | Open space | Confidence |
|---|---|---|---|
| Corrections explorer | World Monitor (log), Johns Hopkins (errata file), Retrosheet [search], NFL fantasy stat corrections [search] | A public NFL log of what changed in the data *behind a forecast*, old and new value, and whether the odds moved | Medium-high |
| Source disagreement viewer | Retrosheet [search]; Wikidata ranks. Price comparison at DeFiRate [search]. Our own two-report display (DEC-031) | Injuries, quarterbacks and lines from named sources side by side, later marked with which proved right | Medium |
| Provenance explorer | World Monitor contract; Our World in Data metadata; Pro-Football-Reference credits by category [search] | Click any NFL number: source, observed, published and fetched times, revisions | Medium |
| Per-game forecast record | nfelo, gidstats, OddsShopper, World Monitor's non-sport version | **Not a differentiator** | High |
| Season-level odds record | One search found no in-season public log of *playoff* odds graded later | Score each week's 32 playoff chances at season's end, with model version | Medium-low; one search only |
| "What was known then" replay | FRED vintages; our time machine (DEC-030) replays events | Replay lines, quarterbacks and forecast inputs too | Medium |

**The strongest combined claim:** "Every number shows where it came from, what it used to say, who disagrees, and how our forecast did." Each part exists somewhere; I did not find them together for the NFL.

**Honest limits.** The public site has one injury source plus FantasyPros quarterback status, so disagreements will be few. A first corrections log may be mostly coach names. One season gives only 32 correlated playoff outcomes a week: far too few to claim calibration.

# Recommended order

| # | Change | Why | Size | Success measure |
|---|---|---|---|---|
| 1 | Validate before replacing last-good, with per-source count rules | Reproduced gap | S | Empty, halved and wrong-season fixtures for each source keep the old data and its old time |
| 2 | Content age beside fetch age, one shared function | A frozen source reads "ok" | S-M | A frozen fixture turns stale; page, API and MCP agree |
| 3 | Hold roster moves when a file shrinks sharply | False releases | S | Half-roster fixture produces a named gap and no moves |
| 4 | Append-only corrections file, old value to new value | Upstream corrections leave no record here | M | Nov 10 case is reproduced from history |
| 5 | Locked row counts for finished seasons | Silent history changes | S | Any change fails the build until reviewed |
| 6 | Forecast ledger with the freeze rules in 1.12 | Avoids World Monitor's audit | M | Re-running the scorer gives identical results |
| 7 | Disagreement records in the Retrosheet shape | Differentiator | M | Each one ends resolved or explicitly unresolved |
| 8 | Provenance panel | Needs 1, 2 and 4 first | M | Every headline number opens to a source |

All eight fit the current stack: no new dependency and no subscription cost. The main running risk is false alarms, so start each new rule in report-only mode for two weeks.

# Unresolved questions
1. May the nfldata history be used in bulk? Needs a maintainer's answer.
2. What does the NFL stat-corrections page contain, and do its terms allow use?
3. Exact Retrosheet field list and licence of the discrepancy files.
4. Do any NFL products cite sources per number? Needs a person to open SumerSports, StatMuse, FTN, nfelo and The Athletic.
5. Right count thresholds: compute from our own snapshots before choosing.

**Confidence:** high for World Monitor mechanisms, the reproduced gap, the nfldata test, and licences and dates read from repositories. Medium for recommendation order. Low for all commercial product rows.
