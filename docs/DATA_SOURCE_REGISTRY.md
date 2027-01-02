# Data source registry: guide and provenance classes (NU-020)

Dec. 31, 2026.

**The registry itself is [NFL_DATA_SOURCE_REGISTRY.md](NFL_DATA_SOURCE_REGISTRY.md).** It holds each source's address, terms, limits, cost and verdict, and stays the only place where a source is approved. This page does not repeat it. It adds what the data foundation needs and the registry lacks: where each source's facts really come from, what it leads on, and whether its values may be stored for good.

Provider comparison and prices: [NFL_DATA_SOURCES.md](NFL_DATA_SOURCES.md).

## 1. Sources in use, by origin

Two sources count as independent only if their **origin** differs.

| Source id | Origin | Class of fact | Leads on | May be stored in the public log? (proposed) |
|---|---|---|---|---|
| `nflverse-games` | NFL results; lines of unknown origin | Reported result; market line | Schedule, kickoff, final score | Yes for results. Lines: yes, labelled "origin not stated" |
| `nflverse-injuries` | Clubs' report through the NFL | Official designation, second-hand | Injury and practice status | Yes, with "NFL via nflverse" |
| `nflverse-rosters`, `nflverse-players` | NFL | Official status, second-hand | Team, position, status | Yes for name, team, position, status. Not other companies' ids |
| `nflverse-depth` | ESPN since Aug. 2025 | One outlet's view | Nothing alone | Yes, every rank, credited (owner, Dec. 31) |
| `nflverse-player-stats` | NFL play-by-play, computed | Statistic | Season totals | Yes |
| nfelo quarterback values | One analyst's model | Estimate | Quarterback adjustment | **Your decision**: that repository has no licence |
| `odds-api` | Bookmakers | Market price | Consensus line | Consensus yes; each book's price local only (DEC-019) |
| FantasyPros | Its analysts and model | Opinion and estimate | Nothing; second opinion | Only the small derived files already committed |
| `open-meteo`, `nws`, `nws-alerts` | Weather services | Forecast | Weather | Yes, with credit and issue time |
| `rss-yahoo`, `rss-espn`, `rss-fox` | Journalists | Claim | Nothing; claims only | Title, link and time, as today |
| `curated-news` | Written here, linked | Claim | Nothing | Yes |
| `sleeper-trending` | Sleeper users | Activity count | Trends only | No: live site only until its Dec. 22 terms are read (owner, Dec. 31) |
| `youtube-official`, `youtube-reel`, `podcasts-nfl` | NFL, clubs | Link to media | Nothing | Not needed in the log |
| `espn-*` JSON | ESPN | Mixed | Live view on your computer | **Never** (DEC-006) |

## 2. Fields the machine-readable registry should have

`id, provider, origin, tier, scope, class, leads[], termsUrl, termsChecked, storage (yes, derived, no), attribution, method, link pattern, expected check, checked limit, as-of limit, budget, fallback, contact note`

**Built Dec. 31** in a simpler form ([DATA_RULES.md](DATA_RULES.md) §5); old terms do not fail the test, because a test that fails by date would stop every rebuild. The first design: one file, `shared/sources.json`, read by the fabric, the build, the checks and the health page. A test fails when the code uses a source that is not in it, or when `termsChecked` is over 180 days old.

## 3. Rows in the registry that are now out of date

Measured or read on Dec. 31 (evidence: [C-providers.md](research/technical-audit-2026-12/C-providers.md)). A dated note has been added to the registry. The verdicts there are unchanged until you decide.

| Row | Says | Now |
|---|---|---|
| nflverse `officials` | No for 2026 | Rebuilt: 2001 on, 2026 weeks 1 to 16 complete. In use since Jan. 2, 2027 (DEC-085), and the row is corrected |
| Transactions | No free source | New nflverse `transactions` release, 1990 to Dec. 30, 2026 |
| `contracts` | File stale since 2022 | Current again; the rights problem remains |
| `snap_counts` | Pro Football Reference only | A second file built from NFL game books |
| `pbp` | Models 6.0.0.9001 | 7.0.0; do not mix with older figures |
| Sleeper | Terms of Nov. 17 | Updated again Dec. 22, seen in a search extract only |
| SportsGameOdds | $99 and $299 | Those are yearly-billing rates; $149 and $499 by the month (search extract) |
| Kalshi, Polymarket US | Terms unread | Do not allow display without a licence (search extract) |
