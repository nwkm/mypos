use crate::db::models::CashMovement;
use crate::db::time::now_millis;
use crate::db::DbPool;
use sqlx::{Sqlite, Transaction};
use uuid::Uuid;

pub async fn record(
    tx: &mut Transaction<'_, Sqlite>,
    shift_id: &str,
    kind: &str,
    amount_cents: i64,
    reason: Option<&str>,
    created_by: &str,
) -> Result<CashMovement, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let created_at = now_millis();

    sqlx::query(
        "INSERT INTO cash_movements (id, shift_id, kind, amount_cents, reason, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(shift_id)
    .bind(kind)
    .bind(amount_cents)
    .bind(reason)
    .bind(created_by)
    .bind(created_at)
    .execute(&mut **tx)
    .await?;

    Ok(CashMovement {
        id,
        shift_id: shift_id.to_string(),
        kind: kind.to_string(),
        amount_cents,
        reason: reason.map(str::to_string),
        created_by: created_by.to_string(),
        created_at,
    })
}

pub async fn sum_by_kind(pool: &DbPool, shift_id: &str, kind: &str) -> Result<i64, sqlx::Error> {
    let total: Option<i64> = sqlx::query_scalar(
        "SELECT SUM(amount_cents) FROM cash_movements WHERE shift_id = ? AND kind = ?",
    )
    .bind(shift_id)
    .bind(kind)
    .fetch_one(pool)
    .await?;
    Ok(total.unwrap_or(0))
}
