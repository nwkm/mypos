# Changelog

## [Unreleased]

### Added

#### Order Status & Down Payments
- **Feature**: Orders can now be partially paid instead of requiring full tender. `sales.status` gained a third value, `incomplete`, alongside `completed`/`voided`.
- **Checkout (terminal)**: The tender screen now has a Full Payment / Down Payment toggle. Down Payment mode shows a single cash field pre-filled with the total, editable down to any amount from $0.01 up to the total. A down payment under the total creates the sale as `incomplete`; a down payment covering the total creates it `completed` directly, same as normal checkout.
- **Order Detail**: Managers can manually toggle an order between `completed`/`incomplete` (`refund.create` permission, same as refund/line-edit). While `incomplete`, a **Payment** button opens a modal to record another payment, capped at the remaining balance and timestamped automatically. A new "Payment History" list shows every payment with amount and date.
- **Auto-completion**: Whenever a payment or a price edit brings the paid total up to the order total, the order automatically flips to `completed` and the Payment button disappears.
- **Reports**: No changes needed — reports already filter to `status = 'completed'`, so `incomplete` orders are excluded until paid off or manually completed.
- **Backend**:
  - Migration `0005_order_status_incomplete.sql` widens the `sales.status` CHECK constraint (SQLite table rebuild, since CHECK constraints can't be altered in place).
  - `db::connect()` now runs migrations against a `foreign_keys(false)` pool before opening the real app pool with `foreign_keys(true)` — required because sqlx's SQLite migrator always wraps each migration in its own transaction, where `PRAGMA foreign_keys` is a no-op, so it has to be set at connect time instead.
  - `orders::toggle_status()` and `orders::add_payment()` (new), plus a guard in `orders::update_line()` that also auto-completes an order if a price edit drops the total to or below what's already been paid.
  - `sale_service::checkout()` gained an `is_down_payment` branch with its own validation (`0 < tendered <= total`), independent of the existing `settle_tender` full-coverage rule used by normal checkout.
  - `sales::NewSale` now takes an explicit `status` field (previously relied on the `sales.status` column's SQL default).
- See `docs/order-status-and-down-payments-architecture.md` and `docs/order-status-and-down-payments-guide.md` for details.

#### FIFO Cost Lots (Cost Price by Receipt)
- **Feature**: Inventory now tracks cost per receipt instead of a single global cost price. Each purchase order receipt creates a **cost lot** (quantity + unit cost + received date), and sales draw down the oldest lot first (FIFO).
- **Impact on Pricing**: When a product is sold, the system consumes cost lots from oldest to newest and snapshots the true blended unit cost onto that sale line. If stock was added via manual adjustment (no lot), it falls back to the manual `cost_cents` field as a default.
- **Impact on Reporting**: Profit/COGS reports now use the actual historical cost at the time of each sale, not today's cost. This fixes a bug where editing `product_variants.cost_cents` would retroactively change profit for all past sales.
- **UI**: Product edit page now displays a read-only "Cost lots" panel showing remaining inventory by lot (received date, qty remaining / qty received, unit cost), only when editing an existing product with receipts.
- **Backend**: 
  - New `cost_lots` table with FIFO index.
  - `sale_lines` now includes `unit_cost_cents_snapshot` (the cost per line at sale time).
  - `sale_line_cost_consumptions` table for audit trail of which lots a sale drew from.
  - `purchase_service::receive_purchase_order` auto-creates lots from PO lines.
  - `sale_service::checkout` FIFO-consumes lots and records consumption audit records.
  - `reports::sales_summary` uses snapshot cost, not live variant cost.
- **Database**: Migration `0004_cost_lots.sql` adds schema. No data loss; existing products default to manual cost fallback.

### Implementation Details

See `/src-tauri/src/db/repositories/cost_lots.rs` for the FIFO consumption logic, and `/src/features/catalog/ProductForm.tsx` for the cost-lots UI panel.

### Known Limitations

- **Refunds**: Not yet integrated with cost lots. A refund voids the sale but does not reverse lot consumption or return stock. Pre-existing behavior, not a regression.
