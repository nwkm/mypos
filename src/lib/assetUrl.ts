import { convertFileSrc } from "@tauri-apps/api/core";
import { appDataDir } from "@tauri-apps/api/path";

let baseDir = "";

/** Looks up the app data directory once, before the first render, so
 * `assetUrl` can stay synchronous. */
export async function initAssetUrl(): Promise<void> {
  baseDir = await appDataDir();
}

/** Image paths are stored relative to the app data directory (for example
 * `product_images/<id>.png`), but the asset protocol needs the full path. */
export function assetUrl(relativePath: string): string {
  return convertFileSrc(`${baseDir}/${relativePath}`);
}
