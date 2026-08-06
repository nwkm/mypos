import { useParams } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { CustomerForm } from "./CustomerForm";

export function EditCustomerPage() {
  const session = useAuthStore((s) => s.session);
  const { customerId } = useParams({ from: "/_app/customers/$customerId/edit" });
  usePageHeader("Edit Customer");

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-2xl">
        <CustomerForm storeId={session.store_id} customerId={customerId} />
      </PageCard>
    </div>
  );
}
