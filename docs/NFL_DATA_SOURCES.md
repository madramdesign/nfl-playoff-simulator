# NFL data providers compared (NU-020)

Dec. 31, 2026. Updates the 369-source study of Nov. 25 ([research/nfl-data-universe/](research/nfl-data-universe/NFL_API_UNIVERSE.md)). Full evidence and links: [C-providers.md](research/technical-audit-2026-12/C-providers.md). Approval of sources: [NFL_DATA_SOURCE_REGISTRY.md](NFL_DATA_SOURCE_REGISTRY.md).

**How sure is this?** nflverse findings were measured from its files today. Commercial prices and terms were seen only in search extracts of the providers' own pages, or in the Nov. 25 study, because this session cannot open those sites. **No price or term below was confirmed on a live page today.** Open the page before paying or relying on it. This is a reading of terms, not legal advice.

## 1. Conclusions

1. **nflverse stays the main source.** It is free, wide and clean. It is also one supplier, and its files are overwritten in place.
2. **Record injuries at least daily, starting soon.** Each player has one practice status a week, and the file replaces it: 79 to 121 of about 250 to 300 rows changed after Thursday in the weeks measured. The 2025 and 2026 files no longer say when a row changed. Our own dated copies are the only record of what was known when.
3. **Two new free datasets are worth adding:** transactions and officials.
4. **If you pay for one thing, make it The Odds API at $30 a month.** It gives live scores (already built, F57) and past lines.
5. **Avoid the cheap resellers.** None names or clears its source.
6. **A licensed official feed is not worth it** for a free, non-commercial site.

## 2. Providers

| Provider | Covers | Speed, history | Price | Terms for this site | Verdict |
|---|---|---|---|---|---|
| **nflverse** | Schedule, results, play-by-play, statistics, injuries, rosters, players | Twice a day; 1999 on for most | Free | CC-BY label; the NFL's own rights are not cleared by it | **Main source** |
| nflverse transactions | Signings, releases, trades | Twice a day; 1990 on | Free | As injuries | **Add.** Omits some moves, so it cannot rebuild a roster for a date |
| nflverse officials | Crews by game | Daily; 2001 on | Free | From NFL game reports | **Add**, as description |
| FTN charting, through nflverse | Motion, play action, box count, blitzers | Weekly; 2022 on | Free | CC-BY-SA: credit, and share adapted tables alike | **Add** in its own section |
| Next Gen Stats, Pro Football Reference, OverTheCap, through nflverse | Tracking summaries, advanced stats, contracts | Daily | Free | Taken from sites whose terms bar it | Local study only |
| Open-Meteo | Weather | Hourly | Free, non-commercial | Credit and link. Limits are per address, and Render's is shared; that fits the failures seen | Keep; cache more |
| National Weather Service | US weather, alerts | Hourly | Free | Open | Keep as backup |
| **The Odds API** | Lines from many bookmakers; scores | About 1 minute; lines from June 2020 | Free 500 credits; $30, $59, $119, $249 | Display and storage allowed; no reselling as data | **Best first payment** |
| SportsGameOdds | Lines | History on the higher plan | $149 or $499 a month | Display allowed | Backup only |
| OddsPapi | Lines, some history from Jan. 2026 | Not verified | Free 250 calls | Terms unread | Read terms first |
| Kalshi, Polymarket | Prediction prices | Live | Free to members | Display needs a licence | **Avoid**; link instead |
| Sleeper | Trending players | Live | Free | Terms changed Dec. 22; unread | **Your decision** |
| ESPN JSON | Nearly everything, live | Seconds | Free | Automated use barred | Your computer only (DEC-006) |
| FantasyPros | Projections, quarterback status | Daily | Your present plan | Personal, non-commercial | Keep as second opinion |
| SportsDataIO | Broad, live | Live | By quote; personal plan $99 to $149 | Personal plan excludes public sites; trial data is scrambled | Only with funding |
| Sportradar | Broad, about 3 s in play | Live | By quote | By contract | Only with funding |
| MySportsFeeds | Scores, statistics | Not verified | From $39 a month | Not verified | Ask only if a second source is needed |
| BALLDONTLIE, Highlightly | Scores, statistics | Claimed live | $8 to $40 a month | Own terms allow display; source not cleared | Not as a source of record |
| API-Sports, Tank01 | Scores, statistics | Claimed live | $10 to $35 a month | No right to use in apps, or source unnamed | **Avoid** |
| PFF, DVOA, Sports Reference | Grades, ratings, history | | Subscriptions or quote | Public or AI use barred, or by licence | **No.** Compute our own |

Ease of adding: the nflverse files, small; Odds API scores, already built; any contract feed, large.

## 3. How good are the free files?

- No duplicate ids in the current injuries, players or play-by-play files; weekly rosters lack 17 of 41,895 ids.
- Passing, rushing and target totals for players add up to the team totals in all 480 team-games. Receiving air yards do not in 328 of 480; the cause is not known, so use one file for that figure.
- Position labels differ between the statistics and roster files in 7,181 of 16,610 rows. They use different levels of detail. Never treat that as a conflict.
- These files share one origin, so agreement shows careful copying, not independent proof.

**Corrections.** A typical week changes 0 to 5 figures, mostly tackles and assists in the week before. Between Dec. 24 and 31 about 200 changed across weeks 1 to 15. No final score or yardage changed in the weeks checked. nflverse advises waiting for its Thursday morning update; treat a game's statistics as provisional until then.

**Recovery.** nflverse keeps dated archives, mostly weekly in season but with gaps. They can fill holes in our history. They need an R file reader, so use them offline.

## 4. A risk to our own model

nflverse released new play models (nflfastR 7.0.0) this season and warns not to mix their figures with older ones. Our results-based ratings use its passing and rushing EPA (`scripts/build.py`, `rate2`). If the constants were fitted on older figures, the ratings may be slightly off. Tested Jan. 1, 2027: the score on the rebuilt files is the same (0.6384 against 0.6383), and the EPA part adds nothing measurable (DEC-068).

## 5. Which source leads, and the backup

| Data | Leads | Backup | Without either |
|---|---|---|---|
| Schedule, scores | nflverse `schedules` release | nfldata copy; Odds API scores | Last good, with its age |
| Injuries | nflverse | FantasyPros, quarterbacks only | "No current report" |
| Rosters | nflverse weekly rosters | Player list | Last good |
| Lines | The Odds API consensus | nflverse line | No market view |
| Weather | Open-Meteo | National Weather Service | "No forecast" |
| Transactions | nflverse, once added | Roster changes week to week | Headlines as claims |

The backups for schedule, injuries and rosters are weak, because nearly all roads lead to nflverse. That is the largest supplier risk, and no free source removes it.

## 6. Analytics the free files support

| Metric | From | First season | Note |
|---|---|---|---|
| EPA, success rate, win probability | Play-by-play | 2001 | Record the model version. Win probability that uses the spread must not be tested against the market |
| Opponent-adjusted efficiency | Computed here | 2001 | Do not call it DVOA |
| Red zone, third and fourth down | Play-by-play | 1999 | Count drives for the red zone |
| Target share, air yards | Player statistics | 2009, 2006 | One file for air yards |
| Snap counts | New game-book file | 2012 | Name may change in the off-season |
| Motion, play action, blitz, box | FTN charting | 2022 | Share-alike licence |
| Personnel, coverage | Participation | 2016 | Only after the season ends |
| Pass rate over expected, coaching habits | Play-by-play | 2001 | Head coach only |
| Line movement, closing-line value | Our own copies | Nov. 2026 | Earlier needs the $30 plan. nflverse's line is not documented as a closing line |
| Player tracking, DVOA, PFF grades | | | Not legally available free |

## 7. Used since Jan. 1, 2027 (NU-031)

The free files in section 6 are now read (DEC-065), except win probability and line movement. What each season really holds is counted in `STATISTICAL_COVERAGE.md`. Sample check on Jan. 1 against ESPN's season totals for six teams: 78 of 84 numbers match. The six that do not are all passes defended, where nflverse has 1 to 8 more a team. ESPN's answers were only read for the comparison, not saved.
