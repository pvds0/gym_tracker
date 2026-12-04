# Design

How Gymboard works and why. For the program file format, see [csv-format.md](csv-format.md).

## Purpose

Gymboard is a personal training log for one lifter. Its main use is on a phone in the gym, between sets, often one-handed; a laptop is for loading programs and looking at progress. It follows the Boostcamp model: a program, then today's session, then the exercises in order, logging each set as you go. The difference is that the program comes from a CSV you control.

**Goals**
1. From opening the app to today's session in at most one tap.
2. Logging a set takes one tap when you hit the target.
3. What you did last time is always next to today's target.
4. It works offline, and your data stays on your device.

**Non-goals:** accounts, sync and sharing (JSON backup and restore covers moving devices); cardio and running; an exercise library with videos.

## Screens

| Screen | What it does |
|---|---|
| **Today** | Current week and phase, today's session (the one planned for today, or else the first open one), and the week's sessions with their status and duration. Before the start date it previews week 1; after the last week it says the program is finished. |
| **Session** | Exercises stacked vertically; supersets drawn as one block with A1/A2 labels. Each card shows the target, last time, a progression notice, notes, and one row per set (kg, reps, optional RPE, ✓). A progress bar and live clock sit at the top; the screen stays awake. |
| **Program** | All weeks with phase, dates and session status; the current week is open. Any session can be opened to log ahead or catch up. |
| **Exercise** | Every logged session of one exercise, its best e1RM, heaviest weight, and an e1RM chart. |
| **Progress** | Streak, this week's sessions, total sessions, gym time; e1RM per lift with sparklines; completed sets per week; time in the gym per week; personal records. |
| **Settings** | Start from a template, upload a CSV (validated, with row/column errors), set the start date and the weekly schedule, switch or delete programs, back up and restore, sound and vibration toggles, version number. |

## Templates and schedule

- **Templates:** 17 CSVs in `templates/`, listed in `templates/index.json` (type, days, summary) and shown in Settings by type.
  - Each is an 8-week block: weeks 1-3 volume, week 4 easier, weeks 5-7 heavier, week 8 easier.
  - They have no weights and no start date: week 1 starts on the Monday of the week you load the template, and you pick your weights in week 1.
  - Hybrid templates hold gym days only.
- **Weekly schedule** (Settings → Schedule): the weekday per session, which overrides the CSV's Day. "No fixed day" is allowed.
- **One-week move** (the date in the session header): moves that session within its own week only.
- **Which day wins:** for a given week, a one-week move, then the weekly schedule, then the CSV. All dates in the app (Today's pick, week lists, the Program view) come from this one rule.
- **Kept on update:** uploading a CSV with the same program name keeps the schedule and the moves.

## Logging rules

- **Pre-fill:** each set starts with the suggested weight and reps (see Progression). You tap ✓ to accept, or type over the numbers first.
- **Copy-down:** editing kg, reps or negatives on a set copies the value to that exercise's unticked sets below it.
- **Negatives:** an exercise with `Neg` shows each set as 1a (reps) and 1b (negatives). One ✓ logs both.
- **Rest timer:** starts on ✓ using that exercise's rest. In a superset it starts only after the last exercise of the group; otherwise a toast names the next exercise. The timer survives a reload, and at zero it beeps and vibrates.
- **Easier weeks** (`# deload`): every exercise drops its last set (for `8,8,8,8+` that's the AMRAP set).

## Progression

Each exercise is evaluated against **its last logged session**, using the targets that applied to that session. That matters at phase changes, such as going from 8s to 5s in week 8.

**Weight goes up one step** when every set reached its target:
- a rep range needs the top (12 for 8-12);
- fixed reps need the number;
- an AMRAP set (8+) needs at least its target.

**Reps go up by one** within a rep range, but only once every set matches:
- If last time was uneven (6,4,3) or a set was missing, every set is pre-filled with the best set's reps (6,6,6). The card says "Same reps until every set hits 6".
- If all sets matched (6,6,6), every set gets one more (7,7,7), capped at the top of the range.
- Reps below the bottom of the range count as the bottom.
- When the weight goes up, all sets restart at the bottom.
- This applies to reps only, not to seconds, metres, fixed reps or AMRAP sets.

**Holds:**
- *Weight* stays the same after a missed target (the card says which one), when a logged RPE was above the target RPE, in an easier week, and in the session right after an easier week.
- *Reps* stay the same when a logged RPE was above the target RPE, in an easier week, and until every set matches.

**Step size:** the `Step` column. If blank: +2.5 kg; for dumbbells (Per hand or arm) +1 kg under 10 kg and +2 kg above. `Step 0` disables it.

Suggestions are only pre-fills. Whatever you type is what gets logged.

## Stats

- **e1RM** = kg × (1 + (reps + RIR) / 30), with RIR = 10 − RPE, from the logged RPE, else the target RPE. Only sets of 1–12 reps with a weight count.
- **Tonnage** = kg × reps, doubled for Per hand.
- **Streak:** consecutive weeks in which every non-optional session was done. The current week counts once it's complete.
- **Session duration:** from the first ticked set to Finish. If Finish was tapped more than 15 minutes after the last set, the last set counts as the end. Ticks after a gap of more than 45 minutes count as catch-up, not gym time: the ticks are split into blocks at such gaps, and the block with the most sets is the session.

## Data

All state is one JSON object in `localStorage` (`gymboard.v1`):

```
{ version: 1,
  programs: [ { id, name, start, phases, deload, firstWeek, lastWeek, sessions: [ { id, name, day, optional, rows: [...] } ],
                days?: { "<sessionId>": weekday | null },          // weekly schedule
                moves?: { "<week>|<sessionId>": weekday } } ],      // one-week moves
  activeId,
  logs: { "<programId>|<week>|<sessionId>": { finishedAt?, sets: { "<exercise key>": [ { kg, reps, neg?, rpe?, done, at } ] } } },
  settings: { sound, vibrate },
  timer: { endsAt, total, label } | null }
```

- **Exercise key:** the lowercased exercise name. History follows the name, so renaming an exercise starts a fresh history.
- **Updating a program:** uploading a CSV with the same program name replaces the program and keeps its id, so the logs stay attached.
- **Backup:** the same object, downloaded as a file. Restoring it replaces everything on the device.
- **Backup tracking:** `lastBackupAt` is set when a backup is downloaded, or, after a restore, to the time the backup was made. `backupSnoozeUntil` is set by "Later".
- **Backup reminder:** Today shows it when something was logged after the last backup and that backup is more than 14 days old. If you've never made a backup, it shows once your first logged set is more than 7 days old.
- **Permanent storage:** `navigator.storage.persist()` is requested at startup once a program exists, and again when a program is loaded. Without it, browsers may clear site data under storage pressure. Settings shows the status and can ask again.

## Architecture

- **Stack:** static HTML, CSS and ES modules, with no framework, no build step and no runtime dependencies. Charts are hand-drawn SVG and the CSV parser is hand-written.
- **Pure logic, testable in Node:** `csv.js` (format), `xlsx.js` (workbook → CSV: a small zip reader using the built-in `DecompressionStream`, plus regex-based XML cell extraction), `program.js` (weeks and sessions), `stats.js` (history, progression, stats).
- **Views:** the views in `js/views/` render straight to the DOM through a small `h()` helper, and the hash router in `app.js` re-renders on every navigation.
- **PWA:** `manifest.webmanifest`, plus `sw.js`, which precaches the app shell with `cache: "reload"` so it never stores stale files. The app asks for an update check whenever it comes to the foreground and reloads once when the new version takes over (after leaving the field being typed in). `APP_VERSION` (shown in Settings) and the service worker's `VERSION` are bumped together.
- **Phone details:** a constant page title ("Gymboard"), PNG icons and an apple-touch-icon so the home-screen icon is right; large tap targets (≥ 48 px), tabular numbers, light and dark themes from the phone setting.

## Decisions

| Decision | Why |
|---|---|
| Static site, data on the device | No accounts or costs; the phone is the primary device. Backup files cover moving devices. |
| CSV as the program format | Easy to write in a spreadsheet; one file per program. |
| Progression evaluated against the last session's own targets | Phase changes (8s → 5s) shouldn't count as missed targets. |
| Optional sessions via "(optional)" in the name | No extra column needed; reads naturally in the file. |
| Negatives as a column, shown as 1a/1b | Keeps "reps then negatives" one set, as it's trained. |
| Catch-up ticks excluded from gym time | Sets ticked the next day otherwise turned into 28-hour sessions. |
| Templates without weights | Nobody's starting weights are the same; one week of picking weights by feel is enough for the progression to take over. |
| Excel converted to CSV, not a second format | One parser and one set of rules and error messages; errors map back to the sheet and row. |
| Schedule stored next to the program, not in the CSV | The same template works for everyone; your days survive uploading a new version of the CSV. |
