import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { CustomerForm } from "./CustomerForm";
import { useT } from "../../i18n/useT";

export function NewCustomerPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  usePageHeader(t("customers.form.newTitle"));

  if (!session) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-2xl">
        <CustomerForm storeId={session.store_id} />
      </PageCard>
    </div>
  );
}
