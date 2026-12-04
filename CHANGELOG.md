# Changelog

Each version matches `APP_VERSION` in `js/version.js`; Settings shows the version that's running.

## 10 · 2026-12-04
- **Excel import:** upload a `.xlsx` program. Use the new Excel template, with a Program sheet, an Exercises sheet with dropdowns and tips, and an Example sheet. The workbook is converted to the CSV format on the device. Errors name the sheet and row, and cells Excel turned into dates are detected.
- Settings: "Upload Excel or CSV" and "Download Excel template".

## 9 · 2026-12-04
- **Backup reminder:** a card on Today when your last backup is more than two weeks old and you've logged since (or a week after your first log if you've never made one). One tap downloads the backup; "Later" hides it for 3 days. Settings shows the date of your last backup.
- **Permanent storage:** the app asks the browser to keep its data permanently; Settings shows whether it's granted, with a button to ask again.

## 8 · 2026-12-04
- **Rep progression** now waits until every set matches: after 6,4,3 the next session asks for 6,6,6; only after 6,6,6 does it go to 7,7,7. A missing set also holds the reps. The card says "Same reps until every set hits 6".

## 7 · 2026-12-02
- **17 program templates:** hypertrophy, powerlifting, powerbuilding, athletics and hybrid (3, 4 or 5 days) and push/pull/legs (3 or 6 days). All are 8-week blocks, and you start one from Settings.
- **Schedule:** choose the weekday for each session in Settings, or move one session to another day for a single week from its date in the session header.
- Removed the personal example plan; tests use an anonymised fixture.
- MIT license.

## 6 · 2026-12-01
Cleanup.
- Removed unused code; internal helpers are no longer exported.
- Reorganised the stylesheet; the "Gym time" tile shows "–" in a week without sessions.
- The session clock appears as soon as you tick the first set.
- Rewrote the documentation: README, [CSV format](docs/csv-format.md), [design](docs/design.md) and this changelog. The template now shows every column.

## 5 · 2026-12-01
- **Negatives:** new `Neg` column; sets show as 1a (reps) and 1b (negatives).
- **Session clock** from the first set to Finish. Durations show on sessions, and Progress shows time in the gym per week. Catch-up ticks don't count.
- **Reliable updates:** the app checks for a new version when it comes to the foreground and reloads itself. The version is shown in Settings.
- Example plan: more pull-up and chin-up sets with fewer reps plus negatives; calf hold + hanging leg raise superset (cable crunch on its own); cable triceps pushdown and hammer curl in its upper-body day.

## 4 · 2026-12-01
- **Rep progression:** +1 rep within a range, with reps resetting when the weight goes up.
- **Copy-down:** editing a set's kg or reps fills in the unticked sets below.
- Example plan: Copenhagen plank superset on the legs day; shorter rests (2:30 → 2:00, 2:00 → 1:30, 3:00 → 2:30).

## 3 · 2026-11-30
- Home-screen icon fix: constant page title, PNG icons, sized apple-touch-icon.

## 2 · 2026-11-30
- **Weight progression:** hit every target (AMRAP included) and the weight goes up one step next time. New `Step` column.

## 1 · 2026-11-18
First release.
- CSV programs with phases, easier weeks, supersets, AMRAP sets, timed and distance sets, optional sessions.
- Today, Session, Program, Exercise, Progress and Settings screens.
- Set logging with pre-fill, rest timer, wake lock, e1RM, PRs, weekly volume, streak.
- Offline PWA; backup and restore.
