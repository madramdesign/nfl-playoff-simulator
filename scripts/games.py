#!/usr/bin/env python3
"""One small file for every finished game of the season (F58 part two, DEC-077): score by quarter, scoring plays, drives, team
statistics, every player's box score and the win chance play by play, worked out from nflverse's play-by-play and weekly
player files, and the officials who worked it, from nflverse's officials file (DEC-081). The server gives them at
/api/past/<game id>, in the shape of a game detail (lib/contract.js, validateGameDetail).

Usage: python3 scripts/games.py [--season N] [--force] [--cache DIR]     after scripts/stats.py in the data fetch
Writes data/games/<season>/<game id>.json and index.json. A game whose parts do not add up to its final score is left out and
named in the index. A failed or smaller download replaces nothing. Shown only: nothing here goes into the forecast."""
import argparse, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stats import SOURCES, Table, Web, current_season, iso, now_utc, num, write_whole, yes

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOLDER = os.path.join(ROOT, "data", "games")
VERSION = 2              # raise it when the sums or words change: every game is then written again
NEED = ("game_id", "play_id", "posteam", "defteam", "qtr", "time", "play_type", "yards_gained", "sp", "home_team", "away_team", "home_score", "away_score", "total_home_score", "total_away_score", "fixed_drive", "fixed_drive_result", "vegas_home_wp", "td_team", "td_player_id")
TEAM_WEEKS = "https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_week_{s}.csv"
OFFICIALS = "https://github.com/nflverse/nflverse-data/releases/download/officials/officials.csv.gz"      # every season in one small file, a day or so behind the games
MOVED = {"OAK": "LV", "SD": "LAC", "STL": "LAR", "LA": "LAR"}
ab = lambda t: MOVED.get(t, t)
whole = lambda v: int(round(num(v) or 0))
yd = lambda v: "%d" % whole(v)
secs = lambda s: int(s.split(":")[0]) * 60 + int(s.split(":")[1]) if s and ":" in s else 0


def rating(c, a, y, td, i):
    """The NFL's passer rating."""
    if not a: return None
    cap = lambda v: max(0.0, min(2.375, v))
    return (cap((c / a - .3) * 5) + cap((y / a - 3) * .25) + cap(td / a * 20) + cap(2.375 - i / a * 25)) / 6 * 100


def score_text(g, name):
    """A scoring play in our own words, from the file's fields, never its sentence. name: player id to full name."""
    who = lambda k: name.get(g(k + "_player_id")) or g(k + "_player_name") or "a player"
    if g("field_goal_result") == "made": return "%s %d-yard field goal" % (who("kicker"), whole(g("kick_distance"))), "FG", "Field goal"
    if yes(g("safety")): return "Safety", "SF", "Safety"
    if g("td_team"):
        y, kind = whole(g("yards_gained")), g("play_type"); own = g("td_team") == g("posteam")
        if yes(g("pass_touchdown")) and own: t = "%s %d-yard catch from %s" % (who("td"), y, who("passer"))
        elif yes(g("rush_touchdown")) and own: t = "%s %d-yard run" % (who("td"), y)
        elif kind == "kickoff": t = "%s kickoff return" % who("td")
        elif kind == "punt": t = "%s %s" % (who("td"), "blocked punt return" if yes(g("punt_blocked")) else "punt return")
        elif kind == "field_goal": t = "%s return of a missed or blocked kick" % who("td")
        elif yes(g("interception")) and not own: t = "%s interception return" % who("td")
        else: t = "%s fumble recovery" % who("td") if g("fumble_recovery_1_player_id") == g("td_player_id") else "%s touchdown" % who("td")
        return t, "TD", "Touchdown"
    return None


def try_text(g, name):
    """What came after a touchdown, or None when this play is not a try."""
    r, k = g("extra_point_result"), name.get(g("kicker_player_id")) or g("kicker_player_name") or "kick"
    two = yes(g("defensive_two_point_conv"))
    if two: return " (%s; the defense ran it back for two)" % ("two-point try failed" if yes(g("two_point_attempt")) else "%s kick no good" % k)
    if r: return " (%s kick %s)" % (k, "good" if r == "good" else "no good")
    if yes(g("two_point_attempt")): return " (two points %s)" % ("good" if g("two_point_conv_result") == "success" else "no good")
    return None


# box score: key, title, what a player needs to be listed, how the rows are sorted, and the columns
n = lambda k: (lambda r: whole(r(k)))
one = lambda v: ("%.1f" % v).rstrip("0").rstrip(".") if v else "0"
BOX = [
    ("passing", "Passing", ("attempts", "sacks_suffered"), "passing_yards", [("C/ATT", lambda r: "%d/%d" % (n("completions")(r), n("attempts")(r))), ("YDS", lambda r: yd(r("passing_yards"))), ("AVG", lambda r: "%.1f" % (n("passing_yards")(r) / n("attempts")(r)) if n("attempts")(r) else "–"), ("TD", lambda r: yd(r("passing_tds"))),
        ("INT", lambda r: yd(r("passing_interceptions"))), ("SACKS", lambda r: "%d-%d" % (n("sacks_suffered")(r), abs(n("sack_yards_lost")(r)))), ("RTG", lambda r: (lambda v: "–" if v is None else "%.1f" % v)(rating(n("completions")(r), n("attempts")(r), n("passing_yards")(r), n("passing_tds")(r), n("passing_interceptions")(r))))]),
    ("rushing", "Rushing", ("carries",), "rushing_yards", [("CAR", lambda r: yd(r("carries"))), ("YDS", lambda r: yd(r("rushing_yards"))), ("AVG", lambda r: "%.1f" % (n("rushing_yards")(r) / max(1, n("carries")(r)))), ("TD", lambda r: yd(r("rushing_tds")))]),
    ("receiving", "Receiving", ("targets", "receptions"), "receiving_yards", [("REC", lambda r: yd(r("receptions"))), ("YDS", lambda r: yd(r("receiving_yards"))), ("AVG", lambda r: "%.1f" % (n("receiving_yards")(r) / n("receptions")(r)) if n("receptions")(r) else "–"), ("TD", lambda r: yd(r("receiving_tds"))), ("TGTS", lambda r: yd(r("targets")))]),
    ("fumbles", "Fumbles", ("fumbles_total",), "fumbles_total", [("FUM", lambda r: yd(r("fumbles_total"))), ("LOST", lambda r: yd(r("fumbles_lost_total")))]),
    ("defensive", "Defense", ("def_tackles_solo", "def_tackles_with_assist", "def_tackle_assists", "def_sacks", "def_qb_hits", "def_pass_defended", "def_interceptions", "def_fumbles_forced"), "def_tackles_solo",
        [("SOLO", lambda r: yd(r("def_tackles_solo"))), ("WITH", lambda r: yd(r("def_tackles_with_assist"))), ("AST", lambda r: yd(r("def_tackle_assists"))), ("SACKS", lambda r: one(num(r("def_sacks")) or 0)), ("TFL", lambda r: yd(r("def_tackles_for_loss"))), ("PD", lambda r: yd(r("def_pass_defended"))), ("QB HTS", lambda r: yd(r("def_qb_hits"))), ("INT", lambda r: yd(r("def_interceptions"))), ("FF", lambda r: yd(r("def_fumbles_forced"))), ("TD", lambda r: yd(r("def_tds")))]),
    ("returns", "Returns", ("punt_returns", "kickoff_returns"), "kickoff_return_yards", [("KR", lambda r: yd(r("kickoff_returns"))), ("KR YDS", lambda r: yd(r("kickoff_return_yards"))), ("PR", lambda r: yd(r("punt_returns"))), ("PR YDS", lambda r: yd(r("punt_return_yards")))]),
    ("kicking", "Kicking", ("fg_att", "pat_att"), "fg_made", [("FG", lambda r: "%d/%d" % (n("fg_made")(r), n("fg_att")(r))), ("LONG", lambda r: yd(r("fg_long")) if n("fg_made")(r) else "–"), ("XP", lambda r: "%d/%d" % (n("pat_made")(r), n("pat_att")(r))), ("PTS", lambda r: "%d" % (3 * n("fg_made")(r) + n("pat_made")(r)))]),
    ("punting", "Punting", ("pt_att",), "pt_yards", [("NO", lambda r: yd(r("pt_att"))), ("YDS", lambda r: yd(r("pt_yards"))), ("AVG", lambda r: "%.1f" % (n("pt_yards")(r) / max(1, n("pt_att")(r)))), ("IN 20", lambda r: yd(r("pt_inside_20"))), ("LONG", lambda r: yd(r("pt_long")))]),
]


def boxes(path):
    """{game id: {team: [groups]}} and {player id: full name}, from the weekly player file."""
    t, out, name = Table(path, ("player_id", "player_display_name", "game_id", "team", "attempts", "carries", "def_tackles_solo", "fg_att", "pt_att")), {}, {}
    for r in t:
        if r("player_id") and r("player_display_name"): name[r("player_id")] = r("player_display_name")
        if not r("game_id") or not r("player_display_name"): continue      # team rows with no player
        side = out.setdefault(r("game_id"), {}).setdefault(r("team"), {})
        for key, title, any_of, by, cols in BOX:
            if any(num(r(k)) for k in any_of): side.setdefault(key, []).append((-(num(r(by)) or 0), r("player_display_name"), [f(r) for _, f in cols]))
    done = {g: {tm: [{"key": k, "title": title, "labels": [c for c, _ in cols], "rows": [{"name": w, "stats": s} for _, w, s in sorted(rows[k])[:40]]} for k, title, _, _, cols in BOX if k in rows] for tm, rows in sides.items()} for g, sides in out.items()}
    return done, name


class Side:
    def __init__(self): self.v = dict.fromkeys("plays pyd ryd att cmp car sk skyd fd d3 c3 d4 c4 pen penyd giv ints fl top rz rztd".split(), 0)
    def add(self, k, x=1): self.v[k] += x


def team_rows(path):
    """{(game id, team): figures} where nflverse's own team file is the better count (a lateral, a fumble on a return, a
    penalty it reads from the sentence): seven of 3,856 figures differed in the first 241 games."""
    return {(r("game_id"), r("team")): {"pyd": whole(r("passing_yards")) - abs(whole(r("sack_yards_lost"))), "ryd": whole(r("rushing_yards")), "pen": whole(r("penalties")), "penyd": whole(r("penalty_yards")), "fl": whole(r("fumbles_lost_total")), "ints": whole(r("passing_interceptions"))} for r in Table(path, ("game_id", "team", "passing_yards", "sack_yards_lost", "rushing_yards", "penalties", "penalty_yards", "fumbles_lost_total", "passing_interceptions"))}


def crews(path):
    """{game id: [{name, position}]}, the referee first, as the NFL's game reports name them. A game without exactly one referee,
    or with more people than a crew has, is left out: a wrong crew is worse than none."""
    out = {}
    for r in Table(path, ("game_id", "official_name", "position")):
        o = {"name": " ".join(r("official_name").split()), "position": " ".join(r("position").split())}
        if o["name"] and o["position"] and len(o["name"]) <= 60 and len(o["position"]) <= 30 and o not in out.setdefault(r("game_id"), []): out[r("game_id")].append(o)
    first = lambda o: o["position"] != "Referee"
    return {g: sorted(c, key=first) for g, c in out.items() if sum(not first(o) for o in c) == 1 and len(c) <= 10}


def games(path, name, box, made, better_rows=None):
    """Every finished game in the play-by-play. better_rows: team_rows' answer, or None. Returns {id: detail} and {id: why it was left out}."""
    acc, seen = {}, set()
    for g in Table(path, NEED):
        gid, key = g("game_id"), (g("game_id"), g("play_id"))
        if key in seen or num(g("home_score")) is None: continue
        seen.add(key)
        a = acc.get(gid)
        if a is None: a = acc[gid] = {"home": g("home_team"), "away": g("away_team"), "hs": whole(g("home_score")), "as": whole(g("away_score")), "wp": [], "score": [], "q": {}, "drives": {}, "side": {g("home_team"): Side(), g("away_team"): Side()}, "last": 0, "at": (0, 0), "ended": False,
                                      "info": {"venue": g("stadium")[:80] or None, "city": None, "broadcast": None, "attendance": None, "weather": {"tempF": num(g("temp")), "text": ("Indoors" if g("roof") in ("dome", "closed") and g("location") != "Neutral" else "")}, "officials": []}}
        q = whole(g("qtr")); a["last"] = max(a["last"], q); a["ended"] = a["ended"] or "END GAME" in g("desc").upper()
        h, w = num(g("total_home_score")), num(g("total_away_score"))
        if h is not None and w is not None and h >= a["at"][1] and w >= a["at"][0]: a["at"] = (w, h); a["q"][q] = (w, h)
        p = num(g("vegas_home_wp"))
        if p is not None and g("play_type"): a["wp"].append(round(p, 3))
        o, d, kind, y = g("posteam"), g("defteam"), g("play_type"), num(g("yards_gained")) or 0
        if yes(g("penalty")) and g("penalty_team") in a["side"] and num(g("penalty_yards")) is not None: s = a["side"][g("penalty_team")]; s.add("pen"); s.add("penyd", num(g("penalty_yards")))
        if o in a["side"] and not yes(g("two_point_attempt")):
            s = a["side"][o]
            if kind in ("pass", "run", "qb_kneel", "qb_spike"):
                s.add("plays"); sack = yes(g("sack"))
                if kind == "run" or kind == "qb_kneel": s.add("ryd", y); s.add("car")
                else:
                    s.add("pyd", y)
                    if sack: s.add("sk"); s.add("skyd", -y)
                    else: s.add("att"); s.add("cmp", int(yes(g("complete_pass"))))
                for k in ("3", "4"):
                    dn = {"3": "third", "4": "fourth"}[k]
                    if yes(g(dn + "_down_converted")): s.add("d" + k); s.add("c" + k)
                    elif yes(g(dn + "_down_failed")): s.add("d" + k)
            if kind: s.add("fd", int(yes(g("first_down_rush")) or yes(g("first_down_pass")) or yes(g("first_down_penalty"))))
            if yes(g("interception")) and kind != "no_play": s.add("giv"); s.add("ints")
            if g("fumble_lost") and yes(g("fumble_lost")) and kind != "no_play":
                t = g("fumbled_1_team") if g("fumbled_1_team") in a["side"] else o
                a["side"][t].add("giv"); a["side"][t].add("fl")
        f = g("fixed_drive")
        if f and o in a["side"] and kind not in ("kickoff", "extra_point", ""):
            v = a["drives"].setdefault(f, {"team": o, "result": g("fixed_drive_result"), "plays": whole(g("drive_play_count")), "yards": whole(g("ydsnet")), "time": g("drive_time_of_possession"), "period": q, "rz": False})
            if (num(g("yardline_100")) or 100) <= 20: v["rz"] = True
        if yes(g("sp")) or g("extra_point_result") or yes(g("two_point_attempt")):
            after = try_text(g, name) if not g("td_team") or yes(g("two_point_attempt")) else None
            if after is not None:
                if a["score"] and a["score"][-1]["kind"] == "TD": x = a["score"][-1]; x["text"] += after; x["homeScore"], x["awayScore"] = whole(h), whole(w)
            else:
                st = score_text(g, name)
                if st:
                    team = g("td_team") or (d if st[1] == "SF" else o)
                    a["score"].append({"period": q, "clock": g("time").lstrip("0") if not g("time").startswith("00") else g("time")[1:], "team": ab(team), "text": st[0], "awayScore": whole(w), "homeScore": whole(h), "kind": st[1], "label": st[2]})
    out, left = {}, {}
    for gid, a in acc.items():
        if a["at"] != (a["as"], a["hs"]): left[gid] = "the plays add up to %d-%d, the final was %d-%d" % (a["at"] + (a["as"], a["hs"])); continue
        if (a["score"][-1]["awayScore"], a["score"][-1]["homeScore"]) != a["at"] if a["score"] else a["at"] != (0, 0): left[gid] = "the scoring plays do not end at the final score"; continue
        line, prev = {"away": [], "home": []}, (0, 0)
        for q in range(1, a["last"] + 1): at = a["q"].get(q, prev); line["away"].append(int(at[0] - prev[0])); line["home"].append(int(at[1] - prev[1])); prev = at
        drives = [v for _, v in sorted(a["drives"].items(), key=lambda x: float(x[0]))]
        for v in drives:
            s = a["side"][v["team"]]; s.add("top", secs(v["time"]))
            if v["rz"]: s.add("rz"); s.add("rztd", int(v["result"] == "Touchdown"))
        for t, s in a["side"].items():
            better = (better_rows or {}).get((gid, t))
            if better: s.v.update(better); s.v["giv"] = better["ints"] + better["fl"]
        A, H = a["side"][a["away"]].v, a["side"][a["home"]].v; mmss = lambda s: "%d:%02d" % (s // 60, s % 60)
        rows = [("firstDowns", "First downs", lambda v: "%d" % v["fd"]), ("totalYards", "Total yards", lambda v: "%d" % (v["pyd"] + v["ryd"])), ("totalOffensivePlays", "Plays", lambda v: "%d" % v["plays"]), ("yardsPerPlay", "Yards a play", lambda v: "%.1f" % ((v["pyd"] + v["ryd"]) / max(1, v["plays"]))),
                ("netPassingYards", "Passing yards (less sacks)", lambda v: "%d" % v["pyd"]), ("completionAttempts", "Completions, attempts", lambda v: "%d/%d" % (v["cmp"], v["att"])), ("sacksYardsLost", "Sacked, yards lost", lambda v: "%d-%d" % (v["sk"], v["skyd"])), ("rushingYards", "Rushing yards", lambda v: "%d" % v["ryd"]), ("rushingAttempts", "Rushing attempts", lambda v: "%d" % v["car"]),
                ("thirdDownEff", "Third downs", lambda v: "%d-%d" % (v["c3"], v["d3"])), ("fourthDownEff", "Fourth downs", lambda v: "%d-%d" % (v["c4"], v["d4"])), ("redZoneAttempts", "Red zone (touchdowns-trips)", lambda v: "%d-%d" % (v["rztd"], v["rz"])), ("turnovers", "Turnovers", lambda v: "%d" % v["giv"]), ("interceptions", "Interceptions thrown", lambda v: "%d" % v["ints"]), ("fumblesLost", "Fumbles lost", lambda v: "%d" % v["fl"]),
                ("totalPenaltiesYards", "Penalties, yards", lambda v: "%d-%d" % (v["pen"], v["penyd"])), ("possessionTime", "Possession", lambda v: mmss(v["top"]))]
        b = box.get(gid, {}); w = a["info"]["weather"]
        if w["tempF"] is None and not w["text"]: a["info"]["weather"] = None
        out[gid] = {"v": 1, "id": gid, "generatedAt": made, "source": "nflverse-pbp", "scope": "public", "credit": "Data: nflverse (CC BY 4.0)",
                    "header": {"away": ab(a["away"]), "home": ab(a["home"]), "state": "post", "period": a["last"], "clock": "0:00", "awayScore": a["as"], "homeScore": a["hs"], "detail": "Final" + ("/OT" if a["last"] > 4 else "")},
                    "winProb": [{"play": k + 1, "home": p} for k, p in enumerate(a["wp"]) if 0 <= p <= 1], "scoring": a["score"], "plays": [], "injuries": [], "linescore": line,
                    "teamStats": [{"key": k, "label": l, "away": f(A), "home": f(H)} for k, l, f in rows], "box": {"away": b.get(a["away"], []), "home": b.get(a["home"], [])}, "leaders": [],
                    "drives": [{"team": ab(v["team"]), "result": v["result"][:30], "plays": v["plays"], "yards": v["yards"], "time": v["time"][:8] or None, "period": v["period"], "score": v["result"] in ("Touchdown", "Field goal")} for v in drives][:40], "info": a["info"]}
        if not b: out[gid]["box"] = None
    return out, left


def load(p):
    try:
        with open(p, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return None


def run_games(season, folder=FOLDER, web=None, force=False, log=print):
    """Returns whether the plays were read again."""
    web = web or Web(); here = os.path.join(folder, str(season)); index = load(os.path.join(here, "index.json")) or {}; urls = {i: SOURCES[i][0].format(s=season) for i in ("nflverse-pbp", "nflverse-player-weeks")}; urls["nflverse-team-weeks"] = TEAM_WEEKS.format(s=season)
    if not force and index.get("version") == VERSION and all((index["sources"].get(i) or {}).get("modified") == web.head(u)["modified"] for i, u in urls.items()): log("games: nothing new"); return False
    got = {i: web.get(u) for i, u in urls.items()}; made = got["nflverse-pbp"][1]["modified"] or got["nflverse-pbp"][1]["at"]      # the file's own time, so an unchanged game stays the same file
    box, name = boxes(got["nflverse-player-weeks"][0]); new, left = games(got["nflverse-pbp"][0], name, box, made, team_rows(got["nflverse-team-weeks"][0]))
    if len(new) < .95 * len(index.get("games") or []): raise ValueError("%d games, was %d; nothing replaced" % (len(new), len(index["games"])))
    os.makedirs(here, exist_ok=True); wrote = 0
    for gid, d in new.items():
        p = os.path.join(here, gid + ".json"); old = load(p); d["info"]["officials"] = ((old or {}).get("info") or {}).get("officials") or []; same = lambda x: {k: v for k, v in x.items() if k != "generatedAt"}
        if old and same(old) == same(d): continue
        write_whole(p, json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n"); wrote += 1
    write_whole(os.path.join(here, "index.json"), json.dumps({"season": season, "version": VERSION, "made": iso(now_utc()), "sources": {i: {k: f.get(k) for k in ("url", "modified", "at", "bytes", "sha256")} for i, (_, f) in got.items()} | {i: f for i, f in (index.get("sources") or {}).items() if i == "nflverse-officials"}, "games": sorted(set(new) | {g for g in index.get("games") or [] if os.path.exists(os.path.join(here, g + ".json"))}), "left": left}, indent=1) + "\n")
    log("games: %d finished, %d written, %d left out%s" % (len(new), wrote, len(left), ": " + "; ".join("%s (%s)" % x for x in sorted(left.items())[:5]) if left else "")); return True


def run_officials(season, folder, web, reread, log):
    """Puts each game's crew in its saved file. A small download of its own, so a new officials file never means reading the plays again."""
    here = os.path.join(folder, str(season)); at = os.path.join(here, "index.json"); index = load(at)
    if not index or not reread and (index["sources"].get("nflverse-officials") or {}).get("modified") == web.head(OFFICIALS)["modified"]: return
    path, f = web.get(OFFICIALS); crew = crews(path); wrote = have = 0
    for gid in index["games"]:
        p = os.path.join(here, gid + ".json"); d = load(p); c = crew.get(gid) or []
        if not d: continue
        was = d["info"]["officials"]; have += bool(was or c)
        if c == was or len(c) < len(was): continue      # a shorter crew is a file cut short, not news
        d["info"]["officials"] = c; write_whole(p, json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n"); wrote += 1
    index["sources"]["nflverse-officials"] = {k: f.get(k) for k in ("url", "modified", "at", "bytes", "sha256")}; write_whole(at, json.dumps(index, indent=1) + "\n")
    log("officials: %d of %d games, %d changed" % (have, len(index["games"]), wrote))


def run(season, folder=FOLDER, web=None, force=False, log=print):
    web = web or Web(); reread = run_games(season, folder, web, force, log)
    try: run_officials(season, folder, web, reread, log)      # last, when the games are saved: whatever goes wrong here costs them nothing
    except Exception as e: log("officials: none this time, those already saved stay (%s)" % e)

if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("--season", type=int); p.add_argument("--force", action="store_true"); p.add_argument("--cache"); a = p.parse_args(); web = Web(a.cache)
    try: run(a.season or current_season(), web=web, force=a.force)
    finally: web.done()
