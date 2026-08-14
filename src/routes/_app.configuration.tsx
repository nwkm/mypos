import { createFileRoute } from "@tanstack/react-router";
import { ConfigurationPage } from "../features/settings/ConfigurationPage";

export const Route = createFileRoute("/_app/configuration")({
  component: ConfigurationPage,
});
