# Gymboard

A mobile-first gym schedule. Upload a training program as a CSV and Gymboard turns it into today's session, with every set ready to tick off. It moves the weights and reps up for you, times your rests, and tracks your progress.

It's built for a phone in the gym: one hand, big buttons, the exercises stacked top to bottom. It works offline and installs on your home screen. There are no accounts and no server; your data stays on your device.

<p align="center">
  <img src="docs/screenshots/today.png" width="250" alt="Today: this week's sessions with today's session ready to start">
  <img src="docs/screenshots/session.png" width="250" alt="Session: set rows with weights pre-filled and the rest timer running">
  <img src="docs/screenshots/progress.png" width="250" alt="Progress: streak, gym time and estimated 1RM per lift">
</p>

## Features

**In the gym**
- **Today:** opens on the session planned for today, or the first one you haven't done yet this week.
- **One screen per session:** exercises in order, supersets grouped (A1, A2), notes one tap away. The screen stays awake.
- **One tap per set:** every set is pre-filled with the weight and reps to do. If you hit them, tap ✓. If you change a number, the sets below follow.
- **Rest timer:** starts when you tick a set (after the last exercise of a superset), with −15 / +15 / Skip, a beep and a vibration.
- **Negatives:** sets like pull-ups can have a second row (1a reps, 1b negatives).
- **Session clock:** runs from your first set to Finish.

**Progression, automatically**
- **Weight:** when every set hits its target (an AMRAP set needs at least its target), next time the weight goes up one step.
- **Reps:** in a rep range (8-10), each set gets one rep more than last time, until the top. Then the weight goes up and the reps reset.
- **When it holds:** the weight stays the same after a missed target, a logged RPE above the plan, or in an easier week. The card says why.
- **Easier weeks:** every exercise drops its last set.

**Progress**
- Estimated 1RM trend per lift, personal records, completed sets per week.
- Time in the gym per week and a week streak (optional sessions don't count against it).
- Full history per exercise.

## Getting started

### Use it on your phone
1. Host the folder as a static site (see [Hosting](#hosting)) and open the URL.
2. Add it to your home screen:
   - **iPhone:** in **Safari**, tap Share → *Add to Home Screen*. Firefox and other browsers on iPhone don't pick up the app icon.
   - **Android:** in Chrome, open the menu → *Install app*.
3. Tap **Try the example plan**, or go to Settings → **Upload CSV** for your own program.

### Run it locally
```bash
npm start          # serves the folder on http://localhost:8080
```
Opening `index.html` directly from disk doesn't work, because browsers block modules on `file://`.

### Hosting
It's a static site with no build step:
- **GitHub Pages:** Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`.
- **Netlify Drop:** drag the folder onto <https://app.netlify.com/drop>.

Offline mode and installing to the home screen need https, which both hosts provide.

## Writing a program

A program is one CSV file: a few optional settings lines, then one row per exercise per range of weeks.

```csv
# program: My program
# start: 2026-01-05
# phase: 1-3 | Base
# deload: 4
Session,Day,Group,Exercise,Weeks,Sets,Reps,Kg,RPE,Rest,Per,Notes,Step,Neg
Push day,Mon,,Bench press,,,"5,5,5,5+",80,8,150,,Last set AMRAP,,
Push day,Mon,A,Incline dumbbell press,,3,8-12,24,8,90,hand,,,
Push day,Mon,A,Lateral raise,,3,12-15,8,9,60,hand,,,
Pull day,Thu,,Pull-ups,,4,3-5,BW,8,90,,,,1
```

- **[CSV format reference](docs/csv-format.md):** every column and setting, with examples.
- **[`templates/program-template.csv`](templates/program-template.csv):** a blank starting point.
- **[`examples/hybrid-plan.csv`](examples/hybrid-plan.csv):** a full 12-week program (Re-entry → Build → Strength).

To change a program, edit the CSV and upload it again. A file with the same `# program:` name updates the loaded program and keeps your logs.

## Your data

- Everything is stored in the browser on your device (localStorage). Nothing is sent anywhere.
- An app added to the home screen keeps its data until you remove the icon or clear Safari's website data.
- **Settings → Download backup** saves a JSON file. **Restore backup** loads it on another device or after a reset. Download one every few weeks.

## Development

No dependencies and no build step: plain HTML, CSS and JavaScript modules.

```bash
npm test           # parser, progression and stats tests (Node ≥ 20)
```

```
index.html, css/app.css      page shell and styles
js/app.js                    router, wake lock, update handling
js/csv.js                    CSV → program (format + validation)
js/program.js                weeks, dates, phases, sessions for a given week
js/stats.js                  history, progression, e1RM, volume, durations
js/store.js                  state in localStorage, backup/restore
js/timer.js, js/charts.js    rest timer, SVG charts
js/views/                    one module per screen
sw.js, manifest.webmanifest  offline support and install metadata
```

**Releasing a change.** Bump `APP_VERSION` in `js/version.js` and `VERSION` in `sw.js` together. Installed apps check for a new version whenever they come to the foreground and reload once it's ready. Settings shows the version that's running. Record each version in [CHANGELOG.md](CHANGELOG.md).

**Further reading.** [docs/design.md](docs/design.md) covers how the app works and why: the screens, the progression rules, session timing and the data model.
