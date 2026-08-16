import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useDefaultStore } from "../catalog/hooks";
import type { User } from "../../lib/ipc/bindings";
import { useEnsureDefaultAdmin, useLogin, useLoginCandidates } from "./hooks";
import { useT } from "../../i18n/useT";

const PIN_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

export function LoginPage() {
  const t = useT();
  const navigate = useNavigate();
  const storeQuery = useDefaultStore();
  const storeId = storeQuery.data?.id;

  const ensureAdmin = useEnsureDefaultAdmin(storeId);
  const candidatesQuery = useLoginCandidates(storeId);
  const login = useLogin();

  const [selected, setSelected] = useState<User | null>(null);
  const [pin, setPin] = useState("");

  useEffect(() => {
    if (storeId) ensureAdmin.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  function pressDigit(d: string) {
    if (d === "") return;
    if (d === "⌫") {
      setPin((p) => p.slice(0, -1));
      return;
    }
    if (pin.length < 8) setPin((p) => p + d);
  }

  async function handleSubmit() {
    if (!selected || pin.length === 0) return;
    try {
      await login.mutateAsync({ userId: selected.id, pin });
      navigate({ to: "/" });
    } catch {
      setPin("");
    }
  }

  if (storeQuery.isLoading || candidatesQuery.isLoading) {
    return <p className="p-6 text-slate-500">{t("auth.login.loading")}</p>;
  }

  const store = storeQuery.data;

  if (!selected) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 p-6">
        {store?.logo_path && (
          <img
            src={convertFileSrc(store.logo_path)}
            alt={store.name}
            className="mx-auto h-16 w-16 rounded-lg object-contain"
          />
        )}
        {store?.name && <p className="text-center text-sm font-medium text-slate-500">{store.name}</p>}
        <h1 className="text-center text-2xl font-semibold text-slate-900">{t("auth.login.whosClockingIn")}</h1>
        <div className="grid grid-cols-2 gap-3">
          {(candidatesQuery.data ?? []).map((user) => (
            <button
              key={user.id}
              onClick={() => setSelected(user)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-center font-medium text-slate-900 shadow-sm hover:border-blue-400"
            >
              {user.display_name}
            </button>
          ))}
        </div>
        {(candidatesQuery.data ?? []).length === 0 && (
          <p className="text-center text-sm text-slate-500">{t("auth.login.noUsersYet")}</p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 p-6">
      <h1 className="text-xl font-semibold text-slate-900">{selected.display_name}</h1>
      <p className="text-sm text-slate-500">{t("auth.login.enterPin")}</p>

      <div className="flex gap-2">
        {Array.from({ length: Math.max(pin.length, 4) }).map((_, i) => (
          <span
            key={i}
            className={`h-3 w-3 rounded-full border border-slate-300 ${
              i < pin.length ? "bg-blue-600" : "bg-transparent"
            }`}
          />
        ))}
      </div>

      {login.isError && (
        <p className="text-sm text-red-600">{(login.error as Error).message}</p>
      )}

      <div className="grid grid-cols-3 gap-3">
        {PIN_DIGITS.map((d, i) => (
          <button
            key={i}
            onClick={() => pressDigit(d)}
            disabled={d === ""}
            className="h-28 w-28 rounded-lg border border-slate-200 bg-white text-3xl font-medium text-slate-900 shadow-sm hover:border-blue-400 disabled:opacity-0"
          >
            {d}
          </button>
        ))}
      </div>

      <div className="flex w-full gap-2">
        <button
          onClick={() => setSelected(null)}
          className="flex-1 rounded bg-slate-100 px-4 py-2 text-sm text-slate-700 hover:bg-slate-200"
        >
          {t("auth.login.back")}
        </button>
        <button
          onClick={handleSubmit}
          disabled={pin.length === 0 || login.isPending}
          className="flex-1 rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {login.isPending ? t("auth.login.checking") : t("auth.login.enter")}
        </button>
      </div>
    </div>
  );
}
