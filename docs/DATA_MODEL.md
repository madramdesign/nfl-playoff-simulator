# Data model and contracts

The machine check for everything below is `lib/contract.js` (`validateUniverse`). If this page and that file disagree, the file wins and this page is the bug.

## Entities

| Entity | Canonical key | Where it lives | Provider ids mapped |
|---|---|---|---|
| Team | `a`, the page abbreviation (`LAR`, `WAS`, `JAX`) | `shared/teams.json` | nflverse `nv` (`LA`), ESPN `espnId` and `espnAbbr` (`WSH`), FantasyPros `fp` (`JAC`), Sleeper `sleeper` |
| Stadium | team's `stadium` block; neutral sites in `neutralSites` | `shared/teams.json` | ESPN venue name |
| Game | ESPN event id (`id`); nflverse `game_id` (`gid`, e.g. `2026_12_NYG_IND`) when matched | `/api/universe` `games[]`, `D.games` | matched on week, away and home |
| Player | ESPN athlete id plus display name | inside events and injuries | Sleeper and nflverse ids: not mapped yet |
| Event | `id`, a stable hash of type and identifying fields | `/api/universe` `events[]`, `data/fabric/events/` | |

Team index `i` in `shared/teams.json` equals the team's index in `D.teams`, so the engine's arrays and the entity file line up. `scripts/build.py` is the source of that order; the generator for the entity file checks it.

## The page's two data inputs

1. **`D`**, built by `scripts/build.py`: schedule, results, lines, ratings, history, news, report (see `DATA_SOURCES.md`). Since this pass it also carries `D.fabric`, the last fabric snapshot (`data/fabric/latest.json`), so the static page has injuries, transactions and headlines as of the build.
2. **`GET /api/universe`**, served by `server.js` when it runs: the same shape as `D.fabric`, live. The page polls it and falls back to `D.fabric` when it is missing. A static copy of the page has no server, so it shows the snapshot with its age.

3. **`D.eventArchive`** (time machine, stream S-C), built by `scripts/event-archive.js` and embedded by `scripts/build.py`: the last 7 days of `data/fabric/events/*.json`, public sources only, at most 200,000 bytes (the oldest first-seen day is dropped first when it does not fit). Shape: `{v: 1, days, maxBytes, files: [YYYY-MM-DD], from, to, events: [...]}`, events ordered by `seenAt`; `from` and `to` are the earliest and latest `seenAt`. An entry is either an event with empty fields left out, or `{id, seenAt}` alone when the event is identical to the one with that id in `D.fabric` (the page reads the body from there). `validateEventArchive` checks it at build; a failing archive is not embedded. It is not part of the `/api/universe` contract.

## Replay (`?asOf=`)

`asOf` is page state: a UTC minute such as `2026-11-22T18:00Z`, or absent for now. Anything malformed or in the future is dropped. Rules (`src/universe/18-history.js`, tested in `test/universe.test.js`):
- At `asOf = T` an item is shown only if `seenAt <= T`. Its `ts` is never enough. Time ranges count back from `T`.
- History is the archive, the embedded snapshot and the current payload merged by event id; the record with the earliest `seenAt` wins whole, so a headline or source count revised later does not leak back.
- Items with no first-seen time (the page's dated-only curated news) are left out and counted in the banner.
- Only the feed, the ticker and the map's news, transaction and breaking badges are replayed. Scores, lines, injuries, the simulation and everything else stay current, because no dated copies of them exist; the banner says so.

## `/api/universe` (version 1)

```
{
  v: 1,
  generatedAt: ISO,                 when this payload was assembled
  season, week, seasonType,
  sources: { <sourceId>: Source },  every adapter, healthy or not
  games:   [Game],                  this week's games from the scoreboard
  events:  [Event],                 the unified intelligence feed, newest first
  injuries: { <team>: TeamInjuries },
  transactions: [ {date, team, text, kind, source} ]   // ESPN on the local server; else nflverse's by day (DEC-074), which adds {id, dateOnly, from, list, name, pos, gsisId, waivedOn?, cleared?, same?, latest? /* where he now is: his newest row that says so, not undone by the rosters */}
}
```

**Source**: `{id, label, tier 1-4, scope public|local, status ok|stale|down|disabled|pending, breaker closed|open|half-open, lastOk ISO|null, lastError, ageSec, latencyMs, fails, records, maxStaleSec}`, and since DEC-055 `kind`, `by`, `leads[]`, `everySec` (from `shared/sources.json`), `facts {at ISO|null, from, state ok|old|unknown|none, why, leftSec?}` (how old the facts are), `checks[{rule, level hold|aside|note, detail}]` and `problem` (the first failed check that would hold the file). Status is `stale` when the last good answer is older than the source's `maxStaleSec`, `down` when it has never answered or the breaker is open with no usable cache. `scope` follows DEC-006: `local` sources (ESPN's JSON) are served only by the local server and never committed or published.

**Game**: `{id, gid, week, kickoff, away, home, state pre|in|post, period, clock, awayScore, homeScore, situation, venue {name, city, indoor, neutral}, broadcast, odds, weather, winProb, source}`. `source` is the id of the source the game's state came from (nflverse schedule publicly; ESPN scoreboard locally, which overrides it).
- `odds`: `{source, provider, spread {open, current}, total {open, current}, homeML {open, current}, awayML {open, current}, homeProb {open, current}}`. `spread` is from the home team's side (negative: home favored). `homeProb` is the moneyline with the bookmaker margin removed. Any value may be null; nflverse gives one current line and no open.
- `weather`: `{source, tempF, windMph, gustMph, precipProb, precipIn, snowIn, summary, flags[]}` at the kickoff hour; `source` is a source id. `savedAt` (server only, refused in the public snapshot): the forecast was taken from the last data fetch, and this is when Open-Meteo gave it (DEC-051). Flags: `wind` (sustained 15 mph or more, or gusts 25 or more), `rain` (precipitation chance 60% or more), `snow`, `cold` (25°F or below). Indoor games get `null`. The flags are descriptions, not model inputs.
- `situation` (live only): `{possession, down, distance, yardLine, text, redZone, awayTimeouts, homeTimeouts}`.
- `winProb` (live only): `{home, source}`.

**Event**: `{id, type, subtype, ts, seenAt, teams[], players[], title, url, source, publisher, importance 0-100, confidence 0-1, sourceCount, sources[{publisher,url}], gameId, data}`.
- Types: `news`, `injury`, `transaction`, `odds_move`, `weather`, `game`, `qb_change`, `model`, `playoff_move`.
- `ts` is when it happened (publication, report or line time); `seenAt` is when the fabric first saw it. Time-range filters use `ts`; point-in-time replay must use `seenAt`.
- `data.tsEstimated` (true, optional) and `data.between` ([ISO, ISO], optional): `ts` is an estimate. For kickoff and score events, `between` is the gap the change fell in: not in the data fetched at the first time, in the data fetched at the second. Kickoffs take the scheduled kickoff when it falls in the gap; gaps of two minutes or less are not marked. Final events are always estimates (kickoff plus a typical game length) and carry no gap.
- `data.beforeWatch` (ISO time, optional): the item has no time of its own and was already in its source when this cache folder started watching that source, so its `ts` is only the start of watching and its real time is unknown and earlier. The fabric and the page list such items after every item with a real time, and the ticker and the brief leave them out. Game events (kickoffs, scores) are never marked.
- `title` is a source headline or a sentence the fabric writes from structured fields. No article text is stored.
- `importance` and `confidence` are rules, not judgments. `confidence` is no longer shown anywhere: the page and the assistant show a label and high, medium or low with the reason (`src/universe/04-labels.js`, DEC-055). Planned formula (adapted from World Monitor's published weighting): importance = 0.55 headline severity + 0.20 source tier + 0.15 corroboration (distinct publishers, capped at 5) + 0.10 recency (linear decay over 24 hours); confidence = the best source's tier value plus 0.04 per further independent publisher. The final rules and their tests arrive with milestone M1.

**Conflict** (`conflicts[]`, DEC-055): `{id, kind line|schedule|score|injury|roster|news|weather, entity, field, title, week?, rule, shown, values[2]{src, value, at, url?}, timing?}`. `conflictsOver` (data fetch only): the record's open conflicts that were compared again and agreed. `shown` is a source id or `both`; `timing: true` means one was read well before the other (over three hours for lines), so it is not called a conflict. FantasyPros's value is always null (its own word stays in its one file); the page fills it in from `D.fpStatus`.

**TeamInjuries**: `{burden, out, doubtful, questionable, ir, qbOut, reportWeek, depthAsOf, players[{name, pos, status, type, returnDate, date, espnId, gsisId, idMatch, starter, starterSource, depthRank, history}], reserve[{name, pos, status, since, gsisId, source, history}], rosterWeek}`. `burden` is a descriptive index (status weight times position weight times a starter factor, summed over `players` and, since DEC-066, `reserve`, whose entries weigh like injured reserve and carry `starter` when it is known). `ir` counts only players the injury source itself lists on injured reserve; for everyone out through a reserve list add `reserve.length`. It is not a model input: no injury factor has passed a backtest here yet.
- `history` (F56, DEC-026, optional): official designations only, built by `lib/fabric/availability.js` from nflverse's weekly injury report and weekly rosters and joined by nflverse id: `{weeks, missed, teamGames, throughWeek, lastReport{week, practice, bodyPart}}`.
  - `weeks` has one letter per week, week 1 first:
    - `O` out, `D` doubtful, `Q` questionable;
    - `L` on the report for practice only;
    - `R` reserve list, `U` PUP list, `N` non-football injury list (roster status RES, PUP, RSN);
    - `.` on the roster and not listed, `-` the team did not play, `?` not on any roster we have that week.
  - `missed` counts weeks with O, R, U or N among the `teamGames` regular-season games the player's current team has played.
  - Body parts are as listed; reasons that are not injuries read "not injury related".
  - `idMatch` says how a player without an nflverse id on his own source was joined: "ESPN id", or "name on the team's roster" (only when exactly one player on that team has the full name). A player with no join gets no history.
- `reserve` lists the newest roster week's players on a reserve list (nflverse roster status RES, PUP, RSN) who are not already in `players`, with the first week of the current stint (`since`; weeks with no roster row do not break it). Checked by `validateUniverse`; local sources are refused in the public snapshot.
- `starter`: true, false or null (unknown). Decided first by the team's current depth chart (`starterSource: "depth chart"`, `depthRank` the player's best rank at an offensive or defensive slot, or kicker, punter or long snapper; matched by nflverse or ESPN player id, else full name on the same team); otherwise by who started the last game (quarterbacks, `"last start"`) or ESPN's own flag (`"ESPN"`). `depthAsOf` is the depth chart snapshot's time (nflverse `dt`), null without one.
- `slot` and `nextUp` (DEC-082, optional): the depth-chart position a listed man plays (`WR`, `LT`), and, for a starter only, `{name, status, skipped[]}`: the man the chart names next in the same place, his own listing if he has one, and those passed over because they are out themselves. `name` null: nobody fit is listed. `first`: another place where that man is already first. `depthRank` counts within that place, so the three receivers who start are all 1.
- Two reports on one player: each player carries `source` (the report the listed status came from). When a second source lists the same player, `also` holds its report as `{source, status, practice, week}`, and `disagree: true` marks the two statuses differing (injured reserve against out does not count). An `injury` event repeats this as `data.disagree` and `data.other`. The second report has only a week number, no time or link, so the two cannot be dated against each other; the page shows both side by side and picks no winner.

**Lines** (optional): `{<gameId>: [{at, open, source, provider, spread, total, homeProb}]}`, each game's line history (backlog F23) for this payload's games. A new entry is added only when a source's line changes; `at` is when that source's data was fetched; an opening line whose time the source does not give has `at: null` and `open: true`. Kept up to 60 entries per game, dropped 10 days after kickoff; the local server keeps it in its state file, and the daily snapshot merges yesterday's published history with today's. Public snapshots carry lines from public sources only.

**Recent finals** (optional): `[{id, gid, week, kickoff, away, home, awayScore, homeScore, source}]`, the last week's final scores, kept after the payload moves on to the next week: the week just rolled past (the local server rolls as soon as the live feed shows every game final, or ESPN's scoreboard is on the next week), else the schedule's previous week. The page counts one only when the simulation's data still lists that game as unplayed (matched by `gid`) and this week's games do not already have it. Public snapshots carry finals from public sources only.

**Games** (licensed live scores, DEC-027): on the hosted server a game's state and score can come from The Odds API (`source: "odds-scores"`), which gives no quarter or clock. Such a game has `period: null`, `clock: null` and `clockKnown: false` (the contract allows a null `period` only then), `checkedAt` (ISO, when that source last listed the game; the page counts the game's age from it) and `scoreAt` (ISO or null, the provider's own update time). ESPN's scoreboard overrides it where both run, and it never replaces a final the schedule already has. `/api/live` on a public server answers with these games (`{games: [{away, home, awayScore, homeScore, state, period: null, minutes: null, clock: null, clockKnown: false, checkedAt}], stale, source}`), or 404 when the source is off. Public snapshots refuse any game, recent final or event from `odds-scores`, and any game with `checkedAt` or `clockKnown: false`.

**Games** (additions): `market` (optional) `{source, provider, books, spread, total, homeProb, at, lastUpdate}`, the median line across sportsbooks (The Odds API, DEC-019); `books` (optional, local server only; refused in public snapshots), each sportsbook's `{key, title, spread, total, homePrice, awayPrice, homeProb, lastUpdate}`; `alerts` (optional), National Weather Service alerts in force around kickoff.

**Fantasy** (optional): `{source, lookbackHours, week, adds[], drops[], unmatched {adds, drops}, crosswalk}`, each entry `{name, team, pos, count, sleeperId, gsisId}`. Sleeper's most added and dropped players across its fantasy leagues over `lookbackHours`, in Sleeper's order, named and placed on a team through nflverse's weekly-roster crosswalk (`sleeper_id`); a team defence's id is its abbreviation. A player the crosswalk lacks is counted in `unmatched`, never guessed at. Fan activity, not news or a forecast; credit "Trending data: Sleeper" wherever shown.

**Media** (optional): `{channels, videos, podcasts, reel}` from official channels and podcasts; `reel` (NFL TV, DEC-022) lists at most 12 video ids, each once and each among `videos`, in playing order; a video may carry `upcoming: true` when YouTube's feed shows it with no views (a live stream scheduled for later); field list and rules in [MEDIA_ARCHITECTURE.md](MEDIA_ARCHITECTURE.md).

**Public snapshot**: the same shape with only `public` sources, no `situation` or `winProb`, no licensed live scores (`odds-scores`), and odds and weather only from public sources. `validatePublicSnapshot` enforces it; the snapshot script refuses to write a file that fails.

## `/api/game/<espnId>` (version 1, local scope)

```
{ v: 1, id, generatedAt, source, scope,
  header:   {away, home, state, period, clock, awayScore, homeScore, detail},
  winProb:  [{play, home}],                      home win chance after each play, in order
  scoring:  [{period, clock, team, text, awayScore, homeScore, kind, label}],   kind: TD, FG, SF...; label: the feed's play type
  plays:    [{period, clock, team, text, type}], the most recent 40 plays
  injuries: [{team, name, pos, status}],
  // the game view's box score (DEC-028), each part optional
  linescore:  {away: [points per period], home: [...]},          at most 8 periods
  records:    {away: "W-L[-T]" | null, home: ...},
  teamStats:  [{key, label, away, home}],                         values as the feed shows them ("24:59", "3-10"); at most 40
  box:        {away: [group], home: [group]},                     group: {key, title, labels, rows: [{name, jersey, stats}], totals}
                                                                  keys in order: passing, rushing, receiving, defensive, interceptions,
                                                                  fumbles, kicking, punting, kickReturns, puntReturns; one cell per label;
                                                                  at most 40 rows
  leaders:    [{key, label, away: {name, value} | null, home: ...}],
  drives:     [{team, result, plays, yards, time, period, score}],   at most 40, the drive in progress last ("In progress")
  info:       {venue, city, attendance, broadcast, weather: {tempF, text} | null, officials: [{name, position}]} }
```
Checked by `validateGameDetail`; the server serves it through `cleanGameDetail`, which leaves out any box-score part that fails its check. Play and scoring text are factual descriptions from the local source and are never committed.

Fixtures: `node test/fixtures/make-fixtures.js` writes `universe.sample.json` (all sources), `universe.public.json` (public only) and `game.sample.json`. Matchups are real; every other value is invented.

### `pool` (optional): players a team could sign (F59, DEC-037)
```
pool: { source, rostersAt, txDay? /* newest day of the transaction list compared with these rosters; absent when not compared */, rosterWeek, positions: ["QB"], seasonsBack, unsignedKnown, statsKnown, retired: [name],
        moves: [{ id, name, pos, kind: joined|promoted|to squad|released|unlisted|retired, week, team, to, from, fromPlace,
                  seen /* when a published snapshot first had it, or null */,
                  tx? { kind, date, from?, waivedOn?, same? /* re-signed by his own team */ } /* the matching line of the transaction list (DEC-074); absent when none matches */ }] | null /* not known */,
  headlines: [{ id, title, url, publisher, ts, teams }] /* published snapshots only: the past week's news naming a listed player, from the event archive */,
  players: [{ gsisId, name, pos, group: practice|free|unsigned, team, born, exp, college,
    squad: standard|injured|international|exception|veteran|other (practice only),
    last: cut|left practice squad|practice squad|reserve list|active roster|other (free only), lastWeek, lastSeason, newest (free: moved in the newest week),
    depthRank (own team's chart), conflict: {kind: depth chart|player file, team, asOf} | null, stats: [{season, games, att, cmp, yds, td, int, sacks, epa, rushYds, rushTd}] }] }
```
F60 adds: `players[].teams` (this season's teams), `active` (weeks on an active roster), `was` (earlier teams, `"BAL:2019-2021,NYG:2022"`), `namesake` (shares a name; no headline is tied to him); `rooms: {team: {pos: {active, squad, reserve: [name]}}}`; `staff: {team: [{role: HC|OC|DC|QB, name, was}]}`, `staffAsOf`; `needs: {team: {pos: {active, squad: counts, out, hurt, lost: [name]}}}` or null when unknown (DEC-040); `fit: {weights, fit, test, active, squad, teams: {practice, free}}` from `shared/pool_fit.json`. A zero in `stats` is left out. On a server the block is at `/api/pool`, not in `/api/universe`.
DEC-042 adds: `charts: {team: {pos: {first, next: [name]}}}` (depth chart by roster position, matched by id), `chartsAsOf` (the oldest team chart), `race: {team: {w, l, t, left, behind, out}}` (`behind`: wins short of the seventh-best record in the conference; `out`: surely eliminated). All null when the source is missing.

DEC-043 adds: `events[].data.workouts` and `pool.headlines[].workouts: [{id, name, team}]` (reported workouts of listed players without a team).
`unsignedKnown` and `statsKnown` are false when that file was not read: missing, not zero. `team` is the squad's team, or the last team.

## Other endpoints

| Path | Returns |
|---|---|
| `/api/universe` | The payload above. `?since=ISO` trims events to those seen after that time |
| `/api/pool` | `{v, season, generatedAt, sources, pool}`: the player pool (F59, F60) |
| `/api/health` | `{generatedAt, attention[], sources}`; attention `{level 1 fault or 2 look, kind, text, why}`, worst first (DEC-057) |
| `/api/game/<espnId>` | The game detail above |
| `/api/team/<abbr>` | Team slice: events, injuries, transactions and the current depth chart |
| `/api/past/<season_week_away_home>` | One finished game in the same shape, from `data/games/` (DEC-077), or 404 |
| `/api/digest/<day>` or `/latest` | One day's digest (DEC-078), or 404 |
| `/api/player/<league id>` | One player's regular seasons by table (DEC-088), or 404 |
| `/calendar/<TEAM>.ics`, `/feed/<TEAM>.xml`, `/feed/all.xml` | Calendar and Atom feeds (DEC-079) |
| `/api/live` | The original trimmed scoreboard, kept for the simulator view |

## Files written

| File | Writer | Committed |
|---|---|---|
| `data/fabric/latest.json` | `scripts/fabric-snapshot.js` | yes (daily), permitted sources only (DEC-006) |
| `data/fabric/events/YYYY-MM-DD.json` | `scripts/fabric-snapshot.js`, events first seen that day | yes: the point-in-time record, permitted sources only |
| `.cache/fabric/*.json` | the server's last good answer per source | no |

## Season statistics (`data/stats/`, version 1; DEC-065)

- `<season>.json`: `{season, version, type, through, games, made, credit, players: {id: [name, position, team]}, tables: {name: {cols, rows}}, sources, checks, notes}`. The first column is the player's GSIS id or nflverse's team code (`LA` for the Rams; `nv` in `shared/teams.json`). `null` means unknown.
- `charting/<season>.json`: tables `teamChart`, `passChart`, `recChart` with `licence` and `credit`.
- `coverage.json`: what each season holds. `sync.json`: last check and last error of each source. `corrections.ndjson`: one changed past number a line.
- `shared/stat_defs.json` defines the columns. `GET /api/stats?season=<year>` returns both files of a season, or 404. The page carries the current season as `D.stats` (at most 260,000 bytes) and asks the server for older ones; the static copy shows the current season only.

## Finished games, scenarios and digests

- `data/games/<season>/<id>.json` (DEC-077): the game detail above with `source: "nflverse-pbp"`; `plays` and `injuries` are always empty. `index.json`: `{games, left: {id: reason}, sources}`. Written by `scripts/games.py` only.
- `data/scenarios.json` (DEC-075): `{source, season, week, upTo, games: [id], results: {id: home margin}, rows: [{team, goal, how, sets: [[[game, bits]]]}]}`. Bits: 1 home win, 2 visitors' win, 4 tie. Each set is enough by itself. In the page: `D.scen`.
- `data/digest/<day>.json` (DEC-078): `{v: 1, day, since, made, results, settled, movers, news, teams: {abbr: {was, now, why}}, flags, state: {probs, lines}}`. In the page `D.sched` holds the season for the calendars: `[id, UTC kickoff or only the date, neutral, stadium]`.
