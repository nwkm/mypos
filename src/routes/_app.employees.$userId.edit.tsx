import { createFileRoute } from "@tanstack/react-router";
import { EditEmployeePage } from "../features/auth/EditEmployeePage";

export const Route = createFileRoute("/_app/employees/$userId/edit")({
  component: EditEmployeePage,
});
