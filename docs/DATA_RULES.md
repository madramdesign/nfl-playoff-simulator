# Data rules (Phase 1)

Dec. 31, 2026. **Draft: waiting for the owner's decisions in section 6.** Reasons and design: [DATA_QUALITY_AND_PROVENANCE.md](DATA_QUALITY_AND_PROVENANCE.md). Terms of each source: [NFL_DATA_SOURCE_REGISTRY.md](NFL_DATA_SOURCE_REGISTRY.md). These are rules to build to; except where stated, the code does not follow them yet.

## 1. Which source leads

When sources differ, the leader's value is shown and the difference is flagged. Only a person changes this order.

| Fact | Leads | Then | Shown when they differ |
|---|---|---|---|
| Schedule, kickoff | nflverse schedule | The Odds API start time | Both, if over 10 minutes apart |
| Final score | nflverse schedule | The Odds API scores (switched off today) | Leader, flagged |
| Injury and practice status | NFL report through nflverse | FantasyPros, quarterbacks only | Leader, with the other beside it |
| Roster team and status | nflverse weekly roster | nflverse player list | Leader, flagged |
| Depth chart rank | None: ESPN's view, through nflverse | | Always labelled as one outlet's view |
| Point spread, total | None: both are market views. Bookmaker consensus is shown first | nflverse's line | Both, if 3 points or more apart |
| Season statistics | nflverse, computed from play-by-play | | |
| Quarterback values | nfelo: one analyst's estimate | | Always an estimate |
| Weather | Open-Meteo | National Weather Service | Leader, flagged over 10 mph or 15 °F |
| News | None: claims only | The official report settles a claim once published | Both, labelled claim and report |
| Forecasts, ratings, fit, indexes | This project | | Always an estimate |

ESPN's JSON stays on the owner's computer (DEC-006) and leads nothing public.

## 2. When data is stale

Two clocks: when we last got a full answer, and how old the facts are. Either can make a value stale. If the age of the facts is not known, the page says so.

| Data | Asked every | Stale if not checked for | Stale if facts are older than | Limit in the code today (first clock only) |
|---|---|---|---|---|
| Schedule and results | 3 h | 26 h | 36 h after a game day; off-season 7 days | 26 h |
| Injury report | 3 h | 26 h | 30 h, Wednesday to game day | 30 h |
| Rosters | 12 h | 30 h | 7 days; off-season 14 | 48 h |
| Depth charts | 12 h | 30 h | 3 days; off-season 14 | 48 h |
| Consensus line | 11 h | 26 h | 26 h, while games are open | 26 h |
| Weather | 30 min | 12 h | 12 h, outdoor games within 7 days | 3 h Open-Meteo, 6 h NWS |
| Weather alerts | 30 min | 3 h (a safety matter, so kept short) | 3 h | 3 h |
| News feeds | 10 min | 12 h | No limit: a quiet feed is not a fault | 2 h |
| Forecast page | 3 h | 26 h | As its inputs | None |

They are starting values. "Asked every" is the plan: GitHub's schedule has had gaps of up to 25.9 hours, and tighter limits would raise false alarms daily. The code changes to these limits with the second clock, in a later phase.

## 3. Labels

| Label | Given when |
|---|---|
| Verified | It comes from the fact's leader, or two sources with different origins agree; and it passed the checks and is not stale |
| Reported by … | One credible provider; passed the checks |
| Claim, not confirmed | News, or a source below that bar |
| Conflicting | Sources with different origins disagree |
| Estimate | Computed or modelled, here or by someone else |

"As of …" (true on a past date) and "Corrected" (an earlier value was replaced) can sit beside any label.

1. A label is worked out from evidence every time. No person, job or AI can type in "Verified".
2. Two copies of one report count once, so every source states its **origin**.
3. An estimate never becomes verified.
4. The confidence percentage is not measured. It goes from the page and is replaced by high, medium or low with the reasons.
5. Second-hand is always said: "Verified: NFL injury report via nflverse".

## 4. What may be kept for good

The repository is public, so keeping something there publishes it.

| Source | Keep | Why |
|---|---|---|
| nflverse schedule, injuries, rosters, player list, season totals | Yes, with credit: results, designations, name, team, position, status, totals. Not other companies' player ids | CC-BY-4.0; its games file has no licence of its own (checked again Dec. 31), only its re-release under nflverse's label |
| nflverse's betting line | Yes, labelled "origin not stated" | The source is undocumented |
| nflverse depth charts | **Your decision** | ESPN's work since Aug. 2025 |
| nfelo quarterback values | Results computed from them, not the values | The repository has no licence (checked again Dec. 31) |
| The Odds API | Consensus yes; each bookmaker's price stays on the owner's computer (DEC-019) | Its terms allow storing for good, but not offering the data as files or a feed |
| FantasyPros | The two small files already kept, nothing more | Personal, non-commercial key |
| Open-Meteo, National Weather Service | Yes, with credit and issue time | Open data; Open-Meteo's is CC BY 4.0 |
| Yahoo and ESPN news feeds | Title, link and time only | Feed rules |
| Curated news, coaching staff | Yes | Written here, with links |
| Sleeper trending | **Your decision** | Terms changed Dec. 22. They could not be read from here |
| YouTube, podcasts | Not in the permanent record | Links only |
| ESPN JSON | Never | DEC-006 |

### Already in the public history
The rules above are stricter than today's snapshots. `data/fabric/latest.json`, saved 109 times since Nov. 21, holds Sleeper's trending list with Sleeper's player ids, depth charts, and rosters. These rules cover what is recorded from now on. Nothing in the existing history is to be deleted or rewritten without the owner's word.

## 5. The source list the code is tested against

`shared/sources.json`: one entry for each source, with provider, origin, what it leads, terms and the date they were read, what may be kept, credit, and limits. A test fails when the code uses a source or an outside data address that is not in it.

## 6. Decisions

| # | Decision | Recommended | Owner |
|---|---|---|---|
| 1 | Sections 1 to 3 | Approve as starting rules | Open |
| 2 | Public repository as the permanent record | Yes: free, already in use, copied weekly. The cost: anyone can read it, and removing something later means rewriting history | Open |
| 3 | Sleeper trending | Show it live, and stop saving it, until someone reads the new terms | Open |
| 4 | Depth charts | Keep only who is listed as starter, credited "ESPN via nflverse" | Open |
