import { usePageHeader } from "../../stores/pageHeaderStore";
import { useT } from "../../i18n/useT";
import { useRequirePermission } from "./useRequirePermission";
import { EmployeeForm } from "./EmployeeForm";

export function NewEmployeePage() {
  const t = useT();
  const allowed = useRequirePermission("users.manage");
  usePageHeader(t("auth.employeesPage.newTitle"));
  if (!allowed) return null;
  return <EmployeeForm />;
}
