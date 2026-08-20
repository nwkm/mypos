use crate::db::models::StoreSetting;
use crate::db::time::now_millis;
use crate::db::DbPool;
use crate::domain::TaxRateBps;

pub const TAX_RATE_PCT_KEY: &str = "terminal.tax_rate_pct";

pub async fn list(pool: &DbPool, store_id: &str) -> Result<Vec<StoreSetting>, sqlx::Error> {
    sqlx::query_as::<_, StoreSetting>("SELECT key, value FROM settings WHERE store_id = ?")
        .bind(store_id)
        .fetch_all(pool)
        .await
}

/// The store-wide tax rate applied at checkout, configured as a percentage
/// (0-100) on the Configuration page. Missing/unparsable/out-of-range values
/// fall back to 0%, matching the field's default.
pub async fn tax_rate_bps<'e, E>(executor: E, store_id: &str) -> Result<TaxRateBps, sqlx::Error>
where
    E: sqlx::Executor<'e, Database = sqlx::Sqlite>,
{
    let value: Option<String> =
        sqlx::query_scalar("SELECT value FROM settings WHERE store_id = ? AND key = ?")
            .bind(store_id)
            .bind(TAX_RATE_PCT_KEY)
            .fetch_optional(executor)
            .await?;

    let pct: f64 = value
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(0.0)
        .clamp(0.0, 100.0);
    Ok(TaxRateBps((pct * 100.0).round() as i32))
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
