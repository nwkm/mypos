import { describe, expect, it } from "vitest";
import { formatOrderNumber } from "./orderNumber";

describe("formatOrderNumber", () => {
  it("formats as ORD-YYYYMMDD-HHMM", () => {
    const ms = new Date(2026, 5, 28, 17, 31, 45).getTime();
    expect(formatOrderNumber(ms)).toBe("ORD-20260628-1731");
  });

  it("zero-pads single-digit month, day, hour, and minute", () => {
    const ms = new Date(2026, 0, 5, 9, 5, 0).getTime();
    expect(formatOrderNumber(ms)).toBe("ORD-20260105-0905");
  });
});
