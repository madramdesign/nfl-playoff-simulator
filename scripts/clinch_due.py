#!/usr/bin/env python3
"""Does who has clinched need working out again? Only when the results are not the ones data/clinch.json
and data/scenarios.json were made from.
Usage: python3 scripts/clinch_due.py <games.csv> [saved file ...]   prints season=... and due=true or due=false (rebuild.yml)"""
import csv, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def due(rows, season, saved):
    now = {r["game_id"]: int(r["home_score"]) - int(r["away_score"]) for r in rows if r["season"] == str(season) and r["game_type"] == "REG" and r["home_score"] not in ("", "NA")}
    return bool(now) and not (isinstance(saved, dict) and saved.get("season") == season and saved.get("results") == now)

if __name__ == "__main__":
    season = int(re.search(r'"--season", type=int, default=(\d+)', open(os.path.join(ROOT, "scripts", "build.py")).read()).group(1))
    need = False
    for path in sys.argv[2:] or [os.path.join(ROOT, "data", f) for f in ("clinch.json", "scenarios.json")]:
        try: saved = json.load(open(path))
        except (OSError, ValueError): saved = None
        need = due(csv.DictReader(open(sys.argv[1], newline='')), season, saved) or need
    print(f"season={season}\ndue={str(need).lower()}")
