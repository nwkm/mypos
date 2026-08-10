-- FIFO cost lots: each purchase-order receipt becomes a cost layer so a
-- variant's cost price can vary between receipts instead of being a single
-- flat number. Sales draw down the oldest lot(s) first and snapshot the
-- true blended cost onto the sale line for accurate historical COGS.

CREATE TABLE cost_lots (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    variant_id TEXT NOT NULL REFERENCES product_variants(id),
    purchase_order_line_id TEXT REFERENCES purchase_order_lines(id),
    unit_cost_cents INTEGER NOT NULL,
    qty_received INTEGER NOT NULL,
    qty_remaining INTEGER NOT NULL,
    received_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    synced_at INTEGER
);

CREATE INDEX idx_cost_lots_fifo ON cost_lots(store_id, variant_id, received_at, id);

-- True unit cost applied to this line, derived from the lot(s) it drew from
-- at sale time (falls back to product_variants.cost_cents when lots run out).
ALTER TABLE sale_lines ADD COLUMN unit_cost_cents_snapshot INTEGER NOT NULL DEFAULT 0;

CREATE TABLE sale_line_cost_consumptions (
    id TEXT PRIMARY KEY,
    sale_line_id TEXT NOT NULL REFERENCES sale_lines(id),
    cost_lot_id TEXT REFERENCES cost_lots(id), -- NULL = fallback cost_cents
    qty INTEGER NOT NULL,
    unit_cost_cents INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX idx_sale_line_cost_consumptions_line ON sale_line_cost_consumptions(sale_line_id);
