#!/usr/bin/env python3
"""How good is the page's in-game win chance (liveProbFor in src/template.html)? Needs numpy.

Usage: python3 scripts/backtest_live.py <folder with play_by_play_YYYY.csv.gz, 2016 to 2026>

At ten moments of each game it compares the formula used until Jan. 1, 2027 (OLD), the corrected one with its constants chosen on
earlier seasons only, with and without who has the ball, and nflverse's own in-game chance (vegas_home_wp, which also knows down,
distance, field position and timeouts). Lower log loss is better. Results: docs/BACKTESTING.md, DEC-069.

  chance = 1 / (1 + 10^(-25/400 * (margin + spread*f + B*ball) / sqrt(f + C*(1-f)*(1-exp(-seconds/T)))))
  f: share of the game left; ball: 1 the home team has it, -1 the away team, 0 not known. At kickoff it is the pregame chance; C
  keeps room for one more score late in the game, and T closes that room in the last seconds.

nflverse's model was rebuilt on recent seasons, so its figures may be a little flattering.
"""
import csv, gzip, itertools, math, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
MARKS = (3300, 2700, 1800, 900, 600, 300, 120, 60, 30, 10); FIRST, TEST, LAST = 2016, 2019, 2026

def num(x):
    try: v = float(x); return v if math.isfinite(v) else None
    except (TypeError, ValueError): return None
def season(a):
    d, y = a; out, seen = [], set()
    for r in csv.DictReader(gzip.open(f"{d}/play_by_play_{y}.csv.gz", "rt", newline="")):
        if r["season_type"] != "REG" or r["qtr"] not in ("1", "2", "3", "4") or not r["posteam"] or not r["down"]: continue
        t, sp, v, m, ps, ds = (num(r[k]) for k in ("game_seconds_remaining", "spread_line", "vegas_home_wp", "result", "posteam_score", "defteam_score"))
        if None in (t, sp, v, m, ps, ds) or m == 0 or t <= 0: continue
        home = r["posteam"] == r["home_team"]
        for k in MARKS:      # the first play from scrimmage at or after each moment, with the score before it
            if t <= k and t > k * .5 and (r["game_id"], k) not in seen: seen.add((r["game_id"], k)); out.append((y, k, t, float(m > 0), (ps - ds) * (1 if home else -1), sp, 1 if home else -1, v))
    return out
clip = lambda p: np.clip(p, .001, .999)
def old(t, mg, sp): f = t / 3600; return clip(1 / (1 + 10 ** (-25 * (mg + sp * f) / np.sqrt(f) / 400)))
def new(t, mg, sp, ball, C, T, B): f = t / 3600; return clip(1 / (1 + 10 ** (-25 * (mg + sp * f + B * ball) / np.sqrt(f + C * (1 - f) * (1 - np.exp(-t / T))) / 400)))
def loss(p, w): return -(w * np.log(p) + (1 - w) * np.log(1 - p))

def main():
    with ProcessPoolExecutor(5) as ex: A = np.array([x for o in ex.map(season, [(sys.argv[1], y) for y in range(FIRST, LAST + 1)]) for x in o])
    y, k, t, w, mg, sp, ball, v = A.T; grid = list(itertools.product((.06, .1, .14, .17, .2, .24, .28, .32, .4), (20, 40, 60, 90, 120, 180, 240), (0, .5, 1, 1.5, 2, 2.5, 3)))
    F = np.array([loss(new(t, mg, sp, ball, *c), w) for c in grid]); L = dict(old=loss(old(t, mg, sp), w), noball=np.zeros(len(A)), ball=np.zeros(len(A)), nflverse=loss(clip(v), w))
    for s in range(TEST, LAST + 1):
        m = F[:, y < s].mean(1)
        for n, ok in (("noball", [i for i, c in enumerate(grid) if c[2] == 0]), ("ball", range(len(grid)))): b = min(ok, key=lambda i: m[i]); L[n][y == s] = F[b][y == s]; print(s, n, "chosen on earlier seasons (C, T, B):", grid[b])
    te = y >= TEST; print("%8s %6s %8s %8s %8s %8s" % ("seconds", "games", *L))
    for c in (*MARKS, None): q = te & ((k == c) if c else True); print("%8s %6d %8.4f %8.4f %8.4f %8.4f" % (c or "all", q.sum(), *(x[q].mean() for x in L.values())))
    print("better than the old formula, by season:", {int(s): round(float((L["old"] - L["ball"])[y == s].mean()), 4) for s in range(TEST, LAST + 1)})
    allm = F.mean(1); b = grid[int(allm.argmin())]; nb = min((c for c in grid if c[2] == 0), key=lambda c: allm[grid.index(c)]); print("chosen on all seasons: with ball", b, "| same C and T, ball unknown %.4f against its own best %s %.4f" % (allm[grid.index((b[0], b[1], 0))], nb, allm[grid.index(nb)]))
    po, pn = old(t, mg, sp), new(t, mg, sp, ball, *b); print("two minutes left: the leader's chance, old / new / how often the leader won")
    for a in (1, 2, 3, 4, 7, 8, 10, 14): q = (k == 120) & (abs(mg) == a); lead = lambda p: np.where(mg[q] > 0, p[q], 1 - p[q]).mean(); print("  by %2d (%4d games) %.3f %.3f %.3f" % (a, q.sum(), lead(po), lead(pn), lead(w)))
if __name__ == "__main__": main()
