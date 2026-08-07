import { useParams } from "@tanstack/react-router";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { EmployeeForm } from "./EmployeeForm";

export function EditEmployeePage() {
  const { userId } = useParams({ from: "/_app/employees/$userId/edit" });
  usePageHeader("Edit account");
  return <EmployeeForm userId={userId} />;
}
