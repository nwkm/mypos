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

function EditIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M14.2 3.8a1.5 1.5 0 0 1 2.12 2.12L7.5 14.7l-3 .8.8-3 8.9-8.7Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M3 6h14M4 6v9.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V6M7.5 6V4.5A1.5 1.5 0 0 1 9 3h2a1.5 1.5 0 0 1 1.5 1.5V6M8.5 9.5v4M11.5 9.5v4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RestoreIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M4 10a6 6 0 1 0 1.76-4.24M4 10V5m0 5h5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
                <div className="flex items-center justify-end gap-3">
                  <Link
                    to="/products/$productId/edit"
                    params={{ productId: p.product_id }}
                    title="Edit"
                    className="text-slate-400 hover:text-blue-600"
                  >
                    <EditIcon />
                  </Link>
                  <button
                    onClick={() => setActive.mutate({ productId: p.product_id, active: !p.active })}
                    title={p.active ? "Archive" : "Restore"}
                    className={`hover:opacity-80 ${p.active ? "text-red-500" : "text-emerald-600"}`}
                  >
                    {p.active ? <ArchiveIcon /> : <RestoreIcon />}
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
