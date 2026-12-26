use pos_lib::db::repositories::{inventory, products, settings, stores, tax_rates};
use pos_lib::db::{self, DbPool};
use pos_lib::services::sale_service::{self, CartLine, CheckoutError, CheckoutInput, PaymentInput};

fn cart_line(fx: &Fixture, qty: i32) -> CartLine {
    CartLine {
        variant_id: fx.variant_id.clone(),
        qty,
        unit_price_cents: 1000,
        discount: None,
    }
}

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

async fn seed(pool: &DbPool, price_cents: i64, tax_rate_bps: i32) -> Fixture {
    let store = stores::get_or_create_default(pool).await.expect("store");
    let (terminal_id, cashier) = sale_service::default_actor(pool, &store.id)
        .await
        .expect("actor");

    let tax_rate = tax_rates::create(pool, &store.id, "Standard", tax_rate_bps)
        .await
        .expect("tax rate");

    settings::set(
        pool,
        &store.id,
        settings::TAX_RATE_PCT_KEY,
        &(tax_rate_bps as f64 / 100.0).to_string(),
    )
    .await
    .expect("tax rate setting");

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

fn checkout_input(fx: &Fixture, sale_id: &str, qty: i32, tendered_cents: i64) -> CheckoutInput {
    CheckoutInput {
        sale_id: sale_id.to_string(),
        store_id: fx.store_id.clone(),
        terminal_id: fx.terminal_id.clone(),
        shift_id: None,
        cashier_id: fx.cashier_id.clone(),
        customer_id: None,
        lines: vec![CartLine {
            variant_id: fx.variant_id.clone(),
            qty,
            unit_price_cents: 1000,
            discount: None,
        }],
        payments: vec![PaymentInput {
            method: "cash".to_string(),
            amount_cents: tendered_cents,
        }],
        is_down_payment: false,
    }
}

#[tokio::test]
async fn checks_out_a_sale_and_records_tax_and_stock_movement() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 825).await; // $10.00, 8.25% tax

    let sale_id = uuid::Uuid::now_v7().to_string();
    let receipt = sale_service::checkout(&pool, checkout_input(&fx, &sale_id, 2, 2200))
        .await
        .expect("checkout");

    // subtotal 2000, tax 8.25% of 2000 = 165, total 2165, tendered 2200 -> change 35
    assert_eq!(receipt.sale.subtotal_cents, 2000);
    assert_eq!(receipt.sale.tax_cents, 165);
    assert_eq!(receipt.sale.total_cents, 2165);
    assert_eq!(receipt.change_due_cents, 35);
    assert_eq!(receipt.lines.len(), 1);
    assert_eq!(receipt.payments.len(), 1);

    let stock = inventory::get_stock_level(&pool, &fx.store_id, &fx.variant_id)
        .await
        .expect("stock level");
    assert_eq!(stock, -2);
}

#[tokio::test]
async fn retrying_the_same_sale_id_is_idempotent() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await;

    let sale_id = uuid::Uuid::now_v7().to_string();
    let first = sale_service::checkout(&pool, checkout_input(&fx, &sale_id, 1, 1000))
        .await
        .expect("first checkout");
    let second = sale_service::checkout(&pool, checkout_input(&fx, &sale_id, 1, 1000))
        .await
        .expect("retried checkout");

    assert_eq!(first.sale.id, second.sale.id);
    assert_eq!(first.sale.created_at, second.sale.created_at);

    // stock should only have moved once despite the retry
    let stock = inventory::get_stock_level(&pool, &fx.store_id, &fx.variant_id)
        .await
        .expect("stock level");
    assert_eq!(stock, -1);
}

#[tokio::test]
async fn rejects_insufficient_tender() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await;

    let sale_id = uuid::Uuid::now_v7().to_string();
    let err = sale_service::checkout(&pool, checkout_input(&fx, &sale_id, 1, 500))
        .await
        .expect_err("should reject underpayment");

    assert!(matches!(err, CheckoutError::Tender(_)));

    // no stock movement should have happened
    let stock = inventory::get_stock_level(&pool, &fx.store_id, &fx.variant_id)
        .await
        .expect("stock level");
    assert_eq!(stock, 0);
}

#[tokio::test]
async fn rejects_empty_cart() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");
    let (terminal_id, cashier) = sale_service::default_actor(&pool, &store.id)
        .await
        .expect("actor");

    let err = sale_service::checkout(
        &pool,
        CheckoutInput {
            sale_id: uuid::Uuid::now_v7().to_string(),
            store_id: store.id,
            terminal_id,
            shift_id: None,
            cashier_id: cashier.id,
            customer_id: None,
            lines: vec![],
            payments: vec![],
            is_down_payment: false,
        },
    )
    .await
    .expect_err("should reject empty cart");

    assert!(matches!(err, CheckoutError::EmptyCart));
}

#[tokio::test]
async fn two_offline_registers_selling_the_same_sku_sum_correctly() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await;

    let sale_a = uuid::Uuid::now_v7().to_string();
    let sale_b = uuid::Uuid::now_v7().to_string();
    sale_service::checkout(&pool, checkout_input(&fx, &sale_a, 3, 3000))
        .await
        .expect("register A checkout");
    sale_service::checkout(&pool, checkout_input(&fx, &sale_b, 5, 5000))
        .await
        .expect("register B checkout");

    let stock = inventory::get_stock_level(&pool, &fx.store_id, &fx.variant_id)
        .await
        .expect("stock level");
    assert_eq!(stock, -8);
}

#[tokio::test]
async fn quote_cart_matches_the_eventual_checkout_total() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 825).await; // $10.00, 8.25% tax

    let quote = sale_service::quote_cart(&pool, &fx.store_id, &[cart_line(&fx, 2)])
        .await
        .expect("quote");
    assert_eq!(quote.subtotal_cents, 2000);
    assert_eq!(quote.tax_cents, 165);
    assert_eq!(quote.total_cents, 2165);

    let sale_id = uuid::Uuid::now_v7().to_string();
    let receipt = sale_service::checkout(&pool, checkout_input(&fx, &sale_id, 2, 2165))
        .await
        .expect("checkout");
    assert_eq!(receipt.sale.total_cents, quote.total_cents);
}

#[tokio::test]
async fn quote_cart_rejects_unknown_variant() {
    let (pool, _dir) = test_db().await;
    let store = stores::get_or_create_default(&pool).await.expect("store");

    let err = sale_service::quote_cart(
        &pool,
        &store.id,
        &[CartLine {
            variant_id: "does-not-exist".to_string(),
            qty: 1,
            unit_price_cents: 1000,
            discount: None,
        }],
    )
    .await
    .expect_err("should reject unknown variant");

    assert!(matches!(err, CheckoutError::VariantNotFound(_)));
}

#[tokio::test]
async fn down_payment_under_total_creates_incomplete_sale() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await; // $10.00, no tax

    let mut input = checkout_input(&fx, &uuid::Uuid::now_v7().to_string(), 1, 400);
    input.is_down_payment = true;
    let receipt = sale_service::checkout(&pool, input)
        .await
        .expect("checkout");

    assert_eq!(receipt.sale.status, "incomplete");
    assert_eq!(receipt.sale.total_cents, 1000);
    assert_eq!(receipt.payments.len(), 1);
    assert_eq!(receipt.payments[0].amount_cents, 400);
    assert_eq!(receipt.change_due_cents, 0);

    // stock still moves on a down-payment sale, same as a fully-paid one
    let stock = inventory::get_stock_level(&pool, &fx.store_id, &fx.variant_id)
        .await
        .expect("stock level");
    assert_eq!(stock, -1);
}

#[tokio::test]
async fn down_payment_covering_full_total_creates_completed_sale() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await;

    let mut input = checkout_input(&fx, &uuid::Uuid::now_v7().to_string(), 1, 1000);
    input.is_down_payment = true;
    let receipt = sale_service::checkout(&pool, input)
        .await
        .expect("checkout");

    assert_eq!(receipt.sale.status, "completed");
}

#[tokio::test]
async fn zero_down_payment_creates_unpaid_incomplete_sale() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await;

    let mut input = checkout_input(&fx, &uuid::Uuid::now_v7().to_string(), 1, 0);
    input.is_down_payment = true;
    input.payments = vec![];
    let receipt = sale_service::checkout(&pool, input)
        .await
        .expect("checkout");

    assert_eq!(receipt.sale.status, "incomplete");
    assert!(receipt.payments.is_empty());
    assert_eq!(receipt.change_due_cents, 0);
}

#[tokio::test]
async fn down_payment_rejects_amount_exceeding_total() {
    let (pool, _dir) = test_db().await;
    let fx = seed(&pool, 1000, 0).await;

    let mut input = checkout_input(&fx, &uuid::Uuid::now_v7().to_string(), 1, 1500);
    input.is_down_payment = true;
    let err = sale_service::checkout(&pool, input)
        .await
        .expect_err("should reject down payment over total");

    assert!(matches!(err, CheckoutError::DownPaymentExceedsTotal { .. }));
}
