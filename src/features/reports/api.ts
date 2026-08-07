import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const reportsApi = {
  salesReport: (storeId: string, rangeDays: number) => unwrap(commands.salesReport(storeId, rangeDays)),
  analyticsReport: (storeId: string, rangeDays: number) => unwrap(commands.analyticsReport(storeId, rangeDays)),
};
