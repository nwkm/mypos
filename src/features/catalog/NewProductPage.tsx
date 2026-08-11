import { useSearch } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { ProductForm } from "./ProductForm";
import { useT } from "../../i18n/useT";

export function NewProductPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const { barcode } = useSearch({ from: "/_app/products/new" });
  usePageHeader(t("catalog.products.newTitle"));

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-6xl">
        <ProductForm storeId={session.store_id} initialBarcode={barcode} />
      </PageCard>
    </div>
  );
}
