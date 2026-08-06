import { commands } from "../../lib/ipc/bindings";
import type { CreatePurchaseOrderInput } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const purchasesApi = {
  list: (storeId: string) => unwrap(commands.listPurchaseOrders(storeId)),

  detail: (purchaseOrderId: string) => unwrap(commands.getPurchaseOrder(purchaseOrderId)),

  create: (input: CreatePurchaseOrderInput) => unwrap(commands.createPurchaseOrder(input)),

  receive: (purchaseOrderId: string) => unwrap(commands.receivePurchaseOrder(purchaseOrderId)),
};
