import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const settingsApi = {
  list: (storeId: string) => unwrap(commands.listStoreSettings(storeId)),
  update: (storeId: string, key: string, value: string) =>
    unwrap(commands.updateStoreSetting(storeId, key, value)),
};

export const adminDataApi = {
  suggestedExportFilename: () => commands.suggestedExportFilename(),
  exportAll: (destPath: string) => unwrap(commands.exportAllData(destPath)),
  previewImport: (zipPath: string) => unwrap(commands.previewImportZip(zipPath)),
  importAll: (zipPath: string, confirmPhrase: string) =>
    unwrap(commands.importAllData(zipPath, confirmPhrase)),
  relaunch: () => commands.relaunchApp(),
  syncToSupabase: () => unwrap(commands.syncToSupabase()),
};
