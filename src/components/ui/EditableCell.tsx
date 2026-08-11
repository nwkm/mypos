import { useEffect, useRef } from "react";
import { Pencil, Undo2 } from "lucide-react";
import type { InlineEditState } from "./useInlineEdit";

/** The value cell: plain text, or (while editing) an input with the cursor
 * parked at the end. Enter saves, Escape/blur cancels. */
export function EditableValue({
  state,
  value,
  format,
  align = "right",
}: {
  state: InlineEditState;
  value: number;
  format: (n: number) => string;
  align?: "right" | "left";
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.editing && inputRef.current) {
      const input = inputRef.current;
      input.focus();
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }
  }, [state.editing]);

  if (state.editing) {
    return (
      <input
        ref={inputRef}
        value={state.draft}
        disabled={state.saving}
        onChange={(e) => state.setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void state.commit();
          if (e.key === "Escape") state.cancel();
        }}
        onBlur={() => state.cancel()}
        className={`w-20 rounded border border-blue-300 px-1 py-0.5 text-sm outline-none focus:border-blue-500 ${align === "right" ? "text-right" : "text-left"}`}
      />
    );
  }

  return <span className={state.edited ? "font-semibold text-orange-600" : undefined}>{format(value)}</span>;
}

/** The pencil/undo icon pair for a field, meant for its own table column so
 * icons line up across rows regardless of value width. */
export function EditableActions({ state, disabled }: { state: InlineEditState; disabled?: boolean }) {
  if (disabled) return null;
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={state.startEditing}
        disabled={state.saving}
        className="text-slate-400 hover:text-slate-600 disabled:opacity-40"
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      {state.edited && (
        <button
          type="button"
          onClick={() => void state.undo()}
          disabled={state.saving}
          className="text-slate-400 hover:text-slate-600 disabled:opacity-40"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  );
}
