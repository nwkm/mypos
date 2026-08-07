import { RANGE_LABELS, type ReportRange } from "../../lib/reportRange";

const RANGE_OPTIONS = Object.keys(RANGE_LABELS) as ReportRange[];

export function RangeFilter({ value, onChange }: { value: ReportRange; onChange: (range: ReportRange) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as ReportRange)}
      className="h-9 rounded-lg bg-white px-3 text-sm font-semibold text-blue-600 hover:bg-blue-50 focus:outline-none focus:ring-1 focus:ring-white"
    >
      {RANGE_OPTIONS.map((r) => (
        <option key={r} value={r}>
          {RANGE_LABELS[r]}
        </option>
      ))}
    </select>
  );
}
