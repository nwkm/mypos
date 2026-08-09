/** Ties a Khmer and an English dictionary to the same key set at compile time. */
export function defineDict<T extends Record<string, string>>(dict: { km: T; en: T }): { km: T; en: T } {
  return dict;
}
