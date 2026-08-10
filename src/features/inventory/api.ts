import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const inventoryApi = {
  listStockLevels: (storeId: string) => unwrap(commands.listStockLevels(storeId)),

  summary: (storeId: string) => unwrap(commands.inventorySummary(storeId)),

  listStockMovements: (storeId: string, variantId: string) =>
    unwrap(commands.listStockMovements(storeId, variantId)),

  listCostLots: (variantId: string) => unwrap(commands.listCostLots(variantId)),

  receiveStock: (variantId: string, qty: number) => unwrap(commands.receiveStock(variantId, qty)),

  adjustStock: (variantId: string, qtyDelta: number, reasonNote: string | null) =>
    unwrap(commands.adjustStock(variantId, qtyDelta, reasonNote)),
};
