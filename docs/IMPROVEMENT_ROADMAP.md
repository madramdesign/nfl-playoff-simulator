# Improvement roadmap (NU-020)

Dec. 31, 2026. **Every phase waits for your approval. Nothing here has started.** Findings: [TECHNICAL_AUDIT.md](TECHNICAL_AUDIT.md) (T numbers) and [DATA_FOUNDATION_AUDIT.md](DATA_FOUNDATION_AUDIT.md) (D numbers). Design: [DATA_QUALITY_AND_PROVENANCE.md](DATA_QUALITY_AND_PROVENANCE.md).

Effort: **S** up to a day of focused work, **M** a few days, **L** a week or more, for a person. Costs are money per month.

## 1. Two changes to your suggested order

1. **A short repair phase comes first.** Five faults are causing harm now, and new foundations built on failing jobs would fail with them.
2. **History recording moves from phase 4 to phase 2.** Practice statuses are replaced as each week goes on (79 to 121 changes after Thursday in the weeks measured), and nothing upstream keeps the earlier ones for certain. Recording sources and recording history is the same file, so splitting them would mean building it twice. Checking history (corrections, past-date questions) stays in phase 4.

## 2. Sequence

```
0 Repair ─► 1 Agree the rules ─► 2 Record sources and history ─► 3 Check, freshness, conflicts
                                              │                          │
                                              ▼                          ▼
                                   4 Corrections, past dates ─► 5 Data Health page ─► 6 Analytics ─► 7 AI agents
                                                                                            └─► 8 Better models
```

## 3. CRITICAL

### Phase 0: repair (about a week)

**Approved Dec. 31, 2026. Built on branch `claude/modest-ritchie-h5y8hw` and merged into `main` on the owner's word.**
0.1, 0.2 and 0.5: built and tested. 0.3: built; the outside check (Healthchecks.io) is on since Dec. 31, 2026, its alert not yet tried. 0.4: built, report-only; blocking needs a full live week without a false stop and the owner's yes. 0.6: weekly copy built and a restore tried; blocking forced pushes is a repository setting only the owner can change. The "measured by" results that need time (14 days, 10 builds, a live week) are open.

| # | Item | Problem | Change | Why better | Effort, cost | Risk | Measured by |
|---|---|---|---|---|---|---|---|
| 0.1 | Memory fix | Needs up to 766 MB; the host has 512 (T2) | Review and merge `claude/fix-memory-restarts`; close the overlapping branch's fix | Fewer restarts without paying for a larger host | S, $0 | It changes how large files are read; compare outputs before and after | Peak under 350 MB; no memory restart in 14 days |
| 0.2 | Time machine archive | Missing from today's page (T1) | Count size the same way in both scripts; add a test at the limit | Feature stops coming and going | S, $0 | Low | Archive present in 10 builds running |
| 0.3 | Alerts | 18 failed rebuilds, no alarm (T3) | Reporting steps run after a failure; one issue per fault, closed on recovery; a missed-run check from Healthchecks.io | You hear within hours, not weeks | S, $0; needs a free account | Too many alerts; group them | A deliberate failure and a deliberate skip both alert |
| 0.4 | Publish guard | An older page could replace a newer one (T4); collapsed data accepted (D1, D2) | Refuse an older build, fewer finished games, an empty or halved source, or impossible scores | Bad data stops at the door | M, $0 | Blocking good data; run report-only for a week first | 12 of 12 damaged snapshots stopped; no false stop in a live week |
| 0.5 | Tests on every change | Nothing tests a push or pull request (T5) | A read-only workflow running `npm test` and the MCP test | Faults are caught before merging | S, $0 | Low | A broken change is marked failed |
| 0.6 | Protect the history | `main` is the only copy | Block forced pushes and deletion; keep a dated copy elsewhere | One mistake cannot erase the record | S, $0 | Must not block the scheduled commits. Test it | A forced push is refused; a restore is tried once |

### Phase 1: agree the rules (days)

You approve: the field list and which source leads each field; the freshness limits; the verification classes; which sources may be stored permanently; the public repository as the store. Then one machine-readable source registry is made from the present document (D11). Effort S to M, $0.
**Measured by:** a test fails if the code uses a source that has no registry entry.

### Phase 2: record sources and history
**Built Dec. 31, 2026 (DEC-054), merged on the owner's word.** Still to be measured: 14 days of the record matching the page.

| # | Item | Problem | Change | Why better | Effort, cost | Risk | Measured by |
|---|---|---|---|---|---|---|---|
| 2.1 | Run manifests | No proof of what was received (D7) | One file per run: times, counts, hashes, age of the file | Every figure can be traced | M, $0 | Low | Every source in every run, failures included |
| 2.2 | Observation log | History is overwritten (D3) | One line per changed value, beside today's snapshot. Injuries first, captured twice a day | Repeat injuries, lineups and lines are kept | M, $0 | Growth, at most about 160 MB a year of text; terms of each source | State rebuilt from the log equals the snapshot for 14 days |
| 2.3 | Backfill | November and December are only in git | Replay 109 stored snapshots, marked as backfill | History starts on Nov. 21 | S to M, $0 | Wrong times if read carelessly; the mark prevents it | 0 of 192 repeats today; all that the snapshots hold afterwards |
| 2.4 | One download path | The build and the fabric fetch the same files separately (T, D7) | The build reads what the fabric fetched, by hash | One page, one version of the facts | M, $0 | Changes the build; keep the old path as a fallback for a month | No file downloaded twice in a run |

## 4. HIGH

### Phase 3: checks, freshness and conflicts

*Built Dec. 31, 2026 (DEC-055), checks reporting only. The "11 past line differences" were timing, not conflict; they are named as such.*

| # | Item | Problem | Change | Why better | Effort, cost | Risk | Measured by |
|---|---|---|---|---|---|---|---|
| 3.1 | Full checks | Wrong values pass (D1) | The rules in the design's §4, for each source | Faults are named, not shown | M, $0 | False holds; report-only first | Every damaged input tried is caught |
| 3.2 | Two clocks | An old file looks new (D6) | Show "checked" and "facts as of" | Honest age | S to M, $0 | Some sources give no date; show "unknown" | Both shown for every source |
| 3.3 | Conflict records | Disagreements vanish (D8) | Design §6 | You see both sides and why one is shown | M, $0 | Timing taken for conflict | The 11 past line differences flagged; under 1 in 10 flags judged false |
| 3.4 | Verification classes | Confidence reads as a probability (D9) | Classes and plain-word confidence replace the percentage | Nobody mistakes a rule for a measurement | M, $0 | More labels on the page; keep them short | Every value in the first field list has a class |

### Phase 4: corrections and past dates
Correction records, "what did we know on this date", season archive, forecast inputs (D10). Effort M, $0. **Problem:** two known kickoff corrections are recorded nowhere, and no past forecast can be traced. **Risk:** normal news mistaken for a correction; the field list decides. **Measured by:** both known corrections found; a forecast from two weeks earlier traced to its inputs; a test shows no later knowledge leaks into a past-date answer.

*Built Jan. 1, 2027 (DEC-056). Both kickoff changes are found, but as "unclear": the record cannot prove they were corrections. Results and limits are in DEC-056.*

### Phase 5: Data Health page
Design §10, extending the present panel. Effort M, $0. **Problem:** faults are only visible in logs. **Risk:** a wall of green lights nobody reads; it opens with what needs attention. **Measured by:** a planted fault of each kind appears within one run.

*Built Jan. 1, 2027 (DEC-057). Twenty-one planted faults, each shown by the rules in tests.*

### Safety and upkeep, alongside phases 2 to 5
- Upgrade and lock workflow actions; least rights per job; Node 24 everywhere before April 2027. S.
- Tool limits for the twelve development agents. S.
- Size limits and `Retry-After` for sources; write files aside, then rename. S.
- Type checks for the server code; a browser smoke test. S to M.
- Choose a licence for the repository. Your decision.

*Built Jan. 1, 2027 (DEC-058): all but type checks for the server code and the licence.*

## 5. MEDIUM

### Phase 6: analytics and display
Starts when phase 3 has run cleanly for two weeks, because these numbers rest on the same files.

| Item | Data | Effort, cost |
|---|---|---|
| Consistency check of the ratings on one version of the EPA figures. Do this first | nflverse | S to M, $0 |
| Forecast accuracy on the page, for our own forecasts, with game counts (F05) | Saved forecasts | M, $0 |
| Transactions and officials (both done: DEC-074, DEC-081) | New nflverse files | S each, $0 |
| Team page: opponent-adjusted efficiency, success rate, red zone, third down | Play-by-play | M, $0 |
| Closing-line value and market comparison, kept in the betting section | Own line history | M, $0; more with the $30 plan |
| Player usage: snaps, target share, air yards | Player statistics | M, $0 |
| Matchup view: motion, blitz, play action | FTN charting | M, $0; share-alike licence |

More ideas, scored: [FEATURE_OPPORTUNITIES.md](FEATURE_OPPORTUNITIES.md).

House rule kept: a figure may be displayed as description once it is correct; it may move a win chance only after an out-of-sample test shows a gain. Betting data stays in its own section and never feeds a verified statistic.

### Update the MCP server
Support the 2026-07-28 protocol and add read-only data health tools (after phase 5). S to M, $0.

*Built Jan. 1, 2027 (DEC-059). Forecast accuracy (F05) was built the same day (DEC-060).*

## 6. EXPERIMENTAL

### Phase 7: AI agents
Needs phases 2 to 5, and your decision on DEC-009. Order: explanation of data problems for you alone; then a daily digest from rules; then, if wanted, the same digest in prose with a fact id behind every sentence. About $0.08 to $3.30 a month. See [AI_AGENTS_AND_PLUGINS.md](AI_AGENTS_AND_PLUGINS.md).

### Phase 8: advanced models
Needs phase 4, or backtests cannot be trusted. Try penalised regression, then a Bayesian strength model; play-level models last. A gain of about 0.003 in Brier score is needed to show in one season, so test over many. Stop if held-out seasons show nothing.

## 7. Cost summary

| | Monthly | Buys |
|---|---|---|
| Recommended plan, phases 0 to 6 | **$0** | Everything above |
| Always-on hosting (optional) | from $7 [S] | No one-minute wake; 512 MB, so phase 0.1 is still needed |
| Live scores, The Odds API (optional, F57) | $30 | Already built; also ends the present credit shortage |
| Written brief (optional) | $0.08 to $3.30 | Phase 7 |
| PostgreSQL (not recommended now) | about $6 to $25 when paid | Only if a trigger fires |
| Licensed play-by-play or tracking | about $600 and up, or by quote | Not recommended for a non-commercial project |

[S]: seen in search extracts only; check the vendor's page.

## 8. Decisions needed from you

1. Approve phase 0, in whole or in part.
2. A free Healthchecks.io account, or the weaker GitHub-only check? Decided Dec. 31, 2026: the account, now in use (DEC-047).
3. Is a public repository acceptable as the permanent record? If not, private storage must be designed first.
4. Your view on storing values permanently from sources with conditions (the registry lists them).
5. A licence for the repository.
6. Later: The Odds API plan, and whether you want any written AI text.

## 9. What not to do
Do not add PostgreSQL, Redis, a framework, a vector database or an agent platform now. Do not build AI features on data that cannot say where it came from. Do not replace the simulator or the fabric.
