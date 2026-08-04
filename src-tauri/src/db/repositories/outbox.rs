use crate::db::time::now_millis;
use sqlx::{Sqlite, Transaction};
use uuid::Uuid;

/// Appends a change-log entry in the same transaction as the domain write it
/// describes, so nothing is lost if the app dies mid-sync (outbox pattern).
pub async fn append(
    tx: &mut Transaction<'_, Sqlite>,
    entity_type: &str,
    entity_id: &str,
    op: &str,
    payload: &serde_json::Value,
) -> Result<(), sqlx::Error> {
    let id = Uuid::now_v7().to_string();

    sqlx::query(
        "INSERT INTO outbox (id, entity_type, entity_id, op, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(id)
    .bind(entity_type)
    .bind(entity_id)
    .bind(op)
    .bind(payload.to_string())
    .bind(now_millis())
    .execute(&mut **tx)
    .await?;

    Ok(())
}
