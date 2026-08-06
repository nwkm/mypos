import { createFileRoute } from "@tanstack/react-router";
import { EditProductPage } from "../features/catalog/EditProductPage";

export const Route = createFileRoute("/_app/products/$productId/edit")({
  component: EditProductPage,
});
