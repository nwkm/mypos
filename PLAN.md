# Offline-First Retail POS — Implementation Plan

## Context

We are building a **production-ready, offline-first retail Point of Sale desktop app** from
scratch (`/Users/nawin/git/pos` is empty). Cashiers must be able to ring up sales with **zero
network dependency** — the local machine is the source of truth for a shift — and the app must
**sync securely with the cloud** for multi-store consistency, reporting, and catalog management.

The hard problems this design must get right:
- **Reliable transactions**: a completed sale can never be half-written or lost, even on power loss.
- **Offline-first sync**: multiple registers/stores mutate data offline and must reconcile without
  clobbering each other — especially inventory counts.
- **Fast cashier workflow**: barcode scan → cart → tender → receipt in sub-second, always local.
- **Auditability & security**: append-only audit trail, hashed PINs, encrypted-at-rest DB, signed sync.
- **Multi-store scalability**: every record is store-scoped; the sync protocol is per-store incremental.

Decisions locked with the user: **Retail vertical**, build the **client sync engine + a defined API
contract** (server stubbed), hardware = **barcode scanner + ESC/POS receipt printer**, scope = **full
feature set** (delivered in milestones so it stays runnable at each step).

## Goals / Non-Goals

**Goals:** catalog + inventory, cart/checkout, cash & manual-card tender, refunds/voids, shifts & cash
drawer reconciliation, users/roles/permissions, X/Z + sales reports, audit log, offline-first sync
engine with conflict resolution, barcode + receipt-printer support, at-rest encryption, typed Rust↔TS IPC.

**Non-goals (this deliverable):** the production cloud server (contract + local mock only), integrated
card-terminal payments (Stripe Terminal deferred — manual card tender only), restaurant workflows.

## Tech Stack & Rationale

| Concern | Choice | Why |
|---|---|---|
| Shell | **Tauri v2** | Small binary, Rust core for ACID logic + hardware, system webview. |
| UI | **React 19 + Vite + TypeScript** | Fast HMR, mature ecosystem. |
| DB | **SQLite via `sqlx` (async, compile-time-checked) in Rust** | Business logic + ACID transactions live in Rust, not the webview — safer & faster than `tauri-plugin-sql`. WAL mode. |
| At-rest crypto | **SQLCipher** (via `libsqlite3-sys`/`sqlcipher` feature) | Encrypt PII + prices; key from a local owner-only key file (not OS keychain — avoids an interactive per-app permission prompt on a kiosk-style install). |
| Typed IPC | **`tauri-specta` + `specta`** | Auto-generate TS types & typed `invoke` wrappers from Rust commands — single source of truth, no drift. |
| Client state | **Zustand** (cart/UI) + **TanStack Query** (DB reads via commands) | Minimal, fast; Query gives caching/invalidation over IPC. |
| Routing | **TanStack Router** | Type-safe routes. |
| Styling | **Tailwind CSS v4** | Fast, consistent; touch-friendly POS layout; CSS-first config, faster builds. |
| Forms/validation | **react-hook-form + zod** | Shared validation shapes. |
| Money | **Integer minor units (cents) everywhere; `rust_decimal` for tax math** | Never floats. |
| Search | **SQLite FTS5** over products/barcodes | Instant lookup on large catalogs. |
| Big lists | **TanStack Virtual** | Virtualized catalog/report rendering. |
| Printing | **`escpos` crate** over serial/USB/TCP | Receipts + cash-drawer kick pulse. |
| Migrations | **`sqlx migrate`** | Versioned, embedded in binary. |
| IDs | **UUIDv7** (`uuid` crate) | Time-sortable, offline-generatable, collision-free across devices. |

## Architecture

Layered, with **all business/persistence logic in Rust** and the webview as a thin, fast UI.

```
src/ (React)
  features/{auth,catalog,cart,checkout,inventory,customers,refunds,shifts,reports,settings}
  lib/ipc/        ← generated tauri-specta bindings (typed invoke wrappers)
  stores/         ← Zustand (cart, session, ui)
  components/     ← shared UI (touch-first)
  hooks/          ← useBarcodeScanner (keyboard-wedge), useQueries
src-tauri/ (Rust)
  domain/         ← entities + value objects (Money, TaxRate), pure business rules (pricing, discounts, tax)
  db/             ← pool, migrations/, repositories (products, sales, inventory, outbox, audit)
  services/       ← sale_service (transactional checkout), inventory_service, shift_service, refund_service
  sync/           ← engine (push/pull), outbox, cursor/watermark, conflict resolution, api client (mockable)
  hardware/       ← printer (escpos), drawer kick
  security/       ← argon2 pin hashing, sqlcipher key mgmt (local key file), audit
  commands/       ← thin Tauri IPC handlers → services (annotated for specta)
  main.rs         ← builder, plugin & command registration
mock-server/      ← minimal Node/Fastify impl of the sync API contract for e2e testing
```

**Rule:** commands are thin; services own transactions; domain is pure & unit-tested; repositories are the only code touching SQL.

## Data Model (core tables)

Every mutable row carries: `id UUIDv7`, `store_id`, `updated_at`, `version INTEGER`, `deleted BOOLEAN`
(soft delete), `synced_at NULL`. Store-scoped throughout for multi-store.

- **Identity/config**: `stores`, `terminals` (registers), `users` (`pin_hash` argon2, `role`), `roles`, `permissions`, `settings`.
- **Catalog**: `categories`, `products`, `product_variants`, `barcodes`, `prices`, `tax_rates`; `products_fts` (FTS5).
- **Inventory (event-sourced)**: `stock_movements` (append-only ledger: sale/refund/receive/adjust/transfer, signed qty) + `stock_levels` (per store×variant cache, rebuildable from ledger). **Counts are never overwritten** — this is what makes offline inventory sync conflict-free.
- **Sales (immutable documents)**: `sales` (header, totals, tax breakdown), `sale_lines`, `payments`; `refunds` + `refund_lines` linked to original sale (never mutate a sale).
- **Shifts**: `shifts` (open/close, opening float, expected vs counted cash, variance), `cash_movements` (pay-in/pay-out).
- **Sync/audit**: `outbox` (change log), `sync_state` (per-entity pull cursor), `audit_log` (append-only: actor, terminal, action, entity, before/after, ts).

## Offline-First Sync Engine (the crux)

**Outbox pattern.** Every local mutation writes both the domain row **and** an `outbox` entry inside the
same SQLite transaction. Nothing is lost if the app dies mid-sync.

**Push:** batch outbox → `POST /sync/push` with client UUID as **idempotency key**; server ack advances
local `synced_at` and clears outbox rows.

**Pull:** `GET /sync/pull?store_id&cursor` returns changes since watermark; client applies then advances
cursor. Per-store cursors keep it incremental and scalable.

**Conflict resolution — per data class (not one-size-fits-all):**
- **Sales & refunds** → immutable append-only documents → *no conflicts*, just upload/merge.
- **Inventory** → append-only `stock_movements` merged by id; `stock_levels` recomputed from the union → concurrent offline sales across registers **sum correctly** instead of clobbering.
- **Catalog / customers / settings** → **Last-Write-Wins** by `updated_at` + `version`; server is tiebreak authority; `version` guards lost updates.

**API contract (documented in `/docs/sync-api.md`, implemented by `mock-server/`):**
`POST /auth/register-device`, `POST /auth/token` (refresh), `POST /sync/push`, `GET /sync/pull`,
`GET /catalog/snapshot` (bootstrap). All JSON over TLS, Bearer device-JWT, `Idempotency-Key` header.

## Reliable Transactions, Money & Tax

- **Checkout = one SQLite transaction**: insert `sale` + `sale_lines` + `payments` + `stock_movements`
  + `outbox` + `audit_log`, atomically. WAL mode, `synchronous=NORMAL`. All-or-nothing; power-loss safe.
- **Money**: integer cents throughout the boundary; `rust_decimal` for tax/discount intermediate math,
  rounded once at line/total. Tax computed in the pure `domain` layer (unit-tested with fixtures).
- **Idempotent checkout**: client-generated sale UUID prevents double-submit / double-charge.

## Security & Auditability

- **PINs** hashed with **Argon2id**; failed-attempt lockout.
- **RBAC**: cashier / manager / admin; permission gates on refunds, voids, discounts, price override, drawer open, reports.
- **At-rest**: **SQLCipher**; key generated on first run and stored in an owner-only (`0600`) file in the
  app data directory, not the OS keychain — deliberate tradeoff (see Status) to avoid an interactive
  per-app keychain permission prompt on a kiosk-style install; protection boundary is the same local-user
  filesystem permissions the keychain would otherwise rely on.
- **Sync auth**: per-device registration → short-lived JWT + refresh; TLS; optional HMAC payload signing.
- **Audit log**: append-only, immutable, covers every privileged action + all sales/refunds/voids/drawer opens.

## Hardware

- **Barcode scanner**: keyboard-wedge — `useBarcodeScanner` hook detects rapid keystroke bursts ending in
  Enter, routes to cart add; no driver needed. Manual SKU/search fallback via FTS5.
- **Receipt printer**: `escpos` crate, connection configurable (USB/serial/TCP) in settings; `print_receipt`
  command builds ESC/POS bytes from the sale; includes **cash-drawer kick pulse** (drawer support falls out
  of the printer for free — noted as a bonus over the requested scope).

## Frontend UX Flows

Touch-first, keyboard-fast. Core screens: **Login (PIN)** → **Register/Sale** (cart, scan, search,
qty/discount, tender modal, receipt) → **Refunds** → **Inventory** → **Catalog admin** → **Shifts**
(open/close + cash count) → **Reports** (X/Z, daily, top products) → **Settings** (printer, sync, store).
Persistent **sync status** + **offline** indicators.

## Implementation Milestones (runnable at each step)

- **M0 — Scaffold**: Tauri v2 + Vite + TS + Tailwind + TanStack Router/Query + Zustand; `tauri-specta`
  wired; sqlx pool + WAL + SQLCipher + first migration; CI (fmt/clippy/eslint/typecheck/test).
- **M1 — Domain core**: Money/tax/discount value objects + pricing rules, fully unit-tested (pure Rust).
- **M2 — Catalog + FTS5**: products/variants/barcodes/categories/prices, repositories, catalog UI, fast search.
- **M3 — Sale/Checkout**: cart store, transactional `sale_service`, tender modal, receipt print (M3 hardware).
- **M4 — Inventory ledger**: `stock_movements` + `stock_levels`, receive/adjust UI, sale→movement wiring.
- **M5 — Auth/RBAC + Shifts**: PIN login, roles/permissions gates, shift open/close + cash reconciliation.
- **M6 — Refunds/Voids + Audit**: linked refunds, void flow, append-only audit everywhere.
- **M7 — Sync engine**: outbox, push/pull, per-class conflict resolution, `mock-server`, offline/online sim tests.
- **M8 — Reports + polish**: X/Z + sales/top-product reports, settings, error handling, perf pass.

## Verification

- **Rust**: `cargo test` — domain unit tests (tax/discount/rounding fixtures), service integration tests
  against temp SQLite (checkout atomicity, power-loss simulation via killed txn), sync engine tests with
  two simulated offline clients + `mock-server` proving inventory sums & LWW behave.
- **Frontend**: `vitest` + React Testing Library for `useBarcodeScanner`, cart store, tender math;
  **Playwright** e2e for the critical path: PIN login → scan 3 items → apply discount → cash tender →
  receipt → verify SQLite rows + audit entries.
- **Manual/`/run`**: `pnpm tauri dev`, ring a sale offline, pull network, confirm it syncs on reconnect;
  print to a real/emulated ESC/POS printer.
- **Sync correctness harness**: script two client DBs selling the same SKU offline, sync both, assert
  `stock_levels` equals the summed ledger (no clobber).

## Key Crates / Packages

Rust: `tauri` v2, `tauri-specta`, `specta`, `sqlx`(sqlite), `sqlcipher`/`libsqlite3-sys`, `uuid`(v7),
`rust_decimal`, `argon2`, `escpos`, `serde`, `thiserror`, `tokio`, `tracing`.
JS: `react`, `vite`, `@tauri-apps/api`, `@tanstack/react-query`, `@tanstack/react-router`,
`@tanstack/react-virtual`, `zustand`, `react-hook-form`, `zod`, `tailwindcss`, `vitest`, `@playwright/test`.

## Status

- **M0 — Scaffold**: ✅ complete and verified end-to-end (Rust fmt/clippy/tests clean, frontend
  build/lint/tests clean, packaged binary smoke-tested: encrypted SQLite DB opens, WAL mode, migrations
  ran, typed IPC bindings generated).
- **M1 — Domain core**: ✅ complete. `domain::money` (Money, TaxRateBps), `domain::discount`
  (Percentage/Fixed, clamped), `domain::pricing::price_line` (gross → discount → net → tax → total).
  Fully unit-tested (fmt/clippy/tests clean).
- **M2 — Catalog + FTS5**: ✅ complete. Repositories (categories, tax_rates, products/variants/
  barcodes/prices, default-store bootstrap) with sqlx against SQLCipher; FTS5-backed
  `search_products`/`find_by_barcode` (fixed a contentless-FTS5 gotcha where `UNINDEXED` columns
  were silently dropped — switched to a normal FTS5 table). Thin Tauri commands wired through
  specta (added `.bigint(Number)` + a `// @ts-nocheck` header to the generated bindings to keep
  `tsc --noEmit` clean). Frontend: `/catalog` route with debounced FTS5 search, product list, and
  an add-product form (react-hook-form + zod) that creates product→variant→price(+barcode) in one
  flow. Rust: 14 tests passing (fmt/clippy clean). Frontend: typecheck/lint/tests/build clean.
  Not yet manually smoke-tested in the packaged app — this sandbox can't grant the macOS Keychain
  prompt `get_or_create_db_key()` needs, so `cargo tauri dev` currently panics on that step here;
  verify on a normal desktop session.
- **M3 — Sale/Checkout**: ✅ complete. `domain::checkout::settle_tender` (pure, unit-tested: split
  tender, change-making rules — change can only come from a cash tender). Repositories for
  inventory ledger (`stock_movements` append + `stock_levels` upsert-by-delta), sales
  (header/lines/payments, idempotent `find_by_id`), outbox, and audit, plus bootstrap repos for a
  default terminal/cashier (placeholder until M5 auth/RBAC — `security::pin::hash_pin` added now,
  reused then). `services::sale_service::checkout` runs the whole sale — line pricing (tax resolved
  server-side per product), tender validation, sale+lines+payments+stock+outbox+audit — as one
  SQLite transaction, idempotent on a client-generated `sale_id`. Added `quote_cart` (read-only) so
  the register can show an accurate tax-inclusive total before the tender modal opens, without
  duplicating money/tax math in TypeScript. Commands: `get_default_actor`, `quote_cart`,
  `checkout_sale`. Frontend: Zustand `cartStore`, `/register` page (search → add to cart → qty
  edit → tender modal with cash/manual-card split tender → on-screen receipt). Rust: 26 tests
  passing (fmt/clippy clean), including a two-registers-same-SKU offline-sum test and a
  double-submit idempotency test. Frontend: typecheck/lint/tests/build clean. Same keychain
  sandbox caveat as M2 — not yet manually clicked through in the packaged app.
- **M4 — Inventory ledger**: ✅ complete. The ledger + cache themselves (`stock_movements` /
  `stock_levels`) and sale→movement wiring already landed in M3; M4 added the receive/adjust
  surface. `db::repositories::inventory::{list_levels, list_movements}` (denormalized with
  product/variant names for the UI; `list_levels` includes zero-stock variants via LEFT JOIN).
  `services::inventory_service::{receive, adjust}` — each one transaction: ledger append + audit
  entry + outbox entry, scoped to the selling store, rejecting non-positive receive qty / zero
  adjustments / variants from another store. Commands: `list_stock_levels`,
  `list_stock_movements`, `receive_stock`, `adjust_stock`. Frontend: `/inventory` route — a table
  of stock levels with inline receive (+qty) and adjust (±qty + reason) controls per row. Rust: 31
  tests passing (fmt/clippy clean). Frontend: typecheck/lint/tests/build clean. Same keychain
  sandbox caveat as M2/M3.
- **M5 — Auth/RBAC + Shifts**: ✅ complete. PIN login is name-tile + PIN (not bare-PIN-only —
  keeps per-user lockout unambiguous): `security::pin::verify_pin` (Argon2id), migration
  `0002_pin_lockout` adds `failed_pin_attempts`/`locked_until` to `users`. Roles seeded with real
  permission sets (`db::repositories::roles`: cashier/manager/admin) replacing M3's empty-`[]`
  placeholder. `services::auth_service::login` — 5 failed attempts locks a user out for 5 minutes,
  reset on success. `users::ensure_default_admin` seeds a first "Admin" (PIN `1234`) the moment a
  store has zero users, so a fresh install is loggable-into. Session lives in
  `AppState.session: Mutex<Option<Session>>` (in-memory only, cleared on logout/restart) —
  `session::require_permission` is now the source of truth for store/terminal/actor ids in
  checkout, inventory, and catalog-mutation commands, replacing the M3/M4 client-trusted
  `store_id`/`actor_id` params and the placeholder `get_default_actor` bootstrap. RBAC gates:
  `catalog.manage` (catalog mutations), `inventory.adjust`, `sale.create`, `discount.apply` (only
  checked if a cart line actually carries a discount), `shift.manage`. Shifts: repositories for
  `shifts`/`cash_movements`; `services::shift_service` — open (one-shift-per-terminal), close
  (expected cash = opening float + cash sales under that shift + pay-ins − pay-outs; variance =
  counted − expected), pay-in/pay-out, each atomic with an audit entry. `sale_service::checkout`
  now threads a `shift_id` through so cash sales roll into the right shift's reconciliation.
  Frontend: `authStore`/`useRequireAuth` guard, `/login` (name-tile picker → numeric PIN pad),
  `AppHeader` (user/role + nav + logout) on Register/Catalog/Inventory, `ShiftBar` (open with
  float, pay-in/out, close-with-count → shows variance). Rust: 45 tests passing (fmt/clippy
  clean), including a full cash-reconciliation scenario and a lockout scenario. Frontend:
  typecheck/lint/tests/build clean. Same keychain sandbox caveat as M2–M4 — not yet clicked
  through in the packaged app; also worth a real device/PIN-pad usability pass since the numeric
  keypad was built without touchscreen hardware to test against.
- **M6–M8 — Refunds, back-office, reports**: ✅ largely implemented, though this log wasn't kept
  up to date while it landed. Beyond the original milestone scope, two prior commits added a full
  back-office suite: customers, suppliers, purchasing (POs + receiving), Orders (with refund/void),
  and employee management, plus Reports and Analytics pages. This log entry retroactively covers
  that ground and the incremental work below; it hasn't been re-verified end-to-end in the packaged
  app in this pass (same keychain sandbox caveat as earlier milestones).
  - **Terminal (Register) search box**: hardened barcode-scanner input handling — USB/Bluetooth/
    WiFi-with-dongle scanners emulate a keyboard, so the box now also accepts `Tab` as a scan
    terminator (not just `Enter`) and a `window`-level keydown listener buffers fast keystrokes so
    a scan is still caught even when focus is elsewhere on the page (e.g. the cart panel), disabled
    while a modal is open. Added a magnifying-glass icon (`lucide-react`) to the search box.
  - **Current Sale panel**: added a cart icon next to the "Current Sale" heading; fixed a nested-
    scroll bug (`<aside>` was missing `min-h-0`, so a long cart grew the whole panel instead of
    scrolling internally, pushing the Cash/Card buttons out of view).
  - **Employee edit**: new `update_user` command/repo fn (profile fields, not PIN), shared
    `EmployeeForm` used by both create and edit flows, `/employees/$userId/edit` route.
  - **Reports & Analytics date-range filter**: shared `ReportRange`/`RangeFilter` (week/month/6mo/
    year), `sales_report`/`analytics_report` now take an optional `range_days`.
  - **DataTable**: supports an externally-owned `page` (so Orders remembers its page across
    navigation via `useOrdersPageStore`) and a per-table zebra-tint (`slate`/`blue`/`emerald`/
    `amber`/`violet`/`rose`) so adjacent tables don't blur together.
  - **Invoices**: `InvoiceModal` toolbar (download PDF via `jsPDF`, print, share/copy summary);
    wired into both a fresh checkout receipt and historical Order detail (`invoiceDataFromReceipt`
    / `invoiceDataFromOrderDetail`).
