"""
log_meal.py - append meal rows to meal_log.csv and show the day's totals.

Used when Auckie logs food by chat (see log-by-chat.md). Run from anywhere;
paths are relative to the repo root (this file's parent's parent).

    python tools/log_meal.py --meal Lunch "chuck roast=210" eggs=300 cheddar=40
    python tools/log_meal.py --date 2026-12-05 --meal Dinner avocado=100 --dry-run
    python tools/log_meal.py --date 2026-12-05            # totals only, no write

A food is named by any words from its food_id or food_name ("eggs", "chuck").
It must match exactly one food in food_library.csv; otherwise the script lists
the candidates and writes nothing. Committing and pushing is the caller's job.
"""
import argparse
import csv
import datetime as dt
import re
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEAL_LOG = ROOT / "meal_log.csv"
LIBRARY = ROOT / "food_library.csv"
GOALS = ROOT / "user_goals.csv"
MEALS = ["Breakfast", "Lunch", "Dinner", "Snack"]
SHOW = [("calories", "kcal"), ("protein", "g protein"), ("total_fat", "g fat"), ("total_carbs", "g carbs")]


def words(text):
    return [w[:-1] if len(w) > 3 and w.endswith("s") else w for w in re.findall(r"[a-z0-9]+", text.lower())]


def load_library():
    with LIBRARY.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def find_food(query, library):
    q = query.strip().lower()
    for food in library:
        if food["food_id"] == q:
            return food
    want = words(q)
    hits = [food for food in library
            if all(any(w in hw for hw in words(food["food_id"] + " " + food["food_name"])) for w in want)]
    if len(hits) == 1:
        return hits[0]
    names = ", ".join(f"{h['food_name']} ({h['food_id']})" for h in hits) or "none"
    raise SystemExit(f"'{query}' matches {len(hits)} foods: {names}. Name it more exactly, "
                     f"or add it to food_library.csv first.")


def nutrients(food, grams):
    per = float(food["grams_per_serving"])
    return {k: float(food[k] or 0) * grams / per for k, _ in SHOW}


def fmt(n):
    return ", ".join(f"{n[k]:.0f} {label}" if k == "calories" else f"{n[k]:.1f} {label}" for k, label in SHOW)


def goals_for(date):
    with GOALS.open(newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["effective_date"] <= date]
    return max(rows, key=lambda r: r["effective_date"]) if rows else None


def parse_item(item):
    if "=" not in item:
        raise SystemExit(f"'{item}' needs the form food=grams")
    name, grams = item.rsplit("=", 1)
    try:
        g = float(grams.lower().rstrip("g").strip())
    except ValueError:
        raise SystemExit(f"'{item}': grams must be a number")
    if not 0 < g <= 5000:
        raise SystemExit(f"'{item}': grams must be between 0 and 5000")
    return name, (int(g) if g == int(g) else g)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("items", nargs="*", help='food=grams, e.g. "chuck roast=210"')
    ap.add_argument("--date", default=dt.date.today().isoformat(), help="YYYY-MM-DD, default today (this machine's date)")
    ap.add_argument("--meal", help="Breakfast, Lunch, Dinner or Snack")
    ap.add_argument("--dry-run", action="store_true", help="show the rows, write nothing")
    a = ap.parse_args()

    dt.date.fromisoformat(a.date)
    library = load_library()
    by_id = {f["food_id"]: f for f in library}
    new_rows = []

    if a.items:
        meal = (a.meal or "").capitalize()
        if meal not in MEALS:
            raise SystemExit(f"--meal must be one of {', '.join(MEALS)}")
        now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        for item in a.items:
            name, grams = parse_item(item)
            food = find_food(name, library)
            new_rows.append([str(uuid.uuid4()), "default", a.date, meal, food["food_id"],
                             food["food_name"], grams, now])
            print(f"{'would log' if a.dry_run else 'logged'}: {a.date} {meal} {food['food_name']} {grams} g"
                  f"  ({fmt(nutrients(food, grams))})")

        if not a.dry_run:
            text = MEAL_LOG.read_text(encoding="utf-8")
            with MEAL_LOG.open("a", newline="", encoding="utf-8") as f:
                if text and not text.endswith("\n"):
                    f.write("\n")
                for r in new_rows:
                    # Same shape the entry page writes: the food name is always quoted.
                    f.write(",".join(str(x) for x in r[:5]) + ',"' + r[5].replace('"', '""') + '",'
                            + f"{r[6]},{r[7]}\n")

    with MEAL_LOG.open(newline="", encoding="utf-8") as f:
        day = [r for r in csv.DictReader(f) if r["log_date"] == a.date]
    if a.dry_run:
        day += [dict(zip(["log_id", "user_id", "log_date", "meal_type", "food_id", "food_name_snapshot",
                          "grams", "created_at"], r)) for r in new_rows]
    total = {k: 0.0 for k, _ in SHOW}
    for r in day:
        food = by_id.get(r["food_id"])
        if food is None:
            print(f"warning: {r['food_id']} is not in food_library.csv; left out of totals", file=sys.stderr)
            continue
        for k, v in nutrients(food, float(r["grams"])).items():
            total[k] += v
    print(f"\n{a.date} so far ({len(day)} items): {fmt(total)}")
    g = goals_for(a.date)
    if g:
        print("goal: " + ", ".join(f"{float(g[k]):.0f} {label}" for k, label in SHOW))


if __name__ == "__main__":
    main()
