import { useLocaleStore } from "../stores/localeStore";

/** Formats integer cents as a `$`-prefixed decimal string, e.g. 1999 -> "$19.99". */
export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return `$${(cents / 100).toFixed(2)}`;
}

function intlLocale(): string {
  return useLocaleStore.getState().locale === "km" ? "km-KH" : "en-US";
}

/** Formats a unix-millis timestamp as a short date+time in the app's language, e.g. "29 Jun, 00:18". */
export function formatDateTime(millis: number): string {
  const date = new Date(millis);
  return date.toLocaleString(intlLocale(), {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Formats a unix-millis timestamp as a short date in the app's language, e.g. "29 Jun 2026". */
export function formatDate(millis: number): string {
  return new Date(millis).toLocaleDateString(intlLocale(), {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
