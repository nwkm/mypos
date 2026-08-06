import type { ReactNode } from "react";
import { useEffect } from "react";
import { create } from "zustand";

interface PageHeaderState {
  title: string;
  actions: ReactNode | null;
  setHeader: (title: string, actions?: ReactNode) => void;
}

/** Lets each page declare the TopBar's title + action buttons without the
 * shell needing to know about every route. */
export const usePageHeaderStore = create<PageHeaderState>((set) => ({
  title: "",
  actions: null,
  setHeader: (title, actions = null) => set({ title, actions }),
}));

/** Call from a page component to set the shared TopBar's contents for as
 * long as that page is mounted. */
export function usePageHeader(title: string, actions?: ReactNode) {
  const setHeader = usePageHeaderStore((s) => s.setHeader);
  useEffect(() => {
    setHeader(title, actions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, actions]);
}
