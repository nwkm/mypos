import { useState } from "react";

interface UseInlineEditArgs {
  value: number;
  originalValue: number;
  toEditString: (n: number) => string;
  parse: (s: string) => number | null;
  onSave: (n: number) => Promise<unknown>;
}

export type InlineEditState = ReturnType<typeof useInlineEdit>;

/** Shared editing state for a value split across a display cell and an
 * actions cell so they can sit in separate, aligned table columns. */
export function useInlineEdit({ value, originalValue, toEditString, parse, onSave }: UseInlineEditArgs) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const edited = value !== originalValue;

  function startEditing() {
    setDraft(toEditString(value));
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
  }

  async function commit() {
    const parsed = parse(draft);
    if (parsed === null || parsed === value) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(parsed);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function undo() {
    setSaving(true);
    try {
      await onSave(originalValue);
    } finally {
      setSaving(false);
    }
  }

  return { editing, draft, setDraft, saving, edited, startEditing, cancel, commit, undo };
}
