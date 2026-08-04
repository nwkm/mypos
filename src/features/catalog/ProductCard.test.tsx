import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ProductCard } from "./ProductCard";
import type { ProductSearchResult } from "../../lib/ipc/bindings";

const baseProduct: ProductSearchResult = {
  variant_id: "v1",
  product_id: "p1",
  product_name: "Desk Lamp",
  sku: "SKU-1042",
  price_cents: 139900,
  category_name: "Furniture",
  qty_on_hand: 80,
};

describe("ProductCard", () => {
  it("renders name, sku, price, and stock", () => {
    render(<ProductCard product={baseProduct} onSelect={() => {}} />);
    expect(screen.getByText("Desk Lamp")).toBeInTheDocument();
    expect(screen.getByText("SKU-1042")).toBeInTheDocument();
    expect(screen.getByText("$1399.00")).toBeInTheDocument();
    expect(screen.getByText("80 in stock")).toBeInTheDocument();
  });

  it("calls onSelect with the product when clicked", () => {
    const onSelect = vi.fn();
    render(<ProductCard product={baseProduct} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith(baseProduct);
  });

  it("is disabled when there is no price", () => {
    render(<ProductCard product={{ ...baseProduct, price_cents: null }} onSelect={() => {}} />);
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.getByText("No price")).toBeInTheDocument();
  });
});
