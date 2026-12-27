import { useEffect, useRef, useState } from "react";
import { save, open } from "@tauri-apps/plugin-dialog";
import { assetUrl } from "../../lib/assetUrl";
import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { Toggle } from "../../components/ui/Toggle";
import { FormField, inputClassName, textareaClassName } from "../../components/ui/FormField";
import { ScanToast, useScanToast } from "../../components/ui/ScanToast";
import {
  useStoreSettings,
  useUpdateStoreSetting,
  useExportAllData,
  usePreviewImport,
  useImportAllData,
  useSyncToNeon,
  useUpdateStore,
  useSaveStoreLogo,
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
      { key: "terminal.show_shift_time", label: "settings.toggle.terminalShowShiftTime" },
    ],
  },
  {
    title: "settings.section.customers",
    toggles: [
      { key: "customers.show_loyalty", label: "settings.toggle.customersShowLoyalty" },
      { key: "customers.show_email", label: "settings.toggle.customersShowEmail" },
    ],
  },
  {
    title: "settings.section.invoice",
    toggles: [{ key: "invoice.show_tax_rate", label: "settings.toggle.invoiceShowTaxRate" }],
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
  const syncToNeon = useSyncToNeon();
  const updateStore = useUpdateStore();
  const saveStoreLogo = useSaveStoreLogo();
  const [importZipPath, setImportZipPath] = useState<string | null>(null);
  const [importPreflight, setImportPreflight] = useState<ImportPreflight | null>(null);
  const [taxRateInput, setTaxRateInput] = useState("0");

  const store = defaultStoreQuery.data;
  const [profileForm, setProfileForm] = useState({
    name: "",
    address: "",
    phone: "",
    receiptFooter: "",
  });
  const [loadedStoreId, setLoadedStoreId] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  if (store && store.id !== loadedStoreId) {
    setLoadedStoreId(store.id);
    setProfileForm({
      name: store.name,
      address: store.address ?? "",
      phone: store.phone ?? "",
      receiptFooter: store.receipt_footer ?? "",
    });
  }

  const logoPreviewUrl = logoFile
    ? URL.createObjectURL(logoFile)
    : store?.logo_path
      ? assetUrl(store.logo_path)
      : null;

  useEffect(() => {
    if (!logoFile) return;
    const url = logoPreviewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [logoFile, logoPreviewUrl]);

  const [loadedSettingsData, setLoadedSettingsData] = useState(settingsQuery.data);
  if (settingsQuery.data && settingsQuery.data !== loadedSettingsData) {
    setLoadedSettingsData(settingsQuery.data);
    const raw = settingsQuery.data.find((s) => s.key === "terminal.tax_rate_pct")?.value ?? "0";
    setTaxRateInput(raw);
  }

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

  async function handleTaxRateBlur() {
    const parsed = Number(taxRateInput);
    const clamped = Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
    setTaxRateInput(String(clamped));
    try {
      await updateSetting.mutateAsync({ key: "terminal.tax_rate_pct", value: String(clamped) });
      showToast(t("settings.saved"), "success");
    } catch {
      showToast(t("settings.saveFailed"), "error");
    }
  }

  async function handleSaveProfile() {
    if (!store) return;
    setLogoError(null);
    let logoPath = store.logo_path ?? null;

    if (logoFile) {
      try {
        const bytes = Array.from(new Uint8Array(await logoFile.arrayBuffer()));
        logoPath = await saveStoreLogo.mutateAsync({ filename: logoFile.name, bytes });
      } catch (e) {
        setLogoError((e as Error).message);
        return;
      }
    }

    try {
      await updateStore.mutateAsync({
        storeId: store.id,
        name: profileForm.name,
        timezone: store.timezone,
        address: profileForm.address || null,
        phone: profileForm.phone || null,
        logoPath,
        receiptFooter: profileForm.receiptFooter || null,
      });
      setLogoFile(null);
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
      const summary = await syncToNeon.mutateAsync();
      const rows = Object.values(summary.rows_pushed).reduce((a: number, b) => a + (b ?? 0), 0);
      showToast(t("settings.dataAdmin.syncSuccess", { tables: summary.table_count, rows }), "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.startsWith("NEON_CONFIG_MISSING")) {
        showToast(t("settings.dataAdmin.syncConfigMissing"), "error");
      } else if (message.startsWith("NEON_CONFIG_INVALID")) {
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
      <div className="grid h-full grid-cols-3 gap-4 p-6">
        {store && (
          <PageCard className="col-span-1">
            <h2 className="mb-3 text-base font-semibold text-slate-900">{t("settings.section.storeProfile")}</h2>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                {logoPreviewUrl ? (
                  <img src={logoPreviewUrl} alt="" className="h-12 w-12 rounded-lg border border-slate-200 object-contain" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-slate-300 text-[10px] text-slate-400">
                    {t("settings.storeProfile.logo")}
                  </div>
                )}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t("settings.storeProfile.uploadLogo")}
                </button>
                {logoFile && <span className="truncate text-xs text-slate-500">{logoFile.name}</span>}
              </div>
              {logoError && <p className="text-xs text-red-600">{logoError}</p>}
              <FormField label={t("settings.storeProfile.name")}>
                <input
                  className={inputClassName}
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                />
              </FormField>
              <FormField label={t("settings.storeProfile.address")}>
                <input
                  className={inputClassName}
                  value={profileForm.address}
                  onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                />
              </FormField>
              <FormField label={t("settings.storeProfile.phone")}>
                <input
                  className={inputClassName}
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </FormField>
              <FormField label={t("settings.storeProfile.receiptFooter")}>
                <textarea
                  className={textareaClassName}
                  rows={2}
                  value={profileForm.receiptFooter}
                  onChange={(e) => setProfileForm((f) => ({ ...f, receiptFooter: e.target.value }))}
                />
              </FormField>
              <button
                onClick={handleSaveProfile}
                disabled={updateStore.isPending || saveStoreLogo.isPending}
                className="self-start rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {t("settings.storeProfile.save")}
              </button>
            </div>
          </PageCard>
        )}

        <div className="col-span-1 flex flex-col gap-4">
          <PageCard>
            <h2 className="mb-3 text-base font-semibold text-slate-900">{t("settings.section.optionView")}</h2>
            <div className="flex flex-col gap-3">
              {SECTIONS.map((section) => (
                <div key={section.title}>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {t(section.title)}
                  </h3>
                  <div className="flex flex-col divide-y divide-slate-100">
                    {section.toggles.map((toggle) => (
                      <div key={toggle.key} className="flex items-center justify-between py-2">
                        <span className="text-sm font-medium text-slate-700">{t(toggle.label)}</span>
                        <Toggle checked={isShown(toggle.key)} onChange={(next) => handleToggle(toggle.key, next)} />
                      </div>
                    ))}
                    {section.title === "settings.section.terminal" && (
                      <div className="flex items-center justify-between py-2">
                        <span className="text-sm font-medium text-slate-700">{t("settings.terminal.taxRate")}</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={taxRateInput}
                            onChange={(e) => setTaxRateInput(e.target.value)}
                            onBlur={handleTaxRateBlur}
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-right text-sm text-slate-700"
                          />
                          <span className="text-sm text-slate-500">%</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </PageCard>
        </div>

        <div className="col-span-1 flex flex-col gap-4">
          {canManageData && (
            <PageCard>
              <h2 className="mb-2 text-base font-semibold text-slate-900">{t("settings.section.dataAdmin")}</h2>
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
                  disabled={syncToNeon.isPending}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {t("settings.dataAdmin.sync")}
                </button>
              </div>
            </PageCard>
          )}
        </div>
      </div>
    </>
  );
}
