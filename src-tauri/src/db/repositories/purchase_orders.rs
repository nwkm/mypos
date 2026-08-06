use crate::db::models::{
    PurchaseOrder, PurchaseOrderLine, PurchaseOrderLineDetail, PurchaseOrderSummary,
};
use crate::db::time::now_millis;
use sqlx::{Sqlite, Transaction};
use uuid::Uuid;

pub struct NewPurchaseOrder<'a> {
    pub id: &'a str,
    pub store_id: &'a str,
    pub supplier_id: &'a str,
    pub reference: &'a str,
    pub total_cents: i64,
    pub created_by: Option<&'a str>,
}

pub async fn insert_order(
    tx: &mut Transaction<'_, Sqlite>,
    new: NewPurchaseOrder<'_>,
) -> Result<PurchaseOrder, sqlx::Error> {
    let created_at = now_millis();

    sqlx::query(
        "INSERT INTO purchase_orders
            (id, store_id, supplier_id, reference, status, total_cents, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?)",
    )
    .bind(new.id)
    .bind(new.store_id)
    .bind(new.supplier_id)
    .bind(new.reference)
    .bind(new.total_cents)
    .bind(new.created_by)
    .bind(created_at)
    .bind(created_at)
    .execute(&mut **tx)
    .await?;

    Ok(PurchaseOrder {
        id: new.id.to_string(),
        store_id: new.store_id.to_string(),
        supplier_id: new.supplier_id.to_string(),
        reference: new.reference.to_string(),
        status: "draft".to_string(),
        total_cents: new.total_cents,
        created_by: new.created_by.map(str::to_string),
        created_at,
        received_at: None,
    })
}

pub struct NewLine<'a> {
    pub variant_id: &'a str,
    pub qty: i32,
    pub unit_cost_cents: i64,
    pub line_total_cents: i64,
}

pub async fn insert_line(
    tx: &mut Transaction<'_, Sqlite>,
    po_id: &str,
    line: NewLine<'_>,
) -> Result<PurchaseOrderLine, sqlx::Error> {
    let id = Uuid::now_v7().to_string();

    sqlx::query(
        "INSERT INTO purchase_order_lines (id, purchase_order_id, variant_id, qty, unit_cost_cents, line_total_cents)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(po_id)
    .bind(line.variant_id)
    .bind(line.qty)
    .bind(line.unit_cost_cents)
    .bind(line.line_total_cents)
    .execute(&mut **tx)
    .await?;

    Ok(PurchaseOrderLine {
        id,
        purchase_order_id: po_id.to_string(),
        variant_id: line.variant_id.to_string(),
        qty: line.qty,
        unit_cost_cents: line.unit_cost_cents,
        line_total_cents: line.line_total_cents,
    })
}

pub async fn find_by_id(
    pool: &crate::db::DbPool,
    id: &str,
) -> Result<Option<PurchaseOrder>, sqlx::Error> {
    sqlx::query_as::<_, PurchaseOrder>(
        "SELECT id, store_id, supplier_id, reference, status, total_cents, created_by, created_at, received_at
         FROM purchase_orders WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub async fn list_lines_detail(
    pool: &crate::db::DbPool,
    po_id: &str,
) -> Result<Vec<PurchaseOrderLineDetail>, sqlx::Error> {
    sqlx::query_as::<_, PurchaseOrderLineDetail>(
        "SELECT
            l.id, l.variant_id, p.name AS product_name, v.sku AS sku,
            l.qty, l.unit_cost_cents, l.line_total_cents
         FROM purchase_order_lines l
         JOIN product_variants v ON v.id = l.variant_id
         JOIN products p ON p.id = v.product_id
         WHERE l.purchase_order_id = ?",
    )
    .bind(po_id)
    .fetch_all(pool)
    .await
}

/// Purchase orders with their supplier name and line count, for the
/// Purchases admin table.
pub async fn list_summaries(
    pool: &crate::db::DbPool,
    store_id: &str,
) -> Result<Vec<PurchaseOrderSummary>, sqlx::Error> {
    sqlx::query_as::<_, PurchaseOrderSummary>(
        "SELECT
            po.id, po.reference, s.name AS supplier_name,
            (SELECT COUNT(*) FROM purchase_order_lines l WHERE l.purchase_order_id = po.id) AS item_count,
            po.total_cents, po.status, po.created_at
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         WHERE po.store_id = ? AND po.deleted = 0
         ORDER BY po.created_at DESC",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}

pub async fn mark_received(
    tx: &mut Transaction<'_, Sqlite>,
    po_id: &str,
) -> Result<(), sqlx::Error> {
    let now = now_millis();
    sqlx::query(
        "UPDATE purchase_orders SET status = 'received', received_at = ?, updated_at = ? WHERE id = ?",
    )
    .bind(now)
    .bind(now)
    .bind(po_id)
    .execute(&mut **tx)
    .await?;
    Ok(())
}
