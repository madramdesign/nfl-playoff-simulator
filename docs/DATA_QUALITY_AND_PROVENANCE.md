# Data Quality and Provenance: proposed design (NU-020)

Dec. 31, 2026. **Proposed, not built, not approved.** It answers the findings in [DATA_FOUNDATION_AUDIT.md](DATA_FOUNDATION_AUDIT.md) and extends the existing fabric. It makes concrete the observation and conflict ideas already sketched in `research/nfl-data-universe/NFL_DATA_ARCHITECTURE.md` §4 and §5; where the two differ, this newer page is the proposal. Order of work: [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md).

## 1. The idea in one paragraph

Every run keeps two new small files: a **manifest** (what was checked, when, with what result) and an **observation file** (only the values that changed, each with its source and times). Neither is ever edited. Everything else, including conflicts, corrections, history and the health page, is worked out from them. Git stays the store. A SQLite index is built from the files when a question needs one, and thrown away afterwards.

```
source ─► adapter ─► checks ─► pass: observations (changes only) + manifest ─► conflicts, corrections, health
                         └──► hold: keep the last good value, mark it, alert
```

## 2. Provenance record
> Built in Phase 2 with a shorter line and other folders than proposed here: DEC-054 says what is recorded and where.

**Manifest**, one per run: `data/runs/<date>/<run>.json`

| Field | Meaning |
|---|---|
| `run`, `job`, `started`, `commit` | Which run, which workflow, which version of the code |
| `sources[].id` | Key of the machine-readable registry |
| `attempted`, `succeeded` | Times; both kept, so an outage is visible |
| `result` | `changed`, `unchanged`, `held`, `failed`, `skipped` |
| `records`, `complete` | Count, and whether the answer covered everything it should |
| `sha256`, `bytes`, `etag`, `upstreamModified` | Evidence of exactly what was received, and how old it was |
| `checks[]` | Checks that failed, with counts and up to five examples |

**Observation**, one line per changed value: `data/obs/<date>/<run>.ndjson`

| Field | Your requirement | Note |
|---|---|---|
| `id` | Record id | Hash of the other fields |
| `entity`, `field`, `value` | | `field` must be on a fixed list; `value: null` means the source stopped saying it |
| `src` | Original source, provider | The registry holds provider, link pattern, terms and collection method |
| `ref` | Link or provider id | Row key or address at the source |
| `seen` | Collected at | Never changes |
| `published` | Published at | Empty when the source does not say. Never guessed |
| `effective` | | When it became true in the world; empty when unknown |
| `run` | Evidence | Leads to the manifest and its hash |
| `schema` | Record version | Version of this format |
| `method` | Collection method | `download`, `api`, `feed`, `manual`, `backfill` |

"Last verified" is not stored on each value. It is the latest complete run that checked the source, read from the manifests. Storing it per value would write every value on every run.

Verification status and confidence are also worked out, not stored, because the rules will change. A published value carries the version of the rules that classed it.

**What may be recorded.** The repository is public, so recording is publishing. Only sources in the public scope are logged. Local-only data (ESPN JSON, each bookmaker's own prices, raw FantasyPros answers) never is. Whether every *Conditions* source allows permanent storage of each value must be settled source by source before its field is switched on; see [DATA_SOURCE_REGISTRY.md](DATA_SOURCE_REGISTRY.md).

## 3. Freshness: two clocks

| Clock | Question | From |
|---|---|---|
| Checked | When did we last ask and get a full answer? | Manifest `succeeded` |
| As of | How old are the facts themselves? | `upstreamModified`, else the newest date inside the file, else "unknown" |

A value is stale when either clock passes its limit. Limits live in one settings file:

| Data | Expected check | Checked limit | As-of limit | Season rule |
|---|---|---|---|---|
| Schedule and results | 3 h | 26 h | 36 h after a game day | Off-season: 7 days |
| Injury report | 3 h | 26 h | 30 h, Wednesday to game day | Not judged on off days |
| Rosters, depth charts | 12 h | 30 h | 7 days; depth charts 3 days | Off-season: 14 days |
| Consensus lines | 11 h | 26 h | 26 h | Only while games are open |
| Weather | 30 min | 12 h | 12 h | Only for outdoor games within 7 days |
| News feeds | 10 min | 12 h | No limit; a quiet feed is not a fault | |
| Forecast page | 3 h | 26 h | Follows its inputs | |

The checked limits are 26 to 30 hours because GitHub's schedule was measured with gaps up to 25.9 hours. Tighter limits would raise false alarms daily until the schedule improves. They are starting values.

States shown: **current**, **delayed** (past the expected check, inside the limit), **stale**, **missing**, **held**, **off** (with the reason).

## 4. Checks before publishing

| Check | Rule | On failure |
|---|---|---|
| Columns | Required columns present, by name | Hold source |
| Ids | Known team; game on the schedule; player id well formed | Set the row aside; hold if over 1% |
| Range | Score 0 to 99 and whole; week 1 to 22; spread within ±30; total 20 to 80; kickoff inside the season | Set the row aside |
| Missing | Required field empty. A blank score is unknown, never 0 | Set the row aside |
| Duplicate | One row per entity, field, source and week | Keep both, open a conflict |
| Logic | A team does not play itself; one team per player per week; a final has both scores; the week is the calendar's, not the largest number in the file | Hold source |
| Collapse | Empty, or under 50% of the median of the last 14 good runs | Hold source |
| Sudden change | Over 20% of one field's values change in a run | Hold source, except at the week change |
| Going backwards | A finished game becomes unfinished; the page is older than the live one; fewer games played | Block publishing |
| Time | Seen, published or event time in the future | Set the row aside |
| Cross-source | Team, score, status or line differs between sources | Open a conflict |

Two more, from the research: the free agents page must hold its "released" list when a roster file shrinks sharply, or a short file will look like mass releases; and row counts for finished seasons are locked, so any change needs a reviewed edit.

**Hold** means: keep showing the last good data with its real age and the word "held", record why in the manifest, and alert. A person can accept a held file by committing an acceptance that names its hash, the reason and the date. No job or agent can do that by itself.

The thresholds are judgements. Before any of them can block publishing, they run in report-only mode against the 109 stored snapshots and for one live week, and every false alarm is reviewed.

## 5. Verification classes

| Class | Given when | Shown as |
|---|---|---|
| Verified | From the authority for that field, or two sources with **different origins** agree; passed all checks; not stale | "Verified: NFL injury report via nflverse" |
| Provider-reported | One credible provider; passed checks | "Reported by …" |
| Unverified | A news claim, or a source below the bar | "Claim, not confirmed" |
| Conflicting | Sources with different origins disagree | Both values |
| Estimated | Computed or modelled by this project | "Estimate" with method |
| Historical | True for a past date, not current | "As of …" |
| Corrected | An earlier value was replaced for the same moment | Old and new values |

Rules:
1. A class is worked out from evidence each time. Nothing can set "verified" by hand or by an AI model.
2. A record rises only when a new observation supports it, and that observation is named.
3. Two copies of one report count once. nflverse's injury file and ESPN's list both start from the club's report, so agreement between them proves careful copying, not truth. Each source in the registry therefore states its **origin**.
4. For news, count publisher families, not outlets: one wire story printed twice is one source.
5. An estimate can never become verified.
6. *Historical* and *corrected* describe time, so they can sit beside another class.

## 6. Conflicts

A conflict opens when two current values from different sources differ by more than the field allows.

| Field | Authority, in order | Differs when | Shown while open |
|---|---|---|---|
| Final score | nflverse schedule; The Odds API scores | Any difference | Authority's value, flagged |
| Kickoff | nflverse schedule; Odds API start time | Over 10 minutes | Both |
| Injury designation | Official report via nflverse; then FantasyPros | Different designation for the same week | Official value, with the other beside it |
| Roster team and status | nflverse weekly roster; player list; depth chart | Different team or status | Authority's value, flagged |
| Point spread | None: both are market views | 3 points or more | Both |
| News claim against a report | Official report, once published | Opposite meaning | Both, labelled claim and report |
| Weather | Open-Meteo; National Weather Service | Over 10 mph wind or 15 °F | Chosen value, flagged |

The limits in this table are starting values, set by judgement except the point spread, which was measured on 1,237 stored pairs (11 differ by 3 points or more). Corrected Dec. 31, 2026: these are percentage points of win chance, not spread points, and all 11 were timing: the bookmaker line had been read 7 to 10 hours earlier, and in the 10 with a later reading the gap fell under 3 points at that reading. In spread points only one pair was 3 or more apart (49ers and Seahawks, −3 and +1.5). So lines read more than three hours apart are shown as "one is older" and only closer ones are conflicts (DEC-055).

Three guards against false conflicts: compare only values that are both current; compare the same week; and allow for timing. A source that publishes sooner is "ahead", not in conflict, until the authority has published for that week. On Dec. 31 FantasyPros listed quarterbacks the official file did not yet have; that is "ahead".

**Record:** `entity, field, opened, values[{src, value, seen, published}], rule, shown, closed, how`. A conflict closes when the sources agree, when the authority publishes, or when a person decides and writes why. Closed conflicts are kept. When no rule applies it stays open; the application never picks quietly.

**Source reliability** is measured, not scored by opinion. For each source and field: runs that succeeded, middle delay behind the authority, conflicts opened, and the share later settled in its favour, always with the count. Below 20 settled conflicts it says "too few to judge". It informs the authority order, which only a person changes.

## 7. History

- **Append-only.** A test fails any commit that edits or deletes a file already in `data/obs/` or `data/runs/`.
- **Corrections.** Same source, same moment, new value: the old line stays and a correction is derived: previous, new, when, source, and reason if the source gave one ("not stated" otherwise). A player going from Questionable on Friday to Out on Saturday is news, not a correction. The field list states which rule each field follows.
- **On a past date.** Two different questions, both answerable: *what did we know on Dec. 1?* (`seen <= Dec. 1`) and *what was true on Dec. 1, as we now know?* (`effective <= Dec. 1`, all observations). Backtests must use the first.
- **Backfill.** Replay the 109 stored snapshots so history starts on Nov. 21. Mark these `backfill`: their times are when a snapshot was taken, not when the source changed.
- **Outside history.** The nfldata repository's own commits show what the games file said on any date, and nflverse keeps dated archives. Both can fill gaps before Nov. 21. Ask the nfldata maintainers first: it states no licence.
- **Fields first:** final scores, kickoffs, head coaches, injury designations and practice status, roster team and status, depth-chart rank, consensus lines, forecast probabilities.
- **Archive.** At season's end, a Parquet copy and list of hashes in a locked GitHub release.
- **Forecast inputs.** Each saved forecast names the manifest and hashes behind it, so it can be traced and, where the files are kept, recomputed.

**Size.** The stored snapshots changed about 3,500 values a day, an upper estimate, or about 160 MB a year of text before git's compression. The repository is 9.4 MB today; GitHub advises staying under 1 GB.

## 8. Confidence, kept apart from accuracy

**Data confidence** is one of three words, with its reasons always shown. No percentage.

| Level | Needs |
|---|---|
| High | Class is verified, current on both clocks, no open conflict |
| Medium | Provider-reported and current; or verified but delayed |
| Low | Unverified, stale, held, or in an open conflict |

Example: *"Medium: one provider (nflverse). Checked 2 h ago. Facts as of yesterday 21:00 UTC. No conflicts."*

**Statistical performance** is a different thing and is shown separately: Brier score, log loss, calibration and hit rate, each with the number of games, the period and a baseline. Example from this season: one forecast a game, 88 games, Brier 0.203 (±0.018), against 0.250 for always saying 50%. That row scores the bookmakers' line, and must say so.

The existing `confidence` number stays in the data for sorting. The page should stop showing it as a percentage, because it was never measured.

## 9. Storage choice

| Option | For | Against | Decision |
|---|---|---|---|
| Files in git + SQLite index | Free, already in use, every change signed by a commit, works offline | One writer at a time; public | **Recommended** |
| DuckDB | Reads the same files directly, very fast | Another package; its file format changes | Test, for offline analysis |
| PostgreSQL | Many writers, constraints, live queries | Host, credentials, backups, migrations; about $6 to $25 a month when it matters | Not now; triggers below |
| TimescaleDB, Redis, warehouses, change-data capture, queues | Solve volume and many-service problems | The project has neither | Reject |

500,000 made-up observations loaded and indexed in 1.0 s here, and the state on a given date took 0.12 s.

**Move to PostgreSQL when any one is true:** something other than the scheduled jobs must save shared data (accounts, saved picks, live game history); values must be saved within 5 minutes; building the index takes over 60 s two weeks running; or visitors need free-form historical queries. The first is the likeliest. The observation format carries over unchanged as one table.

## 10. Data Health page

It extends the existing System Health panel and the `/api/health` answer; it is not a second dashboard.

| Block | Shows |
|---|---|
| Overall | One line: "3 things need attention", worst first. No blended score |
| Sources | State, last success, last attempt, facts as of, records against normal, failures in 7 days |
| Jobs | Last run of each workflow, expected next, days without a saved forecast |
| Held data | What, why, since when, which version is showing |
| Conflicts | Open ones with both values; recently closed with the reason |
| Corrections | Last 30 days |
| Checks | Failures by rule; rows set aside |
| Gaps | Missing days, teams or games |
| Trend | 30 days of successes, delays and open conflicts |

It must work on the static page from the last saved report, with its own age shown, and say "unknown" where nothing is measured.

## 11. How we will know it works

| Measure | Today | Target |
|---|---|---|
| Damaged snapshots stopped by the publish check | 0 of 12 | 12 of 12, with no false hold in a live week |
| Published values that trace to a source, a time and a hash | None fully | 100% of the first field list |
| Repeat injury designations recorded | 0 of 192 | All |
| Corrections recorded | 0 of 2 known (Jan. 1, 2027: both found, as "unclear"; DEC-056) | All |
| Line differences of 3 points or more flagged | 0 of 11 | All, and called a conflict only when read within three hours of each other (none of the 11 was) |
| State rebuilt from the log equals the snapshot | Not possible | 14 days running |
| A failed or missing job raises an alert | No | Within the set limit, proven by a drill |

## 12. Season statistics: what is checked (built, DEC-065)

- **Each source** is saved with its address, download time, file date, SHA-256 and row count.
- **Before saving**: required columns exist, 32 teams (31 before 2002), no player twice, no fewer games than before, no column that lost most of its values, team averages in range. Otherwise the last good file stays and System health says so.
- **Between files**: points and games against the schedule file; games and sacks against the team file; passing yards, rushing yards and passing touchdowns of all players against the team totals. Differences are shown with both values.
- **Counted, not hidden**: repeated plays, broken rows, rows without a player, snap rows without an id, impossible charting values.
- **Coverage** (`data/stats/coverage.json`) is counted from the saved files; a test counts it again.
