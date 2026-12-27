import { useState } from "react";
import type { PaymentInput } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function TenderModal({
  totalCents,
  submitting,
  error,
  onConfirm,
  onClose,
  showCard = true,
}: {
  totalCents: number;
  submitting: boolean;
  error: string | null;
  onConfirm: (payments: PaymentInput[], isDownPayment: boolean) => void;
  onClose: () => void;
  showCard?: boolean;
}) {
  const t = useT();
  const [mode, setMode] = useState<"full" | "down_payment">("full");
  const [cashDollars, setCashDollars] = useState((totalCents / 100).toFixed(2));
  const [cardDollars, setCardDollars] = useState("");
  const [downPaymentDollars, setDownPaymentDollars] = useState((totalCents / 100).toFixed(2));

  const cashCents = Math.round((Number(cashDollars) || 0) * 100);
  const cardCents = Math.round((Number(cardDollars) || 0) * 100);
  const tenderedCents = cashCents + cardCents;
  const changeDueCents = Math.max(0, tenderedCents - totalCents);
  const isSufficient = tenderedCents >= totalCents;

  const downPaymentCents = Math.round((Number(downPaymentDollars) || 0) * 100);
  // An explicit 0 records an unpaid order; a blank field doesn't count.
  const isDownPaymentValid =
    downPaymentDollars.trim() !== "" && downPaymentCents >= 0 && downPaymentCents <= totalCents;
  const isUnpaid =
    totalCents > 0 &&
    (mode === "full"
      ? cashDollars.trim() !== "" && cashCents === 0 && cardCents === 0
      : isDownPaymentValid && downPaymentCents === 0);

  function handleModeChange(next: "full" | "down_payment") {
    setMode(next);
    if (next === "down_payment") setDownPaymentDollars((totalCents / 100).toFixed(2));
  }

  function handleConfirm() {
    if (isUnpaid) {
      onConfirm([], true);
      return;
    }
    if (mode === "down_payment") {
      onConfirm([{ method: "cash", amount_cents: downPaymentCents }], true);
      return;
    }
    const payments: PaymentInput[] = [];
    if (cashCents > 0) payments.push({ method: "cash", amount_cents: cashCents });
    if (cardCents > 0) payments.push({ method: "card_manual", amount_cents: cardCents });
    onConfirm(payments, false);
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-slate-900">{t("checkout.tender.title")}</h2>
        <p className="mt-1 text-2xl font-bold text-blue-600">{formatCents(totalCents)}</p>

        <div className="mt-4 flex gap-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
          <button
            onClick={() => handleModeChange("full")}
            className={`flex-1 rounded-md px-3 py-1.5 ${
              mode === "full" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t("checkout.tender.fullPayment")}
          </button>
          <button
            onClick={() => handleModeChange("down_payment")}
            className={`flex-1 rounded-md px-3 py-1.5 ${
              mode === "down_payment"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t("checkout.tender.downPayment")}
          </button>
        </div>

        {mode === "full" ? (
          <>
            <div className="mt-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm text-slate-700">
                {t("checkout.tender.cash")}
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cashDollars}
                  onChange={(e) => setCashDollars(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                  autoFocus
                />
              </label>
              {showCard && (
                <label className="flex flex-col gap-1 text-sm text-slate-700">
                  {t("checkout.tender.cardManual")}
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={cardDollars}
                    onChange={(e) => setCardDollars(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                </label>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
              <span>{t("checkout.tender.changeDue")}</span>
              <span>{formatCents(changeDueCents)}</span>
            </div>
          </>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm text-slate-700">
              {t("checkout.tender.cash")}
              <input
                type="number"
                step="0.01"
                min="0"
                max={(totalCents / 100).toFixed(2)}
                value={downPaymentDollars}
                onChange={(e) => setDownPaymentDollars(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1"
                autoFocus
              />
            </label>
            <p className="text-sm text-slate-500">{t("checkout.tender.downPaymentHint")}</p>
          </div>
        )}

        {isUnpaid && <p className="mt-2 text-sm text-amber-700">{t("checkout.tender.unpaidHint")}</p>}

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex gap-2">
          <button
            onClick={onClose}
            disabled={submitting}
            className="flex-1 rounded bg-slate-100 px-4 py-2 font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
          >
            {t("checkout.tender.cancel")}
          </button>
          <button
            onClick={handleConfirm}
            disabled={(mode === "full" ? !isSufficient && !isUnpaid : !isDownPaymentValid) || submitting}
            className="flex-1 rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {submitting ? t("checkout.tender.charging") : t("checkout.tender.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
