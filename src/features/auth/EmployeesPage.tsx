import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useRequirePermission } from "./useRequirePermission";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { PageCard } from "../../components/ui/PageCard";
import { SearchFilterBar } from "../../components/ui/SearchFilterBar";
import { DataTable } from "../../components/ui/DataTable";
import { StatusPill } from "../../components/ui/StatusPill";
import { exportCsv } from "../../lib/exportCsv";
import { useEmployees, useRoles, useSetEmployeeActive } from "./employeesApi";
import type { User } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

export function EmployeesPage() {
  const t = useT();
  const allowed = useRequirePermission("users.manage");
  const [query, setQuery] = useState("");
  const [roleId, setRoleId] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const rolesQuery = useRoles();
  const employeesQuery = useEmployees();
  const setActive = useSetEmployeeActive();

  usePageHeader(
    t("auth.employeesPage.title"),
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          exportCsv(
            "employees.csv",
            [
              t("auth.employeesPage.csvName"),
              t("auth.employeesPage.csvUsername"),
              t("auth.employeesPage.csvRole"),
              t("common.email"),
              t("common.phone"),
              t("common.status"),
            ],
            (employeesQuery.data ?? []).map((u) => [
              u.display_name,
              u.username ?? "",
              u.role_id,
              u.email ?? "",
              u.phone ?? "",
              u.active ? t("common.active") : t("common.inactive"),
            ]),
          )
        }
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-400"
      >
        {t("auth.employeesPage.exportExcel")}
      </button>
      <Link
        to="/employees/new"
        className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
      >
        {t("auth.employeesPage.newAccount")}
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

  if (!allowed) return null;

  return (
    <div className="p-6">
      <PageCard>
        <SearchFilterBar value={query} onChange={setQuery} placeholder={t("auth.employeesPage.searchPlaceholder")}>
          <select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">{t("auth.employeesPage.allRoles")}</option>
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
          emptyMessage={t("auth.employeesPage.noEmployees")}
          columns={[
            {
              header: t("auth.employeesPage.colUser"),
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
              header: t("auth.form.role"),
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
            { header: t("common.email"), render: (u) => u.email ?? "—" },
            { header: t("common.phone"), render: (u) => u.phone ?? "—" },
            {
              header: t("common.status"),
              render: (u) => <StatusPill status={u.active ? t("common.active") : t("common.inactive")} />,
            },
            {
              header: t("common.actions"),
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
                      {t("common.edit")}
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
                        {u.active ? t("auth.employeesPage.deactivate") : t("auth.employeesPage.activate")}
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
