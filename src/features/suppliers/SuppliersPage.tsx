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

function EditIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M14.2 3.8a1.5 1.5 0 0 1 2.12 2.12L7.5 14.7l-3 .8.8-3 8.9-8.7Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path
        d="M4 6h12M8 6V4.5A1.5 1.5 0 0 1 9.5 3h1A1.5 1.5 0 0 1 12 4.5V6m-6.5 0 .6 9a1.5 1.5 0 0 0 1.5 1.4h3.8a1.5 1.5 0 0 0 1.5-1.4l.6-9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
                <div className="flex items-center justify-end gap-3">
                  <button onClick={() => startEdit(s)} title="Edit" className="text-slate-400 hover:text-blue-600">
                    <EditIcon />
                  </button>
                  <button
                    onClick={() => setPendingDelete(s)}
                    title="Delete"
                    className="text-slate-400 hover:text-red-600"
                  >
                    <TrashIcon />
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
