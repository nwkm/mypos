use crate::db::models::StoreSetting;
use crate::db::time::now_millis;
use crate::db::DbPool;

pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<StoreSetting>, sqlx::Error> {
    sqlx::query_as::<_, StoreSetting>("SELECT key, value FROM settings WHERE store_id = ?")
        .bind(store_id)
        .fetch_all(pool)
        .await
}

/// Upserts a single config key for the store. Every setting applies to all
/// of the store's users — there's no per-user override.
pub async fn set(pool: &DbPool, store_id: &str, key: &str, value: &str) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO settings (store_id, key, value, updated_at, version)
         VALUES (?, ?, ?, ?, 1)
         ON CONFLICT(store_id, key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at,
            version = settings.version + 1",
    )
    .bind(store_id)
    .bind(key)
    .bind(value)
    .bind(now_millis())
    .execute(pool)
    .await?;
    Ok(())
}
