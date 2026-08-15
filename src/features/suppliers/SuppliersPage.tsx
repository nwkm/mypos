import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { FormField, inputClassName } from "../../components/ui/FormField";
import { formatKhPhoneInput, isValidKhPhone } from "../../lib/phone";
import { useCreateSupplier, useDeleteSupplier, useSuppliers, useUpdateSupplier } from "./hooks";
import type { SupplierWithCount } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

interface SupplierFormState {
  id: string | null;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
}

const EMPTY_FORM: SupplierFormState = { id: null, name: "", contactName: "", phone: "", email: "", address: "" };

export function SuppliersPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("purchasing.manage");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SupplierFormState>(EMPTY_FORM);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<SupplierWithCount | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const suppliersQuery = useSuppliers(session?.store_id);
  const createSupplier = useCreateSupplier(session?.store_id);
  const updateSupplier = useUpdateSupplier(session?.store_id);
  const deleteSupplier = useDeleteSupplier(session?.store_id);

  const isEdit = form.id !== null;
  const mutation = isEdit ? updateSupplier : createSupplier;

  usePageHeader(
    t("suppliers.page.title"),
    showForm ? null : (
      <button
        onClick={() => {
          setForm(EMPTY_FORM);
          setPhoneError(null);
          setShowForm(true);
        }}
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        {t("suppliers.page.newSupplier")}
      </button>
    ),
  );

  if (!session || !allowed) return null;

  const q = debouncedQuery.trim().toLowerCase();
  const rows = (suppliersQuery.data ?? []).filter((s) => {
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.contact_name ?? "").toLowerCase().includes(q) ||
      (s.phone ?? "").toLowerCase().includes(q) ||
      (s.email ?? "").toLowerCase().includes(q)
    );
  });

  function startEdit(s: SupplierWithCount) {
    setForm({
      id: s.id,
      name: s.name,
      contactName: s.contact_name ?? "",
      phone: s.phone ?? "",
      email: s.email ?? "",
      address: s.address ?? "",
    });
    setPhoneError(null);
    setShowForm(true);
  }

  async function handleSubmit() {
    if (!form.name.trim()) return;
    if (form.phone.trim() && !isValidKhPhone(form.phone.trim())) {
      setPhoneError(t("suppliers.page.invalidPhone"));
      return;
    }
    setPhoneError(null);

    if (form.id) {
      await updateSupplier.mutateAsync({
        supplierId: form.id,
        name: form.name.trim(),
        contactName: form.contactName.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
      });
    } else {
      await createSupplier.mutateAsync({
        name: form.name.trim(),
        contactName: form.contactName.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
      });
    }
    setForm(EMPTY_FORM);
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      {showForm && (
        <PageCard>
          <h2 className="mb-4 text-base font-semibold text-slate-900">
            {isEdit ? t("suppliers.page.editTitle") : t("suppliers.page.newTitle")}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label={t("common.name")}>
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t("suppliers.page.contactName")}>
              <input
                value={form.contactName}
                onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t("common.phone")}>
              <input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: formatKhPhoneInput(e.target.value) }))}
                placeholder="0XX XXX XXX"
                className={inputClassName}
              />
              {phoneError && <span className="text-xs text-red-600">{phoneError}</span>}
            </FormField>
            <FormField label={t("common.email")}>
              <input
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t("suppliers.page.address")} className="sm:col-span-2">
              <input
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={handleSubmit}
              disabled={mutation.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {mutation.isPending ? t("common.saving") : isEdit ? t("common.save") : t("suppliers.page.saveSupplier")}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="rounded-lg bg-slate-100 px-4 py-2.5 font-semibold text-slate-600 hover:bg-slate-200"
            >
              {t("suppliers.page.close")}
            </button>
          </div>
          {mutation.isError && <p className="mt-2 text-sm text-red-600">{(mutation.error as Error).message}</p>}
        </PageCard>
      )}

      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder={t("suppliers.page.searchPlaceholder")} />

        <DataTable<SupplierWithCount>
          tint="emerald"
          loading={suppliersQuery.isLoading}
          rows={rows}
          rowKey={(s) => s.id}
          emptyMessage={t("suppliers.page.noSuppliers")}
          columns={[
            {
              header: t("suppliers.page.colSupplier"),
              render: (s) => <span className="font-semibold text-slate-900">{s.name}</span>,
            },
            { header: t("suppliers.page.colContact"), render: (s) => s.contact_name ?? "—" },
            { header: t("common.phone"), render: (s) => s.phone ?? "—" },
            { header: t("common.email"), render: (s) => s.email ?? "—" },
            { header: t("suppliers.page.colProducts"), render: (s) => s.product_count },
            {
              header: t("common.actions"),
              align: "right",
              render: (s) => (
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => startEdit(s)}
                    className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                  >
                    {t("common.edit")}
                  </button>
                  <button
                    onClick={() => setPendingDelete(s)}
                    className="rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                  >
                    {t("common.delete")}
                  </button>
                </div>
              ),
            },
          ]}
        />
      </PageCard>

      {pendingDelete && (
        <ConfirmDialog
          title={t("suppliers.page.deleteTitle")}
          message={t("suppliers.page.deleteMessage", { name: pendingDelete.name })}
          confirmLabel={t("common.delete")}
          pending={deleteSupplier.isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={async () => {
            await deleteSupplier.mutateAsync(pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
