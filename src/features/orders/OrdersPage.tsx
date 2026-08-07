import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { StatusPill } from "../../components/ui/StatusPill";
import { formatMoney, formatDateTime } from "../../lib/format";
import { exportCsv } from "../../lib/exportCsv";
import { formatOrderNumber } from "../checkout/orderNumber";
import { useOrders } from "./hooks";
import { useOrdersPageStore } from "./ordersPageStore";
import type { OrderSummary } from "../../lib/ipc/bindings";

export function OrdersPage() {
  const session = useAuthStore((s) => s.session);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const ordersQuery = useOrders(session?.store_id, debouncedQuery, status);
  const page = useOrdersPageStore((s) => s.page);
  const setPage = useOrdersPageStore((s) => s.setPage);

  usePageHeader(
    "Orders",
    <button
      onClick={() =>
        exportCsv(
          "orders.csv",
          ["Order", "Customer", "Items", "Total", "Status", "Date"],
          (ordersQuery.data ?? []).map((o) => [
            formatOrderNumber(o.created_at),
            o.customer_name ?? "Walk-in",
            o.item_count,
            (o.total_cents / 100).toFixed(2),
            o.status,
            formatDateTime(o.created_at),
          ]),
        )
      }
      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
    >
      ↓ Excel
    </button>,
  );

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder="Search order or customer…">
          <select
            value={status ?? ""}
            onChange={(e) => setStatus(e.target.value || null)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="voided">Voided</option>
          </select>
        </SearchFilterBar>

        <DataTable<OrderSummary>
          tint="violet"
          loading={ordersQuery.isLoading}
          rows={ordersQuery.data ?? []}
          rowKey={(o) => o.id}
          emptyMessage="No orders yet."
          rowClassName={(o) => (o.status === "voided" ? "line-through decoration-slate-400 opacity-60" : "")}
          page={page}
          onPageChange={setPage}
          columns={[
            {
              header: "Order",
              render: (o) => (
                <Link
                  to="/orders/$saleId"
                  params={{ saleId: o.id }}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  {formatOrderNumber(o.created_at)}
                </Link>
              ),
            },
            { header: "Customer", render: (o) => o.customer_name ?? "Walk-in" },
            { header: "Items", render: (o) => o.item_count },
            { header: "Total", align: "right", render: (o) => <span className="font-bold">{formatMoney(o.total_cents)}</span> },
            { header: "Status", render: (o) => <StatusPill status={o.status} /> },
            { header: "Date", render: (o) => <span className="text-slate-400">{formatDateTime(o.created_at)}</span> },
            {
              header: "",
              align: "right",
              render: (o) => (
                <Link to="/orders/$saleId" params={{ saleId: o.id }} className="font-medium text-blue-600 hover:underline">
                  View
                </Link>
              ),
            },
          ]}
        />
      </PageCard>
    </div>
  );
}
