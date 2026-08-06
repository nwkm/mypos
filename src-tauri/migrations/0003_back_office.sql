-- Back-office expansion: customers, suppliers, purchasing, order/report
-- support, and richer product/employee profiles for the admin UI.

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

CREATE TABLE customers (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    loyalty_points INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE INDEX idx_customers_store ON customers(store_id);

ALTER TABLE sales ADD COLUMN customer_id TEXT REFERENCES customers(id);
CREATE INDEX idx_sales_customer ON sales(customer_id);

-- ---------------------------------------------------------------------------
-- Suppliers
-- ---------------------------------------------------------------------------

CREATE TABLE suppliers (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    contact_name TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE INDEX idx_suppliers_store ON suppliers(store_id);

-- ---------------------------------------------------------------------------
-- Purchasing
-- ---------------------------------------------------------------------------

CREATE TABLE purchase_orders (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    supplier_id TEXT NOT NULL REFERENCES suppliers(id),
    reference TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft', 'received', 'cancelled')) DEFAULT 'draft',
    total_cents INTEGER NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES users(id),
    created_at INTEGER NOT NULL,
    received_at INTEGER,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER
);

CREATE INDEX idx_po_store_created ON purchase_orders(store_id, created_at);

CREATE TABLE purchase_order_lines (
    id TEXT PRIMARY KEY,
    purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    qty INTEGER NOT NULL,
    unit_cost_cents INTEGER NOT NULL,
    line_total_cents INTEGER NOT NULL
);

CREATE INDEX idx_po_lines_po ON purchase_order_lines(purchase_order_id);

-- ---------------------------------------------------------------------------
-- Product enrichment
-- ---------------------------------------------------------------------------

ALTER TABLE products ADD COLUMN supplier_id TEXT REFERENCES suppliers(id);
ALTER TABLE products ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN image_path TEXT;

ALTER TABLE product_variants ADD COLUMN cost_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE product_variants ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 0;

ALTER TABLE categories ADD COLUMN icon TEXT;
ALTER TABLE categories ADD COLUMN description TEXT;

-- ---------------------------------------------------------------------------
-- Employee profile enrichment
-- ---------------------------------------------------------------------------

ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN phone TEXT;
ALTER TABLE users ADD COLUMN username TEXT;
ALTER TABLE users ADD COLUMN employee_code TEXT;
ALTER TABLE users ADD COLUMN hire_date INTEGER;
ALTER TABLE users ADD COLUMN manager_id TEXT REFERENCES users(id);
