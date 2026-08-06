import { describe, expect, it } from "vitest";
import { formatInvoiceNumber, formatOrderNumber } from "./orderNumber";

describe("formatOrderNumber", () => {
  it("formats as ORD-YYYYMMDD-HHMMSS", () => {
    const ms = new Date(2026, 5, 28, 17, 31, 45).getTime();
    expect(formatOrderNumber(ms)).toBe("ORD-20260628-173145");
  });

  it("zero-pads single-digit month, day, hour, minute, and second", () => {
    const ms = new Date(2026, 0, 5, 9, 5, 3).getTime();
    expect(formatOrderNumber(ms)).toBe("ORD-20260105-090503");
  });
});

describe("formatInvoiceNumber", () => {
  it("formats as INV-YYYYMMDD-HHMMSS", () => {
    const ms = new Date(2026, 5, 28, 17, 31, 45).getTime();
    expect(formatInvoiceNumber(ms)).toBe("INV-20260628-173145");
  });

  it("zero-pads single-digit month, day, hour, minute, and second", () => {
    const ms = new Date(2026, 0, 5, 9, 5, 3).getTime();
    expect(formatInvoiceNumber(ms)).toBe("INV-20260105-090503");
  });
});
