# Backtesting and calibration

Run: `python3 scripts/evaluate.py <games.csv> <folder with team_week_YYYY.csv>` (needs numpy). It writes `data/model_report.json`, which the build embeds in the page.

## Design

- Seasons 2021 to 2025. After each week W from 5 on, ratings are rebuilt from scratch and every later game is forecast.
- **Point-in-time rule:** results through week W, betting lines through week W+1, nothing later.
- Two horizons are scored separately: next week (where a real line exists to compare with) and two or more weeks ahead (the games the ratings are actually used for).
- Scores: log loss, Brier, share of winners picked. Tie games are dropped.

## Results

| Method | Log loss | Brier | Winners |
|---|---|---|---|
| Blend | 0.6391 | 0.2241 | 63.9% |
| Results rating | 0.6427 | 0.2257 | 63.2% |
| Scoring margin | 0.6428 | 0.2259 | 62.5% |
| Sportsbook-spread rating | 0.6449 | 0.2269 | 62.6% |
| Elo | 0.6490 | 0.2285 | 63.0% |
| EPA margin | 0.6551 | 0.2296 | 62.9% |

Next-week games (963): closing moneyline 0.5974 and 68.4%; spread rating 0.6135; blend 0.6183.

By season the blend's log loss ran from 0.601 (2024) to 0.675 (2025). The spread between seasons is larger than the gap between methods, so small differences in the table are not reliable.

## Calibration of the blend

| Favorite rated | Won | Games |
|---|---|---|
| 50-55% | 53% | 1,422 |
| 55-60% | 60% | 1,237 |
| 60-65% | 65% | 1,052 |
| 65-70% | 69% | 907 |
| 70-75% | 74% | 648 |
| 75-80% | 72% | 444 |
| 80-90% | 88% | 211 |

Slightly underconfident below 75%, overconfident at 75-80%. The model almost never says 90%.

## Does disagreement between models mean lower accuracy?

Only weakly. Where the four independent ratings were within 5 points of each other the Brier score was 0.214; where they were 15 or more apart it was 0.227. The page shows disagreement as a caution, not as a confidence score.

## Hold-out check

`scripts/backtest_qb.py` retunes the constants using only seasons before the one being scored.

| Scored season | Tuned on earlier seasons | Page's constants | Spread rating alone |
|---|---|---|---|
| 2023 | 0.6647 | 0.6548 | 0.6690 |
| 2024 | 0.6048 | 0.6008 | 0.6151 |
| 2025 | 0.6810 | 0.6753 | 0.6818 |
| Average | 0.6503 | 0.6437 | 0.6554 |

The in-sample figures flatter the model by about 0.007. The honest version still beat the spread rating alone in all three seasons, but the gap in 2025 was tiny. The constants chosen varied a lot from year to year, which says the surface is flat and the exact weights are not well determined.

## Outside benchmarks on next-week games (845 games)

Closing line 0.6022, nfelo at close 0.6064, nfelo at open 0.6104, opening line 0.6130, our spread rating 0.6167, our blend 0.6198. The closing line beats everything, and the opening line gives up about 0.011 to it.

## Quarterback adjustment

Shifting the results rating by the current starter's nfelo value against the season average: 0.6383 against 0.6391 overall, 0.6335 against 0.6345 in the 3,059 forecasts involving a team that had changed quarterback. Applying it to the spread rating too gave nothing. Quarterback data covered 1,191 of 1,359 games. The table above this section was produced before the adjustment; with it the blend scores 0.6383.

## Known leakage and optimism

1. **Constants tuned in-sample.** Ridge strength, the 0.8/0.2 and 0.5/0.5 weights and the 0.8 shrink were chosen on these same five seasons. There are few of them and the surface is flat, but reported scores are optimistic. The fix is walk-forward tuning or holding out 2025.
2. **Closing lines.** The next week's lines are closing numbers. A forecast made on Tuesday would see earlier, softer lines.
3. **Revised data.** nflverse stats can be corrected after the fact; the backtest uses today's version of past weeks.
4. **Overlapping forecasts.** A late-season game is forecast many times from different weeks, so the 5,922 forecasts are not independent and the effective sample is smaller.
5. **No hindsight quarterback data is used**, which avoids the most common leak in public NFL backtests.

Benchmarks from outside: published models land at 64-68% of winners and Brier scores of 0.21-0.23; none reliably beats the closing line. Our numbers sit in that range, which is what an honest backtest should show.

## Season statistics (Jan. 1, 2027; DEC-068)

Run: `python3 scripts/backtest_stats.py <games.csv> <folder with team_week> <folder with play_by_play> <qb_elos.csv>` (13 seconds). All results: `data/stats_backtest.json`.

- **Question:** do the new statistics improve forecasts of games two or more weeks ahead? Fourteen were tried, each opponent-adjusted and rebuilt after every week from plays up to that week.
- **Method:** seasons 2012 to 2025 (15,068 forecasts), each scored with weights fitted on earlier seasons only. Rule, set before the first run: 0.001 lower log loss, better in two thirds of the seasons, and a 95% range without zero.
- **Result: none passes**, whether added to the model (best 0.0002) or put in place of its EPA part (best 0.0005, explosive plays and EPA per play, ranges from about -0.001 to +0.002). All 14 together made it worse by 0.007.
- **The EPA part now in the model** adds nothing measurable either (0.6335 without it, 0.6336 with it). It does no harm and was left. This also means nflverse's new EPA version cannot matter much; the 2021 to 2025 score on its rebuilt files is 0.6384, against 0.6383 before.
- **Can this test see a gain?** A made-up statistic that knows a little of the result passes (0.0020); noise does not. A gain under about 0.001 would be missed: the quarterback adjustment shows 0.0004 here and would not pass either.
- **Limits:** the page's constants were tuned on 2021 to 2025. The one-weight version of the test was added after the first run showed nothing. nflverse's EPA model is trained on all seasons, which could only flatter EPA. FTN's charting was not tried: four full seasons are too few.

## In-game win chance (Jan. 1, 2027; DEC-069)

Run: `python3 scripts/backtest_live.py <folder with play_by_play>`. Log loss, seasons 2019 to 2026, each scored with constants chosen on earlier seasons only.

| Time left | Games | Old formula | Corrected, ball unknown | Corrected | nflverse's model |
|---|---|---|---|---|---|
| Halftime | 2,104 | 0.479 | 0.474 | 0.470 | 0.462 |
| 15:00 | 2,104 | 0.403 | 0.387 | 0.386 | 0.369 |
| 5:00 | 2,104 | 0.345 | 0.299 | 0.288 | 0.280 |
| 2:00 | 2,104 | 0.358 | 0.265 | 0.239 | 0.221 |
| 1:00 | 1,844 | 0.374 | 0.238 | 0.201 | 0.170 |
| All ten moments | 18,101 | 0.450 | 0.394 | 0.380 | 0.362 |

- **The fault:** late in close games the old formula was far too sure. Two minutes left and a 3-point lead: it said 91%, leaders won 72% (284 games since 2016). It now says 70%. A 7-point lead: 99.6%, then 90%; leaders won 86%.
- **The cause:** the scoring still to come shrank to almost nothing, but a team down one score can still get the ball and score.
- **The change:** room for one more score late in the game, closing in the last seconds, and 2 points for the team with the ball. Better in all eight seasons. At kickoff it is still the pregame chance.
- **Overtime** was not used to choose the constants: 0.665 against 0.697 over 416 drive starts (ties counted as half).
- **Limits:** down, distance, field position and timeouts are not used, so nflverse's model stays better. In the last 10 seconds (416 games) it is clearly better. The public site has no game clock and shows no in-game chance, so this reaches only a copy with ESPN's feed.
