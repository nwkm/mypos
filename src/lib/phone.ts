/** Matches Cambodian phone numbers in the display format `0XX XXX XXX` or
 * `0XX XXX XXXX` (8 or 9 digits total, always starting with 0). */
export const KH_PHONE_PATTERN = /^0\d{2} \d{3} \d{3,4}$/;

/** Reformats raw digits into `0XX XXX XXX` / `0XX XXX XXXX` as the user
 * types, so the field always displays the Cambodian grouping. */
export function formatKhPhoneInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  const parts = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 10)].filter(Boolean);
  return parts.join(" ");
}

export function isValidKhPhone(value: string): boolean {
  return KH_PHONE_PATTERN.test(value);
}
