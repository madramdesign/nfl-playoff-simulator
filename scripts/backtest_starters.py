#!/usr/bin/env python3
"""Does knowing which non-quarterback starters are missing improve our game forecasts? Standard library only.

Usage: python3 scripts/backtest_starters.py [--cache DIR] [--json FILE]
Data: nflverse (CC-BY-4.0) snap counts, injury reports, weekly rosters, team weeks; nfldata games.csv; nfelo quarterback values (nfeloapp.com).

WRITTEN BEFORE THE FIRST RUN
Regular starter of a team before game g: not a quarterback or specialist, played on his side of the ball in 2 or more of the team's earlier
  games this season, and averaged half the snaps or more over his last 4 of those. Snaps of game g itself are never read by the forecast.
Missing for game g: Out or Doubtful on that week's final injury report, or that week's roster does not list him as active for that team
  (reserve, suspended, practice squad, released, traded). A player listed inactive but not on the report is NOT counted: that list
  comes out 90 minutes before kickoff.
Measures, home minus away, in starters (1.0 = one player who never leaves the field). Four sets: total; offence and defence; five position
  groups (OL; WR/TE/RB; DL; LB; DB); long-term only (off the active roster). Each in two forms: "level" (missing now) and "change" (missing
  now beyond what the team already lacked in the games its rating is built on). Eight candidates, all printed.
Stages. near: game in week W+1 from results and lines through week W, as if it had no line. line: the same games against the closing line.
  later: games in week W+2 and after, results through W and lines and injury news through W+1. This is how the product really forecasts
  games without a line.
Fitting: the forecast in use is kept as it is, and only the weights of the measure are fitted, on earlier seasons only. Rosters before 2016
  cannot be used (see LIMITS), so 2016-17 is the first training set and 2018 to 2025 are scored. 2026 is scored once, and decides nothing.
A candidate PASSES a stage when log loss falls by 0.001 or more, in two thirds of the seasons or more, with an interval above zero after
  allowing for eight tries (99.375%, weeks drawn again), and neither Brier nor the margin error is worse.
ACCEPTED only if it passes on the results rating (near) AND where the product could use it: against the closing line, because games with a line
  use the line alone; or in the blend at the later stage. A gain in the near blend alone is not enough: by the time a week's final report is
  out the game has a line. Controls: teams' values shuffled within a week must not pass; a planted effect must be found.

CHANGED AFTER THE FIRST RUN: positions written "G/T" or "C/G" (2020 only) are now read as the first one; no verdict changed. The reserve-list and
  report checks under LIMITS were made before the first run, without looking at any forecast.

LIMITS
Rosters for 2013-15 mark players as on reserve in weeks they played (about 82%), so they know the future. In 2016 it is 13 of 719 cases, from
2017 none. Report times are in the data through 2024 (rows changed after kickoff are dropped); for 2025 and 2026 there are none, so "before
kickoff" rests on the file holding the final report. Weekly rosters carry no time at all: that they describe game day is inferred.
"""
import argparse, collections, concurrent.futures, csv, datetime, hashlib, json, math, os, random, statistics, sys, tempfile, urllib.request
from zoneinfo import ZoneInfo
Y0, T0, Y1, LAST = 2016, 2018, 2025, 2026
NV = {"snap_counts_%d.csv": "https://github.com/nflverse/nflverse-data/releases/download/snap_counts/snap_counts_%d.csv", "injuries_%d.csv": "https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_%d.csv",
      "roster_weekly_%d.csv": "https://github.com/nflverse/nflverse-data/releases/download/weekly_rosters/roster_weekly_%d.csv", "team_week_%d.csv": "https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_week_%d.csv"}
NEW = {"ARZ": "ARI", "BLT": "BAL", "CLV": "CLE", "HST": "HOU", "SL": "LA", "STL": "LA", "LAR": "LA", "SD": "LAC", "OAK": "LV"}
FUM_PTS, FUM_SHARE, EPA_W, EPA_S, SHRINK = 4.0, 0.441, 0.2, 1.2, 0.8      # the constants in use (evaluate.py)
K = math.log(10) * 25 / 400; GAIN, TRIES, DRAWS, SEED = .001, 8, 10000, 1
GROUP = {p: g for g, ps in dict(OL="T G C OL OT OG", SK="WR TE RB FB HB", DL="DE DT NT DL", LB="LB OLB ILB MLB", DB="CB S FS SS DB").items() for p in ps.split()}
GR = ["OL", "SK", "DL", "LB", "DB"]
SETS = {"total": [GR], "offence, defence": [GR[:2], GR[2:]], "5 position groups": [[g] for g in GR], "long-term only": [["far"]]}
CANDS = [(s, f) for s in SETS for f in ("level", "change")]
STAGES = [("near", "results"), ("near", "spread ratings"), ("near", "blend"), ("near", "closing line"), ("later", "results"), ("later", "blend")]
code = lambda t: NEW.get(t, t)
def num(x):
    try: v = float(x); return v if math.isfinite(v) else None
    except (TypeError, ValueError): return None
def gid(s): p = s.split("_"); return "_".join(p[:2] + [code(t) for t in p[2:]])
def rows(path):
    with open(path, newline="", encoding="utf-8") as f: yield from csv.DictReader(f)

def files(cache):
    want = {"games.csv": "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv", "qb_elos.csv": "https://raw.githubusercontent.com/greerreNFL/nfeloqb/main/qb_elos.csv"}
    for y in range(Y0, LAST + 1):
        for n, u in NV.items(): want[n % y] = u % y
    os.makedirs(cache, exist_ok=True)
    def get(n):
        p = os.path.join(cache, n)
        if not os.path.exists(p):
            with urllib.request.urlopen(want[n], timeout=90) as r, open(p + ".part", "wb") as f: f.write(r.read())
            os.replace(p + ".part", p)
        return hashlib.sha256(open(p, "rb").read()).hexdigest()[:12]
    with concurrent.futures.ThreadPoolExecutor(6) as ex: return dict(zip(want, ex.map(get, want)))

def ridge(rs, teams, lam):
    """rs: (home, away, value, neutral, weight). Returns {team: rating} and the home edge; same as evaluate.py."""
    ix = {t: i for i, t in enumerate(teams)}; n = len(teams); A = [[0.0] * (n + 2) for _ in range(n + 1)]
    for h, a, v, neu, wt in rs:
        x = [(ix[h], 1.0), (ix[a], -1.0)] + ([] if neu else [(n, 1.0)])
        for i, p in x:
            for j, q in x: A[i][j] += wt * p * q
            A[i][n + 1] += wt * p * v
    for i in range(n): A[i][i] += lam
    A[n][n] += 1e-6; s = solve(A); m = sum(s[:n]) / n
    return {t: s[ix[t]] - m for t in teams}, s[n]
def solve(A):
    n = len(A)
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(A[r][c])); A[c], A[p] = A[p], A[c]; pc = A[c]
        for r in range(c + 1, n):
            f = A[r][c] / pc[c]
            if f: A[r] = [0.0] * c + [x - f * y for x, y in zip(A[r][c:], pc[c:])]
    s = [0.0] * n
    for i in range(n - 1, -1, -1): s[i] = (A[i][n] - sum(A[i][j] * s[j] for j in range(i + 1, n))) / A[i][i]
    return s

def missing(y, gs, cache):
    """{(week, team): {form: {group: starters missing}}}, from earlier weeks' snaps and this week's report and roster, with counts for the report."""
    P = lambda n: os.path.join(cache, n % y); n = collections.Counter(); snaps = collections.defaultdict(dict); pos = {}
    for r in rows(P("snap_counts_%d.csv")):
        if r["game_type"] != "REG": continue
        g = GROUP.get(r["position"].split("/")[0]); w, t, p = int(r["week"]), code(r["team"]), r["pfr_player_id"]
        if g: snaps[(w, t)][p] = (g, num(r["offense_pct" if g in GR[:2] else "defense_pct"]) or 0.0)
        elif r["position"] not in ("QB", "K", "P", "LS"): n["snap rows, position unknown"] += 1
    roster, ids, known = {}, {}, set()
    for r in rows(P("roster_weekly_%d.csv")):
        if r["game_type"] != "REG": continue
        if r["gsis_id"] and r["pfr_id"]: ids[r["gsis_id"]] = r["pfr_id"]
        if r["pfr_id"]: known.add(r["pfr_id"]); roster[(int(r["week"]), code(r["team"]), r["pfr_id"])] = r["status"]
    kick = {(g["w"], t): g["kick"] for g in gs for t in (g["h"], g["a"])}; out = set(); listed = {(k[0], k[1]) for k in roster}
    for r in rows(P("injuries_%d.csv")):
        if r["game_type"] != "REG" or r["report_status"] not in ("Out", "Doubtful"): continue
        k = (int(r["week"]), code(r["team"])); stamp = r.get("date_modified"); n["ruled out"] += 1
        if r["gsis_id"] not in ids: n["ruled out, no id match"] += 1; continue
        if stamp and k in kick and datetime.datetime.fromisoformat(stamp.replace("Z", "+00:00")) > kick[k]: n["ruled out, dated after kickoff"] += 1; continue
        out.add(k + (ids[r["gsis_id"]],))
    res, past = {}, collections.defaultdict(list)                              # past[team] = [snaps of each earlier game]
    for w, t in sorted(kick):
        hist = past[t]; seen = collections.defaultdict(list); lev, chg = collections.Counter(), collections.Counter()
        for i, game in enumerate(hist):
            for p, (g, s) in game.items():
                if s > 0: seen[p].append((g, s))
        for p, v in seen.items():
            last = [s for _, s in v[-4:]]; share = sum(last) / len(last)
            if len(v) < 2 or share < .5: continue
            n["regular starters"] += 1; g = v[-1][0]; st = roster.get((w, t, p))
            if p not in known or (w, t) not in listed: n["regular starters, no roster match"] += 1; continue
            far = st not in ("ACT", "INA"); gone = far or (w, t, p) in out; before = 1 - len(v) / len(hist)
            if gone: n["missing"] += 1; n["missing, off the active roster"] += far
            elif st == "INA": n["inactive but not ruled out (not counted)"] += 1
            if (w, t) in snaps:                                                # a check on the data only; never part of a forecast
                pl = snaps[(w, t)].get(p, (0, 0))[1] > 0
                if gone: n["counted missing but played"] += pl
                else: n["expected to play"] += 1; n["expected to play, did not"] += not pl
            for k, on in ((g, gone), ("far", far)): lev[k] += share * on; chg[k] += share * (on - before)
        res[(w, t)] = dict(level=dict(lev), change=dict(chg))
        if (w, t) in snaps: past[t].append(snaps[(w, t)])
        n["team games"] += 1; n["team games without snap counts"] += (w, t) not in snaps
    return res, n

def season(a):
    y, gs, cache, qb = a; miss, n = missing(y, gs, cache); S = {}; out = []
    for r in rows(os.path.join(cache, "team_week_%d.csv" % y)):
        if r["season_type"] == "REG": f = lambda k: num(r[k]) or 0; S[(gid(r["game_id"]), code(r["team"]))] = (f("passing_epa") + f("rushing_epa"), f("fumbles_lost_total") - FUM_SHARE * f("fumbles_total"))
    teams = sorted({g["h"] for g in gs} | {g["a"] for g in gs}); last = max(g["w"] for g in gs)
    done = [g for g in gs if g["m"] is not None and (g["id"], g["h"]) in S and (g["id"], g["a"]) in S]; n["finished games"] = len(done)
    n["finished games without quarterback value"] = sum((g["id"], g["h"]) not in qb or (g["id"], g["a"]) not in qb for g in done)
    for W in range(5, last):
        played = [g for g in done if g["w"] <= W]
        if not any(g["w"] > W for g in done): break
        s = lambda g, t: S[(g["id"], g[t])]
        mg, _ = ridge([(g["h"], g["a"], g["m"] - FUM_PTS * (s(g, "a")[1] - s(g, "h")[1]), g["neutral"], 1.0) for g in played], teams, 4)
        ep, _ = ridge([(g["h"], g["a"], s(g, "h")[0] - s(g, "a")[0], g["neutral"], 1.0) for g in played], teams, 4)
        lines = lambda U: ridge([(g["h"], g["a"], g["sp"], g["neutral"], .75 ** (U - g["w"])) for g in gs if g["w"] <= U and g["sp"] is not None], teams, .05)
        mk = {"near": lines(W), "later": lines(W + 1)}; q = collections.defaultdict(list)
        for g in sorted(played, key=lambda g: g["w"]):
            for t in (g["h"], g["a"]):
                if (g["id"], t) in qb: q[t].append(qb[(g["id"], t)])
        R = {t: (1 - EPA_W) * mg[t] + EPA_W * EPA_S * ep[t] + (q[t][-1] - sum(q[t]) / len(q[t]) if q[t] else 0.0) for t in teams}
        for g in done:
            if g["w"] <= W: continue
            st = "near" if g["w"] == W + 1 else "later"; M, hfa = mk[st]; home = 0.0 if g["neutral"] else hfa; d = R[g["h"]] - R[g["a"]]; dm = M[g["h"]] - M[g["a"]]
            base = {"results": SHRINK * d + home, "blend": SHRINK * (.5 * d + .5 * dm) + home}
            if st == "near": base["spread ratings"] = SHRINK * dm + home
            lp = None
            if st == "near" and g["sp"] is not None: base["closing line"] = g["sp"]; lp = math.log(g["pl"] / (1 - g["pl"])) if g["pl"] else K * g["sp"]
            at = lambda t: next((miss[(w, t)] for w in (W + 1, W, W - 1) if (w, t) in miss), None)      # on a bye: the list from the last game before it
            h, v = at(g["h"]), at(g["a"])
            if h is None or v is None: continue
            out.append(dict(y=y, w=g["w"], stage=st, m=g["m"], base=base, lp=lp, h=h, a=v, final=g["w"] == last))
    return y, out, n

def feats(r, cand, h=None, a=None):
    s, f = cand; h, a = h or r["h"], a or r["a"]
    return [sum(h[f].get(g, 0.0) - a[f].get(g, 0.0) for g in gr) for gr in SETS[s]]
def ols(X, e, lam=1.0):
    k = len(X[0]); sd = [math.sqrt(sum(x[i] ** 2 for x in X) / len(X)) + 1e-9 for i in range(k)]
    A = [[sum(x[i] * x[j] for x in X) / sd[i] / sd[j] + lam * (i == j) for j in range(k)] + [sum(x[i] * v for x, v in zip(X, e)) / sd[i]] for i in range(k)]
    return [b / s for b, s in zip(solve(A), sd)]
def logit(X, win, off, lam=1.0):
    """Weights only, no intercept, the forecast in use as offset; lightly held toward zero (as in backtest_stats.py)."""
    k = len(X[0]); sd = [math.sqrt(sum(x[i] ** 2 for x in X) / len(X)) + 1e-9 for i in range(k)]; Z = [[v / s for v, s in zip(x, sd)] for x in X]; b = [0.0] * k
    for _ in range(5):
        g = [-lam * v for v in b]; H = [[lam * (i == j) for j in range(k)] for i in range(k)]
        for z, w, o in zip(Z, win, off):
            p = 1 / (1 + math.exp(-o - sum(u * v for u, v in zip(z, b)))); c = p * (1 - p)
            for i in range(k):
                g[i] += z[i] * (w - p)
                for j in range(k): H[i][j] += c * z[i] * z[j]
        d = solve([r + [v] for r, v in zip(H, g)]); b = [u + v for u, v in zip(b, d)]
        if max(map(abs, d)) < 1e-7: break
    return [v / s for v, s in zip(b, sd)]

def trial(rs, name, X, tests, m=None, draws=DRAWS):
    """Walk forward. Gains are (forecast in use) minus (with the measure), so above zero is better."""
    m = m or [r["m"] for r in rs]; base = [r["base"][name] for r in rs]; off = [r["lp"] if name == "closing line" else K * b for r, b in zip(rs, base)]
    cl = collections.defaultdict(lambda: [0.0, 0.0, 0.0, 0, 0]); tot = [0.0] * 3; coef = None
    for t in tests:
        tr = [i for i, r in enumerate(rs) if r["y"] < t]; dec = [i for i in tr if m[i] != 0]                # ties: kept for the margin, left out of the win chance
        b = logit([X[i] for i in dec], [float(m[i] > 0) for i in dec], [off[i] for i in dec]); c = ols([X[i] for i in tr], [m[i] - base[i] for i in tr]); coef = (b, c)
        for i, r in enumerate(rs):
            if r["y"] != t: continue
            z = cl[(t, r["w"])]; e0 = abs(m[i] - base[i]); z[2] += e0 - abs(m[i] - base[i] - sum(u * v for u, v in zip(c, X[i]))); z[4] += 1; tot[2] += e0
            if m[i] == 0: continue
            win = m[i] > 0; p0 = 1 / (1 + math.exp(-off[i])); p1 = 1 / (1 + math.exp(-off[i] - sum(u * v for u, v in zip(b, X[i])))); l = lambda p: -math.log(p if win else 1 - p)
            z[0] += l(p0) - l(p1); z[1] += (p0 - win) ** 2 - (p1 - win) ** 2; z[3] += 1; tot[0] += l(p0); tot[1] += (p0 - win) ** 2
    C = list(cl.values()); S = [sum(z[i] for z in C) for i in range(5)]; rng = random.Random(SEED)
    if not S[3]: return None
    o = dict(n=S[3], base=[round(tot[0] / S[3], 4), round(tot[1] / S[3], 4), round(tot[2] / S[4], 2)], gain=S[0] / S[3], brier=S[1] / S[3], mae=S[2] / S[4])
    bs, bm = [], []
    for _ in range(draws):
        k = rng.choices(C, k=len(C)); bs.append(sum(z[0] for z in k) / sum(z[3] for z in k)); bm.append(sum(z[2] for z in k) / sum(z[4] for z in k))
    bs.sort(); bm.sort(); cut = lambda v, a: [round(v[int(a / 2 * len(v))], 5), round(v[min(len(v) - 1, int((1 - a / 2) * len(v)))], 5)]
    o.update(ci95=cut(bs, .05), ciAll=cut(bs, .05 / TRIES), maeCi95=cut(bm, .05)); by = {t: sum(z[0] for k, z in cl.items() if k[0] == t) / max(1, sum(z[3] for k, z in cl.items() if k[0] == t)) for t in tests}
    o.update(bySeason={t: round(v, 5) for t, v in by.items()}, better=sum(v > 0 for v in by.values()), of=len(tests), logitWeights=[round(v, 4) for v in coef[0]], pointWeights=[round(v, 2) for v in coef[1]])
    o["passes"] = bool(o["gain"] >= GAIN and o["better"] >= len(tests) * 2 / 3 and o["ciAll"][0] > 0 and o["brier"] >= 0 and o["mae"] >= 0)
    for k in ("gain", "brier", "mae"): o[k] = round(o[k], 5)
    return o

def main():
    ap = argparse.ArgumentParser(description="Backtest of missing starters"); ap.add_argument("--cache", default=os.path.join(tempfile.gettempdir(), "nflverse-starters")); ap.add_argument("--json"); a = ap.parse_args()
    hashes = files(a.cache); P = lambda n: os.path.join(a.cache, n); G = collections.defaultdict(list); qb = {}; imp = lambda v: -v / (100 - v) if v < 0 else 100 / (v + 100); upto = ""
    for r in rows(P("games.csv")):
        y = int(r["season"])
        if r["game_type"] != "REG" or not Y0 <= y <= LAST: continue
        hs, aw, hm, am = (num(r[k]) for k in ("home_score", "away_score", "home_moneyline", "away_moneyline"))
        if hs is not None: upto = max(upto, r["gameday"])
        G[y].append(dict(id=gid(r["game_id"]), w=int(r["week"]), h=code(r["home_team"]), a=code(r["away_team"]), m=hs - aw if hs is not None else None, sp=num(r["spread_line"]), neutral=r["location"] == "Neutral",
                         pl=imp(hm) / (imp(hm) + imp(am)) if hm is not None and am is not None else None, kick=datetime.datetime.fromisoformat(r["gameday"] + "T" + (r["gametime"] or "13:00")).replace(tzinfo=ZoneInfo("America/New_York"))))
    for r in rows(P("qb_elos.csv")):
        for s in "12":
            v = num(r.get("qb%s_adj" % s))
            if r.get("game_id") and v is not None: qb[(gid(r["game_id"]), code(r["team" + s]))] = v / 25
    with concurrent.futures.ProcessPoolExecutor() as ex: done = list(ex.map(season, [(y, G[y], a.cache, {k: v for k, v in qb.items() if k[0].startswith(str(y))}) for y in range(Y0, LAST + 1)]))
    R = [r for _, rs, _ in done for r in rs]; tests = list(range(T0, Y1 + 1)); now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    print("run %s | results through %s | seed %d | %d draws | fitted from %d, scored %d-%d, final look %d\n\nmatching, by season" % (now, upto, SEED, DRAWS, Y0, T0, Y1, LAST)); keys = list(dict.fromkeys(k for _, _, n in done for k in n))
    for k in keys: print("  %-44s %s" % (k, " ".join("%6d" % n[k] for _, _, n in done)))
    lv = [sum(r[s]["level"].get(g, 0) for g in GR) for r in R if r["stage"] == "near" for s in "ha"]; print("  starters missing per team: mean %.2f, standard deviation %.2f" % (statistics.mean(lv), statistics.pstdev(lv)))
    def pick(st, b, keep=lambda r: True): return [r for r in R if r["stage"] == st and b in r["base"] and keep(r)]
    def show(name, o): print("  %-28s %+.5f  [%+.5f, %+.5f]  [%+.5f, %+.5f]  %d/%d  %+.5f  %+.3f [%+.3f, %+.3f]  %s" % (name, o["gain"], *o["ci95"], *o["ciAll"], o["better"], o["of"], o["brier"], o["mae"], *o["maeCi95"], "PASS" if o["passes"] else "no"))
    jobs = [(st, b, c, y) for y in ("walk", "final") for st, b in STAGES for c in CANDS]; res = collections.defaultdict(dict)
    def run(j): st, b, c, y = j; rs = pick(st, b); return trial(rs, b, [feats(r, c) for r in rs], tests if y == "walk" else [LAST], draws=DRAWS if y == "walk" else 2000)
    global RUN; RUN = run
    import multiprocessing as mp
    with mp.get_context("fork").Pool() as pool: outs = pool.map(call, jobs, chunksize=1)
    for (st, b, c, y), o in zip(jobs, outs): res[y]["%s | %s | %s, %s" % (st, b, *c)] = o
    for y, title in (("walk", "%d-%d" % (T0, Y1)), ("final", "%d, final look (decides nothing)" % LAST)):
        print("\n==== %s ====\n  measure                      log-loss gain  95%% interval        interval for 8 tries  seasons  Brier gain  margin-error gain, points" % title)
        for st, b in STAGES:
            o = res[y]["%s | %s | %s, %s" % (st, b, *CANDS[0])]; print("%s games, %s: %d forecasts, log loss %.4f, Brier %.4f, margin error %.2f" % (st, b, o["n"], *o["base"]))
            for c in CANDS: show("%s, %s" % c, res[y]["%s | %s | %s, %s" % (st, b, *c)])
    print("\nweights fitted on %d-%d (points of margin per starter missing at home)" % (Y0, LAST - 1))
    for st, b in STAGES:
        for c in CANDS: print("  %-26s %-26s %s" % (st + ", " + b, "%s, %s" % c, res["final"]["%s | %s | %s, %s" % (st, b, *c)]["pointWeights"]))
    hdr = lambda t: print("\n" + t); extra = {}
    hdr("without the last week (rested starters)")
    for st, b in STAGES:
        rs = pick(st, b, lambda r: not r["final"]); o = trial(rs, b, [feats(r, ("total", "change")) for r in rs], tests, draws=2000); show(st + ", " + b, o); extra["no last week | %s | %s" % (st, b)] = o
    hdr("control: values shuffled between teams within each week, 20 times (must not pass)"); rng = random.Random(SEED)
    for st, b in (("near", "results"), ("near", "closing line"), ("later", "blend")):
        rs = pick(st, b); wk = collections.defaultdict(list); gains = []; passed = 0
        for r in rs: wk[(r["y"], r["w"])].append(r)
        for _ in range(20 if st == "near" else 5):
            sw = {}
            for k, v in wk.items():
                pool = [x for r in v for x in (r["h"], r["a"])]; rng.shuffle(pool)
                for i, r in enumerate(v): sw[id(r)] = pool[2 * i:2 * i + 2]
            o = trial(rs, b, [feats(r, ("total", "change"), *sw[id(r)]) for r in rs], tests, draws=800); gains.append(o["gain"]); passed += o["passes"]
        extra["shuffled | %s | %s" % (st, b)] = dict(mean=round(statistics.mean(gains), 5), best=round(max(gains), 5), passed=passed, of=len(gains)); print("  %-24s mean gain %+.5f, best %+.5f, passed %d of %d" % (st + ", " + b, statistics.mean(gains), max(gains), passed, len(gains)))
    hdr("control: planted effect, real margins moved by this many points per starter missing (level), against the closing line")
    rs = pick("near", "closing line"); X = [feats(r, ("total", "level")) for r in rs]
    for pts in (.5, 1, 2, 3):
        o = trial(rs, "closing line", X, tests, m=[r["m"] - pts * x[0] for r, x in zip(rs, X)], draws=2000); show("%.1f points" % pts, o); extra["planted %.1f" % pts] = o
    acc = [c for c in CANDS if res["walk"]["near | results | %s, %s" % c]["passes"] and (res["walk"]["near | closing line | %s, %s" % c]["passes"] or res["walk"]["later | blend | %s, %s" % c]["passes"])]
    print("\nACCEPTED:", ", ".join("%s, %s" % c for c in acc) or "none of %d" % len(CANDS))
    if a.json: json.dump(dict(run=now, resultsThrough=upto, seed=SEED, draws=DRAWS, fittedFrom=Y0, scored=[T0, Y1], finalLook=LAST, accepted=[list(c) for c in acc], matching={y: dict(n) for y, _, n in done}, results=res["walk"], final=res["final"], checks=extra, inputs=hashes), open(a.json, "w"), separators=(",", ":"))
RUN = None
def call(j): return RUN(j)
if __name__ == "__main__": main()
