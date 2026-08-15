import { useState } from "react";
import { Pencil } from "lucide-react";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { useCustomers } from "../customers/hooks";
import { useEmployees } from "../auth/employeesApi";
import { formatDateTime, formatMoney } from "../../lib/format";
import { useT } from "../../i18n/useT";

function PencilButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-slate-400 hover:text-slate-600"
    >
      <Pencil className="h-3.5 w-3.5" />
    </button>
  );
}

function toDatetimeLocal(millis: number): string {
  const d = new Date(millis);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(s: string): number | null {
  const ms = new Date(s).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function parsePriceInput(s: string): number | null {
  const dollars = parseFloat(s);
  if (Number.isNaN(dollars) || dollars < 0) return null;
  return Math.round(dollars * 100);
}

export function CustomerField({
  storeId,
  customerId,
  customerName,
  canEdit,
  onSave,
}: {
  storeId: string;
  customerId: string | null;
  customerName: string | null;
  canEdit: boolean;
  onSave: (customerId: string | null) => Promise<unknown>;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const customersQuery = useCustomers(storeId, query);

  if (!editing) {
    return (
      <span className="flex items-center gap-1">
        <span className="font-medium text-slate-900">{customerName ?? t("orders.page.walkIn")}</span>
        {canEdit && <PencilButton onClick={() => { setQuery(""); setEditing(true); }} />}
      </span>
    );
  }

  const options = [
    { id: "", label: t("orders.page.walkIn") },
    ...(customersQuery.data ?? []).map((c) => ({ id: c.id, label: c.name })),
  ];

  return (
    <SearchableSelect
      query={query}
      onQueryChange={setQuery}
      options={options}
      autoFocus
      emptyLabel={t("orders.detail.noResults")}
      placeholder={t("orders.detail.searchCustomer")}
      onCancel={() => setEditing(false)}
      onSelect={async (id) => {
        if (id === (customerId ?? "")) {
          setEditing(false);
          return;
        }
        await onSave(id || null);
        setEditing(false);
      }}
    />
  );
}

export function CashierField({
  cashierId,
  cashierName,
  canEdit,
  onSave,
}: {
  cashierId: string;
  cashierName: string;
  canEdit: boolean;
  onSave: (cashierId: string) => Promise<unknown>;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const employeesQuery = useEmployees();

  if (!editing) {
    return (
      <span className="flex items-center gap-1">
        <span className="font-medium text-slate-900">{cashierName}</span>
        {canEdit && <PencilButton onClick={() => { setQuery(""); setEditing(true); }} />}
      </span>
    );
  }

  const q = query.trim().toLowerCase();
  const options = (employeesQuery.data ?? [])
    .filter((u) => !q || u.display_name.toLowerCase().includes(q))
    .map((u) => ({ id: u.id, label: u.display_name }));

  return (
    <SearchableSelect
      query={query}
      onQueryChange={setQuery}
      options={options}
      autoFocus
      emptyLabel={t("orders.detail.noResults")}
      placeholder={t("orders.detail.searchCashier")}
      onCancel={() => setEditing(false)}
      onSelect={async (id) => {
        if (id === cashierId) {
          setEditing(false);
          return;
        }
        await onSave(id);
        setEditing(false);
      }}
    />
  );
}

export function DateField({
  value,
  canEdit,
  onSave,
}: {
  value: number;
  canEdit: boolean;
  onSave: (millis: number) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  if (!editing) {
    return (
      <span className="flex items-center gap-1">
        <span className="font-medium text-slate-900">{formatDateTime(value)}</span>
        {canEdit && <PencilButton onClick={() => { setDraft(toDatetimeLocal(value)); setEditing(true); }} />}
      </span>
    );
  }

  async function commit() {
    const ms = fromDatetimeLocal(draft);
    if (ms === null) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(ms);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <input
      type="datetime-local"
      autoFocus
      value={draft}
      disabled={saving}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit();
        if (e.key === "Escape") setEditing(false);
      }}
      onBlur={() => setEditing(false)}
      className="rounded border border-blue-300 px-1.5 py-0.5 text-sm outline-none focus:border-blue-500"
    />
  );
}

export function PaidField({
  paidCents,
  totalCents,
  canEdit,
  onSave,
}: {
  paidCents: number;
  totalCents: number;
  canEdit: boolean;
  onSave: (paidCents: number) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  if (!editing) {
    return (
      <span className="flex items-center gap-1">
        <span className="font-bold text-slate-900">{formatMoney(paidCents)}</span>
        {canEdit && (
          <PencilButton
            onClick={() => {
              setDraft((paidCents / 100).toFixed(2));
              setEditing(true);
            }}
          />
        )}
      </span>
    );
  }

  async function commit() {
    const cents = parsePriceInput(draft);
    if (cents === null || cents > totalCents) return;
    setSaving(true);
    try {
      await onSave(cents);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <input
      type="number"
      step="0.01"
      min="0"
      max={(totalCents / 100).toFixed(2)}
      autoFocus
      value={draft}
      disabled={saving}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit();
        if (e.key === "Escape") setEditing(false);
      }}
      onBlur={() => setEditing(false)}
      className="w-24 rounded border border-blue-300 px-1.5 py-0.5 text-right text-sm outline-none focus:border-blue-500"
    />
  );
}
