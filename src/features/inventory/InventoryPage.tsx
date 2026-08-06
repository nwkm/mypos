import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { StatCard } from "../../components/ui/StatCard";
import { StatusPill } from "../../components/ui/StatusPill";
import { PaginationControls } from "../../components/ui/PaginationControls";
import { usePagination } from "../../components/ui/usePagination";
import { formatMoney } from "../../lib/format";
import type { StockLevel } from "../../lib/ipc/bindings";
import { useAdjustStock, useInventorySummary, useReceiveStock, useStockLevels } from "./hooks";

export function InventoryPage() {
  const session = useAuthStore((s) => s.session);
  usePageHeader("Inventory");

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const levelsQuery = useStockLevels(session?.store_id);
  const summaryQuery = useInventorySummary(session?.store_id);

  const q = debouncedQuery.trim().toLowerCase();
  const filtered = (levelsQuery.data ?? []).filter((l) => {
    if (!q) return true;
    return (
      l.product_name.toLowerCase().includes(q) ||
      l.sku.toLowerCase().includes(q) ||
      (l.category_name ?? "").toLowerCase().includes(q)
    );
  });
  const { pageRows, page, setPage, pageSize, setPageSize, totalPages, totalRows, start } = usePagination(filtered);

  if (!session) return null;

  const summary = summaryQuery.data;

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Products" value={summary?.total_products ?? "—"} />
        <StatCard label="Low Stock" value={summary?.low_stock ?? "—"} tone="warning" />
        <StatCard label="Out of Stock" value={summary?.out_of_stock ?? "—"} tone="danger" />
        <StatCard label="Stock Value" value={summary ? formatMoney(summary.stock_value_cents) : "—"} />
      </div>

      <PageCard>
        <h2 className="mb-4 text-base font-semibold text-slate-900">Stock Levels</h2>
        <SearchFilterBar value={query} onChange={setQuery} placeholder="Search products…" />
        {levelsQuery.isLoading ? (
          <p className="text-sm text-slate-400">Loading stock levels…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-slate-400">No products in the catalog yet.</p>
        ) : (
          <>
            <table className="w-full border-separate border-spacing-0 text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="px-3 pb-2 font-medium first:pl-1">Product</th>
                  <th className="px-3 pb-2 font-medium">Category</th>
                  <th className="px-3 pb-2 text-right font-medium">Stock</th>
                  <th className="px-3 pb-2 text-right font-medium">Threshold</th>
                  <th className="px-3 pb-2 font-medium">Status</th>
                  <th className="px-3 pb-2 font-medium last:pr-1">Action</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((level) => (
                  <InventoryRow key={level.variant_id} level={level} storeId={session.store_id} />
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
          </>
        )}
      </PageCard>
    </div>
  );
}

function InventoryRow({ level, storeId }: { level: StockLevel; storeId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [receiveQty, setReceiveQty] = useState("");
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const receive = useReceiveStock(storeId);
  const adjust = useAdjustStock(storeId);

  const status = level.qty_on_hand === 0 ? "out" : level.qty_on_hand <= level.low_stock_threshold ? "low" : "ok";

  async function handleReceive() {
    const qty = Number(receiveQty);
    if (!Number.isInteger(qty) || qty <= 0) return;
    await receive.mutateAsync({ variantId: level.variant_id, qty });
    setReceiveQty("");
  }

  async function handleAdjust() {
    const qtyDelta = Number(adjustQty);
    if (!Number.isInteger(qtyDelta) || qtyDelta === 0) return;
    await adjust.mutateAsync({
      variantId: level.variant_id,
      qtyDelta,
      reasonNote: adjustReason || null,
    });
    setAdjustQty("");
    setAdjustReason("");
  }

  return (
    <>
      <tr className="border-t border-slate-100 bg-white even:bg-cyan-50/50">
        <td className="px-3 py-3 text-slate-900 first:pl-1">
          <p className="font-medium">{level.product_name}</p>
          <p className="text-xs text-slate-400">{level.sku}</p>
        </td>
        <td className="px-3 py-3 text-slate-500">{level.category_name ?? "—"}</td>
        <td className="px-3 py-3 text-right font-semibold text-slate-900">{level.qty_on_hand}</td>
        <td className="px-3 py-3 text-right text-slate-500">{level.low_stock_threshold}</td>
        <td className="px-3 py-3">
          <StatusPill status={status === "ok" ? "OK" : status === "low" ? "Low" : "Out"} />
        </td>
        <td className="px-3 py-3 last:pr-1">
          <button onClick={() => setExpanded((v) => !v)} className="font-medium text-blue-600 hover:underline">
            Adjust
          </button>
        </td>
      </tr>
      {expanded && (
        <tr className="border-t border-slate-100 bg-slate-50">
          <td colSpan={6} className="py-3">
            <div className="flex flex-wrap items-center gap-4 px-1">
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="1"
                  value={receiveQty}
                  onChange={(e) => setReceiveQty(e.target.value)}
                  placeholder="qty"
                  className="w-20 rounded border border-slate-300 bg-white px-2 py-1"
                />
                <button
                  onClick={handleReceive}
                  disabled={receive.isPending}
                  className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Receive
                </button>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  placeholder="±qty"
                  className="w-20 rounded border border-slate-300 bg-white px-2 py-1"
                />
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="reason"
                  className="w-32 rounded border border-slate-300 bg-white px-2 py-1"
                />
                <button
                  onClick={handleAdjust}
                  disabled={adjust.isPending}
                  className="rounded bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-300 disabled:opacity-50"
                >
                  Apply
                </button>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
