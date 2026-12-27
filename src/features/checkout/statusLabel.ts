import type { TKey } from "../../i18n/useT";

export function statusLabel(status: string, t: (key: TKey) => string): string {
  if (status === "completed") return t("checkout.status.completed");
  if (status === "voided") return t("checkout.status.voided");
  if (status === "incomplete") return t("common.status.incomplete");
  return status.charAt(0).toUpperCase() + status.slice(1);
}
