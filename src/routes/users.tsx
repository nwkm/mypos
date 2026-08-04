import { createFileRoute } from "@tanstack/react-router";
import { UsersPage } from "../features/auth/UsersPage";

export const Route = createFileRoute("/users")({
  component: UsersPage,
});
