import { useCategories } from "./hooks";
import { useT } from "../../i18n/useT";

export function CategorySelect({
  storeId,
  value,
  onChange,
}: {
  storeId: string | undefined;
  value: string | null;
  onChange: (categoryId: string | null) => void;
}) {
  const t = useT();
  const categoriesQuery = useCategories(storeId);

  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
      className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    >
      <option value="">{t("catalog.select.all")}</option>
      {(categoriesQuery.data ?? []).map((category) => (
        <option key={category.id} value={category.id}>
          {category.name}
        </option>
      ))}
    </select>
  );
}
