import { usePageHeader } from "../../stores/pageHeaderStore";
import { useT } from "../../i18n/useT";
import { EmployeeForm } from "./EmployeeForm";

export function NewEmployeePage() {
  const t = useT();
  usePageHeader(t("auth.employeesPage.newTitle"));
  return <EmployeeForm />;
}
