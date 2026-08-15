/// Every table included in a full export/import/sync, in parent-before-child
/// order so import can insert with `PRAGMA foreign_keys` respected and sync
/// can (optionally) respect FK ordering too. `sales_new` is a migration
/// 0005 rebuild artifact renamed back to `sales` by the end of that
/// migration — it never persists, so it's intentionally excluded here.
pub const TABLES: &[&str] = &[
    "stores",
    "terminals",
    "roles",
    "users",
    "settings",
    "categories",
    "tax_rates",
    "products",
    "product_variants",
    "barcodes",
    "prices",
    "suppliers",
    "customers",
    "purchase_orders",
    "purchase_order_lines",
    "cost_lots",
    "stock_movements",
    "stock_levels",
    "shifts",
    "sales",
    "sale_lines",
    "sale_line_cost_consumptions",
    "payments",
    "refunds",
    "refund_lines",
    "cash_movements",
    "audit_log",
    "outbox",
    "sync_state",
];
