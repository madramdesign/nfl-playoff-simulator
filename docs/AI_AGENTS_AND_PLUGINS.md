# AI agents, plugins and MCP servers (NU-020)

Dec. 31, 2026. **Proposed, not built.** Evidence: [research/technical-audit-2026-12/B-frontend-ai.md](research/technical-audit-2026-12/B-frontend-ai.md). The existing server is described in [MCP_ARCHITECTURE.md](MCP_ARCHITECTURE.md), the development agents in [AGENT_SYSTEM.md](AGENT_SYSTEM.md).

## 1. Verdict

Build the checks first, as ordinary code. Of the ten agents proposed, six are mostly rules that need no language model. A model helps with wording and with reading prose, and it should come only after facts carry sources and conflicts are recorded. Until then an agent would explain unverified data fluently, which is worse than not having it. DEC-009 (no language model until you choose one) still stands.

## 2. Two kinds of agent

- **Development agents** work on the code. Twelve exist in `.claude/agents/`.
- **Product agents** would work on football data inside the app. None exist.

### Fix now for development agents
None of the twelve definitions limits its tools, so each inherits everything the session has, including any connected mail, shop or hosting account. Proposed:

| Agents | Tools |
|---|---|
| researcher | Read, search, web |
| qa, red-team | Read, search, run commands |
| Builders | Read, edit, run commands, in their own worktree |
| orchestrator | As today |

Add permission rules that refuse edits to `public/index.html`, `data/snapshots/`, `data/obs/` and `data/runs/`. Tool lists are not a complete barrier: an agent that can run commands can still reach the network. Branch protection is the real stop.

## 3. The ten product agents

| Agent | What does the work | Needs first | Verdict |
|---|---|---|---|
| **Data Quality and Verification** | Rules for finding problems. A model only drafts the explanation | Manifests, observations, conflicts | **Build the rules first** (Phase 3); wording later |
| NFL Data Collection | The existing fabric and schedules | Nothing | **Not an agent.** Already code |
| Injury Monitoring | Rules over injury observations | Observation log | **Rules**; model may summarise |
| Betting Market | Rules over line history | Conflict limits; more odds credits | **Rules** |
| Historical Trend | Queries; model turns a question into one of a fixed set | Observation log, index | **Later** |
| Team Analytics | Computed metrics; model explains | Play-by-play metrics, tested | **Later** |
| Matchup Analysis | Same | Team metrics | **Later** |
| Prediction Explanation | `whyPanel` already states computed reasons | Forecast inputs traceable | **Extend the rules**; model optional |
| Report Generation | A daily digest from rules (F40), then optional prose (F11) | Provenance on every fact | **Digest first** |
| Research Discovery | A person's Claude session with web access | Nothing | **Keep as a development agent**, never connected to production |

### Data Quality and Verification agent

| | |
|---|---|
| Inputs | Manifests, observations, conflicts, corrections. Never raw feed text as instructions |
| May | Read; open an issue; draft a proposed resolution or an acceptance file as a pull request |
| May not | Change a value, set a verification class, close a conflict, accept a held file, change a rule, publish |
| Output | What is wrong, which records, the evidence ids, what would settle it |
| Honest limit | It must say "not enough evidence" when that is so |
| Success | On a labelled set of past problems it finds at least 90% and invents none; a person agrees with at least 8 of 10 explanations |

## 4. Rules for any product agent

1. Read-only by default. Anything lasting goes through a pull request a person merges.
2. No process that reads outside text holds a key or a write permission.
3. Headlines and injury notes are untrusted. Pass them as data, marked, and never as instructions. Assume a headline will one day contain a command.
4. Every sentence cites fact ids. A checker removes any number or id not in the input.
5. Output is labelled as generated text, and never raises a verification class.
6. A monthly spending limit set at the provider and in the code. Reaching it switches the feature off and says so.
7. Model name, prompt version, inputs and output are kept for each answer.
8. The page works the same with the agent off.

## 5. Cost of a written brief, if you want one

One a day, 20,000 tokens in and 1,500 out:

| Model | A month |
|---|---|
| Small Claude model | $0.08 |
| Mid-size Claude model | $1.65 |
| Large Claude model | $3.30 |

Prices were read on Anthropic's page on Dec. 31; other companies' were not checked. The minimum purchase is $5. The money is small. The work is in the checking.

## 6. Our MCP server

It is read-only, has no tool that fetches an address, and passes its tests. It speaks protocol versions up to 2025-06-18; the current one is 2026-07-28. Claude Code falls back to the older handshake, so it still works, but a client that supports only the new version will fail. In a test it answered a new-style request under the old rules, which the new specification warns about.

**Proposed:** support both versions by hand (small to medium), mark titles as third-party text, and later add read-only tools for conflicts, corrections and data health. No tool should ever write.

## 7. Plugins and outside MCP servers

| Item | Use | Access and risk | Cost | Verdict |
|---|---|---|---|---|
| `gh` command, or GitHub's MCP server in read-only mode | Read workflow failures | Issue text is untrusted; never give a write token | Free | **Test**; `gh` already works |
| Playwright | Browser smoke test | Local browser | Free | **Adopt** as a test |
| Playwright MCP | Exploring the page by agent | Limit to the local site | Free | Test |
| `/code-review`, `/security-review` (built in) | Review before merging | Reads the code | Plan usage | **Use** |
| TypeScript plugin | Code navigation | Runs locally | Free | Test after type checks are in |
| DuckDB MCP | Audits by SQL | One documented setup allows writes | Free | Reject; use DuckDB directly |
| PostgreSQL MCP | None: no database | The official example server is archived without security support | Free | Reject |
| Sentry MCP, Context7 | Little to look up or monitor | Sends data out | Not verified | Reject |
| NFL MCP servers (`nfl-mcp`, StatHead MCP, hosted sports servers) | Statistics | No provenance; one is listed as calling ESPN's restricted addresses | Free | Reject: only the fabric calls sources |
| Mail, shop, travel or hosting connectors | None | Wide access to your accounts | | Keep away from project agents |
