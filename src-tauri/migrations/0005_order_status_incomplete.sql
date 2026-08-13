-- Widen sales.status to allow a manually-toggleable 'incomplete' state for
-- orders with an outstanding balance, alongside 'completed'/'voided'.
-- SQLite can't ALTER a CHECK constraint, so rebuild the table. Other tables
-- (sale_lines, payments, ...) have an enforced FOREIGN KEY REFERENCES
-- sales(id); per SQLite's documented rebuild-table procedure this requires
-- foreign key enforcement to be off for the whole operation. sqlx always
-- wraps each SQLite migration in its own transaction (where `PRAGMA
-- foreign_keys` is a no-op), so enforcement is disabled at connect time for
-- the pool that runs migrations instead — see db::connect().

CREATE TABLE sales_new (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    terminal_id TEXT NOT NULL REFERENCES terminals(id),
    shift_id TEXT,
    cashier_id TEXT NOT NULL REFERENCES users(id),
    subtotal_cents INTEGER NOT NULL,
    discount_cents INTEGER NOT NULL DEFAULT 0,
    tax_cents INTEGER NOT NULL,
    total_cents INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('completed', 'incomplete', 'voided')) DEFAULT 'completed',
    created_at INTEGER NOT NULL,
    synced_at INTEGER,
    customer_id TEXT REFERENCES customers(id)
);

INSERT INTO sales_new (
    id, store_id, terminal_id, shift_id, cashier_id, subtotal_cents,
    discount_cents, tax_cents, total_cents, status, created_at, synced_at, customer_id
)
SELECT
    id, store_id, terminal_id, shift_id, cashier_id, subtotal_cents,
    discount_cents, tax_cents, total_cents, status, created_at, synced_at, customer_id
FROM sales;

DROP TABLE sales;
ALTER TABLE sales_new RENAME TO sales;

CREATE INDEX idx_sales_store_created ON sales(store_id, created_at);
CREATE INDEX idx_sales_customer ON sales(customer_id);

PRAGMA foreign_key_check;
