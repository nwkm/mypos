export interface SearchableSelectOption {
  id: string;
  label: string;
}

/** A small search-as-you-type dropdown: a text input plus a floating list of
 * matching options. No outside library — options are supplied already
 * filtered by the caller (server-side or client-side). */
export function SearchableSelect({
  query,
  onQueryChange,
  options,
  onSelect,
  onCancel,
  placeholder,
  emptyLabel,
  autoFocus,
}: {
  query: string;
  onQueryChange: (q: string) => void;
  options: SearchableSelectOption[];
  onSelect: (id: string) => void;
  onCancel: () => void;
  placeholder?: string;
  emptyLabel: string;
  autoFocus?: boolean;
}) {
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) onCancel();
      }}
    >
      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="w-40 rounded border border-blue-300 px-1.5 py-0.5 text-sm outline-none focus:border-blue-500"
      />
      <div className="absolute right-0 z-20 mt-1 max-h-48 w-56 overflow-y-auto rounded-lg border border-slate-200 bg-white text-left shadow-lg">
        {options.length === 0 ? (
          <p className="px-3 py-2 text-sm text-slate-400">{emptyLabel}</p>
        ) : (
          options.map((o) => (
            <button
              key={o.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(o.id)}
              className="block w-full truncate px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-blue-50"
            >
              {o.label}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
