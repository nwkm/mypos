use crate::db::models::Shift;
use crate::db::time::now_millis;
use crate::db::DbPool;
use sqlx::{Sqlite, Transaction};
use uuid::Uuid;

const SHIFT_COLUMNS: &str = "id, store_id, terminal_id, opened_by, closed_by, opening_float_cents,
     expected_cash_cents, counted_cash_cents, variance_cents, opened_at, closed_at";

pub async fn open(
    tx: &mut Transaction<'_, Sqlite>,
    store_id: &str,
    terminal_id: &str,
    opened_by: &str,
    opening_float_cents: i64,
) -> Result<Shift, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let opened_at = now_millis();

    sqlx::query(
        "INSERT INTO shifts (id, store_id, terminal_id, opened_by, opening_float_cents, opened_at)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(store_id)
    .bind(terminal_id)
    .bind(opened_by)
    .bind(opening_float_cents)
    .bind(opened_at)
    .execute(&mut **tx)
    .await?;

    Ok(Shift {
        id,
        store_id: store_id.to_string(),
        terminal_id: terminal_id.to_string(),
        opened_by: opened_by.to_string(),
        closed_by: None,
        opening_float_cents,
        expected_cash_cents: None,
        counted_cash_cents: None,
        variance_cents: None,
        opened_at,
        closed_at: None,
    })
}

pub async fn find_open_for_terminal(
    pool: &DbPool,
    terminal_id: &str,
) -> Result<Option<Shift>, sqlx::Error> {
    sqlx::query_as::<_, Shift>(&format!(
        "SELECT {SHIFT_COLUMNS} FROM shifts WHERE terminal_id = ? AND closed_at IS NULL
         ORDER BY opened_at DESC LIMIT 1"
    ))
    .bind(terminal_id)
    .fetch_optional(pool)
    .await
}

pub async fn find_by_id(pool: &DbPool, shift_id: &str) -> Result<Option<Shift>, sqlx::Error> {
    sqlx::query_as::<_, Shift>(&format!("SELECT {SHIFT_COLUMNS} FROM shifts WHERE id = ?"))
        .bind(shift_id)
        .fetch_optional(pool)
        .await
}

#[allow(clippy::too_many_arguments)]
pub async fn close(
    tx: &mut Transaction<'_, Sqlite>,
    shift_id: &str,
    closed_by: &str,
    expected_cash_cents: i64,
    counted_cash_cents: i64,
    variance_cents: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "UPDATE shifts SET closed_by = ?, expected_cash_cents = ?, counted_cash_cents = ?,
             variance_cents = ?, closed_at = ?
         WHERE id = ?",
    )
    .bind(closed_by)
    .bind(expected_cash_cents)
    .bind(counted_cash_cents)
    .bind(variance_cents)
    .bind(now_millis())
    .bind(shift_id)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Total cash tendered across sales rung up under this shift — the sales
/// contribution to the shift's expected cash-in-drawer at close.
pub async fn cash_sales_total(pool: &DbPool, shift_id: &str) -> Result<i64, sqlx::Error> {
    let total: Option<i64> = sqlx::query_scalar(
        "SELECT SUM(payments.amount_cents) FROM payments
         JOIN sales ON sales.id = payments.sale_id
         WHERE sales.shift_id = ? AND payments.method = 'cash'",
    )
    .bind(shift_id)
    .fetch_one(pool)
    .await?;
    Ok(total.unwrap_or(0))
}
