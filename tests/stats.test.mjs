import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProgram } from "../js/csv.js";
import { e1rm, exerciseHistory, summarizeSets, weeklyStats, streak, logKey, liftSummaries } from "../js/stats.js";

const { program } = parseProgram(readFileSync(new URL("./fixtures/sample-program.csv", import.meta.url), "utf8"));
program.id = "p1";
const set = (kg, reps, at = "2026-11-16T18:00:00Z") => ({ kg, reps, done: true, at });

test("e1RM: Epley with RIR from RPE", () => {
  assert.equal(e1rm(100, 1), 100);
  assert.ok(Math.abs(e1rm(100, 5) - 116.667) < 0.01);
  assert.ok(Math.abs(e1rm(100, 5, 8) - 123.333) < 0.01); // RIR 2 -> 7 reps
  assert.equal(e1rm(0, 5), null); assert.equal(e1rm(100, 15), null);
});

test("history, summary and weekly stats", () => {
  const A = program.sessions[0].id;
  const state = { programs: [program], logs: {
    [logKey("p1", 1, A)]: { sets: { "bench press": [set(55, 8), set(55, 8), set(55, 8), set(55, 11)] } },
    [logKey("p1", 2, A)]: { sets: { "bench press": [set(57.5, 8, "2026-11-23T18:00:00Z")] } },
  } };
  const h = exerciseHistory(state, "bench press");
  assert.equal(h.length, 2);
  assert.equal(h[0].week, 2);
  assert.equal(summarizeSets(h[1].sets), "8,8,8,11 @ 55 kg");
  assert.equal(summarizeSets([{ kg: 55, reps: 8 }, { kg: 57.5, reps: 8 }]), "8@55 · 8@57.5");
  const w1 = weeklyStats(state, program)[0];
  assert.equal(w1.sets, 4);
  assert.equal(w1.tonnage, 55 * 35);
  const bench = liftSummaries(state)[0];
  assert.equal(bench.points.length, 2);
  assert.ok(Number.isFinite(bench.current) && bench.current > 57.5); // regression: was NaN
});

test("streak counts weeks with all required sessions; optional Gym D not needed", () => {
  const logs = {};
  for (const w of [1, 2]) for (const s of program.sessions) if (!s.optional) logs[logKey("p1", w, s.id)] = { finishedAt: "2026-11-20T10:00:00Z", sets: {} };
  const state = { programs: [program], logs };
  assert.equal(streak(state, program, new Date(2026, 11, 2)), 2); // week 3, in progress
  delete logs[logKey("p1", 1, program.sessions[0].id)];
  assert.equal(streak(state, program, new Date(2026, 11, 2)), 1);
});

import { suggestProgression, defaultStep } from "../js/stats.js";
import { buildSession } from "../js/program.js";
const t = txt => txt.split(",").map(x => ({ text: x, min: parseInt(x), max: x.includes("-") ? +x.split("-")[1] : parseInt(x), amrap: x.endsWith("+"), unit: "reps" }));
const entry = (sets, targets, extra = {}) => ({ sets, targets: t(targets), per: "", rpeMax: 8, deload: false, step: null, ...extra });
const S = (kg, reps, rpe) => ({ kg, reps, rpe });

test("progression: AMRAP set on target -> more weight next time", () => {
  const p = suggestProgression(entry([S(57.5, 8), S(57.5, 8), S(57.5, 8), S(57.5, 8)], "8,8,8,8+"));
  assert.deepEqual([p.up, p.kg, p.step], [true, 60, 2.5]);
  const miss = suggestProgression(entry([S(57.5, 8), S(57.5, 8), S(57.5, 8), S(57.5, 7)], "8,8,8,8+"));
  assert.deepEqual([miss.up, miss.kg], [false, 57.5]);
  assert.match(miss.reason, /8\+ on the AMRAP set/);
});

test("progression: rep range needs the top of the range on every set", () => {
  assert.equal(suggestProgression(entry([S(20, 12), S(20, 12), S(20, 11)], "8-12,8-12,8-12"), { per: "hand" }).up, false);
  const p = suggestProgression(entry([S(20, 12), S(20, 12), S(20, 12)], "8-12,8-12,8-12"), { per: "hand" });
  assert.deepEqual([p.up, p.kg], [true, 22]); // dumbbell >= 10 kg: +2
  assert.equal(suggestProgression(entry([S(6, 15), S(6, 15), S(6, 15)], "12-15,12-15,12-15"), { per: "hand" }).kg, 7); // light DB: +1
});

test("progression holds: missing sets, RPE too high, easier weeks, Step 0, bodyweight", () => {
  assert.equal(suggestProgression(entry([S(60, 8), S(60, 8)], "8,8,8")).up, false);
  assert.equal(suggestProgression(entry([S(60, 8), S(60, 8, 9.5)], "8,8")).up, false);
  assert.equal(suggestProgression(entry([S(60, 8)], "8"), { deloadNow: true }).up, false);
  assert.equal(suggestProgression(entry([S(60, 8)], "8", { deload: true })).up, false);
  assert.equal(suggestProgression(entry([S(60, 8)], "8"), { step: 0 }).up, false);
  assert.equal(suggestProgression(entry([S("", 10)], "8")), null);
  assert.equal(suggestProgression(entry([S(60, 8)], "8"), { step: 1.25 }).kg, 61.25);
  assert.equal(defaultStep(100, ""), 2.5);
});

test("progression end-to-end on the example plan: bench week 2 all hit -> week 3 suggests +2.5", () => {
  const A = program.sessions[0].id;
  const state = { programs: [program], logs: { [logKey("p1", 2, A)]: { sets: { "bench press": [set(57.5, 8), set(57.5, 8), set(57.5, 8), set(57.5, 10)] } } } };
  const last = exerciseHistory(state, "bench press")[0];
  const ex = buildSession(program, A, 3).exercises.find(e => e.key === "bench press");
  assert.equal(suggestProgression(last, { step: ex.step, per: ex.per }).kg, 60);
  // week 7 is an easier week: hold
  assert.equal(suggestProgression(last, { deloadNow: buildSession(program, A, 7).deload }).up, false);
  // Bulgarian split squat uses Step 2 from the CSV
  const B = program.sessions[1];
  assert.equal(buildSession(program, B.id, 2).exercises.find(e => e.exercise === "Bulgarian split squat").step, 2);
});

import { suggestReps } from "../js/stats.js";

test("reps: all sets must match before +1 (dips 6,4,3 -> 6,6,6; then 6,6,6 -> 7,7,7)", () => {
  const dips = suggestReps(entry([S("", 6), S("", 4), S("", 3)], "6-10,6-10,6-10"), t("6-10,6-10,6-10"));
  assert.deepEqual([dips.reps, dips.up, dips.reason], [[6, 6, 6], false, "Same reps until every set hits 6"]);
  const even = suggestReps(entry([S("", 6), S("", 6), S("", 6)], "6-10,6-10,6-10"), t("6-10,6-10,6-10"));
  assert.deepEqual([even.reps, even.up, even.reason], [[7, 7, 7], true, ""]);
  // uneven above the bottom: everyone matches the best set
  assert.deepEqual(suggestReps(entry([S(60, 9), S(60, 8), S(60, 8)], "8-10,8-10,8-10"), t("8-10,8-10,8-10")).reps, [9, 9, 9]);
  // all below the bottom: the bottom
  assert.deepEqual(suggestReps(entry([S(60, 6), S(60, 5)], "8-10,8-10"), t("8-10,8-10")).reps, [8, 8]);
  // at the top: stays at the top (the weight rule takes over)
  assert.deepEqual(suggestReps(entry([S(60, 10), S(60, 10)], "8-10,8-10"), t("8-10,8-10")).reps, [10, 10]);
});

test("reps: a missing set means no +1 (chin-ups 5,5,4 over 4 sets -> 5,5,5,5)", () => {
  const r = suggestReps(entry([S("", 5), S("", 5), S("", 4)], "3-5,3-5,3-5"), t("3-5,3-5,3-5,3-5"));
  assert.deepEqual([r.reps, r.up], [[5, 5, 5, 5], false]);
  const short = suggestReps(entry([S("", 4), S("", 4)], "3-5,3-5,3-5"), t("3-5,3-5,3-5"));
  assert.deepEqual([short.reps, short.up, short.reason], [[4, 4, 4], false, "Same reps until every set hits 4"]);
});

test("reps: back to the bottom when the weight goes up; holds in easier weeks and above-target RPE", () => {
  const last = entry([S(60, 10), S(60, 10), S(60, 10)], "8-10,8-10,8-10");
  const w = suggestProgression(last);
  assert.equal(w.up, true);
  assert.deepEqual(suggestReps(last, t("8-10,8-10,8-10"), { weightUp: w.up }).reps, [8, 8, 8]);
  const mid = entry([S(60, 8), S(60, 8)], "8-10,8-10");
  assert.equal(suggestReps(mid, t("8-10,8-10"), { deloadNow: true }).up, false);
  assert.equal(suggestReps(entry([S(60, 8), S(60, 8, 9.5)], "8-10,8-10"), t("8-10,8-10")).up, false);
});

test("reps: not for fixed reps, AMRAP, seconds; phase change clamps to the new range", () => {
  assert.equal(suggestReps(entry([S(60, 8)], "8,8+"), t("8,8+")), null);
  assert.equal(suggestReps(entry([S("", 25)], "20-30"), [{ text: "20-30", min: 20, max: 30, amrap: false, unit: "s" }]), null);
  assert.deepEqual(suggestReps(entry([S(20, 10), S(20, 10)], "8-12,8-12"), t("6-8,6-8")).reps, [8, 8]);
  // bodyweight range (dips) progresses reps too, once the sets match
  assert.deepEqual(suggestReps(entry([S("", 7), S("", 7)], "6-10,6-10"), t("6-10,6-10")).reps, [8, 8]);
});

test("example plan: Copenhagen superset with the single-leg calf raise; new rest times", () => {
  const B = program.sessions[1];
  const ex = w => buildSession(program, B.id, w).exercises;
  const pair = w => ex(w).filter(e => e.group === "B").map(e => [e.label, e.exercise, e.sets[0].text, e.notes]);
  assert.deepEqual(pair(2), [["B1", "Single-leg calf raise, straight knee", "10-15", ""], ["B2", "Copenhagen plank", "20-30", "Short lever: knee on the bench"]]);
  assert.equal(pair(9)[1][2], "30-40");
  const A = program.sessions[0].id;
  const rest = (w, n) => buildSession(program, A, w).exercises.find(e => e.exercise === n).rest;
  assert.deepEqual([rest(2, "Bench press"), rest(9, "Bench press"), rest(2, "Pull-ups")], [120, 150, 90]);
});

import { sessionDuration, fmtDuration } from "../js/stats.js";

test("negatives: parsed from the Neg column and shown as +Nn in summaries", () => {
  const A = program.sessions[0].id;
  const pu = buildSession(program, A, 4).exercises.find(e => e.exercise === "Pull-ups");
  assert.deepEqual([pu.sets.length, pu.sets[0].text, pu.neg.min], [6, "2-3", 2]);
  assert.equal(buildSession(program, A, 9).exercises.find(e => e.exercise === "Pull-ups").neg.min, 1);
  assert.equal(summarizeSets([{ kg: "", reps: 3, neg: 2 }, { kg: "", reps: 2, neg: 2 }]), "3+2n,2+2n");
});

test("session duration: first set -> Finish; ignores a Finish tapped days later", () => {
  const at = m => new Date(Date.UTC(2026, 11, 1, 15, m)).toISOString();
  const log = { sets: { a: [{ done: true, at: at(0) }, { done: true, at: at(25) }, { done: true, at: at(50) }] }, finishedAt: at(55) };
  assert.equal(sessionDuration(log).minutes, 55);
  const late = { ...log, finishedAt: "2026-12-03T09:00:00Z" };
  assert.equal(sessionDuration(late).minutes, 50);
  const live = { sets: { a: [{ done: true, at: at(0) }] } };
  const d = sessionDuration(live, Date.parse(at(20)));
  assert.deepEqual([d.minutes, d.running], [20, true]);
  assert.equal(sessionDuration({ sets: {} }), null);
  assert.deepEqual([fmtDuration(55), fmtDuration(95)], ["55 min", "1 h 35 min"]);
});

test("plan: Gym C calf hold + hanging leg raise superset, cable crunch alone; renamed Gym A exercises", () => {
  const C = program.sessions.find(s => s.name.startsWith("Gym C")).id;
  const ex = buildSession(program, C, 4).exercises;
  const by = n => ex.find(e => e.exercise.startsWith(n));
  assert.deepEqual([by("Bent-knee").label, by("Hanging").label, by("Cable crunch").label], ["B1", "B2", ""]);
  const A = buildSession(program, program.sessions[0].id, 4).exercises.map(e => e.exercise);
  assert.ok(A.includes("Hammer curl") && A.includes("Cable triceps pushdown, straight bar"));
  assert.ok(!A.includes("Dumbbell curl") && !A.includes("Overhead triceps extension, cable rope"));
});

test("session duration: catch-up ticks the next day don't count as gym time", () => {
  const t = (d, h, m) => new Date(Date.UTC(2026, 10, d, h, m)).toISOString();
  const log = { sets: { a: [{ done: true, at: t(26, 15, 55) }, { done: true, at: t(26, 16, 50) }, { done: true, at: t(26, 16, 30) }],
    b: [{ done: true, at: t(27, 9, 29) }] }, finishedAt: t(27, 9, 29) };
  assert.equal(Math.round(sessionDuration(log).minutes), 55);
});

import { backupDue } from "../js/stats.js";

test("backup reminder: only with unsaved logs; 14 days after a backup, 7 days after the first log if never", () => {
  const D = 864e5, now = Date.parse("2026-12-20T12:00:00Z");
  const logAt = daysAgo => ({ sets: { x: [{ done: true, at: new Date(now - daysAgo * D).toISOString() }] } });
  assert.equal(backupDue({ logs: {} }, now), null);                                   // nothing logged
  assert.equal(backupDue({ logs: { a: logAt(3) } }, now), null);                       // never, first log 3 days old
  assert.deepEqual(backupDue({ logs: { a: logAt(8) } }, now), { never: true, days: null });
  const backedUp = d => new Date(now - d * D).toISOString();
  assert.equal(backupDue({ lastBackupAt: backedUp(10), logs: { a: logAt(1) } }, now), null);   // backup 10 days old
  assert.deepEqual(backupDue({ lastBackupAt: backedUp(20), logs: { a: logAt(1) } }, now), { never: false, days: 20 });
  assert.equal(backupDue({ lastBackupAt: backedUp(20), logs: { a: logAt(25) } }, now), null);  // nothing new since
  assert.equal(backupDue({ lastBackupAt: backedUp(20), backupSnoozeUntil: new Date(now + D).toISOString(), logs: { a: logAt(1) } }, now), null);
});
