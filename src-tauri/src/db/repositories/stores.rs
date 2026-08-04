use crate::db::models::Store;
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

/// Returns the first non-deleted store, creating a "Main Store" if none
/// exists yet. Stands in for the store-selection step that will arrive with
/// device registration / multi-store auth (M5+); every catalog/sale query is
/// already store-scoped so wiring in real store selection later is additive.
pub async fn get_or_create_default(pool: &DbPool) -> Result<Store, sqlx::Error> {
    if let Some(store) = sqlx::query_as::<_, Store>(
        "SELECT id, name, timezone, updated_at, version, deleted
         FROM stores WHERE deleted = 0 ORDER BY updated_at LIMIT 1",
    )
    .fetch_optional(pool)
    .await?
    {
        return Ok(store);
    }

    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query("INSERT INTO stores (id, name, timezone, updated_at) VALUES (?, ?, 'UTC', ?)")
        .bind(&id)
        .bind("Main Store")
        .bind(updated_at)
        .execute(pool)
        .await?;

    Ok(Store {
        id,
        name: "Main Store".to_string(),
        timezone: "UTC".to_string(),
        updated_at,
        version: 1,
        deleted: false,
    })
}
