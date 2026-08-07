import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { StatCard } from "../../components/ui/StatCard";
import { RangeFilter } from "../../components/ui/RangeFilter";
import { RANGE_DAYS, RANGE_LABELS, type ReportRange } from "../../lib/reportRange";
import { formatMoney } from "../../lib/format";
import { LineChart } from "./charts/LineChart";
import { BarChart } from "./charts/BarChart";
import { useAnalyticsReport } from "./hooks";

export function AnalyticsPage() {
  const session = useAuthStore((s) => s.session);
  const [range, setRange] = useState<ReportRange>("year");
  usePageHeader("Analytics", <RangeFilter value={range} onChange={setRange} />);
  const reportQuery = useAnalyticsReport(session?.store_id, RANGE_DAYS[range]);
  const report = reportQuery.data;

  if (!session) return null;

  const trend = (report?.monthly_trend ?? []).map((m) => ({ label: m.month.slice(5), value: m.total_cents / 100 }));
  const topProducts = (report?.top_products ?? []).map((p) => ({ label: p.product_name, value: p.qty_sold }));
  const rangeLabel = RANGE_LABELS[range].toLowerCase();

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={`Total Sales (${rangeLabel})`} value={report ? formatMoney(report.total_sales_cents) : "—"} />
        <StatCard label="Orders" value={report?.orders ?? "—"} />
        <StatCard label="Units Sold" value={report?.units_sold ?? "—"} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Monthly Sales Trend</h2>
          <LineChart data={trend} />
        </PageCard>

        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Top Products</h2>
          <BarChart data={topProducts} />
        </PageCard>
      </div>
    </div>
  );
}
