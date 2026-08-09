import { useLocaleStore, type Locale } from "../stores/localeStore";
import { km } from "./locales/km";
import { en } from "./locales/en";

const dictionaries: Record<Locale, Record<string, string>> = { km, en };

export type TKey = keyof typeof km;

export function translate(locale: Locale, key: TKey, vars?: Record<string, string | number>): string {
  let str = dictionaries[locale][key] ?? km[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.split(`{${k}}`).join(String(v));
    }
  }
  return str;
}

/** Reactive translation hook: re-renders whenever the app locale changes. */
export function useT() {
  const locale = useLocaleStore((s) => s.locale);
  return (key: TKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
}
