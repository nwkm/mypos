import { useParams } from "@tanstack/react-router";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useT } from "../../i18n/useT";
import { useRequirePermission } from "./useRequirePermission";
import { EmployeeForm } from "./EmployeeForm";

export function EditEmployeePage() {
  const t = useT();
  const allowed = useRequirePermission("users.manage");
  const { userId } = useParams({ from: "/_app/employees/$userId/edit" });
  usePageHeader(t("auth.employeesPage.editTitle"));
  if (!allowed) return null;
  return <EmployeeForm userId={userId} />;
}
