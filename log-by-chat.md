# Logging food by chat

Auckie's main way to log meals (chosen 2026-12-05): he tells Claude what he
ate, Claude writes the rows and pushes. No browser, no token on his side.
The HTML pages still work for anyone holding a token; this file is the
chat path only.

## 1. Get a current copy

- **Desktop:** `C:\Users\Auckie\workspaces\MyFitnessClone\`. Run
  `git pull --ff-only` first: this clone is a mirror that falls behind
  `main` (see `CONTEXT.md`).
- **Cloud session:** attach `auckiefenstermacher19-cmd/MyFitnessClone` with
  `add_repo` (push access) and clone it.

Work on `main`. Logging commits straight to `main`, the same as the entry
page does; Auckie approved this for meal rows.

## 2. Read the message

Pull out each food with its grams, the meal, and the date.

- **Meal:** Breakfast, Lunch, Dinner or Snack. If he didn't say, ask; don't
  guess from the clock.
- **Date:** today unless he names a day. Use his local date
  (America/New_York). Cloud machines run on UTC, so always pass `--date`.
- **Not in grams** ("3 eggs", "4 oz"): convert with the food's
  `grams_per_serving` in `food_library.csv` (one Vital Farms egg = 50 g), and
  say the conversion in the reply.
- **Food not in the library:** the script refuses it. Don't pick the nearest
  food. Ask him for the label (or a source link), add a full row to
  `food_library.csv` (README, "Which files are what"), then log. The
  Sync Food Library workflow updates the entry page's food list.

## 3. Write the rows

From the repo root:

```
python tools/log_meal.py --date 2026-12-05 --meal Lunch "chuck roast=210" eggs=300 cheddar=40
```

A food is named by words from its name or id. If a name matches several
foods, the script lists them and writes nothing; use the exact `food_id`.
`--dry-run` shows the rows without writing. With no foods it prints that
date's totals only ("how am I doing today").

## 4. Commit and push

Commit only `meal_log.csv`:

```
git commit meal_log.csv -m "log: Lunch 2026-12-05 (chuck roast 210g, eggs 300g, cheddar 40g)"
git push origin main
```

If the push is refused because `main` moved, `git pull --rebase` and push
again. Never hand-edit `Meal_Data_Dashboard.csv`: the Generate Dashboard
workflow rebuilds it from the push and tells Health-Tracker.

## 5. Reply

One line per food logged, then the day's totals against the goal, as the
script prints them. Keep it short.

## Fixing a mistake

Remove the wrong rows from `meal_log.csv` by `log_id` (never edit grams in
place; delete and re-log), then commit
`log: remove entry <first 8 of log_id> (<food> <date>)` and push.

## Supplement stack

When Auckie says he took "my stack" (or names these), log one library
serving of each under Snack. Each library row's serving is the label's
recommended daily dose:

| food_id | grams | dose |
|---|---|---|
| life-extension-tmg-500mg | 1.4 | 2 liquid capsules (1000 mg) |
| garden-of-life-vitamin-c | 0.5 | 2 capsules (500 mg) |
| life-extension-acetyl-l-carnitine-arginate | 2.1 | 3 capsules |
| nutricost-boron-10mg | 0.5 | 1 capsule |
| nature-made-zinc-30mg | 0.5 | 1 tablet |
| natures-bounty-magnesium-500mg | 1.2 | 1 tablet |
| nature-made-d3-gummies | 5 | 2 gummies |

Often taken with: on-gold-standard-casein-chocolate-supreme (34 g per scoop;
he usually has 2 scoops = 68 g) and apple-cider-vinegar (15 g = 1 tbsp shot).
