import { h, icon, fmtDate, toast } from "../dom.js";
import { APP_VERSION } from "../version.js";
import { usualDay } from "../program.js";
import { parseProgram } from "../csv.js";
import { readXlsx, workbookToCsv } from "../xlsx.js";
import { getState, activeProgram, addProgram, setActive, deleteProgram, setStart, setSetting, setSessionDay, importJSON, resetAll } from "../store.js";
import { downloadBackup, keepStoragePermanent, isStoragePermanent } from "../backup.js";

export function renderSettings(root, ctx, query) {
  const state = getState();
  const program = activeProgram();
  const report = h("div.report");

  /** Upload: .xlsx workbooks are converted to the CSV format first; errors then name the sheet and row. */
  async function loadFile(f) {
    if (!/\.xlsx$/i.test(f.name)) return loadText(await f.text(), f.name);
    try {
      const { csv, where } = workbookToCsv(await readXlsx(await f.arrayBuffer()));
      await loadText(csv, f.name, { where });
    } catch (err) {
      report.replaceChildren(h("div.banner.error", h("strong", `Couldn't read ${f.name}.`), " ", err.message));
    }
  }

  async function loadText(text, fileName, { fromTemplate = false, where = line => `Row ${line}` } = {}) {
    const parsed = parseProgram(text, fileName);
    const { program: p, errors } = parsed;
    // templates have no start date on purpose: they start this week
    const warnings = fromTemplate ? parsed.warnings.filter(w => w.column !== "#start") : parsed.warnings;
    report.replaceChildren();
    if (errors.length) {
      report.append(h("div.banner.error", h("strong", `Couldn't load ${fileName || "the file"}.`), ` Fix ${errors.length === 1 ? "this" : "these"} and upload again:`),
        h("ul.issues", errors.map(e => h("li", h("b", `${where(e.line)}${e.column ? ` · ${e.column}` : ""}: `), e.message))));
      return;
    }
    const existing = state.programs.find(x => x.name === p.name);
    let replaceId = null;
    if (existing) {
      if (confirm(`"${p.name}" is already loaded. Update it with this file and keep your logs?\n\nCancel = add it as a separate program.`)) replaceId = existing.id;
      else p.name += " (new)";
    }
    addProgram(p, { replaceId });
    keepStoragePermanent();
    if (fromTemplate) { toast(`Loaded "${p.name}". Week 1 starts ${fmtDate(p.start, { weekday: "short", day: "numeric", month: "short" })}.`); location.hash = "#/today"; return; }
    toast(`Loaded "${p.name}"${warnings.length ? ` · ${warnings.length} note${warnings.length > 1 ? "s" : ""}` : ""}`);
    if (warnings.length) {
      ctx.rerender();
      document.querySelector(".report")?.append(h("div.banner.info", h("strong", "Loaded, with notes:")), h("ul.issues", warnings.map(w => h("li", h("b", `${where(w.line)}${w.column ? ` · ${w.column}` : ""}: `), w.message))));
    } else location.hash = "#/today";
  }
  async function loadTemplate(t) {
    if (program && !confirm(`Start "${t.name}"? It becomes your active program. "${program.name}" and its logs stay under Other programs.`)) return;
    try { const r = await fetch(`templates/${t.file}`); if (!r.ok) throw 0; await loadText(await r.text(), t.file, { fromTemplate: true }); }
    catch { toast("Couldn't load the template (are you offline?)"); }
  }

  const file = h("input", { type: "file", accept: ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", hidden: true,
    onchange: async e => { const f = e.target.files[0]; if (f) await loadFile(f); e.target.value = ""; } });
  const restore = h("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    if (!confirm("Restoring replaces everything on this device with the backup. Continue?")) return;
    try { importJSON(await f.text()); toast("Backup restored"); location.hash = "#/today"; } catch (err) { toast(err.message || "That file couldn't be read."); }
  } });

  root.append(h("header.page-head", h("div.eyebrow", "Settings"), h("h1", "Programs & data")));

  // active program
  if (program) {
    root.append(h("section.card",
      h("div.eyebrow", "Active program"), h("h2.card-h", program.name),
      h("p.card-sub", `${program.sessions.length} sessions · ${program.lastWeek ? `weeks ${program.firstWeek}-${program.lastWeek}` : "repeating"} · loaded ${fmtDate(program.importedAt, { day: "numeric", month: "short" })}`),
      h("label.field", h("span", "Week 1 starts on"),
        h("input", { type: "date", value: program.start, onchange: e => { if (e.target.value) { setStart(program.id, e.target.value); toast("Start date saved"); } } })),
      h("p.fine", "Week numbers and dates are counted from this date.")));
    root.append(scheduleCard(program));
  }
  const others = state.programs.filter(p => p.id !== state.activeId);
  if (others.length) {
    root.append(h("h3.section-title", "Other programs"), h("div.list", others.map(p => h("div.row.static",
      h("div.row-main", h("div.row-title", p.name), h("div.row-sub", `${p.sessions.length} sessions`)),
      h("button.btn.small", { type: "button", onclick: () => { setActive(p.id); toast(`Switched to ${p.name}`); location.hash = "#/today"; } }, "Use"),
      h("button.btn.small.danger", { type: "button", onclick: () => { if (confirm(`Delete "${p.name}" and all its logs?`)) { deleteProgram(p.id); ctx.rerender(); } } }, "Delete")))));
  }

  const templates = templateCard(loadTemplate);
  root.append(templates);

  root.append(h("section.card",
    h("h3.card-title", "Your own program"),
    h("p.card-sub", "Fill in the Excel template, or write a CSV, and upload it. Uploading a file with the same program name updates it and keeps your logs."),
    h("button.btn.primary.block", { type: "button", onclick: () => file.click() }, icon("upload", 18), " Upload Excel or CSV"),
    h("a.btn.block", { href: "templates/gymboard-template.xlsx", download: "gymboard-template.xlsx" }, icon("download", 18), " Download Excel template"),
    h("a.btn.link", { href: "templates/blank.csv", download: "gymboard-blank.csv" }, icon("download", 16), " Download example CSV"),
    file, report));

  root.append(h("section.card",
    h("h3.card-title", "In the gym"),
    toggle("Beep when rest is over", "sound"),
    toggle("Vibrate", "vibrate")));

  // permanent storage status (filled in async)
  const storage = h("p.backup-meta");
  const showStorage = ok => storage.replaceChildren(...(ok === null ? ["Storage: managed by this browser"] : ok
    ? ["Storage: ", h("strong", "permanent"), " (not cleared when space runs low)"]
    : ["Storage: ", h("strong", "not permanent"), ". The browser may clear it if space runs low. ",
       h("button.btn.link.inline", { type: "button", onclick: async () => showStorage(await keepStoragePermanent()) }, "Keep permanently")]));
  isStoragePermanent().then(showStorage);

  root.append(h("section.card",
    h("h3.card-title", "Backup"),
    h("p.card-sub", "Your logs live only in this browser. Download a backup now and then, or to move to another device. Today reminds you when it's been more than two weeks."),
    h("p.backup-meta", "Last backup: ", h("strong", state.lastBackupAt ? fmtDate(state.lastBackupAt, { weekday: "short", day: "numeric", month: "short" }) : "never")),
    storage,
    h("button.btn.block", { type: "button", onclick: () => { downloadBackup(); toast("Backup saved"); ctx.rerender(); } }, icon("download", 18), " Download backup"),
    h("button.btn.block", { type: "button", onclick: () => restore.click() }, icon("upload", 18), " Restore backup"),
    restore,
    program ? h("button.btn.link.danger", { type: "button", onclick: () => { if (confirm(`Delete "${program.name}" and all its logs?`)) { deleteProgram(program.id); ctx.rerender(); } } }, "Delete active program") : null,
    h("button.btn.link.danger", { type: "button", onclick: () => { if (confirm("Erase all programs and logs on this device?")) { resetAll(); location.hash = "#/today"; } } }, "Erase everything")));

  root.append(h("p.fine.center", `Gymboard version ${APP_VERSION} · data stays on this device`));

  if (query.get("templates")) requestAnimationFrame(() => templates.scrollIntoView({ block: "start" }));

  function toggle(label, key) {
    return h("label.switch", h("span", label), h("input", { type: "checkbox", checked: !!state.settings[key], onchange: e => setSetting(key, e.target.checked) }), h("i"));
  }
}

const WEEKDAYS = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]];

/** Weekly schedule: which weekday each session is on. A single week can be changed inside the session. */
function scheduleCard(program) {
  const rows = program.sessions.map(s => {
    const current = usualDay(program, s);
    const sel = h("select.day-select", { "aria-label": `Day for ${s.name}` },
      WEEKDAYS.map(([v, label]) => h("option", { value: v, selected: current === v }, label)),
      h("option", { value: "none", selected: current === null }, "No fixed day"));
    sel.addEventListener("change", () => {
      const v = sel.value === "none" ? null : Number(sel.value);
      setSessionDay(program.id, s.id, v === s.day ? undefined : v);
      toast(`${s.name}: ${v === null ? "no fixed day" : sel.selectedOptions[0].textContent}`);
    });
    return h("label.sched-row", h("span", s.name, s.optional ? h("span.badge", "Optional") : null), sel);
  });
  return h("section.card",
    h("h3.card-title", "Schedule"),
    h("p.card-sub", "The day you do each session, every week. To move one session in a single week, change its date inside the session."),
    rows);
}

/** Ready-made 8-week programs from templates/index.json, grouped by type. */
function templateCard(onPick) {
  const body = h("div.tpl-list", h("p.fine", "Loading templates…"));
  fetch("templates/index.json").then(r => r.json()).then(({ types, templates }) => {
    body.replaceChildren(...Object.entries(types).map(([type, desc]) => h("div.tpl",
      h("div.tpl-head", h("strong", type), h("span", desc)),
      h("div.tpl-days", templates.filter(t => t.type === type).map(t =>
        h("button.btn.small", { type: "button", title: t.summary, onclick: () => onPick(t) }, `${t.days} days`))))));
  }).catch(() => body.replaceChildren(h("p.fine", "Templates aren't available offline until you've opened this page once online.")));
  return h("section.card", { id: "templates" },
    h("h3.card-title", "Start from a template"),
    h("p.card-sub", "8-week programs: three build weeks, an easier week, three heavier weeks, an easier week. Enter your weights in week 1; the app takes it from there. Change the days under Schedule."),
    body);
}
