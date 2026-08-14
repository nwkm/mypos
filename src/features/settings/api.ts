import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const settingsApi = {
  list: (storeId: string) => unwrap(commands.listStoreSettings(storeId)),
  update: (storeId: string, key: string, value: string) =>
    unwrap(commands.updateStoreSetting(storeId, key, value)),
};
