use crate::db::models::Terminal;
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

/// Returns the first non-deleted terminal for `store_id`, registering a
/// "Register 1" terminal if none exists yet. Stands in for the terminal
/// registration flow that arrives with device auth (M5+).
pub async fn get_or_create_default(pool: &DbPool, store_id: &str) -> Result<Terminal, sqlx::Error> {
    if let Some(terminal) = sqlx::query_as::<_, Terminal>(
        "SELECT id, store_id, name, updated_at, version, deleted
         FROM terminals WHERE store_id = ? AND deleted = 0 ORDER BY updated_at LIMIT 1",
    )
    .bind(store_id)
    .fetch_optional(pool)
    .await?
    {
        return Ok(terminal);
    }

    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO terminals (id, store_id, name, updated_at) VALUES (?, ?, 'Register 1', ?)",
    )
    .bind(&id)
    .bind(store_id)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(Terminal {
        id,
        store_id: store_id.to_string(),
        name: "Register 1".to_string(),
        updated_at,
        version: 1,
        deleted: false,
    })
}
