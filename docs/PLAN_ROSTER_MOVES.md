# Plan: roster moves on the public site (the Carson Wentz case)

Status: **Option 1 is built on the branch `nflverse-transactions` (NU-033, DEC-074) and merged into `main` on Jan. 2, 2027.** Options 2 and 3 are not built or approved. Jan. 1, 2027. Written against `origin/main` at `cb932be`.

## The problem

On Jan. 1, 2027 the Giants claimed Carson Wentz off waivers from the Vikings. The public site cannot state that as a fact:

- ESPN's transactions feed has it, but is local only (DEC-006).
- Moves on the page come from nflverse's weekly rosters (DEC-038). They keep one listing per player per week and cannot say "claimed".
- Reported signings come from headlines and are labels, not facts (DEC-038).

## What the research found

| Source | Wentz on Jan. 1 | Says how he moved | May the public site use it? |
|---|---|---|---|
| **nflverse `transactions`** (new, first published Dec. 25, 2026) | The Dec. 31 waiver, yes. The Jan. 1 claim, not yet: the file was last updated at 17:01 UTC that day | Yes: `AW01`, "Assigned via Waivers", with old and new team | Yes, on the same conditions as the nflverse files already used |
| **Sleeper** `/v1/players/nfl` | Yes, `team: NYG` | No: current team only | **Not without written consent** (below) |
| **Sportradar** Daily Transactions | Not tested (needs a key) | Yes: `CL`, "Claimed" | Only under a paid contract |

## Recommendation

1. **USE NOW (needs approval): nflverse `transactions`.** It answers the original question with a better record than a Sleeper comparison.
2. **WATCH: Sleeper comparison.** Designed below, blocked until Sleeper consents in writing. Its only gain would be hours.
3. **WATCH: Sportradar.** Ask for a quote only if same-day moves become worth a contract.

## Option 1: nflverse transactions (recommended)

Checked Jan. 1, 2027:

- `https://github.com/nflverse/nflverse-data/releases/download/transactions/transactions_2026.csv`: 745 KB, 6,676 rows, Mar. 11 to Dec. 31, 2026.
- Columns: `season, date, transaction_type, transaction_code, description, gsis_id, esb_id, full_name, first_name, last_name, from_team, to_team`.
- 97 waiver claims this season, for example Christian Barmore, NE to HOU, Dec. 15.
- nflverse describes it as NFL data, updated daily.

Gaps nflverse states: no reserve/future deals, no activations from a reserve list, no practice-squad releases, no non-football injury or illness lists. It therefore adds to the weekly roster comparison and cannot replace it.

Work:

1. Add source `nflverse-transactions` (scope `public`) to `lib/fabric/adapters/public.js` and `lib/fabric/index.js`, and list it in `shared/sources.json`.
2. Map codes to plain words: claimed, signed, practice squad, waived, released, traded, injured reserve. An unknown code is shown with nflverse's own description, never guessed.
3. Join on `gsis_id`. Rows without one are counted, not matched by name.
4. Treat "Waived" then "Assigned via Waivers" as one story, keeping both dates. `from_team` equal to `to_team` is not a team change.
5. Fill the existing `transactions` block when ESPN is absent. Where a weekly-roster move has a matching transaction, show the real verb and date in place of "joined".
6. Show the file's own update time. Record the decision, and update the registry, `DATA_RULES.md` and `CURRENT_STATE.md`.

- **Delay:** about a day. One update time was observed (17:01 UTC); the usual time needs a week of checking.
- **Difficulty:** small to medium. **Cost:** none. **New dependencies:** none.
- **Risks:** the release is a week old and could change shape; same upstream-rights conditions as other nflverse data.
- **Tests:** claim, waiver, trade, unknown code, missing id, duplicate row, empty file, missing column, stale file, `LA` mapped to the Rams; then the full suite.
- **Acceptance:** once the file carries the claim, the public snapshot shows Wentz "claimed off waivers", MIN to NYG, with date and source.
- **Rollback:** add `nflverse-transactions` to `FABRIC_OFF`, or revert the commit. No stored data changes form.
- Descriptive only: not a model input without a backtest.

## Option 2: daily Sleeper comparison (blocked)

### Why it is blocked

Sleeper's General Terms, **last updated Dec. 22, 2026**, were read in part on Jan. 1, 2027 (the clauses on access and use):

- Its list of prohibited uses includes accessing or extracting data by any automated means without Sleeper's express written consent.
- Section 12.3 authorizes no third-party access except under a written agreement "or other approval given by Sleeper".

Sleeper's API page still offers the API free for non-commercial use. Whether that page counts as "other approval" is unclear. Only Sleeper can settle it.

**This also touches something already live:** `sleeper-trending` runs on the public site, and DEC-053 left these terms unread. The owner should decide whether it stays on while asking.

Draft question for api@sleeper.app, for the owner to send:

> I run a free, non-commercial NFL site. I would like to call your public API from a server: trending adds and drops about three times an hour, and /v1/players/nfl once a day to notice players changing teams, with credit to Sleeper. Your API page allows free non-commercial use, and your Terms of Dec. 22, 2026 ask for written consent for automated access. Do I have your permission for this use, including showing the resulting team changes publicly?

### Design, if Sleeper agrees

1. Once a day, call `/v1/players/nfl?active=true` (2.1 MB compressed, 11.6 MB open). Sleeper asks for at most one full call a day.
2. Keep only player id, GSIS id, name, position, team and retrieval time. Discard the rest.
3. Compare with the previous good copy. A failed, short or badly changed answer is not compared and does not replace the last good copy.
4. Team A to team B becomes "now listed with B (Sleeper)", labelled reported. Never "signed" or "claimed": Sleeper does not say.
5. Team to no team is held back until another source agrees.
6. When nflverse records the move, its record replaces the Sleeper line. A disagreement is shown as a conflict.
7. First run sets the baseline and reports nothing.

### What the data looked like (Jan. 1, 2027)

- Of 2,648 players in nflverse's week 17 roster, 1,957 matched a Sleeper record by the ids on file.
- 36 had a different team. Nearly all were players Sleeper lists with no team, mostly retired or cut; only two, Wentz among them, were on another team.
- Sleeper had no team for Lane Johnson, whom nflverse lists as active with the Eagles. This is why step 5 exists.
- `team_changed_at` was empty for every player with a team, so Sleeper gives no date for a change.

- **Difficulty:** medium. **Cost:** none for approved non-commercial use.
- **Rollback:** `FABRIC_OFF`, as above.

## Option 3: Sportradar

### Trial

- 30 days, 1,000 requests per rolling 30 days, 1 request a second ([account guide](https://developer.sportradar.com/getting-started/docs/your-account)).
- Internal evaluation only. Publishing or displaying the data in any form is barred (terms, 3.1). A trial cannot feed the public site.
- One Daily Transactions call every 30 minutes is about 1,440 in 30 days, over the limit. Hourly is about 720.

### Paid terms ([Nov. 13, 2026](https://developer.sportradar.com/terms-and-conditions))

- Display only on the sites named in the order form (2.3), with a "powered by Sportradar" logo (2.12).
- No gambling or betting-related use without written approval (2.10). This site shows sportsbook lines and compares its model with them, so ask first.
- Overage on non-real-time plans: the lesser of the next tier's price difference or $100 per 1,000 calls (4.5).
- Leaving early carries a termination fee (7.3).
- All data, including derived copies, must be destroyed after the contract ends (7.4). That conflicts with the public repository as permanent record (DEC-053): Sportradar data could never be committed.

### Price

**Sportradar publishes none.** Outside figures disagree: $499 a month from an integrator, $1,000 a month and up from a directory, and up to $10,000 or more from competitors. None is a quote.

### Questions for a quote

1. Price for NFL Daily Transactions alone, or the smallest NFL package, for one free non-commercial site.
2. Minimum term and annual minimum.
3. Whether showing public betting lines on the same site counts as betting-related use.
4. Whether derived facts ("Giants claimed Wentz, Jan. 1") may stay in a public archive after the contract ends.

## Decisions for the owner

1. Approve option 1?
2. Ask Sleeper for written consent, and keep or switch off `sleeper-trending` meanwhile?
3. Ask Sportradar for a quote, or leave it on watch?

## Not checked

- When nflverse will add the Jan. 1 claim. The next daily update should carry it.
- Sportradar's live answer for Wentz.
- Sleeper's terms in full, and its view of this use.
