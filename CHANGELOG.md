# Changelog

## [Unreleased]

### Changed

#### Neon Sync
- **Push to Neon**: The admin "Push to Supabase" sync mirror now targets Neon Postgres instead of Supabase — same one-way, on-demand snapshot push (drop/recreate/`COPY` per table, no FK constraints), just pointed at a different Postgres provider. Config file renamed `supabase.toml` → `neon.toml`; error codes renamed `SUPABASE_CONFIG_MISSING`/`SUPABASE_CONFIG_INVALID` → `NEON_CONFIG_MISSING`/`NEON_CONFIG_INVALID`. See the README's "Configuring Neon Sync" section and `docs/data-backup-sync-guide.md`.

### Fixed

#### Barcode Scanning
- **UPC-A/EAN-13 fallback**: Scanning a barcode now also matches the code with a leading zero added or stripped, so UPC-A codes registered as their 13-digit EAN form (or vice versa) still find the product.
- **Scanner timing**: Raised the scanner's idle threshold from 80ms to 300ms to reduce false negatives from slower hardware.
- **Register feedback**: Scanning now clears the search field immediately and shows a toast confirming the item added, or that the code wasn't found, instead of silently doing nothing on a miss.

### Changed

#### Terminal Tax Rate
- **Configuration page**: The Terminal section's "Show tax" toggle is replaced with a numeric "Tax rate (%)" field (0-100, default 0). This store-wide rate now drives checkout tax calculation directly, replacing the per-product `tax_rate_id` lookup that previously priced each cart line — checkout and order-line edits both price every line at the store's single configured rate.
- **Register display**: When the store's tax rate is 0%, the register's cart panel shows only the Total line (Subtotal and Tax are omitted, since they're equal to Total/zero). Any nonzero rate shows Subtotal, Tax, and Total as before.
- **Backend**: New `settings::tax_rate_bps()` reads and clamps (0-100) the `terminal.tax_rate_pct` setting, used by `sale_service::{quote_cart, checkout}` and `orders::update_line`. `update_store_setting` validates the value is a number in range before saving.
- **Tests**: New `tests/settings.rs` covers `tax_rate_bps` (default, conversion, clamping, unparsable input, per-store scoping) and unit tests for the command-level range validation; `CurrentSalePanel.test.tsx`/`ConfigurationPage.test.tsx` cover the register's tax-row visibility and the Configuration page's clamp-on-blur behavior.

### Added

#### Data Backup, Restore & Supabase Sync
- **Feature**: Three new admin actions on the Configuration page. **Export All Data** dumps every table to CSV, zipped into a single `YYYYMMDD-HHMMSS-global.zip` via a native save dialog. **Import (Replace Data)** picks a zip of that same shape and destructively replaces the entire local database — gated behind a preflight row-count preview and a typed store-name confirmation, with an automatic timestamped backup of the current database taken first. **Push to Supabase** does a one-way, on-demand snapshot push of the full local database to an external Supabase Postgres database (drop/recreate/`COPY` per table, no FK constraints on the mirror).
- **Permission**: New `data.admin` permission (admin-only), separate from `config.manage` — full database replacement and external credential use are materially more sensitive than the existing display toggles on the same page.
- **Import safety**: The replacement database is always rebuilt from the *current* app's own migrations (never the export's schema), then bulk-inserted and checked with `PRAGMA foreign_key_check` before anything is swapped in; a failure leaves the live database completely untouched. Swapping in the new file closes the app's connection pool, so the frontend triggers a full app restart afterward rather than attempting a live in-process pool swap.
- **Supabase config**: Connection string lives in `<app_data_dir>/supabase.toml`, created by hand by an admin — never entered into the UI or stored in the SQLite database. See the README's "Configuring Supabase Sync" section for setup.
- **Backend**: New `admin_data` module (`export.rs`/`import.rs`/`sync.rs`/`config.rs`/`csvgen.rs`/`tables.rs`) and five new Tauri commands in `commands/admin_data.rs`. New dependencies: `zip`, `csv`, `tokio-postgres` (+ `tokio-postgres-rustls`/`rustls`/`webpki-roots` for TLS), `toml`, `chrono`, `tauri-plugin-dialog`.
- See `docs/data-backup-sync-architecture.md` and `docs/data-backup-sync-guide.md` for details.

#### Role-Based Permissions & Admin Configuration
- **Feature**: Three real permission tiers. Cashiers get a narrowed, mostly read-only experience (Terminal + shift/cash, view-only Orders/Products/Inventory). Managers get full parity with what was previously admin-only (product/category management, employee management, on top of everything they already had). Admins additionally get a new **Configuration** page.
- **Route guard**: A new `useRequirePermission` hook redirects to `/` when a role lacks a page's permission — previously only the sidebar hid links, so a cashier could still reach any page's URL directly.
- **Read-only enforcement**: Products, Orders, and Inventory stay reachable by every role (no redirect), but their mutating UI (New Product, Edit, refund/status/payment actions, receive/adjust stock) is hidden per-page based on the session's permissions, rather than maintaining separate read-only routes.
- **Configuration page**: 7 store-wide show/hide toggles across 3 sections — Products (tax rate, description, active column), Terminal (card payment, tax), Customers (loyalty, email). Backed by the previously-unused `settings` table; a setting an admin changes applies to every user at the store immediately.
- **Backend**: `roles.rs` permission constants updated (manager gains `catalog.manage`/`users.manage`; new `config.manage` is admin-only); new `settings` repository + commands (`list_store_settings` open to any session, `update_store_setting` admin-gated).
- See `docs/rbac-permissions-architecture.md` and `docs/rbac-permissions-guide.md` for details.

#### Barcode Printing
- **Feature**: A "Print barcode" button on the product form generates an EAN-13 label PDF and opens it in the OS's default PDF viewer, whose print command actually lists installed printers — `window.print()` doesn't wire up to a native print dialog in Tauri's webview, so it previously did nothing for both this button and the checkout invoice's existing Print button (now fixed the same way).
- **Backend**: New `save_temp_pdf` command writes a generated PDF to the app cache dir; the frontend hands the path to the opener plugin (`opener:allow-open-path`, scoped to that cache directory).
- **Admin scripts**: `cargo run --bin backfill_barcodes` assigns a unique EAN-13 to every product missing one; `cargo run --bin fix_barcode_checksums` corrects existing barcodes whose check digit was invalid (shape-valid but would fail a real scanner).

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

### Removed

#### Offline Voice-Controlled Cart Entry
- Reverted the push-to-talk voice input added on the Terminal page (hold a mic button, speak "add 3 milk", etc.). Offline speech-to-text via `whisper-rs` added a heavy native dependency and required an admin-provided model file (`<app_data_dir>/models/whisper.bin`) that wasn't part of a supported rollout path.
- Removes the `voice` backend module and `transcribe_voice` command, the `whisper-rs` dependency, the frontend `useVoiceCapture`/`parseVoiceCommand`/`resample` helpers, the mic button and handler in `RegisterPage`, and the macOS microphone entitlement/usage description (`Entitlements.plist`, `Info.plist`).

### Implementation Details

See `/src-tauri/src/db/repositories/cost_lots.rs` for the FIFO consumption logic, and `/src/features/catalog/ProductForm.tsx` for the cost-lots UI panel.

### Known Limitations

- **Refunds**: Not yet integrated with cost lots. A refund voids the sale but does not reverse lot consumption or return stock. Pre-existing behavior, not a regression.
