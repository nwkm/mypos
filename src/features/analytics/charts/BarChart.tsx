import { useT } from "../../../i18n/useT";

interface Bar {
  label: string;
  value: number;
}

/** A minimal single-series bar chart: rounded top corners, recessive
 * gridlines, muted axis labels. No dependency. */
export function BarChart({ data, height = 220 }: { data: Bar[]; height?: number }) {
  const t = useT();
  if (data.length === 0) {
    return <p className="text-sm text-slate-400">{t("analytics.chart.noData")}</p>;
  }

  const width = 640;
  const padding = { top: 16, right: 16, bottom: 32, left: 16 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const max = Math.max(...data.map((d) => d.value), 1);
  const gap = 12;
  const barWidth = (innerW - gap * (data.length - 1)) / data.length;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={t("analytics.chart.topProductsAria")}>
      <line
        x1={padding.left}
        x2={width - padding.right}
        y1={padding.top + innerH}
        y2={padding.top + innerH}
        stroke="#e2e8f0"
        strokeWidth={1}
      />
      {data.map((d, i) => {
        const barHeight = (d.value / max) * innerH;
        const x = padding.left + i * (barWidth + gap);
        const y = padding.top + innerH - barHeight;
        return (
          <g key={d.label}>
            <rect x={x} y={y} width={barWidth} height={Math.max(barHeight, 2)} rx={4} fill="#f59e0b" />
            <text
              x={x + barWidth / 2}
              y={y - 6}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-medium"
            >
              {d.value}
            </text>
            <text
              x={x + barWidth / 2}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
