import { useState } from "react";
import { AppHeader } from "../auth/AppHeader";
import { useRequireAuth } from "../auth/useRequireAuth";
import type { StockLevel } from "../../lib/ipc/bindings";
import { useAdjustStock, useReceiveStock, useStockLevels } from "./hooks";

export function InventoryPage() {
  const session = useRequireAuth();
  const levelsQuery = useStockLevels(session?.store_id);

  if (!session) return null;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <AppHeader session={session} title="Inventory" />

      {levelsQuery.isLoading ? (
        <p className="text-slate-500">Loading stock levels…</p>
      ) : (levelsQuery.data ?? []).length === 0 ? (
        <p className="text-slate-500">No products in the catalog yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="pb-2">Product</th>
              <th className="pb-2">SKU</th>
              <th className="pb-2 text-right">On hand</th>
              <th className="pb-2">Receive</th>
              <th className="pb-2">Adjust</th>
            </tr>
          </thead>
          <tbody>
            {(levelsQuery.data ?? []).map((level) => (
              <InventoryRow key={level.variant_id} level={level} storeId={session.store_id} />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function InventoryRow({ level, storeId }: { level: StockLevel; storeId: string }) {
  const [receiveQty, setReceiveQty] = useState("");
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const receive = useReceiveStock(storeId);
  const adjust = useAdjustStock(storeId);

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
    <tr className="border-t border-slate-200">
      <td className="py-2 text-slate-900">{level.product_name}</td>
      <td className="py-2 text-slate-500">{level.sku}</td>
      <td className="py-2 text-right">
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
          {level.qty_on_hand}
        </span>
      </td>
      <td className="py-2">
        <div className="flex items-center gap-1">
          <input
            type="number"
            min="1"
            value={receiveQty}
            onChange={(e) => setReceiveQty(e.target.value)}
            placeholder="qty"
            className="w-16 rounded border border-slate-300 bg-white px-1 py-0.5"
          />
          <button
            onClick={handleReceive}
            disabled={receive.isPending}
            className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            +
          </button>
        </div>
      </td>
      <td className="py-2">
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={adjustQty}
            onChange={(e) => setAdjustQty(e.target.value)}
            placeholder="±qty"
            className="w-16 rounded border border-slate-300 bg-white px-1 py-0.5"
          />
          <input
            type="text"
            value={adjustReason}
            onChange={(e) => setAdjustReason(e.target.value)}
            placeholder="reason"
            className="w-24 rounded border border-slate-300 bg-white px-1 py-0.5"
          />
          <button
            onClick={handleAdjust}
            disabled={adjust.isPending}
            className="rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
          >
            Apply
          </button>
        </div>
      </td>
    </tr>
  );
}
