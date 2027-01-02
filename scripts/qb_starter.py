#!/usr/bin/env python3
"""Who is likely to start at quarterback: rates learned from past seasons, checked on seasons left out.

For every team game since 2019 (after the team's first game of the season) the question is which of three things
happened: the quarterback who started the team's previous game started again ("last"), the team's regular starter came
back ("primary": the quarterback with the most starts that season so far, when he is not the one who started last), or
someone else started ("other"). The answer is looked up in small tables of how often each happened in the same
situation in other seasons. Two sets of tables, because what is known changes during the week:

  final   the week's official injury report is out: the tables use this week's game status (out, doubtful,
          questionable) and practice line for the two quarterbacks
  early   before the report: only last week's report and how long the fill-in has been starting are used. Midweek
          practice notes are NOT used: the public file keeps only each week's final line, so there is nothing to learn
          midweek practice from, and a blank status midweek means "not designated yet", not "cleared"

Nothing here changes a win chance. scripts/build.py reads data/qb_starter_model.json and shows the estimate; using it
to weight the quarterback adjustment in the ratings needs its own backtest first (house rule).

Sources: nflverse games (starters) and nflverse injuries (official reports). Standard library only.
Usage: python3 scripts/qb_starter.py [--games games.csv --injuries-dir DIR] [--out data/qb_starter_model.json] [--no-write]
"""
import argparse, collections, csv, datetime, io, json, math, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAMES = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
INJURIES = "https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_{season}.csv"
FIRST, CLASSES, PRIOR = 2019, ("last", "primary", "other"), 4.0   # PRIOR: weight of the case-wide rate mixed into a cell

def plain(name): return "".join(ch for ch in (name or "").lower() if ch.isalpha()).replace("jr", "").replace("sr", "").rstrip("i")
def status(row):
    """One injury-report line as a category. none: not on the report."""
    if row is None: return "none"
    s, p = (row.get("report_status") or "").strip().lower(), (row.get("practice_status") or "").strip().lower()
    if s == "out": return "out"
    if s == "doubtful": return "doubtful"
    if s == "questionable": return "questionable"
    return "full" if p.startswith("full") else "limited"      # listed for practice only: a full week, or less than that
def coarse(s): return {"out": "out", "doubtful": "out", "questionable": "questionable", "full": "listed", "limited": "listed"}.get(s, "none")
def streak_bucket(n): return "1" if n <= 1 else "2-3" if n <= 3 else "4+"

def load(games_text, injuries):
    """Returns the examples: one per team game with a previous game that season. injuries: {season: csv text}."""
    rep = {}
    for season, text in injuries.items():
        for r in csv.DictReader(io.StringIO(text)):
            if r.get("position") == "QB" and (r.get("game_type") or "REG") == "REG" and (r.get("week") or "").isdigit():
                rep[(season, r["team"], int(r["week"]), plain(r.get("full_name")))] = r
    weeks_with_report = {(s, w) for (s, _t, w, _n) in rep}
    by_team = collections.defaultdict(list)
    for r in csv.DictReader(io.StringIO(games_text)):
        if not (r["season"].isdigit() and int(r["season"]) in injuries and r["game_type"] == "REG" and r.get("home_score") not in ("", "NA", None)): continue
        for side in ("home", "away"):
            if r.get(side + "_qb_name"): by_team[(int(r["season"]), r[side + "_team"])].append((int(r["week"]), r[side + "_qb_name"]))
    out = []
    for (season, team), games in by_team.items():
        games.sort(); starts = collections.Counter(); prev_week = None; last = None; streak = 0
        for week, qb in games:
            if last is not None and (season, week) in weeks_with_report:
                primary = max(starts, key=lambda n: (starts[n], n == last))
                st = lambda name, wk: status(rep.get((season, team, wk, plain(name))))
                ex = {"season": season, "team": team, "week": week, "last": last, "primary": primary, "starter": qb, "same": plain(primary) == plain(last),
                      "y": "last" if plain(qb) == plain(last) else "primary" if plain(qb) == plain(primary) else "other",
                      "lastNow": st(last, week), "lastPrev": st(last, prev_week), "primNow": st(primary, week), "primPrev": st(primary, prev_week), "streak": streak}
                out.append(ex)
            starts[qb] += 1; streak = streak + 1 if last is not None and plain(qb) == plain(last) else 1; last = qb; prev_week = week
    return out

def keys(ex, phase):
    """(case, cell) for the table lookup. Case A: the regular starter started last. Case B: a fill-in did."""
    if ex["same"]: return ("A", ex["lastNow"] if phase == "final" else coarse(ex["lastPrev"]))
    if phase == "final": return ("B", coarse(ex["primNow"]) + "|" + ("was-out" if coarse(ex["primPrev"]) == "out" else "was-listed" if ex["primPrev"] != "none" else "was-absent"))
    return ("B", ("was-out" if coarse(ex["primPrev"]) == "out" else "was-listed" if ex["primPrev"] != "none" else "was-absent") + "|fill-in " + streak_bucket(ex["streak"]))

def fit(examples, phase):
    cells, cases = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for ex in examples:
        case, cell = keys(ex, phase); cells[(case, cell)][ex["y"]] += 1; cases[case][ex["y"]] += 1
    table = {"A": {}, "B": {}, "base": {}}
    for case, c in cases.items():
        n = sum(c.values()); table["base"][case] = {"n": n, "p": {k: (c[k] + 0.5) / (n + 1.5) for k in CLASSES}}
    for (case, cell), c in cells.items():
        n = sum(c.values()); base = table["base"][case]["p"]
        table[case][cell] = {"n": n, "p": {k: (c[k] + PRIOR * base[k]) / (n + PRIOR) for k in CLASSES}}
    return table

def predict(table, ex, phase):
    case, cell = keys(ex, phase)
    hit = table.get(case, {}).get(cell) or table["base"].get(case) or {"n": 0, "p": {"last": 0.9, "primary": 0.05, "other": 0.05}}
    p = dict(hit["p"])
    if ex["same"]: p["last"] += p["primary"]; p["primary"] = 0.0     # in case A the two are the same man
    return p, hit["n"], case, cell

def score(examples, table, phase):
    """Log loss, Brier (summed over the three classes) and how often the likeliest pick was right."""
    if not examples: return None
    ll = br = hit = naive = 0.0
    for ex in examples:
        p, _n, _c, _k = predict(table, ex, phase)
        ll -= math.log(max(p[ex["y"]], 1e-6)); br += sum((p[k] - (1 if ex["y"] == k else 0)) ** 2 for k in CLASSES)
        hit += max(p, key=p.get) == ex["y"]; naive += ex["y"] == "last"
    n = len(examples)
    return {"n": n, "logLoss": ll / n, "brier": br / n, "pickRight": hit / n, "lastStarterRight": naive / n}

def base_only(table):
    return {"A": {}, "B": {}, "base": table["base"]}

def evaluate(examples):
    """Each season scored with tables fitted on all the other seasons; summed. Also the same with no situation used
    (each case's overall rate), which is what the tables have to beat."""
    seasons = sorted({ex["season"] for ex in examples}); out = {}
    for phase in ("final", "early"):
        rows = []
        for s in seasons:
            train, test = [e for e in examples if e["season"] != s], [e for e in examples if e["season"] == s]
            t = fit(train, phase); rows.append((s, score(test, t, phase), score(test, base_only(t), phase)))
        n = sum(r[1]["n"] for r in rows); agg = lambda j, f: sum(r[j][f] * r[j]["n"] for r in rows) / n
        sub = {}
        for label, pick in (("regular starter started last", True), ("a fill-in started last", False)):
            m = b = k = hit = naive = 0.0
            for s in seasons:
                t = fit([e for e in examples if e["season"] != s], phase)
                for e in (e for e in examples if e["season"] == s and e["same"] == pick):
                    p = predict(t, e, phase)[0]; q = predict(base_only(t), e, phase)[0]
                    m -= math.log(max(p[e["y"]], 1e-6)); b -= math.log(max(q[e["y"]], 1e-6)); k += 1; hit += max(p, key=p.get) == e["y"]; naive += e["y"] == "last"
            sub[label] = {"n": int(k), "logLoss": m / k, "logLossNoSituation": b / k, "pickRight": hit / k, "lastStarterRight": naive / k}
        out[phase] = {"n": n, "logLoss": agg(1, "logLoss"), "logLossNoSituation": agg(2, "logLoss"), "brier": agg(1, "brier"), "brierNoSituation": agg(2, "brier"),
                      "pickRight": agg(1, "pickRight"), "lastStarterRight": agg(1, "lastStarterRight"), "byCase": sub,
                      "bySeason": [{"season": s, "n": a["n"], "logLoss": round(a["logLoss"], 4), "logLossNoSituation": round(b["logLoss"], 4), "pickRight": round(a["pickRight"], 4), "lastStarterRight": round(a["lastStarterRight"], 4)} for s, a, b in rows]}
    return out

STATUS_WORDS = {"none": "not on the injury report", "full": "on the report with no game status after full practice", "limited": "on the report with no game status after limited or no practice",
                "listed": "on the report with no game status", "questionable": "questionable", "doubtful": "doubtful", "out": "out"}
def describe(ex, phase, case, cell):
    """The situation the rate was looked up for, in words (for the page)."""
    if phase == "final":
        if case == "A": return "the regular starter is " + STATUS_WORDS[ex["lastNow"]] + " this week"
        was = "out or doubtful the week before" if coarse(ex["primPrev"]) == "out" else "on the report the week before" if ex["primPrev"] != "none" else "not on the report the week before (injured reserve, or benched)"
        return "a fill-in started last; the regular starter is " + STATUS_WORDS[coarse(ex["primNow"])] + " this week and was " + was
    if case == "A": return "the regular starter started last and was " + STATUS_WORDS[coarse(ex["lastPrev"])] + " last week"
    was = "out or doubtful last week" if coarse(ex["primPrev"]) == "out" else "on last week's report" if ex["primPrev"] != "none" else "not on last week's report (injured reserve, or benched)"
    n = ex["streak"]
    return "a fill-in has started " + ("the last game" if n <= 1 else "the last " + str(n) + " games") + "; the regular starter was " + was

def days_apart(a, b):
    try: return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days
    except ValueError: return 999

def ruled_out(team, week, since, reserve=None, moves=None, gameday=None):
    """Quarterbacks who cannot start the team's next game, whatever its injury report says: {plain name: why}.
    reserve: {team: {"week": the week of that roster, "names": [...]}}, used only when it is the roster for this very week,
    since a player can come back from a reserve list. moves: [(date, team, other team or None, group, name)] of dated moves
    (build.py's groups, with "ir" for injured reserve and "retired"); a reserve-list move counts from the day of the team's
    last game on (since), and injured reserve for a game up to 21 days later, as it costs at least four games. A player who left and was signed back is not gone: his latest move with the team decides.
    "Out" on the injury report is NOT here: 12 of 287 quarterbacks listed Out from 2019 on started after all."""
    gone, seen = {}, set()
    r = (reserve or {}).get(team)
    if r and r.get("week") == week:
        for name in r.get("names", []): gone[plain(name)] = "on a reserve list"
    for date, a, b, group, name in sorted(moves or [], key=lambda m: (m[0], m[1] == team and m[3] != "cut"), reverse=True):   # cut and signed back on one day: back
        if team not in (a, b) or plain(name) in seen: continue
        seen.add(plain(name))
        left = b == team or group in ("cut", "retired")
        if left: gone[plain(name)] = "no longer on the team"
        elif group == "add" and date >= since: gone.pop(plain(name), None)      # newer than a roster that still has him on a reserve list
        elif (group in ("reserve", "ir") and date >= since) or (group == "ir" and gameday and days_apart(date, gameday) <= 21): gone[plain(name)] = "on a reserve list"
    return gone

def settle(p, out, last, primary):
    """The looked-up rates with the ruled-out quarterbacks taken away: what is left keeps its proportions and sums to one."""
    q = dict(p)
    if plain(last) in out: q["last"] = 0.0
    if plain(primary) in out: q["primary"] = 0.0
    total = sum(q.values())
    return {k: v / total for k, v in q.items()} if total > 0 else {"last": 0.0, "primary": 0.0, "other": 1.0}

def cap_last(p, ex, table):
    """A fill-in who started last and is himself listed out or doubtful: the case B tables look only at the regular starter's
    line, so his chance is held to what it was for any last starter with that status (case A)."""
    cell = table["A"].get(ex["lastNow"]) if not ex["same"] and ex["lastNow"] in ("out", "doubtful") else None
    if not cell or p["last"] <= cell["p"]["last"] or p["last"] >= 1: return p
    k = (1 - cell["p"]["last"]) / (1 - p["last"])
    return {"last": cell["p"]["last"], "primary": p["primary"] * k, "other": p["other"] * k}

def current(model, games_text, inj_text, season, today, reserve=None, moves=None, news=None):
    """This season's estimate for each team's next game. Returns {team: {...}} keyed by nflverse team code.
    today: a date. The week's report counts as final from the day before the game, or as soon as the team has given
    anyone a game status that week; before that the 'early' tables are used and nothing from this week's report is.
    reserve, moves: see ruled_out. news: [{team, date, to, source}] of reported quarterback changes; the latest one from the
    day of the team's last game on (that day, only if he is not who started it) is passed along as a report ("reported"), beside the estimate and never mixed into it."""
    rep, team_status = {}, collections.defaultdict(bool)
    for r in csv.DictReader(io.StringIO(inj_text or "")):
        if r.get("season") == str(season) and (r.get("game_type") or "REG") == "REG" and (r.get("week") or "").isdigit():
            if (r.get("report_status") or "").strip(): team_status[(r["team"], int(r["week"]))] = True
            if r.get("position") == "QB": rep[(r["team"], int(r["week"]), plain(r.get("full_name")))] = r
    played, upcoming = collections.defaultdict(list), {}
    for r in csv.DictReader(io.StringIO(games_text)):
        if r["season"] != str(season) or r["game_type"] != "REG": continue
        done = r.get("home_score") not in ("", "NA", None)
        for side in ("home", "away"):
            t = r[side + "_team"]
            if done:
                if r.get(side + "_qb_name"): played[t].append((int(r["week"]), r[side + "_qb_name"], r["gameday"]))
            elif t not in upcoming or int(r["week"]) < upcoming[t][0]: upcoming[t] = (int(r["week"]), r["gameday"], r["game_id"])
    out = {}
    for t, (week, gameday, gid) in upcoming.items():
        games = sorted(played.get(t, []))
        if not games: continue
        starts = collections.Counter(); last = None; streak = 0
        for _w, qb, _d in games: starts[qb] += 1; streak = streak + 1 if last is not None and plain(qb) == plain(last) else 1; last = qb
        prev_week = games[-1][0]
        # ties in starts go to the one who did not start last, so a returning starter is still "the regular starter"
        primary = max(starts, key=lambda n: (starts[n], plain(n) != plain(last)))
        st = lambda name, wk: status(rep.get((t, wk, plain(name))))
        try: days = (datetime.date.fromisoformat(gameday) - today).days
        except ValueError: days = None
        phase = "final" if (days is not None and days <= 1) or team_status[(t, week)] else "early"
        ex = {"same": plain(primary) == plain(last), "lastNow": st(last, week), "lastPrev": st(last, prev_week), "primNow": st(primary, week), "primPrev": st(primary, prev_week), "streak": streak}
        gone = ruled_out(t, week, games[-1][2], reserve, moves, gameday)
        for name, key in ((last, "lastNow"), (primary, "primNow")):      # a report line from before the move: he counts as out
            if plain(name) in gone and ex[key] != "none": ex[key] = "out"
        table = model["tables"][phase]
        p, n, case, cell = predict(table, ex, phase)
        situation = describe(ex, phase, case, cell)
        p = settle(p, gone, last, primary)
        if phase == "final":                    # after settle, which would scale him back above the cap
            held = cap_last(p, ex, table)
            if held is not p: situation += ", and the fill-in himself is listed " + ex["lastNow"]
            p = held
        row = {"gameId": gid, "week": week, "gameday": gameday, "phase": phase, "case": case, "cell": cell, "n": n, "situation": situation,
               "last": {"name": last, "p": round(p["last"], 3), "starts": starts[last], "status": ex["lastNow"]},
               "primary": None if ex["same"] else {"name": primary, "p": round(p["primary"], 3), "starts": starts[primary], "status": ex["primNow"], "statusLastWeek": ex["primPrev"]},
               "other": round(p["other"], 3), "fillInStreak": None if ex["same"] else streak}
        for who in (row["last"], row["primary"]):
            if who and plain(who["name"]) in gone: who["ruledOut"] = gone[plain(who["name"])]
        said = max((x for x in news or [] if x.get("team") == t and x.get("to") and (x.get("date", "") > games[-1][2] or x.get("date") == games[-1][2] and plain(x["to"]) != plain(last)) and plain(x["to"]) not in gone), key=lambda x: x["date"], default=None)
        if said: row["reported"] = {"name": said["to"], "source": said.get("source") or "news", "date": said["date"]}
        if phase == "early" and plain(last if ex["same"] else primary) not in gone:
            # what each possible final report would say, from the 'final' tables: shown so the reader can update the
            # estimate the moment the report comes out
            sc = []
            if ex["same"]: opts = [("no game status, full practice", dict(ex, lastNow="full")), ("no game status, limited practice", dict(ex, lastNow="limited")), ("questionable", dict(ex, lastNow="questionable")), ("doubtful", dict(ex, lastNow="doubtful")), ("out", dict(ex, lastNow="out")), ("not on the report", dict(ex, lastNow="none"))]
            else: opts = [("no game status", dict(ex, primNow="full")), ("questionable", dict(ex, primNow="questionable")), ("out or doubtful", dict(ex, primNow="out")), ("not on the report", dict(ex, primNow="none"))]
            for label, e2 in opts:
                q, m, _c, _k = predict(model["tables"]["final"], e2, "final"); q = settle(q, gone, last, primary)
                sc.append({"if": label, "last": round(q["last"], 3), "primary": round(q["primary"], 3), "other": round(q["other"], 3), "n": m})
            row["scenarios"] = {"about": last if ex["same"] else primary, "rows": sc}
        out[t] = row
    return out

def fetch(url): return urllib.request.urlopen(url, timeout=120).read().decode()

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--games"); ap.add_argument("--injuries-dir"); ap.add_argument("--through", type=int)
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "qb_starter_model.json")); ap.add_argument("--no-write", action="store_true"); a = ap.parse_args()
    games_text = open(a.games, newline="").read() if a.games else fetch(GAMES)
    last_done = a.through or max(int(r["season"]) for r in csv.DictReader(io.StringIO(games_text)) if r["game_type"] == "SB" and r.get("home_score") not in ("", "NA", None))
    injuries = {}
    for s in range(FIRST, last_done + 1):       # completed seasons only: the season in progress is what the tables are used on
        if a.injuries_dir:
            p = os.path.join(a.injuries_dir, f"inj_{s}.csv")
            if os.path.exists(p): injuries[s] = open(p, newline="").read()
        else:
            try: injuries[s] = fetch(INJURIES.format(season=s))
            except Exception as err: print(f"injury reports for {s} unavailable, season left out: {err}")
    examples = load(games_text, injuries)
    if len(examples) < 500: sys.exit(f"only {len(examples)} examples; nothing written")
    ev = evaluate(examples)
    doc = {"kind": "estimate from past frequencies", "built": datetime.date.today().isoformat(), "seasons": sorted(injuries), "examples": len(examples),
           "sources": ["nflverse games (starting quarterbacks)", "nflverse injuries (official weekly reports)"], "prior": PRIOR,
           "tables": {ph: fit(examples, ph) for ph in ("final", "early")}, "evaluation": ev,
           "note": "Rates of what happened in the same situation in other seasons. 'early' uses nothing from the current week."}
    for ph in ("final", "early"):
        e = ev[ph]
        print(f"{ph:>5}: {e['n']} team games, each season scored with the other seasons' tables")
        print(f"       log loss {e['logLoss']:.4f} (no situation used: {e['logLossNoSituation']:.4f}); likeliest pick right {e['pickRight']*100:.1f}% (always 'last starter': {e['lastStarterRight']*100:.1f}%)")
        for label, c in e["byCase"].items(): print(f"       {label}: n={c['n']}, log loss {c['logLoss']:.4f} vs {c['logLossNoSituation']:.4f}, pick right {c['pickRight']*100:.1f}% vs {c['lastStarterRight']*100:.1f}%")
    t = doc["tables"]
    for ph in ("final", "early"):
        print(f"{ph} table:")
        for case in ("A", "B"):
            for cell, v in sorted(t[ph][case].items(), key=lambda kv: -kv[1]["n"]): print(f"   {case} {cell:<34} n={v['n']:<5} last {v['p']['last']*100:5.1f}%  primary {v['p']['primary']*100:5.1f}%  other {v['p']['other']*100:5.1f}%")
    if not a.no_write:
        json.dump(doc, open(a.out, "w"), indent=1); print("wrote", os.path.relpath(a.out, ROOT))

if __name__ == "__main__": main()
