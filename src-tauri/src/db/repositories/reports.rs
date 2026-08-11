use crate::db::models::{
    DailySales, MonthlySales, PaymentMethodBreakdown, SalesSummary, TopProduct,
};
use crate::db::DbPool;

/// Sales / profit / order-count / average-order-value for completed sales in
/// `[from, to)` (unix millis). Profit is revenue less the cost basis
/// (`sale_lines.qty * sale_lines.unit_cost_cents_snapshot`), the true FIFO
/// cost applied at the time of each sale — not today's live variant cost.
pub async fn sales_summary(
    pool: &DbPool,
    store_id: &str,
    from: i64,
    to: i64,
) -> Result<SalesSummary, sqlx::Error> {
    let (sales_cents, orders): (i64, i64) = sqlx::query_as(
        "SELECT COALESCE(SUM(total_cents), 0), COUNT(*)
         FROM sales
         WHERE store_id = ? AND status = 'completed' AND created_at >= ? AND created_at < ?",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .fetch_one(pool)
    .await?;

    let (revenue, cost): (i64, i64) = sqlx::query_as(
        "SELECT COALESCE(SUM(sl.line_total_cents), 0), COALESCE(SUM(sl.qty * sl.unit_cost_cents_snapshot), 0)
         FROM sale_lines sl
         JOIN sales s ON s.id = sl.sale_id
         WHERE s.store_id = ? AND s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .fetch_one(pool)
    .await?;

    Ok(SalesSummary {
        sales_cents,
        profit_cents: revenue - cost,
        orders,
        avg_order_cents: if orders > 0 { sales_cents / orders } else { 0 },
    })
}

pub async fn payment_method_breakdown(
    pool: &DbPool,
    store_id: &str,
    from: i64,
    to: i64,
) -> Result<Vec<PaymentMethodBreakdown>, sqlx::Error> {
    sqlx::query_as::<_, PaymentMethodBreakdown>(
        "SELECT p.method, COUNT(*) AS payment_count, COALESCE(SUM(p.amount_cents), 0) AS amount_cents
         FROM payments p
         JOIN sales s ON s.id = p.sale_id
         WHERE s.store_id = ? AND s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?
         GROUP BY p.method
         ORDER BY amount_cents DESC",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .fetch_all(pool)
    .await
}

pub async fn top_products(
    pool: &DbPool,
    store_id: &str,
    from: i64,
    to: i64,
    limit: i64,
) -> Result<Vec<TopProduct>, sqlx::Error> {
    sqlx::query_as::<_, TopProduct>(
        "SELECT p.name AS product_name, COALESCE(SUM(sl.qty), 0) AS qty_sold,
                COALESCE(SUM(sl.line_total_cents), 0) AS revenue_cents
         FROM sale_lines sl
         JOIN sales s ON s.id = sl.sale_id
         JOIN product_variants v ON v.id = sl.variant_id
         JOIN products p ON p.id = v.product_id
         WHERE s.store_id = ? AND s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?
         GROUP BY p.id
         ORDER BY revenue_cents DESC
         LIMIT ?",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .bind(limit)
    .fetch_all(pool)
    .await
}

pub async fn daily_sales(
    pool: &DbPool,
    store_id: &str,
    from: i64,
    to: i64,
) -> Result<Vec<DailySales>, sqlx::Error> {
    sqlx::query_as::<_, DailySales>(
        "SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
                COUNT(*) AS orders, COALESCE(SUM(total_cents), 0) AS total_cents
         FROM sales
         WHERE store_id = ? AND status = 'completed' AND created_at >= ? AND created_at < ?
         GROUP BY day
         ORDER BY day DESC",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .fetch_all(pool)
    .await
}

/// Total revenue per calendar month over `[from, to)`, for the Analytics
/// trend chart.
pub async fn monthly_sales_trend(
    pool: &DbPool,
    store_id: &str,
    from: i64,
    to: i64,
) -> Result<Vec<MonthlySales>, sqlx::Error> {
    sqlx::query_as::<_, MonthlySales>(
        "SELECT strftime('%Y-%m', created_at / 1000, 'unixepoch') AS month,
                COALESCE(SUM(total_cents), 0) AS total_cents
         FROM sales
         WHERE store_id = ? AND status = 'completed' AND created_at >= ? AND created_at < ?
         GROUP BY month
         ORDER BY month ASC",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .fetch_all(pool)
    .await
}

pub async fn units_sold(
    pool: &DbPool,
    store_id: &str,
    from: i64,
    to: i64,
) -> Result<i64, sqlx::Error> {
    let qty: Option<i64> = sqlx::query_scalar(
        "SELECT SUM(sl.qty) FROM sale_lines sl
         JOIN sales s ON s.id = sl.sale_id
         WHERE s.store_id = ? AND s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?",
    )
    .bind(store_id)
    .bind(from)
    .bind(to)
    .fetch_one(pool)
    .await?;
    Ok(qty.unwrap_or(0))
}
