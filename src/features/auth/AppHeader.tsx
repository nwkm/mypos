import { Link } from "@tanstack/react-router";
import type { SessionInfo } from "../../lib/ipc/bindings";
import { useLogout } from "./hooks";

export function AppHeader({ session, title }: { session: SessionInfo; title: string }) {
  const logout = useLogout();

  return (
    <header className="flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500">
          {session.user.display_name} · {session.role.name}
        </p>
      </div>
      <nav className="flex items-center gap-3 text-sm">
        <Link to="/register" className="text-slate-500 hover:text-blue-600">
          Register
        </Link>
        <Link to="/catalog" className="text-slate-500 hover:text-blue-600">
          Catalog
        </Link>
        <Link to="/inventory" className="text-slate-500 hover:text-blue-600">
          Inventory
        </Link>
        {session.role.permissions.includes("users.manage") && (
          <Link to="/users" className="text-slate-500 hover:text-blue-600">
            Users
          </Link>
        )}
        <button
          onClick={() => logout.mutate()}
          className="rounded bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200"
        >
          Log out
        </button>
      </nav>
    </header>
  );
}
