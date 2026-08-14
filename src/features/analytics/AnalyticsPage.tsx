import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { StatCard } from "../../components/ui/StatCard";
import { RangeFilter } from "../../components/ui/RangeFilter";
import { RANGE_DAYS, type ReportRange } from "../../lib/reportRange";
import { formatMoney } from "../../lib/format";
import { LineChart } from "./charts/LineChart";
import { BarChart } from "./charts/BarChart";
import { useAnalyticsReport } from "./hooks";
import { useT, type TKey } from "../../i18n/useT";

export function AnalyticsPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("reports.view");
  const [range, setRange] = useState<ReportRange>("year");
  usePageHeader(t("analytics.page.title"), <RangeFilter value={range} onChange={setRange} />);
  const reportQuery = useAnalyticsReport(session?.store_id, RANGE_DAYS[range]);
  const report = reportQuery.data;

  if (!session || !allowed) return null;

  const trend = (report?.monthly_trend ?? []).map((m) => ({ label: m.month.slice(5), value: m.total_cents / 100 }));
  const topProducts = (report?.top_products ?? []).map((p) => ({ label: p.product_name, value: p.qty_sold }));
  const rangeLabel = t(`common.range.${range}` as TKey).toLowerCase();

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label={t("analytics.page.totalSales", { range: rangeLabel })}
          value={report ? formatMoney(report.total_sales_cents) : "—"}
        />
        <StatCard label={t("analytics.page.orders")} value={report?.orders ?? "—"} />
        <StatCard label={t("analytics.page.unitsSold")} value={report?.units_sold ?? "—"} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">{t("analytics.page.monthlyTrend")}</h2>
          <LineChart data={trend} />
        </PageCard>

        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">{t("analytics.page.topProducts")}</h2>
          <BarChart data={topProducts} />
        </PageCard>
      </div>
    </div>
  );
}
