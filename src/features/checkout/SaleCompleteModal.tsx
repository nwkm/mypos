import type { SaleReceipt } from "../../lib/ipc/bindings";
import { formatOrderNumber } from "./orderNumber";
import { useT } from "../../i18n/useT";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function SaleCompleteModal({
  receipt,
  onNewSale,
  onViewInvoice,
}: {
  receipt: SaleReceipt;
  onNewSale: () => void;
  onViewInvoice: () => void;
}) {
  const t = useT();
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/60">
      <div className="flex w-full max-w-sm flex-col items-center rounded-lg border border-slate-200 bg-white p-8 text-center shadow-lg">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-3xl text-emerald-600">
          ✓
        </div>
        <h2 className="mt-4 text-xl font-bold text-slate-900">{t("checkout.saleComplete.title")}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t("checkout.saleComplete.order", { number: formatOrderNumber(receipt.sale.created_at) })}
        </p>
        <p className="mt-3 text-2xl font-bold text-emerald-600">
          {t("checkout.saleComplete.total", { amount: formatCents(receipt.sale.total_cents) })}
        </p>
        {receipt.change_due_cents > 0 && (
          <p className="mt-1 text-sm text-slate-500">
            {t("checkout.saleComplete.changeDue", { amount: formatCents(receipt.change_due_cents) })}
          </p>
        )}

        <div className="mt-6 grid w-full grid-cols-2 gap-3">
          <button
            onClick={onViewInvoice}
            className="rounded bg-slate-100 px-4 py-2 font-medium text-slate-700 hover:bg-slate-200"
          >
            {t("checkout.saleComplete.invoice")}
          </button>
          <button
            onClick={onNewSale}
            className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-500"
          >
            {t("checkout.saleComplete.newSale")}
          </button>
        </div>
      </div>
    </div>
  );
}
