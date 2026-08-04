import { create } from "zustand";
import type { Discount, ProductSearchResult } from "../lib/ipc/bindings";

export interface CartLineItem {
  variantId: string;
  productName: string;
  sku: string;
  unitPriceCents: number;
  qty: number;
  discount: Discount | null;
}

interface CartState {
  lines: CartLineItem[];
  addItem: (result: ProductSearchResult) => void;
  removeItem: (variantId: string) => void;
  setQty: (variantId: string, qty: number) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  lines: [],

  addItem: (result) =>
    set((state) => {
      if (result.price_cents === null) return state;
      const existing = state.lines.find((l) => l.variantId === result.variant_id);
      if (existing) {
        return {
          lines: state.lines.map((l) =>
            l.variantId === result.variant_id ? { ...l, qty: l.qty + 1 } : l,
          ),
        };
      }
      return {
        lines: [
          ...state.lines,
          {
            variantId: result.variant_id,
            productName: result.product_name,
            sku: result.sku,
            unitPriceCents: result.price_cents,
            qty: 1,
            discount: null,
          },
        ],
      };
    }),

  removeItem: (variantId) =>
    set((state) => ({ lines: state.lines.filter((l) => l.variantId !== variantId) })),

  setQty: (variantId, qty) =>
    set((state) => ({
      lines:
        qty <= 0
          ? state.lines.filter((l) => l.variantId !== variantId)
          : state.lines.map((l) => (l.variantId === variantId ? { ...l, qty } : l)),
    })),

  clear: () => set({ lines: [] }),
}));
