import { Outlet } from "@tanstack/react-router";
import { useRequireAuth } from "../../features/auth/useRequireAuth";
import { usePageHeaderStore } from "../../stores/pageHeaderStore";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export function AppShell() {
  const session = useRequireAuth();
  const title = usePageHeaderStore((s) => s.title);
  const actions = usePageHeaderStore((s) => s.actions);

  if (!session) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title={title} actions={actions} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
