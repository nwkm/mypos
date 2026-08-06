import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { CustomerForm } from "./CustomerForm";

export function NewCustomerPage() {
  const session = useAuthStore((s) => s.session);
  usePageHeader("Create account");

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-2xl">
        <CustomerForm storeId={session.store_id} />
      </PageCard>
    </div>
  );
}
