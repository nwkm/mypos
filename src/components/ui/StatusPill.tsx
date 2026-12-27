import { useT, type TKey } from "../../i18n/useT";

const TONE_CLASSES: Record<string, string> = {
  completed: "bg-emerald-50 text-emerald-700",
  active: "bg-emerald-50 text-emerald-700",
  received: "bg-emerald-50 text-emerald-700",
  ok: "bg-emerald-50 text-emerald-700",
  draft: "bg-slate-100 text-slate-600",
  low: "bg-amber-50 text-amber-700",
  incomplete: "bg-amber-50 text-amber-700",
  out: "bg-red-50 text-red-700",
  voided: "bg-red-50 text-red-700",
  cancelled: "bg-red-50 text-red-700",
  inactive: "bg-slate-100 text-slate-500",
};

const LABEL_KEYS: Record<string, TKey> = {
  completed: "common.status.completed",
  incomplete: "common.status.incomplete",
  received: "common.status.received",
  draft: "common.status.draft",
  voided: "checkout.status.voided",
};

/** A small pill badge whose color follows a known status word (case-insensitive). */
export function StatusPill({ status }: { status: string }) {
  const t = useT();
  const tone = TONE_CLASSES[status.toLowerCase()] ?? "bg-slate-100 text-slate-600";
  const labelKey = LABEL_KEYS[status.toLowerCase()];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {labelKey ? t(labelKey) : status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
