import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CurrentSalePanel } from "./CurrentSalePanel";
import type { CartTotals } from "../../lib/ipc/bindings";
import type { CartLineItem } from "../../stores/cartStore";

const line: CartLineItem = {
  variantId: "v1",
  productName: "Widget",
  sku: "WID-1",
  unitPriceCents: 1000,
  qty: 1,
  discount: null,
};

const noopHandlers = {
  setQty: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  onOpenTender: vi.fn(),
};

function quote(overrides: Partial<CartTotals> = {}): CartTotals {
  return { subtotal_cents: 1000, discount_cents: 0, tax_cents: 0, total_cents: 1000, ...overrides };
}

describe("CurrentSalePanel tax display", () => {
  it("hides Subtotal and Tax and shows only Total when taxRatePct is 0", () => {
    render(
      <CurrentSalePanel
        lines={[line]}
        quote={quote({ tax_cents: 0, total_cents: 1000 })}
        taxRatePct={0}
        {...noopHandlers}
      />,
    );

    expect(screen.getByText("សរុប")).toBeInTheDocument();
    expect(screen.queryByText("សរុបរង")).not.toBeInTheDocument();
    expect(screen.queryByText("ពន្ធ")).not.toBeInTheDocument();
  });

  it("shows Subtotal, Tax, and Total when taxRatePct is nonzero", () => {
    render(
      <CurrentSalePanel
        lines={[line]}
        quote={quote({ tax_cents: 83, total_cents: 1083 })}
        taxRatePct={8.25}
        {...noopHandlers}
      />,
    );

    expect(screen.getByText("សរុបរង")).toBeInTheDocument();
    expect(screen.getByText("ពន្ធ")).toBeInTheDocument();
    expect(screen.getByText("សរុប")).toBeInTheDocument();
    expect(screen.getByText("$10.83")).toBeInTheDocument();
  });

  it("defaults to hiding tax lines when taxRatePct is not provided", () => {
    render(<CurrentSalePanel lines={[line]} quote={quote()} {...noopHandlers} />);

    expect(screen.queryByText("សរុបរង")).not.toBeInTheDocument();
    expect(screen.queryByText("ពន្ធ")).not.toBeInTheDocument();
  });
});
