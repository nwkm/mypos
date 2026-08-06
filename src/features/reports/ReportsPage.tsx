import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { StatCard } from "../../components/ui/StatCard";
import { formatMoney, formatDate } from "../../lib/format";
import { useSalesReport } from "./hooks";

export function ReportsPage() {
  const session = useAuthStore((s) => s.session);
  usePageHeader("Reports");
  const reportQuery = useSalesReport(session?.store_id);

  if (!session) return null;

  const report = reportQuery.data;
  const summary = report?.summary;
  const marginPct =
    summary && summary.sales_cents > 0 ? ((summary.profit_cents / summary.sales_cents) * 100).toFixed(1) : "0.0";

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Sales (30 days)" value={summary ? formatMoney(summary.sales_cents) : "—"} />
        <StatCard
          label="Profit (30 days)"
          value={summary ? formatMoney(summary.profit_cents) : "—"}
          sublabel={summary ? `${marginPct}% margin` : undefined}
          tone="accent"
        />
        <StatCard label="Orders (30 days)" value={summary?.orders ?? "—"} />
        <StatCard label="Avg. Order Value" value={summary ? formatMoney(summary.avg_order_cents) : "—"} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Payment Methods</h2>
          {(report?.payment_methods ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {report!.payment_methods.map((pm) => (
                <li key={pm.method} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-medium uppercase text-slate-700">{pm.method}</span>
                  <span className="text-slate-500">{pm.payment_count} payments</span>
                  <span className="font-semibold text-slate-900">{formatMoney(pm.amount_cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </PageCard>

        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Top Products</h2>
          {(report?.top_products ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">No sales yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {report!.top_products.map((p) => (
                <li key={p.product_name} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-medium text-slate-700">{p.product_name}</span>
                  <span className="text-slate-500">{p.qty_sold} sold</span>
                  <span className="font-semibold text-slate-900">{formatMoney(p.revenue_cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </PageCard>
      </div>

      <PageCard>
        <h2 className="mb-3 text-base font-semibold text-slate-900">Daily Sales (last 30 days)</h2>
        {(report?.daily_sales ?? []).length === 0 ? (
          <p className="text-sm text-slate-400">No sales yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Orders</th>
                <th className="pb-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {report!.daily_sales.map((d) => (
                <tr key={d.day} className="border-t border-slate-100">
                  <td className="py-2">{formatDate(new Date(d.day).getTime())}</td>
                  <td className="py-2">{d.orders}</td>
                  <td className="py-2 text-right font-semibold">{formatMoney(d.total_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </PageCard>
    </div>
  );
}
