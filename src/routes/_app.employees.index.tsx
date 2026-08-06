import { createFileRoute } from "@tanstack/react-router";
import { EmployeesPage } from "../features/auth/EmployeesPage";

export const Route = createFileRoute("/_app/employees/")({
  component: EmployeesPage,
});
