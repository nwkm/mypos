import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { StatusPill } from "../../components/ui/StatusPill";
import { FormField, inputClassName } from "../../components/ui/FormField";
import { formatMoney, formatDate } from "../../lib/format";
import { useProductsAdmin } from "../catalog/hooks";
import { useSuppliers } from "../suppliers/hooks";
import { useCreatePurchaseOrder, usePurchaseOrders, useReceivePurchaseOrder } from "./hooks";
import type { PurchaseOrderSummary } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

interface DraftLine {
  variantId: string;
  qty: number;
  unitCostCents: number;
}

export function PurchasesPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("purchasing.manage");
  const [showForm, setShowForm] = useState(false);

  const purchasesQuery = usePurchaseOrders(session?.store_id);
  const suppliersQuery = useSuppliers(session?.store_id);
  const productsQuery = useProductsAdmin(session?.store_id, "", null);
  const createPo = useCreatePurchaseOrder(session?.store_id);
  const receivePo = useReceivePurchaseOrder(session?.store_id);

  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);

  usePageHeader(
    t("purchases.page.title"),
    showForm ? null : (
      <button
        onClick={() => setShowForm(true)}
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        {t("purchases.page.newPurchase")}
      </button>
    ),
  );

  if (!session || !allowed) return null;
  const storeId = session.store_id;

  const q = debouncedQuery.trim().toLowerCase();
  const rows = (purchasesQuery.data ?? []).filter((o) => {
    if (!q) return true;
    return o.reference.toLowerCase().includes(q) || o.supplier_name.toLowerCase().includes(q);
  });

  function addLine() {
    const first = productsQuery.data?.[0];
    if (!first) return;
    setLines((prev) => [...prev, { variantId: first.variant_id, qty: 1, unitCostCents: 0 }]);
  }

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleCreate() {
    if (!supplierId || !reference.trim() || lines.length === 0) return;
    await createPo.mutateAsync({
      store_id: storeId,
      supplier_id: supplierId,
      reference: reference.trim(),
      lines: lines.map((l) => ({ variant_id: l.variantId, qty: l.qty, unit_cost_cents: l.unitCostCents })),
      created_by: null,
    });
    setSupplierId("");
    setReference("");
    setLines([]);
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      {showForm && (
        <PageCard>
          <h2 className="mb-4 text-base font-semibold text-slate-900">{t("purchases.page.newPoTitle")}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label={t("purchases.page.supplier")}>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputClassName}>
                <option value="">{t("purchases.page.none")}</option>
                {(suppliersQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label={t("purchases.page.reference")}>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={t("purchases.page.referencePlaceholder")}
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">{t("purchases.page.lines")}</h3>
              <button onClick={addLine} className="text-sm font-medium text-blue-600 hover:underline">
                {t("purchases.page.addLine")}
              </button>
            </div>
            {lines.length === 0 ? (
              <p className="text-sm text-slate-400">{t("purchases.page.noLines")}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {lines.map((line, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <select
                      value={line.variantId}
                      onChange={(e) => updateLine(i, { variantId: e.target.value })}
                      className={`${inputClassName} flex-1`}
                    >
                      {(productsQuery.data ?? []).map((p) => (
                        <option key={p.variant_id} value={p.variant_id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={line.qty}
                      onChange={(e) => updateLine(i, { qty: Number(e.target.value) })}
                      placeholder={t("purchases.page.qtyPlaceholder")}
                      className={`${inputClassName} w-20`}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.unitCostCents / 100}
                      onChange={(e) => updateLine(i, { unitCostCents: Math.round(Number(e.target.value) * 100) })}
                      placeholder={t("purchases.page.unitCostPlaceholder")}
                      className={`${inputClassName} w-28`}
                    />
                    <button onClick={() => removeLine(i)} className="text-slate-400 hover:text-red-600">
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={handleCreate}
              disabled={createPo.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {createPo.isPending ? t("common.saving") : t("purchases.page.createPo")}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="rounded-lg bg-slate-100 px-4 py-2.5 font-semibold text-slate-600 hover:bg-slate-200"
            >
              {t("purchases.page.close")}
            </button>
          </div>
          {createPo.isError && <p className="mt-2 text-sm text-red-600">{(createPo.error as Error).message}</p>}
        </PageCard>
      )}

      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder={t("purchases.page.searchPlaceholder")} />

        <DataTable<PurchaseOrderSummary>
          tint="amber"
          loading={purchasesQuery.isLoading}
          rows={rows}
          rowKey={(o) => o.id}
          emptyMessage={t("purchases.page.noPurchaseOrders")}
          columns={[
            {
              header: t("purchases.page.colReference"),
              render: (o) => <span className="font-semibold text-slate-900">{o.reference}</span>,
            },
            { header: t("purchases.page.supplier"), render: (o) => o.supplier_name },
            { header: t("purchases.page.colItems"), render: (o) => o.item_count },
            { header: t("common.total"), align: "right", render: (o) => formatMoney(o.total_cents) },
            { header: t("common.status"), render: (o) => <StatusPill status={o.status} /> },
            { header: t("purchases.page.colDate"), render: (o) => formatDate(o.created_at) },
            {
              header: "",
              align: "right",
              render: (o) =>
                o.status === "draft" ? (
                  <button
                    onClick={() => receivePo.mutate(o.id)}
                    disabled={receivePo.isPending}
                    className="font-medium text-emerald-600 hover:underline disabled:opacity-50"
                  >
                    {t("purchases.page.receive")}
                  </button>
                ) : null,
            },
          ]}
        />
      </PageCard>
    </div>
  );
}
