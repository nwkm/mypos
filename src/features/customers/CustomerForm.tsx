import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { FormField, inputClassName, textareaClassName } from "../../components/ui/FormField";
import { formatKhPhoneInput, isValidKhPhone } from "../../lib/phone";
import { useCreateCustomer, useCustomer, useUpdateCustomer } from "./hooks";
import { useStoreConfig } from "../settings/hooks";
import { useT } from "../../i18n/useT";

export function CustomerForm({ storeId, customerId }: { storeId: string; customerId?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const config = useStoreConfig();
  const isEdit = !!customerId;

  const createCustomer = useCreateCustomer(storeId);
  const updateCustomer = useUpdateCustomer(storeId);
  const customerQuery = useCustomer(customerId);
  const mutation = isEdit ? updateCustomer : createCustomer;

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");

  // Prefill from the loaded customer once, computed during render (rather
  // than an effect) so the form shows data on the same paint it arrives.
  const [prefilledFor, setPrefilledFor] = useState<string | undefined>(undefined);
  const customer = customerQuery.data;
  if (customer && prefilledFor !== customerId) {
    setPrefilledFor(customerId);
    setName(customer.name);
    setPhone(customer.phone ?? "");
    setEmail(customer.email ?? "");
    setNotes(customer.notes ?? "");
  }

  if (isEdit && customerQuery.isLoading) {
    return <p className="text-sm text-slate-400">{t("customers.form.loadingCustomer")}</p>;
  }

  async function handleSubmit() {
    if (!name.trim()) return;
    if (phone.trim() && !isValidKhPhone(phone.trim())) {
      setPhoneError(t("customers.form.invalidPhone"));
      return;
    }
    setPhoneError(null);

    if (customerId) {
      await updateCustomer.mutateAsync({
        customerId,
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        notes: notes.trim() || null,
      });
    } else {
      await createCustomer.mutateAsync({
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        notes: notes.trim() || null,
      });
    }
    navigate({ to: "/customers" });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
    >
      <FormField label={t("common.name")}>
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClassName} />
      </FormField>
      <FormField label={t("common.phone")}>
        <input
          value={phone}
          onChange={(e) => setPhone(formatKhPhoneInput(e.target.value))}
          placeholder="0XX XXX XXX"
          className={inputClassName}
        />
        {phoneError && <span className="text-xs text-red-600">{phoneError}</span>}
      </FormField>
      {config.customersShowEmail && (
        <FormField label={t("common.email")}>
          <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputClassName} />
        </FormField>
      )}
      <FormField label={t("customers.form.notes")} className="sm:col-span-2">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={textareaClassName} />
      </FormField>

      <div className="flex items-center gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {mutation.isPending
            ? t("common.saving")
            : isEdit
              ? t("customers.form.saveChanges")
              : t("customers.form.createCustomer")}
        </button>
        <button
          type="button"
          onClick={() => navigate({ to: "/customers" })}
          className="rounded-lg px-5 py-2.5 font-semibold text-slate-500 hover:bg-slate-100"
        >
          {t("common.cancel")}
        </button>
        {mutation.isError && <p className="ml-2 text-sm text-red-600">{(mutation.error as Error).message}</p>}
      </div>
    </form>
  );
}
