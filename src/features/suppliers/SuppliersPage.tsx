import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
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
  const session = useAuthStore((s) => s.session);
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
    "Suppliers",
    <button
      onClick={() => {
        setForm(EMPTY_FORM);
        setPhoneError(null);
        setShowForm((v) => !v);
      }}
      className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
    >
      {showForm ? "Close" : "+ New Supplier"}
    </button>,
  );

  if (!session) return null;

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
      setPhoneError("Enter a valid Cambodian number: 0XX XXX XXX or 0XX XXX XXXX");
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
          <h2 className="mb-4 text-base font-semibold text-slate-900">{isEdit ? "Edit Supplier" : "New Supplier"}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Name">
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Contact name">
              <input
                value={form.contactName}
                onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Phone">
              <input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: formatKhPhoneInput(e.target.value) }))}
                placeholder="0XX XXX XXX"
                className={inputClassName}
              />
              {phoneError && <span className="text-xs text-red-600">{phoneError}</span>}
            </FormField>
            <FormField label="Email">
              <input
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Address" className="sm:col-span-2">
              <input
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>
          <button
            onClick={handleSubmit}
            disabled={mutation.isPending}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {mutation.isPending ? "Saving…" : isEdit ? "Save changes" : "Save supplier"}
          </button>
          {mutation.isError && <p className="mt-2 text-sm text-red-600">{(mutation.error as Error).message}</p>}
        </PageCard>
      )}

      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder="Search suppliers…" />

        <DataTable<SupplierWithCount>
          tint="emerald"
          loading={suppliersQuery.isLoading}
          rows={rows}
          rowKey={(s) => s.id}
          emptyMessage="No suppliers yet."
          columns={[
            { header: "Supplier", render: (s) => <span className="font-semibold text-slate-900">{s.name}</span> },
            { header: "Contact", render: (s) => s.contact_name ?? "—" },
            { header: "Phone", render: (s) => s.phone ?? "—" },
            { header: "Email", render: (s) => s.email ?? "—" },
            { header: "Products", render: (s) => s.product_count },
            {
              header: "Actions",
              align: "right",
              render: (s) => (
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => startEdit(s)}
                    className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => setPendingDelete(s)}
                    className="rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                  >
                    Delete
                  </button>
                </div>
              ),
            },
          ]}
        />
      </PageCard>

      {pendingDelete && (
        <ConfirmDialog
          title="Delete this supplier?"
          message={`This will remove ${pendingDelete.name} from your supplier list. This can't be undone.`}
          confirmLabel="Delete"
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
