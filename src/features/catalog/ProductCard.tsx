import type { ProductSearchResult } from "../../lib/ipc/bindings";
import { tileFor } from "./productTile";
import { useT } from "../../i18n/useT";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function ProductCard({
  product,
  onSelect,
}: {
  product: ProductSearchResult;
  onSelect: (product: ProductSearchResult) => void;
}) {
  const t = useT();
  const { bgClass, glyph } = tileFor(product.product_name, product.category_name);
  const disabled = product.price_cents === null;

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      disabled={disabled}
      className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-sm transition hover:border-blue-300 hover:shadow disabled:cursor-not-allowed disabled:opacity-50"
    >
      <div className={`flex h-24 items-center justify-center text-4xl ${bgClass}`}>{glyph}</div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="font-bold text-slate-900">{product.product_name}</span>
        <span className="text-xs text-slate-500">{product.sku}</span>
        <div className="mt-auto flex items-end justify-between pt-1">
          <span className="font-bold text-blue-600">
            {product.price_cents !== null ? formatCents(product.price_cents) : t("catalog.card.noPrice")}
          </span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
            {t("catalog.card.inStock", { qty: product.qty_on_hand })}
          </span>
        </div>
      </div>
    </button>
  );
}
