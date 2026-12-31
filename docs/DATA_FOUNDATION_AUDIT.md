# Data Foundation Audit (NU-020)

Dec. 31, 2026. What the data layer does today and where it can lose or misstate facts. The design that answers these findings is in [DATA_QUALITY_AND_PROVENANCE.md](DATA_QUALITY_AND_PROVENANCE.md). Wider application findings: [TECHNICAL_AUDIT.md](TECHNICAL_AUDIT.md).

## 1. Verdict

Fetching is reliable; keeping and checking are not. The fabric survives sources that fail outright. It does not notice a source that answers with wrong or empty data, it overwrites most history, and it cannot say what a value was on an earlier date except by reading git.

The three most serious risks:
1. **A bad upstream file would be published as fact.** All 12 damaged snapshots tried passed the publish check.
2. **History is being lost now.** Injury designations and corrections are overwritten daily.
3. **Freshness means "when we asked", not "how old the facts are".** An old file downloaded a minute ago shows as fresh.

## 2. How data moves

```
sources ─► lib/fabric adapters ─► assembly ─► contract check ─► data/fabric/latest.json (overwritten each run)
                                                             └► data/fabric/events/<day>.json (first version of each event kept)
nflverse, nfelo, FantasyPros ─► scripts/build.py (own downloads) ─► D inside public/index.html
D ─► scripts/snapshot.js ─► data/snapshots/<day>.json (first forecast of the day)
```

## 3. Provenance today

| Wanted | Events | Games | Injuries | Lines | Build data (`D`) |
|---|---|---|---|---|---|
| Source | Yes | Yes | Per payload source | Yes | Named in documents only |
| Link or provider id | News yes; injury and game events have no link | Ids | Player id | Game id | No |
| Collected at | `seenAt` | Source's last success | Source's last success | Yes, in line history | A date, no time |
| Published at | `ts` | Kickoff only | `date` empty on every public row | No | No |
| Last verified | No | `checkedAt` on some | No | No | No |
| Collection method, record version | No | No | No | No | No |
| Verification status | No | No | No | No | No |
| Confidence | A number, 0.7 to 0.99 | No | On events only | No | No |
| Evidence (hash or copy of the answer) | No | No | No | No | No |

The registry ([NFL_DATA_SOURCE_REGISTRY.md](NFL_DATA_SOURCE_REGISTRY.md)) holds terms, links and reliability notes, but only as prose. The code cannot use it, so nothing in the payload can say under what terms a value is held.

`confidence` is a rule: the source's tier plus 0.04 per extra publisher. It is written on each event, shown as a percentage, and can be mistaken for a measured probability. It is not one.

## 4. Validation today

`lib/contract.js` checks shape: required fields, types, known teams, scope. It does not check whether values make sense, or how they compare with the previous run.

**Adapters, given damaged input in memory**

| Input | Result |
|---|---|
| One injury row with week 99 | The newest week becomes 99; every real injury disappears |
| Status column renamed | No injured players, no error |
| Unknown team codes throughout | No players, no error |
| File cut to one row | Accepted |
| The same player twice with two statuses, or on two teams | Accepted, not flagged |
| Score of −7 or 999; spread of 300 | Accepted |
| Blank away score in a finished game | Becomes 0 |
| Duplicate game; team against itself; 1 of 272 games | Accepted |

**Publish check (`validatePublicSnapshot`)**: accepted all 12 damaged snapshots: impossible scores, no games, no injuries, 16 games cut to 3, a duplicate game, a team against itself, a 2031 kickoff, week 99, a spread of 300, a source marked ok but last successful in 2020, an event dated 2031, and the free-agent list removed.

**Empty after good.** When a source that had data answers with an empty but valid file, the status is "ok", the count is 0 and the last good copy is overwritten. Carry-forward does not act, because it waits for a failure.

**Real files on Dec. 31 were clean.** Injuries: 5,538 rows, no missing ids, no duplicates. Weekly rosters: 41,895 rows, 17 without an nflverse id, nobody on two teams in one week. Player list: 26,515, no duplicate ids. Games: 272, 240 played. One mismatch between files: Joey Porter Jr. in week 4 is with Pittsburgh in one and Dallas in the other. The app does not notice. So these risks are of future damage, not present damage.

## 5. History today

| Data | Kept | Lost |
|---|---|---|
| Forecasts | First of each day | Later ones that day; eight days in Nov. and Dec. when jobs failed; the inputs, so none can be recomputed |
| News | First version seen | Later edits to a headline |
| Practice status | Latest for the week | Each earlier status that week; upstream overwrites it too |
| Injury designations | An event the first time a player gets a status, if important enough | The same status in a later week: the event id has no week in it. In nflverse, 192 of 746 designations since week 12 (26%) are such repeats |
| Scores and kickoffs | Latest | Corrections. Two kickoff times changed on Nov. 23 (Steelers at Eagles, Jaguars at Giants); only git shows it. The games file's own history shows 54 edits to finished games from Nov. 1 to Dec. 31, 34 of them coach names; nothing here would notice one |
| Lines | A short history per game | Older points as they are trimmed |
| Rosters, depth charts | Latest, and weekly moves | Earlier depth charts |
| Run reports | Last 60 | Older ones |

Good news: git holds 109 versions of the snapshot from Nov. 21. Most lost history since then can be rebuilt. The event record itself is sound: 4,682 events with no duplicate ids; one day's file (Nov. 22) is missing.

The archive built into the page says seven days but held about 3.5 when last present, because of its size limit; today it is missing (TECHNICAL_AUDIT T1).

## 6. Freshness today

- `ok`, `stale`, `down`, `pending` and `disabled` all follow the time of the last successful download, against one limit per source.
- Nothing records the file's own date, although GitHub's file service and most feeds send one.
- `records` is always 1 for the player list and player statistics, so a collapse there would not show.
- The schedule gap (TECHNICAL_AUDIT §5) means public data is often 8 hours old while documents say 3.

## 7. Conflicts today

- **Injuries:** compared only between ESPN and nflverse. ESPN is local-only (DEC-006), so the public site never compares two sources. FantasyPros quarterback status is shown beside the official one but not compared. On Dec. 31 it listed quarterbacks (for example Drake Maye, Questionable) for whom nflverse had no designation yet; that is a timing difference the page should explain.
- **Scores and odds:** one source is chosen by order in the code. The other is dropped or kept without comment.
- **Lines:** in 1,237 stored pregame pairs, the nflverse line and the bookmaker consensus differed by 3 points or more 11 times, and once by 9.2 (49ers and Seahawks, Nov. 28). None was flagged. Corrected Dec. 31, 2026: these are percentage points of win chance, not spread points, and all 11 were timing: the bookmaker line had been read 7 to 10 hours earlier, and in the 10 with a later reading the gap fell under 3 points at that reading. In spread points only one pair was 3 or more apart (49ers and Seahawks, −3 and +1.5).
- **Free agents page:** shows depth chart and player file disagreements. This is the best existing example to copy.

## 8. What is already good

- One place that calls the outside world, with every failure contained.
- `ts` and `seenAt` are kept apart, so a replay cannot use later knowledge.
- Carry-forward keeps the original time, so old data is never dressed as new.
- Local-only data is kept out of public files by code and tests.
- Snapshots are committed, which is why recovery is possible at all.

## 9. Findings, ranked

| # | Finding | Severity | Addressed by |
|---|---|---|---|
| D1 | Publish check accepts impossible and collapsed data | Critical | Validation rules |
| D2 | Empty answers replace good data | Critical | Empty and drop guards |
| D3 | Repeat injury designations and corrections are not recorded | Critical | Observation log |
| D4 | An older build can replace a newer one | Critical | Publish guard |
| D5 | Failed jobs go unreported | Critical | Alerts |
| D6 | Freshness ignores the age of the facts | High | Second clock |
| D7 | Build inputs carry no source, time or hash | High | Run manifest; shared downloads |
| D8 | Conflicts are not recorded or, publicly, detected | High | Conflict records |
| D9 | Confidence reads like a probability | High | Verification classes |
| D10 | Forecast inputs are not kept | High | Input hashes and season archive |
| D11 | The registry cannot be read by code | Medium | Machine-readable registry |
