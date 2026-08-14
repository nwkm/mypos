import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { formatMoney } from "../../lib/format";
import { exportCsv } from "../../lib/exportCsv";
import { useCustomers, useDeleteCustomer } from "./hooks";
import { useStoreConfig } from "../settings/hooks";
import type { CustomerWithStats } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

export function CustomersPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("customers.manage");
  const config = useStoreConfig();
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CustomerWithStats | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const customersQuery = useCustomers(session?.store_id, debouncedQuery);
  const deleteCustomer = useDeleteCustomer(session?.store_id);

  usePageHeader(
    t("customers.page.title"),
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          exportCsv(
            "customers.csv",
            [
              t("customers.page.csvName"),
              t("customers.page.csvPhone"),
              ...(config.customersShowEmail ? [t("customers.page.csvEmail")] : []),
              ...(config.customersShowLoyalty ? [t("customers.page.csvLoyalty")] : []),
              t("customers.page.csvOrders"),
              t("customers.page.csvSpent"),
            ],
            (customersQuery.data ?? []).map((c) => [
              c.name,
              c.phone ?? "",
              ...(config.customersShowEmail ? [c.email ?? ""] : []),
              ...(config.customersShowLoyalty ? [c.loyalty_points] : []),
              c.order_count,
              (c.total_spent_cents / 100).toFixed(2),
            ]),
          )
        }
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
      >
        {t("customers.page.exportExcel")}
      </button>
      <Link
        to="/customers/new"
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        {t("customers.page.newCustomer")}
      </Link>
    </div>,
  );

  if (!session || !allowed) return null;

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder={t("customers.page.searchPlaceholder")} />

        <DataTable<CustomerWithStats>
          tint="rose"
          loading={customersQuery.isLoading}
          rows={customersQuery.data ?? []}
          rowKey={(c) => c.id}
          emptyMessage={t("customers.page.noCustomers")}
          columns={[
            { header: t("common.name"), render: (c) => <span className="font-semibold text-slate-900">{c.name}</span> },
            { header: t("common.phone"), render: (c) => c.phone ?? "—" },
            ...(config.customersShowEmail
              ? [{ header: t("common.email"), render: (c: CustomerWithStats) => c.email ?? "—" }]
              : []),
            ...(config.customersShowLoyalty
              ? [
                  {
                    header: t("customers.page.colLoyalty"),
                    render: (c: CustomerWithStats) => (
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                        {t("customers.page.loyaltyPts", { points: c.loyalty_points })}
                      </span>
                    ),
                  },
                ]
              : []),
            { header: t("customers.page.colOrders"), align: "right" as const, render: (c) => c.order_count },
            {
              header: t("customers.page.colSpent"),
              align: "right" as const,
              render: (c) => <span className="font-bold">{formatMoney(c.total_spent_cents)}</span>,
            },
            {
              header: t("common.actions"),
              align: "right" as const,
              render: (c) => (
                <div className="flex items-center justify-end gap-2">
                  <Link
                    to="/customers/$customerId/edit"
                    params={{ customerId: c.id }}
                    className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                  >
                    {t("common.edit")}
                  </Link>
                  <button
                    onClick={() => setPendingDelete(c)}
                    className="rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                  >
                    {t("common.delete")}
                  </button>
                </div>
              ),
            },
          ]}
        />
      </PageCard>

      {pendingDelete && (
        <ConfirmDialog
          title={t("customers.page.deleteTitle")}
          message={t("customers.page.deleteMessage", { name: pendingDelete.name })}
          confirmLabel={t("common.delete")}
          pending={deleteCustomer.isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={async () => {
            await deleteCustomer.mutateAsync(pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
