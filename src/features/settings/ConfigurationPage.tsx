import { useAuthStore } from "../../stores/authStore";
import { useRequirePermission } from "../auth/useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { PageCard } from "../../components/ui/PageCard";
import { Toggle } from "../../components/ui/Toggle";
import { ScanToast, useScanToast } from "../../components/ui/ScanToast";
import { useStoreSettings, useUpdateStoreSetting } from "./hooks";
import { useT, type TKey } from "../../i18n/useT";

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

  if (!session || !allowed) return null;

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

  return (
    <>
      <ScanToast toast={toast} />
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
      </div>
    </>
  );
}
