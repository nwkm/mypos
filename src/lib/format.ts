/** Formats integer cents as a `$`-prefixed decimal string, e.g. 1999 -> "$19.99". */
export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return `$${(cents / 100).toFixed(2)}`;
}

/** Formats a unix-millis timestamp as a short local date+time, e.g. "29 Jun, 00:18". */
export function formatDateTime(millis: number): string {
  const date = new Date(millis);
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Formats a unix-millis timestamp as a short local date, e.g. "29 Jun 2026". */
export function formatDate(millis: number): string {
  return new Date(millis).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
