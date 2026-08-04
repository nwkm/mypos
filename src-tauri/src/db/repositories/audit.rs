use crate::db::time::now_millis;
use sqlx::{Sqlite, Transaction};
use uuid::Uuid;

/// Appends an immutable audit trail entry covering a privileged action or
/// sale/refund/void/drawer-open event, in the same transaction as the write.
#[allow(clippy::too_many_arguments)]
pub async fn record(
    tx: &mut Transaction<'_, Sqlite>,
    store_id: &str,
    terminal_id: Option<&str>,
    actor_id: Option<&str>,
    action: &str,
    entity_type: &str,
    entity_id: &str,
    after: Option<&serde_json::Value>,
) -> Result<(), sqlx::Error> {
    let id = Uuid::now_v7().to_string();

    sqlx::query(
        "INSERT INTO audit_log (id, store_id, terminal_id, actor_id, action, entity_type, entity_id, after, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id)
    .bind(store_id)
    .bind(terminal_id)
    .bind(actor_id)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(after.map(|v| v.to_string()))
    .bind(now_millis())
    .execute(&mut **tx)
    .await?;

    Ok(())
}
