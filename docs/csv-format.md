# CSV format

A Gymboard program is a single CSV file: UTF-8, separated by commas or semicolons (Excel exports both). Optional settings lines come first, then a header row, then one row per exercise per range of weeks.

## Settings lines

Lines starting with `#` before the header. All of them are optional.

| Line | Meaning |
|---|---|
| `# program: Hypertrophy · 4 days` | Program name. Uploading a file with a name that's already loaded updates that program and keeps your logs. |
| `# start: 2026-11-16` | The Monday of week 1. Week numbers and dates are counted from it. Without it, Settings asks for a date. |
| `# phase: 2-7 \| Build \| optional note` | Names a range of weeks. The name and note appear on Today and in sessions. |
| `# deload: 7, 12` | Easier weeks: every exercise drops its last set, and weights don't go up. |

## Columns

Columns are matched by header name, so their order doesn't matter. Only **Session** and **Exercise** are required.

| Column | Examples | Meaning |
|---|---|---|
| **Session** | `Gym A: Upper body` | Rows with the same name form one session. End the name with `(optional)` for an optional session: it's offered, but skipping it doesn't break the streak. |
| **Day** | `Mon` | Planned weekday. |
| **Group** | `A` | Adjacent rows with the same letter form a superset (A1, A2). The rest timer starts after the last exercise in the group. |
| **Exercise** | `Bench press` | The name also identifies the exercise's history, so the same name in two sessions shares one history. |
| **Weeks** | `2-7`, `8-12`, `4`, `1,3,5` | Weeks this row applies to. Blank means every week, for a program that repeats. |
| **Sets** | `3` | Number of sets. Not needed when Reps is a list. |
| **Reps** | `8`, `8-12`, `8,8,8,8+`, `30-40s`, `30m` | Reps per set. A comma list sets each set separately. `+` = AMRAP, `s` = seconds, `m` = metres. Blank means work to the RPE. |
| **Kg** | `60`, `55-60`, `BW` | Starting weight. A range pre-fills the low end. Blank means use your last logged weight. |
| **RPE** | `8`, `8-9` | Target effort. |
| **Rest** | `90`, `1:30` | Rest in seconds. Default: 120, or 60 in a superset. |
| **Per** | `hand`, `side`, `leg`, `arm` | Weight per hand, reps per side. |
| **Notes** | `3 s up, 3 s down` | Tempo, cues, swaps. Shown behind a Notes button. |
| **Step** | `2`, `1.25`, `0` | Weight added when every target is hit. Default: +2.5 kg; for dumbbells (Per hand/arm) +1 kg under 10 kg and +2 kg above. `0` = never increase. |
| **Neg** | `1`, `2`, `1-2` | Slow negatives right after each set (e.g. pull-ups). The set shows as 1a (reps) and 1b (negatives). |

## Patterns

**An exercise that changes between phases** gets one row per phase:
```csv
Gym A,Mon,,Bench press,2-7,,"8,8,8,8+",55-60,8,120,,,,
Gym A,Mon,,Bench press,8-12,,"5,5,5,5+",,8,150,,,,
```

**An exercise that only runs in some weeks**, for example box jumps from week 4:
```csv
Gym B,Tue,,"Box jump, step down",4-7,3,5,,,90,,Low box,,
```

**A superset:** adjacent rows with the same Group letter.
```csv
Gym C,Thu,B,Bent-knee calf hold,,3,30-45s,BW,8,45,leg,,,
Gym C,Thu,B,Hanging leg raise,,3,8-12,BW,8,60,,,,
```

**Pull-ups with negatives:**
```csv
Gym A,Mon,,Pull-ups,,6,2-3,BW,8,90,,"Jump up, 3-5 s down",,2
```

## Errors

Uploading a file with mistakes doesn't load anything. Instead you get a list that points to the row and column of each problem, for example *Row 12 · Reps: "8x" isn't a valid reps value*. Smaller issues, such as an unknown column, load anyway and are listed as notes.

## Excel

`templates/gymboard-template.xlsx` holds the same program in a friendlier form. The app converts an uploaded workbook to this CSV format:

- **Exercises:** read from the sheet named **Exercises**, or else the first sheet with a header row containing `Session` and `Exercise`. The columns are the ones above, matched by name. Empty rows are skipped.
- **Program sheet:** an optional sheet named **Program**, with labels in column A and values in column B:
  - `Program name` → `# program:`
  - `Start date` → `# start:`. A real date cell, `2026-11-16` or `16-11-2026` all work.
  - `Easier weeks` → `# deload:`
  - phases in a table under a `Weeks | Name | Note` header row, ending at the first empty row → `# phase:`
- **Pasted CSV:** if you paste a CSV into Excel, rows above the header that start with `#` are read as settings lines.
- **Dates by mistake:** Excel turns `8-12` or `1-7` into a date unless the cell is formatted as Text (the template already is). The app detects such dates in the Weeks, Reps, Kg and RPE columns and names the cell to fix.

