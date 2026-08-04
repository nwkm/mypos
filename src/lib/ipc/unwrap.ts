import type { Result } from "./bindings";

/** Unwraps a tauri-specta `Result<T, E>` into a plain promise, throwing on error. */
export async function unwrap<T, E>(result: Promise<Result<T, E>>): Promise<T> {
  const r = await result;
  if (r.status === "error") {
    throw new Error(typeof r.error === "string" ? r.error : String(r.error));
  }
  return r.data;
}
