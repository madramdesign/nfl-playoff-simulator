#!/usr/bin/env python3
"""Checks scripts/qb_starter.py on a small hand-made history. Standard library, no network."""
import datetime, importlib.util, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("qb_starter", os.path.join(HERE, "..", "scripts", "qb_starter.py")); q = importlib.util.module_from_spec(spec); spec.loader.exec_module(q)
checks = 0
def ok(cond, msg):
    global checks; checks += 1
    if not cond: sys.exit("FAILED: " + msg)

GH = "game_id,season,game_type,week,gameday,away_team,away_score,home_team,home_score,away_qb_name,home_qb_name\n"
def game(season, week, away, home, aq, hq, done=True, day="2025-09-07"):
    return f"{season}_{week:02d}_{away}_{home},{season},REG,{week},{day},{away},{10 if done else ''},{home},{20 if done else ''},{aq},{hq}\n"
IH = "season,game_type,team,week,position,full_name,report_status,practice_status\n"
def inj(season, team, week, name, status="", practice="Full Participation in Practice", pos="QB"): return f"{season},REG,{team},{week},{pos},{name},{status},{practice}\n"

ok(q.status(None) == "none" and q.status({"report_status": "Out"}) == "out" and q.status({"report_status": "", "practice_status": "Full Participation in Practice"}) == "full" and q.status({"report_status": "", "practice_status": "Limited Participation in Practice"}) == "limited", "report lines become categories")
ok(q.plain("Anthony Richardson Sr.") == q.plain("Anthony Richardson") and q.plain("Patrick Mahomes II") == q.plain("Patrick Mahomes"), "name suffixes do not split a quarterback in two")

# AAA: A1 starts weeks 1-3, is out in week 4 (B1 starts), is listed without a status in week 5 and starts again.
games = GH + "".join(game(2025, w, "AAA", "ZZZ", "A One" if w != 4 else "B One", "Z One") for w in range(1, 6))
reports = {2025: IH + inj(2025, "AAA", 4, "A One", "Out", "Did Not Participate In Practice") + inj(2025, "AAA", 5, "A One") + "".join(inj(2025, "ZZZ", w, "Z Backup") for w in range(1, 6))}   # a quarterback line every week, as in the real file
ex = [e for e in q.load(games, reports) if e["team"] == "AAA"]
ok([e["week"] for e in ex] == [2, 3, 4, 5], "one example per game after the first, only in weeks that have a report")
w4, w5 = ex[2], ex[3]
ok(w4["same"] and w4["y"] == "other" and w4["lastNow"] == "out" and q.keys(w4, "final") == ("A", "out"), "week 4: the regular starter is out and someone else starts")
ok(q.keys(w4, "early") == ("A", "none"), "before the report, week 4 looks like any other week: nothing from the current week is used")
ok(not w5["same"] and w5["y"] == "primary" and w5["last"] == "B One" and w5["primary"] == "A One" and w5["streak"] == 1, "week 5: a fill-in started last and the regular starter returns")
ok(q.keys(w5, "final") == ("B", "listed|was-out") and q.keys(w5, "early") == ("B", "was-out|fill-in 1"), "the two phases look the situation up differently")
ok(w5["primNow"] == "full" and w5["primPrev"] == "out", "statuses are read for the right weeks")

t = q.fit(q.load(games, reports), "final")
p, n, case, cell = q.predict(t, w5, "final")
ok(case == "B" and n == 1 and abs(sum(p.values()) - 1) < 1e-9 and p["primary"] > p["last"], "probabilities sum to one and lean the way the one case went")
pa = q.predict(t, w4, "final")[0]
ok(pa["primary"] == 0 and abs(pa["last"] + pa["other"] - 1) < 1e-9, "when the regular starter started last there is no separate 'primary' outcome")
unseen = dict(w5, primNow="questionable")
ok(q.predict(t, unseen, "final")[1] == t["base"]["B"]["n"], "a situation never seen falls back to the case-wide rate and says how many cases that is")

# current(): the next game, with the phase decided by the calendar or by a posted game status
season_games = GH + "".join(game(2026, w, "AAA", "ZZZ", "A One" if w != 3 else "B One", "Z One", day="2026-09-%02d" % (6 + 7 * w)) for w in range(1, 4)) + game(2026, 4, "AAA", "ZZZ", "", "", done=False, day="2026-10-04")
model = {"tables": {"final": q.fit(q.load(games, reports), "final"), "early": q.fit(q.load(games, reports), "early")}}
cur_inj = IH.replace("\n", "") + "\n" + inj(2026, "AAA", 3, "A One", "Out", "Did Not Participate In Practice") + inj(2026, "AAA", 4, "A One", "", "Limited Participation in Practice")
early = q.current(model, season_games, cur_inj, 2026, datetime.date(2026, 9, 30))["AAA"]
ok(early["phase"] == "early" and early["last"]["name"] == "B One" and early["primary"]["name"] == "A One" and early["primary"]["statusLastWeek"] == "out" and early["fillInStreak"] == 1, "midweek, before any game status: the early tables")
ok(early["cell"] == "was-out|fill-in 1" and [r["if"] for r in early["scenarios"]["rows"]] == ["no game status", "questionable", "out or doubtful", "not on the report"] and early["scenarios"]["about"] == "A One", "midweek the possible reports are laid out for the regular starter")
ok(abs(early["last"]["p"] + early["primary"]["p"] + early["other"] - 1) < 0.002, "the shown chances sum to one")
late = q.current(model, season_games, cur_inj, 2026, datetime.date(2026, 10, 3))["AAA"]
ok(late["phase"] == "final" and "scenarios" not in late and late["cell"] == "listed|was-out", "from the day before the game the final tables are used, with this week's line")
posted = q.current(model, season_games, cur_inj + inj(2026, "AAA", 4, "Some Guard", "Questionable", pos="G"), 2026, datetime.date(2026, 9, 30))["AAA"]
ok(posted["phase"] == "final", "a game status posted for anyone on the team means the report is in")
ok("ZZZ" in q.current(model, season_games, cur_inj, 2026, datetime.date(2026, 9, 30)) and q.current(model, GH, cur_inj, 2026, datetime.date(2026, 9, 30)) == {}, "every team with a next game and a past start gets a row; no games gives nothing")
ok("regular starter was out or doubtful last week" in early["situation"] and "this week" in late["situation"], "the situation is put in words")
print(f"ok: quarterback starter estimate passes ({checks} checks)")
