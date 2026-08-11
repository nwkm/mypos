use crate::db::models::CostLot;
use crate::db::time::now_millis;
use crate::db::DbPool;
use sqlx::{Sqlite, Transaction};

pub struct NewLot<'a> {
    pub store_id: &'a str,
    pub variant_id: &'a str,
    pub purchase_order_line_id: Option<&'a str>,
    pub unit_cost_cents: i64,
    pub qty: i32,
    pub received_at: i64,
}

/// Records a receipt as a new FIFO cost layer, fully unconsumed.
pub async fn create_lot(
    tx: &mut Transaction<'_, Sqlite>,
    new: NewLot<'_>,
) -> Result<(), sqlx::Error> {
    let id = uuid::Uuid::now_v7().to_string();
    let now = now_millis();

    sqlx::query(
        "INSERT INTO cost_lots
            (id, store_id, variant_id, purchase_order_line_id, unit_cost_cents, qty_received, qty_remaining, received_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(new.store_id)
    .bind(new.variant_id)
    .bind(new.purchase_order_line_id)
    .bind(new.unit_cost_cents)
    .bind(new.qty)
    .bind(new.qty)
    .bind(new.received_at)
    .bind(now)
    .execute(&mut **tx)
    .await?;

    Ok(())
}

/// One slice of a FIFO draw-down: either against a specific lot, or (when
/// every lot for the variant is exhausted) the `None` fallback cost.
pub struct LotConsumption {
    pub cost_lot_id: Option<String>,
    pub qty: i32,
    pub unit_cost_cents: i64,
}

/// Draws `qty_needed` units from the oldest cost lots first, decrementing
/// each lot's `qty_remaining` as it goes. Any shortfall (a variant with no
/// lots, or fewer lot units than sold — e.g. stock added by manual
/// adjustment rather than a PO receipt) is costed at `fallback_unit_cost_cents`.
pub async fn consume_fifo(
    tx: &mut Transaction<'_, Sqlite>,
    store_id: &str,
    variant_id: &str,
    qty_needed: i32,
    fallback_unit_cost_cents: i64,
) -> Result<Vec<LotConsumption>, sqlx::Error> {
    let lots: Vec<(String, i32, i64)> = sqlx::query_as(
        "SELECT id, qty_remaining, unit_cost_cents FROM cost_lots
         WHERE store_id = ? AND variant_id = ? AND qty_remaining > 0
         ORDER BY received_at ASC, id ASC",
    )
    .bind(store_id)
    .bind(variant_id)
    .fetch_all(&mut **tx)
    .await?;

    let mut remaining = qty_needed;
    let mut consumptions = Vec::new();

    for (lot_id, qty_remaining, unit_cost_cents) in lots {
        if remaining <= 0 {
            break;
        }
        let taken = remaining.min(qty_remaining);

        sqlx::query("UPDATE cost_lots SET qty_remaining = qty_remaining - ? WHERE id = ?")
            .bind(taken)
            .bind(&lot_id)
            .execute(&mut **tx)
            .await?;

        consumptions.push(LotConsumption {
            cost_lot_id: Some(lot_id),
            qty: taken,
            unit_cost_cents,
        });
        remaining -= taken;
    }

    if remaining > 0 {
        consumptions.push(LotConsumption {
            cost_lot_id: None,
            qty: remaining,
            unit_cost_cents: fallback_unit_cost_cents,
        });
    }

    Ok(consumptions)
}

/// Persists the lot(s) a sale line actually drew from, for audit/traceability.
pub async fn record_consumptions(
    tx: &mut Transaction<'_, Sqlite>,
    sale_line_id: &str,
    consumptions: &[LotConsumption],
) -> Result<(), sqlx::Error> {
    let now = now_millis();
    for c in consumptions {
        let id = uuid::Uuid::now_v7().to_string();
        sqlx::query(
            "INSERT INTO sale_line_cost_consumptions
                (id, sale_line_id, cost_lot_id, qty, unit_cost_cents, created_at)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&id)
        .bind(sale_line_id)
        .bind(&c.cost_lot_id)
        .bind(c.qty)
        .bind(c.unit_cost_cents)
        .bind(now)
        .execute(&mut **tx)
        .await?;
    }
    Ok(())
}

/// Reverses the most recent FIFO consumptions for a sale line, in LIFO
/// order, crediting `qty_remaining` back to the lots they were drawn from.
/// Rows with no `cost_lot_id` (fallback-cost draws, no lot to credit) are
/// simply reduced/removed. Used when a sale line's qty is edited down.
pub async fn return_fifo(
    tx: &mut Transaction<'_, Sqlite>,
    sale_line_id: &str,
    qty_to_return: i32,
) -> Result<(), sqlx::Error> {
    let rows: Vec<(String, Option<String>, i32)> = sqlx::query_as(
        "SELECT id, cost_lot_id, qty FROM sale_line_cost_consumptions
         WHERE sale_line_id = ? ORDER BY created_at DESC, id DESC",
    )
    .bind(sale_line_id)
    .fetch_all(&mut **tx)
    .await?;

    let mut remaining = qty_to_return;

    for (row_id, cost_lot_id, row_qty) in rows {
        if remaining <= 0 {
            break;
        }
        let taken = remaining.min(row_qty);

        if taken == row_qty {
            sqlx::query("DELETE FROM sale_line_cost_consumptions WHERE id = ?")
                .bind(&row_id)
                .execute(&mut **tx)
                .await?;
        } else {
            sqlx::query("UPDATE sale_line_cost_consumptions SET qty = qty - ? WHERE id = ?")
                .bind(taken)
                .bind(&row_id)
                .execute(&mut **tx)
                .await?;
        }

        if let Some(lot_id) = cost_lot_id {
            sqlx::query("UPDATE cost_lots SET qty_remaining = qty_remaining + ? WHERE id = ?")
                .bind(taken)
                .bind(&lot_id)
                .execute(&mut **tx)
                .await?;
        }

        remaining -= taken;
    }

    Ok(())
}

/// Remaining cost lots for a variant, oldest first — what the product page
/// shows as "what's currently costed at what price".
pub async fn list_for_variant(
    pool: &DbPool,
    variant_id: &str,
) -> Result<Vec<CostLot>, sqlx::Error> {
    sqlx::query_as::<_, CostLot>(
        "SELECT id, store_id, variant_id, unit_cost_cents, qty_received, qty_remaining, received_at
         FROM cost_lots
         WHERE variant_id = ? AND qty_remaining > 0
         ORDER BY received_at ASC, id ASC",
    )
    .bind(variant_id)
    .fetch_all(pool)
    .await
}
