import { useState } from "react";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { FormField, inputClassName, textareaClassName } from "../../components/ui/FormField";
import { useCategoriesWithCounts, useCreateCategory, useUpdateCategory } from "./hooks";
import type { CategoryWithCount } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

interface CategoryFormState {
  id: string | null;
  name: string;
  icon: string;
  description: string;
}

const EMPTY_FORM: CategoryFormState = { id: null, name: "", icon: "", description: "" };

export function CategoriesPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("catalog.manage");
  usePageHeader(t("catalog.categories.title"));

  const categoriesQuery = useCategoriesWithCounts(session?.store_id);
  const createCategory = useCreateCategory(session?.store_id);
  const updateCategory = useUpdateCategory(session?.store_id);

  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const isEdit = form.id !== null;
  const mutation = isEdit ? updateCategory : createCategory;

  if (!session || !allowed) return null;

  function startEdit(c: CategoryWithCount) {
    setForm({ id: c.id, name: c.name, icon: c.icon ?? "", description: c.description ?? "" });
  }

  async function handleSubmit() {
    if (!form.name.trim()) return;

    if (form.id) {
      await updateCategory.mutateAsync({
        categoryId: form.id,
        name: form.name.trim(),
        icon: form.icon.trim() || null,
        description: form.description.trim() || null,
      });
    } else {
      await createCategory.mutateAsync({
        name: form.name.trim(),
        icon: form.icon.trim() || null,
        description: form.description.trim() || null,
      });
    }
    setForm(EMPTY_FORM);
  }

  return (
    <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-[1fr_320px]">
      <PageCard>
        <h2 className="mb-4 text-base font-semibold text-slate-900">{t("catalog.categories.allCategories")}</h2>
        {categoriesQuery.isLoading ? (
          <p className="text-sm text-slate-400">{t("catalog.categories.loading")}</p>
        ) : (categoriesQuery.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-400">{t("catalog.categories.noCategories")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(categoriesQuery.data ?? []).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">{c.icon || "🏷️"}</span>
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">
                      {t("catalog.categories.productCount", { count: c.product_count })}
                    </p>
                  </div>
                </div>
                <button onClick={() => startEdit(c)} className="text-sm font-medium text-blue-600 hover:underline">
                  {t("common.edit")}
                </button>
              </div>
            ))}
          </div>
        )}
      </PageCard>

      <PageCard>
        <h2 className="mb-4 text-base font-semibold text-slate-900">
          {isEdit ? t("catalog.categories.editCategory") : t("catalog.categories.addCategory")}
        </h2>
        <div className="flex flex-col gap-4">
          <FormField label={t("common.name")}>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className={inputClassName}
            />
          </FormField>
          <FormField label={t("catalog.categories.iconLabel")}>
            <input
              value={form.icon}
              onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
              placeholder="🛒"
              className={inputClassName}
            />
            <span className="text-xs text-slate-400">{t("catalog.categories.iconHint")}</span>
          </FormField>
          <FormField label={t("catalog.form.description")}>
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
              className={textareaClassName}
            />
          </FormField>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSubmit}
              disabled={mutation.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {mutation.isPending ? t("common.saving") : isEdit ? t("catalog.form.saveChanges") : t("catalog.categories.add")}
            </button>
            {isEdit && (
              <button
                type="button"
                onClick={() => setForm(EMPTY_FORM)}
                className="rounded-lg px-4 py-2.5 font-semibold text-slate-500 hover:bg-slate-100"
              >
                {t("common.cancel")}
              </button>
            )}
          </div>
          {mutation.isError && <p className="text-sm text-red-600">{(mutation.error as Error).message}</p>}
        </div>
      </PageCard>
    </div>
  );
}
