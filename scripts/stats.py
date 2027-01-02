#!/usr/bin/env python3
"""Collect the season's statistics from nflverse's free files and work out the averages the Statistics page shows (DEC-064).

Usage: python3 scripts/stats.py                     refresh the current season, if its files changed
       python3 scripts/stats.py --season 2024       one season
       python3 scripts/stats.py --from 1999 --to 2026
       options: --force (even if nothing changed), --cache DIR (keep the downloads there), --docs (rewrite the coverage document)
Standard library only. What every statistic means is in shared/stat_defs.json; this file holds the sums.

What it writes, all under data/stats/:
  <season>.json            team and player tables, with each source's address, time, size and fingerprint, and the checks
  charting/<season>.json   the FTN charting tables, kept apart because their licence is share-alike (CC BY-SA 4.0)
  coverage.json            what is there and what is missing, counted from the two kinds of file above
  sync.json                when each source was last tried and last answered
  corrections.ndjson       values a source changed after the fact, old and new; lines are only ever added

Nothing here goes into the forecast. A failed or odd download never replaces a good file.
"""
import argparse, csv, datetime, email.utils, gzip, hashlib, io, json, math, os, re, sys, tempfile, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOLDER = os.path.join(ROOT, "data", "stats")
VERSION = 2              # raise it when a formula changes: every season is then worked out again on its next run
FIRST_SEASON = 1999
MAX_BYTES = 90 * 1024 * 1024
TRIES, WAIT_S, MAX_WAIT_S = 3, 2.0, 60.0
RECHECK_H = 20           # with nothing new, sync.json is still rewritten this often, so "last checked" stays true
RIDGE_PLAYS = 250.0      # the opponent adjustment pulls each team toward average by this many plays
SOURCES = {
    "nflverse-pbp": ("https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{s}.csv.gz", 1999, None, True),
    "nflverse-team-stats": ("https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_reg_{s}.csv", 1999, None, True),
    "nflverse-player-stats": ("https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_reg_{s}.csv", 1999, None, True),
    "nflverse-player-weeks": ("https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_{s}.csv", 1999, None, False),
    "nflverse-snaps": ("https://github.com/nflverse/nflverse-data/releases/download/snap_counts/snap_counts_new_{s}.csv", 2012, None, False),
    "nflverse-ftn": ("https://github.com/nflverse/nflverse-data/releases/download/ftn_charting/ftn_charting_{s}.csv", 2022, None, False),
    "nflverse-participation": ("https://github.com/nflverse/nflverse-data/releases/download/pbp_participation/pbp_participation_{s}.csv", 2023, None, False),
}
SCHEDULE = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
CHARTED = ("teamChart", "passChart", "recChart")
ID = re.compile(r"^00-\d{7}$")


def defs(path=None):
    with open(path or os.path.join(ROOT, "shared", "stat_defs.json"), encoding="utf-8") as f: return json.load(f)


def now_utc(): return datetime.datetime.now(datetime.timezone.utc)
def iso(t): return t.strftime("%Y-%m-%dT%H:%M:%SZ")
def num(x):
    try: v = float(x)
    except (TypeError, ValueError): return None
    return v if math.isfinite(v) else None
def yes(x): return x in ("1", "1.0", "TRUE", "True", "true")
def div(a, b): return None if a is None or not b else a / b
def current_season(today=None):
    d = today or datetime.date.today()
    return d.year if d.month >= 9 else d.year - 1


# ---------------------------------------------------------------- fetching
class Missing(Exception):
    """The source has no such file (yet). Not a fault."""

def _open(url, method, opener, sleep):
    last = None
    for n in range(TRIES):
        try: return opener(urllib.request.Request(url, method=method, headers={"User-Agent": "nfl-universe-stats"}), timeout=120)
        except urllib.error.HTTPError as e:
            if e.code == 404: raise Missing(url)
            last = "HTTP %d" % e.code
            if e.code < 500 and e.code not in (408, 429): break
            asked = num((e.headers or {}).get("Retry-After"))
            wait = asked if asked is not None else WAIT_S * 4 ** n
        except (urllib.error.URLError, OSError) as e:
            last = str(getattr(e, "reason", e)) or type(e).__name__; wait = WAIT_S * 4 ** n
        if wait > MAX_WAIT_S: last += ", asked to wait %d s" % wait; break
        if n < TRIES - 1: sleep(wait)
    raise OSError(last or "no answer")

def stamp(head):
    """What identifies one version of a file, from its headers."""
    m = head.get("Last-Modified"); t = None
    if m:
        try: t = iso(email.utils.parsedate_to_datetime(m).astimezone(datetime.timezone.utc))
        except (TypeError, ValueError): t = None
    return {"modified": t, "bytes": int(num(head.get("Content-Length")) or 0) or None}

class Web:
    def __init__(self, cache=None, opener=urllib.request.urlopen, sleep=time.sleep):
        self.cache, self.opener, self.sleep = cache, opener, sleep; self.dir = cache or tempfile.mkdtemp(prefix="nflu-stats-")
        os.makedirs(self.dir, exist_ok=True)
    def head(self, url):
        with _open(url, "HEAD", self.opener, self.sleep) as r: return stamp(r.headers)
    def get(self, url):
        """Download to a file. Returns (path, facts). A short or oversized answer is a failure, never a file."""
        path = os.path.join(self.dir, url.rsplit("/", 1)[1]); facts = path + ".facts"
        if self.cache and os.path.exists(path) and os.path.exists(facts):
            with open(facts) as f: return path, json.load(f)
        with _open(url, "GET", self.opener, self.sleep) as r:
            st = stamp(r.headers); h = hashlib.sha256(); n = 0
            with open(path + ".tmp", "wb") as f:
                while True:
                    b = r.read(1 << 20)
                    if not b: break
                    n += len(b)
                    if n > MAX_BYTES: raise OSError("the answer is over %d MB" % (MAX_BYTES >> 20))
                    h.update(b); f.write(b)
        if st["bytes"] and st["bytes"] != n: raise OSError("the answer was cut short (%d of %d bytes)" % (n, st["bytes"]))
        os.replace(path + ".tmp", path)
        d = {"url": url, "at": iso(now_utc()), "modified": st["modified"], "bytes": n, "sha256": h.hexdigest()}
        with open(facts, "w") as f: json.dump(d, f)
        return path, d
    def done(self):
        if not self.cache:
            for f in os.listdir(self.dir): os.remove(os.path.join(self.dir, f))
            os.rmdir(self.dir)

class Table:
    """A CSV read row by row. Missing columns are remembered, and read as empty."""
    def __init__(self, path, need=()):
        op = gzip.open if path.endswith(".gz") else open
        self.f = op(path, "rt", encoding="utf-8", newline=""); self.r = csv.reader(self.f)
        self.cols = {c: i for i, c in enumerate(next(self.r, []))}; self.n = 0; self.short = 0
        lost = [c for c in need if c not in self.cols]
        if lost: self.f.close(); raise ValueError("columns are missing: " + ", ".join(lost))
    def __iter__(self):
        w = len(self.cols); c = self.cols
        with self.f:
            for row in self.r:
                self.n += 1
                if len(row) != w: self.short += 1; continue
                yield lambda k, row=row: row[c[k]] if k in c else ""


# ---------------------------------------------------------------- sums
class Acc(dict):
    """Named running sums; an average knows how many plays it stands on."""
    def add(self, k, v=1.0): self[k] = self.get(k, 0.0) + v
    def mean(self, k, v):
        if v is not None: self.add(k + "#", 1.0); self.add(k, v)
    def avg(self, k): return div(self.get(k), self.get(k + "#"))
    def rate(self, a, b): return div(self.get(a, 0.0), self.get(b))

def clock(x):
    m = re.match(r"^(\d+):(\d\d)$", x or "")
    return int(m.group(1)) * 60 + int(m.group(2)) if m else None

def adjust(games):
    """games: [(offense, defense, mean, plays)]. Ridge fit of mean = league + offense + defense. Returns ({offense}, {defense})."""
    teams = sorted({g[0] for g in games} | {g[1] for g in games}); k = len(teams); at = {t: i for i, t in enumerate(teams)}
    w = sum(g[3] for g in games)
    if not w: return {}, {}
    mu = sum(g[2] * g[3] for g in games) / w; n = 2 * k
    A = [[0.0] * (n + 1) for _ in range(n)]
    for i in range(n): A[i][i] = RIDGE_PLAYS
    for o, d, y, p in games:
        i, j = at[o], k + at[d]
        A[i][i] += p; A[j][j] += p; A[i][j] += p; A[j][i] += p; A[i][n] += p * (y - mu); A[j][n] += p * (y - mu)
    for c in range(n):                                 # positive definite, so no pivoting is needed
        for r in range(c + 1, n):
            f = A[r][c] / A[c][c]
            if f:
                for m in range(c, n + 1): A[r][m] -= f * A[c][m]
    x = [0.0] * n
    for c in range(n - 1, -1, -1): x[c] = (A[c][n] - sum(A[c][m] * x[m] for m in range(c + 1, n))) / A[c][c]
    return {t: mu + x[at[t]] for t in teams}, {t: mu + x[k + at[t]] for t in teams}

PBP_NEED = ("game_id", "play_id", "season_type", "week", "posteam", "defteam", "home_team", "away_team", "home_score", "away_score", "epa", "qb_epa",
            "pass", "rush", "special", "play_type", "down", "yardline_100", "yards_gained", "sack", "qb_hit", "interception", "fumble_lost", "fixed_drive", "fixed_drive_result")

def pbp(path):
    """One pass over the play-by-play. Returns everything worked out from it, and the plays the charting files are joined to."""
    O, D, P, R, W = {}, {}, {}, {}, {}        # offense, defense by team; passers, runners, receivers by player
    games, drives, held, per, plays = {}, {}, {}, {}, {}
    t = Table(path, PBP_NEED); seen = set(); dup = reg = badepa = 0
    for g in t:
        if g("season_type") != "REG": continue
        gid, key = g("game_id"), (g("game_id"), int(num(g("play_id")) or 0))
        if key in seen: dup += 1; continue
        seen.add(key); reg += 1
        if gid not in games: games[gid] = (int(g("week")), g("home_team"), g("away_team"), num(g("home_score")), num(g("away_score")))
        o, d, epa = g("posteam"), g("defteam"), num(g("epa"))
        if not o or not d: continue
        if epa is not None and abs(epa) > 15: badepa += 1; epa = None
        a, b = O.setdefault(o, Acc()), D.setdefault(d, Acc())
        if yes(g("special")) and epa is not None:
            a.add("st", epa); O.setdefault(d, Acc()).add("st", -epa)
        top = clock(g("drive_time_of_possession"))
        if top is not None and g("drive"): held[(gid, g("drive"))] = (o, top)
        kind, two = g("play_type"), yes(g("two_point_attempt")); kneel = yes(g("qb_kneel")) or yes(g("qb_spike"))
        ps, ru = yes(g("pass")), yes(g("rush")); down, yl = num(g("down")), num(g("yardline_100"))
        if two: continue
        if down == 4 and kind in ("punt", "field_goal"): a.add("kick4")
        if kind == "field_goal" and yl is not None and yl <= 20 and g("fixed_drive"): drives.setdefault((gid, g("fixed_drive"), o, d), [g("fixed_drive_result"), False, False])[2] = True
        rid, wid, pid = g("rusher_player_id"), g("receiver_player_id"), g("passer_player_id")
        counted = kind != "no_play"      # 1999 and 2000 leave the kind empty on real plays with a penalty after them; with those the totals equal the team file
        if rid and not kneel and counted:
            r = R.setdefault(rid, Acc())
            if yl is not None and yl <= 20: r.add("rz")
            if yl is not None and yl <= 5: r.add("gl")
        air = num(g("air_yards")); sack = yes(g("sack"))
        if sack and counted: b.add("dsk")
        if pid and ps and counted and not sack and not kneel:
            p = P.setdefault(pid, Acc()); done = yes(g("complete_pass")); yd = num(g("passing_yards")) or 0.0
            if air is not None:
                p.mean("adot", air); a.mean("adot", air); b.mean("adot", air)
                z = "deep" if air >= 20 else "mid" if air >= 10 else None
                if z: p.add(z + "att"); p.add(z + "cmp", float(done)); p.add(z + "yd", yd)
            if yl is not None and yl <= 20: p.add("rzatt"); p.add("rztd", float(yes(g("pass_touchdown"))))
        if wid and counted and not kneel:
            w = W.setdefault(wid, Acc()); w.add("n")
            if epa is not None: w.mean("epa", epa); w.mean("sr", float(epa > 0))
            if air is not None:
                w.mean("adot", air); w.add("deep", float(air >= 20))
                if yl is not None: w.add("ez", float(air >= yl))
            if yl is not None and yl <= 20: w.add("rz")
        if not (ps or ru) or kneel or epa is None: continue
        # a scrimmage play
        good = float(epa > 0); q = num(g("qb_epa")); yds = num(g("yards_gained")) or 0.0; lost = float(yes(g("interception")) or yes(g("fumble_lost")))
        cp, oe = num(g("cpoe")), num(g("pass_oe")); hit = float(sack or yes(g("qb_hit"))); wp, half = num(g("wp")), num(g("half_seconds_remaining"))
        x = per.setdefault((gid, o, d), [0.0, 0]); x[0] += epa; x[1] += 1
        if g("fixed_drive"):
            v = drives.setdefault((gid, g("fixed_drive"), o, d), [g("fixed_drive_result"), False, False]); v[1] = True
            if yl is not None and yl <= 20: v[2] = True
        for s in (a, b):
            s.mean("epa", epa); s.mean("sr", good); s.add("tod", lost); s.mean("cpoe", cp)
            if ps: s.mean("pepa", epa); s.mean("psr", good)
            else: s.mean("repa", epa); s.mean("rsr", good)
            if counted:
                s.add("n"); s.add("yds", yds)
                if ps: s.add("db"); s.add("x", float(yds >= 20)); s.add("sack", float(sack)); s.add("hit", hit)
                else: s.add("ru"); s.add("xr", float(yds >= 10)); s.add("stuff", float(yds <= 0))
            for c, f in (("3", "third"), ("4", "fourth")):
                if yes(g(f + "_down_converted")): s.add("c" + c); s.add("a" + c)
                elif yes(g(f + "_down_failed")): s.add("a" + c)
        a.mean("shotgun", float(yes(g("shotgun")))); a.mean("nohud", float(yes(g("no_huddle")))); a.mean("proe", oe)
        if down in (1, 2) and wp is not None and .2 <= wp <= .8 and half is not None and half > 120: a.mean("npass", float(ps))
        if down == 4 and counted: a.add("go4")
        who = g("passer_id") if ps else ""
        if who:
            p = P.setdefault(who, Acc()); p.mean("epa", q); p.mean("sr", good); p.mean("cpoe", cp)
            if counted: p.add("scr", float(yes(g("qb_scramble")))); p.add("cdb"); p.add("sack", float(sack)); p.add("hit", hit)
        if g("id"): P.setdefault(g("id"), Acc()).mean("all", q)
        if ru and g("rusher_id"):
            r = R.setdefault(g("rusher_id"), Acc()); r.mean("epa", epa); r.mean("sr", good)
            if counted: r.add("c"); r.add("stuff", float(yds <= 0)); r.add("xr", float(yds >= 10))
        plays[key] = (o, d, ps, epa, q, who, wid if counted else "", counted and ps and bool(pid) and not sack, yes(g("complete_pass")), down)
    for (gid, _, o, d), (res, scr, rz) in drives.items():
        if not scr: continue
        for s in (O[o], D[d]):
            s.add("dr"); s.add("score", float(res in ("Touchdown", "Field goal")))
            if rz: s.add("rzn"); s.add("rztd", float(res == "Touchdown"))
    for o, s in held.values(): O[o].add("top", s)
    adjO, adjD = adjust([(o, d, e / n, n) for (_, o, d), (e, n) in per.items()])
    return {"games": games, "O": O, "D": D, "P": P, "R": R, "W": W, "adjO": adjO, "adjD": adjD, "plays": plays,
            "rows": t.n, "reg": reg, "dup": dup, "short": t.short, "oddEpa": badepa}


# ---------------------------------------------------------------- tables
def column(how):
    """The source column a raw definition names."""
    return how if re.match(r"^\w+$", how) else None

def side(x, s, adj):
    g = s.rate
    return {x + "_epa": s.avg("epa"), x + "_adj": adj, x + "_sr": s.avg("sr"), x + "_pepa": s.avg("pepa"), x + "_psr": s.avg("psr"), x + "_repa": s.avg("repa"), x + "_rsr": s.avg("rsr"),
            x + "_xpass": g("x", "db"), x + "_xrun": g("xr", "ru"), x + "_ypp": g("yds", "n"), x + "_stuff": g("stuff", "ru"), x + "_sack": g("sack", "db"), x + "_hit": g("hit", "db"),
            x + "_cpoe": s.avg("cpoe"), x + "_adot": s.avg("adot"), x + "_3d": g("c3", "a3"), x + "_4d": g("c4", "a4"), x + "_rz": g("rztd", "rzn"), x + "_score": g("score", "dr"), x + "_tod": g("tod", "dr")}

def team_table(b, path, D):
    raw = {d["id"]: column(d["how"]) for d in D["tables"]["team"] if d["kind"] == "raw"}; out = {}
    t = Table(path, ["team", "games", "def_sacks"] + sorted(set(raw.values())))
    for g in t:
        if g("season_type") != "REG" or not g("team"): continue      # 1999 has a total with no team
        if g("team") in out: raise ValueError("the team file lists %s twice" % g("team"))
        v = {k: num(g(c)) for k, c in raw.items()}; v["tg"], v["srcsk"] = num(g("games")), num(g("def_sacks"))
        v["tomargin"] = None if None in (v["dint"], v["dfr"], v["int"], v["fl"]) else v["dint"] + v["dfr"] - v["int"] - v["fl"]
        out[g("team")] = v
    for team, v in out.items():
        o, d = b["O"].get(team, Acc()), b["D"].get(team, Acc()); w = dict(g=0, w=0, l=0, t=0, pf=0, pa=0)
        for _, h, a, hs, as_ in b["games"].values():
            if team not in (h, a) or hs is None or as_ is None: continue
            f, x = (hs, as_) if team == h else (as_, hs); w["g"] += 1; w["pf"] += f; w["pa"] += x; w["w" if f > x else "l" if f < x else "t"] += 1
        n = w["g"] or None; v.update(w); v.update(side("o", o, b["adjO"].get(team))); v.update(side("d", d, b["adjD"].get(team)))
        top = o.get("top"); v.update(plays=div(o.get("n"), n), top=div(div(top, 60), n), pace=div(top, o.get("n")), dsk=d.get("dsk", 0.0), npass=o.avg("npass"), proe=o.avg("proe"), shotgun=o.avg("shotgun"), nohud=o.avg("nohud"),
                                     go4=div(o.get("go4", 0.0), o.get("go4", 0.0) + o.get("kick4", 0.0)), stepa=o.get("st"))
    return out, t

# a player is listed in a table when one of these is not zero
LISTED = {"passing": ("att", "db"), "rushing": ("car",), "receiving": ("tgt", "rec"), "defense": ("solo", "shr", "ast", "sk", "int", "pd", "ff", "fr", "td", "hit", "saf", "tfl"),
          "kicking": ("fga", "xpa"), "punting": ("pt",), "returns": ("pr", "kr", "pryd", "kryd"), "fantasy": ("opp", "ppr")}

def player_tables(b, path, D):
    who, out = {}, {k: {} for k in LISTED}; need = {"player_id", "player_display_name", "position", "recent_team", "games", "season_type", "fantasy_points", "fantasy_points_ppr"}
    raw = {k: {d["id"]: column(d["how"]) for d in D["tables"][k] if d["kind"] == "raw" and column(d["how"]) and d["unit"] != "weeks"} for k in LISTED}
    for m in raw.values(): need |= set(m.values())
    t = Table(path, sorted(need)); bad = 0
    for g in t:
        if g("season_type") != "REG": continue
        i = g("player_id")
        if not ID.match(i): bad += 1; continue        # the file carries a few totals with no player
        if i in who: raise ValueError("the player file lists %s twice" % i)
        who[i] = [g("player_display_name") or g("player_name"), g("position"), g("recent_team")]
        v = {k: {s: num(g(c)) for s, c in m.items()} for k, m in raw.items()}
        p, r, w = b["P"].get(i, Acc()), b["R"].get(i, Acc()), b["W"].get(i, Acc())
        x = v["passing"]; x.update(cmppct=div(x["cmp"], x["att"]), ypa=div(x["yds"], x["att"]), db=p.get("sr#", 0.0), epadb=p.avg("epa"), epaplay=p.avg("all"), sr=p.avg("sr"), cpoe=p.avg("cpoe"), adot=p.avg("adot"),
                                   skr=p.rate("sack", "cdb"), hit=p.rate("hit", "cdb"), scr=p.get("scr", 0.0), **{k: p.get(k, 0.0) for k in ("deepatt", "deepcmp", "deepyd", "midatt", "midcmp", "midyd", "rzatt", "rztd")})
        x = v["rushing"]; x.update(ypc=div(x["yds"], x["car"]), n=r.get("epa#", 0.0), epa=r.avg("epa"), sr=r.avg("sr"), stuff=r.rate("stuff", "c"), xr=r.rate("xr", "c"), rz=r.get("rz", 0.0), gl=r.get("gl", 0.0))
        x = v["receiving"]; x.update(cpct=div(x["rec"], x["tgt"]), ypr=div(x["yds"], x["rec"]), ypt=div(x["yds"], x["tgt"]), epat=w.avg("epa"), sr=w.avg("sr"), adot=w.avg("adot"), deep=w.get("deep", 0.0), rz=w.get("rz", 0.0), ez=w.get("ez", 0.0))
        x = v["kicking"]; x["fgpct"] = div(x["fgm"], x["fga"])
        x = v["punting"]; x.update(avg=div(x["yd"], x["pt"]), navg=div(x["net"], x["pt"]))
        x = v["fantasy"]; a, c = num(g("fantasy_points")), num(g("fantasy_points_ppr"))
        x.update(half=None if None in (a, c) else (a + c) / 2, pprg=div(c, x["g"]), opp=(num(g("carries")) or 0) + (num(g("targets")) or 0), rzopp=r.get("rz", 0.0) + w.get("rz", 0.0))
        for k, keys in LISTED.items():
            if any(v[k].get(s) for s in keys): out[k][i] = v[k]
    return who, out, t, bad

def week_lists(tables, path, snaps, last):
    """Fantasy points and chances by week, for the season being played."""
    f = tables["fantasy"]; t = Table(path, ("player_id", "week", "season_type", "fantasy_points_ppr", "carries", "targets"))
    for v in f.values(): v["wk"], v["wkopp"], v["wksnap"] = [None] * last, [None] * last, [None] * last
    for g in t:
        v, w = f.get(g("player_id")), int(num(g("week")) or 0)
        if g("season_type") != "REG" or not v or not 1 <= w <= last: continue
        v["wk"][w - 1] = r1(num(g("fantasy_points_ppr")), 1); v["wkopp"][w - 1] = int((num(g("carries")) or 0) + (num(g("targets")) or 0))
    for i, weeks in snaps.items():
        if i in f:
            for w, p in weeks.items():
                if 1 <= w <= last: f[i]["wksnap"][w - 1] = r1(p, 2)
    return t

def snap_table(path, who):
    t = Table(path, ("game_type", "week", "player", "gsis_id", "position", "team", "offense_snaps", "offense_pct", "defense_snaps", "defense_pct", "st_snaps", "st_pct"))
    out, weeks, lost, seen, dup = {}, {}, set(), set(), 0
    for g in t:
        if g("game_type") != "REG": continue
        i, w = g("gsis_id"), int(num(g("week")) or 0); n = [num(g(k + "_snaps")) or 0.0 for k in ("offense", "defense", "st")]; p = [num(g(k + "_pct")) or 0.0 for k in ("offense", "defense", "st")]
        if not ID.match(i): lost.add((g("player"), g("team"))); continue
        if (i, w, g("team")) in seen: dup += 1; continue
        seen.add((i, w, g("team")))
        if not any(n): continue
        if max(p) > 1.0001: raise ValueError("a snap share is over 100%")
        v = out.setdefault(i, [0, [0.0] * 3, [0.0] * 3]); v[0] += 1
        for k in range(3): v[1][k] += n[k]; v[2][k] += p[k]
        weeks.setdefault(i, {})[w] = p[0]
        if i not in who: who[i] = [g("player"), g("position"), g("team")]
    tab = {i: {"g": v[0], "off": v[1][0], "offp": v[2][0] / v[0], "def": v[1][1], "defp": v[2][1] / v[0], "st": v[1][2], "stp": v[2][2] / v[0]} for i, v in out.items()}
    return tab, weeks, t, len(lost), dup

def charting(plays, ftn, part):
    """The FTN tables. ftn and part are paths, or None when the season has no such file."""
    O, D, P, W = {}, {}, {}, {}; facts = {}
    def row(k): return k[0], int(num(k[1]) or 0)
    if ftn:
        t = Table(ftn, ("nflverse_game_id", "nflverse_play_id", "is_motion", "is_play_action", "n_defense_box", "n_blitzers", "n_pass_rushers", "is_drop", "is_catchable_ball")); hit, odd, seen = 0, 0, set()
        for g in t:
            k = row((g("nflverse_game_id"), g("nflverse_play_id"))); x = plays.get(k)
            if not x or k in seen: continue
            seen.add(k); hit += 1; o, d, ps, epa, q, who, wid, thrown, done, _ = x
            a, b = O.setdefault(o, Acc()), D.setdefault(d, Acc()); f = lambda c: float(yes(g(c)))
            def span(c, hi):
                nonlocal odd
                v = num(g(c))
                if v is not None and not 0 <= v <= hi: odd += 1; return None
                return v
            box, bl, ru = span("n_defense_box", 11), span("n_blitzers", 11), span("n_pass_rushers", 11)
            a.mean("mot", f("is_motion")); a.mean("rpo", f("is_rpo"))
            if ps:
                pa = f("is_play_action"); a.mean("pa", pa); a.mean("paepa" if pa else "npaepa", epa); a.mean("scrn", f("is_screen_pass")); a.mean("oop", f("is_qb_out_of_pocket"))
                p = P.setdefault(who, Acc()) if who else Acc(); p.add("db"); p.mean("pa", pa); p.add("fsk", f("is_qb_fault_sack"))
                if pa: p.mean("paepa", q)
                if bl is not None:
                    z = float(bl >= 1); a.mean("blzf", z); b.mean("blz", z); p.mean("blz", z)
                    if z: a.mean("blzepa", epa); b.mean("dblzepa", epa); p.mean("blzepa", q)
                if ru: b.mean("rush", ru)
                if thrown:
                    away, ok, dr = f("is_throw_away"), f("is_catchable_ball"), f("is_drop"); p.mean("ta", away); p.mean("iw", f("is_interception_worthy")); p.add("drop", dr)
                    if not away: p.mean("catch", ok)
                    a.add("ok", ok); a.add("drop", dr)
                    if wid:
                        w = W.setdefault(wid, Acc()); con = f("is_contested_ball"); w.add("tgt"); w.add("ctch", ok); w.add("drop", dr); w.add("con", con); w.add("conc", con * done); w.add("crt", f("is_created_reception"))
            elif box is not None:
                a.mean("box", box); a.mean("box8", float(box >= 8)); b.mean("dbox8", float(box >= 8))
        facts["nflverse-ftn"] = {"rows": t.n, "matched": hit, "odd": odd, "table": t}
    if part:
        t = Table(part, ("nflverse_game_id", "play_id", "offense_formation", "offense_personnel", "time_to_throw", "was_pressure", "defense_man_zone_type", "defense_coverage_type", "defense_personnel")); hit, seen = 0, set()
        for g in t:
            k = row((g("nflverse_game_id"), g("play_id"))); x = plays.get(k)
            if not x or k in seen: continue
            seen.add(k); hit += 1; o, d, ps, epa, q, who = x[:6]; a, b = O.setdefault(o, Acc()), D.setdefault(d, Acc())
            form, pers, dp, cov, mz = g("offense_formation"), people(g("offense_personnel")), people(g("defense_personnel")), g("defense_coverage_type"), g("defense_man_zone_type")
            if form: a.mean("uc", float(form in ("UNDER CENTER", "SINGLEBACK", "I_FORM", "JUMBO"))); a.mean("pist", float(form == "PISTOL"))
            if pers:
                c = "%d%d" % (pers.get("RB", 0) + pers.get("FB", 0), pers.get("TE", 0))
                for z in ("11", "12", "21", "13"): a.mean("p" + z, float(c == z))
            if dp: b.mean("nick", float(sum(dp.get(z, 0) for z in ("CB", "DB", "FS", "SS", "S")) >= 5))
            if ps:
                if g("was_pressure") in ("TRUE", "FALSE"):
                    z = float(g("was_pressure") == "TRUE"); a.mean("prs", z); b.mean("dprs", z)
                    if who: P.setdefault(who, Acc()).mean("prs", z); P[who].mean("prsepa" if z else "clnepa", q)
                tt = num(g("time_to_throw"))
                if tt is not None and 0 < tt < 20:
                    a.mean("ttt", tt)
                    if who: P.setdefault(who, Acc()).mean("ttt", tt)
                if mz: b.mean("man", float(mz == "MAN_COVERAGE"))
                if cov:
                    for z, names in (("c0", ("COVER_0",)), ("c1", ("COVER_1",)), ("c2", ("COVER_2", "2_MAN")), ("c3", ("COVER_3",)), ("c4", ("COVER_4",)), ("c6", ("COVER_6",))): b.mean(z, float(cov in names))
        facts["nflverse-participation"] = {"rows": t.n, "matched": hit, "odd": 0, "table": t}
    teams = {}
    for t in sorted(set(O) | set(D)):
        a, b = O.get(t, Acc()), D.get(t, Acc()); v = {k: a.avg(k) for k in ("mot", "pa", "paepa", "npaepa", "scrn", "rpo", "oop", "box", "box8", "blzf", "blzepa", "prs", "ttt", "uc", "pist", "p11", "p12", "p21", "p13")}
        v.update({k: b.avg(k) for k in ("blz", "rush", "dblzepa", "dbox8", "dprs", "man", "c0", "c1", "c2", "c3", "c4", "c6", "nick")}); v["drop"] = a.rate("drop", "ok") if "ok" in a else None; teams[t] = v
    ps = {}
    for i, p in P.items():
        v = {k: p.avg(k) for k in ("catch", "iw", "ta", "pa", "paepa", "blz", "blzepa", "prs", "prsepa", "clnepa", "ttt")}; v.update({k: p.get(k, 0.0) if ftn else None for k in ("db", "drop", "fsk")}); ps[i] = v
    rc = {i: {"tgt": w["tgt"], "ctch": w["ctch"], "drop": w["drop"], "dropr": w.rate("drop", "ctch"), "con": w["con"], "conc": w["conc"], "conp": w.rate("conc", "con"), "crt": w["crt"]} for i, w in W.items()}
    return {"teamChart": teams, "passChart": ps, "recChart": rc}, facts

def people(s):
    """'3 G, 1 QB, 1 RB, 2 T, 1 TE, 3 WR' as counts; empty when it does not read like that."""
    out = {}
    for x in (s or "").split(","):
        m = re.match(r"^\s*(\d+) ([A-Z]+)\s*$", x)
        if m: out[m.group(2)] = out.get(m.group(2), 0) + int(m.group(1))
    return out

PLACES = {"n": 1, "pct": 4, "pts": 2, "epa": 4, "epa1": 1, "dec": 2, "dec2": 2, "min": 2}
def r1(v, k):
    if v is None: return None
    v = round(v, k); return int(v) if v == int(v) else v

def pack(rows, ds, season):
    """Columns in the definitions' order; a statistic the season does not have is null, never zero."""
    out = []
    for i in sorted(rows):
        v = rows[i]
        out.append([i] + [None if season < d.get("first", 0) else v.get(d["id"]) if d["unit"] == "weeks" else r1(v.get(d["id"]), PLACES[d["unit"]]) for d in ds])
    return {"cols": ["id"] + [d["id"] for d in ds], "rows": out}


# ---------------------------------------------------------------- checks
OLD_CODES = {"STL": "LA", "SD": "LAC", "OAK": "LV"}     # the schedule file keeps the code of the day, the play-by-play today's
def schedule(path, season):
    """Finished regular-season games in the schedule file: {game id: (home score, away score, home team, away team)}."""
    return {g("game_id"): (num(g("home_score")), num(g("away_score")), OLD_CODES.get(g("home_team"), g("home_team")), OLD_CODES.get(g("away_team"), g("away_team"))) for g in Table(path, ("game_id", "season", "game_type", "home_team", "away_team", "home_score", "away_score"))
            if g("season") == str(season) and g("game_type") == "REG" and num(g("home_score")) is not None}

def whole_record(team, b, sched):
    """Results of a past season's games that have no play-by-play. Games, and every average per game, stay those with plays."""
    for k, (hs, as_, h, a) in (sched or {}).items():
        if k in b["games"] or h not in team or a not in team: continue
        for t, f, x in ((h, hs, as_), (a, as_, hs)): v = team[t]; v["pf"] += f; v["pa"] += x; v["w" if f > x else "l" if f < x else "t"] += 1

def compare(season, b, team, pl, sched):
    """Two independent counts of the same thing, side by side. Both values are kept; neither is changed."""
    out = []
    def chk(i, what, pairs):
        bad = [[k, r1(x, 1), r1(y, 1)] for k, x, y in pairs if x is None or y is None or abs(x - y) > .5]
        out.append({"id": i, "what": what, "n": len(pairs), "off": len(bad), "cases": bad[:40]})
    if sched is not None:
        both = [k for k in sched if k in b["games"]]
        chk("points", "Points: play-by-play beside the schedule file", [(k, b["games"][k][3] + b["games"][k][4], sched[k][0] + sched[k][1]) for k in both if None not in b["games"][k][3:5]])
        out.append({"id": "games", "what": "Finished games in the schedule file with no play-by-play", "n": len(sched), "off": len(sched) - len(both), "cases": [[k, 1, 0] for k in sorted(sched) if k not in b["games"]][:40]})
    chk("teamgames", "Games: play-by-play beside the team file", [(t, v["g"], v["tg"]) for t, v in team.items()])
    chk("sacks", "Sacks made: play-by-play beside the team file, which leaves out those credited to no player", [(t, v["dsk"], v["srcsk"]) for t, v in team.items()])
    for i, what, tab, col, tcol in (("passyds", "Passing yards: players added up beside the team file", "passing", "yds", "yds"), ("rushyds", "Rushing yards: players added up beside the team file", "rushing", "yds", "ryds"),
                                    ("passtd", "Passing touchdowns: players added up beside the team file", "passing", "td", "td")):
        a, c = sum(v[col] or 0 for v in pl[tab].values()), sum(v[tcol] or 0 for v in team.values()); chk(i, what + ", league", [("league", a, c)])
    return out

def sane(season, teams, pl, b):
    """Reasons not to publish a season. Empty when it is fine."""
    bad = []; want = 31 if season < 2002 else 32
    if len(teams) != want: bad.append("%d teams, not %d" % (len(teams), want))
    if not b["games"]: bad.append("no games")
    if b["dup"] > b["reg"] * .01: bad.append("%d plays are listed twice" % b["dup"])
    for t, v in teams.items():
        if v["o_epa"] is not None and abs(v["o_epa"]) > .6 and v["g"] >= 4: bad.append("%s: EPA per play of %.2f" % (t, v["o_epa"]))
        for k in ("o_sr", "d_sr"):
            if v[k] is not None and not .15 <= v[k] <= .75 and v["g"] >= 4: bad.append("%s: success rate of %.2f" % (t, v[k]))
    if len(pl["passing"]) < 30 or len(pl["receiving"]) < 150: bad.append("too few players")
    return bad

def shrunk(old, new, D):
    """A new file with fewer games or far fewer players than the one it replaces is not taken."""
    if not old: return []
    bad = []
    if new["games"] < old["games"]: bad.append("%d games, was %d" % (new["games"], old["games"]))
    for k, t in old["tables"].items():
        n = len(new["tables"].get(k, {"rows": []})["rows"])
        if n < len(t["rows"]) * .9: bad.append("%s: %d rows, was %d" % (k, n, len(t["rows"])))
        elif old.get("version") == new["version"]: bad += emptied(k, t, new["tables"][k], {d["id"] for d in D["tables"][k] if d["unit"] == "weeks" or d["from"] not in new["sources"] or new["sources"][d["from"]].get("kept")} | ({"offp"} if new["sources"].get("nflverse-snaps", {"kept": 1}).get("kept") else set()))
    return bad

def emptied(k, old, new, skip=()):
    """Columns that had values and have lost most of them: the source dropped or renamed something."""
    have = lambda t, c: sum(1 for r in t["rows"] if r[t["cols"].index(c)] is not None) if c in t["cols"] else 0
    return ["%s.%s: %d values, was %d" % (k, c, have(new, c), have(old, c)) for c in old["cols"][1:] if c not in skip and have(old, c) >= 10 and have(new, c) < have(old, c) * .5]

def corrections(old, new, D, at):
    """Raw values that changed though the team or player has played no more games. Old and new are both kept."""
    if not old: return []
    out = []; again = 0
    for k, t in new["tables"].items():
        o = old["tables"].get(k)
        if not o or k == "snaps" and "nflverse-snaps" not in new["sources"]: continue
        was = {r[0]: dict(zip(o["cols"], r)) for r in o["rows"]}
        for r in t["rows"]:
            a, c = was.get(r[0]), dict(zip(t["cols"], r))
            if not a: continue
            # a team's totals come from another file than its games do, and that file may be the later of the two
            if k == "team" and not (r[0] in old.get("fileGames", {}) and old["fileGames"][r[0]] == new["fileGames"].get(r[0])): continue
            if k != "team" and a.get("g") != c.get("g"): continue
            for d in D["tables"][k]:
                i = d["id"]
                if d["unit"] == "weeks" or i not in a or a[i] == c[i] or a[i] is None or c[i] is None: continue
                if d["kind"] == "raw" and k != "fantasy": out.append({"at": at, "season": new["season"], "table": k, "id": r[0], "name": (new["players"].get(r[0]) or [r[0]])[0], "stat": i, "was": a[i], "now": c[i], "source": d["from"], "modified": new["sources"][d["from"]]["modified"]})
                elif i in ("epadb", "epat", "epa", "o_epa"): again += 1
    if again > 200 and not out: out.append({"at": at, "season": new["season"], "kind": "recalculated", "values": again, "note": "EPA changed with no change in the counts: the source ran its model again", "modified": new["sources"]["nflverse-pbp"]["modified"]})
    return out


# ---------------------------------------------------------------- files
def write_whole(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True); tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f: f.write(text); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, path)

def load(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return None

def dump(d):
    """JSON with one line for each table row, so a change shows as the lines that changed."""
    s = json.dumps({k: v for k, v in d.items() if k not in ("tables", "players")}, ensure_ascii=False, separators=(",", ":"))[:-1]
    row = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    if "players" in d: s += ',"players":{\n' + ",\n".join(row(k) + ":" + row(v) for k, v in sorted(d["players"].items())) + "}"
    return s + ',"tables":{' + ",\n".join(row(k) + ':{"cols":' + row(t["cols"]) + ',"rows":[\n' + ",\n".join(row(r) for r in t["rows"]) + "]}" for k, t in d["tables"].items()) + "}}\n"

def collect(season, web, D, old=None, oldc=None, current=False, log=print, tried=None):
    """Everything for one season. Returns (stats, charting or None). Raises when a needed source fails or makes no sense."""
    tried = {} if tried is None else tried; got, paths = {}, {}
    for i, (url, first, last, needed) in SOURCES.items():
        if season < first or i == "nflverse-player-weeks" and not current: continue
        try: paths[i], got[i] = web.get(url.format(s=season)); tried[i] = None
        except Missing:
            tried[i] = "not published for %d" % season
            if needed: raise ValueError("%s: %s" % (i, tried[i]))
        except OSError as e:
            tried[i] = str(e)
            if needed: raise
    try: sched = schedule(web.get(SCHEDULE)[0], season)
    except (OSError, ValueError, Missing) as e: sched = None; log("  schedule not checked: %s" % e)
    b = pbp(paths["nflverse-pbp"]); team, tt = team_table(b, paths["nflverse-team-stats"], D); who, pl, pt, nobody = player_tables(b, paths["nflverse-player-stats"], D)
    if not current: whole_record(team, b, sched)
    bad = sane(season, team, pl, b)
    if bad: raise ValueError("; ".join(bad[:5]))
    last = max(g[0] for g in b["games"].values()); got["nflverse-pbp"]["rows"], got["nflverse-team-stats"]["rows"], got["nflverse-player-stats"]["rows"] = b["rows"], tt.n, pt.n
    notes = {"duplicatePlays": b["dup"], "brokenRows": b["short"] + tt.short + pt.short, "oddEpa": b["oddEpa"], "rowsWithoutPlayer": nobody}; weeks = {}; kept = []
    if "nflverse-snaps" in paths:
        try:
            snaps, weeks, st, lost, dup = snap_table(paths["nflverse-snaps"], who); was = len(old["tables"].get("snaps", {"rows": []})["rows"]) if old else 0
            if len(snaps) < was * .9: raise ValueError("%d players, was %d" % (len(snaps), was))
            pl["snaps"] = snaps; got["nflverse-snaps"]["rows"] = st.n; notes["snapPlayersWithoutId"] = lost; notes["duplicateSnapRows"] = dup
            for i, v in pl["fantasy"].items(): v["offp"] = pl["snaps"].get(i, {}).get("offp")
        except (ValueError, csv.Error) as e: tried["nflverse-snaps"] = "not used: %s" % e; got.pop("nflverse-snaps"); pl.pop("snaps", None); weeks = {}
    if "nflverse-player-weeks" in paths:
        try: got["nflverse-player-weeks"]["rows"] = week_lists(pl, paths["nflverse-player-weeks"], weeks, last).n
        except (ValueError, csv.Error) as e: tried["nflverse-player-weeks"] = "not used: %s" % e; got.pop("nflverse-player-weeks")
    tables = {"team": pack(team, D["tables"]["team"], season)}; tables.update({k: pack(v, D["tables"][k], season) for k, v in pl.items()})
    if "snaps" not in tables and old and "snaps" in old["tables"]:       # a source that failed keeps its last good table, with that table's own date
        tables["snaps"] = old["tables"]["snaps"]; got["nflverse-snaps"] = dict(old["sources"]["nflverse-snaps"], kept=True); kept.append("nflverse-snaps")
        for r in tables["snaps"]["rows"]:
            if r[0] not in who and r[0] in old["players"]: who[r[0]] = old["players"][r[0]]
    used = {r[0] for k, t in tables.items() if k != "team" for r in t["rows"]}
    stats = {"season": season, "version": VERSION, "type": "regular season", "through": last, "games": len(b["games"]), "made": iso(now_utc()), "credit": "Data: nflverse (CC BY 4.0)", "sources": got,
             "checks": compare(season, b, team, pl, sched), "notes": notes, "fileGames": {t: v["tg"] for t, v in sorted(team.items())}, "players": {i: v for i, v in who.items() if i in used}, "tables": tables}
    bad = shrunk(old, stats, D)
    if bad: raise ValueError("smaller than the file it would replace: " + "; ".join(bad[:5]))
    f, a = paths.get("nflverse-ftn"), paths.get("nflverse-participation"); chart = None
    if f or a:
        try:
            tabs, facts = charting(b["plays"], f, a); src = {}
            for i, x in facts.items():
                src[i] = dict(got.pop(i), rows=x["rows"], matched=x["matched"], odd=x["odd"])
                if x["matched"] < len(b["plays"]) * .5 and not current: raise ValueError("%s: only %d of %d plays match" % (i, x["matched"], len(b["plays"])))
            chart = {"season": season, "version": VERSION, "type": "regular season", "made": stats["made"], "credit": "FTN Data via nflverse", "licence": "CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)",
                     "changes": "Averages and counts worked out from the charted plays", "plays": len(b["plays"]), "sources": src, "tables": {k: pack(v, D["tables"][k], season) for k, v in tabs.items()}}
            if oldc and set(oldc["sources"]) - set(src): raise ValueError("a charting source did not answer")
            for i, x in (oldc or {"sources": {}})["sources"].items():
                if src[i]["matched"] < x["matched"] * .95: raise ValueError("%s: %d plays match, was %d" % (i, src[i]["matched"], x["matched"]))
            lost = [w for k, t in (oldc or {"tables": {}})["tables"].items() for w in (["%s: %d rows, was %d" % (k, len(chart["tables"].get(k, {"rows": []})["rows"]), len(t["rows"]))] if len(chart["tables"].get(k, {"rows": []})["rows"]) < len(t["rows"]) * .9 else emptied(k, t, chart["tables"][k]) if oldc["version"] == VERSION else [])]
            if lost: raise ValueError("; ".join(lost[:3]))
        except (ValueError, csv.Error) as e:
            for i in ("nflverse-ftn", "nflverse-participation"):
                if i in paths: tried[i] = tried.get(i) or "not used: %s" % e
            chart = None
    for i in ("nflverse-ftn", "nflverse-participation"): got.pop(i, None)
    return stats, chart

def changed(season, web, old, oldc, current, tried):
    """Whether any source of a season has a newer file than the one used. True when that cannot be told."""
    if not old or old.get("version") != VERSION: return True
    have = dict(old["sources"]); have.update((oldc or {}).get("sources", {}))
    for i, (url, first, _, needed) in SOURCES.items():
        if season < first or i == "nflverse-player-weeks" and not current: continue
        try: h = web.head(url.format(s=season))
        except Missing: continue
        except OSError as e:
            tried[i] = str(e)
            if needed: raise
            continue
        a = have.get(i); tried[i] = None
        if not a or a.get("kept") or not h["modified"] or h["modified"] != a.get("modified"): return True
    return False

def coverage(folder, D, at=None):
    """Counted from the files themselves."""
    seasons = []
    for y in range(FIRST_SEASON, current_season() + 2):
        d, c = load(os.path.join(folder, "%d.json" % y)), load(os.path.join(folder, "charting", "%d.json" % y))
        if not d: continue
        t = {}
        for k, x in list(d["tables"].items()) + list((c or {"tables": {}})["tables"].items()):
            n = len(x["rows"]); t[k] = {"rows": n, "fill": [sum(1 for r in x["rows"] if r[i] is not None) for i in range(1, len(x["cols"]))]}
            hollow = [x["cols"][i] for i in range(1, len(x["cols"])) if t[k]["fill"][i - 1] and not any(r[i] for r in x["rows"])]     # all zero: the source may not have recorded it
            if hollow: t[k]["zero"] = hollow
        src = dict(d["sources"]); src.update((c or {}).get("sources", {}))
        seasons.append({"season": y, "through": d["through"], "games": d["games"], "scheduled": next((x["n"] for x in d["checks"] if x["id"] == "games"), None), "players": len(d["players"]), "tables": t, "made": d["made"], "version": d["version"],
                        "sources": {i: {"modified": s.get("modified"), "at": s["at"], "rows": s.get("rows"), **({"matched": s["matched"]} if "matched" in s else {}), **({"kept": True} if s.get("kept") else {})} for i, s in src.items()},
                        "plays": (c or {}).get("plays"), "checks": [{"id": x["id"], "what": x["what"], "n": x["n"], "off": x["off"]} for x in d["checks"]], "notes": d["notes"]})
    n = 0
    try:
        with open(os.path.join(folder, "corrections.ndjson"), encoding="utf-8") as f: n = sum(1 for l in f if l.strip())
    except OSError: pass
    return {"about": "Counted by scripts/stats.py from the files in data/stats. fill: how many rows have a value, in the order of shared/stat_defs.json.", "version": VERSION, "corrections": n, "seasons": seasons}

PAGE_MAX_BYTES = 260000
PAGE_ROWS = {"passing": ("att", 60), "rushing": ("car", 90), "receiving": ("tgt", 130), "fantasy": ("ppr", 150), "defense": ("solo", 120), "kicking": ("fgm", 40), "punting": ("pt", 40), "returns": ("kryd", 50), "snaps": ("off", 0)}
def page_block(folder=FOLDER, D=None, season=None):
    """What the page carries (D.stats): this season's teams and leading players, the definitions, and the coverage counts.
    A server gives the rest at /api/stats. None when there is nothing to show."""
    D = D or defs(); cov = load(os.path.join(folder, "coverage.json")); cur = season or current_season()
    if not cov or not cov["seasons"]: return None
    have = [x["season"] for x in cov["seasons"]]; y = cur if cur in have else max(have)
    d, c, sync = load(os.path.join(folder, "%d.json" % y)), load(os.path.join(folder, "charting", "%d.json" % y)), load(os.path.join(folder, "sync.json"))
    if not d: return None
    tables, used = {"team": d["tables"]["team"]}, set()
    for k, (by, n) in PAGE_ROWS.items():
        t = d["tables"].get(k)
        if not t or not n: continue
        i = t["cols"].index(by); rows = sorted(t["rows"], key=lambda r: -(r[i] or 0))[:n]; tables[k] = {"cols": t["cols"], "rows": rows, "of": len(t["rows"])}; used |= {r[0] for r in rows}
    for k, t in (c or {"tables": {}})["tables"].items():
        own = {"passChart": "passing", "recChart": "receiving"}.get(k); keep = {r[0] for r in tables[own]["rows"]} if own in tables else None
        tables[k] = {"cols": t["cols"], "rows": [r for r in t["rows"] if keep is None or r[0] in keep]}
    span = {}
    for k, ds in D["tables"].items():
        for n, x in enumerate(ds):
            ys = [s["season"] for s in cov["seasons"] if s["tables"].get(k) and s["tables"][k]["fill"][n]]; span[k + "." + x["id"]] = [min(ys), max(ys), len(ys)] if ys else None
    seasons = []
    for s in cov["seasons"]:
        fills = [(t["rows"], f) for k, t in s["tables"].items() for x, f in zip(D["tables"][k], t["fill"]) if x["unit"] != "weeks"]; m = (s["sources"].get("nflverse-ftn") or {}).get("matched")
        seasons.append({"y": s["season"], "through": s["through"], "games": s["games"], "of": s["scheduled"], "players": s["players"], "cells": sum(n for n, _ in fills), "filled": sum(f for _, f in fills), "charted": [m, s["plays"]] if m is not None else None,
                        "checks": len(s["checks"]), "off": [x["what"] for x in s["checks"] if x["off"]], "unknown": s["notes"].get("snapPlayersWithoutId", 0), "made": s["made"]})
    src = {i: {k: v.get(k) for k in ("modified", "at", "rows", "kept") if v.get(k) is not None} for i, v in list(d["sources"].items()) + list((c or {"sources": {}})["sources"].items())}
    return {"v": 1, "season": y, "through": d["through"], "games": d["games"], "made": d["made"], "sources": src, "checks": [{"what": x["what"], "n": x["n"], "off": x["off"]} for x in d["checks"]], "players": {i: d["players"][i] for i in sorted(used) if i in d["players"]},
            "tables": tables, "defs": D["tables"], "names": D["fullNames"], "missing": D["missing"], "span": span, "seasons": seasons, "corrections": cov["corrections"], "sync": {"checked": (sync or {}).get("checked"), "sources": (sync or {"sources": {}})["sources"]}}

def run(seasons, folder=FOLDER, web=None, force=False, log=print, D=None, now=None, cur=None):
    D = D or defs(); web = web or Web(); cur = cur or current_season(); now = now or now_utc(); wrote = []; failed = []
    sync_path = os.path.join(folder, "sync.json"); sync = load(sync_path) or {"sources": {}}; before = json.dumps(sync, sort_keys=True); old_check = sync.get("checked")
    def note(tried):
        for i, err in tried.items():
            v = sync["sources"].setdefault(i, {"lastOk": None}); v["error"] = err; v["missing"] = bool(err and err.startswith("not published"))
            if err is None: v["lastOk"] = iso(now)
    for s in seasons:
        p, pc = os.path.join(folder, "%d.json" % s), os.path.join(folder, "charting", "%d.json" % s); old, oldc = load(p), load(pc); tried = {}
        try:
            if not force and not changed(s, web, old, oldc, s == cur, tried):
                log("%d: nothing new" % s)
                if s == cur: note(tried)
                continue
            new, chart = collect(s, web, D, old, oldc, s == cur, log, tried)
            fix = corrections(old, new, D, new["made"]) if old and old["version"] == VERSION else []
            if fix:
                with open(os.path.join(folder, "corrections.ndjson"), "a", encoding="utf-8") as f: f.write("".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "\n" for x in fix))
            write_whole(p, dump(new))
            if chart: write_whole(pc, dump(chart))
            wrote.append(s); off = ["%s %d/%d" % (x["id"], x["off"], x["n"]) for x in new["checks"] if x["off"]]
            log("%d: %d games through week %d, %d players%s; %s%s" % (s, new["games"], new["through"], len(new["players"]), ", charting" if chart else "", "differences: " + ", ".join(off) if off else "all checks agree", "; %d corrections" % len(fix) if fix else ""))
        except Exception as e:      # whatever a broken file causes, the last good one stays and the reason is kept
            unborn = s == cur and any((tried.get(i) or "").startswith("not published") for i, x in SOURCES.items() if x[3])      # before a season's first files
            if not unborn: failed.append(s)
            log("%d: %s. %s: %s" % (s, "no files yet" if unborn else "kept the last good file", type(e).__name__, e))
            if not any(tried.values()) or not any(tried.get(i) for i, x in SOURCES.items() if x[3]):      # the files came but were refused
                tried = {i: v for i, v in tried.items() if v}; tried["nflverse-pbp"] = "this season's files were not used: %s" % e
        if s == cur: note(tried)
    sync["season"] = cur; stale = not old_check or (now - datetime.datetime.fromisoformat(old_check.replace("Z", "+00:00"))).total_seconds() > RECHECK_H * 3600
    strip = lambda d: {i: (v.get("error"), v.get("missing")) for i, v in d["sources"].items()}
    if wrote or stale or strip(sync) != strip(json.loads(before)):
        sync["checked"] = iso(now); write_whole(sync_path, json.dumps(sync, indent=1) + "\n")
    counted = {x["season"]: x["made"] for x in (load(os.path.join(folder, "coverage.json")) or {"seasons": []})["seasons"]}
    if wrote or any((load(os.path.join(folder, "%d.json" % s)) or {}).get("made") != counted.get(s) for s in seasons):      # also after a run that stopped half-way
        c = coverage(folder, D); write_whole(os.path.join(folder, "coverage.json"), json.dumps({k: v for k, v in c.items() if k != "seasons"}, ensure_ascii=False)[:-1] + ', "seasons": [\n' + ",\n".join(json.dumps(x, separators=(",", ":")) for x in c["seasons"]) + "\n]}\n")
    return wrote, failed

def main():
    a = argparse.ArgumentParser(); a.add_argument("--season", type=int); a.add_argument("--from", dest="lo", type=int); a.add_argument("--to", dest="hi", type=int)
    a.add_argument("--force", action="store_true"); a.add_argument("--cache"); a.add_argument("--docs", action="store_true"); a = a.parse_args(); cur = current_season()
    if a.docs:
        import stats_doc
        return stats_doc.main()
    seasons = [a.season] if a.season else list(range(a.lo or cur, (a.hi or cur) + 1)); web = Web(a.cache)
    if seasons[0] < FIRST_SEASON: sys.exit("The play-by-play starts in %d." % FIRST_SEASON)
    try: _, failed = run(seasons, web=web, force=a.force)
    finally: web.done()
    if failed: sys.exit(1)

if __name__ == "__main__": main()
