import type { jsPDF } from "jspdf";
import { openPath } from "@tauri-apps/plugin-opener";
import { commands } from "./ipc/bindings";
import { unwrap } from "./ipc/unwrap";

/** Tauri's webview doesn't wire `window.print()` up to a native print
 * dialog, so this saves the PDF to a scratch file and hands it to the OS's
 * default viewer (Preview, Acrobat, ...) instead, whose own print command
 * does work and lists installed printers. */
export async function printPdf(doc: jsPDF, filename: string): Promise<void> {
  const bytes = doc.output("arraybuffer") as ArrayBuffer;
  const path = await unwrap(commands.saveTempPdf(filename, Array.from(new Uint8Array(bytes))));
  await openPath(path);
}
