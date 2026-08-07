import { useState } from "react";

export const PAGE_SIZE_OPTIONS = [20, 30, 50] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** Client-side pagination over an already-fetched row set. Resets to page 1
 * whenever the row count changes (e.g. a search/filter narrows the list).
 *
 * Pass `controlledPage` to have the current page live in a parent-owned
 * store instead of local state (e.g. so it survives navigating away and
 * back to the table). */
export function usePagination<T>(rows: T[], controlledPage?: { page: number; setPage: (page: number) => void }) {
  const [internalPage, setInternalPage] = useState(1);
  const page = controlledPage?.page ?? internalPage;
  const setPage = controlledPage?.setPage ?? setInternalPage;
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  // Reset to page 1 when the row count changes, computed during render
  // (rather than an effect) so it takes effect before this paint. Skipped
  // for controlled pages (e.g. Orders) — the out-of-range clamp below is
  // enough there, so a page restored from navigation isn't stomped back
  // to 1 by the initial loading→loaded row-count jump.
  const [lastRowCount, setLastRowCount] = useState(rows.length);
  if (rows.length !== lastRowCount) {
    setLastRowCount(rows.length);
    if (!controlledPage) setPage(1);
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
