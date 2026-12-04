// .xlsx -> program CSV. Reads the workbook in the browser (no library): an .xlsx is a zip of XML files.
// No DOM APIs either, so it also runs in the Node tests. Template: templates/gymboard-template.xlsx

// ---------------------------------------------------------------- zip

/** Read a zip archive into { path: Uint8Array }. Supports stored and deflated entries. */
async function unzip(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("This file isn't a valid .xlsx workbook.");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error("This .xlsx file is damaged.");
    const method = view.getUint16(p + 10, true), size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true), extraLen = view.getUint16(p + 30, true), commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    files[name] = method === 0 ? data : method === 8 ? await inflate(data) : null;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
async function inflate(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---------------------------------------------------------------- xml

const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1))
    : { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e.toLowerCase()]);
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const texts = xml => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => decode(m[1])).join("");
const colIndex = ref => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/**
 * Read an .xlsx file into [{ name, rows }], where rows[r][c] is the cell's text
 * (r and c 0-based; rows keep their sheet position, so rows[11] is spreadsheet row 12).
 * Numbers come back as their stored value (dates as Excel serial numbers).
 */
export async function readXlsx(buffer) {
  const files = await unzip(buffer);
  const text = path => (files[path] ? new TextDecoder().decode(files[path]) : "");
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw new Error("This file isn't an Excel workbook (.xlsx).");
  const rels = Object.fromEntries([...text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)]
    .map(([tag]) => [attr(tag, "Id"), attr(tag, "Target")]));
  const shared = [...text("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  return [...workbook.matchAll(/<sheet\b[^>]*>/g)].map(([tag]) => {
    const target = rels[attr(tag, "r:id")] || "";
    const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
    const rows = [];
    for (const [, rowAttrs, body] of text(path).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = +attr(rowAttrs, "r") - 1, row = [];
      for (const [, cAttrs, inner = ""] of (body || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const type = attr(cAttrs, "t"), v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        row[colIndex(attr(cAttrs, "r"))] = type === "s" ? shared[+v] ?? "" : type === "inlineStr" ? texts(inner)
          : type === "b" ? (v === "1" ? "TRUE" : "FALSE") : v !== undefined ? decode(v) : "";
      }
      rows[r] = Array.from(row, x => (x ?? "").trim());
    }
    return { name: decode(attr(tag, "name") || ""), rows: Array.from(rows, x => x ?? []) };
  });
}

// ---------------------------------------------------------------- workbook -> CSV

// one CSV line per spreadsheet row, so error line numbers map back to rows: no newlines in cells
const csvCell = s => { s = s.replace(/\s*\n\s*/g, " "); return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const isoFromSerial = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5).toISOString().slice(0, 10);
function isoDate(v) {
  if (/^\d+(\.\d+)?$/.test(v) && +v > 20000) return isoFromSerial(+v);   // Excel date cell
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);                 // day-month-year
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return v;
}

/**
 * Turn a workbook from readXlsx into program CSV text.
 * - Exercises: the sheet named "Exercises", else the first sheet with a header row holding
 *   "Session" and "Exercise" (in the first 20 rows). Rows above that header starting with "#"
 *   are kept as settings lines, so a CSV pasted into Excel works too.
 * - Settings: an optional "Program" sheet with labels in column A: Program name, Start date,
 *   Easier weeks, and a phases table under a "Weeks | Name | Note" header row.
 * Returns { csv, where(line) } where `where` maps a CSV line number to "Exercises sheet, row 12".
 */
export function workbookToCsv(sheets) {
  const findHeader = s => s.rows.slice(0, 20).findIndex(r => r.some(c => /^session$/i.test(c)) && r.some(c => /^exercise$/i.test(c)));
  const ex = sheets.find(s => /^exercises$/i.test(s.name) && findHeader(s) >= 0) || sheets.find(s => findHeader(s) >= 0);
  if (!ex) throw new Error('No sheet with a "Session" and an "Exercise" column. Start from the Gymboard Excel template.');
  const h = findHeader(ex);
  const lines = [], where = [];
  const push = (text, label) => { lines.push(text); where.push(label); };

  // settings from the Program sheet
  const prog = sheets.find(s => /^program$/i.test(s.name));
  if (prog) {
    let inPhases = false;
    prog.rows.forEach((r, i) => {
      const [a = "", b = "", c = ""] = r, label = `Program sheet, row ${i + 1}`;
      if (/^weeks$/i.test(a) && /^name$/i.test(b)) { inPhases = true; return; }
      if (inPhases) {
        if (!a && !b) { inPhases = false; return; }
        if (a && b) push(`# phase: ${a} | ${b}${c ? ` | ${c}` : ""}`, label);
        return;
      }
      if (/^program( name)?$/i.test(a) && b) push(`# program: ${b}`, label);
      else if (/^start( date)?/i.test(a) && b) push(`# start: ${isoDate(b)}`, label);
      else if (/^(easier|deload) weeks?/i.test(a) && b) push(`# deload: ${b}`, label);
    });
  }
  // "#" lines above the header (a CSV pasted into Excel)
  ex.rows.slice(0, h).forEach((r, i) => { if (r[0]?.startsWith("#")) push(r.filter(Boolean).join(","), `${ex.name} sheet, row ${i + 1}`); });

  // header + exercise rows; Excel sometimes turns "8-12" or "1-7" into a date
  const header = ex.rows[h];
  push(header.map(csvCell).join(","), `${ex.name} sheet, row ${h + 1}`);
  const textCols = header.map(c => ["weeks", "reps", "kg", "rpe"].includes(c.toLowerCase()));
  ex.rows.slice(h + 1).forEach((r, i) => {
    if (!r.some(Boolean)) return;
    const row = h + 2 + i;
    r.forEach((c, j) => {
      if (textCols[j] && /^\d{5}(\.\d+)?$/.test(c))
        throw new Error(`${ex.name} sheet, row ${row}, column ${header[j]}: Excel turned this into a date (${isoFromSerial(+c)}). Format the column as Text and type it again.`);
    });
    push(header.map((_, j) => csvCell(r[j] ?? "")).join(","), `${ex.name} sheet, row ${row}`);
  });
  return { csv: lines.join("\n") + "\n", where: line => where[line - 1] || `line ${line}` };
}
