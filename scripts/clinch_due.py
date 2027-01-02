#!/usr/bin/env python3
"""Does who has clinched need working out again? Only when the results are not the ones data/clinch.json was made from.
Usage: python3 scripts/clinch_due.py <games.csv> [clinch.json]   prints season=... and due=true or due=false (rebuild.yml)"""
import csv, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def due(rows, season, saved):
    now = {r["game_id"]: int(r["home_score"]) - int(r["away_score"]) for r in rows if r["season"] == str(season) and r["game_type"] == "REG" and r["home_score"] not in ("", "NA")}
    return bool(now) and not (isinstance(saved, dict) and saved.get("season") == season and saved.get("results") == now)

if __name__ == "__main__":
    season = int(re.search(r'"--season", type=int, default=(\d+)', open(os.path.join(ROOT, "scripts", "build.py")).read()).group(1))
    try: saved = json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "data", "clinch.json")))
    except (OSError, ValueError): saved = None
    print(f"season={season}\ndue={str(due(csv.DictReader(open(sys.argv[1], newline='')), season, saved)).lower()}")
