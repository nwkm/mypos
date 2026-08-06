import { useState } from "react";

export const PAGE_SIZE_OPTIONS = [20, 30, 50] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** Client-side pagination over an already-fetched row set. Resets to page 1
 * whenever the row count changes (e.g. a search/filter narrows the list). */
export function usePagination<T>(rows: T[]) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  // Reset to page 1 when the row count changes, computed during render
  // (rather than an effect) so it takes effect before this paint.
  const [lastRowCount, setLastRowCount] = useState(rows.length);
  if (rows.length !== lastRowCount) {
    setLastRowCount(rows.length);
    setPage(1);
  }

  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageRows = rows.slice(start, start + pageSize);

  return {
    pageRows,
    page: safePage,
    setPage,
    pageSize,
    setPageSize: (size: number) => {
      setPageSize(size);
      setPage(1);
    },
    totalPages,
    totalRows,
    start,
  };
}
