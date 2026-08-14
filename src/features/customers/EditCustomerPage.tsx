import { useParams } from "@tanstack/react-router";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { CustomerForm } from "./CustomerForm";
import { useT } from "../../i18n/useT";

export function EditCustomerPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("customers.manage");
  const { customerId } = useParams({ from: "/_app/customers/$customerId/edit" });
  usePageHeader(t("customers.form.editTitle"));

  if (!session || !allowed) return null;

  return (
    <div className="p-6">
      <PageCard className="max-w-2xl">
        <CustomerForm storeId={session.store_id} customerId={customerId} />
      </PageCard>
    </div>
  );
}
