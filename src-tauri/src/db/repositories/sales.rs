use crate::db::models::{Payment, Sale, SaleLine};
use crate::db::time::now_millis;
use crate::db::DbPool;
use sqlx::{Sqlite, Transaction};
use uuid::Uuid;

pub struct NewSale<'a> {
    pub id: &'a str,
    pub store_id: &'a str,
    pub terminal_id: &'a str,
    pub shift_id: Option<&'a str>,
    pub cashier_id: &'a str,
    pub customer_id: Option<&'a str>,
    pub subtotal_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub total_cents: i64,
    /// 'completed' or 'incomplete' — a checkout tendered as a down payment
    /// for less than the total is inserted directly as 'incomplete' rather
    /// than relying on the `sales.status` column default.
    pub status: &'a str,
}

pub struct NewSaleLine<'a> {
    pub variant_id: &'a str,
    pub qty: i32,
    pub unit_price_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub line_total_cents: i64,
    pub unit_cost_cents_snapshot: i64,
}

pub struct NewPayment<'a> {
    pub method: &'a str,
    pub amount_cents: i64,
}

/// Fetches a sale by its client-generated id — used to make checkout
/// idempotent: a retried submit with the same id is a no-op, not a double sale.
pub async fn find_by_id(pool: &DbPool, sale_id: &str) -> Result<Option<Sale>, sqlx::Error> {
    sqlx::query_as::<_, Sale>(
        "SELECT id, store_id, terminal_id, shift_id, cashier_id, customer_id, subtotal_cents,
                discount_cents, tax_cents, total_cents, status, created_at
         FROM sales WHERE id = ?",
    )
    .bind(sale_id)
    .fetch_optional(pool)
    .await
}

pub async fn insert_sale(
    tx: &mut Transaction<'_, Sqlite>,
    new: NewSale<'_>,
) -> Result<Sale, sqlx::Error> {
    let created_at = now_millis();

    sqlx::query(
        "INSERT INTO sales (id, store_id, terminal_id, shift_id, cashier_id, customer_id,
                             subtotal_cents, discount_cents, tax_cents, total_cents, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(new.id)
    .bind(new.store_id)
    .bind(new.terminal_id)
    .bind(new.shift_id)
    .bind(new.cashier_id)
    .bind(new.customer_id)
    .bind(new.subtotal_cents)
    .bind(new.discount_cents)
    .bind(new.tax_cents)
    .bind(new.total_cents)
    .bind(new.status)
    .bind(created_at)
    .execute(&mut **tx)
    .await?;

    Ok(Sale {
        id: new.id.to_string(),
        store_id: new.store_id.to_string(),
        terminal_id: new.terminal_id.to_string(),
        shift_id: new.shift_id.map(str::to_string),
        cashier_id: new.cashier_id.to_string(),
        customer_id: new.customer_id.map(str::to_string),
        subtotal_cents: new.subtotal_cents,
        discount_cents: new.discount_cents,
        tax_cents: new.tax_cents,
        total_cents: new.total_cents,
        status: new.status.to_string(),
        created_at,
    })
}

pub async fn insert_sale_line(
    tx: &mut Transaction<'_, Sqlite>,
    sale_id: &str,
    line: NewSaleLine<'_>,
) -> Result<SaleLine, sqlx::Error> {
    let id = Uuid::now_v7().to_string();

    sqlx::query(
        "INSERT INTO sale_lines (id, sale_id, variant_id, qty, unit_price_cents,
                                  discount_cents, tax_cents, line_total_cents, unit_cost_cents_snapshot)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(sale_id)
    .bind(line.variant_id)
    .bind(line.qty)
    .bind(line.unit_price_cents)
    .bind(line.discount_cents)
    .bind(line.tax_cents)
    .bind(line.line_total_cents)
    .bind(line.unit_cost_cents_snapshot)
    .execute(&mut **tx)
    .await?;

    Ok(SaleLine {
        id,
        sale_id: sale_id.to_string(),
        variant_id: line.variant_id.to_string(),
        qty: line.qty,
        unit_price_cents: line.unit_price_cents,
        discount_cents: line.discount_cents,
        tax_cents: line.tax_cents,
        line_total_cents: line.line_total_cents,
        unit_cost_cents_snapshot: line.unit_cost_cents_snapshot,
    })
}

pub async fn insert_payment(
    tx: &mut Transaction<'_, Sqlite>,
    sale_id: &str,
    payment: NewPayment<'_>,
) -> Result<Payment, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let created_at = now_millis();

    sqlx::query(
        "INSERT INTO payments (id, sale_id, method, amount_cents, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(sale_id)
    .bind(payment.method)
    .bind(payment.amount_cents)
    .bind(created_at)
    .execute(&mut **tx)
    .await?;

    Ok(Payment {
        id,
        sale_id: sale_id.to_string(),
        method: payment.method.to_string(),
        amount_cents: payment.amount_cents,
        created_at,
    })
}

pub async fn list_lines(pool: &DbPool, sale_id: &str) -> Result<Vec<SaleLine>, sqlx::Error> {
    sqlx::query_as::<_, SaleLine>(
        "SELECT id, sale_id, variant_id, qty, unit_price_cents, discount_cents, tax_cents, line_total_cents, unit_cost_cents_snapshot
         FROM sale_lines WHERE sale_id = ?",
    )
    .bind(sale_id)
    .fetch_all(pool)
    .await
}

pub async fn list_payments(pool: &DbPool, sale_id: &str) -> Result<Vec<Payment>, sqlx::Error> {
    sqlx::query_as::<_, Payment>(
        "SELECT id, sale_id, method, amount_cents, created_at FROM payments WHERE sale_id = ?",
    )
    .bind(sale_id)
    .fetch_all(pool)
    .await
}
