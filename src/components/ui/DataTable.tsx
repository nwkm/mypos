import type { ReactNode } from "react";
import { PaginationControls } from "./PaginationControls";
import { usePagination } from "./usePagination";
import { useT } from "../../i18n/useT";

export interface DataTableColumn<T> {
  header: string;
  align?: "left" | "right";
  render: (row: T) => ReactNode;
}

/** Distinct zebra-striping tint per table so adjacent tables on a page (or
 * across pages) don't all blur into the same flat white grid. */
export type DataTableTint = "slate" | "blue" | "emerald" | "amber" | "violet" | "rose";

const EVEN_ROW_CLASSES: Record<DataTableTint, string> = {
  slate: "even:bg-slate-50",
  blue: "even:bg-blue-50/60",
  emerald: "even:bg-emerald-50/60",
  amber: "even:bg-amber-50/50",
  violet: "even:bg-violet-50/60",
  rose: "even:bg-rose-50/50",
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  emptyMessage,
  tint = "slate",
  rowClassName,
  page: controlledPageValue,
  onPageChange,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyMessage?: string;
  tint?: DataTableTint;
  rowClassName?: (row: T) => string;
  /** Optional externally-owned current page (e.g. a store) — omit to let
   * the table manage its own page state. */
  page?: number;
  onPageChange?: (page: number) => void;
}) {
  const t = useT();
  const controlledPage =
    controlledPageValue !== undefined && onPageChange
      ? { page: controlledPageValue, setPage: onPageChange }
      : undefined;
  const { pageRows, page, setPage, pageSize, setPageSize, totalPages, totalRows, start } = usePagination(
    rows,
    controlledPage,
  );

  if (loading) {
    return <p className="px-1 py-8 text-sm text-slate-400">{t("common.table.loading")}</p>;
  }

  if (rows.length === 0) {
    return <p className="px-1 py-8 text-sm text-slate-400">{emptyMessage ?? t("common.table.nothingToShow")}</p>;
  }

  return (
    <div>
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead className="bg-slate-100 text-slate-500">
          <tr>
            {columns.map((col) => (
              <th
                key={col.header}
                className={`px-3 py-2 font-medium first:pl-3 last:pr-3 ${col.align === "right" ? "text-right" : "text-left"}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((row) => (
            <tr
              key={rowKey(row)}
              className={`border-t border-slate-100 bg-white ${EVEN_ROW_CLASSES[tint]} ${rowClassName?.(row) ?? ""}`}
            >
              {columns.map((col) => (
                <td
                  key={col.header}
                  className={`px-3 py-3 text-slate-700 first:pl-1 last:pr-1 ${col.align === "right" ? "text-right" : "text-left"}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <PaginationControls
        page={page}
        totalPages={totalPages}
        pageSize={pageSize}
        totalRows={totalRows}
        start={start}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
