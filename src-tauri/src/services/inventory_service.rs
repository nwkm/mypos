use crate::db::models::StockLevel;
use crate::db::repositories::{audit, inventory, outbox};
use crate::db::DbPool;
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum InventoryError {
    #[error("quantity must be greater than zero")]
    InvalidReceiveQty,
    #[error("adjustment quantity cannot be zero")]
    ZeroAdjustment,
    #[error("variant {0} was not found in this store's catalog")]
    VariantNotFound(String),
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

async fn assert_variant_in_store(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
) -> Result<(), InventoryError> {
    let exists: Option<(i64,)> = sqlx::query_as(
        "SELECT 1 FROM product_variants v
         JOIN products p ON p.id = v.product_id
         WHERE v.id = ? AND p.store_id = ? AND v.deleted = 0 AND p.deleted = 0",
    )
    .bind(variant_id)
    .bind(store_id)
    .fetch_optional(pool)
    .await?;

    if exists.is_none() {
        return Err(InventoryError::VariantNotFound(variant_id.to_string()));
    }
    Ok(())
}

async fn current_level(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
) -> Result<StockLevel, sqlx::Error> {
    // list_levels is store-wide; a single-variant fetch keeps this cheap.
    let qty = inventory::get_stock_level(pool, store_id, variant_id).await?;
    let (product_name, sku, category_name, low_stock_threshold, cost_cents, updated_at): (
        String,
        String,
        Option<String>,
        i64,
        i64,
        i64,
    ) = sqlx::query_as(
        "SELECT p.name, v.sku, c.name, v.low_stock_threshold, v.cost_cents, v.updated_at
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE v.id = ?",
    )
    .bind(variant_id)
    .fetch_one(pool)
    .await?;

    Ok(StockLevel {
        variant_id: variant_id.to_string(),
        product_name,
        sku,
        category_name,
        qty_on_hand: qty,
        low_stock_threshold,
        cost_cents,
        updated_at,
    })
}

/// Records stock coming into a store (a delivery, a return-to-stock, etc.)
/// and audits it as a privileged action, atomically with the ledger write.
pub async fn receive(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
    qty: i32,
    actor_id: &str,
) -> Result<StockLevel, InventoryError> {
    if qty <= 0 {
        return Err(InventoryError::InvalidReceiveQty);
    }
    assert_variant_in_store(pool, store_id, variant_id).await?;

    let mut tx = pool.begin().await?;
    inventory::record_movement(
        &mut tx,
        store_id,
        variant_id,
        qty,
        "receive",
        None,
        Some(actor_id),
    )
    .await?;

    let snapshot = json!({ "variant_id": variant_id, "qty_delta": qty });
    outbox::append(&mut tx, "stock_movement", variant_id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        store_id,
        None,
        Some(actor_id),
        "inventory.receive",
        "stock_movement",
        variant_id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;
    current_level(pool, store_id, variant_id)
        .await
        .map_err(InventoryError::from)
}

/// Manually corrects a stock count (shrinkage, damage, recount) — any
/// nonzero delta, audited the same way as a receive.
pub async fn adjust(
    pool: &DbPool,
    store_id: &str,
    variant_id: &str,
    qty_delta: i32,
    reason_note: Option<&str>,
    actor_id: &str,
) -> Result<StockLevel, InventoryError> {
    if qty_delta == 0 {
        return Err(InventoryError::ZeroAdjustment);
    }
    assert_variant_in_store(pool, store_id, variant_id).await?;

    let mut tx = pool.begin().await?;
    inventory::record_movement(
        &mut tx,
        store_id,
        variant_id,
        qty_delta,
        "adjust",
        None,
        Some(actor_id),
    )
    .await?;

    let snapshot = json!({ "variant_id": variant_id, "qty_delta": qty_delta, "note": reason_note });
    outbox::append(&mut tx, "stock_movement", variant_id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        store_id,
        None,
        Some(actor_id),
        "inventory.adjust",
        "stock_movement",
        variant_id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;
    current_level(pool, store_id, variant_id)
        .await
        .map_err(InventoryError::from)
}
