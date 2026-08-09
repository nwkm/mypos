import { useT } from "../../../i18n/useT";

interface Point {
  label: string;
  value: number;
}

/** A minimal single-series line chart: thin 2px stroke, rounded data-end dot,
 * recessive gridlines, muted axis labels. No dependency. */
export function LineChart({ data, height = 220 }: { data: Point[]; height?: number }) {
  const t = useT();
  if (data.length === 0) {
    return <p className="text-sm text-slate-400">{t("analytics.chart.noData")}</p>;
  }

  const width = 640;
  const padding = { top: 16, right: 16, bottom: 24, left: 44 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const max = Math.max(...data.map((d) => d.value), 1);
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const points = data.map((d, i) => ({
    x: padding.left + i * stepX,
    y: padding.top + innerH - (d.value / max) * innerH,
    ...d,
  }));

  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={t("analytics.chart.monthlyTrendAria")}>
      {gridLines.map((t) => {
        const y = padding.top + innerH * (1 - t);
        return (
          <g key={t}>
            <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
            <text x={padding.left - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px]">
              {Math.round(max * t)}
            </text>
          </g>
        );
      })}

      <path d={path} fill="none" stroke="#2563eb" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />

      {points.map((p) => (
        <circle key={p.label} cx={p.x} cy={p.y} r={3} fill="#2563eb" />
      ))}

      {points.map((p, i) => (
        <text
          key={p.label}
          x={p.x}
          y={height - 6}
          textAnchor="middle"
          className="fill-slate-400 text-[10px]"
          style={{ display: data.length > 12 && i % 2 !== 0 ? "none" : undefined }}
        >
          {p.label}
        </text>
      ))}
    </svg>
  );
}
