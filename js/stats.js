// Logs -> history, e1RM, PRs, volume, streak. DOM-free.
import { buildSession, weekOf, weekList, sessionDate, isoDay } from "./program.js";

export const logKey = (programId, week, sessionId) => `${programId}|${week}|${sessionId}`;

/** Epley with reps-in-reserve: e1RM = kg × (1 + (reps + RIR)/30), RIR = 10 − RPE. Only 1-12 rep sets with weight. */
export function e1rm(kg, reps, rpe) {
  kg = Number(kg); reps = Number(reps);
  if (!(kg > 0) || !(reps >= 1) || reps > 12) return null;
  const rir = rpe ? Math.max(0, Math.min(4, 10 - Number(rpe))) : 0;
  if (reps === 1 && !rir) return kg;
  return kg * (1 + (reps + rir) / 30);
}
const mid = r => (r ? (r.min + r.max) / 2 : null);

/** Status of a session log: "done" | "partial" | "todo" */
export function sessionStatus(log, built) {
  if (!log) return "todo";
  if (log.finishedAt) return "done";
  const total = built ? built.exercises.reduce((n, e) => n + e.sets.length, 0) : 0;
  const done = Object.values(log.sets || {}).reduce((n, arr) => n + arr.filter(x => x && x.done).length, 0);
  if (total && done >= total) return "done";
  return done ? "partial" : "todo";
}

/** When a logged session happened: finish time, else last ticked set, else planned date. */
function logDate(log) {
  if (log.finishedAt) return log.finishedAt.slice(0, 10);
  const ts = Object.values(log.sets || {}).flat().filter(x => x && x.done && x.at).map(x => x.at).sort();
  return ts.length ? ts[ts.length - 1].slice(0, 10) : null;
}

/**
 * Every logged entry of an exercise (by key), newest first.
 * [{programId, week, sessionId, sessionName, date, sets:[{kg,reps,rpe}], best, unit, per}]
 */
export function exerciseHistory(state, key) {
  const out = [];
  for (const [k, log] of Object.entries(state.logs)) {
    const arr = log.sets?.[key]; if (!arr) continue;
    const done = arr.filter(x => x && x.done);
    if (!done.length) continue;
    const [programId, week, sessionId] = k.split("|");
    const program = state.programs.find(p => p.id === programId);
    const built = program && buildSession(program, sessionId, +week);
    const ex = built?.exercises.find(e => e.key === key);
    const tRpe = mid(ex?.rpe);
    const unit = ex?.sets[0]?.unit || "reps";
    const sets = done.map(x => ({ kg: x.kg, reps: x.reps, rpe: x.rpe, ...(x.neg !== undefined && x.neg !== "" ? { neg: x.neg } : {}) }));
    const bests = unit === "reps" ? sets.map(x => e1rm(x.kg, x.reps, x.rpe || tRpe)).filter(Boolean) : [];
    out.push({ programId, week: +week, sessionId, sessionName: built?.session.name || sessionId,
      targets: ex?.sets || [], rpeMax: ex?.rpe?.max ?? null, deload: !!built?.deload, step: ex?.step ?? null,
      date: logDate(log) || (program && built ? isoDay(sessionDate(program, +week, built.session) || new Date()) : ""),
      sets, unit, per: ex?.per || "", name: ex?.exercise || key,
      best: bests.length ? Math.max(...bests) : null,
      top: Math.max(0, ...sets.map(x => Number(x.kg) || 0)) });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.week - a.week);
}

/** "8,8,8,11 @ 57.5 kg" or "8@55 · 8@57.5 · …" */
export function summarizeSets(sets, unit = "reps") {
  if (!sets.length) return "";
  const u = unit === "s" ? " s" : unit === "m" ? " m" : "";
  const kgs = sets.map(s => (s.kg === "" || s.kg == null ? null : Number(s.kg)));
  const neg = s => (Number(s.neg) > 0 ? `+${s.neg}n` : "");
  const reps = sets.map(s => (s.reps === "" || s.reps == null ? "–" : s.reps) + neg(s)).join(",") + u;
  if (kgs.every(k => k === null || k === 0)) return reps;
  if (kgs.every(k => k === kgs[0])) return `${reps} @ ${fmtKg(kgs[0])} kg`;
  return sets.map(s => `${s.reps}${neg(s)}${u}@${s.kg === "" || s.kg == null ? "BW" : fmtKg(s.kg)}`).join(" · ");
}
export const fmtKg = k => (Math.round(Number(k) * 10) / 10).toString();

/** All exercise keys that appear in logs, with name. */
function loggedExercises(state) {
  const keys = new Set();
  for (const log of Object.values(state.logs)) for (const [k, arr] of Object.entries(log.sets || {})) if (arr.some(x => x && x.done)) keys.add(k);
  return [...keys];
}

/** PRs + e1RM trend per exercise that has weighted rep sets. */
export function liftSummaries(state) {
  const out = [];
  for (const key of loggedExercises(state)) {
    const h = exerciseHistory(state, key);
    const pts = h.filter(x => x.best).slice().reverse();
    const heaviest = h.reduce((b, x) => (x.top > (b?.top || 0) ? x : b), null);
    const bestE = h.reduce((b, x) => (x.best && x.best > (b?.best || 0) ? x : b), null);
    out.push({ key, name: h[0]?.name || key, points: pts.map(x => ({ date: x.date, week: x.week, value: x.best })),
      current: pts.length ? pts[pts.length - 1].best : null, heaviest, bestE });
  }
  return out.sort((a, b) => (b.points.length - a.points.length) || (b.current || 0) - (a.current || 0));
}

/** Per program week: hard sets, tonnage, sessions done / required. */
export function weeklyStats(state, program) {
  const weeks = weekList(program);
  return weeks.map(week => {
    let sets = 0, tonnage = 0, done = 0, required = 0, optionalDone = 0, minutes = 0;
    for (const s of program.sessions) {
      const built = buildSession(program, s.id, week);
      if (!built.exercises.length) continue;
      const log = state.logs[logKey(program.id, week, s.id)];
      const st = sessionStatus(log, built);
      if (!s.optional) required++;
      if (st === "done") { if (s.optional) optionalDone++; else done++; }
      const dur = log && st === "done" ? sessionDuration(log) : null;
      if (dur) minutes += dur.minutes;
      for (const ex of built.exercises) {
        const arr = log?.sets?.[ex.key] || [];
        for (const x of arr) {
          if (!x || !x.done) continue;
          sets++;
          if (ex.sets[0]?.unit === "reps" && Number(x.kg) > 0 && Number(x.reps) > 0) tonnage += Number(x.kg) * Number(x.reps) * (ex.per === "hand" ? 2 : 1);
        }
      }
    }
    return { week, sets, tonnage: Math.round(tonnage), done, required, optionalDone, minutes: Math.round(minutes), complete: required > 0 && done >= required };
  });
}

/** Consecutive complete weeks ending at the current week (current week counts only once complete). */
export function streak(state, program, today = new Date()) {
  const ws = weeklyStats(state, program);
  const cur = weekOf(program, today);
  let n = 0;
  for (let i = ws.length - 1; i >= 0; i--) {
    const w = ws[i];
    if (w.week > cur) continue;
    if (w.complete) n++;
    else if (w.week === cur) continue;
    else break;
  }
  return n;
}

/** Default weight step: dumbbells (per hand/arm) +1 kg under 10 kg, else +2 kg; everything else +2.5 kg. */
export function defaultStep(kg, per) {
  if (per === "hand" || per === "arm") return kg < 10 ? 1 : 2;
  return 2.5;
}

/**
 * Next weight for an exercise, from its last logged session (a history entry).
 * Goes up only when every target set was reached: top of a rep range, the number itself
 * for fixed reps, and for an AMRAP set (8+) its target (8).
 * Returns { kg, from, up, step, reason } or null when there's no weight to work from.
 *   up = true  -> suggest more weight
 *   up = false -> keep the weight (reason says why)
 */
export function suggestProgression(last, { deloadNow = false, step = null, per = "" } = {}) {
  if (!last || !last.sets.length) return null;
  const weighted = last.sets.filter(s => Number(s.kg) > 0);
  if (!weighted.length) return null; // bodyweight: nothing to add
  const from = Number(weighted[weighted.length - 1].kg);
  const keep = reason => ({ kg: from, from, up: false, step: 0, reason });
  const st = step ?? last.step ?? defaultStep(from, per || last.per);
  if (st === 0) return keep("");
  if (deloadNow) return keep("Easier week: same weight");
  if (last.deload) return keep("");
  const targets = last.targets || [];
  if (!targets.length || targets.some(t => t.max === null)) return keep(""); // no rep target to beat
  if (last.sets.length < targets.length) return keep(`Last time ${last.sets.length}/${targets.length} sets done`);
  const missed = targets.findIndex((t, i) => !(Number(last.sets[i].reps) >= (t.amrap ? t.min : t.max)));
  if (missed >= 0) {
    const t = targets[missed];
    return keep(`Same weight until you hit ${t.amrap ? `${t.min}+ on the AMRAP set` : `${t.max} on every set`}`);
  }
  if (last.rpeMax && last.sets.some(s => Number(s.rpe) > last.rpeMax)) return keep(`Same weight: last time felt harder than RPE ${last.rpeMax}`);
  return { kg: Math.round((from + st) * 100) / 100, from, up: true, step: st, reason: "All targets hit last time" };
}

/**
 * Reps to pre-fill for each set this time (double progression within a rep range).
 * Every set has to reach the same reps before the reps go up:
 * - uneven last time (6,4,3), or a set missing: every set gets the best set's reps (6,6,6);
 * - all sets equal (6,6,6): every set gets one more (7,7,7), up to the top of the range.
 * Below the bottom of the range counts as the bottom. When the weight goes up (weightUp)
 * every set starts again at the bottom. Only for rep ranges in reps (8-10), not fixed reps,
 * AMRAP sets, seconds or metres. No +1 in an easier week or after a logged RPE above target.
 * Returns { reps: [n|null per set], up, reason, last } or null.
 */
export function suggestReps(last, targetsNow, { deloadNow = false, weightUp = false } = {}) {
  if (!last || !last.sets.length || !targetsNow?.length) return null;
  const isRange = t => t.unit === "reps" && t.min !== null && !t.amrap && t.min < t.max;
  const idx = targetsNow.map((t, i) => (isRange(t) ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return null;
  const done = idx.map(i => Number(last.sets[i]?.reps)).filter(r => r > 0);
  const best = done.length ? Math.max(...done) : 0;
  const even = done.length === idx.length && done.every(r => r === best);
  const hold = deloadNow || (last.rpeMax && last.sets.some(s => Number(s.rpe) > last.rpeMax));
  let up = false, level = null;
  const reps = targetsNow.map(t => {
    if (!isRange(t)) return null;
    if (weightUp) return t.min;
    const at = Math.min(Math.max(best, t.min), t.max); // the level to match on every set
    level ??= at;
    if (even && !hold && best >= t.min && best < t.max) { up = true; return best + 1; }
    return at;
  });
  const reason = !weightUp && !even && level ? `Same reps until every set hits ${level}` : "";
  return { reps, up, reason, last: last.sets.map(s => s.reps) };
}

/**
 * Time spent on a session: first ticked set -> Finish.
 * If Finish was tapped much later (more than 15 min after the last set, e.g. the next day),
 * the last ticked set counts as the end instead.
 * Returns { start, end, minutes, running } or null when no set is ticked yet.
 */
export function sessionDuration(log, now = Date.now()) {
  const ts = Object.values(log?.sets || {}).flat().filter(x => x && x.done && x.at).map(x => Date.parse(x.at)).sort((a, b) => a - b);
  if (!ts.length) return null;
  // Sets ticked later as catch-up (a gap of more than 45 min) aren't gym time:
  // split at big gaps and use the block with the most sets.
  const blocks = [[ts[0]]];
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] - ts[i - 1] > 45 * 60e3) blocks.push([]);
    blocks[blocks.length - 1].push(ts[i]);
  }
  const main = blocks.reduce((b, x) => (x.length > b.length || (x.length === b.length && x[x.length - 1] - x[0] > b[b.length - 1] - b[0]) ? x : b));
  const isLast = main === blocks[blocks.length - 1];
  const start = main[0], lastSet = main[main.length - 1];
  let end, running = false;
  if (log.finishedAt) {
    const fin = Date.parse(log.finishedAt);
    end = fin >= lastSet && fin - lastSet <= 15 * 60e3 ? fin : lastSet;
  } else if (isLast && now - lastSet <= 3 * 3600e3) { end = now; running = true; } // still in the gym
  else end = lastSet; // left open: count up to the last set
  return { start, end, minutes: Math.max(0, (end - start) / 60e3), running };
}
export function fmtDuration(min) {
  const m = Math.round(min);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

/**
 * Should Today remind you to download a backup?
 * Yes when something was logged since the last backup and that backup is over 14 days old
 * (never backed up: once the first logged set is over 7 days old), unless snoozed.
 * Returns { never, days } or null.
 */
export function backupDue(state, now = Date.now()) {
  if (state.backupSnoozeUntil && now < Date.parse(state.backupSnoozeUntil)) return null;
  const last = state.lastBackupAt ? Date.parse(state.lastBackupAt) : 0;
  const ticks = Object.values(state.logs || {}).flatMap(l => Object.values(l.sets || {}).flat())
    .filter(x => x && x.done && x.at).map(x => Date.parse(x.at));
  const unsaved = ticks.filter(t => t > last);
  if (!unsaved.length) return null;
  const DAY = 864e5;
  if (!last) return now - Math.min(...ticks) > 7 * DAY ? { never: true, days: null } : null;
  const days = Math.floor((now - last) / DAY);
  return days > 14 ? { never: false, days } : null;
}
