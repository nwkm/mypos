import { createFileRoute } from "@tanstack/react-router";
import { NewProductPage } from "../features/catalog/NewProductPage";

export const Route = createFileRoute("/_app/products/new")({
  validateSearch: (search: Record<string, unknown>) => ({
    barcode: typeof search.barcode === "string" ? search.barcode : undefined,
  }),
  component: NewProductPage,
});
