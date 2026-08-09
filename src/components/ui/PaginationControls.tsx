import { PAGE_SIZE_OPTIONS } from "./usePagination";
import { useT } from "../../i18n/useT";

export function PaginationControls({
  page,
  totalPages,
  pageSize,
  totalRows,
  start,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  totalPages: number;
  pageSize: number;
  totalRows: number;
  start: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const t = useT();
  if (totalRows === 0) return null;

  const rangeStart = start + 1;
  const rangeEnd = Math.min(start + pageSize, totalRows);

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm text-slate-500">
      <div className="flex items-center gap-2">
        <span>{t("common.pagination.rowsPerPage")}</span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3">
        <span>{t("common.pagination.rangeOfTotal", { start: rangeStart, end: rangeEnd, total: totalRows })}</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            className="rounded-lg border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("common.pagination.prev")}
          </button>
          <span className="px-1 text-slate-600">{t("common.pagination.pageOfTotal", { page, totalPages })}</span>
          <button
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            className="rounded-lg border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("common.pagination.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
