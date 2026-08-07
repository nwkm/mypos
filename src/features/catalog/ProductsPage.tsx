import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { StatusPill } from "../../components/ui/StatusPill";
import { formatMoney } from "../../lib/format";
import { exportCsv } from "../../lib/exportCsv";
import { CategorySelect } from "./CategorySelect";
import { useProductsAdmin, useSetProductActive } from "./hooks";
import type { ProductAdminRow } from "../../lib/ipc/bindings";

export function ProductsPage() {
  const session = useAuthStore((s) => s.session);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const productsQuery = useProductsAdmin(session?.store_id, debouncedQuery, categoryId);
  const setActive = useSetProductActive(session?.store_id);

  usePageHeader(
    "Products",
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          exportCsv(
            "products.csv",
            ["Product", "SKU", "Category", "Price", "Stock", "Status"],
            (productsQuery.data ?? []).map((p) => [
              p.name,
              p.sku,
              p.category_name ?? "",
              p.price_cents !== null ? (p.price_cents / 100).toFixed(2) : "",
              p.qty_on_hand,
              p.active ? "Active" : "Archived",
            ]),
          )
        }
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
      >
        ↓ Excel
      </button>
      <Link
        to="/products/new"
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        + New Product
      </Link>
    </div>,
  );

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder="Search products…">
          <CategorySelect storeId={session.store_id} value={categoryId} onChange={setCategoryId} />
        </SearchFilterBar>

        <DataTable<ProductAdminRow>
          tint="blue"
          loading={productsQuery.isLoading}
          rows={productsQuery.data ?? []}
          rowKey={(p) => p.variant_id}
          emptyMessage="No products yet — add one above."
          columns={[
            { header: "Product", render: (p) => <span className="font-semibold text-slate-900">{p.name}</span> },
            { header: "SKU", render: (p) => <span className="text-slate-500">{p.sku}</span> },
            {
              header: "Category",
              render: (p) =>
                p.category_name ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    {p.category_name}
                  </span>
                ) : (
                  "—"
                ),
            },
            { header: "Price", align: "right", render: (p) => formatMoney(p.price_cents) },
            { header: "Stock", align: "right", render: (p) => <span className="font-semibold text-emerald-600">{p.qty_on_hand}</span> },
            { header: "Status", render: (p) => <StatusPill status={p.active ? "Active" : "Inactive"} /> },
            {
              header: "Actions",
              align: "right",
              render: (p) => (
                <div className="flex items-center justify-end gap-2">
                  <Link
                    to="/products/$productId/edit"
                    params={{ productId: p.product_id }}
                    className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => setActive.mutate({ productId: p.product_id, active: !p.active })}
                    className={
                      p.active
                        ? "rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                        : "rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-100"
                    }
                  >
                    {p.active ? "Delete" : "Restore"}
                  </button>
                </div>
              ),
            },
          ]}
        />
      </PageCard>
    </div>
  );
}
