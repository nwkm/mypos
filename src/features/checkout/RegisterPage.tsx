import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { CategorySelect } from "../catalog/CategorySelect";
import { ProductCard } from "../catalog/ProductCard";
import { useCatalogBrowse, useDefaultStore, useProductSearch } from "../catalog/hooks";
import { catalogApi } from "../catalog/api";
import { useCartStore, type CartLineItem } from "../../stores/cartStore";
import { useAuthStore } from "../../stores/authStore";
import { usePageHeader } from "../../stores/pageHeaderStore";
import { useCustomers } from "../customers/hooks";
import { useOpenShift } from "../shifts/hooks";
import { ShiftBar } from "../shifts/ShiftBar";
import { TenderModal } from "./TenderModal";
import { CurrentSalePanel } from "./CurrentSalePanel";
import { SaleCompleteModal } from "./SaleCompleteModal";
import { InvoiceModal } from "./InvoiceModal";
import { invoiceDataFromReceipt } from "./invoiceData";
import { toCartLines, useCartQuote, useCheckout } from "./hooks";
import type { PaymentInput, SaleReceipt } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

export function RegisterPage() {
  const t = useT();
  usePageHeader(t("checkout.register.title"));
  const session = useAuthStore((s) => s.session);
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, 200);
  const [showTender, setShowTender] = useState(false);
  const [receipt, setReceipt] = useState<SaleReceipt | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const [soldLines, setSoldLines] = useState<CartLineItem[]>([]);

  const isSearching = debouncedQuery.trim().length > 0;
  const searchQuery = useProductSearch(session?.store_id, debouncedQuery);
  const browseQuery = useCatalogBrowse(session?.store_id, categoryId);
  const openShiftQuery = useOpenShift();
  const storeQuery = useDefaultStore();
  const customersQuery = useCustomers(session?.store_id);

  const { lines, addItem, setQty, removeItem, clear } = useCartStore();
  const quoteQuery = useCartQuote(lines);
  const checkout = useCheckout();

  async function lookupBarcode(code: string) {
    if (!session || !code.trim()) return;
    const hit = await catalogApi.findByBarcode(session.store_id, code.trim());
    if (hit) {
      addItem(hit);
      setQuery("");
    }
  }

  function handleBarcodeEnter() {
    return lookupBarcode(query);
  }

  const modalOpen = showTender || receipt !== null;

  useEffect(() => {
    if (modalOpen) return;

    const SCAN_IDLE_MS = 80;
    let buffer = "";
    let lastKeyAt = 0;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isSearchInput = target?.tagName === "INPUT" && target === searchInputRef.current;
      const isOtherEditable =
        !isSearchInput &&
        (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable);
      if (isSearchInput || isOtherEditable) return;

      const now = performance.now();
      if (now - lastKeyAt > SCAN_IDLE_MS) buffer = "";
      lastKeyAt = now;

      if (e.key === "Enter" || e.key === "Tab") {
        if (buffer.trim()) {
          e.preventDefault();
          const code = buffer;
          buffer = "";
          void lookupBarcode(code);
        }
        return;
      }

      if (e.key.length === 1) {
        buffer += e.key;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, session?.store_id]);

  if (!session) return null;

  const products = isSearching ? (searchQuery.data ?? []) : (browseQuery.data ?? []);

  async function handleTenderConfirm(payments: PaymentInput[]) {
    const result = await checkout.mutateAsync({
      sale_id: crypto.randomUUID(),
      shift_id: openShiftQuery.data?.id ?? null,
      customer_id: customerId,
      lines: toCartLines(lines),
      payments,
    });
    setSoldLines(lines);
    setReceipt(result);
    setShowTender(false);
    clear();
  }

  function handleNewSale() {
    setReceipt(null);
    setShowInvoice(false);
    setCustomerId(null);
  }

  return (
    <div className="flex h-full flex-col gap-4 p-6">
      <ShiftBar />

      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Tab") {
                if (e.key === "Tab") e.preventDefault();
                handleBarcodeEnter();
              }
            }}
            placeholder={t("checkout.register.searchPlaceholder")}
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            autoFocus
          />
        </div>
        <CategorySelect storeId={session.store_id} value={categoryId} onChange={setCategoryId} />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_380px]">
        <div className="min-h-0 overflow-y-auto pr-1">
          {products.length === 0 ? (
            <p className="px-1 py-8 text-sm text-slate-400">{t("checkout.register.noProducts")}</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.variant_id} product={product} onSelect={addItem} />
              ))}
            </div>
          )}
        </div>

        <CurrentSalePanel
          lines={lines}
          setQty={setQty}
          removeItem={removeItem}
          clear={clear}
          quote={quoteQuery.data}
          onOpenTender={() => setShowTender(true)}
          customers={customersQuery.data}
          customerId={customerId}
          onCustomerChange={setCustomerId}
        />
      </div>

      {showTender && quoteQuery.data && (
        <TenderModal
          totalCents={quoteQuery.data.total_cents}
          submitting={checkout.isPending}
          error={checkout.isError ? (checkout.error as Error).message : null}
          onConfirm={handleTenderConfirm}
          onClose={() => setShowTender(false)}
        />
      )}

      {receipt && !showInvoice && (
        <SaleCompleteModal
          receipt={receipt}
          onNewSale={handleNewSale}
          onViewInvoice={() => setShowInvoice(true)}
        />
      )}

      {receipt && showInvoice && (
        <InvoiceModal
          data={invoiceDataFromReceipt(
            receipt,
            soldLines,
            customersQuery.data?.find((c) => c.id === customerId)?.name ?? t("checkout.panel.walkInCustomer"),
            session.user.display_name,
          )}
          storeName={storeQuery.data?.name}
          onClose={() => setShowInvoice(false)}
        />
      )}
    </div>
  );
}
