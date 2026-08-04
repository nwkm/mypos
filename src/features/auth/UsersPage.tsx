import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commands } from "../../lib/ipc/bindings";
import { unwrap } from "../../lib/ipc/unwrap";
import { AppHeader } from "./AppHeader";
import { useRequireAuth } from "./useRequireAuth";

function useRoles() {
  return useQuery({ queryKey: ["roles"], queryFn: () => unwrap(commands.listRoles()) });
}

function useUsers() {
  return useQuery({ queryKey: ["users"], queryFn: () => unwrap(commands.listUsers()) });
}

function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { displayName: string; pin: string; roleId: string }) =>
      unwrap(commands.createUser(input.displayName, input.pin, input.roleId)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function UsersPage() {
  const session = useRequireAuth();
  const rolesQuery = useRoles();
  const usersQuery = useUsers();
  const createUser = useCreateUser();

  const [displayName, setDisplayName] = useState("");
  const [pin, setPin] = useState("");
  const [roleId, setRoleId] = useState("");

  if (!session) return null;

  async function handleCreate() {
    if (!displayName || !pin || !roleId) return;
    await createUser.mutateAsync({ displayName, pin, roleId });
    setDisplayName("");
    setPin("");
    setRoleId("");
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <AppHeader session={session} title="Users" />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleCreate();
        }}
        className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="col-span-3">
          <h2 className="text-lg font-semibold text-slate-900">Add user</h2>
          <p className="text-xs text-slate-500">Requires the "users.manage" permission.</p>
        </div>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Name"
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN"
          inputMode="numeric"
          className="rounded border border-slate-300 bg-white px-2 py-1"
        />
        <select
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        >
          <option value="">Role…</option>
          {(rolesQuery.data ?? []).map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={createUser.isPending}
          className="col-span-3 rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {createUser.isPending ? "Creating…" : "Create user"}
        </button>
        {createUser.isError && (
          <p className="col-span-3 text-sm text-red-600">
            {(createUser.error as Error).message}
          </p>
        )}
      </form>

      <ul className="divide-y divide-slate-200 rounded border border-slate-200 bg-white shadow-sm">
        {(usersQuery.data ?? []).map((u) => (
          <li key={u.id} className="px-3 py-2 text-sm text-slate-900">
            {u.display_name}
          </li>
        ))}
      </ul>
    </div>
  );
}
