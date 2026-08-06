import { create } from "zustand";

const STORAGE_KEY = "pos.sidebarCollapsed";

function readPersisted(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

interface UiState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

/** Sidebar collapse state, persisted to localStorage so the choice survives
 * an app restart (unlike auth session, which intentionally doesn't). */
export const useUiStore = create<UiState>((set, get) => ({
  sidebarCollapsed: readPersisted(),
  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    set({ sidebarCollapsed: next });
  },
}));
