# Role-Based Access Control & Configuration Architecture

This document describes the technical design behind the cashier/manager/admin
permission tiers, the route-level access guard, and the admin-only
Configuration page that lets a store toggle which fields/columns show up on
the Products, Terminal, and Customers screens.

## Overview

Before this feature, every logged-in user saw the same sidebar and could
reach the same pages — the only enforcement was a handful of backend command
checks (`require_permission`) blocking specific mutations (refund, catalog
edits, inventory adjustments, user management). There was no tiered
experience and no way to customize which fields a store's screens show.

This feature adds:

1. **Three real permission tiers.** Cashiers get a narrowed, mostly
   read-only experience; managers get full parity with what was previously
   admin-only; admins additionally get the new Configuration page.
2. **Route-level enforcement**, not just sidebar hiding — a cashier who
   guesses a URL like `/suppliers` is redirected to `/`, not just kept from
   seeing the link.
3. **Store-wide config toggles**, persisted in the DB so a setting an admin
   changes applies to every user of the store immediately, not just the
   admin's own session.

## Permission Model (`src-tauri/src/db/repositories/roles.rs`)

Permissions are plain strings stored as a JSON array on the `roles` table
(`roles.permissions`). Three roles are seeded via `seed_defaults()`, which
**overwrites** each role's permission set on every app startup — editing the
`*_PERMISSIONS` constants and restarting the app is enough to propagate new
permissions to existing installs, no data migration needed.

```rust
pub const CASHIER_PERMISSIONS: &[&str] = &["sale.create", "shift.manage"];
pub const MANAGER_PERMISSIONS: &[&str] = &[
    "sale.create", "discount.apply", "price.override", "refund.create",
    "void.create", "drawer.open", "reports.view", "inventory.adjust",
    "shift.manage", "catalog.manage", "users.manage", "customers.manage",
    "purchasing.manage",
];
pub const ADMIN_PERMISSIONS: &[&str] = &[
    /* everything MANAGER has, plus */ "config.manage",
];
```

Managers previously lacked `catalog.manage`/`users.manage` (admin-only); they
now have the full set admin had before this change, so **`config.manage` is
the only thing that separates admin from manager**.

Cashiers keep their original two permissions unchanged — `sale.create` +
`shift.manage` already covers the full day-to-day cashier workflow (ringing
sales, opening/closing shifts, cash pay-in/pay-out).

### Why most of this needed no backend command changes

Auditing every gated command (`catalog.rs`, `orders.rs`, `inventory.rs`,
`customers.rs`, `suppliers.rs`, `purchases.rs`, `reports.rs`, `shifts.rs`)
showed that **reads were already ungated** — any logged-in session could
already call `list_products`, `get_order_detail`, `list_stock_levels`, etc.
Only *mutating* commands were gated (`catalog.manage`, `refund.create`,
`inventory.adjust`, ...). This means:

- Cashier read-only access to Products, Inventory, and Orders required zero
  backend changes — it was already the default behavior.
- Manager gaining product/employee management is entirely a consequence of
  the `roles.rs` constant change; no command-level changes needed.
- `orders.rs`'s `refund_order`, `update_sale_line`, `toggle_order_status`,
  and `add_order_payment` are all gated on the single permission
  `refund.create` — the frontend checks that one permission to decide
  whether to show any order-mutating UI at all.

## Route Guard (`src/features/auth/useRequirePermission.ts`)

Mirrors the existing `useRequireAuth` hook (which redirects to `/login` when
there's no session) but redirects to `/` when the session lacks a given
permission:

```ts
export function useRequirePermission(permission: string) {
  const session = useAuthStore((s) => s.session);
  const navigate = useNavigate();
  const allowed = !session || session.role.permissions.includes(permission);

  useEffect(() => {
    if (session && !allowed) navigate({ to: "/" });
  }, [session, allowed, navigate]);

  return allowed;
}
```

Called at the top of each gated page component (not in a route `beforeLoad`
— this codebase's TanStack Router setup has no existing `beforeLoad` guard
pattern, and putting it in the page component matches `useRequireAuth`'s
existing placement in `AppShell`), immediately followed by
`if (!allowed) return null;` after all other hooks have run (required so
hook call order stays consistent across renders).

Applied to: Categories (`catalog.manage`), Suppliers/Purchases
(`purchasing.manage`), Customers (`customers.manage`), Employees
(`users.manage`), Reports/Analytics (`reports.view`), the new Configuration
page (`config.manage`), and the Products **create** route only
(`catalog.manage` — see below for why the Products list/edit routes are
different).

**Deliberately not applied** to Terminal (`/`), Orders, Products list/edit,
or Inventory — cashiers must be able to reach all of these; read-only
enforcement for those pages happens *inside* the page instead (next
section), not via a redirect.

## Read-Only Enforcement vs. Route Guarding

Products, Orders, and Inventory needed a different treatment than the
fully-admin-gated pages: cashiers must *see* them (read-only), not be
redirected away. Rather than maintaining two separate "Products" routes (one
read-only, one editable), each page conditionally renders its mutating UI
based on `session.role.permissions.includes(...)`:

- **`ProductsPage`**: hides "New Product" and, per row, the Edit link /
  active-restore button when `!catalog.manage`. The `columns` array passed
  to `DataTable` is built with conditional array spreads rather than one
  static literal, since columns need to be both permission- and
  config-toggle-conditional (see below).
- **`ProductForm`**: wraps the whole form body in
  `<fieldset disabled={!canManage} className="contents">` — one prop
  disables every input/select at once — and hides the Save button.
  `className="contents"` keeps the fieldset from affecting the surrounding
  CSS grid layout. The **create** route (`/products/new`) still gets the
  hard route guard, since creating has no meaningful read-only form to show.
- **`OrderDetailPage`**: wraps the entire "Actions" card (refund, status
  toggle, add payment) in a `refund.create` check, and passes
  `readOnly={!canManage}` down to `OrderLineRow`, which disables both
  inline qty/price editors.
- **`InventoryPage`**: hides the "Adjust" toggle button (the one that
  expands the receive/adjust inputs) behind `inventory.adjust` — since the
  expand state can never be reached, the receive/adjust inputs are
  unreachable, not just visually hidden.

## Store Configuration

### Storage (`src-tauri/src/db/repositories/settings.rs`)

Backed by the `settings` table (`store_id, key, value`), which existed in
the schema from the start but was unused until this feature. One row per
toggle, keyed by store — "applies to all users" falls out for free from
this scoping, since a session's `store_id` is shared by everyone at that
store.

```rust
pub async fn set(pool: &DbPool, store_id: &str, key: &str, value: &str) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO settings (store_id, key, value, updated_at, version)
         VALUES (?, ?, ?, ?, 1)
         ON CONFLICT(store_id, key) DO UPDATE SET
            value = excluded.value, updated_at = excluded.updated_at,
            version = settings.version + 1",
    )
    ...
}
```

Values are plain `"true"`/`"false"` strings — no schema change needed, and
consistent with the table's existing `TEXT` column design.

### Commands (`src-tauri/src/commands/settings.rs`)

- `list_store_settings(store_id)` — gated with `require_session` only
  (**not** `config.manage`): every role needs to know what's hidden to
  render correctly, not just admins.
- `update_store_setting(store_id, key, value)` — gated with
  `require_permission(&state, "config.manage")`.

### The 7 toggle keys

```
product.show_tax_rate        product.show_description   product.show_active_column
terminal.show_card_payment   terminal.show_tax
customers.show_loyalty       customers.show_email
```

Absence of a row means **shown** (default `true`) — existing stores behave
identically to before this feature until an admin explicitly hides
something. This default lives in the frontend (`useStoreConfig`), not the
backend, keeping the repository a dumb key-value store.

### Frontend (`src/features/settings/`)

`useStoreConfig()` is the hook every gated page/form calls — it wraps
`useStoreSettings(storeId)` (a React Query hook, so repeated calls across
many components share one cached request) and maps the raw
`StoreSetting[]` into a typed object:

```ts
export interface StoreConfig {
  productShowTaxRate: boolean;
  productShowDescription: boolean;
  productShowActiveColumn: boolean;
  terminalShowCardPayment: boolean;
  terminalShowTax: boolean;
  customersShowLoyalty: boolean;
  customersShowEmail: boolean;
}
```

`ConfigurationPage` renders 3 `PageCard` sections (Products / Terminal /
Customers), each a list of toggle rows built from a static `SECTIONS` array
mapping toggle key → i18n label. Each toggle click calls
`updateStoreSetting.mutateAsync` directly (not through `useStoreConfig`,
which is read-only) and shows a confirm/error toast via the existing
`useScanToast` pattern. A new `Toggle` component
(`src/components/ui/Toggle.tsx`) renders the pill switch — the sliding knob
`<span>` needs an explicit `left-0.5` base position (not just `top-0.5`) for
the `translate-x` shift to move it *within* the track instead of past its
edge, which is a common gotcha with absolutely-positioned elements that
don't set every inset they rely on.

### Wiring into consuming pages

| Toggle | File(s) |
|---|---|
| `productShowTaxRate` / `productShowDescription` | `ProductForm.tsx` — wraps the respective `FormField` |
| `productShowActiveColumn` | `ProductsPage.tsx` — conditionally includes the status column in the `columns` array |
| `terminalShowCardPayment` | `CurrentSalePanel.tsx` (Card button) + `TenderModal.tsx` (card amount input) — both driven by a `showCard` prop passed down from `RegisterPage` |
| `terminalShowTax` | `CurrentSalePanel.tsx` — wraps the tax row; display-only, does not change actual tax calculation (`quote.tax_cents` is still server-computed) |
| `customersShowLoyalty` / `customersShowEmail` | `CustomerForm.tsx` (email field), `CustomersPage.tsx` (both columns + CSV export headers/rows) |

`CurrentSalePanel`'s Cash and Card buttons both just open the same
`TenderModal` — the actual method split happens via the modal's own input
fields — so hiding the Card button there is the cosmetic half of the
`terminalShowCardPayment` toggle; `TenderModal`'s card input is the
functionally important half.

## Generated Files

`src/lib/ipc/bindings.ts` (tauri-specta) and `src/routeTree.gen.ts`
(TanStack Router) are both auto-regenerated by the Tauri/Vite dev tooling
whenever the underlying Rust commands or route files change — never hand-edit
either file in normal development.

## Testing Strategy

- `src-tauri` unit/integration tests (`cargo test`) cover the existing
  `require_permission`/`require_session` gating this feature relies on; no
  new backend tests were added since no command-gating logic changed beyond
  the `roles.rs` constants and the new (thin) settings commands.
- Frontend: `npx vitest run` (existing suite) plus manual verification —
  logging in as each role and confirming sidebar contents, route redirects,
  and read-only UI behave as designed (see the Configuration guide for the
  manual checklist).

## Future Enhancements

1. Per-terminal or per-role config overrides (currently store-wide only).
2. A `beforeLoad`-based route guard instead of per-page hook calls, if more
   gated routes are added and the duplication becomes worth centralizing.
3. Extending `terminalShowTax` to the printed invoice/receipt, which
   currently always shows tax regardless of the terminal toggle.
