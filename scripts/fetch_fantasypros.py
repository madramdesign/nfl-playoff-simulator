#!/usr/bin/env python3
"""Fetch FantasyPros quarterback projections and keep only what the page uses: each team's top-projected quarterback.

Needs the environment variable FANTASYPROS_API_KEY. Never put the key in a file in this repository.
Terms (FantasyPros API & Data Terms of Use, Oct. 27, 2020): personal, non-commercial use only; no historical player
statistics or player image URLs; key kept confidential; one call a second and 100 a day (500 on the owner's plan);
cache rather than poll; published work based on the data must conspicuously say it uses data obtained from FantasyPros.
This repository is public, so FantasyPros's raw answer is never written into it: the script makes one call and writes
data/fantasypros/qb_top.json, each team's top-projected quarterback with his projected points, credited to FantasyPros.
The build compares that name with the team's last starter (a flag for the reasoning panel, not a model input).

A second call (the injuries endpoint, with practice-report players included) writes data/fantasypros/qb_status.json:
for quarterbacks only, the game status, injury, each day's practice line and FantasyPros's own chance that he plays,
credited. It is shown beside this project's starter estimate as a second opinion and is not a model input. If that
call fails, the projections file is still written and the old status file is left alone (the build drops it when stale).

Usage: FANTASYPROS_API_KEY=... python3 scripts/fetch_fantasypros.py [--season 2026]
       python3 scripts/fetch_fantasypros.py --from-file answer.json [--out DIR]   (derive from a saved answer, no call)
       ... --raw DIR   (also keep the raw answer for inspection, in a folder outside this repository)
       ... --injuries-from-file injuries.json   (with --from-file: derive the status file from a saved answer too)
"""
import argparse, datetime, json, os, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://api.fantasypros.com/public/v2/json/nfl"
CREDIT = "Quarterback projections are based on data obtained from FantasyPros"
STATUS_CREDIT = "Quarterback status and chance of playing are based on data obtained from FantasyPros"
PRACTICE = {"--": None, "DNP": "DNP", "Limit": "Limited", "Full": "Full"}
# FantasyPros team ids that differ from nflverse's
FP_TEAM = {"JAC": "JAX", "LAR": "LA", "WSH": "WAS", "GBP": "GB", "KCC": "KC", "NEP": "NE", "NOS": "NO", "SFO": "SF", "TBB": "TB", "LVR": "LV"}

MAX_BYTES = 20_000_000
def save(path, doc, **how):
    """The file whole or not at all (DEC-058)."""
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w") as f: json.dump(doc, f, **how); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, path)

def get(path, key, **params):
    url = f"{BASE}/{path}" + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"x-api-key": key, "accept": "application/json", "user-agent": "nfl-playoff-simulator"})
    with urllib.request.urlopen(req, timeout=60) as res:
        raw = res.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES: sys.exit("the API's answer is larger than 20 MB; nothing was saved")
        if getattr(res, "length", None): sys.exit("the API's answer was cut off; nothing was saved")
        return json.loads(raw.decode())

def top_qbs(data):
    """Pure: each team's top-projected quarterback in a FantasyPros projections answer, {nflverse team: {name, points}}.
    Raises ValueError, naming the answer's keys only, when it has no list of players."""
    players = data.get("players") if isinstance(data, dict) else None
    if not isinstance(players, list):
        raise ValueError("no players list in the answer (keys: " + (", ".join(sorted(data)) if isinstance(data, dict) else type(data).__name__) + ")")
    best = {}
    for p in players:
        if not isinstance(p, dict): continue
        team, name = FP_TEAM.get(p.get("team_id"), p.get("team_id")), p.get("name")
        try: pts = float((p.get("stats") or {}).get("points"))
        except (TypeError, ValueError): continue
        # "FA": FantasyPros's code for free agents, who have no team to flag
        if not isinstance(team, str) or not team or team == "FA" or not isinstance(name, str) or not name.strip() or pts != pts: continue
        if team not in best or pts > best[team]["points"]: best[team] = {"name": name.strip()[:60], "points": round(pts, 1)}
    return best

def derive(data, fetched, season):
    """Pure: the file this repository keeps, from one projections answer."""
    try: week = int(data.get("week") or 0) if isinstance(data, dict) else 0
    except (TypeError, ValueError): week = 0
    return {"fetched": fetched, "source": "FantasyPros API", "credit": CREDIT, "season": season, "week": week, "teams": top_qbs(data)}

def qb_status(injuries, projections):
    """Pure: quarterbacks in a FantasyPros injuries answer, {nflverse team: [{name, status, injury, practice, playChance, updated}]}.
    A quarterback is a row whose position is QB or, where the row names no position, one whose player id is in the
    projections answer (which was asked for quarterbacks only); the team comes from the row or from that answer.
    Rows that cannot be placed are counted, not guessed. Raises ValueError when the answer has no injuries list."""
    rows = injuries.get("injuries") if isinstance(injuries, dict) else None
    if not isinstance(rows, list):
        raise ValueError("no injuries list in the answer (keys: " + (", ".join(sorted(injuries)) if isinstance(injuries, dict) else type(injuries).__name__) + ")")
    known = {}
    for p in (projections.get("players") if isinstance(projections, dict) else None) or []:
        if isinstance(p, dict) and p.get("team_id"):
            for k in (p.get("player_id"), p.get("fpid"), p.get("id")):
                if k is not None: known[str(k)] = p["team_id"]
    out, unplaced = {}, 0
    for r in rows:
        if not isinstance(r, dict) or not isinstance(r.get("name"), str) or not r["name"].strip(): continue
        pid, pos = str(r.get("player_id")), r.get("position_id")
        if pos not in (None, "", "QB") or (pos in (None, "") and pid not in known): continue
        team = r.get("team_id") or known.get(pid)
        team = FP_TEAM.get(team, team)
        if not isinstance(team, str) or not team or team == "FA": unplaced += 1; continue
        try: chance = float(r.get("probability_of_playing")); chance = round(chance, 2) if 0 <= chance <= 1 else None
        except (TypeError, ValueError): chance = None
        practice = [PRACTICE.get(r.get(k)) for k in ("practice_1", "practice_2", "practice_3")]
        status = r.get("status") if isinstance(r.get("status"), str) and r["status"].strip() else None
        injury = next((str(r.get(k)).strip()[:40] for k in ("practice_report_injury_type", "injury_type") if isinstance(r.get(k), str) and r.get(k).strip()), None)
        if status is None and chance is None and not any(practice): continue          # nothing to say about him
        updated = r.get("probability_updated") if isinstance(r.get("probability_updated"), str) else None
        out.setdefault(team, []).append({"name": r["name"].strip()[:60], "status": status[:20] if status else None, "injury": injury, "practice": practice, "playChance": chance, "updated": updated[:19] if updated else None})
    for t in out: out[t].sort(key=lambda x: x["name"])
    return out, unplaced

def derive_status(injuries, projections, fetched, season, week):
    teams, unplaced = qb_status(injuries, projections)
    return {"fetched": fetched, "source": "FantasyPros API", "credit": STATUS_CREDIT, "season": season, "week": week, "unplaced": unplaced, "teams": teams}

def inside_repo(path):
    root, p = os.path.realpath(ROOT), os.path.realpath(path)
    return p == root or p.startswith(root + os.sep)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, default=2026)
    ap.add_argument("--from-file", help="derive from a saved answer instead of calling the API")
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "fantasypros"), help="where qb_top.json is written")
    ap.add_argument("--raw", help="also keep the raw answer here (must be outside this repository)")
    ap.add_argument("--injuries-from-file", help="with --from-file: a saved injuries answer to derive qb_status.json from")
    a = ap.parse_args()
    if a.raw and inside_repo(a.raw): sys.exit("--raw must be a folder outside this repository: FantasyPros's raw data is not published")
    fetched = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    key, inj = None, None
    if a.from_file:
        data = json.load(open(a.from_file))
        if a.injuries_from_file: inj = json.load(open(a.injuries_from_file))
    else:
        key = os.environ.get("FANTASYPROS_API_KEY")
        if not key: sys.exit("FANTASYPROS_API_KEY is not set")
        try: data = get(f"{a.season}/projections", key, position="QB", scoring="STD")
        except urllib.error.HTTPError as err: sys.exit(f"the API answered {err.code} {err.reason}")
        except Exception as err: sys.exit(f"no answer from the API: {err}")
    if a.raw:
        os.makedirs(a.raw, exist_ok=True)
        save(os.path.join(a.raw, "qb_projections.json"), {"fetched": fetched, "data": data})
    try: out = derive(data, fetched, a.season)
    except ValueError as err: sys.exit(f"the answer was not in the expected form: {err}")
    # the answer's shape, never its contents, so a first run's log shows whether the field names were right
    print("answer keys:", ", ".join(sorted(data)) if isinstance(data, dict) else type(data).__name__,
          "| players:", len(data.get("players") or []) if isinstance(data, dict) else 0, "| week:", out["week"], "| teams with a quarterback:", len(out["teams"]))
    if not out["teams"]: sys.exit("no team's quarterback could be read from the answer; nothing written")
    os.makedirs(a.out, exist_ok=True)
    save(os.path.join(a.out, "qb_top.json"), out, indent=1, sort_keys=True)
    print(f"saved qb_top.json: {len(out['teams'])} teams, week {out['week']}")
    # second call: quarterback status. Optional: a failure here is reported and leaves the projections file in place.
    if key:
        time.sleep(1.2)                    # the terms allow one call a second
        try: inj = get("injuries", key, include_probabilities="true", year=a.season, **({"week": out["week"]} if out["week"] > 0 else {}))
        except urllib.error.HTTPError as err: print(f"::warning::injuries: the API answered {err.code} {err.reason}; quarterback status not updated")
        except Exception as err: print(f"::warning::injuries: no answer from the API ({type(err).__name__}); quarterback status not updated")
    if inj is None: return
    if a.raw: save(os.path.join(a.raw, "injuries.json"), {"fetched": fetched, "data": inj})
    try: st = derive_status(inj, data, fetched, a.season, out["week"])
    except ValueError as err: print(f"::warning::injuries: the answer was not in the expected form: {err}"); return
    rows = inj.get("injuries") or []
    print("injuries answer keys:", ", ".join(sorted(inj)), "| rows:", len(rows), "| fields of a row:", ", ".join(sorted(rows[0])) if rows and isinstance(rows[0], dict) else "none",
          "| quarterbacks kept:", sum(len(v) for v in st["teams"].values()), "| unplaced:", st["unplaced"])
    if not st["teams"]: print("::warning::injuries: no quarterback could be read from the answer; quarterback status not updated"); return
    save(os.path.join(a.out, "qb_status.json"), st, indent=1, sort_keys=True)
    print(f"saved qb_status.json: {sum(len(v) for v in st['teams'].values())} quarterbacks on {len(st['teams'])} teams")

if __name__ == "__main__": main()
