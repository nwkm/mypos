use crate::db::models::{PurchaseOrder, PurchaseOrderDetail};
use crate::db::repositories::{audit, cost_lots, inventory as inventory_repo, outbox, purchase_orders};
use crate::db::time::now_millis;
use crate::db::DbPool;
use serde_json::json;
use uuid::Uuid;

#[derive(Debug, Clone, serde::Deserialize, specta::Type)]
pub struct NewPurchaseOrderLine {
    pub variant_id: String,
    pub qty: i32,
    pub unit_cost_cents: i64,
}

#[derive(Debug, Clone, serde::Deserialize, specta::Type)]
pub struct CreatePurchaseOrderInput {
    pub store_id: String,
    pub supplier_id: String,
    pub reference: String,
    pub lines: Vec<NewPurchaseOrderLine>,
    pub created_by: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum PurchaseError {
    #[error("a purchase order needs at least one line")]
    EmptyOrder,
    #[error("purchase order {0} was not found")]
    NotFound(String),
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

/// Drafts a purchase order against a supplier: one transaction writes the
/// header and every line, with `total_cents` computed server-side from the
/// lines rather than trusted from the client.
pub async fn create_purchase_order(
    pool: &DbPool,
    input: CreatePurchaseOrderInput,
) -> Result<PurchaseOrder, PurchaseError> {
    if input.lines.is_empty() {
        return Err(PurchaseError::EmptyOrder);
    }

    let id = Uuid::now_v7().to_string();
    let total_cents: i64 = input
        .lines
        .iter()
        .map(|l| l.qty as i64 * l.unit_cost_cents)
        .sum();

    let mut tx = pool.begin().await?;

    let order = purchase_orders::insert_order(
        &mut tx,
        purchase_orders::NewPurchaseOrder {
            id: &id,
            store_id: &input.store_id,
            supplier_id: &input.supplier_id,
            reference: &input.reference,
            total_cents,
            created_by: input.created_by.as_deref(),
        },
    )
    .await?;

    for line in &input.lines {
        purchase_orders::insert_line(
            &mut tx,
            &order.id,
            purchase_orders::NewLine {
                variant_id: &line.variant_id,
                qty: line.qty,
                unit_cost_cents: line.unit_cost_cents,
                line_total_cents: line.qty as i64 * line.unit_cost_cents,
            },
        )
        .await?;
    }

    let snapshot = json!({ "purchase_order": &order });
    outbox::append(&mut tx, "purchase_order", &order.id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        &input.store_id,
        None,
        input.created_by.as_deref(),
        "purchase_order.created",
        "purchase_order",
        &order.id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;
    Ok(order)
}

pub async fn get_detail(pool: &DbPool, po_id: &str) -> Result<PurchaseOrderDetail, PurchaseError> {
    let order = purchase_orders::find_by_id(pool, po_id)
        .await?
        .ok_or_else(|| PurchaseError::NotFound(po_id.to_string()))?;
    let lines = purchase_orders::list_lines_detail(pool, po_id).await?;
    let supplier_name: String =
        sqlx::query_scalar("SELECT name FROM suppliers WHERE id = ?")
            .bind(&order.supplier_id)
            .fetch_one(pool)
            .await?;

    Ok(PurchaseOrderDetail {
        order,
        supplier_name,
        lines,
    })
}

/// Posts every line of a draft PO into the inventory ledger via the same
/// `inventory_service::receive` path a manual "receive stock" click uses,
/// then marks the order received. Idempotent: receiving an already-received
/// order is a no-op rather than double-posting stock.
pub async fn receive_purchase_order(
    pool: &DbPool,
    po_id: &str,
    actor_id: &str,
) -> Result<PurchaseOrder, PurchaseError> {
    let order = purchase_orders::find_by_id(pool, po_id)
        .await?
        .ok_or_else(|| PurchaseError::NotFound(po_id.to_string()))?;

    if order.status != "draft" {
        return Ok(order);
    }

    let lines = purchase_orders::list_lines_detail(pool, po_id).await?;

    let mut tx = pool.begin().await?;
    for line in &lines {
        inventory_repo::record_movement(
            &mut tx,
            &order.store_id,
            &line.variant_id,
            line.qty,
            "receive",
            Some(&order.id),
            Some(actor_id),
        )
        .await?;

        cost_lots::create_lot(
            &mut tx,
            cost_lots::NewLot {
                store_id: &order.store_id,
                variant_id: &line.variant_id,
                purchase_order_line_id: Some(&line.id),
                unit_cost_cents: line.unit_cost_cents,
                qty: line.qty,
                received_at: now_millis(),
            },
        )
        .await?;
    }
    purchase_orders::mark_received(&mut tx, po_id).await?;

    let snapshot = json!({ "purchase_order_id": po_id, "lines": &lines });
    outbox::append(&mut tx, "purchase_order", po_id, "upsert", &snapshot).await?;
    audit::record(
        &mut tx,
        &order.store_id,
        None,
        Some(actor_id),
        "purchase_order.received",
        "purchase_order",
        po_id,
        Some(&snapshot),
    )
    .await?;

    tx.commit().await?;

    purchase_orders::find_by_id(pool, po_id)
        .await?
        .ok_or_else(|| PurchaseError::NotFound(po_id.to_string()))
}
