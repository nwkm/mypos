-- Core schema for the offline-first retail POS.
-- Every mutable row: id (UUIDv7 text), store_id, updated_at (unix millis),
-- version (optimistic concurrency), deleted (soft delete), synced_at (sync watermark).

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Identity / config
-- ---------------------------------------------------------------------------

CREATE TABLE stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE terminals (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    permissions TEXT NOT NULL DEFAULT '[]' -- JSON array of permission keys
);

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    display_name TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    role_id TEXT NOT NULL REFERENCES roles(id),
    active INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE settings (
    store_id TEXT NOT NULL REFERENCES stores(id),
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (store_id, key)
);

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------

CREATE TABLE categories (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    parent_id TEXT REFERENCES categories(id),
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE products (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    category_id TEXT REFERENCES categories(id),
    name TEXT NOT NULL,
    description TEXT,
    tax_rate_id TEXT,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE product_variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    sku TEXT NOT NULL,
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE barcodes (
    id TEXT PRIMARY KEY,
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    code TEXT NOT NULL UNIQUE,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE prices (
    id TEXT PRIMARY KEY,
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    store_id TEXT NOT NULL REFERENCES stores(id),
    price_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    effective_from INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE TABLE tax_rates (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    rate_bps INTEGER NOT NULL, -- basis points, e.g. 825 = 8.25%
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE VIRTUAL TABLE products_fts USING fts5(
    variant_id UNINDEXED,
    product_id UNINDEXED,
    name,
    sku
);

-- ---------------------------------------------------------------------------
-- Inventory (event-sourced ledger)
-- ---------------------------------------------------------------------------

CREATE TABLE stock_movements (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    qty_delta INTEGER NOT NULL, -- signed
    reason TEXT NOT NULL CHECK (reason IN ('sale', 'refund', 'receive', 'adjust', 'transfer_in', 'transfer_out')),
    reference_id TEXT, -- sale_id / refund_id / etc.
    created_at INTEGER NOT NULL,
    created_by TEXT REFERENCES users(id),
    synced_at INTEGER
);

CREATE TABLE stock_levels (
    store_id TEXT NOT NULL REFERENCES stores(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    qty_on_hand INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (store_id, variant_id)
);

-- ---------------------------------------------------------------------------
-- Sales (immutable documents)
-- ---------------------------------------------------------------------------

CREATE TABLE sales (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    terminal_id TEXT NOT NULL REFERENCES terminals(id),
    shift_id TEXT,
    cashier_id TEXT NOT NULL REFERENCES users(id),
    subtotal_cents INTEGER NOT NULL,
    discount_cents INTEGER NOT NULL DEFAULT 0,
    tax_cents INTEGER NOT NULL,
    total_cents INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('completed', 'voided')) DEFAULT 'completed',
    created_at INTEGER NOT NULL,
    synced_at INTEGER
);

CREATE TABLE sale_lines (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL REFERENCES sales(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    qty INTEGER NOT NULL,
    unit_price_cents INTEGER NOT NULL,
    discount_cents INTEGER NOT NULL DEFAULT 0,
    tax_cents INTEGER NOT NULL DEFAULT 0,
    line_total_cents INTEGER NOT NULL
);

CREATE TABLE payments (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL REFERENCES sales(id),
    method TEXT NOT NULL CHECK (method IN ('cash', 'card_manual')),
    amount_cents INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE refunds (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL REFERENCES sales(id),
    store_id TEXT NOT NULL REFERENCES stores(id),
    reason TEXT,
    total_cents INTEGER NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    synced_at INTEGER
);

CREATE TABLE refund_lines (
    id TEXT PRIMARY KEY,
    refund_id TEXT NOT NULL REFERENCES refunds(id),
    sale_line_id TEXT NOT NULL REFERENCES sale_lines(id),
    qty INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL
);

-- ---------------------------------------------------------------------------
-- Shifts
-- ---------------------------------------------------------------------------

CREATE TABLE shifts (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    terminal_id TEXT NOT NULL REFERENCES terminals(id),
    opened_by TEXT NOT NULL REFERENCES users(id),
    closed_by TEXT REFERENCES users(id),
    opening_float_cents INTEGER NOT NULL DEFAULT 0,
    expected_cash_cents INTEGER,
    counted_cash_cents INTEGER,
    variance_cents INTEGER,
    opened_at INTEGER NOT NULL,
    closed_at INTEGER,
    synced_at INTEGER
);

CREATE TABLE cash_movements (
    id TEXT PRIMARY KEY,
    shift_id TEXT NOT NULL REFERENCES shifts(id),
    kind TEXT NOT NULL CHECK (kind IN ('pay_in', 'pay_out')),
    amount_cents INTEGER NOT NULL,
    reason TEXT,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL
);

-- ---------------------------------------------------------------------------
-- Sync / audit
-- ---------------------------------------------------------------------------

CREATE TABLE outbox (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
    payload TEXT NOT NULL, -- JSON snapshot
    created_at INTEGER NOT NULL
);

CREATE TABLE sync_state (
    store_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    cursor TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (store_id, entity_type)
);

CREATE TABLE audit_log (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    terminal_id TEXT,
    actor_id TEXT REFERENCES users(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    before TEXT, -- JSON
    after TEXT,  -- JSON
    created_at INTEGER NOT NULL
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX idx_products_store ON products(store_id);
CREATE INDEX idx_variants_product ON product_variants(product_id);
CREATE INDEX idx_barcodes_code ON barcodes(code);
CREATE INDEX idx_prices_variant_store ON prices(variant_id, store_id);
CREATE INDEX idx_stock_movements_variant ON stock_movements(store_id, variant_id);
CREATE INDEX idx_sales_store_created ON sales(store_id, created_at);
CREATE INDEX idx_sale_lines_sale ON sale_lines(sale_id);
CREATE INDEX idx_outbox_created ON outbox(created_at);
CREATE INDEX idx_audit_log_store_created ON audit_log(store_id, created_at);
