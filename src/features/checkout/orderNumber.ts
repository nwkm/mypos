function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function datePart(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function timePart(d: Date): string {
  return `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Human-readable order number derived from a sale's timestamp: ORD-YYYYMMDD-HHMMSS. */
export function formatOrderNumber(createdAtMillis: number): string {
  const d = new Date(createdAtMillis);
  return `ORD-${datePart(d)}-${timePart(d)}`;
}

/** Human-readable invoice number derived from a sale's timestamp: INV-YYYYMMDD-HHMMSS. */
export function formatInvoiceNumber(createdAtMillis: number): string {
  const d = new Date(createdAtMillis);
  return `INV-${datePart(d)}-${timePart(d)}`;
}
