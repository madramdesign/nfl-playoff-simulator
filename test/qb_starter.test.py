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
# who cannot start: reserve lists, moves; reports stay beside the estimate
day = datetime.date(2026, 10, 3); cur = lambda **k: q.current(model, season_games, cur_inj, 2026, day, **k)["AAA"]
r = cur(reserve={"AAA": {"week": 4, "names": ["A One Jr."]}})
ok(r["primary"]["p"] == 0 and r["primary"]["ruledOut"] == "on a reserve list" and r["cell"].startswith("out|") and abs(r["last"]["p"] + r["other"] - 1) < 0.002, "a regular starter on this week's reserve list has no chance, and the rest still sums to one")
ok("ruledOut" not in cur(reserve={"AAA": {"week": 3, "names": ["A One"]}})["primary"] and "ruledOut" not in cur(reserve={"ZZZ": {"week": 4, "names": ["A One"]}})["primary"], "last week's reserve list, or another team's, rules nobody out")
IR, CUT, ADD = (lambda d: (d, "AAA", None, "reserve", "A One")), (lambda d: (d, "AAA", None, "cut", "A One")), (lambda d: (d, "AAA", None, "add", "A One"))
gone = lambda *m: cur(moves=list(m))["primary"].get("ruledOut")
ok(gone(IR("2026-09-28")) == "on a reserve list" and gone(IR("2026-09-10")) is None, "a reserve-list move counts from the last game on: an older one may be over")
ok(gone(CUT("2026-09-10")) == "no longer on the team" and gone(CUT("2026-09-10"), ADD("2026-09-12")) is None and gone(CUT("2026-09-12"), ADD("2026-09-12")) is None, "cut and not signed back is gone; signed back, even the same day, is not")
ok(gone(("2026-09-20", "ZZZ", "AAA", "trade", "A One")) == "no longer on the team" and gone(("2026-09-20", "AAA", "ZZZ", "trade", "A One")) is None, "traded away is gone; traded in is not")
both = cur(moves=[CUT("2026-09-29"), ("2026-09-29", "AAA", None, "reserve", "B One")])
ok(both["last"]["p"] == 0 and both["primary"]["p"] == 0 and both["other"] == 1, "nobody left: someone else")
mid = q.current(model, season_games, cur_inj, 2026, datetime.date(2026, 9, 30), moves=[CUT("2026-09-29")])["AAA"]
ok("scenarios" not in mid, "no what-ifs about a player who cannot start")
n = lambda d, to="C One": {"team": "AAA", "date": d, "to": to, "source": "ESPN"}
ok(cur(news=[n("2026-09-28"), n("2026-09-29", "D One")])["reported"] == {"name": "D One", "source": "ESPN", "date": "2026-09-29"} and "reported" not in cur(news=[n("2026-09-20")]), "the latest report since the last game is passed along; an older one is not")
ok(cur(news=[n("2026-09-28")])["last"]["p"] == late["last"]["p"] and "reported" not in cur(news=[n("2026-09-28", "A One")], moves=[CUT("2026-09-29")]), "a report changes no chance, and one naming a player who cannot start is dropped")
tb = {"A": {"out": {"p": {"last": .08}}}}; c = q.cap_last({"last": .8, "primary": .1, "other": .1}, {"same": False, "lastNow": "out"}, tb)
ok(abs(c["last"] - .08) < 1e-9 and abs(c["primary"] - .46) < 1e-9 and abs(sum(c.values()) - 1) < 1e-9 and q.cap_last({"last": .8, "primary": .1, "other": .1}, {"same": False, "lastNow": "none"}, tb)["last"] == .8, "a fill-in who is himself listed out is held to the rate for a starter listed out")
ok(gone(("2026-09-15", "AAA", None, "ir", "A One")) == "on a reserve list" and gone(("2026-09-10", "AAA", None, "ir", "A One")) is None, "injured reserve costs four games: it still holds 19 days later, and is not assumed after 21")
ok(gone(("2026-09-20", "AAA", None, "retired", "A One")) == "no longer on the team", "a retired quarterback is gone")
ok("ruledOut" not in cur(reserve={"AAA": {"week": 4, "names": ["A One"]}}, moves=[ADD("2026-09-29")])["primary"], "signed back since the last game beats a roster that still lists him on reserve")
ok("reported" not in cur(news=[n("2026-09-27", "B One")]) and cur(news=[n("2026-09-27")])["reported"]["name"] == "C One", "a game-day report about the man who then started that game says nothing about the next one")
m2 = {"tables": {"final": dict(model["tables"]["final"], A=dict(model["tables"]["final"]["A"], out={"n": 75, "p": {"last": .08, "primary": 0, "other": .92}}))}}
s2 = q.current(m2, season_games, cur_inj + inj(2026, "AAA", 4, "B One", "Out"), 2026, day, moves=[CUT("2026-09-29")])["AAA"]
ok(s2["last"]["p"] == .08 and s2["other"] == .92 and "himself is listed out" in s2["situation"], "the cap holds after a ruled-out regular starter is taken away")
print(f"ok: quarterback starter estimate passes ({checks} checks)")
