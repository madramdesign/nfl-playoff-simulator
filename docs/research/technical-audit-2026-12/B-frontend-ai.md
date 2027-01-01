# Frontend, AI, statistics and tooling research

Accessed 2026-12-31. Research only; nothing in the repository was changed. Checkout: `cb355d1`.

**How to read this.** Versions, dates and licences come from each registry's JSON (linked per row). *Sizes marked KB min/gz are my own measurements*: esbuild 0.28.2, minified, ES2020, `gzip -9`, no source maps. *Install times* are my own `pip install` runs in this container on Python 3.13; GitHub runners will differ. "Not verified" means I could not confirm it. Diff. = difficulty.

## 1. What matters

1. **Keep the page dependency-free.** It is 1,712 KB, 374 KB gzipped (measured). ECharts alone is 383 KB gzipped. No library solves a problem the page has today.
2. **Type-check the existing JavaScript.** It costs no page bytes, runs in under a second, and found 19 server-side errors to triage.
3. **Update the MCP server to the 2026-07-28 revision.** It still works through fallback; it is two revisions behind.
4. **Limit agent tools.** All 12 `.claude/agents` files omit `tools`, so every agent inherits every tool, including any connected mail, store or deployment connector.
5. **Statistics are limited by data, not libraries.** 272 regular-season games a year cannot separate two good models. Penalised logistic regression and Bayesian pooling fit; boosted trees and forecasting toolkits do not.
6. **No LLM feature is recommended yet.** If one is wanted later, model cost is small. The risk is untrusted headline text and unproven facts.

### Suggested order

| Step | Action | Depends on | Effort | Success measure |
|---|---|---|---|---|
| 1 | `tools:` on the 12 agents; permission rules and one hook | Nothing | S | Researcher and QA agents cannot reach mail, store or deployment tools |
| 2 | `tsc --checkJs` over `lib`, `mcp`, `server.js` in CI | Triage of 19 errors | S | Zero errors, build fails on a new one |
| 3 | MCP dual-era support | Nothing | S-M | `server/discover` answers; old handshake tests still pass |
| 4 | Playwright smoke suite | CI step | M | Static and served page load with no console errors |
| 5 | Measure, then add `content-visibility` | Step 4 | S | Lower first-layout time on a throttled profile |
| 6 | Pinned research requirements; paired bootstrap in `evaluate.py` | Leakage-safe dataset | S-M | Each accepted factor has an interval that excludes zero |
| 7 | Written brief (optional) | Provenance, conflict detection, owner's decision | M | Every sentence maps to a fact id |

## 2. Frontend

| Item | Purpose | Benefit here | Fits the project? | Version, last release, licence, price | Diff. | Performance / size | Security | Verdict and reason |
|---|---|---|---|---|---|---|---|---|
| TanStack Query core | Fetch cache, retries, refetch | Little: `02-poll.js` already does one endpoint with backoff, breaker, hidden-tab pause | Core is framework-free, can be bundled and inlined | 5.109.0, 2026-12-27, MIT, free ([npm](https://registry.npmjs.org/@tanstack/query-core)) | M | 46.2 KB min / 13.6 KB gz | New supply chain | **REJECT**: one endpoint, about 80 working lines already do this |
| TanStack Table core | Headless sort/filter/group | Some for the free-agent pool table | Framework-free, inlinable; you still write all rendering | 9.3.8, 2026-12-25, MIT, free ([npm](https://registry.npmjs.org/@tanstack/table-core)) | M | 117.1 KB min / 32.9 KB gz (everything exported) | New supply chain | **REJECT**: 9.x is a recent major; sort and filter already exist |
| TanStack Virtual core | Render only visible rows | Some for long lists | Framework-free, inlinable | 3.22.5, 2026-12-31, MIT, free ([npm](https://registry.npmjs.org/@tanstack/virtual-core)) | M | 46.9 KB min / 13.4 KB gz | Rows not in the DOM are lost to find-in-page | **REJECT**: try `content-visibility` first (0 KB) |
| Apache ECharts | Full chart suite | Rich charts | Inlinable but very heavy | 6.1.0, 2026-05-19, Apache-2.0, free ([npm](https://registry.npmjs.org/echarts)) | M | Full 1,142 KB / 383 KB gz; line+bar+SVG only 546 KB / 188 KB gz | Option objects can carry HTML tooltips: escape feed text | **REJECT**: would double the compressed page |
| Recharts | React charts | None | Needs React | 3.11.3, 2026-11-29, MIT, free ([npm](https://registry.npmjs.org/recharts)) | L | 644 KB / 191 KB gz with React | New supply chain | **REJECT**: brings a framework |
| D3 modules (scale, shape, array) | Scales, paths, bisect | Only if a new chart needs curves, log or time scales | Best library fit: pure functions, inlinable | d3 7.9.2, d3-scale 4.0.3, d3-shape 3.2.1, d3-array 3.2.5, all 2026-11-03, ISC, free ([npm](https://registry.npmjs.org/d3), [npm](https://registry.npmjs.org/d3-scale), [npm](https://registry.npmjs.org/d3-shape), [npm](https://registry.npmjs.org/d3-array)) | S | Subset 48.1 KB / 15.2 KB gz; all of d3 284 KB / 95 KB gz | Pure computation, low risk | **TEST**, only when a named chart needs it. Vendor a pinned file; do not adopt all of d3 |
| Observable Plot | Grammar of graphics | Quick offline exploration | Inlinable, heavy | 0.6.19, 2026-11-05, ISC, free ([npm](https://registry.npmjs.org/@observablehq/plot)) | M | 388 KB / 132 KB gz | As D3 | **REJECT** in the page; fine in a throwaway notebook |
| uPlot | Fast canvas time series | Only for thousands of points | Inlinable; canvas output needs its own text alternative | 1.6.32, 2025-03-14, MIT, free ([npm](https://registry.npmjs.org/uplot)) | S | 52.5 KB / 23.2 KB gz, plus CSS | Low | **REJECT** now: charts have tens to hundreds of points. No release in 21 months |
| MapLibre GL | WebGL tile maps | None: 32 fixed nodes on an SVG map | Poor: needs a separate worker file, tiles from another host, and the CSP allows only `connect-src 'self'` | 6.23.1, 2026-12-21, BSD-3-Clause, free; tile hosting separate ([npm](https://registry.npmjs.org/maplibre-gl)) | L | 1,040 KB / 275 KB gz, plus a 507 KB worker | Wider CSP, third-party tile calls | **REJECT**: confirms the existing 'not suitable' decision |
| deck.gl | Large GPU data layers | None | Poor | 10.0.0, 2026-12-25 (six-day-old major), MIT, free ([npm](https://registry.npmjs.org/deck.gl)) | L | 1,971 KB / 563 KB gz (core + two layers) | Large tree | **REJECT** |
| WebGL / WebGPU by hand | GPU drawing/compute | None: 32 nodes; simulation already runs in a Web Worker | WebGL2 widely available; WebGPU not Baseline | Browser standard, free. WebGPU baseline=false; no Firefox support listed ([web-features 3.51.0](https://registry.npmjs.org/web-features)) | L | Not benchmarked | GPU fingerprinting surface | **REJECT**: no workload |
| Polling (current) | Live updates | Works, fails silently on the static page | Yes, built | In repo | - | One request each 20-30 s, paused when hidden | Same-origin only | **KEEP** (ADOPT) |
| Server-sent events | Server pushes updates | Seconds sooner in live games, but upstream sources are themselves polled | Possible with node:http; absent on static page, so polling stays too | Browser standard, free, widely available since 2022-07 ([web-features 3.51.0](https://registry.npmjs.org/web-features)) | M | Holds a socket per tab; 6-connection limit per browser and domain without HTTP/2 ([MDN](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/server-sent_events/using_server-sent_events/index.md)) | Needs connection caps | **REJECT** now; reconsider only if a push source exists |
| WebSocket | Two-way stream | None: the page never sends | node:http has no built-in server side; needs a library or hand framing | Browser standard, free ([web-features 3.51.0](https://registry.npmjs.org/web-features)) | M-L | As SSE | Origin checks are your job | **REJECT** |
| PWA: manifest + service worker | Install, offline shell | Modest: the page already embeds a snapshot. Risk: serving an old build as if current | Optional extra files beside the page; page must work without them. Not available from `file:` | Service workers widely available; manifest not Baseline ([web-features 3.51.0](https://registry.npmjs.org/web-features)). Hand-written is enough; workbox-build 7.4.1, 2026-05-04, MIT, 37 dependencies ([npm](https://registry.npmjs.org/workbox-build)) | M | Network-first for the HTML adds no page weight | A bad worker persists on users' devices; needs a kill switch | **TEST** late (experimental): after freshness work, network-first only |
| Web push | Alerts when closed | Injury or final alerts | Needs a stored subscription per user, keys, an always-on server. iOS from 16.4 | Push widely available ([web-features 3.51.0](https://registry.npmjs.org/web-features)). `web-push` 4.0.0, 2026-11-06, MPL-2.0, free ([npm](https://registry.npmjs.org/web-push)) | L | Small | Stores personal endpoints and a private key | **REJECT**: one user, no store, and the project avoids holding personal data |
| TypeScript checking of plain JS | Finds type errors with no rewrite | High: contracts and fabric gain a CI check | Yes: dev-only, nothing reaches the page | TypeScript 7.1.2, 2026-12-17, Apache-2.0, free ([npm](https://registry.npmjs.org/typescript)); `@types/node` 26.6.12, 2026-12-10, MIT ([npm](https://registry.npmjs.org/@types/node)) | S for server/lib/mcp; M for the page | My run: 0.29 s over `lib/`, `mcp/`, `server.js` | Dev dependency only: pin it | **ADOPT**: 19 errors in the server side (1 an artefact of my copy), 371 in `src/universe`, mostly build-time globals needing one declarations file |
| CSS `content-visibility: auto` | Skip layout of off-screen blocks | Feed, pool, history lists | Yes: one CSS rule plus `contain-intrinsic-size` | Browser standard, free. Newly available 2025-09-15; Safari from 26 ([web-features 3.51.0](https://registry.npmjs.org/web-features)) | S | 0 KB; gain not measured here | None. Skipped content stays searchable and focusable ([MDN](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/properties/content-visibility/index.md)) | **ADOPT** after a before/after measurement; older browsers simply ignore it |

**Notes**
- The chance that a library removes code is small: charts are hand-written SVG (`19-linechart.js` is 13 KB of source).
- A vendored library changes the CSP hash automatically, because `server.js` hashes each inline script. It also becomes the owner's job to update.
- `src/universe` errors were 371 on concatenated files without the page's globals (`D`, `GAMES`, `MODE`, `TM`). They are not 371 bugs. Start with the server side.

## 3. MCP: what the hand-written server should know

**Current revision: 2026-07-28**, after 2025-11-25 ([changelog](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx)). The draft since then has only minor items ([draft](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/draft/changelog.mdx)). The server supports 2025-06-18, 2025-03-26 and 2024-11-05.

| Change in 2026-07-28 | Our server now | Needed |
|---|---|---|
| `initialize` handshake removed; version and capabilities travel in each request's `_meta` | Requires nothing before calls; ignores `_meta` | Read `_meta`; reject unknown versions with `-32022` and a `supported` list |
| `server/discover` is mandatory | Tested: returns `-32601` | Add it |
| Every result carries `resultType` | Absent | Add `"complete"` |
| `ttlMs` and `cacheScope` required on `server/discover` and `tools/list` | Absent | Add both |
| `ping` removed | Answers it | Keep for old clients only |
| Tool order should be deterministic | Appears fixed (static list) | Add a test |
| Roots, Sampling, Logging deprecated | Not used | None |
| Sessions, SSE resumability, HTTP headers changed | stdio only | None |

- **It is not broken.** A client supporting both eras probes `server/discover` and falls back to `initialize` on any unrecognised error. A client supporting only the new era fails ([compatibility matrix](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/versioning.mdx), [stdio rules](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx)).
- **Claude Code does this.** From v2.1.323 it asks stdio servers for 2026-07-28 and otherwise uses the earlier handshake; `MCP_PROTOCOL_NEGOTIATION=legacy` opts out ([docs](https://code.claude.com/docs/en/mcp)).
- **A real hazard today.** I sent a 2026-07-28 `tools/call` with no handshake and the server answered it under old rules. The spec warns about exactly this. Version checking fixes it.
- **2025-11-25** asked servers to return input-validation errors as tool errors ([changelog](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/changelog.mdx)). The server already does.
- **Recommendation:** go dual-era. Keep `initialize`, add `2025-11-25` after checking it, and serve requests with new-style `_meta` under the new rules. Estimated tens of lines (my judgement).
- **SDK v1** gets fixes for at least six months after 2026-07-27, so do not start on it ([README](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/README.md)).

## 4. AI

| Item | Purpose | Benefit here | Fits the project? | Version, last release, licence, price | Diff. | Performance / size | Security | Verdict and reason |
|---|---|---|---|---|---|---|---|---|
| LangGraph | Stateful agent graphs | None: no LLM (DEC-009) | Python or npm runtime; both break the no-dependency rule | JS 1.8.2 and Python 1.3.6, both 2026-12-22, MIT, library free ([npm](https://registry.npmjs.org/@langchain/langgraph), [PyPI](https://pypi.org/pypi/langgraph/json)) | L | Extra service | More tools reachable by a model | **REJECT**: a graph engine for zero agents |
| LlamaIndex | Document retrieval | None: data is structured JSON | As above | Python 0.14.26, 2026-11-13, MIT ([PyPI](https://pypi.org/pypi/llama-index/json)); JS 0.12.1, 2025-12-02, over a year old ([npm](https://registry.npmjs.org/llamaindex)) | L | Extra service | As above | **REJECT** |
| MCP server (existing) | Tools for the owner's agents | High and already built | Yes, hand-written, no dependencies | In repo; spec free | S-M to update | Small | Read-only, fixed addresses | **ADOPT**: keep it, add the 2026-07-28 revision (section 3) |
| MCP TypeScript SDK | Official server library | Would track spec changes for you | Works in Node; adds the first runtime dependencies | v2 `@modelcontextprotocol/server` 2.6.0, 2026-12-17, Apache-2.0, 3 deps ([npm](https://registry.npmjs.org/@modelcontextprotocol/server)); v1 `sdk` 1.32.3, 2026-12-17, MIT, 17 deps ([npm](https://registry.npmjs.org/@modelcontextprotocol/sdk)) | M | Not measured | New supply chain | **REJECT** now: the server is about 130 lines. Revisit if HTTP, auth or tasks are needed |
| MCP conformance / inspector | Test a server against the spec | Checks the update above | Run from outside the repo | conformance 0.2.0, 2026-12-17, MIT ([npm](https://registry.npmjs.org/@modelcontextprotocol/conformance)); inspector 2.21.0, 2026-12-26, licence in file, not read ([npm](https://registry.npmjs.org/@modelcontextprotocol/inspector)) | S | Dev only | Runs npm code locally | **TEST** conformance once, during the update. Whether it covers stdio servers: not verified |
| MCP registry | Public listing | None: private local tool | Not needed | Still described as preview in its README; API freeze v0.1 ([README](https://raw.githubusercontent.com/modelcontextprotocol/registry/main/README.md)); free | S | - | Publishes the server's existence | **REJECT** |
| pgvector | Vectors in Postgres | None: no Postgres, no corpus | Needs a database | Extension 1.0.0, 2026-12-08 ([changelog](https://raw.githubusercontent.com/pgvector/pgvector/master/CHANGELOG.md)); extension licence not verified; Python client 0.5.1, MIT ([PyPI](https://pypi.org/pypi/pgvector/json)) | L | - | Database to secure | **REJECT**; the first choice if Postgres ever arrives |
| sqlite-vec | Vectors in SQLite | None today | Would suit a local file | 0.1.9, 2026-03-31, MIT or Apache, free ([npm](https://registry.npmjs.org/sqlite-vec)); README says pre-v1, expect breaking changes ([README](https://raw.githubusercontent.com/asg017/sqlite-vec/main/README.md)) | M | Small | Native extension | **REJECT** now; text search (SQLite FTS) comes first |
| Chroma, Qdrant client, LanceDB, FAISS | Vector stores | None | Extra service or large wheel | chromadb 1.5.9, 2026-05-05, Apache ([PyPI](https://pypi.org/pypi/chromadb/json)); qdrant-client 1.21.0, 2026-12-21, Apache-2.0 ([PyPI](https://pypi.org/pypi/qdrant-client/json)); lancedb 0.42.1, 2026-11-30, Apache ([PyPI](https://pypi.org/pypi/lancedb/json)); faiss-cpu 1.16.1, 2026-12-04, MIT ([PyPI](https://pypi.org/pypi/faiss-cpu/json)). Hosted prices not verified | L | Wheels 23, 0.5, 90, 20 MB | More services | **REJECT**: a few thousand short headlines need no vector index |
| Embedding models | Semantic similarity | Maybe headline clustering | Offline only | Anthropic has none and points to Voyage; `voyage-4-nano` is open-weight, Apache 2.0 ([Claude docs](https://platform.claude.com/docs/en/build-with-claude/embeddings)); price not verified. fastembed 0.10.1, 2026-12-30, Apache-2.0 ([PyPI](https://pypi.org/pypi/fastembed/json)); sentence-transformers 6.3.0, 2026-11-11, Apache-2.0 ([PyPI](https://pypi.org/pypi/sentence-transformers/json)) | M | Model size not verified | Sends headlines out if hosted | **REJECT** until the rule-based clusters are shown to miss duplicates on a labelled sample |
| Ollama | Local LLM runner | Key-free brief on the owner's machine | Not on the static page or hosted server | MIT ([licence](https://raw.githubusercontent.com/ollama/ollama/main/LICENSE)); server version not verified; Python client 0.6.5, 2026-12-03 ([PyPI](https://pypi.org/pypi/ollama/json)). Software free; model licences vary | M | Depends on owner's hardware: not verified | Text stays local; injection risk unchanged | **TEST** only if the owner wants a brief with no API bill |
| llama.cpp | Same, lower level | As Ollama | As Ollama | MIT ([licence](https://raw.githubusercontent.com/ggml-org/llama.cpp/master/LICENSE)); version not verified; Python binding 0.3.38, 2026-11-23, no wheel ([PyPI](https://pypi.org/pypi/llama-cpp-python/json)) | L | As above | As above | **REJECT**: more work, same result |
| Claude API, called directly | Written brief over computed facts | Optional | Server or CI only, never in the page | Prices in section 4. A plain HTTPS call needs no library; SDK 1.25.0, 2026-12-22, licence Apache-2.0 per npm ([npm](https://registry.npmjs.org/@anthropic-ai/sdk)) | M | Network call per brief | Key handling, untrusted headlines | **TEST** only after provenance and conflict checks exist and the owner reverses DEC-009 |
| Claude Agent SDK | Claude Code as a library | None: a brief needs no file or shell tools | Heavy; runs the Claude Code binary | npm 0.3.358, 2026-12-24 ([npm](https://registry.npmjs.org/@anthropic-ai/claude-agent-sdk)); Python 0.2.205, 158 MB wheel ([PyPI](https://pypi.org/pypi/claude-agent-sdk/json)). Commercial Terms; API key for products ([docs](https://code.claude.com/docs/en/agent-sdk/overview)) | L | Large | Brings file and shell tools near untrusted text | **REJECT** |
| Subagent `tools:` limits | Least privilege | High: see section 5 | Yes: one line in each file | Built into Claude Code, free ([docs](https://code.claude.com/docs/en/sub-agents)) | S | None | Improves it | **ADOPT**: all 12 definitions omit `tools`, so each inherits everything |
| Claude Code hooks | Deterministic guardrails | Block edits to `public/index.html` and snapshots; run tests | Yes: committed settings plus a small script | Built in, free ([docs](https://code.claude.com/docs/en/hooks)) | S | Runs per matching call | Runs as you. Exit 2 blocks; exit 1 does not | **ADOPT** one hook. Use permission deny rules as the actual enforcement, as the docs advise |
| Claude Code skills | Reusable procedures | 'Add a data source', 'refresh', 'backtest' checklists | Yes: `.claude/skills/` | Built in, free ([docs](https://code.claude.com/docs/en/plugins)) | S | Name and description loaded each turn | Low | **TEST**: move long procedures out of `CLAUDE.md` |

**Verified Claude API prices** per million tokens, from the [official page](https://platform.claude.com/docs/en/about-claude/pricing). Other vendors: not verified.

| Model | Input | Output | One brief a day, 30 days* |
|---|---|---|---|
| Small Claude model (prompts to 100,000 tokens) | $0.10 | $0.50 | $0.08 |
| Mid-size Claude model | $2 | $10 | $1.65 |
| Large Claude model | $4 | $20 | $3.30 |

*My arithmetic, assuming 20,000 input and 1,500 output tokens a brief, no caching or batch discount. The page says batch is half price, there is no free tier, and the minimum purchase is $5. Max and Ultra plans include $100 and $200 of monthly API credits; Free and Pro do not ([docs](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)). The owner's plan was not checked.

## 5. Security for agents reading feed text

Relevant now: headlines, injury notes and curated news already reach the owner's agents through the MCP server.

| Guidance | Source | Apply here |
|---|---|---|
| It is unclear whether fool-proof prevention exists; limit the impact | [OWASP LLM01](https://raw.githubusercontent.com/OWASP/www-project-top-10-for-large-language-model-applications/main/2_0_vulns/LLM01_PromptInjection.md) | Assume a headline can steer a model; make that harmless |
| Least privilege; code holds the tokens, not the model | OWASP LLM01 | No key or write tool in any process that reads feeds |
| Segregate and mark untrusted content | OWASP LLM01 | Say in the MCP `instructions` and tool descriptions that titles are third-party text |
| Fewest, narrowest tools; avoid open-ended shell or fetch tools | [OWASP LLM06](https://raw.githubusercontent.com/OWASP/www-project-top-10-for-large-language-model-applications/main/2_0_vulns/LLM06_ExcessiveAgency.md) | `tools:` on every agent; the MCP server already has no fetch tool |
| Human approval for high-impact actions; enforce outside the model | OWASP LLM06 | Branch protection and permission rules, not prompt wording |
| Treat every tool response as untrusted, even from approved servers; filters cannot prove text safe | [OWASP MCP cheat sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/MCP_Security_Cheat_Sheet.md) | Applies to our own server's answers |
| Review source, verify packages, watch for changed tool descriptions | OWASP MCP cheat sheet | Pin versions; never `npx ...@latest` |
| Put untrusted text only in tool results, JSON-encoded; do not put your own instructions there | [Claude docs](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks) | The JSON envelope already fits |

**Specific to this repository**
- **Agents:** `tools` omitted means inherit all ([docs](https://code.claude.com/docs/en/sub-agents)). Suggested: researcher gets Read, Grep, Glob, WebSearch, WebFetch; QA and red-team get Read, Grep, Glob, Bash. `isolation: worktree` separates files; it is not a permission limit.
- **Bash is broad.** An agent holding it can still reach the network and git. Pair it with permission rules.
- **`.mcp.json`:** non-interactive runs and most cloud sessions load project servers without asking ([docs](https://code.claude.com/docs/en/mcp)). Keep it uncommitted, or list only our own read-only server.
- **Hooks:** exit code 1 does not block. Use exit 2 ([docs](https://code.claude.com/docs/en/hooks)).
- **If a brief is built:** pass facts by id, give the model no tools, require JSON output with ids, reject any number or id not in the input, and show it as generated text. Add test headlines containing instructions.

## 6. Statistics and machine learning

| Item | Purpose | Benefit here | Fits the project? | Version, last release, licence, price | Diff. | Performance / size | Security | Verdict and reason |
|---|---|---|---|---|---|---|---|---|
| numpy | Arrays | Already used by 4 offline scripts | Yes, offline only | 2.6.0, 2026-12-28, BSD-3-Clause; needs Python >=3.12 ([PyPI](https://pypi.org/pypi/numpy/json)) | S | 1 s, 72 MB | Low | **ADOPT** a pinned `requirements-research.txt`; the version used is recorded nowhere today |
| scikit-learn | Logistic, isotonic, CV | Penalised logistic and calibration baselines | Offline; Python >=3.12 | 1.10.0, 2026-12-09, BSD-3-Clause ([PyPI](https://pypi.org/pypi/scikit-learn/json)) | S | 3 s, 222 MB with scipy | Do not load pickles you did not make | **TEST** first: right size for this data |
| statsmodels | Regression with standard errors | Says whether a factor's effect is distinguishable from noise | Offline | 0.15.0, 2026-08-27, BSD-3-Clause ([PyPI](https://pypi.org/pypi/statsmodels/json)) | S | 4 s, 281 MB | Low | **TEST** alongside scikit-learn |
| PyMC | Bayesian models | Team strength over time with honest uncertainty; partial pooling suits small samples | Offline; Python >=3.12 | 6.5.1, 2026-12-19, Apache-2.0 ([PyPI](https://pypi.org/pypi/pymc/json)) | L | 6 s, 455 MB; sampling time not measured | Low | **TEST** later: best conceptual fit, after the leakage-safe dataset exists |
| NumPyro | Same on JAX | As PyMC, faster in principle (not benchmarked) | Offline | 0.23.0, 2026-12-22, Apache ([PyPI](https://pypi.org/pypi/numpyro/json)) | L | Not measured | Low | **REJECT**: choose one; PyMC is easier to read |
| LightGBM | Boosted trees | Only at play level (tens of thousands of rows a season) | Offline | 4.7.0, 2026-07-18; licence field empty on PyPI, so not verified ([PyPI](https://pypi.org/pypi/lightgbm/json)) | M | 2 s, 195 MB | Low | **REJECT** for game winners; **TEST** only for an in-game model on play-by-play |
| XGBoost | Boosted trees | As LightGBM | Offline | 3.5.0, 2026-12-21, Apache-2.0 ([PyPI](https://pypi.org/pypi/xgboost/json)) | M | 65.5 MB wheel | Low | **REJECT**: second copy of the same idea |
| CatBoost | Boosted trees | As LightGBM | Offline | 1.2.10, 2026-02-18, Apache-2.0 ([PyPI](https://pypi.org/pypi/catboost/json)) | M | 97.1 MB wheel | Low | **REJECT** |
| statsforecast (Nixtla) | Many univariate series | None: win chances are not a series | Offline | 2.1.1, 2026-07-16, Apache-2.0 ([PyPI](https://pypi.org/pypi/statsforecast/json)) | M | Not measured | Low | **REJECT** |
| Darts | Forecasting toolkit | None | Offline | 0.48.1, 2026-10-16, Apache-2.0 ([PyPI](https://pypi.org/pypi/darts/json)) | M | 6 s, 611 MB | Low | **REJECT** |
| Prophet | Seasonal trends | None: 17 weekly points a team | Offline | 1.6.0, 2026-12-10, MIT ([PyPI](https://pypi.org/pypi/prophet/json)) | M | 11.9 MB wheel | Low | **REJECT** |
| Brier, log loss, reliability | Score probabilities | Built already (`calibration.py`, `evaluate.py`) | Yes, standard library | In repo | S | None | None | **KEEP** and add paired bootstrap intervals |
| MAPIE / conformal prediction | Intervals with coverage | Margin and total intervals, not win/lose | Offline | 1.6.0, 2026-10-19, BSD-3-Clause ([PyPI](https://pypi.org/pypi/mapie/json)); crepes 0.9.1, 2026-06-12, BSD ([PyPI](https://pypi.org/pypi/crepes/json)) | M | 2 s, 224 MB | Low | **REJECT** the library: split conformal is about 10 lines. **TEST** the method on margins |
| MLflow | Experiment tracking | `model_report.json` and git history already record runs | Server or local store | 3.19.0, 2026-12-21, Apache ([PyPI](https://pypi.org/pypi/mlflow/json)) | M | 18 s, 662 MB, 87 packages | Web server if run | **REJECT**: for teams with many runs |

**How much can one season prove?** I took the 5,519 games with moneylines in the [nflverse games file](https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv) and compared the no-vig market forecast (Brier 0.2110) with copies randomly shifted by a typical 3 points.
- Standard error of the Brier difference: about 0.0017 over one season (272 games) and 0.0007 over five.
- A real gain must therefore be roughly 0.003 to show in one season. Published differences in `model_report.json` are of similar size, for example 0.2238 against 0.2256.
- **Consequences:** pool many seasons, test forward in time, compare paired games, and count how many ideas were tried. Random shifts are a simplification; real model differences are correlated within teams and weeks.
- A ten-bucket reliability table has about 27 games a bucket in a season, so each bucket carries roughly +/-19 points at 95% near 50%. Show counts and intervals.

**Why not conformal prediction for winners?** With two outcomes the set is often {home, away}, which says less than a probability. Standard conformal coverage also assumes exchangeable games, and seasons drift. Margins and totals suit it better.

**What pip in CI would cost.** The build uses only the standard library, but `backtest.py`, `backtest_adjustments.py`, `backtest_qb.py` and `evaluate.py` need numpy and are run by hand.
- Time: 1 to 6 seconds for most sets here, 18 for MLflow; cached or slower on GitHub runners is not measured.
- Money: GitHub Actions minutes and storage prices not verified (docs blocked here).
- Real cost: third-party code running in jobs. `data-fetch.yml`, `fantasypros.yml` and `refresh-backup.yml` use API keys, and the first two have `contents: write`. **Never install packages there.** Use a separate, manually started job with no secrets and read-only permission, with hashes pinned.
- numpy 2.6, scikit-learn 1.10, xgboost 3.5 and PyMC 6.5 need Python 3.12 or later; workflows use 3.12, so that is satisfied.

## 7. Claude Code plugins and MCP servers

| Item | Purpose | Benefit here | Fits the project? | Version, last release, licence, price | Diff. | Performance / size | Security | Verdict and reason |
|---|---|---|---|---|---|---|---|---|
| GitHub: `gh` CLI or MCP | Issues, PRs, Actions | Read workflow failures | MCP works with Claude Code | MIT ([licence](https://raw.githubusercontent.com/github/github-mcp-server/main/LICENSE)); version not verified; free. Read-only and toolset flags ([README](https://raw.githubusercontent.com/github/github-mcp-server/main/README.md)) | S | Tool schemas use context | Issue text is untrusted; a write token is the danger | **TEST** with `--read-only` and only repos, pull_requests, actions. Not needed where `gh` works |
| Playwright (library or CLI) | Real-browser checks | High: nothing in `package.json` runs a browser | Dev-only; the page is one file | `@playwright/test` 1.66.1, 2026-12-17, Apache-2.0, free ([npm](https://registry.npmjs.org/@playwright/test)) | M | Browser download size not verified | Local browser | **ADOPT** for a short smoke suite: loads static, loads served, no console errors, main views draw |
| Playwright MCP | Agent drives a browser | Ad-hoc checks | Works | 0.0.88, 2026-12-17, Apache-2.0, free ([npm](https://registry.npmjs.org/@playwright/mcp)) | S | README says coding agents may do better with CLI + skills ([README](https://raw.githubusercontent.com/microsoft/playwright-mcp/main/README.md)) | Web pages can inject; use a clean profile | **TEST**, limited to localhost; prefer the CLI |
| Postgres MCP | Query Postgres | None: no database | No | Official reference server 0.6.2 is archived, 'no security guarantees' ([npm](https://registry.npmjs.org/@modelcontextprotocol/server-postgres), [archive](https://raw.githubusercontent.com/modelcontextprotocol/servers-archived/main/README.md)); postgres-mcp 0.4.0, 2026-12-25, MIT ([PyPI](https://pypi.org/pypi/postgres-mcp/json)); DBHub MIT ([README](https://raw.githubusercontent.com/bytebase/dbhub/main/README.md)) | S | - | DBHub's `execute_sql` can write unless configured read-only | **REJECT**; never use the archived one |
| SQLite MCP | Query SQLite | None yet | Not needed: Node and Python read SQLite themselves | mcp-server-sqlite last released 2025-04-25 ([PyPI](https://pypi.org/pypi/mcp-server-sqlite/json)) | S | - | Stale | **REJECT** |
| DuckDB / MotherDuck MCP | SQL over CSV, JSON, Parquet | Useful for auditing nflverse files | Works on local files | mcp-server-motherduck 1.1.1, 2026-11-11, licence not verified ([PyPI](https://pypi.org/pypi/mcp-server-motherduck/json)); duckdb 2.0.1, 2026-11-20, MIT ([PyPI](https://pypi.org/pypi/duckdb/json)). Local use free | S | 24.9 MB wheel | Open read-only; one documented setup is read-write with 'no guardrails' ([README](https://raw.githubusercontent.com/motherduckdb/mcp-server-motherduck/main/README.md)) | **TEST** DuckDB from the shell for audits. **REJECT** the MCP layer |
| Sentry | Error monitoring | Low: one user; health already has a view | Browser SDK breaks the CSP and one-file rule | MCP 4.9.0, 2026-12-18, FSL-1.1-ALv2 (source-available) ([npm](https://registry.npmjs.org/@sentry/mcp-server)). Service price not verified: official page blocked here | M | Extra script | Sends errors and URLs to a third party | **REJECT**: log errors in the existing health view |
| Context7 (docs lookup) | Current library docs | Low: almost no libraries | Works | 4.9.22, 2026-12-31, MIT ([npm](https://registry.npmjs.org/@upstash/context7-mcp)); hosted, anonymous use allowed ([marketplace](https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/.claude-plugin/marketplace.json)). Quota not verified | S | Context use | Queries leave the machine; answers are untrusted | **REJECT**: nothing here to look up |
| typescript-lsp plugin | Code navigation | Pairs with JS checking | Works with plain JS | In Anthropic's marketplace ([list](https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/.claude-plugin/marketplace.json)); licence not verified; free | S | Local process | Runs as you | **TEST** after `tsc` is in CI |
| security-guidance, code-review plugins | Review on edit or PR | Second check on `server.js` | Works | Same marketplace, by Anthropic; licence not verified. Uses plan tokens | S | Context and tokens each session | Runs as you ([docs](https://code.claude.com/docs/en/plugins)) | **TEST** one at a time; built-in `/code-review` and `/security-review` already cover most of it |
| nfl-mcp | nflverse play-by-play in DuckDB | Ad-hoc play questions, 2013-2025 per its listing | Separate Python process; pins MCP SDK `<2` | 0.3.3, 2026-09-24, MIT, free ([PyPI](https://pypi.org/pypi/nfl-mcp/json)) | S | DuckDB, polars, pyarrow installs | Personal project: read the code first | **REJECT**: no provenance envelope; own server plus nflverse covers it |
| StatHead MCP | nflverse and Sleeper tools | As above | Node | 1.0.134, 2026-12-27, MIT, free ([npm](https://registry.npmjs.org/stathead-mcp)) | S | - | Search listing says it also calls ESPN public endpoints, which DEC-006 restricts (not checked in code) | **REJECT** |
| Hosted sports MCPs in the official registry | Scores | None | HTTP | Example: Live Sports Scores 0.1.1, repackages TheSportsDB ([registry](https://registry.modelcontextprotocol.io/v0/servers?search=sports)). A search for 'nfl' lists entries, not all reviewed | S | - | Unknown operator, terms and provenance | **REJECT**: breaks the rule that only the fabric calls sources |

**Use at most:** `gh` or the read-only GitHub server, Playwright, and our own server. Each enabled plugin adds context every turn and runs with the user's privileges ([docs](https://code.claude.com/docs/en/plugins)).

## 8. Confidence and gaps

- **High:** versions, dates, bundle sizes, MCP findings (spec text plus a live test), Claude prices, agent tool inheritance.
- **Medium:** statistics verdicts (reasoned from sample size, no model was trained); MCP effort.
- **Not verified:** Sentry price, Context7 quota, GitHub Actions pricing, vector-database hosting prices, Voyage and non-Claude LLM prices, Ollama and llama.cpp current versions, GitHub MCP version, model file sizes, licences marked above. The sites `modelcontextprotocol.io`, `developer.mozilla.org`, `docs.github.com` and `sentry.io` are blocked in this session; I used the MCP and MDN projects' own GitHub sources for the first two.
- **Limits of measurement:** the MapLibre size excludes its worker; TanStack sizes export everything; no runtime benchmarks were done.

**Questions for the owner**
1. Is a written brief wanted at all (DEC-009)? If so, hosted or local?
2. May development-only packages (TypeScript, Playwright) be added, given that nothing reaches the page?
3. Which connectors should project agents ever reach?
