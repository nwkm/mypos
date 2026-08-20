import { ShoppingCart } from "lucide-react";
import type { CartTotals, CustomerWithStats } from "../../lib/ipc/bindings";
import type { CartLineItem } from "../../stores/cartStore";
import { useT } from "../../i18n/useT";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function CurrentSalePanel({
  lines,
  setQty,
  removeItem,
  clear,
  quote,
  onOpenTender,
  customers,
  customerId,
  onCustomerChange,
  taxRatePct = 0,
  showCard = true,
}: {
  lines: CartLineItem[];
  setQty: (variantId: string, qty: number) => void;
  removeItem: (variantId: string) => void;
  clear: () => void;
  quote: CartTotals | undefined;
  onOpenTender: () => void;
  customers?: CustomerWithStats[];
  customerId?: string | null;
  onCustomerChange?: (customerId: string | null) => void;
  taxRatePct?: number;
  showCard?: boolean;
}) {
  const t = useT();
  const hasTax = taxRatePct > 0;
  return (
    <aside className="flex h-full min-h-0 flex-col rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <ShoppingCart size={18} />
          {t("checkout.panel.title")}
        </h2>
        <button
          onClick={clear}
          disabled={lines.length === 0}
          className="text-xs font-medium text-slate-500 hover:text-red-600 disabled:opacity-40"
        >
          {t("checkout.panel.clearCart")}
        </button>
      </div>

      {onCustomerChange && (
        <div className="border-b border-slate-200 px-4 py-2">
          <select
            value={customerId ?? ""}
            onChange={(e) => onCustomerChange(e.target.value || null)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-700"
          >
            <option value="">{t("checkout.panel.walkInCustomer")}</option>
            {(customers ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {lines.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            {t("checkout.panel.noItems")}
            <br />
            {t("checkout.panel.tapToAdd")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {lines.map((line) => (
              <li
                key={line.variantId}
                className="flex items-center justify-between gap-2 rounded border border-slate-100 p-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{line.productName}</p>
                  <p className="text-xs text-slate-500">{line.sku}</p>
                  <p className="text-sm font-bold text-blue-600">
                    {formatCents(line.unitPriceCents * line.qty)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setQty(line.variantId, line.qty - 1)}
                    className="h-6 w-6 rounded bg-slate-100 text-slate-600 hover:bg-slate-200"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm">{line.qty}</span>
                  <button
                    onClick={() => setQty(line.variantId, line.qty + 1)}
                    className="h-6 w-6 rounded bg-slate-100 text-slate-600 hover:bg-slate-200"
                  >
                    +
                  </button>
                  <button
                    onClick={() => removeItem(line.variantId)}
                    className="ml-1 text-slate-400 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-slate-200 px-4 py-3">
        {hasTax && (
          <>
            <div className="flex justify-between text-sm text-slate-500">
              <span>{t("checkout.panel.subtotal")}</span>
              <span>{quote ? formatCents(quote.subtotal_cents) : "—"}</span>
            </div>
            <div className="mt-1 flex justify-between text-sm text-slate-500">
              <span>{t("checkout.panel.tax")}</span>
              <span>{quote ? formatCents(quote.tax_cents) : "—"}</span>
            </div>
          </>
        )}
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
          <span>{t("checkout.panel.total")}</span>
          <span>{quote ? formatCents(quote.total_cents) : "—"}</span>
        </div>

        <div className={`mt-3 grid gap-2 ${showCard ? "grid-cols-2" : "grid-cols-1"}`}>
          <button
            onClick={onOpenTender}
            disabled={!quote}
            className="rounded bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {t("checkout.panel.cash")}
          </button>
          {showCard && (
            <button
              onClick={onOpenTender}
              disabled={!quote}
              className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {t("checkout.panel.card")}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
