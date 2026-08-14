import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { StatCard } from "../../components/ui/StatCard";
import { RangeFilter } from "../../components/ui/RangeFilter";
import { RANGE_DAYS, type ReportRange } from "../../lib/reportRange";
import { formatMoney, formatDate } from "../../lib/format";
import { useSalesReport } from "./hooks";
import { useT, type TKey } from "../../i18n/useT";

export function ReportsPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("reports.view");
  const [range, setRange] = useState<ReportRange>("month");
  usePageHeader(t("reports.page.title"), <RangeFilter value={range} onChange={setRange} />);
  const reportQuery = useSalesReport(session?.store_id, RANGE_DAYS[range]);

  if (!session || !allowed) return null;

  const report = reportQuery.data;
  const summary = report?.summary;
  const marginPct =
    summary && summary.sales_cents > 0 ? ((summary.profit_cents / summary.sales_cents) * 100).toFixed(1) : "0.0";
  const rangeLabel = t(`common.range.${range}` as TKey).toLowerCase();

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("reports.page.sales", { range: rangeLabel })}
          value={summary ? formatMoney(summary.sales_cents) : "—"}
        />
        <StatCard
          label={t("reports.page.profit", { range: rangeLabel })}
          value={summary ? formatMoney(summary.profit_cents) : "—"}
          sublabel={summary ? t("reports.page.marginPct", { pct: marginPct }) : undefined}
          tone="accent"
        />
        <StatCard label={t("reports.page.orders", { range: rangeLabel })} value={summary?.orders ?? "—"} />
        <StatCard label={t("reports.page.avgOrderValue")} value={summary ? formatMoney(summary.avg_order_cents) : "—"} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">{t("reports.page.paymentMethods")}</h2>
          {(report?.payment_methods ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">{t("reports.page.noPayments")}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">{t("reports.page.colMethod")}</th>
                  <th className="pb-2 text-right font-medium">{t("reports.page.colPayments")}</th>
                  <th className="pb-2 text-right font-medium">{t("reports.page.colAmount")}</th>
                </tr>
              </thead>
              <tbody>
                {report!.payment_methods.map((pm) => (
                  <tr key={pm.method} className="border-t border-slate-100">
                    <td className="py-2 font-medium uppercase text-slate-700">{pm.method}</td>
                    <td className="py-2 text-right text-slate-500">{pm.payment_count}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">{formatMoney(pm.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </PageCard>

        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-slate-900">{t("reports.page.topProducts")}</h2>
          {(report?.top_products ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">{t("reports.page.noSales")}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">{t("reports.page.colProduct")}</th>
                  <th className="pb-2 text-right font-medium">{t("reports.page.colQtySold")}</th>
                  <th className="pb-2 text-right font-medium">{t("reports.page.colRevenue")}</th>
                </tr>
              </thead>
              <tbody>
                {report!.top_products.map((p) => (
                  <tr key={p.product_name} className="border-t border-slate-100">
                    <td className="py-2 font-medium text-slate-700">{p.product_name}</td>
                    <td className="py-2 text-right text-slate-500">{p.qty_sold}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">{formatMoney(p.revenue_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </PageCard>
      </div>

      <PageCard>
        <h2 className="mb-3 text-base font-semibold text-slate-900">{t("reports.page.dailySales", { range: rangeLabel })}</h2>
        {(report?.daily_sales ?? []).length === 0 ? (
          <p className="text-sm text-slate-400">{t("reports.page.noSales")}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="pb-2 font-medium">{t("reports.page.colDate")}</th>
                <th className="pb-2 font-medium">{t("reports.page.colOrders")}</th>
                <th className="pb-2 text-right font-medium">{t("reports.page.colTotal")}</th>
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
