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
import { useStoreConfig } from "../settings/hooks";
import type { ProductAdminRow } from "../../lib/ipc/bindings";
import type { ReactNode } from "react";
import { useT } from "../../i18n/useT";

export function ProductsPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const config = useStoreConfig();
  const canManage = session?.role.permissions.includes("catalog.manage") ?? false;
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const productsQuery = useProductsAdmin(session?.store_id, debouncedQuery, categoryId);
  const setActive = useSetProductActive(session?.store_id);

  usePageHeader(
    t("catalog.products.title"),
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          exportCsv(
            "products.csv",
            [
              t("catalog.products.csvProduct"),
              t("catalog.products.csvSku"),
              t("catalog.products.csvCategory"),
              t("common.price"),
              t("catalog.products.csvStock"),
              t("common.status"),
            ],
            (productsQuery.data ?? []).map((p) => [
              p.name,
              p.sku,
              p.category_name ?? "",
              p.price_cents !== null ? (p.price_cents / 100).toFixed(2) : "",
              p.qty_on_hand,
              p.active ? t("common.active") : t("catalog.products.archived"),
            ]),
          )
        }
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
      >
        {t("catalog.products.exportExcel")}
      </button>
      {canManage && (
        <Link
          to="/products/new"
          search={{ barcode: undefined }}
          className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
        >
          {t("catalog.products.newProduct")}
        </Link>
      )}
    </div>,
  );

  if (!session) return null;

  const columns = [
    {
      header: t("catalog.products.colProduct"),
      render: (p: ProductAdminRow) => (
        <Link
          to="/products/$productId/edit"
          params={{ productId: p.product_id }}
          className="font-semibold text-blue-600 hover:underline"
        >
          {p.name}
        </Link>
      ),
    },
    {
      header: t("catalog.products.colSku"),
      render: (p: ProductAdminRow) => <span className="text-slate-500">{p.sku}</span>,
    },
    {
      header: t("catalog.products.colCategory"),
      render: (p: ProductAdminRow) =>
        p.category_name ? (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p.category_name}</span>
        ) : (
          "—"
        ),
    },
    { header: t("common.price"), align: "right" as const, render: (p: ProductAdminRow) => formatMoney(p.price_cents) },
    {
      header: t("catalog.products.colStock"),
      align: "right" as const,
      render: (p: ProductAdminRow) => <span className="font-semibold text-emerald-600">{p.qty_on_hand}</span>,
    },
    ...(config.productShowActiveColumn
      ? [
          {
            header: t("common.status"),
            render: (p: ProductAdminRow) => <StatusPill status={p.active ? t("common.active") : t("common.inactive")} />,
          },
        ]
      : []),
    ...(canManage
      ? [
          {
            header: t("common.actions"),
            align: "right" as const,
            render: (p: ProductAdminRow): ReactNode => (
              <div className="flex items-center justify-end gap-2">
                <Link
                  to="/products/$productId/edit"
                  params={{ productId: p.product_id }}
                  className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                >
                  {t("common.edit")}
                </Link>
                <button
                  onClick={() => setActive.mutate({ productId: p.product_id, active: !p.active })}
                  className={
                    p.active
                      ? "rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                      : "rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-100"
                  }
                >
                  {p.active ? t("common.delete") : t("catalog.products.restore")}
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder={t("catalog.products.searchPlaceholder")}>
          <CategorySelect storeId={session.store_id} value={categoryId} onChange={setCategoryId} />
        </SearchFilterBar>

        <DataTable<ProductAdminRow>
          tint="blue"
          loading={productsQuery.isLoading}
          rows={productsQuery.data ?? []}
          rowKey={(p) => p.variant_id}
          emptyMessage={t("catalog.products.noProducts")}
          columns={columns}
        />
      </PageCard>
    </div>
  );
}
