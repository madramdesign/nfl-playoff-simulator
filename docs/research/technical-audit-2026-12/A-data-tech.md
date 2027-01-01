# A. Data technology: storage, pipeline, quality, backend, hosting, bitemporal model

Research date: 2026-12-31. Research only; nothing in the repository was changed.

**How to read the evidence tags**
- **[P]** I fetched the primary file or registry record today and read it.
- **[S]** The vendor's site is blocked from this session (render.com, neon.com, supabase.com, sentry.io, healthchecks.io, betterstack.com, turso.tech and others). The fact comes from a web-search extract of the linked vendor page. Open the page before spending money on it.
- **[M]** I measured it here (4-core Linux container, Node 22.24.0). Synthetic data unless stated.
- **not verified** means I could not confirm it.

Versions and dates come from `https://registry.npmjs.org/<package>` and `https://pypi.org/pypi/<package>/json` unless another link is given.

---

## 1. Recommendation

**Keep git as the store of record. Add an append-only NDJSON observation log written only when a value changes, plus one manifest per run. Build a disposable SQLite index from it. Add no server, no npm package and no monthly cost.** Do not adopt Postgres now.

```
adapter -> contract check -> diff against last known value -> data/obs/2026/12/31/<run>.ndjson   (changes only)
                                                           -> data/runs/2026/12/31/<run>.json    (every run, every source)
                                       |
                       build job: SQLite index (never committed, never the truth)
                                       |
              conflicts, corrections, freshness, as-of views -> small JSON files -> page and server
                                       |
         season close: Parquet + SHA-256 list in an immutable GitHub Release (public-scope data only)
```

### Why this fits (measured on this repository)

| Fact | Value | Source |
|---|---|---|
| `.git` size after 45 days | 4.1 MB, about 33 MB a year if linear | [M] `du`, first commit 2026-11-16 |
| Committed versions of `data/fabric/latest.json` | 109, from Nov. 21 to Dec. 31 | [M] `git log` |
| Field-level changes between those versions | 138,362 in 40 days, about 3,500 a day; median 368 per commit | [M] naive diff |
| Same changes written as NDJSON | about 17.5 MB in 40 days, about 160 MB a year uncompressed | [M] estimate at about 125 bytes a line |
| Load 500,000 synthetic observations into `node:sqlite` and index them | 1.0 s, 85.5 MB file | [M] |
| 10,000 single as-of lookups on that index | 87 ms | [M] |
| Whole state as of one time, 500,000 rows | 121 ms | [M] |

The change count is an **upper bound**. It includes schema additions (one commit accounts for 39,369), removals, and list-position shifts. A design with stable keys should write fewer. Repetitive synthetic data compresses unrealistically well (67 MB to 3.1 MB gzipped), so do not use that ratio for planning.

GitHub's guidance is "ideally less than 1 GB" and under 5 GB strongly recommended [[P]](https://raw.githubusercontent.com/github/docs/main/content/repositories/working-with-files/managing-large-files/about-large-files-on-github.md). Even the uncompressed upper bound takes about six years to reach 1 GB.

**A useful by-product:** the 109 committed versions can be replayed into the log, so history can start on Nov. 21 instead of on launch day. Mark those rows `method: "backfill"`. Their `seen` time is the snapshot's `generatedAt`, not the first moment the source showed the value.

### Rules that make it trustworthy

1. **One file per run, never appended to later.** Two workflows can then never conflict on the same lines. Partition by day: GitHub recommends at most 3,000 entries per directory [[P]](https://raw.githubusercontent.com/github/docs/main/content/repositories/creating-and-managing-repositories/repository-limits.md).
2. **Write only changes; record every check in the manifest.** "Last verified" is then the latest successful run of that source covering that scope. Without the manifest, "unchanged" and "not checked" look the same.
3. **A missing record is a null observation only if the run was complete.** A partial or carried-forward answer must never generate removals.
4. **Corrections are new rows.** CI fails if a commit modifies or deletes an existing file under `data/obs/`.
5. **Keep a hash of the raw answer** (SHA-256, byte count, ETag) in the manifest. Commit raw answers only where terms allow it.
6. **Public scope only.** The repository is public, so anything committed is redistributed. The existing scope check must run before the writer.
7. **Do not commit gzip, SQLite or DuckDB files.** Git cannot delta-compress them well, and every rebuild adds a full copy.

### What git does not give you
- Protection from a force-push or a repository deletion. Turn on branch protection and publish the season archive as an immutable release (section 3).
- Fast queries. That is what the index is for.
- Sub-minute durable writes. See the trigger below.

### The trigger that would justify Postgres

Move when **any one** of these is true. Check them monthly from the run manifests.

| # | Trigger | Why it matters |
|---|---|---|
| 1 | A process other than the serialized GitHub Actions jobs must durably write shared data (live in-game history on the server, user accounts, saved picks across devices) | This is the real limit: git is a single-writer store, and Render's free disk is wiped on restart. **Expect this one first** |
| 2 | Observations must be durable within 5 minutes of being seen | Actions is scheduled every 3 h and can be late |
| 3 | The index build takes over 60 s in CI on two consecutive weeks | At the measured rate that is tens of millions of rows; an extrapolation, not a test |
| 4 | Visitors need free-form historical queries that cannot be precomputed | Static JSON stops being enough |

Repository size alone is **not** a Postgres trigger. Past 500 MB of `.git`, move closed seasons to Releases or R2.

If trigger 1 or 2 fires, start with Neon's free plan, not Render's free Postgres (expires after 30 days) or Supabase's (pauses when idle). Caution: 100 CU-hours is about 400 hours a month at 0.25 CU [[S]](https://neon.com/faqs/free-plan-limits-and-quotas). A month has about 730, so a server polling around the clock would run out and be suspended.

---

## 2. Bitemporal model

### References
- Martin Fowler, *Bitemporal History*: actual history can be revised; record history is append-only [[S]](https://www.martinfowler.com/articles/bitemporal-history.html). Best short introduction.
- Richard Snodgrass, *Developing Time-Oriented Database Applications in SQL* (1999), offered as a PDF on his university page [[S]](https://smsf.cs.arizona.edu/~rts/tdbbook.pdf). The full treatment. Not read here.
- PostgreSQL 19 temporal tables: `WITHOUT OVERLAPS` keys and `UPDATE ... FOR PORTION OF` [[S]](https://www.postgresql.org/docs/19/ddl-temporal-tables.html). These cover valid time; record time stays your job.
- Simon Willison, git scraping [[S]](https://simonwillison.net/2020/Oct/9/git-scraping/) and `git-history`, which turns commits into SQLite [[S]](https://github.com/simonw/git-history). `git-history` 0.8, 2025-12-21, Apache-2.0 [P: PyPI].

The project already has the two clocks: `ts` (when it happened) and `seenAt` (when first seen). This extends them from events to every field.

### Lightest workable record

```json
{"id":"<hash>","e":"player:00-0036355","f":"injury.game_status","val":"Q","src":"nflverse-injuries",
 "seen":"2026-12-31T17:17:06Z","eff":"2026-12-30","pub":null,"run":"20261231T1717Z","method":"api"}
```

- `seen` is record time and never changes. `eff` is valid time as the source states it; empty when unknown, never guessed.
- `val` of null means "the source stopped asserting this".
- Give each field an explicit list of allowed names in one file. Free-form names are how entity-attribute-value tables rot.
- Keep confidence out of the row. It is a rule applied to source, field and age; storing it freezes an old rule. Store the rule's version with any published result.

### Queries (run on `node:sqlite` with seven hand-made rows; each returned the expected rows)

```sql
-- What did each source say, as known at :known?
SELECT * FROM (SELECT o.*, row_number() OVER (PARTITION BY e,f,src ORDER BY seen DESC, id DESC) rn
               FROM obs o WHERE seen <= :known) WHERE rn = 1;
-- Conflicts: wrap the query above, drop nulls, GROUP BY e,f HAVING count(DISTINCT val) > 1

-- Restatements: same source, same effective date, different value
SELECT * FROM (SELECT *, lag(val) OVER (PARTITION BY e,f,src,eff ORDER BY seen,id) prev FROM obs)
WHERE prev IS NOT NULL AND prev IS NOT val;
```

Three traps:
- **A restatement is not always a correction.** A player moving from Questionable to Out on one date is news; a final score changing from 21 to 20 is a correction. The field list must say which kind each field is.
- **A stale source is not a conflict.** Compare only values inside the field's freshness budget.
- **Two mirrors of one report are one source.** Give each source an `origin` and count distinct origins.

`BEFORE UPDATE` and `BEFORE DELETE` triggers enforce append-only inside the index (tested). The CI check on `data/obs/` is the control that matters.

A purpose-built bitemporal database, XTDB 2, exists under MPL-2.0 [[S]](https://github.com/xtdb/xtdb); its current version is not verified. It needs an always-on server. REJECT.

---

## 3. Storage

"Difficulty" is the effort to add it here (S/M/L).

| Option | Current version and date | License | Price | Diff. | Verdict |
|---|---|---|---|---|---|
| Git + NDJSON | in use | n/a | $0 | S | **ADOPT** as store of record |
| Python `sqlite3` | standard library | PSF / public domain | $0 | S | **ADOPT** to build the index |
| `node:sqlite` | Release candidate in 24.15+ and 26; active development in 22 | part of Node | $0 | S | **ADOPT** to read it, on Node 24+ |
| better-sqlite3 | 13.2.0, 2026-11-14 | MIT | $0 | S | REJECT |
| DuckDB (`@duckdb/node-api`, PyPI `duckdb`) | npm 2.0.1-r.2, 2026-12-21; PyPI 2.0.1, 2026-11-20 | MIT | $0 | S | **TEST**, offline only |
| Parquet | hyparquet 1.35.4, 2026-12-30 | MIT | $0 | S | **TEST**, season archive |
| GitHub Releases | n/a | n/a | $0 | S | **ADOPT** at season close |
| Cloudflare R2 | n/a | service | 10 GB free | M | REJECT now; next step for non-public raw data |
| PostgreSQL | 19, 2026-11-19 | PostgreSQL License | host cost | L | REJECT until triggered |
| TimescaleDB | 2.32.3 previous, 2.33.0-dev on main | Apache-2.0 + TSL | host cost | L | REJECT |
| Redis / Valkey | 8.6.10, 2026-12-08 / 9.1.5, 2026-12-09 | tri-license / BSD-3 | host cost | M | REJECT |
| DuckLake | 1.0, 2026-04-13 | MIT | $0 | M | REJECT |
| Delta Lake / Iceberg (Python) | deltalake 1.8.0, 2026-12-31 / pyiceberg 0.12.0, 2026-09-01 | Apache-2.0 | $0 | L | REJECT |
| Dolt | 2.0, 2026-05-11 | Apache-2.0 | free public hosting | M | REJECT (closest rival) |
| Turso / libSQL | `@tursodatabase/database` 0.8.4, 2026-11-20; `@libsql/client` 0.18.0, 2026-09-02 | MIT | free tier | M | REJECT |

### Notes

**SQLite.** Stability differs by Node line:
- Node 22: "1.1 - Active development", no flag needed since 22.13 [[P]](https://raw.githubusercontent.com/nodejs/node/v22.x/doc/api/sqlite.md). It printed an ExperimentalWarning here [M].
- Node 24.15+: "1.2 - Release candidate" [[P]](https://raw.githubusercontent.com/nodejs/node/v24.x/doc/api/sqlite.md). Node 26 says the same [[P]](https://raw.githubusercontent.com/nodejs/node/v26.x/doc/api/sqlite.md).
- Stable (2) only from the Node 27 alpha [[P]](https://raw.githubusercontent.com/nodejs/node/main/doc/api/sqlite.md).
- **Rename to plan for:** `DatabaseSync` is now a deprecated alias of `Database` in the 26 and main docs; the 24 docs still show only `DatabaseSync`. Use `const DB = sqlite.Database || sqlite.DatabaseSync`.

Building the index in Python avoids the experimental module altogether, and Python is already in the build. SQLite runs in-process with no network surface; use bound parameters.

**Node version.** Node 22 reaches end of life on 2027-04-30, 24 on 2028-04-30, 26 on 2029-04-30 [[P]](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json). CI pins 22, and `engines` says `>=18`, which is already out of support. Move CI and Render to one pinned version, 24 or 26, before April.

**better-sqlite3.** Mature, but a native dependency (27 MB installed [M]) that needs Node 22+. It would break the zero-dependency property for something Node and Python already do.

**DuckDB.** The best analysis tool on this list, and it reads NDJSON directly. On the same 500,000 rows [M]: as-of query over raw NDJSON 135 ms; over Parquet 14 ms; the Parquet file was 1.6 MB. It can stand in for the index in ad hoc work.
- Against it as a runtime: 95 MB installed [M] for a small free server (its memory limit is not verified).
- 2.0 changed the default file format, and older versions cannot open new files [[S]](https://duckdb.org/docs/2.0/operations_manual/migration). Never use a `.duckdb` file as an archive.
- The old `duckdb` npm package stops at 1.4.4; use `@duckdb/node-api`.
- 2.0 is a long-term-support line with end of life 2027-10-22 [[P]](https://raw.githubusercontent.com/duckdb/duckdb-web/main/_data/past_releases.csv).

**GitHub Releases.** Up to 1,000 assets per release, each under 2 GiB, no limit on total size or bandwidth [[P]](https://raw.githubusercontent.com/github/docs/main/content/repositories/releasing-projects-on-github/about-releases.md) [[P]](https://raw.githubusercontent.com/github/docs/main/data/variables/large_files.yml). With **immutable releases** on, assets cannot be modified or deleted and GitHub issues a signed attestation [[P]](https://raw.githubusercontent.com/github/docs/main/content/code-security/concepts/supply-chain-security/immutable-releases.md). That is free, independent proof that history was not edited. The whole release can still be deleted. Assets on a public repository are public.

**Cloudflare R2.** Free: 10 GB-month, 1 million Class A and 10 million Class B operations, no egress fee. Storage rises from $0.015 to $0.0185 per GB-month on 2027-01-01 for new subscriptions and 2027-03-15 for existing ones [[P]](https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/r2/pricing.mdx). It adds an account and a write credential. Its one clear use here is private raw answers that may be kept but not published.

**PostgreSQL.** Version 19 was released 2026-11-19 [[S]](https://www.postgresql.org/about/news/postgresql-19-released-3449/). The latest minor versions are not verified. It would add credentials, migrations, backups, a network dependency at build time and connection handling, for data that loads in one second. Free hosting:

| Host | Free tier | First paid tier |
|---|---|---|
| Neon | 1 GB per project, 100 CU-hours and 5 GB egress a month; idles after 5 minutes; suspended when used up; no expiry [[S]](https://neon.com/docs/introduction/plans) | Launch: usage only, $0.106 per CU-hour and $0.35 per GB-month, no minimum [[S]](https://neon.com/pricing) |
| Supabase | 500 MB; 2 active projects; 5 GB egress [[P]](https://raw.githubusercontent.com/supabase/supabase/master/apps/docs/content/guides/platform/billing-on-supabase.mdx). Paused after 1 week of inactivity [[P]](https://raw.githubusercontent.com/supabase/supabase/master/packages/shared-data/plans.ts) | Pro, from $25 a month [[P]](https://raw.githubusercontent.com/supabase/supabase/master/packages/shared-data/plans.ts) |
| Render | 1 GB; expires 30 days after creation, deleted after 14 more [[S]](https://render.com/docs/free) | From $6 a month plus $0.30 per GB [[S]](https://render.com/articles/managed-postgresql-pricing-2026) |

**TimescaleDB.** Code outside `tsl/` is Apache-2.0; code inside is under the Timescale License [[P]](https://raw.githubusercontent.com/timescale/timescaledb/main/LICENSE). It is built for high-rate time series; 3,500 rows a day is not one. Which features sit on each side is not verified.

**Redis and Valkey.** Redis 8 is offered under RSALv2, SSPLv1 or AGPLv3 [[P]](https://raw.githubusercontent.com/redis/redis/unstable/LICENSE.txt); Valkey is BSD-3 [[P]](https://raw.githubusercontent.com/valkey-io/valkey/unstable/COPYING). If a cache is ever needed, choose Valkey. With one server process, an in-memory object already does the job. Render's free instance has 25 MB and no persistence [[S]](https://render.com/docs/key-value).

**DuckLake, Delta, Iceberg.** They coordinate many writers over large object stores. This project has one writer and megabytes. DuckLake 1.0 is declared production-ready [[S]](https://ducklake.select/2026/04/13/ducklake-10/), but its catalog is one more piece of state to protect.

**Dolt.** The honest competitor: a MySQL-compatible database with commits, diffs and time travel, Apache-2.0 [[P]](https://raw.githubusercontent.com/dolthub/dolt/main/README.md), with free public hosting [[S]](https://www.dolthub.com/pricing). It loses because it versions *when a row was committed*. You still need `src`, `seen` and `eff`, so it replaces only the part git already does, and it adds a binary and a second host.

**Turso and libSQL.** Turso's own FAQ says its new engine replaces libSQL as the intended direction [[P]](https://raw.githubusercontent.com/tursodatabase/turso/main/README.md). Supabase announced it is acquiring Turso on 2026-10-02 [[S]](https://supabase.com/blog/supabase-is-acquiring-turso). Free tier: 5 GB, 500 million rows read a month. The first paid tier shows as both $4.99 (billed yearly) and $5.99 [[S]](https://turso.tech/pricing). Too much is moving to put a permanent record on it.

---

## 4. Pipeline

**None of these suits about 20 small sources with a single 3-hourly job.** The current adapters already have timeouts, retries, a circuit breaker and a last-good cache.

| Tool | Version, date | License | Hosted price | Diff. | Verdict and reason |
|---|---|---|---|---|---|
| BullMQ | 6.9.13, 2026-12-31 | MIT | needs Redis | M | REJECT: no jobs to queue |
| pg-boss | 12.44.0, 2026-12-31 | MIT | needs Postgres | M | REJECT; first choice if Postgres arrives |
| Debezium | 3.8.0.Final, 2026-12-17 [[S]](https://debezium.io/releases/) | Apache-2.0 (not verified today) | self-hosted | L | REJECT: it streams a *database's* changes, and the sources are web APIs |
| dlt | 1.34.0, 2026-12-22 | Apache-2.0 | free library | M | REJECT: 28 required packages and a rewrite of working Node adapters |
| Dagster | 1.13.35, 2026-12-18 | Apache-2.0 | Solo $10 a month plus usage [[S]](https://support.dagster.io/articles/3171123463-dagster-solo-and-starter-pricing-updates-may-2026) | L | REJECT: needs an always-on service |
| Prefect | 3.10.0, 2026-12-30 | Apache-2.0 | free Hobby: 5 deployments, 500 minutes [[S]](https://www.prefect.io/pricing) | M | REJECT: 56 required packages to replace cron |
| Airflow | 3.4.1, 2026-12-11 | Apache-2.0 | self-hosted | L | REJECT: same reason |
| dbt | `dbt` 2.0.20, 2026-12-15; `dbt-core` 1.12.8, 2026-12-02 | see below | free locally | M | REJECT: no warehouse |
| SQLMesh | 0.237.0, 2026-12-11 | Apache-2.0 | free | M | REJECT: no warehouse |

One Prefect page is reported to say Prefect acquired Dagster Labs in July 2026. I saw it only in a search summary: **not verified**.

**dbt licensing, since the names changed.** The full v2 distribution (`pip install dbt`) is free but proprietary: PyPI lists `LicenseRef-Proprietary` [[P]](https://pypi.org/pypi/dbt/json). The Apache-2.0 distribution is now "dbt OSS" [[S]](https://docs.getdbt.com/blog/comparing-dbt-and-dbt-oss), with source in the main repository [[P]](https://raw.githubusercontent.com/dbt-labs/dbt-core/main/README.md). The separate `dbt-fusion` repository is mostly Elastic License 2.0 [[P]](https://raw.githubusercontent.com/dbt-labs/dbt-fusion/main/LICENSES.md).

**SQLMesh** is now a Linux Foundation project [[P]](https://raw.githubusercontent.com/SQLMesh/sqlmesh/main/README.md).

**Adopt the pattern, not the tools:** a run manifest, idempotent writes, and named views in plain `.sql` files with tests. S.

---

## 5. Validation, quality, lineage, observability

| Tool | Version, date | License | Price | Diff. | Verdict and reason |
|---|---|---|---|---|---|
| `lib/contract.js` | in use | own code | $0 | S | **ADOPT**: extend with a check per adapter and per observation |
| JSON Schema as a *document* | n/a | open spec | $0 | S | **TEST**: one file for the observation format, readable by Node and Python |
| Ajv | 8.21.0, 2026-12-26 | MIT | $0 | S | TEST in CI only; 4 dependencies |
| Valibot | 1.6.0, 2026-12-04 | MIT | $0 | S | REJECT now; second choice if a runtime library is wanted |
| Zod | 4.6.7, 2026-10-12 | MIT | $0 | S | REJECT: its main gain is TypeScript types, and this is plain JavaScript |
| Great Expectations | 1.25.0, 2026-11-12 | Apache-2.0 | free library | L | REJECT: 25 required packages for checks that are short SQL queries |
| Pandera | 0.37.1, 2026-12-17 | MIT | $0 | M | REJECT: validates dataframes; the build has none |
| Soda Core | 4.35.0, 2026-12-15 | Elastic 2.0 on GitHub, "Proprietary" on PyPI | hosted price not verified | M | REJECT: no longer open source |
| OpenLineage | Python client 1.56.0, 2026-12-10 | Apache-2.0 | $0 | M | REJECT the tool; borrow its run, job and dataset vocabulary |
| Marquez | 0.50.0, 2024-10-23 | Apache-2.0 | self-hosted | L | REJECT: no newer release in its changelog in over two years |
| OpenTelemetry JS | SDK 0.303.0, 2026-12-16; API 1.10.0 | Apache-2.0 | needs a backend | M | REJECT: 24 dependencies to trace one process |
| Sentry | `@sentry/node` 11.30.0, 2026-12-29 | SDK MIT; server FSL-1.1 | see below | S | REJECT now |
| Healthchecks.io | hosted | BSD-3 server | free for 20 jobs | S | **ADOPT** |
| Better Stack | hosted | proprietary | see below | S | REJECT: duplicate |

License links: Soda [[P]](https://raw.githubusercontent.com/sodadata/soda-core/main/LICENSE), Sentry [[P]](https://raw.githubusercontent.com/getsentry/sentry/master/LICENSE.md), Healthchecks [[P]](https://raw.githubusercontent.com/healthchecks/healthchecks/master/LICENSE). Marquez changelog [[P]](https://raw.githubusercontent.com/MarquezProject/marquez/main/CHANGELOG.md).

**Healthchecks.io is the best value here.** The most dangerous failure is a job that never starts, and nothing inside the repository can report that. Free plan: 20 jobs, 100 log entries each; Business $20 a month, free on request for open-source projects [[S]](https://healthchecks.io/pricing/).
- Setup: one `curl` in each of five workflows, with the address kept as a repository secret [[S]](https://healthchecks.io/docs/github_actions/). Send only the ping, no payload.
- Grace: start at 3 h for the 3-hourly jobs, because GitHub delays schedules, then tighten from observed timings.
- It needs an account, so it is the owner's decision.

**Sentry.** The Developer plan is free for one user, with 5,000 errors a month per a Sentry product page [[S]](https://sentry.io/product/error-monitoring/) and one cron and one uptime monitor [[S]](https://docs.sentry.io/pricing/). Team shows as $26 (annual) and $29 (monthly) [[S]](https://sentry.io/pricing/). Reconsider if page errors go unnoticed. Error reports can carry visitor data, so scrub them.

**Better Stack.** Free for personal projects: 10 monitors and heartbeats combined; extra heartbeats from $17 a month for 10 [[S]](https://betterstack.com/pricing.md).

**Anomaly detection: do not add machine learning.** Use fixed rules on the manifests: record count under 50% of the 14-day median; unchanged payload hash for longer than the source's normal cadence; a source missing for 3 runs; more than 20% of a field's values changing in one run; any final score changing. The starting numbers are judgments. Tune them on the 109 stored versions before alerting.

---

## 6. Backend

| Option | Version, date | License | Diff. | Verdict and reason |
|---|---|---|---|---|
| Node `http` | in use | part of Node | none | **ADOPT**: keep |
| Hono | 5.0.7, 2026-12-30 | MIT | S | REJECT now; first choice if routes pass about 25 or move to an edge host. No dependencies; needs Node 22.12+ |
| Fastify | 5.12.10, 2026-12-15 | MIT | M | REJECT: 15 dependencies |
| NestJS | 12.8.0, 2026-12-29 | MIT | L | REJECT: structure for large teams, built around TypeScript |
| FastAPI | 0.170.9, 2026-12-31 | MIT | L | REJECT: a second server language; the engine is JavaScript |

Framework speed is irrelevant at this traffic. Cold starts and upstream waits dominate. No framework benchmark was run.

---

## 7. Hosting facts that matter

**Render free web service** [[S]](https://render.com/docs/free)
- Sleeps after 15 minutes without traffic; waking takes about a minute.
- Local files are lost on redeploy, restart or sleep, and no disk can be attached.
- 750 instance hours a month per workspace.
- Always-on starts at $7 a month [[S]](https://render.com/hosting/nodejs); a disk is $0.25 per GB.
- The bandwidth allowance is not verified.
- **Consequence:** the server can never be the place where history is recorded.

**GitHub Actions schedules**
- Runs can be delayed at busy times, especially on the hour, and "some queued jobs may be dropped" [[P]](https://raw.githubusercontent.com/github/docs/main/data/reusables/actions/schedule-delay.md).
- In a public repository, schedules are disabled after 60 days without repository activity [[P]](https://raw.githubusercontent.com/github/docs/main/content/actions/reference/workflows-and-actions/events-that-trigger-workflows.md). The data commits probably count as activity, but the page does not say so for commits made by the workflow's own token: not verified. If the fetch breaks in the off-season, the commits stop and the clock starts. The Healthchecks alert covers this.
- Standard runners are free for public repositories [[P]](https://raw.githubusercontent.com/github/docs/main/content/billing/concepts/product-billing/github-actions.md). Making the repository private would end that.

**Action pinning: the advice has changed**
- GitHub now recommends a **workflow lockfile** (`.github/workflows/actions.lock`, made by `gh actions-lock`) as the strongest protection, ahead of pinning to commit SHAs [[P]](https://raw.githubusercontent.com/github/docs/main/content/actions/concepts/security/workflow-dependency-lockfiles.md). The format is still marked `v0.0.3`. Where it cannot be used, pin to full SHAs [[P]](https://raw.githubusercontent.com/github/docs/main/content/actions/reference/security/secure-use.md).
- All five workflows use movable tags. Four have `contents: write`, and three read repository secrets.

**Outdated actions**
- GitHub removed Node 20 from its runners on 2026-09-23 and runs JavaScript actions on Node 24 by default [[S]](https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/).
- `actions/checkout@v4` [[P]](https://raw.githubusercontent.com/actions/checkout/v4/action.yml) and `actions/setup-node@v4` [[P]](https://raw.githubusercontent.com/actions/setup-node/v4/action.yml) still declare `node20`. Today's scheduled runs did commit, so nothing is broken now, but the combination is not what those versions declare.
- Checkout v7 declares `node24` [[P]](https://raw.githubusercontent.com/actions/checkout/v7/action.yml). Upgrade and lock in one change.

---

## 8. Suggested order

| Step | Work | Diff. | Success measure |
|---|---|---|---|
| 1 | Upgrade and lock actions; one pinned Node version | S | No action declares node20; lockfile present |
| 2 | Healthchecks pings (owner opens the account) | S | A deliberately skipped run alerts within the grace period |
| 3 | Field list, observation format, run manifests | M | Every run and source has a manifest, failures included |
| 4 | Observation writer beside today's snapshot | M | Rebuilding state from the log equals `latest.json` for tracked fields on 14 straight days |
| 5 | Replay the 109 committed versions | S | Row counts reported; rows marked as backfill |
| 6 | Index, conflict and restatement queries | M | Fixtures with known answers pass; build under 10 s |
| 7 | CI rule: existing `data/obs/` files are read-only | S | A test commit that edits one fails |
| 8 | Season archive as an immutable release | S | Restored archive matches its hashes |

Step 4 runs beside the current snapshot and replaces nothing, so it can be reverted by deleting one call.

## 9. Confidence and open questions

- **High:** keep git and SQLite; reject orchestration, lakehouse and streaming tools; Render's disk cannot hold history.
- **Medium:** yearly volume (40 days of in-season data; the off-season should be quieter); the 60-second trigger is an extrapolation.
- **Low until opened on the vendor's page:** every [S] price.

Open:
1. Which sources' terms allow *permanent* public storage of every observed value? This decides what may enter the log and was not part of this task.
2. Does the owner accept a Healthchecks.io account?
3. Does `gh actions-lock` work for this repository's plan? Not tested.
4. Loading 500,000 rows used about 400 MB of memory because the test read the whole file at once. The real loader must stream.
