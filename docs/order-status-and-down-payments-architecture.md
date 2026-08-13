# Order Status & Down Payments Architecture

This document describes the technical design of down payments: collecting a partial
tender either at checkout or after the fact on the Order Detail page, and tracking
an order's `completed` / `incomplete` status as it gets paid off.

## Overview

Previously `sales.status` only had two values, `completed` and `voided` — every sale
was fully tendered at checkout or it didn't exist. This feature adds a third status,
`incomplete`, for orders that were opened with less than the full amount collected,
and the machinery to pay down the remaining balance over time:

1. **Checkout (terminal):** the cashier can tender a down payment instead of full
   payment, creating the sale as `incomplete`.
2. **Order Detail:** a manager can manually toggle an order's status, and — while
   `incomplete` — record additional down payments against it, capped at the
   remaining balance.
3. **Auto-completion:** whenever a payment (or a price edit) brings the paid total
   up to the order total, the order flips back to `completed` automatically.

## Data Model

### `sales.status`

```sql
status TEXT NOT NULL CHECK (status IN ('completed', 'incomplete', 'voided')) DEFAULT 'completed'
```

Migration `0005_order_status_incomplete.sql` widens the existing two-value CHECK
constraint. SQLite can't `ALTER` a CHECK constraint, so the migration rebuilds the
`sales` table (create `sales_new` with the new constraint → copy rows → drop old →
rename). See **Migration Mechanics** below for why this required a `db::connect()`
change, not just a migration file change.

### `payments`

Unchanged — `id, sale_id, method ('cash'|'card_manual'), amount_cents, created_at`.
A down payment is just an ordinary `payments` row; "remaining balance" is never
stored, it's always computed as `sales.total_cents - SUM(payments.amount_cents)`,
consistent with how reports already compute everything live rather than caching
totals.

## Migration Mechanics: Why `db::connect()` Changed

SQLite's documented procedure for a schema change a CHECK constraint doesn't support
requires foreign-key enforcement to be off for the whole rebuild, because other
tables (`sale_lines`, `payments`, …) have an enforced `FOREIGN KEY REFERENCES
sales(id)`, and `DROP TABLE sales` would otherwise trip a constraint violation on
the dangling children mid-rebuild.

The catch: `PRAGMA foreign_keys` is a documented no-op once a transaction has
started, and sqlx's SQLite migrator (`sqlx-sqlite` 0.8.6) always wraps each
migration in its own transaction — it does not honor the `-- no-transaction`
directive that other sqlx backends respect. So a migration file can't disable FK
enforcement for itself no matter what it does internally.

**Fix:** `db::connect()` (`src-tauri/src/db/mod.rs`) now runs migrations against a
short-lived pool opened with `foreign_keys(false)`, closes it, then opens the real
app pool with `foreign_keys(true)` for normal operation:

```rust
let migrate_pool = SqlitePoolOptions::new()
    .max_connections(1)
    .connect_with(options.clone().foreign_keys(false))
    .await?;
sqlx::migrate!("./migrations").run(&migrate_pool).await?;
migrate_pool.close().await;

let pool = SqlitePoolOptions::new()
    .max_connections(8)
    .connect_with(options.foreign_keys(true))
    .await?;
```

The migration itself ends with `PRAGMA foreign_key_check;` as a self-documenting
integrity check, and needs no `BEGIN`/`COMMIT` — sqlx already wraps the whole file
in one transaction.

## Backend: Order Detail (`src-tauri/src/db/repositories/orders.rs`)

### `toggle_status`

```rust
pub async fn toggle_status(
    pool: &DbPool,
    sale_id: &str,
    actor_id: &str,
) -> Result<OrderDetail, ToggleStatusError>
```

Flips `completed` ↔ `incomplete`. Rejects (`ToggleStatusError::Voided`) if the sale
is voided — a voided order can only be reversed via refund, not toggled. Writes an
audit entry (`sale.status_toggled`). No constraint on remaining balance: a manager
can toggle a fully-paid order to `incomplete` (e.g. to flag it for review); the
Payment button simply stays hidden client-side since `remaining === 0`.

### `add_payment`

```rust
pub async fn add_payment(
    pool: &DbPool,
    sale_id: &str,
    amount_cents: i64,
    actor_id: &str,
) -> Result<OrderDetail, AddPaymentError>
```

Runs in a single transaction:
1. Reject `amount_cents <= 0` (`InvalidAmount`) or a voided sale (`Voided`).
2. Compute `remaining = total_cents - SUM(payments.amount_cents)`.
3. Reject if `remaining <= 0` (`AlreadyPaid`) or `amount_cents > remaining`
   (`ExceedsRemaining { remaining_cents }`) — the server enforces the cap
   independently of whatever the client sent.
4. Insert the payment via the existing `sales::insert_payment()` (same helper
   checkout uses).
5. If the new remaining hits `<= 0` and the sale is still `incomplete`, flip it to
   `completed` in the same transaction.
6. Audit entry (`sale.payment_added`).

### Closing a gap in `update_line`

A price edit on an `incomplete` order can also reduce `total_cents` below what's
already been paid. `update_line()` (the existing qty/price editor) got a one-line
guard right after it recomputes header totals:

```sql
UPDATE sales SET status = 'completed'
WHERE id = ? AND status = 'incomplete'
  AND total_cents <= (SELECT COALESCE(SUM(amount_cents), 0) FROM payments WHERE sale_id = ?)
```

This keeps all status transitions inside write-path transactions; `find_detail()`
stays a pure read with no side effects. `find_detail()`'s payments query also
gained `ORDER BY created_at ASC` so the new payment-history UI renders
chronologically.

### Commands (`src-tauri/src/commands/orders.rs`)

`toggle_order_status(sale_id)` and `add_order_payment(sale_id, amount_cents)`, both
gated on `refund.create` — the same manager-level permission that already gates
`refund_order` and `update_sale_line` on this page.

## Backend: Checkout Down Payment (`src-tauri/src/services/sale_service.rs`)

`CheckoutInput` gained `is_down_payment: bool`. In `checkout()`:

```rust
let (status, change_due) = if input.is_down_payment {
    let tendered_cents: i64 = input.payments.iter().map(|p| p.amount_cents).sum();
    if tendered_cents <= 0 {
        return Err(CheckoutError::InvalidDownPayment);
    }
    if tendered_cents > total.as_cents() {
        return Err(CheckoutError::DownPaymentExceedsTotal { tendered, total });
    }
    let status = if tendered_cents >= total.as_cents() { "completed" } else { "incomplete" };
    (status, Money::ZERO)
} else {
    // unchanged: full tender via domain::checkout::settle_tender
    ("completed", settle_tender(&tenders, total)?)
};
```

Down payments deliberately bypass `settle_tender` (which enforces `tendered >=
total` and change-making rules) rather than modifying it — `settle_tender` and its
existing test suite stay untouched, and the down-payment validation (`0 < tendered
<= total`) is a genuinely different rule, not a relaxation of the same one.

`sales::NewSale` gained an explicit `status: &str` field — previously `insert_sale`
didn't set the column at all and relied on `sales.status`'s SQL `DEFAULT
'completed'`. Down payments need to insert as `'incomplete'` directly, so the
status is now always passed explicitly by the caller.

`CheckoutRequest` (the Tauri command's request DTO) and the frontend
`CheckoutRequest` type both carry `is_down_payment` through unchanged from the
register UI down to `sale_service::checkout()`.

## Frontend

### Order Detail (`src/features/orders/OrderDetailPage.tsx`)

- `remaining = max(sale.total_cents - paid, 0)`, `isIncomplete = sale.status ===
  "incomplete"`, both derived every render from `detail` (no separate local state
  to keep in sync).
- Actions card: a status-toggle button (label swaps "Mark Incomplete" / "Mark
  Completed"), and — only when `isIncomplete && remaining > 0` — a "Payment"
  button opening an amount-entry modal (mirrors the existing refund
  confirm-modal pattern). The amount input is capped client-side at `remaining`
  and pre-filled with the full remaining amount; the server independently
  enforces the cap.
- Details card: a "Remaining" row (shown only when incomplete) and a
  chronological "Payment History" list rendered from `payments[]`.
- Because `toggle_status`/`add_payment`/`update_line` all return the fresh
  `OrderDetail` and mutations write it straight into the React Query cache via
  `setQueryData`, the status pill, button labels, and Payment button visibility
  all update on the next render with no separate "did it auto-complete?" check
  needed client-side.

### Checkout Terminal (`src/features/checkout/TenderModal.tsx`)

Added a Full Payment / Down Payment mode toggle:
- **Full Payment** (default): unchanged cash + card fields, Confirm disabled until
  `tendered >= total`.
- **Down Payment**: a single cash field, pre-filled with the total but editable
  down to any amount from $0.01 up to the total; Confirm enabled once `0 <
  amount <= total` (no full-coverage requirement); the change-due row is hidden
  since a down payment can't overpay.

`onConfirm` gained a second parameter, `isDownPayment: boolean`, threaded through
`RegisterPage.handleTenderConfirm` into the `is_down_payment` field of the
checkout mutation payload.

## Design Decisions

### `incomplete` is a real column value, not a derived UI state

**Decision:** Add a third `sales.status` value rather than computing
"incomplete-ness" from `total_cents` vs. `SUM(payments)` on every read.

**Rationale:** A manager needs to be able to *manually* toggle status independent
of the payment math (e.g. flag a fully-paid order for review, or decide a
partially-paid order should be treated as settled). A purely derived state
couldn't represent that. Remaining balance itself stays derived/live (matches the
rest of the codebase's reporting philosophy), but "is this order open" is a real,
toggleable fact.

### Reports need no changes

All report queries already filter `WHERE status = 'completed'` — an `incomplete`
order is automatically excluded until it's paid off or manually completed. This
is also the desired business behavior: don't count an unpaid balance as revenue.

### Down payment method is hardcoded to `cash`

Neither the Order Detail payment modal nor the terminal's Down Payment mode
expose a method selector — both always insert a `payments` row with `method =
"cash"`. The `payments.method` CHECK constraint (`'cash' | 'card_manual'`) is
unchanged; a method selector could be added later without a schema change.

### Auto-completion lives in write paths, not `find_detail()`

The only two things that can move `remaining` are adding a payment
(`add_payment`) and editing a price (`update_line`) — both are transactional
writes, so both got a one-line "did this newly satisfy remaining <= 0" check
inline. `find_detail()` stays a pure read. This avoids a GET-that-mutates-state
pattern and keeps every status transition auditable at the point it happens.

## Testing Strategy

- `src-tauri/tests/orders.rs`: `toggle_status` happy path and voided-order
  rejection; `add_payment` happy path, auto-completion on remaining-hits-zero,
  and all four rejection cases (voided, already paid, invalid amount, exceeds
  remaining).
- `src-tauri/tests/checkout.rs`: down payment under total (creates `incomplete`),
  down payment covering the exact total (creates `completed` directly), and the
  two rejection cases (`InvalidDownPayment`, `DownPaymentExceedsTotal`).

## Future Enhancements

1. Method selector for down payments (currently hardcoded to `cash`).
2. Reminder/notification for orders that have sat `incomplete` past some age.
3. Refund support for a partially-paid `incomplete` order (currently `void()`
   voids the whole order regardless of what's been paid so far).
4. Surface `is_down_payment`/remaining balance on the terminal's post-sale
   receipt/complete modal, not just on Order Detail.
