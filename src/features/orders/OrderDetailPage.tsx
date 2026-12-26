import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { StatusPill } from "../../components/ui/StatusPill";
import { EditableActions, EditableValue } from "../../components/ui/EditableCell";
import { useInlineEdit } from "../../components/ui/useInlineEdit";
import type { OrderLine } from "../../lib/ipc/bindings";
import { formatMoney, formatDateTime } from "../../lib/format";
import { formatOrderNumber } from "../checkout/orderNumber";
import { InvoiceModal } from "../checkout/InvoiceModal";
import { invoiceDataFromOrderDetail } from "../checkout/invoiceData";
import { useDefaultStore } from "../catalog/hooks";
import {
  useOrderDetail,
  useRefundOrder,
  useUpdateSaleLine,
  useToggleOrderStatus,
  useAddOrderPayment,
  useUpdateOrderCustomer,
  useUpdateOrderCashier,
  useUpdateOrderDate,
  useUpdateOrderPaid,
} from "./hooks";
import { CustomerField, CashierField, DateField, PaidField } from "./OrderDetailFields";
import { useT } from "../../i18n/useT";

function centsToEditString(cents: number): string {
  return (cents / 100).toFixed(2);
}

function parsePriceInput(s: string): number | null {
  const dollars = parseFloat(s);
  if (Number.isNaN(dollars) || dollars < 0) return null;
  return Math.round(dollars * 100);
}

function parseQtyInput(s: string): number | null {
  const qty = parseInt(s, 10);
  if (Number.isNaN(qty) || qty < 1) return null;
  return qty;
}

function OrderLineRow({
  line,
  original,
  canEditFields,
  onSaveQty,
  onSavePrice,
}: {
  line: OrderLine;
  original: { qty: number; unit_price_cents: number };
  canEditFields: boolean;
  onSaveQty: (qty: number) => Promise<unknown>;
  onSavePrice: (unitPriceCents: number) => Promise<unknown>;
}) {
  const qtyState = useInlineEdit({
    value: line.qty,
    originalValue: original.qty,
    toEditString: (n) => String(n),
    parse: parseQtyInput,
    onSave: onSaveQty,
  });
  const priceState = useInlineEdit({
    value: line.unit_price_cents,
    originalValue: original.unit_price_cents,
    toEditString: centsToEditString,
    parse: parsePriceInput,
    onSave: onSavePrice,
  });

  return (
    <tr className="border-t border-slate-100 bg-white even:bg-rose-50/40">
      <td className="px-3 py-2 text-slate-900 first:pl-1">{line.product_name}</td>
      <td className="px-3 py-2 text-right">
        <EditableValue state={qtyState} value={line.qty} format={(n) => String(n)} />
      </td>
      <td className="py-2 pl-2 pr-3">
        <EditableActions state={qtyState} disabled={!canEditFields} />
      </td>
      <td className="px-3 py-2 text-right text-slate-500">
        <EditableValue state={priceState} value={line.unit_price_cents} format={formatMoney} />
      </td>
      <td className="py-2 pl-2 pr-3">
        <EditableActions state={priceState} disabled={!canEditFields} />
      </td>
      <td className="px-3 py-2 text-right font-semibold last:pr-1">{formatMoney(line.line_total_cents)}</td>
    </tr>
  );
}

export function OrderDetailPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const canManage = session?.role.permissions.includes("refund.create") ?? false;
  const { saleId } = useParams({ from: "/_app/orders/$saleId" });
  const detailQuery = useOrderDetail(saleId);
  const refundOrder = useRefundOrder();
  const updateSaleLine = useUpdateSaleLine(saleId);
  const toggleStatus = useToggleOrderStatus(saleId);
  const addPayment = useAddOrderPayment(saleId);
  const updateCustomer = useUpdateOrderCustomer(saleId);
  const updateCashier = useUpdateOrderCashier(saleId);
  const updateDate = useUpdateOrderDate(saleId);
  const updatePaid = useUpdateOrderPaid(saleId);
  const storeQuery = useDefaultStore();
  const [showConfirm, setShowConfirm] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const detail = detailQuery.data;

  // Snapshot each line's starting qty/price the first time this sale's detail
  // loads, so "undo" always reverts to what the page opened with rather than
  // the last edit. Reset (and re-snapshot) whenever the route's saleId changes.
  const [originals, setOriginals] = useState<{
    saleId: string;
    values: Record<string, { qty: number; unit_price_cents: number }>;
  } | null>(null);
  if (detail && originals?.saleId !== saleId) {
    setOriginals({
      saleId: saleId as string,
      values: Object.fromEntries(
        detail.lines.map((line) => [line.id, { qty: line.qty, unit_price_cents: line.unit_price_cents }]),
      ),
    });
  }
  const originalValues = originals?.saleId === saleId ? originals.values : null;

  usePageHeader(
    detail
      ? t("orders.detail.orderTitle", { number: formatOrderNumber(detail.sale.created_at) })
      : t("orders.detail.orderFallback"),
    <Link
      to="/orders"
      className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
    >
      {t("orders.detail.return")}
    </Link>,
  );

  if (detailQuery.isLoading) {
    return <p className="p-6 text-sm text-slate-400">{t("orders.detail.loading")}</p>;
  }

  if (!detail) {
    return <p className="p-6 text-sm text-slate-400">{t("orders.detail.notFound")}</p>;
  }

  const { sale, lines, payments } = detail;
  const paid = payments.reduce((sum, p) => sum + p.amount_cents, 0);
  const remaining = Math.max(sale.total_cents - paid, 0);
  const isVoided = sale.status === "voided";
  const isIncomplete = sale.status === "incomplete";
  const canEditFields = canManage && isIncomplete;

  return (
    <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-[1fr_320px]">
      <PageCard>
        <table className="w-full border-separate border-spacing-0 text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="px-3 pb-2 font-medium first:pl-1">{t("orders.detail.colItem")}</th>
              <th className="px-3 pb-2 text-right font-medium">{t("common.quantity")}</th>
              <th className="py-2 pl-2 pr-3" />
              <th className="px-3 pb-2 text-right font-medium">{t("common.price")}</th>
              <th className="py-2 pl-2 pr-3" />
              <th className="px-3 pb-2 text-right font-medium last:pr-1">{t("common.total")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <OrderLineRow
                key={line.id}
                line={line}
                original={originalValues?.[line.id] ?? { qty: line.qty, unit_price_cents: line.unit_price_cents }}
                canEditFields={canEditFields}
                onSaveQty={(qty) => updateSaleLine.mutateAsync({ saleLineId: line.id, qty })}
                onSavePrice={(unitPriceCents) =>
                  updateSaleLine.mutateAsync({ saleLineId: line.id, unitPriceCents })
                }
              />
            ))}
          </tbody>
        </table>
        {updateSaleLine.isError && (
          <p className="mt-2 text-sm text-red-600">{(updateSaleLine.error as Error).message}</p>
        )}

        <div className="mt-4 flex justify-end border-t border-slate-200 pt-3">
          <div className="w-1/2 space-y-1 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>{t("orders.detail.subtotal")}</span>
              <span>{formatMoney(sale.subtotal_cents)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{t("orders.detail.tax")}</span>
              <span>{formatMoney(sale.tax_cents)}</span>
            </div>
            <div className="flex justify-between pt-2 text-base font-bold text-slate-900">
              <span>{t("orders.detail.total")}</span>
              <span>{formatMoney(sale.total_cents)}</span>
            </div>
          </div>
        </div>
      </PageCard>

      <div className="flex flex-col gap-4">
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">{t("orders.detail.details")}</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">{t("orders.detail.status")}</dt>
              <dd>
                <StatusPill status={sale.status} />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">{t("orders.detail.customer")}</dt>
              <dd>
                <CustomerField
                  storeId={sale.store_id}
                  customerId={sale.customer_id}
                  customerName={detail.customer_name}
                  canEdit={canEditFields}
                  onSave={(customerId) => updateCustomer.mutateAsync(customerId)}
                />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">{t("orders.detail.cashier")}</dt>
              <dd>
                <CashierField
                  cashierId={sale.cashier_id}
                  cashierName={detail.cashier_name}
                  canEdit={canEditFields}
                  onSave={(cashierId) => updateCashier.mutateAsync(cashierId)}
                />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">{t("orders.detail.date")}</dt>
              <dd>
                <DateField
                  value={sale.created_at}
                  canEdit={canEditFields}
                  onSave={(ms) => updateDate.mutateAsync(ms)}
                />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">{t("orders.detail.paid")}</dt>
              <dd>
                <PaidField
                  paidCents={paid}
                  totalCents={sale.total_cents}
                  canEdit={canEditFields}
                  onSave={(cents) => updatePaid.mutateAsync(cents)}
                />
              </dd>
            </div>
            {isIncomplete && (
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("orders.detail.remaining")}</dt>
                <dd className="font-bold text-amber-700">{formatMoney(remaining)}</dd>
              </div>
            )}
          </dl>
          {(updateCustomer.isError || updateCashier.isError || updateDate.isError || updatePaid.isError) && (
            <p className="mt-2 text-sm text-red-600">
              {(
                (updateCustomer.error ?? updateCashier.error ?? updateDate.error ?? updatePaid.error) as Error
              ).message}
            </p>
          )}
          {payments.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {t("orders.detail.paymentHistory")}
              </h3>
              <ul className="space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span className="text-slate-500">{formatDateTime(p.created_at)}</span>
                    <span className="font-medium text-slate-900">{formatMoney(p.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            onClick={() => setShowInvoice(true)}
            className="mt-4 w-full rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-100"
          >
            {t("orders.detail.viewInvoice")}
          </button>
        </PageCard>

        {canManage && (
          <PageCard>
            <h2 className="mb-3 text-base font-semibold text-slate-900">{t("orders.detail.actions")}</h2>
            <button
              onClick={() => toggleStatus.mutate(sale.id)}
              disabled={isVoided || toggleStatus.isPending}
              className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isIncomplete ? t("orders.detail.markCompleted") : t("orders.detail.markIncomplete")}
            </button>
            {toggleStatus.isError && (
              <p className="mt-2 text-sm text-red-600">{(toggleStatus.error as Error).message}</p>
            )}
            {isIncomplete && remaining > 0 && (
              <button
                onClick={() => {
                  setPaymentAmount(centsToEditString(remaining));
                  setShowPayment(true);
                }}
                disabled={addPayment.isPending}
                className="mt-2 w-full rounded-lg bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t("orders.detail.payment")}
              </button>
            )}
            <button
              onClick={() => setShowConfirm(true)}
              disabled={isVoided || refundOrder.isPending}
              title={isVoided ? t("orders.detail.alreadyRefunded") : undefined}
              className="mt-2 w-full rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            >
              {isVoided ? t("orders.detail.refunded") : t("orders.detail.refundOrder")}
            </button>
            {refundOrder.isError && (
              <p className="mt-2 text-sm text-red-600">{(refundOrder.error as Error).message}</p>
            )}
          </PageCard>
        )}
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">{t("orders.detail.confirmTitle")}</h3>
            <p className="mt-2 text-sm text-slate-500">
              {t("orders.detail.confirmMessage", { number: formatOrderNumber(sale.created_at) })}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowConfirm(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                {t("orders.detail.no")}
              </button>
              <button
                onClick={async () => {
                  await refundOrder.mutateAsync(sale.id);
                  setShowConfirm(false);
                }}
                disabled={refundOrder.isPending}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {refundOrder.isPending ? t("orders.detail.refunding") : t("orders.detail.yesRefund")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPayment && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">{t("orders.detail.addPayment")}</h3>
            <p className="mt-2 text-sm text-slate-500">
              {t("orders.detail.remainingHint", { amount: formatMoney(remaining) })}
            </p>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              {t("orders.detail.paymentAmount")}
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={(remaining / 100).toFixed(2)}
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                autoFocus
              />
            </label>
            {addPayment.isError && (
              <p className="mt-2 text-sm text-red-600">{(addPayment.error as Error).message}</p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowPayment(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                {t("orders.detail.no")}
              </button>
              <button
                onClick={async () => {
                  const cents = parsePriceInput(paymentAmount);
                  if (cents === null || cents <= 0 || cents > remaining) return;
                  await addPayment.mutateAsync(cents);
                  setShowPayment(false);
                }}
                disabled={addPayment.isPending}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {addPayment.isPending ? t("orders.detail.recording") : t("orders.detail.addPayment")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showInvoice && (
        <InvoiceModal
          data={invoiceDataFromOrderDetail(detail, payments, t("orders.page.walkIn"))}
          store={storeQuery.data}
          onClose={() => setShowInvoice(false)}
        />
      )}
    </div>
  );
}
