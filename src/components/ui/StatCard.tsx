import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  sublabel,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sublabel?: string;
  tone?: "default" | "accent" | "warning" | "danger";
}) {
  const toneClasses: Record<string, string> = {
    default: "bg-white border border-slate-200",
    accent: "bg-emerald-500 text-white border border-emerald-500",
    warning: "bg-white border border-slate-200 text-amber-600",
    danger: "bg-white border border-slate-200 text-red-600",
  };

  const valueTone = tone === "accent" ? "text-white" : "text-slate-900";
  const labelTone = tone === "accent" ? "text-emerald-50" : "text-slate-500";

  return (
    <div className={`rounded-xl p-4 shadow-sm ${toneClasses[tone]}`}>
      <p className={`text-sm ${labelTone}`}>{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone === "warning" || tone === "danger" ? "" : valueTone}`}>
        {value}
      </p>
      {sublabel && <p className={`mt-0.5 text-xs ${labelTone}`}>{sublabel}</p>}
    </div>
  );
}
