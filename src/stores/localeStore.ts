import { create } from "zustand";

const STORAGE_KEY = "pos.locale";

export type Locale = "km" | "en";

function readPersisted(): Locale {
  if (typeof window === "undefined") return "km";
  return window.localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "km";
}

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

/** UI language, persisted to localStorage so the choice survives an app
 * restart. Khmer ("km") is the default. */
export const useLocaleStore = create<LocaleState>((set) => ({
  locale: readPersisted(),
  setLocale: (locale) => {
    window.localStorage.setItem(STORAGE_KEY, locale);
    set({ locale });
  },
}));
