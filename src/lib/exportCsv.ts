import { saveFile } from "./saveFile";

/** Saves `rows` as a CSV file the user picks a location for; opens fine in
 * Excel/Sheets. Values are stringified and quote-escaped. */
export function exportCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escape = (value: string | number | null | undefined) => {
    const s = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [headers, ...rows].map((row) => row.map(escape).join(","));
  return saveFile(filename, new TextEncoder().encode(lines.join("\n")));
}
