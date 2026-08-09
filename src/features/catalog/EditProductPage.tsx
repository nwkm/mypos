import { useParams } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { ProductForm } from "./ProductForm";
import { useT } from "../../i18n/useT";

export function EditProductPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const { productId } = useParams({ from: "/_app/products/$productId/edit" });
  usePageHeader(t("catalog.products.editTitle"));

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-4xl">
        <ProductForm storeId={session.store_id} productId={productId} />
      </PageCard>
    </div>
  );
}
