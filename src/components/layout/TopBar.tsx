import type { ReactNode } from "react";
import { Bell } from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import { useLogout } from "../../features/auth/hooks";
import { useT } from "../../i18n/useT";

export function TopBar({ title, actions }: { title: string; actions?: ReactNode }) {
  const session = useAuthStore((s) => s.session);
  const logout = useLogout();
  const t = useT();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between bg-blue-600 px-6 text-white">
      <div>
        <h1 className="text-lg font-semibold">{title}</h1>
        {session && (
          <p className="text-xs text-blue-100">
            {session.user.display_name} · {session.role.name}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        {actions}
        <button
          title={t("topbar.notifications")}
          className="rounded-lg p-2 text-blue-100 hover:bg-blue-500 hover:text-white"
        >
          <Bell size={18} />
        </button>
        <button
          onClick={() => logout.mutate()}
          className="rounded-lg bg-blue-500/60 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500"
        >
          {t("topbar.logout")}
        </button>
      </div>
    </header>
  );
}
