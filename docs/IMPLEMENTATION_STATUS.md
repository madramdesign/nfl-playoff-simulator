# Data work: implementation status (NU-031)

Jan. 1, 2027, branch `data-coverage`. One list for the owner's data brief. "Checked" means run and seen to work here; nothing is published until the owner approves the merge.

## Where the brief's documents live

Existing documents were extended instead of starting competing ones.

| Asked for | Kept in |
|---|---|
| Data source inventory | `NFL_DATA_SOURCE_REGISTRY.md`; machine-readable: `shared/sources.json` |
| Provider comparison | `NFL_DATA_SOURCES.md`, evidence in `research/technical-audit-2026-12/C-providers.md` |
| Statistical coverage | `STATISTICAL_COVERAGE.md` (new, generated) |
| Data architecture | `ARCHITECTURE.md`, `DATA_MODEL.md` |
| Data quality | `DATA_QUALITY_AND_PROVENANCE.md` |
| Data licensing | `DATA_RULES.md` |
| Implementation status | this file (new) |
| Future paid sources | `FUTURE_PAID_DATA_SOURCES.md` (new) |

## Completed

| Work | Where | Checked |
|---|---|---|
| Statistics collector: seasons 1999 to 2026 from nflverse play-by-play, team, player, weekly, snap, FTN charting and participation files | `scripts/stats.py`, `data/stats/` | All 28 seasons collected; `test/stats.test.py` |
| Definitions with kind, source, field or formula, first season | `shared/stat_defs.json` | Every saved column has one |
| Statistics page with ten tables and "Sources and coverage" | `src/universe/25-stats.js` | Desktop, phone, light and dark |
| Older seasons on request | `/api/stats?season=`, `lib/stats.js` | Good and bad seasons |
| Opponent-adjusted efficiency, success, explosive plays, red zone, pace, personnel, pressure, fantasy usage and trend | as above | Formulas tested on plays worked out by hand |
| Comparisons between files, with both values kept | `compare` in `scripts/stats.py` | Differences listed by season |
| Changed past numbers logged with the old and new value | `data/stats/corrections.ndjson` (made at the first change) | Tests only; no real change yet |
| Failures and overdue checks in System health | `05-attention.js`, `14-health.js` | Planted cases |

## In progress

Nothing half-built.

## Needs approval

- Commit, merge and deploy. Adds about 10 MB to the repository (3 MB compressed) and about 200 KB to the page.
- The refresh step in `.github/workflows/data-fetch.yml`. It has not run on GitHub.

## Needs verification

- The first refresh on GitHub, and a real correction of an old number.
- Passes defended: the source counts more than ESPN does (six teams compared, 1 to 8 more each). Which is official was not settled.
- 2026 charting: the last game's plays arrive a few days late. Pressure, coverage and personnel arrive after the season.

## Blocked

| What | By |
|---|---|
| Separation, speed, yards after contact, broken tackles, blocking and coverage by player | No free source that may be published (`STATISTICAL_COVERAGE.md`, last table) |
| Next Gen Stats and Pro Football Reference files inside nflverse | The upstream sites' terms |
| Live play-by-play on the public page | No free licensed source; ESPN stays local only (DEC-006) |

## Future improvements

- Statistics in the assistant (an MCP tool) and in the team and player panels.
- Officials (nflverse, CC BY) for penalty tendencies.
- Test the opponent-adjusted numbers as a forecast input. Needs a backtest with a gain on unseen seasons first.
- Recheck the ratings: nflverse now builds seasons with different versions of its EPA model (`NFL_DATA_SOURCES.md`, section 4).
