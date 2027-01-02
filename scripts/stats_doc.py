"""Writes docs/STATISTICAL_COVERAGE.md from shared/stat_defs.json and the saved files in data/stats.
Nothing in it is typed by hand, so it cannot claim more than the files hold. Run: npm run stats -- --docs"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = {"team": "Teams", "passing": "Passing", "rushing": "Rushing", "receiving": "Receiving", "defense": "Defense", "kicking": "Kicking", "punting": "Punting", "returns": "Returns", "snaps": "Snaps",
         "fantasy": "Fantasy", "teamChart": "Teams, charted by FTN", "passChart": "Passing, charted by FTN", "recChart": "Receiving, charted by FTN"}
def load(p): return json.load(open(os.path.join(ROOT, p), encoding="utf-8"))
def cell(t): return str(t).replace("|", "\\|")
def build(defs, cov):
    seasons = cov["seasons"]; out = []; w = out.append; latest = seasons[-1]
    w("# Statistical coverage\n")
    w("Written by `npm run stats -- --docs` from `shared/stat_defs.json` and the files in `data/stats/`. Do not edit by hand. The same figures are on the page under Statistics, \"Sources and coverage\". Regular season only. Decision: DEC-064.\n")
    w("**Kinds.** *raw*: a column of the source, unchanged. *calculated*: a count or an average worked out here from the source's plays. *estimated*: rests on a fitted model (EPA, CPOE, expected pass rate, the opponent adjustment).\n")
    w("**Not the same thing.** EPA and CPOE here are nflverse's models. They are not ESPN's, not Next Gen Stats', not DVOA and not PFF grades; none of those is used.\n")
    w("**Filled** is the share of rows with a value, all seasons shown together. A gap can be honest: a passer with no attempt has no rate.\n")
    w("## Seasons\n\n| Season | Games with plays / finished games | Players | Charting | Plays charted | Comparisons that differ |\n|---|---|---|---|---|---|")
    for s in seasons:
        off = ["%s (%d of %d)" % (c["what"].split(":")[0], c["off"], c["n"]) for c in s["checks"] if c["off"]]; f = s["sources"].get("nflverse-ftn") or {}
        part = "pressure, coverage, personnel too" if "nflverse-participation" in s["sources"] else ("none" if not f else "no pressure, coverage or personnel: " + ("not free to publish" if s["season"] < 2023 else "published after the season"))
        w("| %d | %d / %s | %d | %s | %s | %s |" % (s["season"], s["games"], s["scheduled"], s["players"], part, "%d of %d" % (f["matched"], s["plays"]) if f.get("matched") is not None else "", "; ".join(off) or "none"))
    w("\nA comparison that differs is kept and shown, both values, never averaged or replaced. Sacks: the team file leaves out sacks credited to no player; the play-by-play count is the one shown.\n")
    for t, ds in defs["tables"].items():
        w("## %s\n\n| Statistic | Kind | Source | Field or formula | Seasons | Filled |\n|---|---|---|---|---|---|" % NAMES[t])
        for i, d in enumerate(ds):
            have = [(s["season"], s["tables"][t]["rows"], s["tables"][t]["fill"][i]) for s in seasons if t in s["tables"] and s["tables"][t]["fill"][i]]
            rows, full = sum(h[1] for h in have), sum(h[2] for h in have)
            span = "none" if not have else str(have[0][0]) if len(have) == 1 else "%d–%d%s" % (have[0][0], have[-1][0], "" if len(have) == have[-1][0] - have[0][0] + 1 else " (%d seasons)" % len(have))
            share = "" if not rows else "100%" if full == rows else "%.1f%%" % min(99.9, 100 * full / rows)
            w("| %s | %s | `%s` | %s | %s | %s |" % (cell(d["label"]), d["kind"], d["from"], cell(d["how"]), span, share))
        w("")
    w("## What no free and lawful source has\n\n| Area | Missing | Why | Who sells it |\n|---|---|---|---|")
    for m in defs["missing"]: w("| %s |" % " | ".join(cell(m[k]) for k in ("area", "what", "why", "paid")))
    w("\n## Known limits of old seasons\n\n- 1999 and 2000: three games have no play-by-play (one and two). The 1999 file marks about a tenth of the usual scrambles, so scrambles start in 2000.\n- Before 2006 there are no air yards or quarterback hits, before 2009 no targets, before 2012 no snap counts. Those cells are empty, never zero.\n"
      "- Tackles \"with an assist\" fall in 2025 and 2026 because the source's definition changed.\n- nflverse rebuilds old seasons now and then. A rebuilt number is logged in `data/stats/corrections.ndjson` with the old and new value.\n")
    w("Season shown last: %d through week %d." % (latest["season"], latest["through"]))
    return "\n".join(out) + "\n"
def main():
    text = build(load("shared/stat_defs.json"), load("data/stats/coverage.json")); open(os.path.join(ROOT, "docs/STATISTICAL_COVERAGE.md"), "w", encoding="utf-8").write(text); print("wrote docs/STATISTICAL_COVERAGE.md, %d lines" % text.count("\n"))
if __name__ == "__main__": main()
