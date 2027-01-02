#!/usr/bin/env python3
"""Rebuild public/index.html from src/template.html and fresh schedule, results and betting lines.

Usage: python3 scripts/build.py [--csv games.csv] [--team-stats stats_team_week.csv] [--season 2026]
Without the file arguments it downloads both from nflverse. Standard library only.

Three ratings come out of this, all in the same units:
  rate   market rating, fitted to sportsbook point spreads (recent weeks weigh more)
  rate2  results rating: opponent-adjusted scoring margin (80%) and opponent-adjusted EPA margin (20%)
The weights, the ridge strengths and SHRINK come from scripts/backtest.py on the 2021-2025 seasons.
"""
import argparse, csv, datetime, hashlib, io, json, math, os, subprocess, tempfile, urllib.request, sys, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
TEAM_STATS = "https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_week_{season}.csv"
INJURIES = "https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_{season}.csv"
QB_VALUES = "https://raw.githubusercontent.com/greerreNFL/nfeloqb/main/qb_elos.csv"   # nfelo's published quarterback values; credit nfeloapp.com
QB_TEAM = {"LA": "LAR", "LV": "OAK"}     # nflverse abbreviation -> the one used in the quarterback file
QB_ELO_PER_VALUE = 3.3                   # the file's own convention: adjustment = 3.3 x (quarterback value - team baseline)
ELO_K, ELO_HFA, ELO_REGRESS = 20.0, 48.0, 1 / 3   # Elo is shown as a second opinion only; adding it to the blend did not help in the backtest
RESULTS_RIDGE = 4.0     # pulls results ratings toward average; worth about four phantom games against an average team
EPA_WEIGHT, EPA_SCALE = 0.2, 1.2
FUMBLE_POINTS, FUMBLE_LOST_SHARE = 4.0, 0.441   # a fumble lost above the league-average share is treated as about 4 points of luck
SHRINK = 0.8            # rating gaps overstate edges for games weeks away; the backtest's best scale
DIV = {"AFC East":["BUF","MIA","NE","NYJ"],"AFC North":["BAL","CIN","CLE","PIT"],"AFC South":["HOU","IND","JAX","TEN"],"AFC West":["DEN","KC","LV","LAC"],
       "NFC East":["DAL","NYG","PHI","WAS"],"NFC North":["CHI","DET","GB","MIN"],"NFC South":["ATL","CAR","NO","TB"],"NFC West":["ARI","LA","SF","SEA"]}
NICK = dict(BUF="Bills",MIA="Dolphins",NE="Patriots",NYJ="Jets",BAL="Ravens",CIN="Bengals",CLE="Browns",PIT="Steelers",HOU="Texans",IND="Colts",JAX="Jaguars",TEN="Titans",DEN="Broncos",KC="Chiefs",LV="Raiders",LAC="Chargers",DAL="Cowboys",NYG="Giants",PHI="Eagles",WAS="Commanders",CHI="Bears",DET="Lions",GB="Packers",MIN="Vikings",ATL="Falcons",CAR="Panthers",NO="Saints",TB="Buccaneers",ARI="Cardinals",LA="Rams",SF="49ers",SEA="Seahawks")
ELO_PER_POINT = 25.0   # one point of spread is worth about 25 rating points
DECAY = 0.75           # weight of a spread from one week earlier, relative to the latest week
RIDGE = 0.05

def num(x):
    try: return float(x)
    except (TypeError, ValueError): return None

def implied(ml): return (-ml) / (-ml + 100) if ml < 0 else 100 / (ml + 100)

def solve(M, v):
    n = len(v); M = [row[:] + [v[i]] for i, row in enumerate(M)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(M[r][c])); M[c], M[p] = M[p], M[c]
        for r in range(n):
            if r != c and M[r][c]:
                f = M[r][c] / M[c][c]
                for k in range(c, n + 1): M[r][k] -= f * M[c][k]
    return [M[i][n] / M[i][i] for i in range(n)]

class Fit:
    """Ridge fit of value = rating[home] - rating[away] + home edge."""
    def __init__(self): self.A = [[0.0] * 33 for _ in range(33)]; self.b = [0.0] * 33; self.n = 0
    def add(self, h, a, value, neutral, w=1.0):
        x = {h: 1.0, a: -1.0}
        if not neutral: x[32] = 1.0
        for i, xi in x.items():
            self.b[i] += w * xi * value
            for j, xj in x.items(): self.A[i][j] += w * xi * xj
        self.n += 1
    def solve(self, lam):
        A = [r[:] for r in self.A]
        for i in range(32): A[i][i] += lam
        A[32][32] += 1e-6
        s = solve(A, self.b); mean = sum(s[:32]) / 32
        return [v - mean for v in s[:32]], s[32]

def elo_ratings(text, season, asof=None):
    """Margin-aware Elo carried over from earlier seasons, as points above or below this season's average team."""
    elo = {}; cur = None
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["game_type"] == "REG" and num(r["home_score"]) is not None and int(r["season"]) <= season]
    for r in sorted(rows, key=lambda r: (int(r["season"]), int(r["week"]))):
        y, wk = int(r["season"]), int(r["week"])
        if y == season and asof is not None and wk > asof: continue
        if y != cur:
            cur = y
            for t in elo: elo[t] = 1500 + (elo[t] - 1500) * (1 - ELO_REGRESS)
        h, a = r["home_team"], r["away_team"]; m = float(r["home_score"]) - float(r["away_score"])
        d = elo.get(h, 1500.0) - elo.get(a, 1500.0) + (0 if r["location"] == "Neutral" else ELO_HFA); e = 1 / (1 + 10 ** (-d / 400))
        mult = math.log(abs(m) + 1) * 2.2 / ((d if m > 0 else -d) * .001 + 2.2)
        ch = ELO_K * mult * ((1 if m > 0 else 0 if m < 0 else .5) - e); elo[h] = elo.get(h, 1500.0) + ch; elo[a] = elo.get(a, 1500.0) - ch
    order = [t for ts in DIV.values() for t in ts]; vals = [elo.get(t, 1500.0) for t in order]; mean = sum(vals) / len(vals)
    return [round(v - mean, 1) for v in vals]

def qb_flags(text, season, inj_text):
    """Starting quarterbacks who show up on this week's injury report. A flag, not an adjustment: the lines already react to it."""
    if not inj_text: return None, None
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["game_type"] == "REG"]
    starter = {}
    for r in sorted((r for r in rows if num(r["home_score"]) is not None), key=lambda r: int(r["week"])):
        starter[r["home_team"]] = r["home_qb_name"]; starter[r["away_team"]] = r["away_qb_name"]
    inj = [r for r in csv.DictReader(io.StringIO(inj_text)) if r["position"] == "QB"]
    if not inj: return None, None
    week = max(int(r["week"]) for r in inj); order = [t for ts in DIV.values() for t in ts]; out = {}
    for r in inj:
        if int(r["week"]) != week or starter.get(r["team"]) != r["full_name"]: continue
        status, practice = r["report_status"], r["practice_status"]
        if status in ("Out", "Doubtful", "Questionable") or practice.startswith("Did Not") or practice.startswith("Limited"):
            out[str(order.index(r["team"]))] = {"name": r["full_name"], "status": status or None, "practice": practice or None}
    return out, week

# A name for comparing sources: letters only, without suffixes (FantasyPros writes "Patrick Mahomes II" and
# "Anthony Richardson Sr.", nflverse "Patrick Mahomes").
NAME_SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "v"}
def _plain(name):
    words = "".join(ch if ch.isalpha() else " " for ch in (name or "").lower()).split()
    return "".join(w for w in words if w not in NAME_SUFFIXES)

def fantasypros_qb(text, season, path=None, today=None):
    """Teams whose projected starting quarterback (FantasyPros weekly projections) is not the one who started their last game.
    A flag for the reasoning panel only. It is not used in the ratings: there is no history to backtest it against.
    Reads data/fantasypros/qb_top.json (each team's top-projected quarterback; scripts/fetch_fantasypros.py), never
    FantasyPros's raw answer, which this public repository does not keep."""
    path = path or os.path.join(ROOT, "data", "fantasypros", "qb_top.json")
    if not os.path.exists(path): return None
    try:
        raw = json.load(open(path)); teams = raw["teams"]; week = int(raw.get("week") or 0)
        fetched = datetime.datetime.fromisoformat(raw["fetched"]).date()
        best = {t: (v["name"], float(v["points"])) for t, v in teams.items() if isinstance(v, dict) and isinstance(v.get("name"), str)}
    except Exception as err:
        print("FantasyPros projections file could not be read:", err); return None
    if ((today or datetime.date.today()) - fetched).days > 4: print("FantasyPros projections are more than four days old; skipped"); return None
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["game_type"] == "REG"]
    last = {}
    for r in sorted((r for r in rows if num(r["home_score"]) is not None), key=lambda r: int(r["week"])):
        last[r["home_team"]] = r["home_qb_name"]; last[r["away_team"]] = r["away_qb_name"]
    order = [t for ts in DIV.values() for t in ts]; out = {}
    for team, (name, pts) in best.items():
        if team not in last or team not in order: continue
        if pts >= 5 and _plain(name) != _plain(last[team]): out[str(order.index(team))] = {"proj": name, "last": last[team], "points": round(pts, 1)}
    return {"week": week, "fetched": raw["fetched"][:10], "teams": out}

def fantasypros_status(path=None, today=None, week=None):
    """Quarterbacks' game status, practice lines and FantasyPros's chance of playing, per team index, from
    data/fantasypros/qb_status.json (scripts/fetch_fantasypros.py). A second opinion shown beside the starter estimate;
    not a model input. Dropped when more than two days old or for another week, so an old status is never shown as current."""
    path = path or os.path.join(ROOT, "data", "fantasypros", "qb_status.json")
    if not os.path.exists(path): return None
    try:
        raw = json.load(open(path)); fetched = datetime.datetime.fromisoformat(raw["fetched"]); teams = raw["teams"]; wk = int(raw.get("week") or 0)
    except Exception as err:
        print("FantasyPros status file could not be read:", err); return None
    if ((today or datetime.date.today()) - fetched.date()).days > 2: print("FantasyPros quarterback status is more than two days old; skipped"); return None
    if week is not None and wk and wk != week: print(f"FantasyPros quarterback status is for week {wk}, not week {week}; skipped"); return None
    order = [t for ts in DIV.values() for t in ts]; out = {}
    for team, rows in teams.items() if isinstance(teams, dict) else []:
        if team not in order or not isinstance(rows, list): continue
        keep = []
        for r in rows[:6]:
            if not isinstance(r, dict) or not isinstance(r.get("name"), str): continue
            c = r.get("playChance"); c = round(float(c), 2) if isinstance(c, (int, float)) and not isinstance(c, bool) and 0 <= c <= 1 else None
            pr = [p if p in ("DNP", "Limited", "Full") else None for p in (r.get("practice") or [])[:3]] if isinstance(r.get("practice"), list) else []
            keep.append({"name": r["name"][:60], "status": r["status"][:20] if isinstance(r.get("status"), str) else None, "injury": r["injury"][:40] if isinstance(r.get("injury"), str) else None, "practice": pr, "playChance": c})
        if keep: out[str(order.index(team))] = keep
    if not out: return None
    print(f"FantasyPros quarterback status: {sum(len(v) for v in out.values())} quarterbacks on {len(out)} teams, week {wk}")
    return {"fetched": raw["fetched"], "week": wk, "credit": "Based on data obtained from FantasyPros", "teams": out}

def clinch_status(text, season, path=None):
    """Who has clinched or is out, from data/clinch.json (scripts/clinch.R: nflseedR, tiebreakers included). Used only when every
    result it was worked out from is still the same here: later results can never undo a clinch, a changed one can."""
    path = path or os.path.join(ROOT, "data", "clinch.json")
    if not os.path.exists(path): return None
    try:
        raw = json.load(open(path)); teams, results = raw["teams"], raw["results"]
        if raw["season"] != season: print(f"clinching file is for {raw['season']}, not {season}; skipped"); return None
        now = {r["game_id"]: int(r["home_score"]) - int(r["away_score"]) for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["game_type"] == "REG" and r["home_score"] not in ("", "NA")}
        wrong = [k for k, v in results.items() if now.get(k) != v]
        if wrong or not results: print(f"clinching file does not match the results now ({', '.join(wrong[:3]) or 'none in it'}); skipped"); return None
        num = {"clinched": 1, "eliminated": -1, "alive": 0, "undecided": 0}; order = ["LA" if t == "LAR" else t for ts in DIV.values() for t in ts]
        rows = [[num[teams[t][k]] for k in ("playoffs", "division", "top")] for t in order]
    except Exception as err:
        print("clinching file could not be used:", repr(err)); return None
    if len(rows) != 32 or any((d > 0 or s > 0) and p <= 0 or s > 0 >= d for p, d, s in rows) or sum(r[0] > 0 for r in rows) > 14: print("clinching file contradicts itself; skipped"); return None
    print(f"clinching: {sum(r[0] > 0 for r in rows)} in, {sum(r[0] < 0 for r in rows)} out, from {len(results)} results")
    return {"source": str(raw.get("source", ""))[:40], "games": len(results), "teams": rows}

def qb_start(text, season, inj_text, today=None, fabric=None, mv=None, news=None):
    """Who is likely to start each team's next game (scripts/qb_starter.py: rates from past seasons' official injury
    reports and actual starters, in data/qb_starter_model.json). An estimate shown on the page; it is not used in the
    ratings or the win chances. None when the tables or this season's injury report are missing. fabric (the saved snapshot's
    reserve lists) and mv (moves_block) take away quarterbacks who cannot start; news carries reported changes alongside."""
    path = os.path.join(ROOT, "data", "qb_starter_model.json")
    if not os.path.exists(path) or not inj_text: return None
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import qb_starter
        names = ["LA" if t == "LAR" else t for ts in DIV.values() for t in ts]; held = {}
        for t, v in ((fabric or {}).get("injuries") or {}).items() if (fabric or {}).get("season") == season else []:
            held["LA" if t == "LAR" else t] = {"week": v.get("rosterWeek"), "names": [p["name"] for p in v.get("reserve") or [] if p.get("pos") == "QB" and p.get("name")]}
        kind = lambda g, w: "ir" if g == "reserve" and "injured reserve" in w else "retired" if "retired" in w else g
        dated = [(d, names[a], None if b is None else names[b], kind(*mv["codes"][c]), n) for d, a, b, c, n in mv["rows"]] if mv else []
        said = [dict(n, team="LA" if n.get("team") == "LAR" else n.get("team")) for n in news or [] if n.get("kind") == "qb_change"]
        model = json.load(open(path)); cur = qb_starter.current(model, text, inj_text, season, today or datetime.date.today(), held, dated, said)
    except Exception as err:
        print("quarterback starter estimate skipped:", err); return None
    order = [t for ts in DIV.values() for t in ts]; ev = model.get("evaluation", {})
    acc = {ph: {"n": e.get("n"), "pickRight": round(e.get("pickRight", 0), 3), "lastStarterRight": round(e.get("lastStarterRight", 0), 3)} for ph, e in ev.items()}
    print(f"quarterback starter estimate: {len(cur)} teams, {sum(1 for v in cur.values() if v['phase'] == 'final')} with the final report in")
    return {"asOf": (today or datetime.date.today()).isoformat(), "seasons": [model["seasons"][0], model["seasons"][-1]], "accuracy": acc,
            "teams": {str(order.index(t)): v for t, v in cur.items() if t in order}}

def qb_shift(text, season, qb_text, asof=None, news=None):
    """Rating shift for each team's results rating when its current quarterback differs in quality from the ones who
    produced its results: (current starter's pre-game adjustment) - (average adjustment over the season so far), in rating points.
    Backtest (scripts/backtest_qb.py): log loss 0.6383 with the shift against 0.6391 without, and 0.6335 against 0.6345 in games after a change.
    A starter named in data/news.json with no value this season gets no shift: a stale value is not evidence."""
    order = [t for ts in DIV.values() for t in ts]; shift = [0.0] * 32; info = {}
    if not qb_text: return shift, info
    games = {}
    for r in csv.DictReader(io.StringIO(text)):
        if r["season"] == str(season) and r["game_type"] == "REG" and num(r["home_score"]) is not None and (asof is None or int(r["week"]) <= asof): games[r["game_id"]] = int(r["week"])
    per = {t: [] for t in order}; latest = {}
    for r in csv.DictReader(io.StringIO(qb_text)):
        for s in "12":
            v = num(r.get(f"qb{s}_value_post")) or num(r.get(f"qb{s}_value_pre"))
            if v is not None and r.get("season") == str(season) and (r.get("game_id") in games): latest[r[f"qb{s}"]] = v
        if r.get("game_id") not in games: continue
        for t in order:
            s = "1" if r["team1"] == QB_TEAM.get(t, t) else "2" if r["team2"] == QB_TEAM.get(t, t) else None
            adj = num(r.get(f"qb{s}_adj")) if s else None; val = num(r.get(f"qb{s}_value_pre")) if s else None
            if adj is not None and val is not None: per[t].append((games[r["game_id"]], r[f"qb{s}"], adj, val))
    change = {n["team"]: n for n in (news or []) if n.get("kind") == "qb_change" and n.get("to")} if asof is None else {}
    for i, t in enumerate(order):
        rows = sorted(per[t])
        if not rows: continue
        mean = sum(x[2] for x in rows) / len(rows); wk, name, adj, val = rows[-1]; baseline = val - adj / QB_ELO_PER_VALUE
        if t in change and "".join(c for c in change[t]["to"].lower() if c.isalpha()) != "".join(c for c in name.lower() if c.isalpha()):
            new = change[t]["to"]; nv = latest.get(new)
            if nv is None: info[str(i)] = {"qb": new, "was": name, "shift": None}; continue
            adj = QB_ELO_PER_VALUE * (nv - baseline); name = new
        shift[i] = round(adj - mean, 1)
        if abs(shift[i]) >= 12.5: info[str(i)] = {"qb": name, "shift": round(shift[i] / ELO_PER_POINT, 1), "starts": sum(1 for x in rows if x[1] == name), "games": len(rows)}
    return shift, info

def lines_before(item):
    """Home win chances seen before a news item: from the latest snapshot dated before it, plus any `lineBefore` recorded with the item."""
    out = {}; d = os.path.join(ROOT, "data", "snapshots")
    if os.path.isdir(d):
        earlier = sorted(f for f in os.listdir(d) if f.endswith(".json") and f[:10] < item.get("date", ""))
        if earlier:
            try: out.update(json.load(open(os.path.join(d, earlier[-1]))).get("lines") or {})
            except Exception: pass
    out.update(item.get("lineBefore") or {})
    return {k: v for k, v in out.items() if ("_" + item["team"] + "_") in (k + "_") or k.endswith("_" + item["team"])}

def line_trail(data, days=28, today=None):
    """Each remaining game's home-win chance from the line, as saved in the daily forecasts (data/snapshots/), oldest
    first: {game id: [[YYYY-MM-DD, chance], ...]}. For the line-movement chart. Only dates on or before today, only
    games still to play, at most `days` days back. These are records of what the line was, not model inputs."""
    d = os.path.join(ROOT, "data", "snapshots"); out = {}
    if not os.path.isdir(d): return out
    end = today or datetime.date.today(); ids = {g[0] for g in data["games"]}
    for name in sorted(os.listdir(d)):
        if not (name.endswith(".json") and len(name) == 15): continue
        try: day = datetime.date.fromisoformat(name[:10])
        except ValueError: continue
        if day > end or (end - day).days > days: continue
        try: lines = json.load(open(os.path.join(d, name))).get("lines") or {}
        except Exception: continue
        for gid, p in lines.items() if isinstance(lines, dict) else []:
            if gid in ids and isinstance(p, (int, float)) and not isinstance(p, bool) and 0 < p < 1: out.setdefault(gid, []).append([name[:10], round(p, 4)])
    return {g: v for g, v in out.items() if len(v) >= 2}

def previous_snapshot():
    """The latest saved forecast from an earlier day (or today's first one if that is all there is), for the what-changed view."""
    d = os.path.join(ROOT, "data", "snapshots")
    if not os.path.isdir(d): return None
    files = sorted(f for f in os.listdir(d) if f.endswith(".json"))
    if not files: return None
    today = datetime.date.today().isoformat(); earlier = [f for f in files if f[:10] < today]
    try: s = json.load(open(os.path.join(d, (earlier or files)[-1])))
    except Exception: return None
    return {k: s.get(k) for k in ("v", "date", "built", "teams", "playoffs", "division", "superBowl", "lines", "played", "probs", "gaps", "games") if k in s}

def built_label(now=None):
    """The page's date, by UTC: GitHub's clock. A page built here in the evening must not look older than one GitHub built (alert 25)."""
    d = now or datetime.datetime.now(datetime.timezone.utc); return d.strftime("%b. ") + str(d.day) + d.strftime(", %Y")

def build(text, season, stats_text=None, asof=None):
    """asof=W rebuilds the picture as it stood after week W: later results are hidden and only lines through week W+1 are used."""
    teams, idx = [], {}
    for di, (dn, ts) in enumerate(DIV.items()):
        for t in ts:
            idx[t] = len(teams)
            teams.append({"a": "LAR" if t == "LA" else t, "n": NICK[t], "c": 0 if dn.startswith("AFC") else 1, "d": di, "dn": dn})
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["game_type"] == "REG"]
    lined = [int(r["week"]) for r in rows if num(r["spread_line"]) is not None]
    maxw = max(lined) if lined else 1
    if asof is not None: maxw = min(maxw, asof + 1)
    played, games = [], []
    market, points, epa_fit = Fit(), Fit(), Fit()
    epa = {}; fum = {}
    if stats_text:
        for r in csv.DictReader(io.StringIO(stats_text)):
            if r["season_type"] == "REG":
                epa[(r["game_id"], r["team"])] = (num(r["passing_epa"]) or 0) + (num(r["rushing_epa"]) or 0)
                fum[(r["game_id"], r["team"])] = (num(r["fumbles_lost_total"]) or 0) - FUMBLE_LOST_SHARE * (num(r["fumbles_total"]) or 0)
    for r in rows:
        a, h = idx[r["away_team"]], idx[r["home_team"]]; neutral = r["location"] == "Neutral"; wk = int(r["week"])
        known = asof is None or wk <= asof + 1
        sp = num(r["spread_line"])            # positive means the home team is favored
        if sp is not None and known:
            market.add(h, a, sp, neutral, DECAY ** (maxw - wk))
        if num(r["away_score"]) is not None and num(r["home_score"]) is not None and (asof is None or wk <= asof):
            played.append([a, h, int(float(r["away_score"])), int(float(r["home_score"])), int(r["week"])])
            eh, ea = epa.get((r["game_id"], r["home_team"])), epa.get((r["game_id"], r["away_team"]))
            # take out the points that came from fumble bounces going one way: they do not predict later games
            bounce = FUMBLE_POINTS * (fum.get((r["game_id"], r["away_team"]), 0) - fum.get((r["game_id"], r["home_team"]), 0))
            points.add(h, a, float(r["home_score"]) - float(r["away_score"]) - bounce, neutral)
            if eh is not None and ea is not None: epa_fit.add(h, a, eh - ea, neutral)
        else:
            d = datetime.date.fromisoformat(r["gameday"]); p = None
            am, hm = num(r["away_moneyline"]), num(r["home_moneyline"])
            if am is not None and hm is not None and known:
                pa, ph = implied(am), implied(hm); p = round(ph / (pa + ph), 4)   # bookmaker margin removed
            games.append([r["game_id"], wk, a, h, 1 if neutral else 0, d.strftime("%a %b ") + str(d.day), p, num(r["total_line"]) if known else None])
    mk, hfa = market.solve(RIDGE)
    pt, _ = points.solve(RESULTS_RIDGE)
    ep = None
    if epa_fit.n >= points.n * 0.9:      # use EPA only when it covers the season so far
        ep, _ = epa_fit.solve(RESULTS_RIDGE)
        results = [(1 - EPA_WEIGHT) * p + EPA_WEIGHT * EPA_SCALE * e for p, e in zip(pt, ep)]
    else:
        results = pt
    # points each team has gained (+) or lost (-) so far from fumble bounces, for the "what could be wrong" notes
    luck = [0.0] * 32
    for r in rows:
        wk = int(r["week"])
        if num(r["home_score"]) is None or (asof is not None and wk > asof): continue
        d = FUMBLE_POINTS * (fum.get((r["game_id"], r["away_team"]), 0) - fum.get((r["game_id"], r["home_team"]), 0))
        luck[idx[r["home_team"]]] += d; luck[idx[r["away_team"]]] -= d
    return {"teams": teams, "played": played, "games": games, "built": built_label(),
            "rate": [round(v * ELO_PER_POINT, 1) for v in mk], "rate2": [round(v * ELO_PER_POINT, 1) for v in results],
            "rateP": [round(v * ELO_PER_POINT, 1) for v in pt], "rateE": [round(v * EPA_SCALE * ELO_PER_POINT, 1) for v in ep] if ep else None,
            "rateL": elo_ratings(text, season, asof), "luck": [round(v, 1) for v in luck],
            "hfa": round(hfa * ELO_PER_POINT, 1), "shrink": SHRINK, "epaGames": epa_fit.n}

PLAYOFF_ROUND = {"WC": 1, "DIV": 2, "CON": 3, "SB": 4}
def playoff_games(text, season):
    """The season's playoff games as the schedule file lists them (DEC-063): [id, round 1-4, away, home, neutral, date label,
    away score, home score, home chance from the posted moneyline]; null where not known. Empty until the field is set."""
    idx = {t: i for i, t in enumerate(t for ts in DIV.values() for t in ts)}; out = []
    for r in csv.DictReader(io.StringIO(text)):
        rd = PLAYOFF_ROUND.get(r["game_type"])
        if r["season"] != str(season) or not rd or r["away_team"] not in idx or r["home_team"] not in idx: continue
        try: d = datetime.date.fromisoformat(r["gameday"]); day = d.strftime("%a %b ") + str(d.day)
        except ValueError: day = None   # a matchup can be listed before its date
        s = [num(r["away_score"]), num(r["home_score"])]; am, hm = num(r["away_moneyline"]), num(r["home_moneyline"])
        done = None not in s
        p = round(implied(hm) / (implied(am) + implied(hm)), 4) if am is not None and hm is not None else None
        out.append([r["game_id"], rd, idx[r["away_team"]], idx[r["home_team"]], 1 if rd == 4 or r["location"] == "Neutral" else 0, day, int(s[0]) if done else None, int(s[1]) if done else None, p])
    return sorted(out, key=lambda g: (g[1], g[0]))

def history(text, season, stats, page):
    """Playoff and division odds for every team after each completed week, by rerunning the page's own engine in Node."""
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["game_type"] == "REG"]
    open_weeks = {int(r["week"]) for r in rows if num(r["home_score"]) is None}
    done = sorted({int(r["week"]) for r in rows} - open_weeks)
    weeks = [w for w in done if w >= 4 and all(x in done for x in range(1, w + 1))]
    if not weeks: return None
    blobs = [json.dumps(build(text, season, stats, asof=w), separators=(",", ":")) for w in weeks]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f: json.dump(blobs, f); tmp = f.name
    try:
        out = subprocess.run(["node", os.path.join(ROOT, "scripts", "history.js"), os.path.join(ROOT, "src", "template.html"), tmp], capture_output=True, text=True, timeout=600)
        if out.returncode: raise RuntimeError(out.stderr[-400:])
        res = json.loads(out.stdout)
    except Exception as err:
        print("history skipped (needs Node):", err); return None
    finally:
        os.unlink(tmp)
    return {"weeks": weeks, "po": res["po"], "dv": res["dv"]}

def fabric_bootstrap():
    """The last saved data-fabric snapshot (data/fabric/latest.json, written by scripts/fabric-snapshot.js), embedded so the
    static page can show injuries, transactions and headlines as of the build. The page labels it with its age."""
    path = os.path.join(ROOT, "data", "fabric", "latest.json")
    if not os.path.exists(path): return None
    try: return json.load(open(path))
    except Exception as err: print("fabric snapshot unreadable, skipped:", err); return None

EVENT_ARCHIVE_MAX_BYTES = 200000   # keep equal to ARCHIVE_MAX_BYTES in scripts/event-archive.js

def archive_bytes(arc):
    """The archive's size as scripts/event-archive.js counts it: UTF-8 text, accented letters and dashes as themselves.
    json.dumps writes each of those as a six-character escape unless told not to, so an archive just under the cap there
    used to be over it here and was dropped from the page (DEC-045)."""
    return len(json.dumps(arc, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))

def event_archive():
    """[S-C time machine] The last days of the point-in-time event record (data/fabric/events/), compacted by
    scripts/event-archive.js (public sources only, at most 7 days and 200,000 bytes), embedded as D.eventArchive so the
    static page can replay the feed as it stood earlier. Checked again here; anything wrong means no archive, and the
    page then says replay is limited to the events in its snapshot."""
    try:
        out = subprocess.run(["node", os.path.join(ROOT, "scripts", "event-archive.js")], capture_output=True, text=True, timeout=120)
        if out.stderr.strip(): print(out.stderr.strip())
        if out.returncode != 0: return None
        arc = json.loads(out.stdout)
        size = archive_bytes(arc)
        ok = (isinstance(arc, dict) and arc.get("v") == 1 and isinstance(arc.get("events"), list) and size <= EVENT_ARCHIVE_MAX_BYTES
              and all(isinstance(e, dict) and isinstance(e.get("id"), str) and isinstance(e.get("seenAt"), str) for e in arc["events"]))
        if not ok: print("event archive failed the build check, not embedded"); return None
        print(f"event archive embedded: {len(arc['events'])} events, {size} bytes of page")
        return arc
    except Exception as err:
        print("event archive skipped (needs Node):", err); return None

HEALTH_MAX_BYTES = 60000
def health_report():
    """What System health cannot see for itself: jobs, corrections, gaps and the trend (lib/health.js, DEC-057). None when
    it cannot be made; the page then says so."""
    try:
        out = subprocess.run(["node", os.path.join(ROOT, "scripts", "health.js"), "--json"], capture_output=True, text=True, timeout=120)
        if out.returncode != 0: print("health report skipped:", out.stderr.strip()[-300:]); return None
        rep = json.loads(out.stdout)
        if not isinstance(rep, dict) or rep.get("v") != 1 or len(out.stdout.encode()) > HEALTH_MAX_BYTES: print("health report failed the build check, not embedded"); return None
        print(f"health report embedded: as of {rep['at']}, {len(out.stdout.encode())} bytes"); return rep
    except Exception as err:
        print("health report skipped (needs Node):", err); return None

PRACTICE_MAX_BYTES = 120000
def practice_report():
    """The practice report through the week (lib/practice.js, DEC-062), from the permanent record. None when it cannot be
    made; the page then leaves the section out."""
    try:
        out = subprocess.run(["node", os.path.join(ROOT, "lib", "practice.js")], capture_output=True, text=True, timeout=120)
        if out.returncode != 0: print("practice report skipped:", out.stderr.strip()[-300:]); return None
        rep = json.loads(out.stdout)
        if not isinstance(rep, dict) or rep.get("v") != 1 or len(out.stdout.encode()) > PRACTICE_MAX_BYTES: print("practice report: nothing to show, or it failed the build check"); return None
        print(f"practice report embedded: weeks {', '.join(str(w['w']) for w in rep['weeks'])}, file of {rep['file']}, {len(out.stdout.encode())} bytes"); return rep
    except Exception as err:
        print("practice report skipped (needs Node):", err); return None

def stats_block(season=None):
    """This season's statistics and how complete they are (scripts/stats.py, DEC-065), from data/stats. None when there are
    none; the page then says so. Shown only: nothing here reaches the model."""
    try:
        import stats as S
        rep = S.page_block(season=season)
        if not rep: print("statistics: none saved"); return None
        size = len(json.dumps(rep, separators=(",", ":")).encode())
        if size > S.PAGE_MAX_BYTES: print(f"statistics failed the build check ({size} bytes), not embedded"); return None
        print(f"statistics embedded: {rep['season']} through week {rep['through']}, {len(rep['seasons'])} seasons known, {size} bytes"); return rep
    except Exception as err:
        print("statistics skipped:", err); return None

def scenarios(text, season, path=None):
    """What settles it this week, from data/scenarios.json (scripts/scenarios.R, DEC-075): results of the week's open games that
    make a team clinch or put it out. Used only when every result it was worked out from is the same here and every game
    it names is still to be played. {week, games: [game id], rows: [[team index, goal 0-2, 1 clinch or -1 out, [[[game, result bits]]]]]}"""
    path = path or os.path.join(ROOT, "data", "scenarios.json")
    if not os.path.exists(path): return None
    try:
        raw = json.load(open(path)); games = raw["games"]
        if raw["season"] != season or not raw["rows"]: print("this week's scenarios: none for this season"); return None
        reg = {r["game_id"]: r for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["game_type"] == "REG"}
        now = {k: int(r["home_score"]) - int(r["away_score"]) for k, r in reg.items() if r["home_score"] not in ("", "NA")}
        if raw["results"] != now or any(g not in reg or g in now for g in games): print("this week's scenarios are from before the newest result; skipped"); return None
        order = ["LA" if t == "LAR" else t for ts in DIV.values() for t in ts]; goal = {"playoffs": 0, "division": 1, "top": 2}; how = {"clinched": 1, "eliminated": -1}
        rows = [[order.index(r["team"]), goal[r["goal"]], how[r["how"]], sorted(r["sets"], key=len)] for r in raw["rows"]]
        if any(not s or any(not (0 <= g < len(games)) or b not in (1, 2, 3, 4, 5, 6) for g, b in s) for r in rows for s in r[3]): raise ValueError("a line with no result or an unknown game")
    except Exception as err:
        print("this week's scenarios could not be used:", repr(err)); return None
    print(f"this week's scenarios: week {raw['week']}, {len(rows)} lines"); return {"source": str(raw.get("source", ""))[:40], "week": raw["week"], "upTo": raw["upTo"], "games": games, "rows": rows}

def report_card(text, season, folder=None):
    """What our saved forecasts said about every team's playoff, division and Super Bowl chances through the season
    (scripts/calibration.py, DEC-071), for the page to set beside how it ended. None when there is nothing saved."""
    try:
        import calibration as C
        card = C.odds_card(folder or os.path.join(ROOT, "data", "snapshots"), C.load_games(text, weeks=True), season)
        print("season report card: " + (f"{len(card['saved'])} saved forecasts" if card else "nothing saved yet")); return card
    except Exception as err:
        print("season report card skipped:", err); return None

TRANSACTIONS = "https://github.com/nflverse/nflverse-data/releases/download/transactions/transactions_{season}.csv"
def calendar_rows(text, season):
    """Every game of the season for the team calendars (DEC-079): [game id, kickoff in UTC or only the date, neutral, stadium].
    Only the date when no time is given, or when a whole week is listed at one and the same time: the league has not set it yet."""
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r.get("gameday")]; slots = {}
    for r in rows: slots.setdefault(r["week"], []).append((r["gameday"], r["gametime"]))
    def when(r):
        same = slots[r["week"]]
        if not re.fullmatch(r"\d{1,2}:\d\d", r["gametime"] or "") or (len(same) > 8 and len(set(same)) == 1): return r["gameday"]
        from zoneinfo import ZoneInfo
        try: t = datetime.datetime.fromisoformat(f"{r['gameday']}T{r['gametime'].zfill(5)}").replace(tzinfo=ZoneInfo("America/New_York"))
        except (ValueError, LookupError): return r["gameday"]      # an odd time, or a machine with no time zone list
        return t.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    return [[r["game_id"], when(r), 1 if r["location"] == "Neutral" else 0, (r.get("stadium") or "")[:60]] for r in rows] or None

def meetings(text, season, back=5):
    """Every finished game of the last seasons, playoffs included, for the matchup page's earlier meetings (DEC-089):
    [season, week, away index, home index, away score, home score]. This season's own games are in `played` and `post`."""
    order = {t: i for i, t in enumerate(t for ts in DIV.values() for t in ts)}; old = {"OAK": "LV", "SD": "LAC", "STL": "LA"}
    out = []
    for r in csv.DictReader(io.StringIO(text)):
        if not season - back <= int(r["season"]) < season or not r["home_score"] or not r["away_score"]: continue
        a, h = (order.get(old.get(r[k], r[k])) for k in ("away_team", "home_team"))
        if a is not None and h is not None: out.append([int(r["season"]), int(r["week"]), a, h, int(float(r["away_score"])), int(float(r["home_score"]))])
    return out

# The league's transaction codes as shown on the page: [group, words]. A code not listed here keeps the file's own words.
# Checked against the 2026 file on Jan. 1, 2027. FS01, SU04 and EX05 are left out on purpose: what they mean is not certain.
MOVES = {"FA01": ["add", "Signed to the roster"], "FA02": ["add", "Signed as an unrestricted free agent"], "FA03": ["add", "Signed, exclusive rights"],
         "PS01": ["add", "Signed to the practice squad"], "PS07": ["add", "Signed to the practice squad"], "AW01": ["add", "Claimed off waivers"], "TR01": ["trade", "Traded"],
         "WA02": ["cut", "Waived"], "WA42": ["cut", "Waived, injured"], "WA46": ["cut", "Waived with an injury settlement"], "RL01": ["cut", "Released after waivers"], "RL09": ["cut", "Released"], "RL15": ["cut", "Released"],
         "RE01": ["reserve", "Placed on injured reserve"], "RE20": ["reserve", "Placed on injured reserve after clearing waivers"], "RE04": ["reserve", "Placed on the PUP list"],
         "RE40": ["reserve", "Suspended by the league"], "RE02": ["other", "Placed on the reserve/retired list"]}
MOVE_COLUMNS = ("date", "transaction_code", "description", "full_name", "gsis_id", "from_team", "to_team")
def moves_block(text, season, opening=None):
    """Dated roster moves by team (DEC-072), from nflverse's transactions file: everything since a week before the season's first game;
    before that only trades, unrestricted free agents who changed teams and retirements, since spring and camp bring
    thousands of short-lived moves. Shown only. rows: [date, team index, other team index or null, code index, name, league id when the file has one]."""
    order = {t: i for i, t in enumerate(t for ts in DIV.values() for t in ts)}
    rd = csv.DictReader(io.StringIO(text)); miss = [c for c in MOVE_COLUMNS if c not in (rd.fieldnames or [])]
    if miss: raise ValueError("transactions file without " + ", ".join(miss))
    codes, rows, seen, skipped = [], [], set(), 0
    since = (datetime.date.fromisoformat(opening) - datetime.timedelta(days=7)).isoformat() if opening else f"{season}-09-03"
    lo, hi = f"{season}-03-01", f"{season + 1}-03-31"
    everything = list(rd)
    waived = {}
    for r in everything:
        if r["gsis_id"] and r["transaction_code"] in ("WA02", "WA42", "WA46"): waived.setdefault((r["gsis_id"], r["from_team"]), []).append(r["date"])
    for r in everything:
        d, code, name = r["date"], r["transaction_code"], (r["full_name"] or "").strip()
        try: datetime.date.fromisoformat(d)
        except ValueError: skipped += 1; continue
        a, b = order.get(r["from_team"]), order.get(r["to_team"])
        if not name or not (lo <= d <= hi) or (a is None and b is None) or any(t and t not in order for t in (r["from_team"], r["to_team"])): skipped += 1; continue
        if d < since and not (code in ("TR01", "RE02") or (code == "FA02" and a != b)): continue
        # the same cut is listed twice, once when waived and again when waivers end a day or so later: keep the first. Joined
        # by player id only: two players can share a name
        if code == "RL01" and any(0 <= (datetime.date.fromisoformat(d) - datetime.date.fromisoformat(w)).days <= 5 for w in waived.get((r["gsis_id"], r["from_team"]), []) if w[:4].isdigit()): continue
        group, words = MOVES.get(code, ["other", (r["description"] or "Move of a kind not explained by the source").strip()[:80]])
        team, other = (b if b is not None else a), (a if b is not None and a != b else None)
        k = [group, words]
        if k not in codes: codes.append(k)
        row = (d, team, other, codes.index(k), name) + ((r["gsis_id"],) if re.fullmatch(r"\d\d-\d{7}", r["gsis_id"] or "") else ())
        if row in seen: continue
        seen.add(row); rows.append(row)
    if not rows: return None
    rows.sort(key=lambda r: (r[0], r[4]), reverse=True)
    return {"v": 1, "season": season, "since": since, "through": max(r["date"] for r in everything if lo <= r["date"] <= hi), "codes": codes, "rows": [list(r) for r in rows], "skipped": skipped}

def moves(text, season, file=None):
    """None, and the page says so, when the file cannot be had or read. Never stops a build."""
    try:
        first = min((r["gameday"] for r in csv.DictReader(io.StringIO(text)) if r["season"] == str(season) and r["gameday"]), default=None)
        raw = open(file, encoding="utf-8").read() if file else read_capped(urllib.request.urlopen(TRANSACTIONS.format(season=season), timeout=60)).decode()
        m = moves_block(raw, season, first)
        print("roster moves: " + (f"{len(m['rows'])} through {m['through']}, {m['skipped']} rows not used" if m else "none")); return m
    except Exception as err:
        print("roster moves skipped:", err); return None

def accuracy(text, season, folder=None):
    """How this season's saved forecasts have done (scripts/calibration.py, DEC-060). None when nothing can be scored yet or
    the files cannot be read; the page then leaves the section out. Shown only: nothing here reaches the model."""
    try:
        import calibration as C
        card = C.season_card(C.load_snapshots(folder or os.path.join(ROOT, "data", "snapshots"))[0], C.load_games(text), season)
        print("forecast accuracy: " + (f"{card['last']['n']} games scored" if card else "nothing to score yet")); return card
    except Exception as err:
        print("forecast accuracy skipped:", err); return None

def assemble(page, data):
    """Fills the template: the data blob, the team entity file and the command-center modules in src/universe/
    (all .css files, then all .js files, each in file-name order). Output stays one self-contained HTML file."""
    udir = os.path.join(ROOT, "src", "universe"); files = sorted(os.listdir(udir)) if os.path.isdir(udir) else []
    css = "\n".join(open(os.path.join(udir, f)).read() for f in files if f.endswith(".css"))
    js = "\n".join("// ---- src/universe/" + f + "\n" + open(os.path.join(udir, f)).read() for f in files if f.endswith(".js"))
    # "<" is written as < in embedded JSON (same value once parsed), so no text from a feed, such as a headline
    # containing "</script" or "<!--<script", can end or confuse the script element that holds it.
    teams = json.dumps(json.load(open(os.path.join(ROOT, "shared", "teams.json"))), separators=(",", ":")).replace("<", "\\u003c")
    blob = json.dumps(data, separators=(",", ":")).replace("<", "\\u003c")
    assert "</script" not in js.lower() and "<!--" not in js
    for marker in ("/*DATA*/", "/*UNIVERSE_JS*/", "/*UNIVERSE_CSS*/", "/*TEAMS*/"):
        assert page.count(marker) <= 1, marker
        assert all(marker not in part for part in (css, js)), marker + " must not appear inside a module"
    assert page.count("/*DATA*/") == 1
    # the template writes `var UT=/*TEAMS*/null;` so it stays valid JavaScript before it is filled
    page = page.replace("/*UNIVERSE_CSS*/", css).replace("/*UNIVERSE_JS*/", js).replace("/*TEAMS*/null", teams)
    return page.replace("/*DATA*/", blob)

def write_whole(path, text):
    """The file whole or not at all (DEC-058): a crash in the middle leaves the old page as it was."""
    tmp = f"{path}.{os.getpid()}.tmp"
    try:
        with open(tmp, "w") as f: f.write(text); f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp): os.remove(tmp)
        raise

MAX_INPUT_BYTES = 60_000_000   # the largest input was 2.2 MB on Jan. 1, 2027
def read_capped(res, limit=MAX_INPUT_BYTES):
    raw = res.read(limit + 1)
    if len(raw) > limit: raise OSError(f"answer larger than {limit // 1_000_000} MB, stopped")
    # read(n) gives back what came when the connection drops early, without an error; read() would have raised
    if getattr(res, "length", None): raise OSError(f"answer cut off: {res.length} bytes never came")
    return raw

def reuse(out=None):
    """Rebuilds public/index.html from the current template and modules, keeping the data already in the built page
    (no downloads). Refreshes only the fabric snapshot. For working on the interface: python3 scripts/build.py --reuse"""
    import re
    built = open(os.path.join(ROOT, "public", "index.html")).read()
    m = re.search(r"^var D=(\{.*\});$", built, re.M)
    if not m: raise SystemExit("public/index.html has no data line to reuse; run a full build")
    data = json.loads(m.group(1)); data["lineTrail"] = line_trail(data); data["fabric"] = fabric_bootstrap(); data["eventArchive"] = event_archive(); data["health"] = health_report(); data["practice"] = practice_report(); data["stats"] = stats_block()   # [S-C time machine]
    page = open(os.path.join(ROOT, "src", "template.html")).read()
    write_whole(out or os.path.join(ROOT, "public", "index.html"), assemble(page, data))
    print("rebuilt public/index.html from the template, keeping data built", data.get("built"))

DOWNLOADS = os.path.join(ROOT, ".cache", "downloads")   # what this run's data fetch received (scripts/fabric-snapshot.js, DEC-054)
def fetch_input(inputs, name, url, timeout=120, path=None, max_age_min=60, folder=None, now=None):
    """The text of one input file, noting its hash in `inputs` (when it came is printed: in the page it would make every build differ). A file the same run's data
    fetch has just received is used instead of asking twice: only for the same address, unchanged, and under an hour old."""
    now = now or datetime.datetime.now(datetime.timezone.utc); stamp = lambda t: t.strftime("%Y-%m-%dT%H:%M:%SZ")
    raw, how, at = None, "download", now
    if path: raw, how = open(path, "rb").read(), "file"
    else:
        try:
            base = os.path.join(folder or DOWNLOADS, name); meta = json.load(open(base + ".json")); got = datetime.datetime.fromisoformat(meta["at"].replace("Z", "+00:00"))
            kept = open(base + ".csv", "rb").read()
            if meta["address"] == url and 0 <= (now - got).total_seconds() <= max_age_min * 60 and hashlib.sha256(kept).hexdigest() == meta["sha256"]: raw, how, at = kept, "data fetch", got
        except (OSError, ValueError, KeyError, TypeError, AttributeError): pass
        if raw is None: raw = read_capped(urllib.request.urlopen(url, timeout=timeout))
    inputs.append({"id": name, "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)})
    print(f"input {name}: {how}, {stamp(at)}, {len(raw)} bytes")
    return raw.decode()

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--csv"); ap.add_argument("--team-stats"); ap.add_argument("--injuries"); ap.add_argument("--qb"); ap.add_argument("--transactions"); ap.add_argument("--season", type=int, default=2026)
    ap.add_argument("--reuse", action="store_true", help="re-render the page with the data already in public/index.html"); ap.add_argument("--out", help="with --reuse: write the page here instead (the browser test)"); a = ap.parse_args()
    if a.reuse: return reuse(a.out)
    inputs = []
    text = fetch_input(inputs, "nflverse-games", SOURCE, 60, a.csv)
    if a.team_stats: stats = fetch_input(inputs, "nflverse-team-stats", None, path=a.team_stats)
    else:
        try: stats = fetch_input(inputs, "nflverse-team-stats", TEAM_STATS.format(season=a.season))
        except Exception as err: print("team stats unavailable, results rating will use scoring margin only:", err); stats = None
    data = build(text, a.season, stats)
    data["post"] = playoff_games(text, a.season)   # DEC-063
    news_path = os.path.join(ROOT, "data", "news.json"); news = []
    if os.path.exists(news_path):
        cutoff = (datetime.date.today() - datetime.timedelta(days=10)).isoformat()
        news = [n for n in json.load(open(news_path)).get("items", []) if n.get("date", "") >= cutoff]
    if a.qb: qb_text = fetch_input(inputs, "nfelo-qb", None, path=a.qb)
    else:
        try: qb_text = fetch_input(inputs, "nfelo-qb", QB_VALUES)
        except Exception as err: print("quarterback values unavailable, no quarterback adjustment:", err); qb_text = None
    shift, data["qbShift"] = qb_shift(text, a.season, qb_text, news=news)
    data["rate2"] = [round(v + s, 1) for v, s in zip(data["rate2"], shift)]     # results rating only; the backtest found no gain on the spread rating
    data["qbCredit"] = bool(qb_text)
    order = [t for ts in DIV.values() for t in ts]
    data["news"] = [dict(n, team=order.index(n["team"]), before=lines_before(n)) for n in news if n.get("team") in order]
    data["prev"] = previous_snapshot()
    data["lineTrail"] = line_trail(data)
    if a.injuries: inj = fetch_input(inputs, "nflverse-injuries", None, path=a.injuries)
    else:
        try: inj = fetch_input(inputs, "nflverse-injuries", INJURIES.format(season=a.season))
        except Exception as err: print("injury report unavailable, quarterback flags skipped:", err); inj = None
    data["qb"], data["qbWeek"] = qb_flags(text, a.season, inj)
    data["moves"] = moves(text, a.season, a.transactions)   # DEC-072
    data["fabric"] = fabric_bootstrap()
    data["qbStart"] = qb_start(text, a.season, inj, fabric=data["fabric"], mv=data["moves"], news=news)
    data["season"] = a.season
    data["sched"] = calendar_rows(text, a.season)
    data["meet"] = meetings(text, a.season)
    data["clinch"] = clinch_status(text, a.season)
    data["scen"] = scenarios(text, a.season)
    data["fpStatus"] = fantasypros_status(week=min((g[1] for g in data["games"]), default=None))
    data["fp"] = fantasypros_qb(text, a.season)
    report_path = os.path.join(ROOT, "data", "model_report.json")
    if os.path.exists(report_path): data["report"] = json.load(open(report_path))
    page = open(os.path.join(ROOT, "src", "template.html")).read()
    assert page.count("/*DATA*/") == 1
    data["history"] = history(text, a.season, stats, page)
    owners_path = os.path.join(ROOT, "data", "pick_owners.json")
    if os.path.exists(owners_path):
        raw = json.load(open(owners_path)); order = [t for ts in DIV.values() for t in ts]
        data["owners"] = [order.index(raw[t]) if t in raw else None for t in order]
        data["ownersAsOf"] = datetime.date.fromtimestamp(os.path.getmtime(owners_path)).strftime("%b. ") + str(datetime.date.fromtimestamp(os.path.getmtime(owners_path)).day)
    data["accuracy"] = accuracy(text, a.season)   # DEC-060
    data["card"] = report_card(text, a.season)   # DEC-071
    data["inputs"] = inputs   # which files this forecast was made from (DEC-054)
    data["eventArchive"] = event_archive()   # [S-C time machine]
    data["health"] = health_report()   # DEC-057
    data["practice"] = practice_report()   # DEC-062
    data["stats"] = stats_block(a.season)   # DEC-065
    os.makedirs(os.path.join(ROOT, "public"), exist_ok=True)
    write_whole(os.path.join(ROOT, "public", "index.html"), assemble(page, data))
    print(f"built public/index.html: {len(data['played'])} games played, {len(data['games'])} remaining, {len(data['post'])} playoff games, {sum(1 for g in data['games'] if g[6] is not None)} with sportsbook lines, EPA from {data['epaGames']} games")

if __name__ == "__main__": main()
