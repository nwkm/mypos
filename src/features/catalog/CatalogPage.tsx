import { useState } from "react";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { AppHeader } from "../auth/AppHeader";
import { useRequireAuth } from "../auth/useRequireAuth";
import { ProductForm } from "./ProductForm";
import { useCategories, useProducts, useProductSearch, useTaxRates } from "./hooks";

function formatPrice(cents: number | null): string {
  if (cents === null) return "—";
  return `$${(cents / 100).toFixed(2)}`;
}

export function CatalogPage() {
  const session = useRequireAuth();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [showForm, setShowForm] = useState(false);

  const storeId = session?.store_id;
  const categoriesQuery = useCategories(storeId);
  const taxRatesQuery = useTaxRates(storeId);
  const productsQuery = useProducts(storeId);
  const searchQuery = useProductSearch(storeId, debouncedQuery);

  const isSearching = debouncedQuery.trim().length > 0;

  if (!session) return null;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <AppHeader session={session} title="Catalog" />
        <button
          onClick={() => setShowForm((v) => !v)}
          className="rounded bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
        >
          {showForm ? "Close" : "Add product"}
        </button>
      </div>

      {showForm && (
        <ProductForm
          storeId={session.store_id}
          categories={categoriesQuery.data ?? []}
          taxRates={taxRatesQuery.data ?? []}
          onCreated={() => setShowForm(false)}
        />
      )}

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or SKU…"
        className="rounded border border-slate-300 bg-white px-3 py-2 text-slate-900"
        autoFocus
      />

      {isSearching ? (
        <SearchResults results={searchQuery.data ?? []} loading={searchQuery.isLoading} />
      ) : (
        <ProductList
          products={productsQuery.data ?? []}
          loading={productsQuery.isLoading}
        />
      )}
    </div>
  );
}

function SearchResults({
  results,
  loading,
}: {
  results: { variant_id: string; product_name: string; sku: string; price_cents: number | null }[];
  loading: boolean;
}) {
  if (loading) return <p className="text-slate-500">Searching…</p>;
  if (results.length === 0) return <p className="text-slate-500">No matches.</p>;

  return (
    <table className="w-full text-left text-sm">
      <thead className="text-slate-500">
        <tr>
          <th className="pb-2">Product</th>
          <th className="pb-2">SKU</th>
          <th className="pb-2 text-right">Price</th>
        </tr>
      </thead>
      <tbody>
        {results.map((r) => (
          <tr key={r.variant_id} className="border-t border-slate-200">
            <td className="py-2 text-slate-900">{r.product_name}</td>
            <td className="py-2 text-slate-500">{r.sku}</td>
            <td className="py-2 text-right font-bold text-blue-600">
              {formatPrice(r.price_cents)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ProductList({
  products,
  loading,
}: {
  products: { id: string; name: string }[];
  loading: boolean;
}) {
  if (loading) return <p className="text-slate-500">Loading products…</p>;
  if (products.length === 0) {
    return <p className="text-slate-500">No products yet — add one above.</p>;
  }

  return (
    <ul className="divide-y divide-slate-200 rounded border border-slate-200 bg-white shadow-sm">
      {products.map((p) => (
        <li key={p.id} className="px-3 py-2 text-sm text-slate-900">
          {p.name}
        </li>
      ))}
    </ul>
  );
}
