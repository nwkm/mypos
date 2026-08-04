const TILE_COLORS = [
  "bg-sky-100",
  "bg-emerald-100",
  "bg-amber-100",
  "bg-rose-100",
  "bg-violet-100",
  "bg-teal-100",
] as const;

const CATEGORY_GLYPHS: Record<string, string> = {
  electronics: "📷",
  furniture: "💡",
  kitchen: "🍽️",
  sports: "⚽",
  beauty: "🧴",
  beverages: "🥤",
  snacks: "🍿",
  bakery: "🥐",
  dairy: "🥛",
  household: "🧻",
};

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export interface ProductTile {
  bgClass: string;
  glyph: string;
}

/** Deterministic placeholder "picture" for a product card: same input always yields the same tile. */
export function tileFor(name: string, categoryName: string | null): ProductTile {
  const seed = `${categoryName ?? ""}:${name}`;
  const bgClass = TILE_COLORS[hashString(seed) % TILE_COLORS.length];
  const categoryKey = categoryName?.trim().toLowerCase() ?? "";
  const glyph = CATEGORY_GLYPHS[categoryKey] ?? name.trim().charAt(0).toUpperCase() ?? "?";
  return { bgClass, glyph };
}
