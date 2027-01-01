# Feature opportunities (NU-020)

Dec. 31, 2026. **Ideas for your choice, none approved.** The working list stays [FEATURE_BACKLOG.md](FEATURE_BACKLOG.md); an approved idea gets an entry there (next free number F62). Competitor and project evidence: [D-worldmonitor-competitors.md](research/technical-audit-2026-12/D-worldmonitor-competitors.md).

## 1. Where this product can stand out

Playoff simulators, advanced box scores and public forecast scores already exist elsewhere (A to Z Sports, Sharp Football, nfelo, gidstats and others). What was not found together for the NFL is a site that can say, for any number: **where it came from, what it used to say, who disagrees, and how our forecast did.** The data foundation is therefore also the product idea.

Limits of that claim: most competitor sites could not be opened, so it rests on search summaries. "Not found" is not proof that nobody does it.

## 2. New ideas

Value and effort are judgements.

| # | Feature | What you would see | Needs | Value | Effort | Priority |
|---|---|---|---|---|---|---|
| N1 | **Where this came from** | Press any figure: source, checked, facts as of, class, past values | Phases 2, 3 | High | M | High |
| N2 | **Corrections log** | What changed after publication, old and new, and whether the odds moved | Phase 4 | High | S after phase 4 | High |
| N3 | **Sources disagree** | Injuries, quarterbacks and lines side by side; later, which proved right | Phase 3 | High. The public site has few second sources, so expect few cases | S after phase 3 | High |
| N4 | **Known then** | The page as it stood on a date: injuries, lines and forecast, not only the feed | Phase 4 | High | M | Medium |
| N5 | **Injury report through the week** (built Jan. 1, 2027, DEC-062) | Wednesday to Friday practice status, and past weeks | Phase 2 | High for fans; nothing upstream keeps it | S to M | Medium |
| N6 | **Season odds report card** | How each week's 32 playoff chances turned out | F05; season's end | Medium. One season is too small to prove calibration, and must say so | M | Medium |
| N7 | **Transactions timeline** | Dated moves by team | New nflverse file | Medium | S | Medium |
| N8 | **Provisional until Thursday** | A label on weekly statistics before the league's usual corrections | Phase 3 | Medium | S | Medium |
| N9 | **Officials** | Crew for each past game; penalties as description | New nflverse file | Low to medium | S | Medium |
| N10 | **Data for others** | Download the corrections and forecast files | Terms of each source | Medium | S | Experimental |

## 3. Existing backlog items the audit supports

| Item | Why now | Priority |
|---|---|---|
| F05 Forecast record and accuracy | `calibration.py` already works. Score our own forecast, freeze the first published figure, show dropped games | High |
| F15 One player table | Needed for conflicts between sources | High; part of phase 3 |
| F17 Competing injury reports | Becomes N3 | High |
| F35 Honest uncertainty | Goes with the confidence words | High |
| F33 Browser tests | In the roadmap | High |
| F32 Shared rating code | Goes with the EPA consistency check | Medium |
| F40 Daily digest from rules | First step before any AI text | Medium |
| F02 What my team needs | Most wanted by fans in December; you said "not now" on Nov. 25 | Yours to reopen |
| F28, F03 Tiebreakers, clinching | Independent of the data work | Medium |

## 4. By area

- **Team intelligence:** opponent-adjusted efficiency, success rate, red zone, third and fourth down, pass rate over expected. All from play-by-play since 2001 or earlier.
- **Player intelligence:** snaps, target share, air yards; practice status through the week.
- **Game intelligence:** motion, blitz and play action from FTN charting; weather; rest days as description (tested earlier, too noisy for the model).
- **Betting market, kept apart:** line movement, disagreement between consensus and nflverse's line, closing-line value. No picks, no "edge" claims, always with sample size.
- **Not possible for free and lawfully:** DVOA, PFF grades, raw player tracking, in-season personnel and coverage.

## 5. Rejected or parked

| Idea | Reason |
|---|---|
| Chat assistant (F12) | Unverified facts explained fluently; after phases 2 to 5 |
| Film or press-conference analysis | Rights, and nothing free to build on |
| Betting picks | Suggests certainty the results do not support |
| Prediction-market prices | Display needs a licence |
| 3D or WebGL map | Adds weight, no information |
| Error-report form | Stores personal data; link to GitHub issues instead |
