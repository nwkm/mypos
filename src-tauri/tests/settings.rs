use pos_lib::db::repositories::{settings, stores};
use pos_lib::db::{self, DbPool};

async fn test_db() -> (DbPool, tempfile::TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("test.db");
    let pool = db::connect(&path, "test-key").await.expect("connect");
    (pool, dir)
}

#[tokio::test]
async fn tax_rate_bps_defaults_to_zero_when_unset() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    let rate = settings::tax_rate_bps(&pool, &store.id)
        .await
        .expect("tax rate");

    assert_eq!(rate.0, 0);
}

#[tokio::test]
async fn tax_rate_bps_converts_a_configured_percentage() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    settings::set(&pool, &store.id, settings::TAX_RATE_PCT_KEY, "8.25")
        .await
        .expect("set tax rate");

    let rate = settings::tax_rate_bps(&pool, &store.id)
        .await
        .expect("tax rate");

    assert_eq!(rate.0, 825);
}

#[tokio::test]
async fn tax_rate_bps_clamps_values_above_100_percent() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    settings::set(&pool, &store.id, settings::TAX_RATE_PCT_KEY, "150")
        .await
        .expect("set tax rate");

    let rate = settings::tax_rate_bps(&pool, &store.id)
        .await
        .expect("tax rate");

    assert_eq!(rate.0, 10_000); // 100%
}

#[tokio::test]
async fn tax_rate_bps_clamps_negative_values_to_zero() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    settings::set(&pool, &store.id, settings::TAX_RATE_PCT_KEY, "-5")
        .await
        .expect("set tax rate");

    let rate = settings::tax_rate_bps(&pool, &store.id)
        .await
        .expect("tax rate");

    assert_eq!(rate.0, 0);
}

#[tokio::test]
async fn tax_rate_bps_falls_back_to_zero_for_unparsable_values() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    settings::set(&pool, &store.id, settings::TAX_RATE_PCT_KEY, "not-a-number")
        .await
        .expect("set tax rate");

    let rate = settings::tax_rate_bps(&pool, &store.id)
        .await
        .expect("tax rate");

    assert_eq!(rate.0, 0);
}

#[tokio::test]
async fn tax_rate_bps_is_scoped_per_store() {
    let (pool, _dir) = test_db().await;
    let store_a = stores::get_or_create_default(&pool).await.expect("store");
    let store_b_id = uuid::Uuid::now_v7().to_string();

    settings::set(&pool, &store_a.id, settings::TAX_RATE_PCT_KEY, "10")
        .await
        .expect("set tax rate for store a");

    let rate_a = settings::tax_rate_bps(&pool, &store_a.id)
        .await
        .expect("tax rate a");
    let rate_b = settings::tax_rate_bps(&pool, &store_b_id)
        .await
        .expect("tax rate b");

    assert_eq!(rate_a.0, 1000);
    assert_eq!(rate_b.0, 0);
}
