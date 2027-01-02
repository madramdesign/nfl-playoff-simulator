"""The statistics collector (scripts/stats.py, DEC-064) on a made-up season: no network. Run: python3 test/stats.test.py"""
import csv, gzip, importlib.util, io, json, os, random, shutil, sys, tempfile, urllib.error
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("nflu_stats", os.path.join(ROOT, "scripts", "stats.py")); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
DEFS = S.defs(); TEAMS = [t["nv"] for t in json.load(open(os.path.join(ROOT, "shared", "teams.json")))["teams"]]; Y = 2026
n = 0
def ok(c, m):
    global n; n += 1
    if not c: print("FAIL", m); sys.exit(1)
def near(a, b, m): ok(a is not None and abs(a - b) < 1e-6, "%s: %r, expected %r" % (m, a, b))
def raises(f, kind, text, m):
    try: f()
    except kind as e: return ok(text in str(e), "%s: %s" % (m, e))
    ok(False, m + ": nothing raised")

# ---- a play-by-play file worked out by hand
COLS = list(S.PBP_NEED) + ["qtr", "drive", "drive_time_of_possession", "two_point_attempt", "qb_kneel", "qb_spike", "air_yards", "complete_pass", "pass_touchdown", "passing_yards", "cpoe", "pass_oe", "wp", "half_seconds_remaining",
        "third_down_converted", "third_down_failed", "fourth_down_converted", "fourth_down_failed", "shotgun", "no_huddle", "qb_scramble", "passer_id", "rusher_id", "id", "passer_player_id", "rusher_player_id", "receiver_player_id"]
def play(**k):
    d = dict.fromkeys(COLS, ""); d.update({"game_id": "g1", "season_type": "REG", "week": 1, "posteam": "KC", "defteam": "BUF", "home_team": "KC", "away_team": "BUF", "home_score": 24, "away_score": 20, "epa": 0.1, "pass": 0, "rush": 0, "special": 0,
             "play_type": "run", "down": 1, "yardline_100": 50, "yards_gained": 4, "fixed_drive": 1, "fixed_drive_result": "Punt", "drive": 1, "drive_time_of_possession": "5:30"}); d.update(k); d.setdefault("qb_epa", d["epa"])
    if d["qb_epa"] == "": d["qb_epa"] = d["epa"]
    return d
def write(path, rows, cols=None):
    op = gzip.open if path.endswith(".gz") else open
    with op(path, "wt", newline="") as f: w = csv.DictWriter(f, cols or list(rows[0])); w.writeheader(); w.writerows(rows)
    return path
tmp = tempfile.mkdtemp(prefix="nflu-stats-test-")
Q, RB, WR = "00-0000001", "00-0000002", "00-0000003"
ps = lambda **k: play(**dict({"pass": 1, "play_type": "pass", "passer_id": Q, "id": Q, "passer_player_id": Q}, **k)); ru = lambda **k: play(**dict({"rush": 1, "rusher_id": RB, "id": RB, "rusher_player_id": RB}, **k))
rows = [ps(epa=1.0, yards_gained=25, air_yards=22, complete_pass=1, passing_yards=25, receiver_player_id=WR), ps(epa=-0.5, yards_gained=0, air_yards=5, receiver_player_id=WR, third_down_failed=1, down=3),
        ps(epa=-1.5, yards_gained=-7, sack=1, qb_hit=1), ps(epa=0.6, yards_gained=0, play_type="no_play"),                                   # a penalty: in the averages, not in yards, sacks or hits
        ru(epa=0.4, yards_gained=12, third_down_converted=1, down=3, yardline_100=30), ru(epa=-0.4, yards_gained=0),
        ru(epa=0.5, yards_gained=3, yardline_100=3, fixed_drive=2, drive=2, fixed_drive_result="Touchdown", drive_time_of_possession="4:30"),
        ru(epa=-0.9, qb_kneel=1, play_type="qb_kneel"), ps(epa=-0.9, qb_spike=1, play_type="qb_spike"), ps(epa=0.9, two_point_attempt=1),      # none of these three counts
        ru(epa=0.5, yards_gained=5, play_type="", posteam="BUF", defteam="KC", rusher_id="00-0000009", id="00-0000009", rusher_player_id="00-0000009"),      # no kind: a real play with a penalty after it (1999, 2000)
        ps(epa=0.2, qb_scramble=1, play_type="no_play", posteam="BUF", defteam="KC", passer_id="00-0000008", id="00-0000008", passer_player_id=""),
        play(epa=2.0, special=1, play_type="punt", down=4, posteam="BUF", defteam="KC"), ru(season_type="POST", epa=5), ru(epa=99)]
for i, r in enumerate(rows): r["play_id"] = i + 1
rows.append(dict(rows[0]))    # listed twice
b = S.pbp(write(os.path.join(tmp, "p.csv.gz"), rows, COLS)); o = b["O"]["KC"]; s = S.side("o", o, None)
ok((b["dup"], b["oddEpa"], len(b["games"])) == (1, 1, 1), "a repeated play and an impossible value are counted and left out; the playoffs are left out")
near(s["o_epa"], (1 - .5 - 1.5 + .6 + .4 - .4 + .5) / 7, "EPA per play: runs and passes with penalties, no kneel, spike or two-point try")
near(s["o_sr"], 4 / 7, "success rate"); near(s["o_ypp"], (25 + 0 - 7 + 12 + 0 + 3) / 6, "yards per play leaves the penalty out"); near(s["o_xpass"], 1 / 3, "explosive passes"); near(s["o_xrun"], 1 / 3, "explosive runs")
near(s["o_stuff"], 1 / 3, "stuffed"); near(s["o_sack"], 1 / 3, "sack rate"); ok(b["D"]["BUF"]["dsk"] == 1, "sacks are counted from the plays, credited to a player or not"); near(s["o_3d"], .5, "third downs"); near(s["o_rz"], 1.0, "one red-zone trip, one touchdown"); near(s["o_score"], .5, "drives that scored"); ok(s["o_4d"] is None, "no fourth-down try is unknown, not zero")
ok(b["O"]["BUF"]["n"] == 1 and b["O"]["BUF"]["yds"] == 5 and "00-0000009" in b["R"], "a play with no kind counts"); ok(not b["P"]["00-0000008"].get("scr", 0), "a scramble wiped out by a penalty does not"); near(o["top"], 600, "time of possession counts each drive once"); near(o["st"], -2.0, "special teams count for one side and against the other"); near(b["O"]["BUF"]["st"], 2.0, "and for the kicking side")
near(b["P"][Q].avg("epa"), (1 - .5 - 1.5 + .6) / 4, "a passer's EPA per dropback"); ok(b["P"][Q]["deepatt"] == 1 and b["P"][Q]["deepyd"] == 25, "deep passes"); near(b["W"][WR].avg("epa"), .25, "a receiver's EPA per target"); ok(b["R"][RB]["rz"] == 1 and b["R"][RB]["gl"] == 1, "carries by the goal line")
A, B = S.adjust([("X", "W", .2, 1e6), ("X", "Z", .0, 1e6), ("Y", "W", .1, 1e6), ("Y", "Z", -.1, 1e6)]); near(round(A["X"] - A["Y"], 3), .1, "the adjustment finds the gap between two offenses"); near(round(B["W"] - B["Z"], 3), .2, "and between two defenses")
A, _ = S.adjust([("X", "W", .5, 1)]); ok(abs(A["X"] - .5) < .01, "one play moves nobody away from average"); ok(S.adjust([]) == ({}, {}), "no games, no answer")
ok(S.people("3 G, 1 QB, 1 RB, 2 T, 1 TE, 3 WR") == {"G": 3, "QB": 1, "RB": 1, "T": 2, "TE": 1, "WR": 3} and S.people("junk") == {}, "personnel"); ok(S.clock("5:30") == 330 and S.clock("") is None, "clock")
raises(lambda: S.pbp(write(os.path.join(tmp, "bad.csv"), [{"game_id": 1}])), ValueError, "columns are missing", "a file without its columns is refused")

# ---- fetching: retry, wait when asked, give up, and never keep half a file
class Res(io.BytesIO):
    def __init__(self, body, head=None): super().__init__(body); self.headers = head or {}
    def __enter__(self): return self
    def __exit__(self, *a): self.close()
def err(code, **h): return urllib.error.HTTPError("u", code, "x", h, None)
def opener(*seq):
    left = list(seq)
    def f(req, timeout=None):
        x = left.pop(0)
        if isinstance(x, Exception): raise x
        return x
    f.left = left; return f
slept = []
w = S.Web(opener=opener(err(503), urllib.error.URLError("reset"), Res(b"abc", {"Content-Length": "3", "Last-Modified": "Fri, 01 Jan 2027 10:00:00 GMT"})), sleep=slept.append); path, f = w.get("https://x.test/a.csv")
ok(open(path, "rb").read() == b"abc" and f["modified"] == "2027-01-01T10:00:00Z" and len(f["sha256"]) == 64 and len(slept) == 2, "two failures, then the file, with its date and fingerprint")
slept.clear(); w.opener = opener(err(429, **{"Retry-After": "7"}), Res(b"x")); w.get("https://x.test/b.csv"); ok(slept == [7.0], "waits as long as it is asked to")
w.opener = opener(err(429, **{"Retry-After": "3600"})); raises(lambda: w.get("https://x.test/c.csv"), OSError, "asked to wait", "an hour's wait is a failure, not a wait")
w.opener = opener(err(404)); raises(lambda: w.get("https://x.test/d.csv"), S.Missing, "", "404 means not published"); w.opener = opener(err(403)); raises(lambda: w.get("https://x.test/d.csv"), OSError, "403", "refused is not asked again")
w.opener = opener(Res(b"ab", {"Content-Length": "9"})); raises(lambda: w.get("https://x.test/e.csv"), OSError, "cut short", "half a file is no file"); ok(not os.path.exists(os.path.join(w.dir, "e.csv")), "and is not left behind as one")
was, S.MAX_BYTES = S.MAX_BYTES, 2; w.opener = opener(Res(b"abcdef")); raises(lambda: w.get("https://x.test/f.csv"), OSError, "over", "an oversized answer stops"); S.MAX_BYTES = was; w.done(); ok(not os.path.exists(w.dir), "the downloads are removed")

# ---- a whole made-up season, through the whole program
R = random.Random(7); ID = lambda t, k: "00-%03d%04d" % (TEAMS.index(t), k)
def season(weeks=2):
    plays, sched = [], []; order = TEAMS[:]
    for wk in range(1, weeks + 1):
        order = [order[0]] + order[2:] + [order[1]]
        for g in range(16):
            h, a = order[g], order[31 - g]; gid = "%d_%02d_%s_%s" % (Y, wk, a, h); hs, as_ = R.randint(3, 40), R.randint(3, 40); sched.append({"game_id": gid, "season": Y, "game_type": "REG", "home_team": h, "away_team": a, "home_score": hs, "away_score": as_}); pid = 0
            for dr in range(8):
                o, d = (h, a) if dr % 2 else (a, h)
                for k in range(6):
                    pid += 1; base = dict(game_id=gid, play_id=pid, week=wk, posteam=o, defteam=d, home_team=h, away_team=a, home_score=hs, away_score=as_, fixed_drive=dr, drive=dr, drive_time_of_possession="3:45", epa=round(R.gauss(0, 1), 3), wp=.5, half_seconds_remaining=900, down=1 + k % 3, yardline_100=70 - 10 * k)
                    plays.append(ru(**dict(base, yards_gained=R.randint(-2, 12), rusher_id=ID(o, 2), id=ID(o, 2), rusher_player_id=ID(o, 2))) if k % 2 else
                                 ps(**dict(base, yards_gained=8, passing_yards=8, air_yards=R.randint(0, 30), complete_pass=1, cpoe=1, pass_oe=0, passer_id=ID(o, 1), id=ID(o, 1), passer_player_id=ID(o, 1), receiver_player_id=ID(o, 10 + (pid + dr) % 5))))
    return plays, sched
plays, sched = season()
def raw(table): return sorted({S.column(d["how"]) for d in DEFS["tables"][table] if d["kind"] == "raw" and d["unit"] != "weeks" and S.column(d["how"])})
def totals(plays, by_week=False):
    out = {}
    cols = sorted(set(sum((raw(k) for k in S.LISTED), [])) | {"fantasy_points", "fantasy_points_ppr", "carries", "targets"})
    for p in plays:
        for i, kind in ((p["passer_player_id"], "p"), (p["rusher_player_id"], "r"), (p["receiver_player_id"], "w")):
            if not i: continue
            k = (i, p["week"]) if by_week else i; r = out.setdefault(k, dict.fromkeys(cols, 0)); r.update(player_id=i, player_name=i, player_display_name="Player " + i, position={"p": "QB", "r": "RB", "w": "WR"}[kind], recent_team=p["posteam"], season_type="REG", week=p["week"])
            if kind == "p": r["attempts"] += 1; r["completions"] += 1; r["passing_yards"] += p["passing_yards"]
            if kind == "r": r["carries"] += 1; r["rushing_yards"] += p["yards_gained"]; r["fantasy_points"] += p["yards_gained"] / 10; r["fantasy_points_ppr"] += p["yards_gained"] / 10
            if kind == "w": r["targets"] += 1; r["receptions"] += 1; r["receiving_yards"] += 8; r["fantasy_points"] += .8; r["fantasy_points_ppr"] += 1.8
            r["games"] = len({q["game_id"] for q in plays if i in (q["passer_player_id"], q["rusher_player_id"], q["receiver_player_id"])}) if not by_week and not r["games"] else r["games"]
    return list(out.values())
def files(plays, sched):
    pl = totals(plays); tm = []
    for t in TEAMS:
        r = dict.fromkeys(raw("team"), 0); r.update(team=t, season_type="REG", def_sacks=0, games=len({p["game_id"] for p in plays if p["posteam"] == t}), passing_yards=sum(p["passing_yards"] for p in plays if p["posteam"] == t and p["passing_yards"] != ""), rushing_yards=sum(p["yards_gained"] for p in plays if p["posteam"] == t and p["rush"])); tm.append(r)
    snaps = [dict(game_type="REG", week=w, player=x["player_display_name"], gsis_id=x["player_id"], position=x["position"], team=x["recent_team"], offense_snaps=30, offense_pct=.5, defense_snaps=0, defense_pct=0, st_snaps=1, st_pct=.1) for x in pl for w in sorted({p["week"] for p in plays})]
    snaps += [dict(snaps[0]), dict(snaps[0], gsis_id="", player="Nobody Known")]
    ftn = [dict(nflverse_game_id=p["game_id"], nflverse_play_id=p["play_id"], is_motion="TRUE" if i % 2 else "FALSE", is_play_action="TRUE" if i % 4 == 0 else "FALSE", n_defense_box=7, n_blitzers=52 if i == 3 else i % 2, n_pass_rushers=4, is_drop="FALSE", is_catchable_ball="TRUE", is_contested_ball="FALSE") for i, p in enumerate(plays)]
    return {"play_by_play_%d.csv.gz" % Y: (plays, COLS), "stats_team_reg_%d.csv" % Y: (tm, None), "stats_player_reg_%d.csv" % Y: (pl + [dict(pl[0], player_id="", player_display_name="")], None), "stats_player_week_%d.csv" % Y: (totals(plays, True), None), "snap_counts_new_%d.csv" % Y: (snaps, None), "ftn_charting_%d.csv" % Y: (ftn, None), "games.csv": (sched, None)}
class Fake:
    """Stands in for the web: files from memory, each with a date, and faults on request."""
    def __init__(self, fs, day=1): self.dir = tempfile.mkdtemp(dir=tmp); self.fs, self.day, self.bad, self.gets = fs, {k: day for k in fs}, {}, 0
    def _(self, url):
        k = url.rsplit("/", 1)[1]
        if k in self.bad: raise self.bad[k]
        if k not in self.fs: raise S.Missing(url)
        return k
    def head(self, url): return {"modified": "2027-01-%02dT00:00:00Z" % self.day[self._(url)], "bytes": 1}
    def get(self, url): k = self._(url); self.gets += 1; r, c = self.fs[k]; return write(os.path.join(self.dir, k), r, c), {"url": url, "at": "2027-01-09T00:00:00Z", "modified": self.head(url)["modified"], "bytes": 1, "sha256": "0" * 64}
out = os.path.join(tmp, "stats"); os.makedirs(out); web = Fake(files(plays, sched)); said = []
go = lambda **k: S.run([Y], out, web, log=said.append, D=DEFS, cur=Y, **k); get = lambda p="%d.json" % Y: json.load(open(os.path.join(out, p)))
ok(go() == ([Y], []), "a season is collected: " + str(said)); d = get(); c = get("charting/%d.json" % Y); cov = get("coverage.json")
ok(d["games"] == 32 and d["through"] == 2 and len(d["tables"]["team"]["rows"]) == 32 and len(d["tables"]["passing"]["rows"]) == 32, "every game, team and passer"); ok(all(x["off"] == 0 for x in d["checks"]), "the checks agree: " + str([x for x in d["checks"] if x["off"]]))
ok(all(k in d["sources"]["nflverse-pbp"] for k in ("url", "at", "modified", "sha256", "rows")), "each source with its address, time, date, fingerprint and size"); ok(d["notes"]["rowsWithoutPlayer"] == 1 and d["notes"]["snapPlayersWithoutId"] == 1 and d["notes"]["duplicateSnapRows"] == 1, "what could not be matched is counted")
ok(set(d["tables"]) == {"team", "snaps"} | set(S.LISTED) and not any("Chart" in k for k in d["tables"]) and "SA" in c["licence"] and "FTN" in c["credit"], "charting is kept apart, with its licence and credit"); ok(c["sources"]["nflverse-ftn"]["odd"] == 1, "a blitz of 52 is counted and not used")
col = lambda t, k, x=None: [r[(x or get())["tables"][t]["cols"].index(k)] for r in (x or get())["tables"][t]["rows"]]
ok(all(v is None for v in col("teamChart", "prs", c)) and all(v is not None for v in col("teamChart", "mot", c)), "without the participation file its statistics are unknown"); ok(len(col("fantasy", "wk")[0]) == 2 and all(v is not None for v in col("fantasy", "wksnap")[0]), "weeks")
near(sum(sum(r[1:] and [r[d["tables"]["passing"]["cols"].index("yds")]]) for r in d["tables"]["passing"]["rows"]), sum(p["passing_yards"] for p in plays if p["pass"]), "the yards add up")
x = cov["seasons"][0]; ok(x["games"] == x["scheduled"] == 32 and x["tables"]["passing"]["fill"][0] == 32 and x["tables"]["teamChart"]["rows"] == 32, "coverage is counted from the files"); ok(get("sync.json")["sources"]["nflverse-participation"]["missing"] is True, "not published is not a failure")
text = open(os.path.join(out, "%d.json" % Y)).read(); g0 = web.gets; ok(go() == ([], []) and web.gets == g0, "nothing new: nothing is downloaded again"); go(force=True); strip = lambda t: json.dumps({k: v for k, v in json.loads(t).items() if k != "made"}); ok(strip(open(os.path.join(out, "%d.json" % Y)).read()) == strip(text), "the same files give the same numbers")
block = S.page_block(out, DEFS, Y); ok(block["season"] == Y and block["tables"]["receiving"]["of"] == 160 and len(block["tables"]["receiving"]["rows"]) == 130 and block["span"]["teamChart.prs"] is None and block["span"]["passing.yds"] == [Y, Y, 1], "what the page carries")
# a source that fails, a source that shrinks, a file that changes
keep = open(os.path.join(out, "%d.json" % Y)).read(); pbp_name, pl_name = "play_by_play_%d.csv.gz" % Y, "stats_player_reg_%d.csv" % Y
web.bad[pbp_name] = OSError("HTTP 503"); ok(go(force=True) == ([], [Y]) and open(os.path.join(out, "%d.json" % Y)).read() == keep and "503" in get("sync.json")["sources"]["nflverse-pbp"]["error"], "a failed download leaves the file alone and is reported"); web.bad.clear()
good = web.fs; web.fs = files([p for p in plays if p["week"] == 1], sched[:16]); web.day = {k: 2 for k in web.fs}; ok(go()[1] == [Y] and open(os.path.join(out, "%d.json" % Y)).read() == keep and any("smaller" in s for s in said), "a season with fewer games is refused"); web.fs = good
short = dict(good); short["stats_team_reg_%d.csv" % Y] = (good["stats_team_reg_%d.csv" % Y][0][:31], None); web.fs = short; ok(go()[1] == [Y] and any("31 teams" in s for s in said), "a missing team is refused")
twice = dict(good); twice[pl_name] = (good[pl_name][0] + [dict(good[pl_name][0][0])], None); web.fs = twice; ok(go()[1] == [Y] and any("lists" in s and "twice" in s for s in said), "a player listed twice is refused"); web.fs = good
web.bad["snap_counts_new_%d.csv" % Y] = OSError("HTTP 500"); web.bad["ftn_charting_%d.csv" % Y] = OSError("HTTP 500"); old = open(os.path.join(out, "charting", "%d.json" % Y)).read()
ok(go(force=True) == ([Y], []) and get()["sources"]["nflverse-snaps"]["kept"] and col("snaps", "off") and open(os.path.join(out, "charting", "%d.json" % Y)).read() == old, "without the snap or charting file, the rest is refreshed and their last good tables stay, marked"); web.bad.clear()
fixed = [dict(r) for r in good[pl_name][0]]; fixed[0]["passing_yards"] += 5; web.fs = dict(good, **{pl_name: (fixed, None)}); ok(go(force=True)[0] == [Y], "a corrected file is taken"); log = [json.loads(l) for l in open(os.path.join(out, "corrections.ndjson"))]
ok(len(log) == 1 and log[0]["now"] - log[0]["was"] == 5 and log[0]["stat"] == "yds" and log[0]["source"] == "nflverse-player-stats" and get()["sources"]["nflverse-snaps"].get("kept") is None, "the change is recorded with both values"); ok([x for x in get()["checks"] if x["id"] == "passyds"][0]["cases"][0][1:] == [log[0]["now"] - log[0]["was"] + 32 * 2 * 12 * 8, 32 * 2 * 12 * 8], "and the two sources now differ, both values shown")
ok(get("coverage.json")["corrections"] == 1, "and counted");
# faults found in review
tm_name, sn_name, ft_name = "stats_team_reg_%d.csv" % Y, "snap_counts_new_%d.csv" % Y, "ftn_charting_%d.csv" % Y; err = lambda i: get("sync.json")["sources"][i]["error"]; base = dict(good, **{pl_name: (fixed, None)}); web.fs = base; lines = lambda: len(open(os.path.join(out, "corrections.ndjson")).readlines())
at = get("sync.json")["sources"]["nflverse-team-stats"]["lastOk"]; later = S.now_utc() + S.datetime.timedelta(hours=1); web.fs = dict(base, **{tm_name: (good[tm_name][0][:31], None)})
ok(go(force=True, now=later)[1] == [Y] and "not used" in err("nflverse-pbp") and "31 teams" in err("nflverse-pbp") and get("sync.json")["sources"]["nflverse-team-stats"]["lastOk"] == at, "files that came but were refused are a failure in the record, not a success")
web.fs = base; web.day = {k: 1 for k in good}; go(force=True); web.bad[sn_name] = OSError("HTTP 503"); go(); ok(err("nflverse-snaps") == "HTTP 503" and err("nflverse-pbp") is None, "a failed check is blamed on the right source"); web.bad.clear(); ok(go() == ([], []) and err("nflverse-snaps") is None, "and cleared by the next good check, with nothing new to fetch")
web.fs = dict(base, **{ft_name: (good[ft_name][0][:20], None)}); old = open(os.path.join(out, "charting", "%d.json" % Y)).read(); ok(go(force=True) == ([Y], []) and open(os.path.join(out, "charting", "%d.json" % Y)).read() == old and "was" in err("nflverse-ftn"), "a charting file cut short does not replace the good one")
web.fs = dict(base, **{sn_name: (good[sn_name][0][:20], None)}); ok(go(force=True) == ([Y], []) and get()["sources"]["nflverse-snaps"]["kept"] and "was" in err("nflverse-snaps"), "a snap file cut short keeps the last table and does not stop the rest")
hollow = [dict(r, receiving_yards="") for r in fixed]; web.fs = dict(base, **{pl_name: (hollow, None)}); ok(go(force=True)[1] == [Y] and "receiving.yds" in err("nflverse-pbp"), "a column that lost its values is refused")
web.fs = base; ok(go(force=True)[0] == [Y], "back to good"); k0 = lines(); p3, s3 = season(3); more = files(p3, s3)
web.fs = dict(more, **{tm_name: good[tm_name]}); ok(go(force=True)[0] == [Y], "the plays arrive first"); k1 = lines(); web.fs = more; ok(go(force=True)[0] == [Y] and lines() == k1, "and the team file later: new games, not corrections")
os.remove(os.path.join(out, "coverage.json")); web.day = {k: 1 for k in more}; go(); ok(get("coverage.json")["seasons"][0]["games"] == 48, "a count lost when a run stopped half-way is made again")
zz = os.path.join(web.dir, "broken.csv.gz"); raw_gz = gzip.compress(b"a,b\n" * 50000); open(zz, "wb").write(raw_gz[:60] + b"\xff" * 40 + raw_gz[100:]); was_get = web.get; web.get = lambda url: (zz, was_get(url)[1]) if pbp_name in url else was_get(url); ok(go(force=True)[1] == [Y] and "not used" in err("nflverse-pbp"), "a damaged archive is a failure, not a crash"); web.get = was_get
web.fs = {"games.csv": more["games.csv"]}; ok(S.run([Y + 1], out, web, log=said.append, D=DEFS, cur=Y + 1) == ([], []) and get("sync.json")["sources"]["nflverse-pbp"]["missing"] and "2027" in err("nflverse-pbp"), "before a season's first files: nothing published yet, not a fault")
tt = {t: dict(w=0, l=0, t=0, pf=0, pa=0) for t in ("LA", "BAL")}; S.whole_record(tt, {"games": {}}, {"x": (10.0, 20.0, "BAL", "LA")}); ok(tt["LA"] == dict(w=1, l=0, t=0, pf=20, pa=10) and tt["BAL"]["l"] == 1, "a past game with no plays still counts in the record")
ok(S.pack({"a": {"tgt": 0.0}}, DEFS["tables"]["receiving"], 2005)["rows"][0][DEFS["tables"]["receiving"].index(next(x for x in DEFS["tables"]["receiving"] if x["id"] == "tgt")) + 1] is None, "a season before a statistic was kept shows nothing, not zero")
ok(S.current_season(S.datetime.date(2027, 1, 1)) == 2026 and S.current_season(S.datetime.date(2026, 9, 9)) == 2026, "January belongs to last year's season")

# ---- the definitions and the saved files
for t, ds in DEFS["tables"].items():
    ok(len({x["id"] for x in ds}) == len(ds) and all(x["kind"] in ("raw", "calculated", "estimated") and x["unit"] in S.PLACES or x["unit"] == "weeks" for x in ds) and all(x["from"] in S.SOURCES and x["how"] for x in ds), t + ": every statistic has a kind, a unit, a source and a formula")
folder = os.path.join(ROOT, "data", "stats"); cov = json.load(open(os.path.join(folder, "coverage.json"))); again = S.coverage(folder, DEFS)
ok(cov["seasons"] == json.loads(json.dumps(again["seasons"])), "the saved coverage is what the saved files hold")
for x in cov["seasons"]: ok(x["version"] == S.VERSION and x["games"] <= (x["scheduled"] or 999) and x["tables"]["team"]["rows"] == (31 if x["season"] < 2002 else 32), "%d is complete enough to show" % x["season"])
shutil.rmtree(tmp); print("ok: statistics collector passes (%d checks)" % n)
