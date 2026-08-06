import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const reportsApi = {
  salesReport: (storeId: string) => unwrap(commands.salesReport(storeId)),
  analyticsReport: (storeId: string) => unwrap(commands.analyticsReport(storeId)),
};
