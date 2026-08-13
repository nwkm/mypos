use pos_lib::db::repositories::{products, stores};
use pos_lib::db::{self, DbPool};
use pos_lib::services::sale_service::{self, CartLine, CheckoutInput, PaymentInput};
use pos_lib::services::shift_service::{self, ShiftError};

async fn test_db() -> (DbPool, tempfile::TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("test.db");
    let pool = db::connect(&path, "test-key").await.expect("connect");
    (pool, dir)
}

struct Fixture {
    store_id: String,
    terminal_id: String,
    cashier_id: String,
    variant_id: String,
}

async fn seed(pool: &DbPool) -> Fixture {
    let store = stores::get_or_create_default(pool).await.expect("store");
    let (terminal_id, cashier) = sale_service::default_actor(pool, &store.id)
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

    products::set_price(pool, &variant.id, &store.id, 1000, 0)
        .await
        .expect("price");

    Fixture {
        store_id: store.id,
        terminal_id,
        cashier_id: cashier.id,
        variant_id: variant.id,
    }
}

#[tokio::test]
async fn opens_and_closes_a_shift_with_no_activity() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let shift =
        shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
            .await
            .expect("open shift");
    assert!(shift.closed_at.is_none());

    let closed = shift_service::close_shift(&pool, &shift.id, &fx.cashier_id, 10000)
        .await
        .expect("close shift");
    assert_eq!(closed.expected_cash_cents, Some(10000));
    assert_eq!(closed.counted_cash_cents, Some(10000));
    assert_eq!(closed.variance_cents, Some(0));
}

#[tokio::test]
async fn cannot_open_a_second_shift_on_the_same_terminal() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
        .await
        .expect("open shift");

    let err =
        shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
            .await
            .expect_err("should reject second open shift");
    assert!(matches!(err, ShiftError::AlreadyOpen));
}

#[tokio::test]
async fn expected_cash_reconciles_cash_sales_and_cash_movements() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let shift =
        shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
            .await
            .expect("open shift");

    // a $10.00 cash sale under this shift
    sale_service::checkout(
        &pool,
        CheckoutInput {
            sale_id: uuid::Uuid::now_v7().to_string(),
            store_id: fx.store_id.clone(),
            terminal_id: fx.terminal_id.clone(),
            shift_id: Some(shift.id.clone()),
            cashier_id: fx.cashier_id.clone(),
            customer_id: None,
            lines: vec![CartLine {
                variant_id: fx.variant_id.clone(),
                qty: 1,
                unit_price_cents: 1000,
                discount: None,
            }],
            payments: vec![PaymentInput {
                method: "cash".to_string(),
                amount_cents: 1000,
            }],
            is_down_payment: false,
        },
    )
    .await
    .expect("checkout");

    shift_service::pay_in(
        &pool,
        &shift.id,
        2000,
        Some("safe drop reserve"),
        &fx.cashier_id,
    )
    .await
    .expect("pay in");
    shift_service::pay_out(&pool, &shift.id, 500, Some("napkins"), &fx.cashier_id)
        .await
        .expect("pay out");

    // expected = 10000 opening + 1000 cash sale + 2000 pay-in - 500 pay-out = 12500
    let closed = shift_service::close_shift(&pool, &shift.id, &fx.cashier_id, 12500)
        .await
        .expect("close shift");
    assert_eq!(closed.expected_cash_cents, Some(12500));
    assert_eq!(closed.variance_cents, Some(0));
}

#[tokio::test]
async fn variance_reflects_a_cash_drawer_short() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let shift =
        shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
            .await
            .expect("open shift");

    let closed = shift_service::close_shift(&pool, &shift.id, &fx.cashier_id, 9800)
        .await
        .expect("close shift");
    assert_eq!(closed.expected_cash_cents, Some(10000));
    assert_eq!(closed.variance_cents, Some(-200));
}

#[tokio::test]
async fn cannot_close_an_already_closed_shift() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let shift =
        shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
            .await
            .expect("open shift");
    shift_service::close_shift(&pool, &shift.id, &fx.cashier_id, 10000)
        .await
        .expect("close shift");

    let err = shift_service::close_shift(&pool, &shift.id, &fx.cashier_id, 10000)
        .await
        .expect_err("should reject double close");
    assert!(matches!(err, ShiftError::AlreadyClosed));
}

#[tokio::test]
async fn rejects_non_positive_cash_movement_amounts() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool).await;

    let shift =
        shift_service::open_shift(&pool, &fx.store_id, &fx.terminal_id, &fx.cashier_id, 10000)
            .await
            .expect("open shift");

    let err = shift_service::pay_in(&pool, &shift.id, 0, None, &fx.cashier_id)
        .await
        .expect_err("should reject zero pay-in");
    assert!(matches!(err, ShiftError::InvalidAmount));

    let err = shift_service::pay_out(&pool, &shift.id, -100, None, &fx.cashier_id)
        .await
        .expect_err("should reject negative pay-out");
    assert!(matches!(err, ShiftError::InvalidAmount));
}
