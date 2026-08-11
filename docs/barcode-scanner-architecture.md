# Barcode Scanner Architecture

This document describes the technical design of the barcode scanner system in the POS app.

## Overview

The barcode scanner system provides reusable keyboard-input buffering and routing for rapid barcode data capture across the app. It's built on a single extracted hook that can be instantiated in multiple pages with different handlers.

## Components

### 1. `useBarcodeScanner` Hook

**File:** `src/hooks/useBarcodeScanner.ts`

**Purpose:** Capture and buffer rapid keystrokes from an HID barcode scanner, then invoke a callback with the complete scanned code.

**Signature:**
```typescript
export interface UseBarcodeScannerOptions {
  enabled: boolean;
  onScan: (code: string) => void;
  idleMs?: number; // default 80
}

export function useBarcodeScanner(options: UseBarcodeScannerOptions): void
```

**Behavior:**
- Listens to `window` `keydown` events
- Ignores keystrokes when `document.activeElement` is an `<input>`, `<textarea>`, or `isContentEditable` element
- Accumulates single-character keystrokes into a buffer
- Resets buffer after `idleMs` (default 80ms) of inactivity
- On `Enter` or `Tab`, calls `onScan(buffer)` and clears the buffer
- `onScan` ref is updated per render to always call the latest callback (avoids stale closures)

**Key design decisions:**
- No external dependencies; uses native DOM APIs only
- Single effect per enabled hook (two effects total: one for ref update, one for listener)
- Editable-element check is generic (no per-page ref list needed)
- Caller is responsible for async/await on `onScan` (hook itself is not async)

### 2. `ScanToast` Component

**File:** `src/components/ui/ScanToast.tsx`

**Purpose:** Provide lightweight toast notifications for scan feedback without pulling in a toast library.

**API:**
```typescript
export type ScanToastTone = "success" | "info" | "error";

export function useScanToast(): {
  toast: { message: string; tone: ScanToastTone } | null;
  show: (message: string, tone?: ScanToastTone) => void;
};

export function ScanToast({ toast }: { toast: Toast | null }): JSX.Element | null
```

**Behavior:**
- `useScanToast()` hook manages toast state
- `show()` method sets the toast and schedules auto-dismiss (~2.5s)
- Clears any prior timeout before scheduling new one (prevents overlaps)
- `<ScanToast />` renders a fixed-position banner with Tailwind styling (bottom-right)
- Tone determines background color (green/success, blue/info, red/error)

**Design:**
- Intentionally simple; not a full notification system
- Good for scan feedback without UI clutter
- Can be paired with keyboard indication or beep (future enhancement)

## Integration Points

### RegisterPage (Checkout/Sales)

**File:** `src/features/checkout/RegisterPage.tsx`

**Usage:**
```typescript
useBarcodeScanner({
  enabled: !modalOpen,
  onScan: lookupBarcode,
});
```

**Behavior:**
- Hook disabled when modal (tender, receipt, invoice) is open
- Calls `lookupBarcode(code)` → `catalogApi.findByBarcode()` → `addItem()` to cart
- No visual feedback (silent on failure, consistent with sales workflow)
- Original inline effect replaced by hook (behavior-preserving refactor)

### ProductForm (Create/Edit)

**File:** `src/features/catalog/ProductForm.tsx`

**Usage:**
```typescript
const { toast, show: showToast } = useScanToast();

useBarcodeScanner({
  enabled: true,
  onScan: (code) => {
    setValue("barcode", code, { shouldValidate: true });
    showToast(t("catalog.form.barcodeScanned"), "success");
  },
});
```

**Behavior:**
- Hook always enabled while form is rendered
- Scans call `setValue()` (react-hook-form) to update the barcode field
- Success toast shows feedback
- Works on both create (`/products/new`) and edit pages
- Optional: barcode field can be pre-filled via search param (`?barcode=<code>`)

**Pre-fill mechanism:**
- Route file (`src/routes/_app.products.new.tsx`) uses `validateSearch` to extract `barcode` param
- `NewProductPage.tsx` reads search param via `useSearch()` and passes to form as `initialBarcode` prop
- Form's `defaultValues` includes `barcode: initialBarcode`

### InventoryPage (Stock Management)

**File:** `src/features/inventory/InventoryPage.tsx`

**Usage:**
```typescript
async function handleScan(code: string) {
  const hit = await catalogApi.findByBarcode(session.store_id, code.trim());
  if (hit) {
    // Match found: jump to item, expand receive row, auto-focus
    setQuery("");
    const idx = rows.findIndex(r => r.variant_id === hit.variant_id);
    setPage(Math.floor(idx / pageSize) + 1);
    setExpandedVariantId(hit.variant_id);
    setPendingFocusVariantId(hit.variant_id);
    showToast("Found " + hit.product_name, "success");
  } else {
    // No match: offer to create
    showToast("Barcode not found", "info");
    navigate({ to: "/products/new", search: { barcode: code } });
  }
}

useBarcodeScanner({ enabled: !!session, onScan: handleScan });
```

**Behavior:**
- **Match path:** 
  - Clear search filter to reveal the matched product
  - Calculate which page the product is on (unfiltered index ÷ pageSize)
  - Update pagination to jump to that page
  - Set `expandedVariantId` to mark the row for expansion
  - Set `pendingFocusVariantId` to flag auto-focus
  - Show success toast with product name
  - When row renders, `useEffect` fires to scroll into view and focus the receive-qty input
- **No-match path:**
  - Show info toast
  - Navigate to product creation form with barcode pre-filled
  - User creates the product and returns to inventory
  - Next scan of the same barcode hits the match path

**State lifting:**
- Pagination `page` and expansion `expandedVariantId` lifted from `InventoryRow` to `InventoryPage`
- Enables page jump and row targeting on scan
- `InventoryRow` receives `expanded`, `onToggleExpanded`, `autoFocusReceive`, `onAutoFocusConsumed` as props
- Auto-focus effect in `InventoryRow` uses `rowRef` and `receiveInputRef` to scroll and focus

**Post-receive behavior:**
- `handleReceive()` blurs the active element after a successful mutation
- Blur clears focus from the receive-qty input → listener resumes capturing scans
- Allows rapid scans without manual click-away between items

## Data Flow

### Scan → Lookup → Action

```
1. User scans barcode (scanner emits keystrokes)
   ↓
2. useBarcodeScanner buffers and detects 80ms idle or Enter/Tab
   ↓
3. onScan callback invoked with buffered code
   ↓
4. Handler performs async lookup via catalogApi.findByBarcode()
   ↓
5. If match: immediate UI update (pagination, expand, focus, toast)
   If no match: navigate to create form with barcode param
   ↓
6. UI reflects state; user can proceed immediately
```

### Create Product Flow

```
Unknown barcode scanned on Inventory
   ↓
App navigates to /products/new?barcode=12345
   ↓
Route validateSearch extracts and validates barcode param
   ↓
NewProductPage reads search via useSearch()
   ↓
ProductForm receives initialBarcode prop
   ↓
Form field pre-filled with "12345"
   ↓
User types name, price, saves
   ↓
New product created with barcode linked
   ↓
User navigates back to Inventory, scans the barcode again
   ↓
Now matches; enters quantity and receives stock
```

## Key Design Decisions

### Single Reusable Hook vs. Per-Page Logic

**Decision:** Extract the scan logic into `useBarcodeScanner` used by all pages.

**Rationale:**
- Eliminates duplication (RegisterPage had inline effect, now removed)
- Consistent behavior across the app (same 80ms threshold, same editable-element handling)
- Easier to test and maintain in isolation
- Allows safe refactoring of the listener without touching each integration point

### Ref-based onScan vs. Dependency Array

**Decision:** Store `onScan` in a ref, update it in a separate effect, depend on `[enabled, idleMs]` only.

**Rationale:**
- Prevents recreating the listener on every `onScan` change
- Avoids bugs where stale closures capture old state (e.g., old `storeId`)
- Listener added/removed only when `enabled` or `idleMs` changes (rarely)

### No Async/Await in Hook

**Decision:** Hook calls `onScan` synchronously; caller handles async operations.

**Rationale:**
- Hook has a single responsibility: buffer and detect scan
- Caller (InventoryPage, ProductForm) decides whether to await the result
- Simpler hook interface; no need to propagate loading states

### Pagination Jump via Index Calculation

**Decision:** On scan match, compute page number: `Math.floor(unfiltered_index / pageSize) + 1`.

**Rationale:**
- Doesn't require re-filtering the entire list
- Works across page size changes (uses current `pageSize`)
- Single `setPage()` call triggers pagination update
- Product is guaranteed to be on the computed page (unless it was deleted concurrently, which is acceptable)

### Blur After Receive vs. Explicit Focus Reset

**Decision:** After successful `handleReceive()`, blur the active element instead of resetting a ref.

**Rationale:**
- Doesn't require coupling the receive button to `receiveInputRef`
- Blur works for any focused element (not just the receive input)
- Simpler mental model: "after you confirm, let go of the input"

## Future Enhancements

1. **Audio Feedback:** Play a beep on successful scan (useful in noisy environments)
2. **Error Handling:** Distinct toast for server errors vs. not-found
3. **Batch Scan Mode:** Toggle to accumulate multiple scans before confirming (for bulk shipments)
4. **Scan History:** Log scanned codes and timestamps for audit/debugging
5. **Scanner Configuration:** Allow users to adjust idle threshold or disable on certain pages
6. **QR Code Support:** Extend `catalogApi.findByBarcode` to handle QR codes (currently same code/barcode fields)

## Testing

### Unit Tests (useBarcodeScanner)

- Mock `window.addEventListener` and test listener attachment/removal
- Simulate keydown events and verify buffer accumulation
- Test 80ms idle timeout resets
- Verify `onScan` is called with correct code on Enter/Tab
- Verify ignoring of editable elements

### Integration Tests

- **RegisterPage:** Scan a known SKU, verify item adds to cart
- **ProductForm:** Scan a barcode on `/products/new`, verify field fills
- **InventoryPage:** Scan match → verify pagination, row expansion, focus
- **InventoryPage:** Scan no-match → verify navigation to create form with param

### Manual Testing

- See barcode-scanner-guide.md for user testing steps
- Use a real scanner or simulate keystrokes for testing
