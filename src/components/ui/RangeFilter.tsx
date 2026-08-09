import { RANGE_LABELS, type ReportRange } from "../../lib/reportRange";
import { useT, type TKey } from "../../i18n/useT";

const RANGE_OPTIONS = Object.keys(RANGE_LABELS) as ReportRange[];

export function RangeFilter({ value, onChange }: { value: ReportRange; onChange: (range: ReportRange) => void }) {
  const t = useT();
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as ReportRange)}
      className="h-9 rounded-lg bg-white px-3 text-sm font-semibold text-blue-600 hover:bg-blue-50 focus:outline-none focus:ring-1 focus:ring-white"
    >
      {RANGE_OPTIONS.map((r) => (
        <option key={r} value={r}>
          {t(`common.range.${r}` as TKey)}
        </option>
      ))}
    </select>
  );
}
