use pos_lib::db::repositories::{orders, products, stores, tax_rates};
use pos_lib::db::{self, DbPool};
use pos_lib::services::sale_service::{self, CartLine, CheckoutInput, PaymentInput};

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

async fn seed(pool: &DbPool, price_cents: i64) -> Fixture {
    let store = stores::get_or_create_default(pool).await.expect("store");
    let (terminal_id, cashier) = sale_service::default_actor(pool, &store.id)
        .await
        .expect("actor");

    let tax_rate = tax_rates::create(pool, &store.id, "Standard", 0)
        .await
        .expect("tax rate");

    let product = products::create_product(
        pool,
        products::NewProduct {
            store_id: &store.id,
            category_id: None,
            name: "Widget",
            description: None,
            tax_rate_id: Some(&tax_rate.id),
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

    products::set_price(pool, &variant.id, &store.id, price_cents, 0)
        .await
        .expect("price");

    Fixture {
        store_id: store.id,
        terminal_id,
        cashier_id: cashier.id,
        variant_id: variant.id,
    }
}

/// Checks out a fully-tendered sale, then directly overrides it to a
/// partial-payment state (`incomplete`, with only part of the total in
/// `payments`) so tests can exercise the new toggle/payment paths on a
/// realistic order without a separate "checkout with partial tender" path
/// (checkout still requires full tender by design).
async fn seed_incomplete_order(
    pool: &DbPool,
    fx: &Fixture,
    total_cents: i64,
    paid_cents: i64,
) -> String {
    let sale_id = uuid::Uuid::now_v7().to_string();
    let receipt = sale_service::checkout(
        pool,
        CheckoutInput {
            sale_id: sale_id.clone(),
            store_id: fx.store_id.clone(),
            terminal_id: fx.terminal_id.clone(),
            shift_id: None,
            cashier_id: fx.cashier_id.clone(),
            customer_id: None,
            lines: vec![CartLine {
                variant_id: fx.variant_id.clone(),
                qty: 1,
                unit_price_cents: total_cents,
                discount: None,
            }],
            payments: vec![PaymentInput {
                method: "cash".to_string(),
                amount_cents: total_cents,
            }],
            is_down_payment: false,
        },
    )
    .await
    .expect("checkout");

    // Rewrite the checked-out sale into an 'incomplete' order with only
    // `paid_cents` actually recorded, to simulate an order that was marked
    // incomplete and partially paid.
    sqlx::query("UPDATE sales SET status = 'incomplete' WHERE id = ?")
        .bind(&sale_id)
        .execute(pool)
        .await
        .expect("mark incomplete");
    sqlx::query("DELETE FROM payments WHERE sale_id = ?")
        .bind(&sale_id)
        .execute(pool)
        .await
        .expect("clear payments");
    if paid_cents > 0 {
        sqlx::query("INSERT INTO payments (id, sale_id, method, amount_cents, created_at) VALUES (?, ?, 'cash', ?, ?)")
            .bind(uuid::Uuid::now_v7().to_string())
            .bind(&sale_id)
            .bind(paid_cents)
            .bind(receipt.sale.created_at)
            .execute(pool)
            .await
            .expect("insert partial payment");
    }

    sale_id
}

#[tokio::test]
async fn toggle_status_flips_between_completed_and_incomplete() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 0).await;

    let detail = orders::toggle_status(&pool, &sale_id, &fx.cashier_id)
        .await
        .expect("toggle to completed");
    assert_eq!(detail.sale.status, "completed");

    let detail = orders::toggle_status(&pool, &sale_id, &fx.cashier_id)
        .await
        .expect("toggle back to incomplete");
    assert_eq!(detail.sale.status, "incomplete");
}

#[tokio::test]
async fn toggle_status_rejects_voided_order() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 0).await;
    orders::void(&pool, &sale_id).await.expect("void");

    let err = orders::toggle_status(&pool, &sale_id, &fx.cashier_id)
        .await
        .expect_err("should reject voided order");
    assert!(matches!(err, orders::ToggleStatusError::Voided));
}

#[tokio::test]
async fn add_payment_reduces_remaining_and_stays_incomplete() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 400).await;

    let detail = orders::add_payment(&pool, &sale_id, 300, &fx.cashier_id)
        .await
        .expect("add payment");
    assert_eq!(detail.sale.status, "incomplete");
    let paid: i64 = detail.payments.iter().map(|p| p.amount_cents).sum();
    assert_eq!(paid, 700);
}

#[tokio::test]
async fn add_payment_auto_completes_when_remaining_hits_zero() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 400).await;

    let detail = orders::add_payment(&pool, &sale_id, 600, &fx.cashier_id)
        .await
        .expect("add final payment");
    assert_eq!(detail.sale.status, "completed");
}

#[tokio::test]
async fn add_payment_rejects_amount_exceeding_remaining() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 400).await;

    let err = orders::add_payment(&pool, &sale_id, 700, &fx.cashier_id)
        .await
        .expect_err("should reject overpayment");
    assert!(matches!(
        err,
        orders::AddPaymentError::ExceedsRemaining {
            remaining_cents: 600
        }
    ));
}

#[tokio::test]
async fn add_payment_rejects_non_positive_amount() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 0).await;

    let err = orders::add_payment(&pool, &sale_id, 0, &fx.cashier_id)
        .await
        .expect_err("should reject zero amount");
    assert!(matches!(err, orders::AddPaymentError::InvalidAmount));
}

#[tokio::test]
async fn add_payment_rejects_voided_order() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 0).await;
    orders::void(&pool, &sale_id).await.expect("void");

    let err = orders::add_payment(&pool, &sale_id, 500, &fx.cashier_id)
        .await
        .expect_err("should reject voided order");
    assert!(matches!(err, orders::AddPaymentError::Voided));
}

#[tokio::test]
async fn add_payment_rejects_when_already_fully_paid() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000).await;
    let sale_id = seed_incomplete_order(&pool, &fx, 1000, 1000).await;

    let err = orders::add_payment(&pool, &sale_id, 100, &fx.cashier_id)
        .await
        .expect_err("should reject payment on fully paid order");
    assert!(matches!(err, orders::AddPaymentError::AlreadyPaid));
}
