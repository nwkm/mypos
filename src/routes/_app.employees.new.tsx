import { createFileRoute } from "@tanstack/react-router";
import { NewEmployeePage } from "../features/auth/NewEmployeePage";

export const Route = createFileRoute("/_app/employees/new")({
  component: NewEmployeePage,
});
