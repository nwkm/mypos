import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigurationPage } from "./ConfigurationPage";
import { useAuthStore } from "../../stores/authStore";
import { useLocaleStore } from "../../stores/localeStore";
import type { SessionInfo, StoreSetting } from "../../lib/ipc/bindings";

vi.mock("../auth/useRequirePermission", () => ({
  useRequirePermission: () => true,
}));

vi.mock("./api", () => ({
  settingsApi: {
    list: vi.fn(),
    update: vi.fn(),
  },
  storeProfileApi: { update: vi.fn(), saveLogo: vi.fn() },
  adminDataApi: {
    suggestedExportFilename: vi.fn(),
    exportAll: vi.fn(),
    previewImport: vi.fn(),
    importAll: vi.fn(),
    relaunch: vi.fn(),
    syncToNeon: vi.fn(),
  },
}));

import { settingsApi } from "./api";

const session: SessionInfo = {
  user: {
    id: "u1",
    store_id: "store-1",
    display_name: "Admin",
    role_id: "r1",
    active: true,
    email: null,
    phone: null,
    username: null,
    employee_code: null,
    hire_date: null,
    manager_id: null,
    updated_at: 0,
    version: 1,
    deleted: false,
  },
  role: { id: "r1", name: "Admin", permissions: ["config.manage"] },
  store_id: "store-1",
  terminal_id: "t1",
};

/** Renders the page and waits for the initial settings fetch to resolve (and
 * its sync-to-state effect to run), so tests that then edit the tax field
 * aren't racing that effect and having their edit clobbered. */
async function renderPage(initialSettings: StoreSetting[] = []) {
  vi.mocked(settingsApi.list).mockResolvedValue(initialSettings);
  vi.mocked(settingsApi.update).mockResolvedValue(null);
  useAuthStore.setState({ session });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ConfigurationPage />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(queryClient.getQueryState(["storeSettings", session.store_id])?.status).toBe("success"),
  );
}

describe("ConfigurationPage tax rate field", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ session: null });
  });

  it("defaults to 0 when no tax rate setting exists", async () => {
    await renderPage([]);
    expect(screen.getByDisplayValue("0")).toBeInTheDocument();
  });

  it("loads an existing tax rate from settings", async () => {
    await renderPage([{ key: "terminal.tax_rate_pct", value: "8.25" }]);
    expect(screen.getByDisplayValue("8.25")).toBeInTheDocument();
  });

  it("clamps an out-of-range value down to 100 on blur and saves it", async () => {
    await renderPage([]);
    const input = screen.getByDisplayValue("0");
    fireEvent.change(input, { target: { value: "150" } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(settingsApi.update).toHaveBeenCalledWith("store-1", "terminal.tax_rate_pct", "100"),
    );
    expect(input).toHaveValue(100);
  });

  it("clamps a negative value up to 0 on blur and saves it", async () => {
    await renderPage([]);
    const input = screen.getByDisplayValue("0");
    fireEvent.change(input, { target: { value: "-5" } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(settingsApi.update).toHaveBeenCalledWith("store-1", "terminal.tax_rate_pct", "0"),
    );
  });

  it("saves a valid in-range value unchanged", async () => {
    await renderPage([]);
    const input = screen.getByDisplayValue("0");
    fireEvent.change(input, { target: { value: "10" } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(settingsApi.update).toHaveBeenCalledWith("store-1", "terminal.tax_rate_pct", "10"),
    );
  });
});

describe("ConfigurationPage invoice options", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ session: null });
  });

  it("saves invoice.show_tax_rate when the Invoice toggle is switched off", async () => {
    useLocaleStore.setState({ locale: "en" });
    await renderPage([]);
    const section = screen.getByRole("heading", { name: "Invoice" }).parentElement as HTMLElement;
    fireEvent.click(within(section).getByRole("switch"));
    await waitFor(() =>
      expect(settingsApi.update).toHaveBeenCalledWith("store-1", "invoice.show_tax_rate", "false"),
    );
  });
});
