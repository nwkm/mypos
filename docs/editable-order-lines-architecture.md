# Editable Order Lines Architecture

This document describes the technical design of the editable order lines feature.

## Overview

The editable order lines feature allows managers to adjust quantity and unit price on completed orders via an inline editing interface. This requires:

1. **Backend:** Update sale lines with inventory/FIFO reconciliation
2. **Frontend:** Reusable inline edit UI components
3. **Workflow:** React Query mutation with cache invalidation

## Components

### 1. `useInlineEdit` Hook

**File:** `src/components/ui/useInlineEdit.ts`

**Purpose:** Manage editing state for a single table cell with value validation and save callback.

**Signature:**
```typescript
export interface UseInlineEditOptions<T> {
  value: T;
  originalValue: T;
  toEditString: (value: T) => string;
  parse: (s: string) => T | null;
  onSave: (value: T) => Promise<unknown>;
}

export interface InlineEditState {
  editing: boolean;
  draft: string;
  setDraft: (s: string) => void;
  edited: boolean;
  saving: boolean;
  commit: () => Promise<void>;
  cancel: () => void;
}

export function useInlineEdit<T>(options: UseInlineEditOptions<T>): InlineEditState
```

**Behavior:**
- Initialize `editing = false`, `draft = ""`, `edited = false`, `saving = false`
- On edit start: `editing = true`, `draft = toEditString(value)`
- User types: `draft` updates in real-time
- `commit()`: parse `draft` → validate (not null) → check changed from original → call `onSave()` → wait for completion
- `cancel()`: exit edit mode without saving
- `edited` flag: true if current value differs from original (for visual "modified" indicator)

**Key features:**
- Generic `<T>` for any data type (qty: number, price: cents, text, etc.)
- Caller provides `parse()` and `toEditString()` for type-specific formatting
- Callback is async but hook doesn't manage loading state globally (caller decides)
- Original value is immutable; always reverts to it on cancel

### 2. `EditableCell` Components

**File:** `src/components/ui/EditableCell.tsx`

**Purpose:** Presentational components for inline cell editing.

**Components:**

#### `EditableValue`
```typescript
export function EditableValue({
  state: InlineEditState;
  value: number;
  format: (n: number) => string;
  align?: "right" | "left";
}): JSX.Element
```

- If `state.editing`: render `<input>` with `state.draft` value, auto-focus and position cursor at end on enter edit mode
- If not editing: render `<span>` with formatted value
- Visual: orange text if `state.edited` to show the cell has been modified
- On Enter: save (via `state.commit()`)
- On Escape: cancel (via `state.cancel()`)
- On blur: cancel

#### `EditableActions`
```typescript
export function EditableActions({
  state: InlineEditState;
  disabled?: boolean;
}): JSX.Element
```

- If `state.editing` and value was modified: show undo (↶) icon to revert
- Otherwise: show pencil (✏) icon to enter edit mode
- Disabled state: icons are grayed out and click is no-op
- Used in dedicated column next to value column for alignment

### 3. Backend: `update_line` Repository Function

**File:** `src-tauri/src/db/repositories/orders.rs`

**Signature:**
```rust
pub async fn update_line(
    pool: &DbPool,
    sale_line_id: &str,
    qty: Option<i32>,
    unit_price_cents: Option<i64>,
    actor_id: &str,
) -> Result<OrderDetail, UpdateLineError>
```

**Behavior:**
1. **Validation:**
   - If `qty` provided: must be >= 1
   - If `unit_price_cents` provided: must be >= 0

2. **Fetch line state:**
   - Query current qty, price, discount, variant_id, sale_id, store_id, order status
   - Return `NotFound` if line doesn't exist
   - Return `Voided` if order status is "voided"

3. **Recompute line totals:**
   - New line gross = new_qty × new_unit_price
   - Line tax = tax_rate.apply(gross - discount)
   - Line total = gross - discount + tax
   - Query variant's tax_rate_id

4. **Inventory reconciliation (if qty changed):**
   - Calculate delta = new_qty - old_qty
   - If delta > 0 (increase):
     - Consume FIFO cost lots for the additional units
     - Record consumptions against this line
   - If delta < 0 (decrease):
     - Return FIFO cost lots (reverse consume)
   - Record inventory movement entry with actor_id

5. **Update sale_lines table:**
   - Set new qty, new unit_price_cents, recomputed line totals

6. **Re-sum sale header:**
   - Recalculate sale subtotal, tax, grand total from all its lines
   - Update sales table

7. **Return updated OrderDetail:**
   - Re-fetch order detail and return it (for client cache update)

**Error handling:**
- `InvalidQty` — qty < 1
- `InvalidPrice` — price < 0
- `NotFound` — sale_line_id doesn't exist
- `Voided` — order is voided
- `Db(sqlx::Error)` — database errors (constraint violation, connection, etc.)

### 4. Tauri Command

**File:** `src-tauri/src/commands/orders.rs`

```rust
#[tauri::command]
#[specta::specta]
pub async fn update_sale_line(
    state: State<'_, AppState>,
    sale_line_id: String,
    qty: Option<i32>,
    unit_price_cents: Option<i64>,
) -> Result<OrderDetail, String>
```

**Behavior:**
- Require `refund.create` permission (only managers/admins can edit orders)
- Call `orders::update_line()` with actor_id from session
- Return `OrderDetail` on success, error string on failure

### 5. Frontend API & Hook

**File:** `src/features/orders/api.ts`
```typescript
updateLine: (saleLineId: string, patch: { qty?: number; unitPriceCents?: number }) =>
  unwrap(commands.updateSaleLine(saleLineId, patch.qty ?? null, patch.unitPriceCents ?? null))
```

**File:** `src/features/orders/hooks.ts`
```typescript
export function useUpdateSaleLine(saleId: string | undefined) {
  return useMutation({
    mutationFn: (patch) => ordersApi.updateLine(patch.saleLineId, patch),
    onSuccess: (detail) => {
      queryClient.setQueryData(["orderDetail", saleId], detail);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}
```

**Behavior:**
- Mutation wraps `ordersApi.updateLine()`
- On success: update the `["orderDetail", saleId]` cache with returned detail (prevents refetch)
- On success: invalidate `["orders"]` list (next page load will refetch)
- Provides `isError`, `error`, `isPending` for UI feedback

### 6. OrderDetailPage Integration

**File:** `src/features/orders/OrderDetailPage.tsx`

**Structure:**
- Snapshot each line's original qty/price when order detail first loads
- For each line, create two `useInlineEdit` states: one for qty, one for price
- Render `OrderLineRow` component per line with editable fields
- Pass `onSaveQty` and `onSavePrice` callbacks to call `updateSaleLine.mutateAsync()`

**Handlers:**
```typescript
onSaveQty: (qty) => updateSaleLine.mutateAsync({ saleLineId: line.id, qty })
onSavePrice: (unitPriceCents) => updateSaleLine.mutateAsync({ saleLineId: line.id, unitPriceCents })
```

**State:**
- `originals`: Map of line id → `{ qty, unit_price_cents }` captured on first load
- Reset whenever route's `saleId` changes (navigating to different order)

**UI:**
- Table with columns: Product, Qty (editable), Price (editable), Total
- EditableActions icons between Qty and Price columns
- Error message displayed below table if mutation fails
- Disabled state when order is voided

## Data Flow

### Edit Qty Workflow

```
User clicks pencil next to qty
  ↓
qtyState.editing = true, draft = "10" (old value)
  ↓
User types "12" and presses Enter
  ↓
qtyState.commit() → parse("12") → 12 (valid)
  ↓
Check 12 !== 10 (original)
  ↓
Call onSaveQty(12)
  ↓
updateSaleLine.mutateAsync({ saleLineId, qty: 12 })
  ↓
API calls update_sale_line command
  ↓
Backend:
  - Fetch current line (qty=10, price, etc.)
  - Calculate delta = 12 - 10 = 2
  - Consume 2 more units from FIFO cost lots
  - Record consumptions for this line
  - Update sale_lines: qty=12
  - Recalculate line total = 12 × price × (1 + tax) - discount
  - Re-sum sale header totals
  - Return OrderDetail
  ↓
onSuccess callback:
  - setQueryData(["orderDetail", saleId], OrderDetail)
  - invalidateQueries(["orders"])
  ↓
UI re-renders with new OrderDetail
  - qtyState.editing = false
  - Display new qty (12) with orange text
  - Line total updated
  - Sale header totals updated
```

### Cancel/Undo Workflow

```
User clicks undo icon (or presses Escape)
  ↓
qtyState.cancel()
  ↓
qtyState.editing = false
qtyState.edited = false (reset to original)
  ↓
UI re-renders showing original value with no orange text
```

## Design Decisions

### Separation of Concerns

**Decision:** Separate `useInlineEdit` hook (logic) from `EditableCell` components (presentation).

**Rationale:**
- `useInlineEdit` can be used in non-table contexts (form fields, lists, etc.)
- `EditableCell` can be swapped for different styling without changing the hook
- Easier to test logic and UI independently

### Immutable Original Value

**Decision:** Store and revert to `originalValue`, not `value`, on cancel.

**Rationale:**
- User can't lose data if page re-renders while editing (though rare with React)
- "Undo" always goes back to what was on page load, not the last saved value
- Aligns with typical "edit session" UX (start fresh per page open)

### Async onSave with Hope-driven UI

**Decision:** Don't wait for `onSave()` success before updating UI; show optimistic state.

**Rationale:**
- Callback is responsible for cache invalidation; hook doesn't enforce wait
- Caller can show loading state via mutation status
- Allows fast feedback to user (field becomes normal immediately after Enter)

### Validation in Hook, Errors in Caller

**Decision:** Hook validates (parse returns null) but doesn't show errors.

**Rationale:**
- Hook doesn't know how to display errors (might be toast, alert, inline, etc.)
- Caller decides error UX
- Example: `onSaveQty` throws if qty < 1; OrderDetailPage catches and renders error below table

### Original Value Snapshot in Page, Not Component

**Decision:** OrderDetailPage snaps original values on detail load; passes to OrderLineRow.

**Rationale:**
- Ensures all rows in the same order share the same baseline (avoids per-row inconsistency)
- Reset when navigating to a different order (via route change)
- Simpler than managing snapshots in component state for many rows

## Testing Strategy

### Unit Tests (useInlineEdit)

- Mock `parse` and `toEditString` callbacks
- Test state transitions: `editing`, `draft`, `edited`, `saving`
- Test `commit()` with valid/invalid values
- Test `cancel()` reverts to original
- Test `setDraft()` updates draft without saving

### Integration Tests (EditableCell + useInlineEdit)

- Render cell in display mode, verify value shows
- Click pencil, verify enters edit mode and input focuses
- Type new value, press Enter, verify `state.commit()` called
- Type invalid value, press Enter, verify `state.commit()` called but save failed gracefully
- Click undo, verify reverts to original
- Blur input, verify cancels edit

### Page Tests (OrderDetailPage)

- Load order, verify all lines display
- Edit qty on one line, verify backend called with correct saleLineId/qty
- Verify line total updates after successful save
- Edit price on another line, verify backend called
- Verify error displayed on failed save
- Edit multiple lines, verify all saves work independently
- Load different order, verify original values snapshot resets

### E2E Tests

- Complete order at register
- Navigate to order detail
- Edit qty down (verify stock increases)
- Edit qty up (verify stock decreases, FIFO lots consumed)
- Edit price
- Verify order summary totals updated correctly
- Reload page, verify persisted changes still visible

## Future Enhancements

1. **Batch Edit:** Select multiple lines and adjust all qty by +/- percentage
2. **Reason Field:** Ask user why they're editing (audit trail improvement)
3. **Edit Discount:** Adjust per-line discount
4. **Delete Line:** Remove line entirely (if qty not partially fulfilled elsewhere)
5. **Partial Fulfillment:** Track which portion of a line was fulfilled vs. returned
6. **Edit Reason Dropdown:** Pre-defined reasons (data entry error, customer request, damage, etc.)
7. **Audit UI:** Show edit history for each order (who edited what, when)
