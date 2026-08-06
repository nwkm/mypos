import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const ordersApi = {
  list: (storeId: string, query: string | null, status: string | null) =>
    unwrap(commands.listOrders(storeId, query, status, 100, 0)),

  detail: (saleId: string) => unwrap(commands.getOrderDetail(saleId)),

  refund: (saleId: string) => unwrap(commands.refundOrder(saleId)),
};
