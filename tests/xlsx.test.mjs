import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readXlsx, workbookToCsv } from "../js/xlsx.js";
import { parseProgram } from "../js/csv.js";

const load = async path => { const b = readFileSync(new URL(path, import.meta.url)); return readXlsx(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const withoutLines = p => JSON.parse(JSON.stringify(p, (k, v) => (k === "line" ? undefined : v)));

test("the xlsx fixture gives exactly the same program as the CSV fixture", async () => {
  const sheets = await load("./fixtures/sample-program.xlsx");
  assert.deepEqual(sheets.map(s => s.name), ["How to use", "Program", "Exercises"]);
  const { csv } = workbookToCsv(sheets);
  const fromXlsx = parseProgram(csv), fromCsv = parseProgram(readFileSync(new URL("./fixtures/sample-program.csv", import.meta.url), "utf8"));
  assert.deepEqual(fromXlsx.errors, []);
  assert.equal(fromXlsx.program.start, "2026-11-16"); // read from a real Excel date cell
  assert.deepEqual(withoutLines(fromXlsx.program), withoutLines(fromCsv.program));
});

test("the Excel template: empty Exercises sheet asks for exercises; its Example sheet loads cleanly", async () => {
  const sheets = await load("../templates/gymboard-template.xlsx");
  const empty = parseProgram(workbookToCsv(sheets).csv);
  assert.match(empty.errors[0].message, /no exercises/);
  const example = parseProgram(workbookToCsv(sheets.filter(s => s.name !== "Exercises")).csv);
  assert.deepEqual(example.errors, []);
  assert.equal(example.program.name, "My program");
  assert.deepEqual(example.program.deload, [4, 8]);
  assert.deepEqual(example.program.phases.map(p => p.name), ["Build", "Easier week", "Heavier", "Easier week"]);
  assert.equal(example.program.sessions.length, 2);
});

test("errors point to the sheet and row", async () => {
  const sheets = [{ name: "Exercises", rows: [["Session", "Exercise", "Sets", "Reps"], ["A", "Squat", "3", "5"], [], ["A", "Bench", "3", "8x"]] }];
  const { csv, where } = workbookToCsv(sheets);
  const { errors } = parseProgram(csv);
  assert.equal(where(errors[0].line), "Exercises sheet, row 4");
});

test("catches cells Excel turned into dates", () => {
  const sheets = [{ name: "Exercises", rows: [["Session", "Exercise", "Sets", "Reps"], ["A", "Squat", "3", "45940"]] }];
  assert.throws(() => workbookToCsv(sheets), /row 2, column Reps: Excel turned this into a date/);
});

test("a CSV pasted into Excel, and day-month-year start dates", () => {
  const pasted = [{ name: "Sheet1", rows: [["# program: Pasted"], ["# deload: 4"], ["Session", "Exercise", "Sets", "Reps"], ["A", "Squat", "3", "5"]] }];
  const p = parseProgram(workbookToCsv(pasted).csv).program;
  assert.deepEqual([p.name, p.deload], ["Pasted", [4]]);
  const dutch = [{ name: "Program", rows: [[], [], ["Program name", "X"], ["Start date", "16-11-2026"]] },
                 { name: "Exercises", rows: [["Session", "Exercise", "Sets", "Reps"], ["A", "Squat", "3", "5"]] }];
  assert.equal(parseProgram(workbookToCsv(dutch).csv).program.start, "2026-11-16");
});

test("not an xlsx file", async () => {
  await assert.rejects(readXlsx(new TextEncoder().encode("Session,Exercise\nA,B\n").buffer), /isn't a valid \.xlsx/);
});
