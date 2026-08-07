import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { formatMoney } from "../../lib/format";
import { exportCsv } from "../../lib/exportCsv";
import { useCustomers, useDeleteCustomer } from "./hooks";
import type { CustomerWithStats } from "../../lib/ipc/bindings";

export function CustomersPage() {
  const session = useAuthStore((s) => s.session);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CustomerWithStats | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const customersQuery = useCustomers(session?.store_id, debouncedQuery);
  const deleteCustomer = useDeleteCustomer(session?.store_id);

  usePageHeader(
    "Customers",
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          exportCsv(
            "customers.csv",
            ["Name", "Phone", "Email", "Loyalty", "Orders", "Spent"],
            (customersQuery.data ?? []).map((c) => [
              c.name,
              c.phone ?? "",
              c.email ?? "",
              c.loyalty_points,
              c.order_count,
              (c.total_spent_cents / 100).toFixed(2),
            ]),
          )
        }
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
      >
        ↓ Excel
      </button>
      <Link
        to="/customers/new"
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        + New Customer
      </Link>
    </div>,
  );

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder="Search customers…" />

        <DataTable<CustomerWithStats>
          tint="rose"
          loading={customersQuery.isLoading}
          rows={customersQuery.data ?? []}
          rowKey={(c) => c.id}
          emptyMessage="No customers yet."
          columns={[
            { header: "Name", render: (c) => <span className="font-semibold text-slate-900">{c.name}</span> },
            { header: "Phone", render: (c) => c.phone ?? "—" },
            { header: "Email", render: (c) => c.email ?? "—" },
            {
              header: "Loyalty",
              render: (c) => (
                <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                  {c.loyalty_points} pts
                </span>
              ),
            },
            { header: "Orders", align: "right", render: (c) => c.order_count },
            { header: "Spent", align: "right", render: (c) => <span className="font-bold">{formatMoney(c.total_spent_cents)}</span> },
            {
              header: "Actions",
              align: "right",
              render: (c) => (
                <div className="flex items-center justify-end gap-2">
                  <Link
                    to="/customers/$customerId/edit"
                    params={{ customerId: c.id }}
                    className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => setPendingDelete(c)}
                    className="rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                  >
                    Delete
                  </button>
                </div>
              ),
            },
          ]}
        />
      </PageCard>

      {pendingDelete && (
        <ConfirmDialog
          title="Delete this customer?"
          message={`This will remove ${pendingDelete.name} from your customer list. This can't be undone.`}
          confirmLabel="Delete"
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
