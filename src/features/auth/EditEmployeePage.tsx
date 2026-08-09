import { useParams } from "@tanstack/react-router";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useT } from "../../i18n/useT";
import { EmployeeForm } from "./EmployeeForm";

export function EditEmployeePage() {
  const t = useT();
  const { userId } = useParams({ from: "/_app/employees/$userId/edit" });
  usePageHeader(t("auth.employeesPage.editTitle"));
  return <EmployeeForm userId={userId} />;
}
