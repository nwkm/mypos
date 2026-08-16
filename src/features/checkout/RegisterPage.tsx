import { useRef, useState } from "react";
import { Mic, ScanBarcode, Search } from "lucide-react";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useBarcodeScanner } from "../../hooks/useBarcodeScanner";
import { useVoiceCapture } from "../../hooks/useVoiceCapture";
import { CategorySelect } from "../catalog/CategorySelect";
import { ProductCard } from "../catalog/ProductCard";
import { useCatalogBrowse, useDefaultStore, useProductSearch } from "../catalog/hooks";
import { catalogApi } from "../catalog/api";
import { useCartStore, type CartLineItem } from "../../stores/cartStore";
import { useAuthStore } from "../../stores/authStore";
import { useLocaleStore } from "../../stores/localeStore";
import { useStoreConfig } from "../settings/hooks";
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
import { parseVoiceCommand } from "../../lib/voice/parsePhrase";
import { ScanToast, useScanToast } from "../../components/ui/ScanToast";
import type { PaymentInput, SaleReceipt } from "../../lib/ipc/bindings";
import { useT } from "../../i18n/useT";

export function RegisterPage() {
  const t = useT();
  usePageHeader(t("checkout.register.title"));
  const session = useAuthStore((s) => s.session);
  const config = useStoreConfig();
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
  const locale = useLocaleStore((s) => s.locale);
  const { toast, show: showToast } = useScanToast();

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

  async function handleVoiceTranscript(transcript: string) {
    if (!session) return;
    const parsed = parseVoiceCommand(transcript, locale === "km" ? "km" : "en");
    if (!parsed.productQuery) {
      showToast(t("checkout.voice.didntCatch", { transcript }), "error");
      return;
    }

    const hits = await catalogApi.searchProducts(session.store_id, parsed.productQuery);
    const hit = hits[0];
    if (!hit) {
      showToast(t("checkout.voice.noMatch", { query: parsed.productQuery }), "error");
      return;
    }

    const cart = useCartStore.getState();
    const existingLine = cart.lines.find((l) => l.variantId === hit.variant_id);

    if (parsed.action === "add") {
      if (existingLine) {
        cart.setQty(hit.variant_id, existingLine.qty + parsed.qty);
      } else {
        cart.addItem(hit);
        if (parsed.qty > 1) cart.setQty(hit.variant_id, parsed.qty);
      }
      showToast(t("checkout.voice.added", { qty: parsed.qty, product: hit.product_name }), "success");
    } else {
      if (!existingLine) {
        showToast(t("checkout.voice.notInCart", { product: hit.product_name }), "info");
      } else if (parsed.qty >= existingLine.qty) {
        cart.removeItem(hit.variant_id);
        showToast(t("checkout.voice.removed", { product: hit.product_name }), "success");
      } else {
        cart.setQty(hit.variant_id, existingLine.qty - parsed.qty);
        showToast(t("checkout.voice.removed", { product: hit.product_name }), "success");
      }
    }
  }

  const modalOpen = showTender || receipt !== null;

  useBarcodeScanner({
    enabled: !modalOpen,
    onScan: lookupBarcode,
  });

  const voice = useVoiceCapture({
    enabled: !modalOpen,
    lang: locale === "km" ? "km" : "en",
    onTranscript: handleVoiceTranscript,
    onError: (message) => showToast(message, "error"),
  });

  if (!session) return null;

  const products = isSearching ? (searchQuery.data ?? []) : (browseQuery.data ?? []);

  async function handleTenderConfirm(payments: PaymentInput[], isDownPayment: boolean) {
    const result = await checkout.mutateAsync({
      sale_id: crypto.randomUUID(),
      shift_id: openShiftQuery.data?.id ?? null,
      customer_id: customerId,
      lines: toCartLines(lines),
      payments,
      is_down_payment: isDownPayment,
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
      <ScanToast toast={toast} />
      {config.terminalShowShiftTime && <ShiftBar />}

      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <ScanBarcode
            size={16}
            className="pointer-events-none absolute left-8 top-1/2 -translate-y-1/2 text-slate-400"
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
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-14 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            autoFocus
          />
        </div>
        <button
          type="button"
          title={t("checkout.voice.holdToTalk")}
          disabled={modalOpen || voice.transcribing}
          onMouseDown={voice.start}
          onMouseUp={voice.stop}
          onMouseLeave={() => voice.recording && voice.stop()}
          onTouchStart={(e) => {
            e.preventDefault();
            voice.start();
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            voice.stop();
          }}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            voice.recording
              ? "animate-pulse border-red-400 bg-red-50 text-red-600"
              : "border-slate-300 bg-white text-slate-500 hover:border-blue-400 hover:text-blue-600"
          }`}
        >
          <Mic size={16} />
        </button>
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
          showTax={config.terminalShowTax}
          showCard={config.terminalShowCardPayment}
        />
      </div>

      {showTender && quoteQuery.data && (
        <TenderModal
          totalCents={quoteQuery.data.total_cents}
          submitting={checkout.isPending}
          error={checkout.isError ? (checkout.error as Error).message : null}
          onConfirm={handleTenderConfirm}
          onClose={() => setShowTender(false)}
          showCard={config.terminalShowCardPayment}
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
          store={storeQuery.data}
          onClose={() => setShowInvoice(false)}
        />
      )}
    </div>
  );
}
