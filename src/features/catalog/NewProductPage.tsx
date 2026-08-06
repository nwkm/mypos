import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { ProductForm } from "./ProductForm";

export function NewProductPage() {
  const session = useAuthStore((s) => s.session);
  usePageHeader("New Product");

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-4xl">
        <ProductForm storeId={session.store_id} />
      </PageCard>
    </div>
  );
}
