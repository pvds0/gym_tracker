// Backup download and permanent storage (browser APIs; the reminder rule lives in stats.js).
import { exportJSON } from "./store.js";

/** Download all programs and logs as a JSON file. */
export function downloadBackup() {
  const blob = new Blob([exportJSON()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `gymboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * Ask the browser to keep this app's data permanently, so it isn't cleared when the device runs
 * low on space. Silent on iPhone and Chrome; Firefox may ask once.
 * Returns true (permanent), false (not granted) or null (not supported).
 */
export async function keepStoragePermanent() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}
export async function isStoragePermanent() {
  try { return navigator.storage?.persisted ? await navigator.storage.persisted() : null; } catch { return null; }
}
