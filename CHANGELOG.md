# Changelog

## [Unreleased]

### Added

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
