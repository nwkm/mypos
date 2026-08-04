import { describe, expect, it } from "vitest";
import { tileFor } from "./productTile";

describe("tileFor", () => {
  it("is deterministic for the same input", () => {
    const a = tileFor("Desk Lamp", "Furniture");
    const b = tileFor("Desk Lamp", "Furniture");
    expect(a).toEqual(b);
  });

  it("uses a known glyph for a recognized category", () => {
    expect(tileFor("Desk Lamp", "Furniture").glyph).toBe("💡");
  });

  it("falls back to the product's first letter for an unknown category", () => {
    expect(tileFor("Widget", "Mystery Category").glyph).toBe("W");
  });

  it("falls back to the product's first letter when there is no category", () => {
    expect(tileFor("Widget", null).glyph).toBe("W");
  });

  it("returns a tailwind background class", () => {
    expect(tileFor("Widget", null).bgClass).toMatch(/^bg-/);
  });
});
