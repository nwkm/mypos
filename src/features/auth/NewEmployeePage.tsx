import { usePageHeader } from "../../stores/pageHeaderStore";
import { EmployeeForm } from "./EmployeeForm";

export function NewEmployeePage() {
  usePageHeader("Create account");
  return <EmployeeForm />;
}
