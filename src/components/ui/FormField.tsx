import type { ReactNode } from "react";

export function FormField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${className}`}>
      <span className="font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

/** Single-line fields (text inputs, selects) — a fixed height so every
 * field, search box, and dropdown lines up regardless of native chrome. */
export const inputClassName =
  "h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

/** Multi-line fields — same visual style as `inputClassName` but sized by
 * `rows` instead of a fixed height. */
export const textareaClassName =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";
