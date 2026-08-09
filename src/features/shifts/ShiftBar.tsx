import { useState } from "react";
import type { Shift } from "../../lib/ipc/bindings";
import { useEndShift, useOpenShift, usePayIn, usePayOut, useStartShift } from "./hooks";
import { useT } from "../../i18n/useT";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function ShiftBar() {
  const t = useT();
  const shiftQuery = useOpenShift();
  const startShift = useStartShift();
  const [openingFloat, setOpeningFloat] = useState("0.00");

  if (shiftQuery.isLoading) {
    return <p className="text-sm text-slate-500">{t("shifts.bar.loading")}</p>;
  }

  if (!shiftQuery.data) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
        <span className="text-amber-700">{t("shifts.bar.noShiftOpen")}</span>
        <input
          type="number"
          step="0.01"
          min="0"
          value={openingFloat}
          onChange={(e) => setOpeningFloat(e.target.value)}
          className="w-24 rounded border border-slate-300 bg-white px-2 py-1"
        />
        <button
          onClick={() => startShift.mutate(Math.round((Number(openingFloat) || 0) * 100))}
          disabled={startShift.isPending}
          className="rounded bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {t("shifts.bar.openShift")}
        </button>
      </div>
    );
  }

  return <OpenShiftControls shift={shiftQuery.data} />;
}

function OpenShiftControls({ shift }: { shift: Shift }) {
  const t = useT();
  const [showClose, setShowClose] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState<"pay_in" | "pay_out" | null>(null);

  const payIn = usePayIn();
  const payOut = usePayOut();

  async function submitCashMovement() {
    const amountCents = Math.round((Number(amount) || 0) * 100);
    if (amountCents <= 0 || !kind) return;
    const mutation = kind === "pay_in" ? payIn : payOut;
    await mutation.mutateAsync({ shiftId: shift.id, amountCents, reason: reason || null });
    setAmount("");
    setReason("");
    setKind(null);
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-slate-500">
          {t("shifts.bar.shiftOpen", { amount: formatCents(shift.opening_float_cents) })}
        </span>
        <button
          onClick={() => setShowClose(true)}
          className="rounded bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200"
        >
          {t("shifts.bar.closeShift")}
        </button>
      </div>

      <div className="flex items-center gap-2">
        <select
          value={kind ?? ""}
          onChange={(e) => setKind(e.target.value === "" ? null : (e.target.value as "pay_in" | "pay_out"))}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        >
          <option value="">{t("shifts.bar.payInOutPlaceholder")}</option>
          <option value="pay_in">{t("shifts.bar.payIn")}</option>
          <option value="pay_out">{t("shifts.bar.payOut")}</option>
        </select>
        {kind && (
          <>
            <input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t("shifts.bar.amountPlaceholder")}
              className="w-24 rounded border border-slate-300 bg-white px-2 py-1"
            />
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("shifts.bar.reasonPlaceholder")}
              className="w-32 rounded border border-slate-300 bg-white px-2 py-1"
            />
            <button
              onClick={submitCashMovement}
              disabled={payIn.isPending || payOut.isPending}
              className="rounded bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200"
            >
              {t("shifts.bar.apply")}
            </button>
          </>
        )}
      </div>

      {showClose && <CloseShiftModal shift={shift} onClose={() => setShowClose(false)} />}
    </div>
  );
}

function CloseShiftModal({ shift, onClose }: { shift: Shift; onClose: () => void }) {
  const t = useT();
  const [counted, setCounted] = useState("");
  const endShift = useEndShift();
  const [result, setResult] = useState<Shift | null>(null);

  async function handleClose() {
    const countedCashCents = Math.round((Number(counted) || 0) * 100);
    const closed = await endShift.mutateAsync({ shiftId: shift.id, countedCashCents });
    setResult(closed);
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-slate-900">{t("shifts.closeModal.title")}</h2>

        {result ? (
          <div className="mt-4 flex flex-col gap-1 text-sm text-slate-700">
            <p>{t("shifts.closeModal.expected", { amount: formatCents(result.expected_cash_cents ?? 0) })}</p>
            <p>{t("shifts.closeModal.counted", { amount: formatCents(result.counted_cash_cents ?? 0) })}</p>
            <p
              className={
                (result.variance_cents ?? 0) === 0
                  ? "text-emerald-600"
                  : "text-amber-600"
              }
            >
              {t("shifts.closeModal.variance", { amount: formatCents(result.variance_cents ?? 0) })}
            </p>
            <button
              onClick={onClose}
              className="mt-4 rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-500"
            >
              {t("shifts.closeModal.done")}
            </button>
          </div>
        ) : (
          <>
            <label className="mt-4 flex flex-col gap-1 text-sm text-slate-700">
              {t("shifts.closeModal.countedCash")}
              <input
                type="number"
                step="0.01"
                min="0"
                value={counted}
                onChange={(e) => setCounted(e.target.value)}
                autoFocus
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
            </label>
            <div className="mt-6 flex gap-2">
              <button
                onClick={onClose}
                className="flex-1 rounded bg-slate-100 px-4 py-2 font-medium text-slate-700 hover:bg-slate-200"
              >
                {t("shifts.closeModal.cancel")}
              </button>
              <button
                onClick={handleClose}
                disabled={endShift.isPending}
                className="flex-1 rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {endShift.isPending ? t("shifts.closeModal.closing") : t("shifts.closeModal.confirm")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
