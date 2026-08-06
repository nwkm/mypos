import { beforeEach, describe, expect, it } from "vitest";
import { useUiStore } from "./uiStore";

describe("useUiStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useUiStore.setState({ sidebarCollapsed: false });
  });

  it("toggles collapsed state", () => {
    expect(useUiStore.getState().sidebarCollapsed).toBe(false);
    useUiStore.getState().toggleSidebar();
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
    useUiStore.getState().toggleSidebar();
    expect(useUiStore.getState().sidebarCollapsed).toBe(false);
  });

  it("persists the collapsed state to localStorage", () => {
    useUiStore.getState().toggleSidebar();
    expect(window.localStorage.getItem("pos.sidebarCollapsed")).toBe("1");
    useUiStore.getState().toggleSidebar();
    expect(window.localStorage.getItem("pos.sidebarCollapsed")).toBe("0");
  });
});
