import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";

export const ordersApi = {
  list: (storeId: string, query: string | null, status: string | null) =>
    unwrap(commands.listOrders(storeId, query, status, 100, 0)),

  detail: (saleId: string) => unwrap(commands.getOrderDetail(saleId)),

  refund: (saleId: string) => unwrap(commands.refundOrder(saleId)),

  updateLine: (saleLineId: string, patch: { qty?: number; unitPriceCents?: number }) =>
    unwrap(commands.updateSaleLine(saleLineId, patch.qty ?? null, patch.unitPriceCents ?? null)),

  toggleStatus: (saleId: string) => unwrap(commands.toggleOrderStatus(saleId)),

  addPayment: (saleId: string, amountCents: number) =>
    unwrap(commands.addOrderPayment(saleId, amountCents)),

  updateCustomer: (saleId: string, customerId: string | null) =>
    unwrap(commands.updateOrderCustomer(saleId, customerId)),

  updateCashier: (saleId: string, cashierId: string) =>
    unwrap(commands.updateOrderCashier(saleId, cashierId)),

  updateDate: (saleId: string, createdAt: number) =>
    unwrap(commands.updateOrderDate(saleId, createdAt)),

  updatePaid: (saleId: string, paidCents: number) =>
    unwrap(commands.updateOrderPaid(saleId, paidCents)),
};
