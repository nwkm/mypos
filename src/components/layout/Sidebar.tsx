import { Link } from "@tanstack/react-router";
import { ChevronsLeft, ChevronsRight, Store } from "lucide-react";
import { useUiStore } from "../../stores/uiStore";
import { useAuthStore } from "../../stores/authStore";
import { useLocaleStore, type Locale } from "../../stores/localeStore";
import { useT } from "../../i18n/useT";
import { NAV_GROUPS } from "./navItems";

const LANGUAGES: { locale: Locale; flag: string }[] = [
  { locale: "km", flag: "🇰🇭" },
  { locale: "en", flag: "🇺🇸" },
];

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const session = useAuthStore((s) => s.session);
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const t = useT();
  const permissions = session?.role.permissions ?? [];

  return (
    <aside
      className={`flex h-screen shrink-0 flex-col bg-slate-900 text-slate-300 transition-all duration-200 ${
        collapsed ? "w-16" : "w-60"
      }`}
    >
      <div className="flex h-14 shrink-0 items-center gap-2 px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Store size={18} />
        </div>
        {!collapsed && <span className="truncate text-sm font-semibold text-white">{t("sidebar.appName")}</span>}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-2">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => !item.permission || permissions.includes(item.permission));
          if (items.length === 0) return null;

          return (
            <div key={group.label} className="mb-4">
              {collapsed ? (
                <div className="mx-2 mb-2 border-t border-slate-800" />
              ) : (
                <p className="mb-1 px-3 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  {t(group.label)}
                </p>
              )}
              <ul className="flex flex-col gap-0.5">
                {items.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      title={collapsed ? t(item.label) : undefined}
                      activeOptions={{ exact: item.to === "/" }}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                      activeProps={{
                        className:
                          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium bg-blue-600 text-white hover:bg-blue-600",
                      }}
                    >
                      <item.icon size={18} className="shrink-0" />
                      {!collapsed && <span className="truncate">{t(item.label)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-slate-800 p-2">
        {collapsed ? (
          <div className="flex flex-col items-center gap-1">
            {LANGUAGES.map(({ locale: l, flag }) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                title={l === "km" ? t("sidebar.langKhmer") : t("sidebar.langEnglish")}
                className={`rounded-md p-1 text-lg leading-none ${
                  locale === l ? "bg-slate-800" : "opacity-50 hover:opacity-100"
                }`}
              >
                {flag}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex gap-1 rounded-lg bg-slate-800/50 p-1">
            {LANGUAGES.map(({ locale: l, flag }) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium ${
                  locale === l ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <span>{flag}</span>
                <span>{l === "km" ? t("sidebar.langKhmer") : t("sidebar.langEnglish")}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-800 p-2">
        <button
          onClick={toggleSidebar}
          title={collapsed ? t("sidebar.expandTitle") : t("sidebar.collapseTitle")}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
          {!collapsed && <span>{t("sidebar.collapse")}</span>}
        </button>
      </div>
    </aside>
  );
}
