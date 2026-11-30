import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProgram } from "../js/csv.js";
import { e1rm, exerciseHistory, summarizeSets, weeklyStats, streak, logKey, liftSummaries } from "../js/stats.js";

const { program } = parseProgram(readFileSync(new URL("../examples/hybrid-plan.csv", import.meta.url), "utf8"));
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
const t = txt => txt.split(",").map(x => ({ text: x, min: parseInt(x), max: x.includes("-") ? +x.split("-")[1] : parseInt(x), amrap: x.endsWith("+") }));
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
