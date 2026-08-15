import { useState } from "react";
import type { ImportPreflight } from "../../lib/ipc/bindings";

export function ImportConfirmDialog({
  preflight,
  storeName,
  pending,
  onConfirm,
  onCancel,
}: {
  preflight: ImportPreflight;
  storeName: string;
  pending: boolean;
  onConfirm: (phrase: string) => void;
  onCancel: () => void;
}) {
  const [phrase, setPhrase] = useState("");
  const matches = phrase.trim() === storeName;
  const rowCounts = Object.entries(preflight.table_row_counts).filter(
    ([, count]) => (count ?? 0) > 0,
  ) as [string, number][];

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-lg">
        <h3 className="text-base font-semibold text-slate-900">Replace all data?</h3>
        <p className="mt-2 text-sm text-slate-500">
          This will permanently replace every table in the current database with the contents of
          this backup. A copy of the current database is saved first, but this action cannot be
          undone from within the app.
        </p>

        <div className="mt-3 max-h-40 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
          {rowCounts.length === 0 ? (
            <span>Backup contains no rows.</span>
          ) : (
            rowCounts.map(([table, count]) => (
              <div key={table} className="flex justify-between py-0.5">
                <span>{table}</span>
                <span className="font-medium">{count.toLocaleString()}</span>
              </div>
            ))
          )}
        </div>

        <label className="mt-4 block text-sm font-medium text-slate-700">
          Type <span className="font-semibold text-slate-900">{storeName}</span> to confirm
        </label>
        <input
          autoFocus
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          placeholder={storeName}
        />

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            disabled={pending}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(phrase)}
            disabled={!matches || pending}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {pending ? "Replacing…" : "Replace Data"}
          </button>
        </div>
      </div>
    </div>
  );
}
