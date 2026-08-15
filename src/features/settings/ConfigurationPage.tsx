import { useState } from "react";
import { save, open } from "@tauri-apps/plugin-dialog";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { Toggle } from "../../components/ui/Toggle";
import { ScanToast, useScanToast } from "../../components/ui/ScanToast";
import {
  useStoreSettings,
  useUpdateStoreSetting,
  useExportAllData,
  usePreviewImport,
  useImportAllData,
  useSyncToSupabase,
} from "./hooks";
import { adminDataApi } from "./api";
import { useDefaultStore } from "../catalog/hooks";
import { ImportConfirmDialog } from "./ImportConfirmDialog";
import { useT, type TKey } from "../../i18n/useT";
import type { ImportPreflight } from "../../lib/ipc/bindings";

const SECTIONS: { title: TKey; toggles: { key: string; label: TKey }[] }[] = [
  {
    title: "settings.section.products",
    toggles: [
      { key: "product.show_tax_rate", label: "settings.toggle.productShowTaxRate" },
      { key: "product.show_description", label: "settings.toggle.productShowDescription" },
      { key: "product.show_active_column", label: "settings.toggle.productShowActiveColumn" },
    ],
  },
  {
    title: "settings.section.terminal",
    toggles: [
      { key: "terminal.show_card_payment", label: "settings.toggle.terminalShowCardPayment" },
      { key: "terminal.show_tax", label: "settings.toggle.terminalShowTax" },
    ],
  },
  {
    title: "settings.section.customers",
    toggles: [
      { key: "customers.show_loyalty", label: "settings.toggle.customersShowLoyalty" },
      { key: "customers.show_email", label: "settings.toggle.customersShowEmail" },
    ],
  },
];

export function ConfigurationPage() {
  const t = useT();
  const session = useAuthStore((s) => s.session);
  const allowed = useRequirePermission("config.manage");
  const settingsQuery = useStoreSettings(session?.store_id);
  const updateSetting = useUpdateStoreSetting(session?.store_id);
  const { toast, show: showToast } = useScanToast();
  usePageHeader(t("settings.page.title"));

  const defaultStoreQuery = useDefaultStore();
  const exportAll = useExportAllData();
  const previewImport = usePreviewImport();
  const importAll = useImportAllData();
  const syncToSupabase = useSyncToSupabase();
  const [importZipPath, setImportZipPath] = useState<string | null>(null);
  const [importPreflight, setImportPreflight] = useState<ImportPreflight | null>(null);

  if (!session || !allowed) return null;

  const canManageData = session.role.permissions.includes("data.admin");

  const values = new Map((settingsQuery.data ?? []).map((s) => [s.key, s.value]));
  const isShown = (key: string) => values.get(key) !== "false";

  async function handleToggle(key: string, next: boolean) {
    try {
      await updateSetting.mutateAsync({ key, value: String(next) });
      showToast(t("settings.saved"), "success");
    } catch {
      showToast(t("settings.saveFailed"), "error");
    }
  }

  async function handleExport() {
    try {
      const defaultPath = await adminDataApi.suggestedExportFilename();
      const destPath = await save({ defaultPath, filters: [{ name: "Zip", extensions: ["zip"] }] });
      if (!destPath) return;
      const summary = await exportAll.mutateAsync(destPath);
      showToast(
        t("settings.dataAdmin.exportSuccess", { tables: summary.table_count, rows: summary.total_rows }),
        "success",
      );
    } catch {
      showToast(t("settings.dataAdmin.exportFailed"), "error");
    }
  }

  async function handlePickImport() {
    try {
      const zipPath = await open({ multiple: false, filters: [{ name: "Zip", extensions: ["zip"] }] });
      if (!zipPath || Array.isArray(zipPath)) return;
      const preflight = await previewImport.mutateAsync(zipPath);
      setImportZipPath(zipPath);
      setImportPreflight(preflight);
    } catch {
      showToast(t("settings.dataAdmin.importPreviewFailed"), "error");
    }
  }

  async function handleConfirmImport(phrase: string) {
    if (!importZipPath) return;
    try {
      await importAll.mutateAsync({ zipPath: importZipPath, confirmPhrase: phrase });
      showToast(t("settings.dataAdmin.importSuccess"), "success");
      setImportZipPath(null);
      setImportPreflight(null);
      await adminDataApi.relaunch();
    } catch {
      showToast(t("settings.dataAdmin.importFailed"), "error");
    }
  }

  async function handleSync() {
    try {
      const summary = await syncToSupabase.mutateAsync();
      const rows = Object.values(summary.rows_pushed).reduce((a: number, b) => a + (b ?? 0), 0);
      showToast(t("settings.dataAdmin.syncSuccess", { tables: summary.table_count, rows }), "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.startsWith("SUPABASE_CONFIG_MISSING")) {
        showToast(t("settings.dataAdmin.syncConfigMissing"), "error");
      } else if (message.startsWith("SUPABASE_CONFIG_INVALID")) {
        showToast(t("settings.dataAdmin.syncConfigInvalid"), "error");
      } else {
        showToast(t("settings.dataAdmin.syncFailed"), "error");
      }
    }
  }

  return (
    <>
      <ScanToast toast={toast} />
      {importPreflight && (
        <ImportConfirmDialog
          preflight={importPreflight}
          storeName={defaultStoreQuery.data?.name ?? ""}
          pending={importAll.isPending}
          onConfirm={handleConfirmImport}
          onCancel={() => {
            setImportZipPath(null);
            setImportPreflight(null);
          }}
        />
      )}
      <div className="flex w-1/3 flex-col gap-4 p-6">
        {SECTIONS.map((section) => (
          <PageCard key={section.title}>
            <h2 className="mb-3 text-base font-semibold text-slate-900">{t(section.title)}</h2>
            <div className="flex flex-col divide-y divide-slate-100">
              {section.toggles.map((toggle) => (
                <div key={toggle.key} className="flex items-center justify-between py-3">
                  <span className="text-sm font-medium text-slate-700">{t(toggle.label)}</span>
                  <Toggle checked={isShown(toggle.key)} onChange={(next) => handleToggle(toggle.key, next)} />
                </div>
              ))}
            </div>
          </PageCard>
        ))}
        {canManageData && (
          <PageCard>
            <h2 className="mb-3 text-base font-semibold text-slate-900">{t("settings.section.dataAdmin")}</h2>
            <div className="flex flex-col gap-2">
              <button
                onClick={handleExport}
                disabled={exportAll.isPending}
                className="rounded-lg border border-slate-200 px-4 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {t("settings.dataAdmin.export")}
              </button>
              <button
                onClick={handlePickImport}
                disabled={previewImport.isPending}
                className="rounded-lg border border-slate-200 px-4 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {t("settings.dataAdmin.import")}
              </button>
              <button
                onClick={handleSync}
                disabled={syncToSupabase.isPending}
                className="rounded-lg border border-slate-200 px-4 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {t("settings.dataAdmin.sync")}
              </button>
            </div>
          </PageCard>
        )}
      </div>
    </>
  );
}
