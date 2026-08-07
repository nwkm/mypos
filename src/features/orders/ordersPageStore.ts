import { create } from "zustand";

interface OrdersPageState {
  page: number;
  setPage: (page: number) => void;
}

/** Remembers which page of the Orders table was showing, so returning from
 * an order's detail view lands back on the same page instead of page 1. */
export const useOrdersPageStore = create<OrdersPageState>((set) => ({
  page: 1,
  setPage: (page) => set({ page }),
}));
