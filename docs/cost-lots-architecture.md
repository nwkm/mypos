# FIFO Cost Lots Architecture

## Overview

Cost lots implement standard **FIFO (First-In-First-Out) inventory costing**, where each receipt of stock is tracked as a separate "lot" with its own unit cost and received date. When stock is sold, the oldest lot(s) are consumed first, and the true historical cost is recorded on the sale for accurate COGS and profit reporting.

### Problem Solved

Before cost lots:
- `product_variants.cost_cents` was a single flat number, manually edited on the product form.
- When cost changed, all historical sales retroactively used the new cost, making past profit reports incorrect.
- If a vendor raised prices, editing `cost_cents` would silently rewrite the cost of all prior sales.

With cost lots:
- Each PO receipt captures a unit cost that never changes.
- Sales snapshot the true cost at sale time.
- Profit/COGS reports are historically accurate.
- `product_variants.cost_cents` is now a fallback for stock added outside of PO receiving (manual adjustments).

## Data Model

### Tables

#### `cost_lots` (new)
```sql
CREATE TABLE cost_lots (
    id TEXT PRIMARY KEY,                    -- UUIDv7
    store_id TEXT NOT NULL,                 -- which store
    variant_id TEXT NOT NULL,               -- which product variant
    purchase_order_line_id TEXT,            -- PO line that created this lot (nullable for manual adds)
    unit_cost_cents INTEGER NOT NULL,       -- cost per unit, cents
    qty_received INTEGER NOT NULL,          -- original qty when received
    qty_remaining INTEGER NOT NULL,         -- unconsumed qty
    received_at INTEGER NOT NULL,           -- unix millis
    created_at INTEGER NOT NULL,            -- unix millis
    synced_at INTEGER                       -- optional, for sync engine
);

INDEX idx_cost_lots_fifo (store_id, variant_id, received_at, id);
```

#### `sale_lines` (modified)
- Added column `unit_cost_cents_snapshot INTEGER NOT NULL DEFAULT 0`
  - Stores the true blended unit cost for this line at the time of sale (computed by FIFO consume).

#### `sale_line_cost_consumptions` (new)
```sql
CREATE TABLE sale_line_cost_consumptions (
    id TEXT PRIMARY KEY,                    -- UUIDv7
    sale_line_id TEXT NOT NULL,             -- which sale line
    cost_lot_id TEXT,                       -- which lot it drew from (NULL = fallback cost)
    qty INTEGER NOT NULL,                   -- how many units from this lot
    unit_cost_cents INTEGER NOT NULL,       -- unit cost of that lot
    created_at INTEGER NOT NULL             -- when consumed
);

INDEX idx_sale_line_cost_consumptions_line (sale_line_id);
```

Audit trail: if a sale line drew from 2 lots (e.g., first lot was half-depleted), there are 2 rows here showing exactly where each unit was costed from.

## Flow Diagrams

### Receiving (Purchase Order)

```
1. User creates PO with lines [qty=50, unit_cost=$2.00], [qty=30, unit_cost=$2.20]
2. User clicks "Receive"
3. Backend: receive_purchase_order()
   - For each PO line:
     a. Record stock movement (qty_delta=50, reason='receive')
     b. Create cost lot (qty_received=50, unit_cost_cents=200, received_at=now)
   - Mark PO status='received'
   - Result: 2 new cost_lots rows, stock_levels incremented

4. DB State After:
   cost_lots row 1: variant_id=X, qty_received=50, qty_remaining=50, unit_cost_cents=200, received_at=2026-08-10T10:00Z
   cost_lots row 2: variant_id=X, qty_received=30, qty_remaining=30, unit_cost_cents=220, received_at=2026-08-10T10:01Z
   stock_levels: qty_on_hand=80 (for variant X, this store)
```

### Checkout / FIFO Consume

```
1. User scans/adds product variant X (qty=60) to cart and checks out
2. Backend: checkout()
   - For this line (qty_needed=60):
     a. Fetch variant cost_cents (fallback: $2.50)
     b. Call consume_fifo(store_id, variant_id=X, qty_needed=60, fallback=$2.50)
        - SELECT cost_lots WHERE variant_id=X, qty_remaining>0 ORDER BY received_at, id
        - Found: lot 1 (qty_remaining=50, unit_cost=200), lot 2 (qty_remaining=30, unit_cost=220)
        - Take 50 from lot 1 → UPDATE cost_lots SET qty_remaining=0 WHERE id=lot1
        - Take 10 from lot 2 → UPDATE cost_lots SET qty_remaining=20 WHERE id=lot2
        - Return consumptions: [{lot1, qty=50, cost=200}, {lot2, qty=10, cost=220}]
     c. Compute blended unit cost: (50*200 + 10*220) / 60 = 12200/60 ≈ 203 cents
     d. insert_sale_line(..., unit_cost_cents_snapshot=203)
     e. record_consumptions(sale_line_id, consumptions)
     f. record_movement(qty_delta=-60, reason='sale')

3. DB State After:
   cost_lots row 1: qty_remaining=0 (fully consumed)
   cost_lots row 2: qty_remaining=20 (partially consumed)
   sale_lines: unit_cost_cents_snapshot=203
   sale_line_cost_consumptions:
     - {sale_line_id=Y, cost_lot_id=lot1, qty=50, unit_cost=200}
     - {sale_line_id=Y, cost_lot_id=lot2, qty=10, unit_cost=220}
   stock_levels: qty_on_hand=20
```

### Fallback (No Lots)

```
1. Product variant Z has no purchase_order_lines (stock added via manual adjustment)
2. User sells qty=10 of variant Z
3. Backend: consume_fifo()
   - SELECT cost_lots WHERE variant_id=Z, qty_remaining>0
   - Result: empty (no lots)
   - All 10 units fall back to product_variants.cost_cents (e.g., $1.99)
   - Return consumptions: [{cost_lot_id=NULL, qty=10, cost=199}]
4. Result: sale_lines.unit_cost_cents_snapshot=199, no rows in sale_line_cost_consumptions
```

## Code Entry Points

### Backend (Rust)

**Receiving**:
- `src-tauri/src/services/purchase_service.rs::receive_purchase_order()`
  - Calls `cost_lots::create_lot()` per line (added after `inventory::record_movement()`).

**Checkout**:
- `src-tauri/src/services/sale_service.rs::checkout()`
  - For each line:
    1. Fetch `product_variants.cost_cents` as fallback.
    2. Call `cost_lots::consume_fifo()`.
    3. Compute weighted unit cost.
    4. Pass to `sales::insert_sale_line()` with snapshot cost.
    5. Call `cost_lots::record_consumptions()` to audit.

**Repo** (CRUD):
- `src-tauri/src/db/repositories/cost_lots.rs`:
  - `create_lot()` — insert a new lot with `qty_remaining = qty_received`.
  - `consume_fifo()` — transaction: walk lots oldest-first, UPDATE `qty_remaining`, return consumptions list.
  - `record_consumptions()` — bulk insert audit trail into `sale_line_cost_consumptions`.
  - `list_for_variant()` — fetch remaining lots for the product-edit UI (only `qty_remaining > 0`).

**Reporting** (COGS fix):
- `src-tauri/src/db/repositories/reports.rs::sales_summary()`
  - Changed from: `SUM(sl.qty * v.cost_cents)` (live cost, wrong for history)
  - Changed to: `SUM(sl.qty * sl.unit_cost_cents_snapshot)` (snapshot cost, correct)

### Frontend (React/TS)

**API**:
- `src/features/inventory/api.ts`: `listCostLots(variantId)`

**Hook**:
- `src/features/inventory/hooks.ts`: `useCostLots(variantId)`

**UI**:
- `src/features/catalog/ProductForm.tsx::CostLotsPanel`
  - Renders read-only table when editing a product with lots.
  - Shows: Received date, Qty remaining / received, Unit cost.
  - Falls back to "No receipts yet — using manual cost price." if no lots.

## Testing Checklist

1. **PO Receiving creates lots**:
   - Create PO with 2 lines (qty=50@$2.00, qty=30@$2.20).
   - Receive it.
   - Verify 2 cost_lots rows with correct unit costs and qty_remaining.
   - Product-edit page shows both lots in the panel.

2. **FIFO Consumption**:
   - Same setup as above.
   - Sell qty=60.
   - Verify sale_lines.unit_cost_cents_snapshot ≈ (50*200 + 10*220)/60 = 203.
   - Verify cost_lots: lot1 qty_remaining=0, lot2 qty_remaining=20.
   - Verify 2 rows in sale_line_cost_consumptions (one per lot).

3. **Fallback Cost**:
   - Create variant with no PO (manual stock only).
   - Set product_variants.cost_cents to $1.50.
   - Sell qty=10.
   - Verify sale_lines.unit_cost_cents_snapshot = 150.
   - Verify NO row in sale_line_cost_consumptions (NULL cost_lot_id would be one row if we logged fallback, but we don't here; check code if needed).

4. **Profit Reporting**:
   - Create two POs at different costs, receive both.
   - Sell from both (mixing lots).
   - View Reports → Sales summary.
   - Verify profit uses snapshot costs, not current product_variants.cost_cents.
   - Edit product_variants.cost_cents to a different value.
   - Verify profit report doesn't change (still uses historical snapshots).

## Future Enhancements

- **Lot-level edits**: Allow user to add/remove/adjust lots manually in the UI (currently read-only).
- **Refund integration**: Reverse lot consumption when a refund is issued.
- **Lot expiry tracking**: Add `expires_at` for FIFO rotation by expiration date, not just receipt order.
- **Average-cost option**: Alternate costing method; currently hard-coded to FIFO.
- **Weighted-average cost**: Auto-compute and update `product_variants.cost_cents` to the weighted average of remaining lots (informational).
