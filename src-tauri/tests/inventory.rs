use pos_lib::db::repositories::{products, stores};
use pos_lib::db::{self, DbPool};
use pos_lib::services::inventory_service::{self, InventoryError};
use pos_lib::services::sale_service;

async fn test_db() -> (DbPool, tempfile::TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("test.db");
    let pool = db::connect(&path, "test-key").await.expect("connect");
    (pool, dir)
}

struct Fixture {
    store_id: String,
    cashier_id: String,
    variant_id: String,
}

async fn seed(pool: &DbPool) -> Fixture {
    let store = stores::get_or_create_default(pool).await.expect("store");
    let (_, cashier) = sale_service::default_actor(pool, &store.id)
        .await
        .expect("actor");

    let product = products::create_product(
        pool,
        products::NewProduct {
            store_id: &store.id,
            category_id: None,
            name: "Widget",
            description: None,
            tax_rate_id: None,
            supplier_id: None,
            image_path: None,
        },
    )
    .await
    .expect("product");

    let variant = products::create_variant(
        pool,
        &product.id,
        products::NewVariant {
            sku: "WID-1",
            name: "Widget",
            cost_cents: 0,
            low_stock_threshold: 0,
        },
    )
    .await
    .expect("variant");

    Fixture {
        store_id: store.id,
        cashier_id: cashier.id,
        variant_id: variant.id,
    }
}

#[tokio::test]
async fn receiving_stock_increases_qty_on_hand() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let level = inventory_service::receive(&pool, &fx.store_id, &fx.variant_id, 10, &fx.cashier_id)
        .await
        .expect("receive");
    assert_eq!(level.qty_on_hand, 10);

    let level = inventory_service::receive(&pool, &fx.store_id, &fx.variant_id, 5, &fx.cashier_id)
        .await
        .expect("receive again");
    assert_eq!(level.qty_on_hand, 15);
}

#[tokio::test]
async fn adjust_can_move_qty_up_or_down() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    inventory_service::receive(&pool, &fx.store_id, &fx.variant_id, 10, &fx.cashier_id)
        .await
        .expect("receive");

    let level = inventory_service::adjust(
        &pool,
        &fx.store_id,
        &fx.variant_id,
        -3,
        Some("damaged"),
        &fx.cashier_id,
    )
    .await
    .expect("adjust down");
    assert_eq!(level.qty_on_hand, 7);

    let level = inventory_service::adjust(
        &pool,
        &fx.store_id,
        &fx.variant_id,
        2,
        Some("recount"),
        &fx.cashier_id,
    )
    .await
    .expect("adjust up");
    assert_eq!(level.qty_on_hand, 9);
}

#[tokio::test]
async fn rejects_non_positive_receive_qty() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let err = inventory_service::receive(&pool, &fx.store_id, &fx.variant_id, 0, &fx.cashier_id)
        .await
        .expect_err("should reject zero qty");
    assert!(matches!(err, InventoryError::InvalidReceiveQty));

    let err = inventory_service::receive(&pool, &fx.store_id, &fx.variant_id, -1, &fx.cashier_id)
        .await
        .expect_err("should reject negative qty");
    assert!(matches!(err, InventoryError::InvalidReceiveQty));
}

#[tokio::test]
async fn rejects_zero_adjustment() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let err =
        inventory_service::adjust(&pool, &fx.store_id, &fx.variant_id, 0, None, &fx.cashier_id)
            .await
            .expect_err("should reject zero delta");
    assert!(matches!(err, InventoryError::ZeroAdjustment));
}

#[tokio::test]
async fn rejects_unknown_variant() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");
    let (_, cashier) = sale_service::default_actor(&pool, &store.id)
        .await
        .expect("actor");

    let err = inventory_service::receive(&pool, &store.id, "does-not-exist", 5, &cashier.id)
        .await
        .expect_err("should reject unknown variant");
    assert!(matches!(err, InventoryError::VariantNotFound(_)));
}
