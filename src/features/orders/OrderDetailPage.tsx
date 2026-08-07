import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { StatusPill } from "../../components/ui/StatusPill";
import { formatMoney, formatDateTime } from "../../lib/format";
import { formatOrderNumber } from "../checkout/orderNumber";
import { InvoiceModal } from "../checkout/InvoiceModal";
import { invoiceDataFromOrderDetail } from "../checkout/invoiceData";
import { useDefaultStore } from "../catalog/hooks";
import { useOrderDetail, useRefundOrder } from "./hooks";

export function OrderDetailPage() {
  const { saleId } = useParams({ from: "/_app/orders/$saleId" });
  const detailQuery = useOrderDetail(saleId);
  const refundOrder = useRefundOrder();
  const storeQuery = useDefaultStore();
  const [showConfirm, setShowConfirm] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const detail = detailQuery.data;

  usePageHeader(
    detail ? `Order ${formatOrderNumber(detail.sale.created_at)}` : "Order",
    <Link
      to="/orders"
      className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
    >
      ← Return
    </Link>,
  );

  if (detailQuery.isLoading) {
    return <p className="p-6 text-sm text-slate-400">Loading…</p>;
  }

  if (!detail) {
    return <p className="p-6 text-sm text-slate-400">Order not found.</p>;
  }

  const { sale, lines, payments } = detail;
  const paid = payments.reduce((sum, p) => sum + p.amount_cents, 0);
  const isVoided = sale.status === "voided";

  return (
    <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-[1fr_320px]">
      <PageCard>
        <table className="w-full border-separate border-spacing-0 text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="px-3 pb-2 font-medium first:pl-1">Item</th>
              <th className="px-3 pb-2 text-right font-medium">Qty</th>
              <th className="px-3 pb-2 text-right font-medium">Price</th>
              <th className="px-3 pb-2 text-right font-medium last:pr-1">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={i} className="border-t border-slate-100 bg-white even:bg-rose-50/40">
                <td className="px-3 py-2 text-slate-900 first:pl-1">{line.product_name}</td>
                <td className="px-3 py-2 text-right">{line.qty}</td>
                <td className="px-3 py-2 text-right text-slate-500">{formatMoney(line.unit_price_cents)}</td>
                <td className="px-3 py-2 text-right font-semibold last:pr-1">{formatMoney(line.line_total_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end border-t border-slate-200 pt-3">
          <div className="w-1/2 space-y-1 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <span>{formatMoney(sale.subtotal_cents)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Tax</span>
              <span>{formatMoney(sale.tax_cents)}</span>
            </div>
            <div className="flex justify-between pt-2 text-base font-bold text-slate-900">
              <span>Total</span>
              <span>{formatMoney(sale.total_cents)}</span>
            </div>
          </div>
        </div>
      </PageCard>

      <div className="flex flex-col gap-4">
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Details</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusPill status={sale.status} />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Customer</dt>
              <dd className="font-medium text-slate-900">{detail.customer_name ?? "Walk-in"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Cashier</dt>
              <dd className="font-medium text-slate-900">{detail.cashier_name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Date</dt>
              <dd className="font-medium text-slate-900">{formatDateTime(sale.created_at)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Paid</dt>
              <dd className="font-bold text-slate-900">{formatMoney(paid)}</dd>
            </div>
          </dl>
          <button
            onClick={() => setShowInvoice(true)}
            className="mt-4 w-full rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-100"
          >
            View Invoice
          </button>
        </PageCard>

        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Actions</h2>
          <button
            onClick={() => setShowConfirm(true)}
            disabled={isVoided || refundOrder.isPending}
            title={isVoided ? "This order was already refunded" : undefined}
            className="w-full rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          >
            {isVoided ? "Refunded" : "Refund Order"}
          </button>
          {refundOrder.isError && (
            <p className="mt-2 text-sm text-red-600">{(refundOrder.error as Error).message}</p>
          )}
        </PageCard>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">Refund this order?</h3>
            <p className="mt-2 text-sm text-slate-500">
              This will mark {formatOrderNumber(sale.created_at)} as voided. This can't be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowConfirm(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                No
              </button>
              <button
                onClick={async () => {
                  await refundOrder.mutateAsync(sale.id);
                  setShowConfirm(false);
                }}
                disabled={refundOrder.isPending}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {refundOrder.isPending ? "Refunding…" : "Yes, refund"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showInvoice && (
        <InvoiceModal
          data={invoiceDataFromOrderDetail(detail, payments)}
          storeName={storeQuery.data?.name}
          onClose={() => setShowInvoice(false)}
        />
      )}
    </div>
  );
}
