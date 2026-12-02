import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseProgram } from "../js/csv.js";
import { buildSession } from "../js/program.js";

const dir = new URL("../templates/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));

test("index.json lists every template file, and only those", () => {
  const files = readdirSync(dir).filter(f => f.endsWith(".csv") && f !== "blank.csv").sort();
  assert.deepEqual(index.templates.map(t => t.file).sort(), files);
  for (const t of index.templates) assert.ok(index.types[t.type], `type ${t.type} has a description`);
});

for (const t of index.templates) {
  test(`template ${t.file}`, () => {
    const { program, errors, warnings } = parseProgram(readFileSync(new URL(t.file, dir), "utf8"), t.file);
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings.filter(w => w.column !== "#start"), []); // no start date on purpose: it starts when loaded
    assert.equal(program.name, t.name);
    assert.equal(program.sessions.length, t.days);
    assert.deepEqual([program.firstWeek, program.lastWeek], [1, 8]);
    assert.deepEqual(program.deload, [4, 8]);
    const days = program.sessions.map(s => s.day);
    assert.equal(new Set(days).size, t.days, "each session on its own weekday");
    for (const s of program.sessions) for (const week of [1, 4, 5, 8]) {
      const ex = buildSession(program, s.id, week).exercises;
      assert.ok(ex.length >= 4, `${s.name} week ${week} has at least 4 exercises`);
      const keys = ex.map(e => e.key);
      assert.equal(new Set(keys).size, keys.length, `${s.name} week ${week}: no exercise twice`);
      for (const e of ex) if (e.group) assert.ok(e.label, `${s.name}: ${e.exercise} is in a superset of at least 2`);
    }
  });
}
