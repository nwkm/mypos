import { message } from "@tauri-apps/plugin-dialog";
import { commands } from "./ipc/bindings";
import { unwrap } from "./ipc/unwrap";

/** Saves a generated file through the native save dialog. Tauri's webview
 * ignores `<a download>` (and so jsPDF's `doc.save()`), so downloads have to
 * go through Rust. */
export async function saveFile(filename: string, data: ArrayBuffer | Uint8Array): Promise<void> {
  try {
    await unwrap(commands.saveFileAs(filename, Array.from(new Uint8Array(data))));
  } catch (error) {
    await message(String(error), { title: filename, kind: "error" });
  }
}
