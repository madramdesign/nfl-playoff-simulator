# Statistical coverage

Written by `npm run stats -- --docs` from `shared/stat_defs.json` and the files in `data/stats/`. Do not edit by hand. The same figures are on the page under Statistics, "Sources and coverage". Regular season only. Decision: DEC-065.

**Kinds.** *raw*: a column of the source, unchanged. *calculated*: a count or an average worked out here from the source's plays. *estimated*: rests on a fitted model (EPA, CPOE, expected pass rate, the opponent adjustment).

**Not the same thing.** EPA and CPOE here are nflverse's models. They are not ESPN's, not Next Gen Stats', not DVOA and not PFF grades; none of those is used.

**Filled** is the share of rows with a value, all seasons shown together. A gap can be honest: a passer with no attempt has no rate.

## Seasons

| Season | Games with plays / finished games | Players | Charting | Plays charted | Comparisons that differ |
|---|---|---|---|---|---|
| 1999 | 247 / 248 | 1548 | none |  | Finished games in the schedule file with no play-by-play (1 of 248); Sacks made (3 of 31); Rushing yards (1 of 1) |
| 2000 | 246 / 248 | 1543 | none |  | Finished games in the schedule file with no play-by-play (2 of 248); Sacks made (3 of 31) |
| 2001 | 248 / 248 | 1552 | none |  | Passing yards (1 of 1) |
| 2002 | 256 / 256 | 1604 | none |  | none |
| 2003 | 256 / 256 | 1638 | none |  | Sacks made (11 of 32); Rushing yards (1 of 1) |
| 2004 | 256 / 256 | 1657 | none |  | Sacks made (8 of 32) |
| 2005 | 256 / 256 | 1659 | none |  | Sacks made (12 of 32) |
| 2006 | 256 / 256 | 1645 | none |  | Sacks made (7 of 32) |
| 2007 | 256 / 256 | 1679 | none |  | Sacks made (10 of 32) |
| 2008 | 256 / 256 | 1652 | none |  | Sacks made (8 of 32) |
| 2009 | 256 / 256 | 1679 | none |  | Sacks made (6 of 32) |
| 2010 | 256 / 256 | 1709 | none |  | Sacks made (5 of 32) |
| 2011 | 256 / 256 | 1679 | none |  | Sacks made (8 of 32) |
| 2012 | 256 / 256 | 1946 | none |  | Sacks made (6 of 32) |
| 2013 | 256 / 256 | 1928 | none |  | Sacks made (7 of 32); Rushing yards (1 of 1) |
| 2014 | 256 / 256 | 1961 | none |  | Sacks made (5 of 32) |
| 2015 | 256 / 256 | 1973 | none |  | Sacks made (5 of 32) |
| 2016 | 256 / 256 | 1992 | none |  | Sacks made (9 of 32) |
| 2017 | 256 / 256 | 2009 | none |  | Sacks made (5 of 32) |
| 2018 | 256 / 256 | 2020 | none |  | Sacks made (8 of 32) |
| 2019 | 256 / 256 | 2025 | none |  | Sacks made (5 of 32); Rushing yards (1 of 1) |
| 2020 | 256 / 256 | 2193 | none |  | Sacks made (3 of 32) |
| 2021 | 272 / 272 | 2299 | none |  | Sacks made (11 of 32); Rushing yards (1 of 1) |
| 2022 | 271 / 271 | 2194 | no pressure, coverage or personnel: not free to publish | 35033 of 35045 | Sacks made (6 of 32); Rushing yards (1 of 1) |
| 2023 | 272 / 272 | 2142 | pressure, coverage, personnel too | 35227 of 35227 | Sacks made (8 of 32) |
| 2024 | 272 / 272 | 2189 | pressure, coverage, personnel too | 34947 of 34947 | Sacks made (9 of 32) |
| 2025 | 272 / 272 | 2187 | pressure, coverage, personnel too | 34301 of 34301 | Sacks made (8 of 32) |
| 2026 | 241 / 241 | 2143 | no pressure, coverage or personnel: published after the season | 30717 of 30857 | Sacks made (8 of 32) |

A comparison that differs is kept and shown, both values, never averaged or replaced. Sacks: the team file leaves out sacks credited to no player; the play-by-play count is the one shown.

## Teams

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | calculated | `nflverse-pbp` | games with play-by-play | 1999–2026 | 100% |
| Wins | calculated | `nflverse-pbp` | final scores; the schedule file's where a past game has no play-by-play | 1999–2026 | 100% |
| Losses | calculated | `nflverse-pbp` | final scores; the schedule file's where a past game has no play-by-play | 1999–2026 | 100% |
| Ties | calculated | `nflverse-pbp` | final scores; the schedule file's where a past game has no play-by-play | 1999–2026 | 100% |
| Points for | calculated | `nflverse-pbp` | final scores, as for wins | 1999–2026 | 100% |
| Points against | calculated | `nflverse-pbp` | final scores, as for wins | 1999–2026 | 100% |
| EPA per play | calculated | `nflverse-pbp` | mean(epa) on scrimmage plays | 1999–2026 | 100% |
| EPA per play, adjusted for opponents | estimated | `nflverse-pbp` | ridge fit of each game's EPA per play on offense and defense, weighted by plays, pulled toward average by 250 plays | 1999–2026 | 100% |
| Success rate | calculated | `nflverse-pbp` | share of scrimmage plays with epa > 0 | 1999–2026 | 100% |
| EPA per dropback | calculated | `nflverse-pbp` | mean(epa), pass = 1 | 1999–2026 | 100% |
| Dropback success rate | calculated | `nflverse-pbp` | share with epa > 0, pass = 1 | 1999–2026 | 100% |
| EPA per designed run | calculated | `nflverse-pbp` | mean(epa), rush = 1 | 1999–2026 | 100% |
| Run success rate | calculated | `nflverse-pbp` | share with epa > 0, rush = 1 | 1999–2026 | 100% |
| Explosive pass rate | calculated | `nflverse-pbp` | dropbacks gaining 20 yards or more / dropbacks that counted | 1999–2026 | 100% |
| Explosive run rate | calculated | `nflverse-pbp` | designed runs gaining 10 yards or more / designed runs that counted | 1999–2026 | 100% |
| Yards per play | calculated | `nflverse-pbp` | yards_gained / plays that counted | 1999–2026 | 100% |
| Runs stuffed | calculated | `nflverse-pbp` | designed runs for no gain or a loss / designed runs that counted | 1999–2026 | 100% |
| Sack rate | calculated | `nflverse-pbp` | sack / dropbacks that counted | 1999–2026 | 100% |
| Sack or quarterback hit rate | calculated | `nflverse-pbp` | sack or qb_hit / dropbacks that counted. Not the same as pressure: a hurry without a hit is not in it | 2006–2026 | 100% |
| Completion rate over expected | estimated | `nflverse-pbp` | mean(cpoe) | 2006–2026 | 100% |
| Average depth of target | calculated | `nflverse-pbp` | mean(air_yards) of passes thrown | 2006–2026 | 100% |
| Third-down conversion | calculated | `nflverse-pbp` | third_down_converted / (converted + failed) | 1999–2026 | 100% |
| Fourth-down conversion | calculated | `nflverse-pbp` | fourth_down_converted / (converted + failed) | 1999–2026 | 100% |
| Red-zone touchdown rate | calculated | `nflverse-pbp` | drives that reached the 20 and ended in a touchdown / drives that reached the 20 | 1999–2026 | 100% |
| Drives that scored | calculated | `nflverse-pbp` | fixed_drive_result is a touchdown or field goal / drives | 1999–2026 | 100% |
| Giveaways per drive | calculated | `nflverse-pbp` | (interceptions + fumbles lost on scrimmage plays) / drives | 1999–2026 | 100% |
| Allowed: EPA per play | calculated | `nflverse-pbp` | mean(epa) on scrimmage plays | 1999–2026 | 100% |
| Allowed: EPA per play, adjusted for opponents | estimated | `nflverse-pbp` | ridge fit of each game's EPA per play on offense and defense, weighted by plays, pulled toward average by 250 plays | 1999–2026 | 100% |
| Allowed: success rate | calculated | `nflverse-pbp` | share of scrimmage plays with epa > 0 | 1999–2026 | 100% |
| Allowed: EPA per dropback | calculated | `nflverse-pbp` | mean(epa), pass = 1 | 1999–2026 | 100% |
| Allowed: dropback success rate | calculated | `nflverse-pbp` | share with epa > 0, pass = 1 | 1999–2026 | 100% |
| Allowed: EPA per designed run | calculated | `nflverse-pbp` | mean(epa), rush = 1 | 1999–2026 | 100% |
| Allowed: run success rate | calculated | `nflverse-pbp` | share with epa > 0, rush = 1 | 1999–2026 | 100% |
| Allowed: explosive pass rate | calculated | `nflverse-pbp` | dropbacks gaining 20 yards or more / dropbacks that counted | 1999–2026 | 100% |
| Allowed: explosive run rate | calculated | `nflverse-pbp` | designed runs gaining 10 yards or more / designed runs that counted | 1999–2026 | 100% |
| Allowed: yards per play | calculated | `nflverse-pbp` | yards_gained / plays that counted | 1999–2026 | 100% |
| Allowed: runs stuffed | calculated | `nflverse-pbp` | designed runs for no gain or a loss / designed runs that counted | 1999–2026 | 100% |
| Allowed: sack rate | calculated | `nflverse-pbp` | sack / dropbacks that counted | 1999–2026 | 100% |
| Allowed: sack or quarterback hit rate | calculated | `nflverse-pbp` | sack or qb_hit / dropbacks that counted. Not the same as pressure: a hurry without a hit is not in it | 2006–2026 | 100% |
| Allowed: completion rate over expected | estimated | `nflverse-pbp` | mean(cpoe) | 2006–2026 | 100% |
| Allowed: average depth of target | calculated | `nflverse-pbp` | mean(air_yards) of passes thrown | 2006–2026 | 100% |
| Allowed: third-down conversion | calculated | `nflverse-pbp` | third_down_converted / (converted + failed) | 1999–2026 | 100% |
| Allowed: fourth-down conversion | calculated | `nflverse-pbp` | fourth_down_converted / (converted + failed) | 1999–2026 | 100% |
| Allowed: red-zone touchdown rate | calculated | `nflverse-pbp` | drives that reached the 20 and ended in a touchdown / drives that reached the 20 | 1999–2026 | 100% |
| Allowed: drives that scored | calculated | `nflverse-pbp` | fixed_drive_result is a touchdown or field goal / drives | 1999–2026 | 100% |
| Allowed: takeaways per drive | calculated | `nflverse-pbp` | (interceptions + fumbles lost on scrimmage plays) / drives | 1999–2026 | 100% |
| Offensive plays per game | calculated | `nflverse-pbp` | scrimmage plays that counted / games | 1999–2026 | 100% |
| Time of possession per game | calculated | `nflverse-pbp` | sum of drive_time_of_possession / games | 2001–2026 | 100% |
| Seconds of possession per play | calculated | `nflverse-pbp` | time of possession / offensive plays | 2001–2026 | 100% |
| Pass rate in neutral situations | calculated | `nflverse-pbp` | dropbacks / scrimmage plays on first and second down, win chance 20% to 80%, more than 2 minutes left in the half | 1999–2026 | 100% |
| Pass rate over expected | estimated | `nflverse-pbp` | mean(pass_oe) | 2006–2026 | 100% |
| Shotgun rate | calculated | `nflverse-pbp` | shotgun / scrimmage plays | 1999–2026 | 100% |
| No-huddle rate | calculated | `nflverse-pbp` | no_huddle / scrimmage plays | 2006–2026 | 100% |
| Fourth downs gone for | calculated | `nflverse-pbp` | runs and passes / (runs, passes, punts and field goal tries) on fourth down | 1999–2026 | 100% |
| Completions | raw | `nflverse-team-stats` | completions | 1999–2026 | 100% |
| Attempts | raw | `nflverse-team-stats` | attempts | 1999–2026 | 100% |
| Passing yards | raw | `nflverse-team-stats` | passing_yards | 1999–2026 | 100% |
| Passing touchdowns | raw | `nflverse-team-stats` | passing_tds | 1999–2026 | 100% |
| Interceptions thrown | raw | `nflverse-team-stats` | passing_interceptions | 1999–2026 | 100% |
| Sacks taken | raw | `nflverse-team-stats` | sacks_suffered | 1999–2026 | 100% |
| Sack yards lost | raw | `nflverse-team-stats` | sack_yards_lost | 1999–2026 | 100% |
| Air yards | raw | `nflverse-team-stats` | passing_air_yards | 2006–2026 | 100% |
| Yards after catch | raw | `nflverse-team-stats` | passing_yards_after_catch | 2006–2026 | 100% |
| Passing first downs | raw | `nflverse-team-stats` | passing_first_downs | 1999–2026 | 100% |
| Carries | raw | `nflverse-team-stats` | carries | 1999–2026 | 100% |
| Rushing yards | raw | `nflverse-team-stats` | rushing_yards | 1999–2026 | 100% |
| Rushing touchdowns | raw | `nflverse-team-stats` | rushing_tds | 1999–2026 | 100% |
| Rushing first downs | raw | `nflverse-team-stats` | rushing_first_downs | 1999–2026 | 100% |
| Quarterback hits | raw | `nflverse-team-stats` | def_qb_hits | 2006–2026 | 100% |
| Interceptions made | raw | `nflverse-team-stats` | def_interceptions | 1999–2026 | 100% |
| Passes defended | raw | `nflverse-team-stats` | def_pass_defended | 1999–2026 | 100% |
| Tackles for loss | raw | `nflverse-team-stats` | def_tackles_for_loss | 2012–2026 | 100% |
| Fumbles forced | raw | `nflverse-team-stats` | def_fumbles_forced | 1999–2026 | 100% |
| Opponent fumbles recovered | raw | `nflverse-team-stats` | fumble_recovery_opp | 1999–2026 | 100% |
| Defensive touchdowns | raw | `nflverse-team-stats` | def_tds | 1999–2026 | 100% |
| Safeties | raw | `nflverse-team-stats` | def_safeties | 1999–2026 | 100% |
| Sacks made | calculated | `nflverse-pbp` | sacks on plays that counted; the team file leaves out those credited to no player | 1999–2026 | 100% |
| Fumbles lost | raw | `nflverse-team-stats` | fumbles_lost_total | 1999–2026 | 100% |
| Penalties | raw | `nflverse-team-stats` | penalties | 1999–2026 | 100% |
| Penalty yards | raw | `nflverse-team-stats` | penalty_yards | 1999–2026 | 100% |
| Turnover margin | calculated | `nflverse-team-stats` | def_interceptions + fumble_recovery_opp - passing_interceptions - fumbles_lost_total | 1999–2026 | 100% |
| Special-teams EPA, total | calculated | `nflverse-pbp` | sum of epa on plays with special = 1, plus for the team with the ball, minus for the other | 1999–2026 | 100% |
| Field goals made | raw | `nflverse-team-stats` | fg_made | 1999–2026 | 100% |
| Field goal tries | raw | `nflverse-team-stats` | fg_att | 1999–2026 | 100% |
| Extra points made | raw | `nflverse-team-stats` | pat_made | 1999–2026 | 100% |
| Extra point tries | raw | `nflverse-team-stats` | pat_att | 1999–2026 | 100% |
| Punts | raw | `nflverse-team-stats` | pt_att | 1999–2026 | 100% |
| Punt yards | raw | `nflverse-team-stats` | pt_yards | 1999–2026 | 100% |
| Net punt yards | raw | `nflverse-team-stats` | pt_net_yards | 1999–2026 | 100% |
| Punts inside the 20 | raw | `nflverse-team-stats` | pt_inside_20 | 1999–2026 | 100% |
| Punt touchbacks | raw | `nflverse-team-stats` | pt_touchback | 1999–2026 | 100% |
| Punts blocked by the other team | raw | `nflverse-team-stats` | pt_blocked | 1999–2026 | 100% |
| Punt returns | raw | `nflverse-team-stats` | punt_returns | 1999–2026 | 100% |
| Punt return yards | raw | `nflverse-team-stats` | punt_return_yards | 1999–2026 | 100% |
| Kickoff returns | raw | `nflverse-team-stats` | kickoff_returns | 1999–2026 | 100% |
| Kickoff return yards | raw | `nflverse-team-stats` | kickoff_return_yards | 1999–2026 | 100% |
| Field goals blocked | raw | `nflverse-team-stats` | def_fg_blocks | 1999–2026 | 100% |
| Punts blocked | raw | `nflverse-team-stats` | def_punt_blocks | 1999–2026 | 100% |
| Extra points blocked | raw | `nflverse-team-stats` | def_pat_blocks | 1999–2026 | 100% |
| Special-teams touchdowns | raw | `nflverse-team-stats` | special_teams_tds | 1999–2026 | 100% |

## Passing

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Completions | raw | `nflverse-player-stats` | completions | 1999–2026 | 100% |
| Attempts | raw | `nflverse-player-stats` | attempts | 1999–2026 | 100% |
| Yards | raw | `nflverse-player-stats` | passing_yards | 1999–2026 | 100% |
| Touchdowns | raw | `nflverse-player-stats` | passing_tds | 1999–2026 | 100% |
| Interceptions | raw | `nflverse-player-stats` | passing_interceptions | 1999–2026 | 100% |
| Completion rate | calculated | `nflverse-player-stats` | completions / attempts | 1999–2026 | 97.1% |
| Yards per attempt | calculated | `nflverse-player-stats` | passing_yards / attempts | 1999–2026 | 97.1% |
| Sacks | raw | `nflverse-player-stats` | sacks_suffered | 1999–2026 | 100% |
| Sack yards lost | raw | `nflverse-player-stats` | sack_yards_lost | 1999–2026 | 100% |
| Air yards | raw | `nflverse-player-stats` | passing_air_yards | 2006–2026 | 100% |
| Yards after catch | raw | `nflverse-player-stats` | passing_yards_after_catch | 2006–2026 | 100% |
| First downs | raw | `nflverse-player-stats` | passing_first_downs | 1999–2026 | 100% |
| Dropbacks | calculated | `nflverse-pbp` | plays with pass = 1 and epa, scrambles and penalties included | 1999–2026 | 100% |
| EPA per dropback | calculated | `nflverse-pbp` | mean(qb_epa) over dropbacks | 1999–2026 | 99.9% |
| EPA per dropback and run | calculated | `nflverse-pbp` | mean(qb_epa) over dropbacks and designed runs | 1999–2026 | 99.9% |
| Success rate | calculated | `nflverse-pbp` | share of dropbacks with epa > 0 | 1999–2026 | 99.9% |
| Completion rate over expected | estimated | `nflverse-pbp` | mean(cpoe) | 2006–2026 | 95.0% |
| Average depth of target | calculated | `nflverse-pbp` | mean(air_yards) | 2006–2026 | 96.7% |
| Sack rate | calculated | `nflverse-pbp` | sack / dropbacks that counted | 1999–2026 | 99.7% |
| Sack or hit rate | calculated | `nflverse-pbp` | sack or qb_hit / dropbacks that counted; not pressure | 2006–2026 | 99.7% |
| Scrambles | calculated | `nflverse-pbp` | qb_scramble | 2000–2026 | 100% |
| Deep passes (20+ air yards) | calculated | `nflverse-pbp` | air_yards >= 20 | 2006–2026 | 100% |
| Deep completions | calculated | `nflverse-pbp` | complete_pass, air_yards >= 20 | 2006–2026 | 100% |
| Deep passing yards | calculated | `nflverse-pbp` | passing_yards, air_yards >= 20 | 2006–2026 | 100% |
| Intermediate passes (10 to 19) | calculated | `nflverse-pbp` | air_yards 10 to 19 | 2006–2026 | 100% |
| Intermediate completions | calculated | `nflverse-pbp` | complete_pass, air_yards 10 to 19 | 2006–2026 | 100% |
| Intermediate passing yards | calculated | `nflverse-pbp` | passing_yards, air_yards 10 to 19 | 2006–2026 | 100% |
| Red-zone passes | calculated | `nflverse-pbp` | passes from the 20 or closer | 1999–2026 | 100% |
| Red-zone touchdown passes | calculated | `nflverse-pbp` | pass_touchdown from the 20 or closer | 1999–2026 | 100% |

## Rushing

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Carries | raw | `nflverse-player-stats` | carries | 1999–2026 | 100% |
| Yards | raw | `nflverse-player-stats` | rushing_yards | 1999–2026 | 100% |
| Touchdowns | raw | `nflverse-player-stats` | rushing_tds | 1999–2026 | 100% |
| Yards per carry | calculated | `nflverse-player-stats` | rushing_yards / carries | 1999–2026 | 100% |
| First downs | raw | `nflverse-player-stats` | rushing_first_downs | 1999–2026 | 100% |
| Fumbles | raw | `nflverse-player-stats` | rushing_fumbles | 1999–2026 | 100% |
| Fumbles lost | raw | `nflverse-player-stats` | rushing_fumbles_lost | 1999–2026 | 100% |
| Runs of 10 or more | raw | `nflverse-player-stats` | rushing_10 | 1999–2026 | 100% |
| Runs of 20 or more | raw | `nflverse-player-stats` | rushing_20 | 1999–2026 | 100% |
| Designed runs | calculated | `nflverse-pbp` | rush = 1 with epa; no scrambles or kneels | 1999–2026 | 100% |
| EPA per designed run | calculated | `nflverse-pbp` | mean(epa) | 1999–2026 | 95.7% |
| Success rate | calculated | `nflverse-pbp` | share with epa > 0 | 1999–2026 | 95.7% |
| Stuffed rate | calculated | `nflverse-pbp` | no gain or a loss / designed runs that counted | 1999–2026 | 95.6% |
| Explosive run rate | calculated | `nflverse-pbp` | 10 yards or more / designed runs that counted | 1999–2026 | 95.6% |
| Red-zone carries | calculated | `nflverse-pbp` | from the 20 or closer | 1999–2026 | 100% |
| Carries inside the 5 | calculated | `nflverse-pbp` | from the 5 or closer | 1999–2026 | 100% |

## Receiving

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Targets | raw | `nflverse-player-stats` | targets | 2009–2026 | 100% |
| Receptions | raw | `nflverse-player-stats` | receptions | 1999–2026 | 100% |
| Yards | raw | `nflverse-player-stats` | receiving_yards | 1999–2026 | 100% |
| Touchdowns | raw | `nflverse-player-stats` | receiving_tds | 1999–2026 | 100% |
| Catch rate | calculated | `nflverse-player-stats` | receptions / targets | 2009–2026 | 100% |
| Yards per catch | calculated | `nflverse-player-stats` | receiving_yards / receptions | 1999–2026 | 95.9% |
| Yards per target | calculated | `nflverse-player-stats` | receiving_yards / targets | 2009–2026 | 100% |
| Air yards | raw | `nflverse-player-stats` | receiving_air_yards | 2009–2026 | 100% |
| Yards after catch | raw | `nflverse-player-stats` | receiving_yards_after_catch | 2006–2026 | 100% |
| First downs | raw | `nflverse-player-stats` | receiving_first_downs | 1999–2026 | 100% |
| Fumbles lost | raw | `nflverse-player-stats` | receiving_fumbles_lost | 1999–2026 | 100% |
| Target share | raw | `nflverse-player-stats` | target_share | 2009–2026 | 100% |
| Air-yards share | raw | `nflverse-player-stats` | air_yards_share | 2009–2026 | 100% |
| Weighted opportunity (WOPR) | raw | `nflverse-player-stats` | wopr | 2009–2026 | 100% |
| EPA per target | calculated | `nflverse-pbp` | mean(epa) over targets | 2009–2026 | 100% |
| Success rate | calculated | `nflverse-pbp` | share of targets with epa > 0 | 2009–2026 | 100% |
| Average depth of target | calculated | `nflverse-pbp` | mean(air_yards) | 2009–2026 | 100% |
| Deep targets (20+) | calculated | `nflverse-pbp` | air_yards >= 20 | 2009–2026 | 100% |
| Red-zone targets | calculated | `nflverse-pbp` | from the 20 or closer | 2009–2026 | 100% |
| End-zone targets | calculated | `nflverse-pbp` | air_yards reach the goal line | 2009–2026 | 100% |

## Defense

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Solo tackles | raw | `nflverse-player-stats` | def_tackles_solo | 1999–2026 | 100% |
| Tackles with an assist | raw | `nflverse-player-stats` | def_tackles_with_assist | 1999–2026 | 100% |
| Assists | raw | `nflverse-player-stats` | def_tackle_assists | 1999–2026 | 100% |
| Tackles for loss | raw | `nflverse-player-stats` | def_tackles_for_loss | 2012–2026 | 100% |
| Sacks | raw | `nflverse-player-stats` | def_sacks | 1999–2026 | 100% |
| Quarterback hits | raw | `nflverse-player-stats` | def_qb_hits | 2006–2026 | 100% |
| Interceptions | raw | `nflverse-player-stats` | def_interceptions | 1999–2026 | 100% |
| Passes defended | raw | `nflverse-player-stats` | def_pass_defended | 1999–2026 | 100% |
| Fumbles forced | raw | `nflverse-player-stats` | def_fumbles_forced | 1999–2026 | 100% |
| Opponent fumbles recovered | raw | `nflverse-player-stats` | fumble_recovery_opp | 1999–2026 | 100% |
| Touchdowns | raw | `nflverse-player-stats` | def_tds | 1999–2026 | 100% |
| Safeties | raw | `nflverse-player-stats` | def_safeties | 1999–2026 | 100% |
| Penalties | raw | `nflverse-player-stats` | penalties | 1999–2026 | 100% |

## Kicking

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Field goals made | raw | `nflverse-player-stats` | fg_made | 1999–2026 | 100% |
| Field goal tries | raw | `nflverse-player-stats` | fg_att | 1999–2026 | 100% |
| Field goal rate | calculated | `nflverse-player-stats` | fg_made / fg_att | 1999–2026 | 97.8% |
| Longest | raw | `nflverse-player-stats` | fg_long | 1999–2026 | 95.9% |
| Made, 40 to 49 | raw | `nflverse-player-stats` | fg_made_40_49 | 1999–2026 | 100% |
| Missed, 40 to 49 | raw | `nflverse-player-stats` | fg_missed_40_49 | 1999–2026 | 100% |
| Made, 50 to 59 | raw | `nflverse-player-stats` | fg_made_50_59 | 1999–2026 | 100% |
| Missed, 50 to 59 | raw | `nflverse-player-stats` | fg_missed_50_59 | 1999–2026 | 100% |
| Made, 60 or more | raw | `nflverse-player-stats` | fg_made_60_ | 1999–2026 | 100% |
| Missed, 60 or more | raw | `nflverse-player-stats` | fg_missed_60_ | 1999–2026 | 100% |
| Blocked | raw | `nflverse-player-stats` | fg_blocked | 1999–2026 | 100% |
| Extra points made | raw | `nflverse-player-stats` | pat_made | 1999–2026 | 100% |
| Extra point tries | raw | `nflverse-player-stats` | pat_att | 1999–2026 | 100% |

## Punting

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Punts | raw | `nflverse-player-stats` | pt_att | 1999–2026 | 100% |
| Yards | raw | `nflverse-player-stats` | pt_yards | 1999–2026 | 100% |
| Net yards | raw | `nflverse-player-stats` | pt_net_yards | 1999–2026 | 100% |
| Yards per punt | calculated | `nflverse-player-stats` | pt_yards / pt_att | 1999–2026 | 100% |
| Net yards per punt | calculated | `nflverse-player-stats` | pt_net_yards / pt_att | 1999–2026 | 100% |
| Longest | raw | `nflverse-player-stats` | pt_long | 1999–2026 | 100% |
| Inside the 20 | raw | `nflverse-player-stats` | pt_inside_20 | 1999–2026 | 100% |
| Touchbacks | raw | `nflverse-player-stats` | pt_touchback | 1999–2026 | 100% |
| Fair catches | raw | `nflverse-player-stats` | pt_fair_caught | 1999–2026 | 100% |
| Blocked | raw | `nflverse-player-stats` | pt_blocked | 1999–2026 | 100% |

## Returns

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Punt returns | raw | `nflverse-player-stats` | punt_returns | 1999–2026 | 100% |
| Punt return yards | raw | `nflverse-player-stats` | punt_return_yards | 1999–2026 | 100% |
| Kickoff returns | raw | `nflverse-player-stats` | kickoff_returns | 1999–2026 | 100% |
| Kickoff return yards | raw | `nflverse-player-stats` | kickoff_return_yards | 1999–2026 | 100% |
| Special-teams touchdowns | raw | `nflverse-player-stats` | special_teams_tds | 1999–2026 | 100% |

## Snaps

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games with a snap | calculated | `nflverse-snaps` | rows with any snap | 2012–2026 | 100% |
| Offensive snaps | raw | `nflverse-snaps` | offense_snaps | 2012–2026 | 100% |
| Share of offensive snaps | calculated | `nflverse-snaps` | mean(offense_pct) over games with a snap | 2012–2026 | 100% |
| Defensive snaps | raw | `nflverse-snaps` | defense_snaps | 2012–2026 | 100% |
| Share of defensive snaps | calculated | `nflverse-snaps` | mean(defense_pct) over games with a snap | 2012–2026 | 100% |
| Special-teams snaps | raw | `nflverse-snaps` | st_snaps | 2012–2026 | 100% |
| Share of special-teams snaps | calculated | `nflverse-snaps` | mean(st_pct) over games with a snap | 2012–2026 | 100% |

## Fantasy

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Games | raw | `nflverse-player-stats` | games | 1999–2026 | 100% |
| Standard points | raw | `nflverse-player-stats` | fantasy_points | 1999–2026 | 100% |
| Half-PPR points | calculated | `nflverse-player-stats` | (fantasy_points + fantasy_points_ppr) / 2 | 1999–2026 | 100% |
| PPR points | raw | `nflverse-player-stats` | fantasy_points_ppr | 1999–2026 | 100% |
| PPR points per game | calculated | `nflverse-player-stats` | fantasy_points_ppr / games | 1999–2026 | 100% |
| Opportunities | calculated | `nflverse-player-stats` | carries + targets | 2009–2026 | 100% |
| Red-zone opportunities | calculated | `nflverse-pbp` | carries and targets from the 20 or closer | 2009–2026 | 100% |
| Share of offensive snaps | calculated | `nflverse-snaps` | mean(offense_pct) | 2012–2026 | 100% |
| PPR points by week | raw | `nflverse-player-stats` | fantasy_points_ppr in the weekly file | 2026 | 100% |
| Opportunities by week | calculated | `nflverse-player-stats` | carries + targets in the weekly file | 2026 | 100% |
| Snap share by week | raw | `nflverse-snaps` | offense_pct | 2026 | 100% |

## Teams, charted by FTN

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Motion | calculated | `nflverse-ftn` | is_motion / scrimmage plays | 2022–2026 | 100% |
| Play action | calculated | `nflverse-ftn` | is_play_action / dropbacks | 2022–2026 | 100% |
| EPA per dropback with play action | calculated | `nflverse-ftn` | mean(epa) | 2022–2026 | 100% |
| EPA per dropback without play action | calculated | `nflverse-ftn` | mean(epa) | 2022–2026 | 100% |
| Screens | calculated | `nflverse-ftn` | is_screen_pass / dropbacks | 2022–2026 | 100% |
| Run-pass options | calculated | `nflverse-ftn` | is_rpo / scrimmage plays | 2022–2026 | 100% |
| Quarterback out of the pocket | calculated | `nflverse-ftn` | is_qb_out_of_pocket / dropbacks | 2022–2026 | 100% |
| Dropped, of catchable passes | calculated | `nflverse-ftn` | is_drop / is_catchable_ball | 2022–2026 | 100% |
| Defenders in the box on designed runs | calculated | `nflverse-ftn` | mean(n_defense_box) | 2022–2026 | 100% |
| Runs into a box of 8 or more | calculated | `nflverse-ftn` | n_defense_box >= 8 / designed runs | 2022–2026 | 100% |
| Blitzed | calculated | `nflverse-ftn` | n_blitzers >= 1 / dropbacks | 2022–2026 | 100% |
| EPA per dropback when blitzed | calculated | `nflverse-ftn` | mean(epa) | 2022–2026 | 100% |
| Blitz rate | calculated | `nflverse-ftn` | n_blitzers >= 1 / dropbacks faced | 2022–2026 | 100% |
| Pass rushers per dropback | calculated | `nflverse-ftn` | mean(n_pass_rushers) | 2022–2026 | 100% |
| EPA allowed per dropback when blitzing | calculated | `nflverse-ftn` | mean(epa) | 2022–2026 | 100% |
| Runs faced with a box of 8 or more | calculated | `nflverse-ftn` | n_defense_box >= 8 / designed runs faced | 2022–2026 | 100% |
| Pressure allowed | calculated | `nflverse-participation` | was_pressure / dropbacks | 2023–2025 | 100% |
| Time to throw, seconds | calculated | `nflverse-participation` | mean(time_to_throw) | 2023–2025 | 100% |
| Under center | calculated | `nflverse-participation` | offense_formation / scrimmage plays | 2023–2025 | 100% |
| Pistol | calculated | `nflverse-participation` | offense_formation / scrimmage plays | 2023–2025 | 100% |
| 11 personnel (1 back, 1 tight end) | calculated | `nflverse-participation` | offense_personnel / scrimmage plays | 2023–2025 | 100% |
| 12 personnel (1 back, 2 tight ends) | calculated | `nflverse-participation` | offense_personnel / scrimmage plays | 2023–2025 | 100% |
| 21 personnel (2 backs, 1 tight end) | calculated | `nflverse-participation` | offense_personnel / scrimmage plays | 2023–2025 | 100% |
| 13 personnel (1 back, 3 tight ends) | calculated | `nflverse-participation` | offense_personnel / scrimmage plays | 2023–2025 | 100% |
| Pressure rate | calculated | `nflverse-participation` | was_pressure / dropbacks faced | 2023–2025 | 100% |
| Man coverage | calculated | `nflverse-participation` | defense_man_zone_type / plays with a coverage | 2023–2025 | 100% |
| Cover 0 | calculated | `nflverse-participation` | defense_coverage_type | 2023–2025 | 100% |
| Cover 1 | calculated | `nflverse-participation` | defense_coverage_type | 2023–2025 | 100% |
| Cover 2 (with 2-man) | calculated | `nflverse-participation` | defense_coverage_type | 2023–2025 | 100% |
| Cover 3 | calculated | `nflverse-participation` | defense_coverage_type | 2023–2025 | 100% |
| Cover 4 | calculated | `nflverse-participation` | defense_coverage_type | 2023–2025 | 100% |
| Cover 6 | calculated | `nflverse-participation` | defense_coverage_type | 2023–2025 | 100% |
| Five or more defensive backs | calculated | `nflverse-participation` | defense_personnel / scrimmage plays | 2023–2025 | 100% |

## Passing, charted by FTN

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Dropbacks charted | calculated | `nflverse-ftn` | dropbacks with a charting row | 2022–2026 | 100% |
| Catchable passes | calculated | `nflverse-ftn` | is_catchable_ball / passes not thrown away | 2022–2026 | 92.4% |
| Interception-worthy passes | calculated | `nflverse-ftn` | is_interception_worthy / passes | 2022–2026 | 94.4% |
| Thrown away | calculated | `nflverse-ftn` | is_throw_away / passes | 2022–2026 | 94.4% |
| Dropped by receivers | calculated | `nflverse-ftn` | is_drop | 2022–2026 | 100% |
| Play action | calculated | `nflverse-ftn` | is_play_action / dropbacks | 2022–2026 | 100% |
| EPA per dropback with play action | calculated | `nflverse-ftn` | mean(qb_epa) | 2022–2026 | 74.7% |
| Blitzed | calculated | `nflverse-ftn` | n_blitzers >= 1 / dropbacks | 2022–2026 | 100% |
| EPA per dropback when blitzed | calculated | `nflverse-ftn` | mean(qb_epa) | 2022–2026 | 77.9% |
| Sacks charged to the quarterback | calculated | `nflverse-ftn` | is_qb_fault_sack | 2022–2026 | 100% |
| Pressured | calculated | `nflverse-participation` | was_pressure / dropbacks | 2023–2025 | 100% |
| EPA per dropback under pressure | calculated | `nflverse-participation` | mean(qb_epa) | 2023–2025 | 81.4% |
| EPA per dropback without pressure | calculated | `nflverse-participation` | mean(qb_epa) | 2023–2025 | 88.5% |
| Time to throw, seconds | calculated | `nflverse-participation` | mean(time_to_throw) | 2023–2025 | 91.0% |

## Receiving, charted by FTN

| Statistic | Kind | Source | Field or formula | Seasons | Filled |
|---|---|---|---|---|---|
| Targets charted | calculated | `nflverse-ftn` | targets with a charting row | 2022–2026 | 100% |
| Catchable targets | calculated | `nflverse-ftn` | is_catchable_ball | 2022–2026 | 100% |
| Drops | calculated | `nflverse-ftn` | is_drop | 2022–2026 | 100% |
| Drop rate, of catchable targets | calculated | `nflverse-ftn` | is_drop / is_catchable_ball | 2022–2026 | 96.2% |
| Contested targets | calculated | `nflverse-ftn` | is_contested_ball | 2022–2026 | 100% |
| Contested catches | calculated | `nflverse-ftn` | complete_pass and is_contested_ball | 2022–2026 | 100% |
| Contested catch rate | calculated | `nflverse-ftn` | contested catches / contested targets | 2022–2026 | 69.3% |
| Receptions the receiver created | calculated | `nflverse-ftn` | is_created_reception | 2022–2026 | 100% |

## What no free and lawful source has

| Area | Missing | Why | Who sells it |
|---|---|---|---|
| Passing | Pressure and time to throw, this season | FTN charts them, but nflverse gets the file only after the season | FTN's own API (paid) |
| Passing | On-target or accuracy grades | Catchable passes are the free stand-in | PFF, SIS (paid) |
| Rushing | Yards before and after contact, broken tackles | Pro Football Reference charts them; its terms bar reuse, also through nflverse | SIS, PFF (paid) |
| Receiving | Separation, cushion, expected yards after catch | NFL Next Gen Stats publishes weekly averages; NFL.com's terms bar systematic copying, also through nflverse | Genius Sports (contract) |
| Receiving | Routes run and yards per route | Only after the season, one route a play (the target's) | FTN, PFF (paid) |
| Offensive line | Pressures and sacks allowed by player, blocking grades, win rates | No free source names the blocker | PFF, SIS, ESPN Analytics (not licensed) |
| Defense | Coverage by player: targets, yards and rating allowed; missed tackles; hurries | Pro Football Reference only; terms as above | SIS, PFF (paid) |
| Tracking | Speed, acceleration, distance, positions of players | Raw tracking goes to clubs, broadcasters and Genius Sports only. Big Data Bowl samples are for the competition and research | Genius Sports (contract) |
| Fantasy | Projections for every player | The owner's FantasyPros key is personal: only each team's top quarterback is kept | FantasyPros Commercial, Fantasy Nerds (paid) |

## Known limits of old seasons

- 1999 and 2000: three games have no play-by-play (one and two). The 1999 file marks about a tenth of the usual scrambles, so scrambles start in 2000.
- Before 2006 there are no air yards or quarterback hits, before 2009 no targets, before 2012 no snap counts. Those cells are empty, never zero.
- Tackles "with an assist" fall in 2025 and 2026 because the source's definition changed.
- nflverse rebuilds old seasons now and then. A rebuilt number is logged in `data/stats/corrections.ndjson` with the old and new value.

Season shown last: 2026 through week 17.
