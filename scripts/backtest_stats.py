#!/usr/bin/env python3
"""Would the season statistics (DEC-065) improve the forecast of games that have no line yet? Needs numpy.

Usage: python3 scripts/backtest_stats.py <games.csv> <folder with team_week_YYYY.csv> <folder with play_by_play_YYYY.csv.gz> <qb_elos.csv> [out.json]

After each week W (5 on) every later game from W+2 is forecast from results and plays through W and lines through W+1, as in evaluate.py.
Walk-forward: a season is scored with weights fitted on earlier seasons only (2006 on; scored 2012 to 2025). The model in use and the model
plus one statistic are fitted the same way, so the comparison is fair. The rule was set before the first run: a statistic passes when it lowers
log loss by 0.001 or more, in two thirds of the seasons or more, with a 95% range (seasons drawn again) that leaves out zero.
The third part keeps the page's own formula as it is and fits one weight only, which is the more sensitive test; it was added after the first run.
Controls: a made-up statistic that knows a little of the result must pass, and pure noise must not.
"""
import collections, concurrent.futures, csv, gzip, json, math, os, sys
os.environ.setdefault("OMP_NUM_THREADS", "1"); os.environ.setdefault("OPENBLAS_NUM_THREADS", "1"); os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
import numpy as np
Y0, T0, Y1 = 2006, 2012, 2025
NEW = {"STL": "LA", "SD": "LAC", "OAK": "LV", "LAR": "LA"}; code = lambda t: NEW.get(t, t)
FUM_PTS, FUM_SHARE, EPA_W, EPA_S, SHRINK = 4.0, 0.441, 0.2, 1.2, 0.8      # the constants in use (evaluate.py)
STATS = {"epa_play": "EPA per play", "sr": "Success rate", "pass_epa": "EPA per dropback", "rush_epa": "EPA per designed run", "pass_sr": "Passing success rate", "early": "EPA per play, first and second down",
         "no_to": "EPA per play without turnovers", "close": "EPA per play while the game is close", "expl": "Explosive play rate", "third": "Third-down rate", "rz": "Red-zone touchdown rate", "sack": "Sack rate", "st": "Special-teams EPA", "cpoe": "Completion rate over expected"}
def num(x):
    try: v = float(x); return v if math.isfinite(v) else None
    except (TypeError, ValueError): return None

def plays(path):
    """One season: {(game, team): {statistic: value in that game on offense}}."""
    s = collections.defaultdict(lambda: [0.0, 0]); drives = {}
    for r in csv.DictReader(gzip.open(path, "rt", newline="")):
        if r["season_type"] != "REG" or not r["posteam"]: continue
        k, e = (r["game_id"], r["posteam"]), num(r["epa"])
        if e is None or abs(e) > 15: continue
        def add(n, v):
            x = s[k + (n,)]; x[0] += v; x[1] += 1
        if r["special"] == "1": add("st", e)
        ps, ru = r["pass"] == "1", r["rush"] == "1"
        if not (ps or ru) or "1" in (r["qb_kneel"], r["qb_spike"], r["two_point_attempt"]): continue
        good, yds, wp = float(e > 0), num(r["yards_gained"]) or 0, num(r["wp"]); lost = r["interception"] == "1" or r["fumble_lost"] == "1"
        add("epa_play", e); add("sr", good); add("pass_epa" if ps else "rush_epa", e)
        if ps: add("pass_sr", good); add("sack", -float(r["sack"] == "1"))
        if r["down"] in ("1", "2"): add("early", e)
        if not lost: add("no_to", e)
        if wp is not None and .1 <= wp <= .9: add("close", e)
        if r["play_type"] != "no_play": add("expl", float(yds >= (20 if ps else 10)))
        if num(r["cpoe"]) is not None: add("cpoe", num(r["cpoe"]))
        if r["third_down_converted"] == "1": add("third", 1.0)
        elif r["third_down_failed"] == "1": add("third", 0.0)
        yl = num(r["yardline_100"])
        if yl is not None and yl <= 20: drives[k + (r["fixed_drive"],)] = float(r["fixed_drive_result"] == "Touchdown")
    for (g, t, _), td in drives.items(): x = s[(g, t, "rz")]; x[0] += td; x[1] += 1
    out = collections.defaultdict(dict)
    for (g, t, n), (a, b) in s.items(): out[(g, t)][n] = a if n == "st" else a / b
    return dict(out)

def ridge(rows, teams, lam):
    """rows: (home, away, [values], neutral, weight) → an array team x value and the home edges; many right sides solved at once."""
    ix = {t: i for i, t in enumerate(teams)}; n = len(teams); X = np.zeros((len(rows), n + 1)); w = np.array([r[4] for r in rows]); V = np.array([r[2] for r in rows], float)
    for i, r in enumerate(rows): X[i, ix[r[0]]] = 1; X[i, ix[r[1]]] = -1; X[i, n] = 0 if r[3] else 1
    A = (X * w[:, None]).T @ X; A[:n, :n] += lam * np.eye(n); A[n, n] += 1e-6
    s = np.linalg.solve(A, (X * w[:, None]).T @ V); return s[:n] - s[:n].mean(0), s[n]

def season(a):
    y, gs, tw, pbp, qb = a; st = plays(os.path.join(pbp, "play_by_play_%d.csv.gz" % y)); S = {}
    for r in csv.DictReader(open(os.path.join(tw, "team_week_%d.csv" % y), newline="")):
        if r["season_type"] == "REG": f = lambda k: num(r[k]) or 0; S[(r["game_id"], code(r["team"]))] = (f("passing_epa") + f("rushing_epa"), f("fumbles_lost_total") - FUM_SHARE * f("fumbles_total"))
    st = {(g, code(t)): v for (g, t), v in st.items()}; gs = [g for g in gs if all((g["id"], t) in S and (g["id"], t) in st for t in (g["h"], g["a"]))]
    teams = sorted({g["h"] for g in gs} | {g["a"] for g in gs}); ix = {t: i for i, t in enumerate(teams)}; names = list(STATS); rows = []
    for g in gs:
        h, v = (g["id"], g["h"]), (g["id"], g["a"])
        g["v"] = [g["m"] - FUM_PTS * (S[v][1] - S[h][1]), S[h][0] - S[v][0]] + [(st[h][n] - st[v][n]) if n in st[h] and n in st[v] else 0.0 for n in names]
    for W in range(5, max(g["w"] for g in gs) - 1):
        played = [g for g in gs if g["w"] <= W]; R, _ = ridge([(g["h"], g["a"], g["v"], g["neutral"], 1.0) for g in played], teams, 4)
        M, hfa = ridge([(g["h"], g["a"], [g["sp"]], g["neutral"], .75 ** (W + 1 - g["w"])) for g in gs if g["w"] <= W + 1 and g["sp"] is not None], teams, .05)
        q = collections.defaultdict(list)
        for g in sorted(played, key=lambda g: g["w"]):
            for t in (g["h"], g["a"]):
                if (g["id"], t) in qb: q[t].append(qb[(g["id"], t)])
        shift = lambda t: q[t][-1] - sum(q[t]) / len(q[t]) if q[t] else 0.0
        for g in gs:
            if g["w"] < W + 2 or g["m"] == 0: continue
            d = R[ix[g["h"]]] - R[ix[g["a"]]]; rows.append([y, W, g["w"], float(g["m"] > 0), 0.0 if g["neutral"] else hfa[0], M[ix[g["h"]], 0] - M[ix[g["a"]], 0], shift(g["h"]) - shift(g["a"])] + list(d) + [g["m"]])
    return y, rows, len(gs)

def fit(X, w, lam=1.0, off=0.0):
    """Logistic regression without an intercept (home field is a column). Columns are scaled, then lightly held toward zero."""
    sd = X.std(0) + 1e-12; Z = X / sd; b = np.zeros(X.shape[1])
    for _ in range(30):
        p = 1 / (1 + np.exp(-Z @ b - off)); g = Z.T @ (p - w) + lam * b; H = (Z * (p * (1 - p))[:, None]).T @ Z + lam * np.eye(len(b)); d = np.linalg.solve(H, g); b -= d
        if np.abs(d).max() < 1e-9: break
    return b / sd
def loss(p, w): p = np.clip(p, 1e-6, 1 - 1e-6); return -(w * np.log(p) + (1 - w) * np.log(1 - p))

def main():
    games, tw, pbp, qbp = sys.argv[1:5]; G = collections.defaultdict(list); qb = {}
    for r in csv.DictReader(open(games, newline="")):
        if r["game_type"] == "REG" and Y0 <= int(r["season"]) <= Y1 and num(r["home_score"]) is not None:
            G[int(r["season"])].append(dict(id=r["game_id"], w=int(r["week"]), a=code(r["away_team"]), h=code(r["home_team"]), m=num(r["home_score"]) - num(r["away_score"]), sp=num(r["spread_line"]), neutral=r["location"] == "Neutral"))
    for r in csv.DictReader(open(qbp, newline="")):
        for s in "12":
            v = num(r.get("qb%s_adj" % s))
            if r.get("game_id") and v is not None: qb[(r["game_id"], code(r["team" + s]))] = v / 25
    with concurrent.futures.ProcessPoolExecutor(5) as ex: done = list(ex.map(season, [(y, G[y], tw, pbp, qb) for y in range(Y0, Y1 + 1)]))
    A = np.array([r for _, rows, _ in done for r in rows]); yr, win, home, mk, qs, mg, ep = A[:, 0], A[:, 3], A[:, 4], A[:, 5], A[:, 6], A[:, 7], A[:, 8]; C = {n: A[:, 9 + i] for i, n in enumerate(STATS)}
    print("games used by season:", {y: n for y, _, n in done}); print("forecasts:", len(A), "| quarterback values:", sum(1 for k in qb if k[0][:4].isdigit() and Y0 <= int(k[0][:4]) <= Y1))
    page = 1 / (1 + 10 ** (-(SHRINK * (.5 * mk + .5 * ((1 - EPA_W) * mg + EPA_W * EPA_S * ep + qs)) + home) * 25 / 400))
    tests = list(range(T0, Y1 + 1)); rng = np.random.default_rng(1)
    def walk(cols):
        X = np.column_stack(cols); p = np.zeros(len(A))
        for t in tests: b = fit(X[yr < t], win[yr < t]); p[yr == t] = 1 / (1 + np.exp(-X[yr == t] @ b))
        return p
    sel = yr >= T0; base_cols = [home, mk, mg, ep, qs]; base = loss(walk(base_cols), win); res = {}
    def row(name, l, against=None):
        by = np.array([l[yr == t].mean() for t in tests]); o = dict(logloss=round(float(l[sel].mean()), 4))
        if against is not None:
            d = np.array([(against - l)[yr == t].sum() for t in tests]); n = np.array([(yr == t).sum() for t in tests]); k = rng.integers(0, len(tests), (20000, len(tests))); b = d[k].sum(1) / n[k].sum(1); lo, hi = np.percentile(b, [2.5, 97.5]); gain = float(d.sum() / n.sum())
            o.update(gain=round(gain, 5), low=round(float(lo), 5), high=round(float(hi), 5), better=int((d > 0).sum()), of=len(tests)); o["passes"] = bool(gain >= .001 and o["better"] >= len(tests) * 2 / 3 and lo > 0)
        res[name] = o; print("%-52s %s" % (name, o)); return o
    print("forecasts scored:", int(sel.sum())); row("The page's own constants", loss(page, win)); row("Model in use, weights refitted", base, loss(page, win))
    row("  the same without its EPA part", loss(walk([home, mk, mg, qs]), win), base)
    print("\nadded to the model in use:")
    for n, label in STATS.items(): row("+ " + label, loss(walk(base_cols + [C[n]]), win), base)
    print("\nin place of its EPA part:")
    for n, label in STATS.items(): row("= " + label, loss(walk([home, mk, mg, qs, C[n]]), win), base)
    print("\nseveral at once:")
    row("+ success rate, EPA per play", loss(walk(base_cols + [C["epa_play"], C["sr"]]), win), base); row("+ all %d" % len(STATS), loss(walk(base_cols + list(C.values())), win), base)
    lg = lambda p: np.log(p / (1 - p)); K = math.log(10) * 25 / 400
    noepa = K * (SHRINK * (.5 * mk + .5 * (mg + qs)) + home); pg = loss(page, win)
    def one(off, c):
        p = np.zeros(len(A))
        for t in tests: b = fit(c[yr < t][:, None], win[yr < t], off=off[yr < t]); p[yr == t] = 1 / (1 + np.exp(-off[yr == t] - c[yr == t] * b[0]))
        return loss(p, win)
    print("\nthe page's formula kept, one weight fitted:"); row("The page's formula without its EPA part", loss(1 / (1 + np.exp(-noepa)), win), pg)
    for n, label in STATS.items(): row("page + " + label, one(lg(page), C[n]), pg)
    for n, label in STATS.items(): row("page, EPA part replaced by " + label, one(noepa, C[n]), pg)
    print("\ncontrols:"); noise = rng.standard_normal(len(A)); row("control: knows a little of the result", one(lg(page), np.tanh(A[:, -1] / 10) * .12 + noise), pg); row("control: noise", one(lg(page), rng.standard_normal(len(A))), pg)
    row("control: the quarterback adjustment, put back", one(K * (SHRINK * (.5 * mk + .5 * ((1 - EPA_W) * mg + EPA_W * EPA_S * ep)) + home), qs), loss(1 / (1 + np.exp(-K * (SHRINK * (.5 * mk + .5 * ((1 - EPA_W) * mg + EPA_W * EPA_S * ep)) + home))), win))
    if len(sys.argv) > 5: json.dump(dict(seasons=[T0, Y1], forecasts=int(sel.sum()), results=res), open(sys.argv[5], "w"), indent=1)
if __name__ == "__main__": main()
