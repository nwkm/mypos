import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const analyticsApi = {
  report: (storeId: string, rangeDays: number) => unwrap(commands.analyticsReport(storeId, rangeDays)),
};
