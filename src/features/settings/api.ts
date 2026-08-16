import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const settingsApi = {
  list: (storeId: string) => unwrap(commands.listStoreSettings(storeId)),
  update: (storeId: string, key: string, value: string) =>
    unwrap(commands.updateStoreSetting(storeId, key, value)),
};

export const storeProfileApi = {
  update: (input: {
    storeId: string;
    name: string;
    timezone: string;
    address: string | null;
    phone: string | null;
    logoPath: string | null;
    receiptFooter: string | null;
  }) =>
    unwrap(
      commands.updateStore(
        input.storeId,
        input.name,
        input.timezone,
        input.address,
        input.phone,
        input.logoPath,
        input.receiptFooter,
      ),
    ),
  saveLogo: (filename: string, bytes: number[]) => unwrap(commands.saveStoreLogo(filename, bytes)),
};

export const adminDataApi = {
  suggestedExportFilename: () => unwrap(commands.suggestedExportFilename()),
  exportAll: (destPath: string) => unwrap(commands.exportAllData(destPath)),
  previewImport: (zipPath: string) => unwrap(commands.previewImportZip(zipPath)),
  importAll: (zipPath: string, confirmPhrase: string) =>
    unwrap(commands.importAllData(zipPath, confirmPhrase)),
  relaunch: () => commands.relaunchApp(),
  syncToSupabase: () => unwrap(commands.syncToSupabase()),
};
