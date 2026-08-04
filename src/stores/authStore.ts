import { create } from "zustand";
import type { SessionInfo } from "../lib/ipc/bindings";

interface AuthState {
  session: SessionInfo | null;
  setSession: (session: SessionInfo | null) => void;
}

/** In-memory only — mirrors the Rust side's session, which also lives only
 * in memory and is lost on app restart (by design: re-login each launch). */
export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  setSession: (session) => set({ session }),
}));
