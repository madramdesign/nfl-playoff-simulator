#!/usr/bin/env python3
"""Checks the quarterback status derived from a FantasyPros injuries answer (scripts/fetch_fantasypros.py) and how the
build reads it (scripts/build.py). Hand-made answers only: nothing here is FantasyPros data. Standard library, no network."""
import contextlib, datetime, importlib.util, io, json, os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True
def load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, "..", "scripts", name + ".py")); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
fp, build = load("fetch_fantasypros"), load("build")
checks = 0
def ok(cond, msg):
    global checks; checks += 1
    if not cond: sys.exit("FAILED: " + msg)

proj = {"week": 13, "players": [{"player_id": 1, "name": "Fill In", "team_id": "SFO", "stats": {"points": 12}}, {"player_id": 2, "name": "Regular Starter", "team_id": "SFO", "stats": {"points": 18}},
                                {"player_id": 3, "name": "No Team", "team_id": "FA", "stats": {"points": 1}}, {"player_id": 4, "name": "By Id Only", "team_id": "JAC", "stats": {"points": 9}}]}
row = lambda **k: dict({"player_id": 0, "name": "", "status": "", "injury_type": "", "practice_report_injury_type": "", "probability_of_playing": None, "practice_1": None, "practice_2": None, "practice_3": None}, **k)
inj = {"sport": "NFL", "count": 9, "injuries": [
    row(player_id=1, name="Fill In", team_id="SF", position_id="QB", status="Questionable", practice_report_injury_type="Ankle", probability_of_playing="0.6882", practice_1="Limit", practice_2="Limit", probability_updated="2026-12-03 23:22:55"),
    row(player_id=2, name="Regular Starter", team_id="SF", position_id="QB", status="Questionable", injury_type="ankle", probability_of_playing="0.40756", practice_1="DNP", practice_2="Full", practice_3="--"),
    row(player_id=9, name="A Receiver", team_id="SF", position_id="WR", status="OUT", probability_of_playing="0.01"),
    row(player_id=4, name="By Id Only", status="OUT"),                                   # no position or team on the row: placed by the projections answer
    row(player_id=77, name="Unknown Man", status="OUT"),                                 # not a known quarterback: left out
    row(player_id=3, name="No Team", position_id="QB", team_id="FA", status="OUT"),      # a free agent has no team to show him under
    row(player_id=5, name="Healthy Scratch", team_id="KC", position_id="QB"),            # nothing to say: left out
    row(player_id=6, name="Odd Numbers", team_id="KC", position_id="QB", status="Doubtful", probability_of_playing="1.7", practice_1="Jogged"),
    "not a row", row(player_id=7, name="   ", team_id="KC", position_id="QB", status="OUT")]}
teams, unplaced = fp.qb_status(inj, proj)
ok(sorted(teams) == ["JAX", "KC", "SF"] and unplaced == 1, "quarterbacks only, under this repository's team codes; a free agent is counted, not guessed")
ok([r["name"] for r in teams["SF"]] == ["Fill In", "Regular Starter"], "both quarterbacks of a team, in name order; the receiver is left out")
a, b = teams["SF"]
ok(a == {"name": "Fill In", "status": "Questionable", "injury": "Ankle", "practice": ["Limited", "Limited", None], "playChance": 0.69, "updated": "2026-12-03 23:22:55"}, "one row as kept: status, injury, practice days, chance rounded to two places")
ok(b["playChance"] == 0.41 and b["practice"] == ["DNP", "Full", None] and b["injury"] == "ankle" and b["updated"] is None, "the general injury field is used when the practice report names none; '--' is no practice line")
ok(teams["JAX"] == [{"name": "By Id Only", "status": "OUT", "injury": None, "practice": [None, None, None], "playChance": None, "updated": None}], "a row with no position or team is placed by the quarterback projections answer")
ok(teams["KC"] == [{"name": "Odd Numbers", "status": "Doubtful", "injury": None, "practice": [None, None, None], "playChance": None, "updated": None}], "an impossible chance and an unknown practice word are dropped, not passed on; empty rows are left out")
doc = fp.derive_status(inj, proj, "2026-12-04T10:00:00+00:00", 2026, 13)
ok(doc["credit"].endswith("data obtained from FantasyPros") and doc["week"] == 13 and doc["unplaced"] == 1 and "injuries" not in json.dumps(doc), "the kept file is credited and holds no raw answer")
for bad in ({}, {"injuries": "x"}, None, []):
    try: fp.qb_status(bad, proj); ok(False, "a malformed answer must be refused")
    except ValueError: ok(True, "")

# the build's reading of the kept file (its progress lines are kept off the test output)
with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
    path = os.path.join(d, "qb_status.json"); json.dump(doc, open(path, "w"))
    order = [t for ts in build.DIV.values() for t in ts]; day = datetime.date(2026, 12, 4)
    got = build.fantasypros_status(path, day, 13)
    ok(got["week"] == 13 and sorted(got["teams"]) == sorted(str(order.index(t)) for t in ("SF", "KC", "JAX")) and got["teams"][str(order.index("SF"))][0]["playChance"] == 0.69, "the build keys teams by index and keeps the chance")
    ok("updated" not in got["teams"][str(order.index("SF"))][0] and "FantasyPros" in got["credit"], "only what the page shows is embedded, with the credit")
    ok(build.fantasypros_status(path, datetime.date(2026, 12, 7), 13) is None, "a file more than two days old is dropped")
    ok(build.fantasypros_status(path, day, 14) is None, "a file for another week is dropped")
    ok(build.fantasypros_status(os.path.join(d, "missing.json"), day, 13) is None, "no file: nothing shown")
    open(path, "w").write("{ not json"); ok(build.fantasypros_status(path, day, 13) is None, "an unreadable file is skipped")
    json.dump(dict(doc, teams={"SF": [{"name": "X", "playChance": True, "practice": "Full", "status": 5}], "ZZZ": [{"name": "Y"}]}), open(path, "w"))
    odd = build.fantasypros_status(path, day, 13)["teams"]
    ok(list(odd) == [str(order.index("SF"))] and odd[str(order.index("SF"))] == [{"name": "X", "status": None, "injury": None, "practice": [], "playChance": None}], "malformed fields are blanked and unknown teams ignored")
print(f"ok: FantasyPros quarterback status passes ({checks} checks)")
