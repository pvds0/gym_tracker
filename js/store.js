// App state in localStorage. Every mutation saves immediately.
import { mondayOf } from "./program.js";
import { logKey } from "./stats.js";

const KEY = "gymboard.v1";
const fresh = () => ({ version: 1, programs: [], activeId: null, logs: {}, settings: { sound: true, vibrate: true }, timer: null });

let state = load();

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.version === 1) return { ...fresh(), ...s }; } catch {}
  return fresh();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch (e) { console.error(e); window.dispatchEvent(new CustomEvent("gb:toast", { detail: "Couldn't save: storage is full or blocked." })); return false; }
}
export const getState = () => state;

export const activeProgram = () => state.programs.find(p => p.id === state.activeId) || null;

export function addProgram(program, { replaceId } = {}) {
  if (!program.start) program.start = mondayOf(new Date());
  if (replaceId) {
    const old = state.programs.find(p => p.id === replaceId);
    program.id = replaceId;
    // keep the user's schedule when the CSV is updated
    if (old?.days) program.days = old.days;
    if (old?.moves) program.moves = old.moves;
    state.programs = state.programs.map(p => (p.id === replaceId ? program : p));
  } else {
    program.id = "p" + Date.now().toString(36);
    state.programs.push(program);
  }
  program.importedAt = new Date().toISOString();
  state.activeId = program.id;
  save();
  return program;
}
export function setActive(id) { state.activeId = id; save(); }
export function deleteProgram(id) {
  state.programs = state.programs.filter(p => p.id !== id);
  for (const k of Object.keys(state.logs)) if (k.startsWith(id + "|")) delete state.logs[k];
  if (state.activeId === id) state.activeId = state.programs[0]?.id || null;
  save();
}
export function setStart(id, iso) { const p = state.programs.find(x => x.id === id); if (p) { p.start = iso; save(); } }
/** Weekly schedule: session sid on weekday `day` (0-6), null = no fixed day, undefined = back to the CSV's Day. */
export function setSessionDay(pid, sid, day) {
  const p = state.programs.find(x => x.id === pid); if (!p) return;
  p.days ||= {};
  if (day === undefined) delete p.days[sid]; else p.days[sid] = day;
  save();
}
/** Move one session in one week to weekday `day`; undefined = back to its usual day. */
export function moveSession(pid, week, sid, day) {
  const p = state.programs.find(x => x.id === pid); if (!p) return;
  p.moves ||= {};
  if (day === undefined) delete p.moves[`${week}|${sid}`]; else p.moves[`${week}|${sid}`] = day;
  save();
}
export function setSetting(k, v) { state.settings[k] = v; save(); }

export function getLog(pid, week, sid) { return state.logs[logKey(pid, week, sid)] || null; }
function ensureLog(pid, week, sid) {
  const k = logKey(pid, week, sid);
  return (state.logs[k] ||= { sets: {} });
}
/** Update one set with a partial {kg, reps, neg, rpe, done}; ticking a set stamps its time. */
export function updateSet(pid, week, sid, key, i, patch) {
  const log = ensureLog(pid, week, sid);
  const arr = (log.sets[key] ||= []);
  arr[i] = { ...(arr[i] || {}), ...patch };
  if (patch.done) arr[i].at = new Date().toISOString();
  save();
  return arr[i];
}
export function finishSession(pid, week, sid, finished = true) {
  const log = ensureLog(pid, week, sid);
  if (finished) log.finishedAt = new Date().toISOString(); else delete log.finishedAt;
  save();
}
export function resetSession(pid, week, sid) { delete state.logs[logKey(pid, week, sid)]; save(); }

export function setTimer(t) { state.timer = t; save(); }

/** Backup file contents; marks now as the last backup. */
export function exportJSON() {
  state.lastBackupAt = new Date().toISOString();
  delete state.backupSnoozeUntil;
  save();
  return JSON.stringify({ ...state, timer: null, exportedAt: state.lastBackupAt }, null, 1);
}
export function snoozeBackup(days) { state.backupSnoozeUntil = new Date(Date.now() + days * 864e5).toISOString(); save(); }
export function importJSON(text) {
  const s = JSON.parse(text);
  if (!s || s.version !== 1 || !Array.isArray(s.programs) || typeof s.logs !== "object") throw new Error("This isn't a Gymboard backup file.");
  // a restored backup counts as backed up at the moment it was made
  state = { ...fresh(), ...s, timer: null, lastBackupAt: s.exportedAt || s.lastBackupAt || null };
  delete state.backupSnoozeUntil;
  save();
}
export function resetAll() { state = fresh(); save(); }
