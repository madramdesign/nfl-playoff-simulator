# Technology research: NFL Universe (NU-020)

Dec. 31, 2026. **Verdicts are proposals; nothing has been installed.** This page holds project findings only. The general rules used to judge tools are kept apart, in [research/TECHNOLOGY_EVALUATION_RULES.md](research/TECHNOLOGY_EVALUATION_RULES.md).

Every candidate's version, date, licence, price, size, security note and source link is in the evidence files:
- [A: storage, pipelines, quality, monitoring, back end, hosting](research/technical-audit-2026-12/A-data-tech.md)
- [B: front end, AI, statistics, MCP, plugins](research/technical-audit-2026-12/B-frontend-ai.md)
- [D: World Monitor, competitors, open-source projects](research/technical-audit-2026-12/D-worldmonitor-competitors.md)

Prices marked **[S]** were seen only in search extracts because the vendor's site is blocked from this session. Open the vendor's page before paying.

## 1. In use today, and kept

| Technology | Verdict | Why |
|---|---|---|
| Plain JavaScript page, no framework | Keep | 374 KB compressed. No measured problem needs a framework |
| Node `http` server | Keep | About a dozen routes |
| Python standard library build | Keep | Works; includes SQLite |
| JSON files in git | Keep, extend | See DATA_QUALITY_AND_PROVENANCE §9 |
| GitHub Actions | Keep, add alerts | Free for public repositories; late, so nothing urgent may depend on it |
| Render free plan | Keep once the memory fix is in | 512 MB, no lasting disk |
| Polling | Keep | Sources are themselves polled, so push would gain seconds at most |
| Hand-written SVG charts and map | Keep | 32 teams, tens to hundreds of points |
| Own MCP server | Keep, update | Two protocol versions behind |

## 2. Recommended

| | SQLite index | Run manifests and observation files | Healthchecks.io | `tsc` type checks | Playwright smoke test |
|---|---|---|---|---|---|
| Purpose | Query files with SQL | Record what was seen and checked | Notice jobs that did not run | Find type errors in plain JavaScript | Load the page in a real browser |
| Problem solved | No questions across dates | Lost history, no evidence | 18 failed rebuilds, no alert | Mistakes at subsystem edges | No browser test exists |
| Improvement | Past-date queries, conflicts | Traceable values | Alert within hours | 19 findings to sort in the server code on the first run | Catches a blank page before publishing |
| Fit | Built into Python and Node | Plain files | One request per job | Development only | Development only |
| Difficulty | Small | Medium | Small | Small for the server, medium for the page | Medium |
| Performance | 500,000 rows in 1.0 s | About 160 MB a year at most | None | 0.3 s | A minute or so per run (estimate) |
| Security | No network access | Public data only | Send a bare ping; address is a secret | New development package; pin it | New development package; pin it |
| Licence | Public domain | Own code | Hosted; server is BSD-3 | Apache-2.0 | Apache-2.0 |
| Price | Free | Free | Free for 20 jobs [S] | Free | Free |
| Verdict | **Adopt** | **Adopt** | **Adopt**; needs your account | **Adopt** | **Adopt** |

GitHub issues can serve as the alert for jobs that *fail*. Only an outside service can report a job that never *started*. If you do not want an account, a second workflow that checks the first is a weaker substitute, because GitHub may delay both.

Also adopt, small: current versions of the workflow actions, locked or pinned to exact commits; one supported Node version (24) everywhere, before Node 22 support ends on Apr. 30, 2027; a pinned list of research packages (four offline scripts already need numpy, with no version written down); GitHub Releases for the season archive.

## 3. Worth a trial, with an end condition

| Technology | Try it for | Adopt if | Licence, price |
|---|---|---|---|
| DuckDB 2.0 | Offline questions across nflverse files | It answers an audit question SQLite cannot in reasonable time | MIT, free |
| Parquet | Season archive | A restored copy matches its hashes | Open format, free |
| JSON Schema with Ajv, in tests | One shared description of the observation format | It catches an error the contract file misses | MIT, free |
| scikit-learn, statsmodels | Simple models with error bars | A factor beats the baseline out of sample, with an interval that excludes zero | BSD-3, free |
| PyMC | Team strength with uncertainty | Better calibration over several held-out seasons | Apache-2.0, free |
| D3 modules (scale, shape, array) | A specific chart that needs them | The chart cannot be drawn simply without them | ISC, free |
| `content-visibility` CSS | Long lists on phones | A measured speed gain | Browser feature |
| Service worker | Opening the page offline | Never shows an old page as current | Browser feature |

## 4. Rejected, and what would reopen each

| Technology | Reason | Reopen when |
|---|---|---|
| PostgreSQL (Neon, Supabase, Render) | One writer, megabytes of data. Render's free database expires in 30 days [S]; Supabase's free one pauses after a week idle | Any trigger in DATA_QUALITY_AND_PROVENANCE §9. Start with Neon |
| TimescaleDB | About 3,500 changes a day is not high volume | PostgreSQL is in use and slow on time ranges |
| Redis, Valkey | One server process; memory does the job | Several server processes. Choose Valkey: BSD licence |
| DuckLake, Delta, Iceberg, warehouses | Built for many writers and very large data | Not foreseen |
| Dolt | Closest rival: versions data like git. Still needs our source and time fields, plus a second host | Git's one-writer limit bites but SQL history is still wanted |
| Turso, libSQL | Product direction changing | It settles, and a hosted SQLite is needed |
| better-sqlite3 | Node and Python already include SQLite | Built-in version proves unreliable |
| BullMQ, pg-boss | No queue of work; the first needs Redis, the second PostgreSQL | Many paid feeds. pg-boss first |
| Debezium (change-data capture) | Watches databases, and the sources are web files | A database others need to follow |
| Dagster, Prefect, Airflow, dlt | A running service or a rewrite to replace five schedules | Dozens of dependent jobs |
| dbt, SQLMesh | No warehouse | A warehouse |
| Great Expectations, Pandera, Soda | Heavy, or no longer open source (Soda), for checks that are a few lines each | Table-based Python pipelines |
| OpenLineage, Marquez | One pipeline; Marquez has no release since Oct. 2024. Its terms (run, job, dataset) are worth borrowing | Several pipelines |
| OpenTelemetry, Sentry, Better Stack | One small server | Errors on the page go unnoticed |
| Fastify, NestJS, Hono, FastAPI | No problem to solve; FastAPI adds a second server language | More than about 25 routes. Hono first |
| React, Recharts, TanStack, shadcn | Need or assume a framework, or repeat code that works | The interface is rebuilt for another reason |
| ECharts, Observable Plot, uPlot | ECharts alone is larger than the page | Thousands of points in one chart |
| MapLibre, deck.gl, WebGL, WebGPU | 32 fixed points on a map | Player-tracking data under licence |
| WebSockets, server-sent events | Nothing upstream pushes | A paid push feed |
| Web push | Needs stored subscriptions and an always-on server | You want phone alerts (F10) and accept the storage |
| LangGraph, LlamaIndex, Claude Agent SDK | No model in use; the last brings file and shell tools near untrusted text | See AI_AGENTS_AND_PLUGINS |
| pgvector, sqlite-vec, Chroma, Qdrant and other vector stores | A few thousand short headlines; plain text search is enough | A labelled test shows text search failing |
| LightGBM, XGBoost, CatBoost for game winners | 272 games a season | Play-level models; LightGBM first |
| Prophet, Darts, statsforecast | Win chances are not a seasonal series | Not foreseen |
| MLflow | Git and `model_report.json` already record runs | Many models or people |

## 5. How much a better model can prove

On 5,519 past games with prices, a forecast must improve the Brier score by about 0.003 to stand out in one season. Differences between our current modes are about that size (0.2238 against 0.2256). So models must be tested over many seasons, forward in time, on the same games. More data and honest testing will help more than a more complex method. This is a rough simulation, not a proof.

## 6. World Monitor

Read again on Dec. 31 at commit [`8452e4d`](https://github.com/koala73/worldmonitor/commit/8452e4d212676730bfd9ad12be8e340c15ee1c1a) (version 2.11.12; 1,695 commits since our November study). It is active. Earlier analysis: [WORLDMONITOR_ARCHITECTURE_ANALYSIS.md](WORLDMONITOR_ARCHITECTURE_ANALYSIS.md).

**Licence.** AGPL-3.0-only, unchanged; only its command-line tool and three client libraries are MIT. A commercial licence is sold. Copying its code would bring the AGPL's duty to publish this application's source to anyone who uses it over a network. DEC-002 stands: read for ideas, write our own code, copy nothing. Its trademark policy also covers its visual identity, so "inspired by" must not become a look-alike. Third-party notices exist for its desktop build; a full inventory was not made and is not needed unless code is reused.

**Ideas worth taking, written from scratch:**

| Idea | Would it improve this project? |
|---|---|
| Publish only if valid; a refused file keeps the old data *and its old time* | **Yes, first.** Closes D2 |
| A partial file must not replace a fuller one | **Yes.** Football gives firm counts: 32 teams, known games |
| Two clocks: when fetched, and how old the content is | **Yes.** Closes D6 |
| Hold the *change* feed when a list shrinks sharply | **Yes.** A short roster file would now look like mass releases on the free agents page |
| One freshness rule used by the page, server and MCP | **Yes**, cheap |
| "Unknown" always carries a reason | **Yes** |
| Count publisher families, not feeds, as confirmation | **Yes.** A wire story in two outlets counts twice today |
| Break a trend line where the model version changes | **Yes** |
| Public corrections log | **Yes** |
| Full provenance envelope on every row | In reduced form; the full one would swell the page |
| 7,848-line health service, desktop app, code-generated API contracts, WebGL | **No** |

**A warning from it:** on Oct. 7, 2026 it withdrew its published forecast scores, because some forecasts were counted twice or scored at a later probability than the one shown. Our forecast record should freeze the first published figure, fix the scoring rule in advance, and show how many were dropped.

## 7. Open-source football projects

Links, stacks, licences, last commits and risks for 27 projects are in evidence file D. Star counts were not checked. The useful ones:

| Project | Licence, activity | Use here | Limit |
|---|---|---|---|
| [nflverse/nfldata](https://github.com/nflverse/nfldata) history | No licence stated; very active | **A free record of what the games file said on any date since 2019.** From Nov. 1 to Dec. 31 it shows 54 edits to finished games, 34 of them coach names (on Nov. 10 Buffalo's went from Sean McDermott to Joe Brady for weeks 1 to 6). Nothing in this project would notice such an edit | Ask the maintainers before bulk use; link to commits rather than republish |
| [opensanctions](https://github.com/opensanctions/opensanctions) | MIT code; active | Least and most rows expected per source; unknown values must fail | Pattern only |
| [retrosheet](https://github.com/chadwickbureau/retrosheet) | Attribution notice; active | Keeps official data untouched and corrections beside it, with hashes | Pattern only |
| [PUDL](https://github.com/catalyst-cooperative/pudl) | MIT-style; active | Locked row counts for finished periods | Pattern only |
| [fredapi](https://github.com/mortada/fredapi) | Apache-2.0; active | "What was known when" explained well | Pattern only |
| [git-history](https://github.com/simonw/git-history) | Apache-2.0; slow, last commit Dec. 2025 | Reading our own snapshot history offline | One-time tool |
| [linedrift](https://github.com/souliN02/linedrift) | MIT; quiet since July 2026 | Closing-line page design on a 500-credit budget | Soccer; young |
| [nfl-predictions](https://github.com/gmalbert/nfl-predictions) | No licence; active | Refuses a snapshot missing part of the schedule | Reference only: no licence |

**Avoid, abandoned or frozen:** ptplot (2021), sportsipy (2022), splitgraph (2023), stitchfix/hamilton at that address (2023), fivethirtyeight/data (frozen), csv-diff (dormant since 2024), Marquez (no release since Oct. 2024).
