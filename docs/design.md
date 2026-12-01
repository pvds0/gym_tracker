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
| **Settings** | Upload a CSV (validated, with row/column errors), load the example plan, set the start date, switch or delete programs, back up and restore, sound and vibration toggles, version number. |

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

**Reps go up by one**, per set, within a rep range: last reps + 1, capped at the top. A set below the bottom of the range resets to the bottom. When the weight goes up, all sets restart at the bottom. This applies to reps only, not to seconds, metres, fixed reps or AMRAP sets.

**Holds:**
- *Weight* stays the same after a missed target (the card says which one), when a logged RPE was above the target RPE, in an easier week, and in the session right after an easier week.
- *Reps* stay the same when a logged RPE was above the target RPE and in an easier week.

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
  programs: [ { id, name, start, phases, deload, firstWeek, lastWeek, sessions: [ { id, name, day, optional, rows: [...] } ] } ],
  activeId,
  logs: { "<programId>|<week>|<sessionId>": { finishedAt?, sets: { "<exercise key>": [ { kg, reps, neg?, rpe?, done, at } ] } } },
  settings: { sound, vibrate },
  timer: { endsAt, total, label } | null }
```

- **Exercise key:** the lowercased exercise name. History follows the name, so renaming an exercise starts a fresh history.
- **Updating a program:** uploading a CSV with the same program name replaces the program and keeps its id, so the logs stay attached.
- **Backup:** the same object, downloaded as a file. Restoring it replaces everything on the device.

## Architecture

- **Stack:** static HTML, CSS and ES modules, with no framework, no build step and no runtime dependencies. Charts are hand-drawn SVG and the CSV parser is hand-written.
- **Pure logic, testable in Node:** `csv.js` (format), `program.js` (weeks and sessions), `stats.js` (history, progression, stats).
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
