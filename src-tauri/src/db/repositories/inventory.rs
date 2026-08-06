use crate::db::models::{InventorySummary, StockLevel, StockMovement};
use crate::db::time::now_millis;
use crate::db::DbPool;
use sqlx::{Sqlite, Transaction};

/// Appends an entry to the append-only `stock_movements` ledger and folds
/// its `qty_delta` into the `stock_levels` cache for that store×variant.
/// Counts are never overwritten — concurrent offline sales across registers
/// sum correctly once synced, instead of clobbering each other.
#[allow(clippy::too_many_arguments)]
pub async fn record_movement(
    tx: &mut Transaction<'_, Sqlite>,
    store_id: &str,
    variant_id: &str,
    qty_delta: i32,
    reason: &str,
    reference_id: Option<&str>,
    created_by: Option<&str>,
) -> Result<(), sqlx::Error> {
    let id = uuid::Uuid::now_v7().to_string();
    let now = now_millis();

    sqlx::query(
        "INSERT INTO stock_movements (id, store_id, variant_id, qty_delta, reason, reference_id, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(store_id)
    .bind(variant_id)
    .bind(qty_delta)
    .bind(reason)
    .bind(reference_id)
    .bind(now)
    .bind(created_by)
    .execute(&mut **tx)
    .await?;

    sqlx::query(
        "INSERT INTO stock_levels (store_id, variant_id, qty_on_hand, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(store_id, variant_id) DO UPDATE SET
            qty_on_hand = qty_on_hand + excluded.qty_on_hand,
            updated_at = excluded.updated_at",
    )
    .bind(store_id)
    .bind(variant_id)
    .bind(qty_delta)
    .bind(now)
    .execute(&mut **tx)
    .await?;

    Ok(())
}

pub async fn get_stock_level(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
) -> Result<i64, sqlx::Error> {
    let qty: Option<i64> = sqlx::query_scalar(
        "SELECT qty_on_hand FROM stock_levels WHERE store_id = ? AND variant_id = ?",
    )
    .bind(store_id)
    .bind(variant_id)
    .fetch_optional(pool)
    .await?;

    Ok(qty.unwrap_or(0))
}

/// Every variant's on-hand quantity for a store, including zero-stock
/// variants that have never had a movement recorded yet.
pub async fn list_levels(pool: &DbPool, store_id: &str) -> Result<Vec<StockLevel>, sqlx::Error> {
    sqlx::query_as::<_, StockLevel>(
        "SELECT
            v.id AS variant_id,
            p.name AS product_name,
            v.sku AS sku,
            c.name AS category_name,
            COALESCE(sl.qty_on_hand, 0) AS qty_on_hand,
            v.low_stock_threshold AS low_stock_threshold,
            v.cost_cents AS cost_cents,
            COALESCE(sl.updated_at, v.updated_at) AS updated_at
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE p.store_id = ? AND v.deleted = 0 AND p.deleted = 0
         ORDER BY p.name, v.sku",
    )
    .bind(store_id)
    .bind(store_id)
    .fetch_all(pool)
    .await
}

/// Store-wide counters for the Inventory page's stat tiles: total tracked
/// products, how many are at/below their low-stock threshold, how many are
/// fully out of stock, and the total on-hand value at cost.
pub async fn summary(pool: &DbPool, store_id: &str) -> Result<InventorySummary, sqlx::Error> {
    let row: (i64, i64, i64, i64) = sqlx::query_as(
        "SELECT
            COUNT(*) AS total_products,
            COALESCE(SUM(CASE WHEN COALESCE(sl.qty_on_hand, 0) > 0
                               AND COALESCE(sl.qty_on_hand, 0) <= v.low_stock_threshold
                          THEN 1 ELSE 0 END), 0) AS low_stock,
            COALESCE(SUM(CASE WHEN COALESCE(sl.qty_on_hand, 0) = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock,
            COALESCE(SUM(COALESCE(sl.qty_on_hand, 0) * v.cost_cents), 0) AS stock_value_cents
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         LEFT JOIN stock_levels sl ON sl.variant_id = v.id AND sl.store_id = ?
         WHERE p.store_id = ? AND v.deleted = 0 AND p.deleted = 0",
    )
    .bind(store_id)
    .bind(store_id)
    .fetch_one(pool)
    .await?;

    Ok(InventorySummary {
        total_products: row.0,
        low_stock: row.1,
        out_of_stock: row.2,
        stock_value_cents: row.3,
    })
}

/// The ledger history for a single variant, most recent first.
pub async fn list_movements(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
) -> Result<Vec<StockMovement>, sqlx::Error> {
    sqlx::query_as::<_, StockMovement>(
        "SELECT id, store_id, variant_id, qty_delta, reason, reference_id, created_at, created_by
         FROM stock_movements
         WHERE store_id = ? AND variant_id = ?
         ORDER BY created_at DESC",
    )
    .bind(store_id)
    .bind(variant_id)
    .fetch_all(pool)
    .await
}
