function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

/** Human-readable order number derived from a sale's timestamp: ORD-YYYYMMDD-HHMM. */
export function formatOrderNumber(createdAtMillis: number): string {
  const d = new Date(createdAtMillis);
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}${pad(d.getMinutes())}`;
  return `ORD-${date}-${time}`;
}
