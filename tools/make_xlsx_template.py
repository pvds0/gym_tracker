"""Build templates/gymboard-template.xlsx (and the xlsx test fixture).

    python3 tools/make_xlsx_template.py            # needs: pip install openpyxl

The app reads these workbooks with js/xlsx.js: a "Program" sheet with labels in column A,
and an "Exercises" sheet with the same columns as the CSV format (docs/csv-format.md).
"""
import csv, datetime, os
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ACCENT, SOFT = "C9420A", "FDEEE6"
BOLD, TITLE = Font(bold=True), Font(bold=True, size=16)
HEAD = PatternFill("solid", fgColor=SOFT)
TEXT = "@"  # Excel "Text" format: stops 8-12 or 1-7 from turning into dates

COLUMNS = [  # name, width, tip
  ("Session", 24, "Required. Rows with the same name form one session. End with (optional) for an optional session."),
  ("Day", 7, "Mon … Sun. The day you do this session (you can change it in the app)."),
  ("Group", 7, "Same letter on adjacent rows = superset (A1, A2). Leave empty otherwise."),
  ("Exercise", 30, "Required. The same name in two sessions shares one history."),
  ("Weeks", 8, "Weeks this row applies to: 1-4, 5-8, 3 or 1,3,5. Empty = every week."),
  ("Sets", 6, "Number of sets. Not needed when Reps lists every set (5,5,5,5+)."),
  ("Reps", 11, "8 · 8-12 · 5,5,5,5+ (+ = as many as possible) · 30s · 40m. Empty = work to the RPE."),
  ("Kg", 8, "Starting weight: 60, 55-60 or BW. Empty = enter it in the app the first time."),
  ("RPE", 6, "Target effort, e.g. 8 or 8-9."),
  ("Rest", 6, "Rest in seconds (90) or m:ss (1:30)."),
  ("Per", 7, "hand, side, leg or arm: weight per hand, reps per side."),
  ("Notes", 34, "Tempo, cues, swaps. Shown behind a Notes button."),
  ("Step", 6, "Kg added when you hit every target. Empty = 2.5 (dumbbells 1-2). 0 = never."),
  ("Neg", 6, "Slow negatives after each set, e.g. 2 (pull-ups)."),
]

def header(ws, row=1):
  for i, (name, width, tip) in enumerate(COLUMNS, 1):
    c = ws.cell(row, i, name); c.font = BOLD; c.fill = HEAD
    c.comment = Comment(tip, "Gymboard", width=260, height=90)
    ws.column_dimensions[c.column_letter].width = width
  ws.freeze_panes = ws.cell(row + 1, 1)

def text_format(ws, first, last, cols):
  for r in range(first, last + 1):
    for c in range(1, cols + 1):
      ws.cell(r, c).number_format = TEXT

def exercises_sheet(wb, title, rows, blank_rows=300):
  ws = wb.create_sheet(title); header(ws)
  text_format(ws, 2, max(blank_rows, len(rows) + 1), len(COLUMNS))
  for r, row in enumerate(rows, 2):
    for c, v in enumerate(row, 1): ws.cell(r, c, v if v != "" else None)
  day = DataValidation(type="list", formula1='"Mon,Tue,Wed,Thu,Fri,Sat,Sun"', allow_blank=True)
  per = DataValidation(type="list", formula1='"hand,side,leg,arm"', allow_blank=True)
  for dv, col in ((day, "B"), (per, "K")):
    ws.add_data_validation(dv); dv.add(f"{col}2:{col}{blank_rows}")
  return ws

def program_sheet(wb, name, start, deload, phases):
  ws = wb.create_sheet("Program")
  ws.column_dimensions["A"].width, ws.column_dimensions["B"].width, ws.column_dimensions["C"].width = 22, 26, 50
  ws["A1"] = "Program"; ws["A1"].font = TITLE
  rows = [("Program name", name, "Shown in the app. Uploading a file with the same name later updates it and keeps your logs."),
          ("Start date", start, "Monday of week 1. Leave empty to start this week."),
          ("Easier weeks", deload, "Weeks with one set less on every exercise, e.g. 4, 8. Leave empty for none.")]
  for r, (a, b, note) in enumerate(rows, 3):
    ws.cell(r, 1, a).font = BOLD; ws.cell(r, 2, b); ws.cell(r, 3, note).font = Font(italic=True, color="6B7280")
  ws["B4"].number_format = "yyyy-mm-dd"; ws["B5"].number_format = TEXT
  ws["A8"] = "Phases"; ws["A8"].font = Font(bold=True, size=13)
  ws["C8"] = "Optional. Names a range of weeks; the name and note show in the app."; ws["C8"].font = Font(italic=True, color="6B7280")
  for c, v in enumerate(("Weeks", "Name", "Note"), 1):
    cell = ws.cell(9, c, v); cell.font = BOLD; cell.fill = HEAD
  text_format(ws, 10, 30, 3)
  for r, (w, n, note) in enumerate(phases, 10):
    ws.cell(r, 1, w); ws.cell(r, 2, n); ws.cell(r, 3, note or None)
  return ws

def how_to(wb):
  ws = wb.active; ws.title = "How to use"; ws.column_dimensions["A"].width = 100
  lines = [("Gymboard program template", TITLE), ("", None),
    ("1. Program sheet: give the program a name, and optionally a start date, easier weeks and phases.", None),
    ("2. Exercises sheet: one row per exercise. If an exercise changes between phases, give it one row per range of weeks.", None),
    ("   Hover over a column title for what goes in it. The Example sheet shows a filled-in program.", None),
    ("3. Save as .xlsx and upload it in Gymboard: Settings → Your own program → Upload.", None), ("", None),
    ("Tips", BOLD),
    ("• Keep the cells formatted as Text, otherwise Excel turns 8-12 or 1-7 into a date. The template already does this.", None),
    ("• Reps: 8 · 8-12 (a range) · 5,5,5,5+ (one value per set; + means as many as possible) · 30s (seconds) · 40m (metres).", None),
    ("• Supersets: give adjacent rows the same letter in Group.", None),
    ("• Leave Kg empty if you don't know yet: enter your weights in week 1 and the app adds weight and reps from there.", None),
    ("• Upload a mistake? The app lists the sheet, row and column to fix.", None),
    ("• Full reference: docs/csv-format.md in the Gymboard repository.", None)]
  for r, (t, f) in enumerate(lines, 1):
    c = ws.cell(r, 1, t); c.alignment = Alignment(wrap_text=True)
    if f: c.font = f

def read_csv(path):
  meta, rows = {}, []
  lines = [l for l in open(path, encoding="utf-8").read().splitlines() if l.strip()]
  data = [l for l in lines if not l.startswith("#")]
  for l in lines:
    if l.startswith("#") and ":" in l:
      k, v = l[1:].split(":", 1); meta.setdefault(k.strip().lower(), []).append(v.strip())
  table = list(csv.reader(data))
  idx = {h: i for i, h in enumerate(table[0])}
  rows = [[r[idx[name]] if name in idx and idx[name] < len(r) else "" for name, *_ in COLUMNS] for r in table[1:]]
  return meta, rows

def phases_of(meta):
  out = []
  for p in meta.get("phase", []):
    parts = [x.strip() for x in p.split("|")]
    out.append((parts[0], parts[1], " | ".join(parts[2:])))
  return out

# ---------------------------------------------------------------- template
wb = Workbook(); how_to(wb)
program_sheet(wb, "My program", None, "4, 8",
  [("1-3", "Build", "Pick weights that feel like RPE 7 in week 1"), ("4", "Easier week", ""), ("5-7", "Heavier", ""), ("8", "Easier week", "")])
exercises_sheet(wb, "Exercises", [])
_, example = read_csv(os.path.join(ROOT, "templates", "blank.csv"))
exercises_sheet(wb, "Example", example, blank_rows=len(example) + 1)
wb.save(os.path.join(ROOT, "templates", "gymboard-template.xlsx"))

# ---------------------------------------------------------------- test fixture (same program as sample-program.csv)
meta, rows = read_csv(os.path.join(ROOT, "tests", "fixtures", "sample-program.csv"))
wb = Workbook(); how_to(wb)
start = datetime.date.fromisoformat(meta["start"][0])           # a real date cell: tests serial-date reading
program_sheet(wb, meta["program"][0], start, meta["deload"][0], phases_of(meta))
ws = exercises_sheet(wb, "Exercises", rows)
ws.cell(2, 6).value = int(rows[0][5]) if rows[0][5] else None     # a numeric Sets cell, as Excel would store it
wb.save(os.path.join(ROOT, "tests", "fixtures", "sample-program.xlsx"))
print("wrote templates/gymboard-template.xlsx and tests/fixtures/sample-program.xlsx")
