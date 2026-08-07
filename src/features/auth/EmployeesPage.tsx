import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { StatusPill } from "../../components/ui/StatusPill";
import { exportCsv } from "../../lib/exportCsv";
import { useEmployees, useRoles, useSetEmployeeActive } from "./employeesApi";
import type { User } from "../../lib/ipc/bindings";

export function EmployeesPage() {
  const [query, setQuery] = useState("");
  const [roleId, setRoleId] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const rolesQuery = useRoles();
  const employeesQuery = useEmployees();
  const setActive = useSetEmployeeActive();

  usePageHeader(
    "Employees & Users",
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          exportCsv(
            "employees.csv",
            ["Name", "Username", "Role", "Email", "Phone", "Status"],
            (employeesQuery.data ?? []).map((u) => [
              u.display_name,
              u.username ?? "",
              u.role_id,
              u.email ?? "",
              u.phone ?? "",
              u.active ? "Active" : "Inactive",
            ]),
          )
        }
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
      >
        ↓ Excel
      </button>
      <Link
        to="/employees/new"
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        + New Account
      </Link>
    </div>,
  );

  const roleById = new Map((rolesQuery.data ?? []).map((r) => [r.id, r.name]));

  const rows = (employeesQuery.data ?? []).filter((u) => {
    if (roleId && u.role_id !== roleId) return false;
    if (!debouncedQuery.trim()) return true;
    const q = debouncedQuery.toLowerCase();
    return (
      u.display_name.toLowerCase().includes(q) ||
      (u.username ?? "").toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder="Search name, email, username…">
          <select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All roles</option>
            {(rolesQuery.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </SearchFilterBar>

        <DataTable<User>
          loading={employeesQuery.isLoading}
          rows={rows}
          rowKey={(u) => u.id}
          emptyMessage="No employees yet."
          columns={[
            {
              header: "User",
              render: (u) => (
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-600">
                    {u.display_name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{u.display_name}</p>
                    {u.username && <p className="text-xs text-slate-400">@{u.username}</p>}
                  </div>
                </div>
              ),
            },
            {
              header: "Role",
              render: (u) => {
                const roleName = roleById.get(u.role_id) ?? u.role_id;
                const isAdmin = roleName.toLowerCase() === "admin";
                return (
                  <span
                    className={
                      isAdmin
                        ? "rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700"
                        : "rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                    }
                  >
                    {roleName}
                  </span>
                );
              },
            },
            { header: "Email", render: (u) => u.email ?? "—" },
            { header: "Phone", render: (u) => u.phone ?? "—" },
            { header: "Status", render: (u) => <StatusPill status={u.active ? "Active" : "Inactive"} /> },
            {
              header: "Actions",
              align: "right",
              render: (u) => {
                const isAdmin = (roleById.get(u.role_id) ?? "").toLowerCase() === "admin";
                return (
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      to="/employees/$userId/edit"
                      params={{ userId: u.id }}
                      className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                    >
                      Edit
                    </Link>
                    {!isAdmin && (
                      <button
                        onClick={() => setActive.mutate({ userId: u.id, active: !u.active })}
                        className={
                          u.active
                            ? "rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                            : "rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-100"
                        }
                      >
                        {u.active ? "Deactivate" : "Activate"}
                      </button>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
      </PageCard>
    </div>
  );
}
