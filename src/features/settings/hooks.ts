import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../../stores/authStore";
import { adminDataApi, settingsApi, storeProfileApi } from "./api";

export function useStoreSettings(storeId: string | undefined) {
  return useQuery({
    queryKey: ["storeSettings", storeId],
    queryFn: () => settingsApi.list(storeId as string),
    enabled: !!storeId,
  });
}

export function useUpdateStoreSetting(storeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { key: string; value: string }) =>
      settingsApi.update(storeId as string, input.key, input.value),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["storeSettings", storeId] }),
  });
}

export interface StoreConfig {
  productShowTaxRate: boolean;
  productShowDescription: boolean;
  productShowActiveColumn: boolean;
  terminalShowCardPayment: boolean;
  terminalTaxRatePct: number;
  terminalShowShiftTime: boolean;
  customersShowLoyalty: boolean;
  customersShowEmail: boolean;
  invoiceShowTaxRate: boolean;
}

/** Absence of a key means "shown" — existing stores behave exactly as
 * before this feature existed until an admin explicitly hides something. */
export function useStoreConfig(): StoreConfig {
  const session = useAuthStore((s) => s.session);
  const settingsQuery = useStoreSettings(session?.store_id);
  const values = new Map((settingsQuery.data ?? []).map((s) => [s.key, s.value]));
  const shown = (key: string) => values.get(key) !== "false";

  const rawTaxRate = Number(values.get("terminal.tax_rate_pct") ?? "0");
  const terminalTaxRatePct = Number.isFinite(rawTaxRate) ? Math.min(100, Math.max(0, rawTaxRate)) : 0;

  return {
    productShowTaxRate: shown("product.show_tax_rate"),
    productShowDescription: shown("product.show_description"),
    productShowActiveColumn: shown("product.show_active_column"),
    terminalShowCardPayment: shown("terminal.show_card_payment"),
    terminalTaxRatePct,
    terminalShowShiftTime: shown("terminal.show_shift_time"),
    customersShowLoyalty: shown("customers.show_loyalty"),
    customersShowEmail: shown("customers.show_email"),
    invoiceShowTaxRate: shown("invoice.show_tax_rate"),
  };
}

export function useExportAllData() {
  return useMutation({ mutationFn: (destPath: string) => adminDataApi.exportAll(destPath) });
}

export function usePreviewImport() {
  return useMutation({ mutationFn: (zipPath: string) => adminDataApi.previewImport(zipPath) });
}

export function useImportAllData() {
  return useMutation({
    mutationFn: (input: { zipPath: string; confirmPhrase: string }) =>
      adminDataApi.importAll(input.zipPath, input.confirmPhrase),
  });
}

export function useSyncToNeon() {
  return useMutation({ mutationFn: () => adminDataApi.syncToNeon() });
}

export function useUpdateStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: storeProfileApi.update,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["store", "default"] }),
  });
}

export function useSaveStoreLogo() {
  return useMutation({
    mutationFn: (input: { filename: string; bytes: number[] }) =>
      storeProfileApi.saveLogo(input.filename, input.bytes),
  });
}
