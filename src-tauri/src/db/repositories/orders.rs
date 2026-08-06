use crate::db::models::{OrderDetail, OrderLine, OrderSummary, Payment, Sale};
use crate::db::DbPool;

#[derive(Debug, Default)]
pub struct OrderFilter<'a> {
    pub query: Option<&'a str>,
    pub status: Option<&'a str>,
    pub limit: i64,
    pub offset: i64,
}

/// Sales with their customer name and item count — what the Orders list
/// renders, filtered by an optional order-id/customer-name search and
/// status.
pub async fn list(
    pool: &DbPool,
    store_id: &str,
    filter: OrderFilter<'_>,
) -> Result<Vec<OrderSummary>, sqlx::Error> {
    let like = filter.query.map(|q| format!("%{q}%"));

    sqlx::query_as::<_, OrderSummary>(
        "SELECT
            s.id, c.name AS customer_name,
            (SELECT COALESCE(SUM(sl.qty), 0) FROM sale_lines sl WHERE sl.sale_id = s.id) AS item_count,
            s.total_cents, s.status, s.created_at
         FROM sales s
         LEFT JOIN customers c ON c.id = s.customer_id
         WHERE s.store_id = ?
           AND (? IS NULL OR s.status = ?)
           AND (? IS NULL OR s.id LIKE ? OR c.name LIKE ?)
         ORDER BY s.created_at DESC
         LIMIT ? OFFSET ?",
    )
    .bind(store_id)
    .bind(filter.status)
    .bind(filter.status)
    .bind(&like)
    .bind(&like)
    .bind(&like)
    .bind(filter.limit)
    .bind(filter.offset)
    .fetch_all(pool)
    .await
}

/// Marks a completed sale as voided/refunded — the Order Detail page's
/// "Refund Order" action. Reflected on the Orders list as a struck-through
/// row.
pub async fn void(pool: &DbPool, sale_id: &str) -> Result<Sale, sqlx::Error> {
    sqlx::query("UPDATE sales SET status = 'voided' WHERE id = ?")
        .bind(sale_id)
        .execute(pool)
        .await?;

    sqlx::query_as::<_, Sale>(
        "SELECT id, store_id, terminal_id, shift_id, cashier_id, customer_id, subtotal_cents,
                discount_cents, tax_cents, total_cents, status, created_at
         FROM sales WHERE id = ?",
    )
    .bind(sale_id)
    .fetch_one(pool)
    .await
}

pub async fn find_detail(pool: &DbPool, sale_id: &str) -> Result<Option<OrderDetail>, sqlx::Error> {
    let sale = sqlx::query_as::<_, Sale>(
        "SELECT id, store_id, terminal_id, shift_id, cashier_id, customer_id, subtotal_cents,
                discount_cents, tax_cents, total_cents, status, created_at
         FROM sales WHERE id = ?",
    )
    .bind(sale_id)
    .fetch_optional(pool)
    .await?;

    let Some(sale) = sale else {
        return Ok(None);
    };

    let customer_name: Option<String> = if let Some(customer_id) = &sale.customer_id {
        sqlx::query_scalar("SELECT name FROM customers WHERE id = ?")
            .bind(customer_id)
            .fetch_optional(pool)
            .await?
    } else {
        None
    };

    let cashier_name: String =
        sqlx::query_scalar("SELECT display_name FROM users WHERE id = ?")
            .bind(&sale.cashier_id)
            .fetch_one(pool)
            .await?;

    let lines = sqlx::query_as::<_, OrderLine>(
        "SELECT p.name AS product_name, v.sku AS sku, sl.qty, sl.unit_price_cents, sl.line_total_cents
         FROM sale_lines sl
         JOIN product_variants v ON v.id = sl.variant_id
         JOIN products p ON p.id = v.product_id
         WHERE sl.sale_id = ?",
    )
    .bind(sale_id)
    .fetch_all(pool)
    .await?;

    let payments = sqlx::query_as::<_, Payment>(
        "SELECT id, sale_id, method, amount_cents, created_at FROM payments WHERE sale_id = ?",
    )
    .bind(sale_id)
    .fetch_all(pool)
    .await?;

    Ok(Some(OrderDetail {
        sale,
        customer_name,
        cashier_name,
        lines,
        payments,
    }))
}
