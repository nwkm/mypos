import { describe, expect, it, vi } from "vitest";
import { assetUrl, initAssetUrl } from "./assetUrl";

vi.mock("@tauri-apps/api/core", () => ({ convertFileSrc: (path: string) => `asset://${path}` }));
vi.mock("@tauri-apps/api/path", () => ({ appDataDir: async () => "/data/app" }));

describe("assetUrl", () => {
  it("resolves a stored relative path against the app data directory", async () => {
    await initAssetUrl();
    expect(assetUrl("product_images/a.png")).toBe("asset:///data/app/product_images/a.png");
  });
});
