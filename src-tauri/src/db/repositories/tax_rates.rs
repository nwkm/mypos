use crate::db::models::TaxRate;
use crate::db::time::now_millis;
use crate::db::DbPool;
use uuid::Uuid;

pub async fn create(
    pool: &DbPool,
    store_id: &str,
    name: &str,
    rate_bps: i32,
) -> Result<TaxRate, sqlx::Error> {
    let id = Uuid::now_v7().to_string();
    let updated_at = now_millis();

    sqlx::query(
        "INSERT INTO tax_rates (id, store_id, name, rate_bps, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(store_id)
    .bind(name)
    .bind(rate_bps)
    .bind(updated_at)
    .execute(pool)
    .await?;

    Ok(TaxRate {
        id,
        store_id: store_id.to_string(),
        name: name.to_string(),
        rate_bps,
        updated_at,
        version: 1,
        deleted: false,
    })
}

pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<TaxRate>, sqlx::Error> {
    sqlx::query_as::<_, TaxRate>(
        "SELECT id, store_id, name, rate_bps, updated_at, version, deleted
         FROM tax_rates WHERE store_id = ? AND deleted = 0 ORDER BY name",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await
}
