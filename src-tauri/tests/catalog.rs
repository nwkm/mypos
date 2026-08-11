use pos_lib::db::repositories::{categories, products, tax_rates};
use pos_lib::db::{self, DbPool};
use pos_lib::services::inventory_service;
use pos_lib::services::sale_service;

async fn test_db() -> (DbPool, tempfile::TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("test.db");
    let pool = db::connect(&path, "test-key").await.expect("connect");
    (pool, dir)
}

async fn seed_store(pool: &DbPool) -> String {
    let id = uuid::Uuid::now_v7().to_string();
    sqlx::query("INSERT INTO stores (id, name, updated_at) VALUES (?, 'Test Store', 0)")
        .bind(&id)
        .execute(pool)
        .await
        .expect("insert store");
    id
}

#[tokio::test]
async fn creates_category_and_lists_it() {
    let (pool, _dir) = test_db().await;
    let store_id = seed_store(&pool).await;

    categories::create(
        &pool,
        categories::NewCategory {
            store_id: &store_id,
            name: "Beverages",
            parent_id: None,
            icon: None,
            description: None,
        },
    )
    .await
    .expect("create category");

    let all = categories::list(&pool, &store_id).await.expect("list");
    assert_eq!(all.len(), 1);
    assert_eq!(all[0].name, "Beverages");
}

#[tokio::test]
async fn creates_product_variant_price_and_finds_by_barcode() {
    let (pool, _dir) = test_db().await;
    let store_id = seed_store(&pool).await;

    let tax_rate = tax_rates::create(&pool, &store_id, "Standard", 825)
        .await
        .expect("create tax rate");

    let product = products::create_product(
        &pool,
        products::NewProduct {
            store_id: &store_id,
            category_id: None,
            name: "Whole Milk 1L",
            description: None,
            tax_rate_id: Some(&tax_rate.id),
            supplier_id: None,
            image_path: None,
        },
    )
    .await
    .expect("create product");

    let variant = products::create_variant(
        &pool,
        &product.id,
        products::NewVariant {
            sku: "MILK-1L",
            name: "1L",
            cost_cents: 0,
            low_stock_threshold: 0,
        },
    )
    .await
    .expect("create variant");

    products::add_barcode(&pool, &variant.id, "0123456789012")
        .await
        .expect("add barcode");

    products::set_price(&pool, &variant.id, &store_id, 249, 0)
        .await
        .expect("set price");

    let price = products::get_current_price(&pool, &variant.id, &store_id)
        .await
        .expect("get price")
        .expect("price present");
    assert_eq!(price.price_cents, 249);

    let found = products::find_by_barcode(&pool, &store_id, "0123456789012")
        .await
        .expect("find by barcode")
        .expect("variant found");
    assert_eq!(found.variant_id, variant.id);
    assert_eq!(found.price_cents, Some(249));
}

#[tokio::test]
async fn searches_catalog_via_fts5_prefix_match() {
    let (pool, _dir) = test_db().await;
    let store_id = seed_store(&pool).await;

    let product = products::create_product(
        &pool,
        products::NewProduct {
            store_id: &store_id,
            category_id: None,
            name: "Whole Milk 1L",
            description: None,
            tax_rate_id: None,
            supplier_id: None,
            image_path: None,
        },
    )
    .await
    .expect("create product");

    products::create_variant(
        &pool,
        &product.id,
        products::NewVariant {
            sku: "MILK-1L",
            name: "1L",
            cost_cents: 0,
            low_stock_threshold: 0,
        },
    )
    .await
    .expect("create variant");

    let results = products::search(&pool, &store_id, "mil", 10)
        .await
        .expect("search");
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].product_name, "Whole Milk 1L");

    let no_match = products::search(&pool, &store_id, "xyz", 10)
        .await
        .expect("search");
    assert!(no_match.is_empty());
}

#[tokio::test]
async fn search_is_scoped_to_store() {
    let (pool, _dir) = test_db().await;
    let store_a = seed_store(&pool).await;
    let store_b = seed_store(&pool).await;

    let product = products::create_product(
        &pool,
        products::NewProduct {
            store_id: &store_a,
            category_id: None,
            name: "Widget",
            description: None,
            tax_rate_id: None,
            supplier_id: None,
            image_path: None,
        },
    )
    .await
    .expect("create product");

    products::create_variant(
        &pool,
        &product.id,
        products::NewVariant {
            sku: "WID-1",
            name: "Widget",
            cost_cents: 0,
            low_stock_threshold: 0,
        },
    )
    .await
    .expect("create variant");

    let results_b = products::search(&pool, &store_b, "widget", 10)
        .await
        .expect("search");
    assert!(results_b.is_empty());
}

#[tokio::test]
async fn browse_filters_by_category_and_reports_stock() {
    let (pool, _dir) = test_db().await;
    let store_id = seed_store(&pool).await;
    let (_, cashier) = sale_service::default_actor(&pool, &store_id)
        .await
        .expect("actor");

    let drinks = categories::create(
        &pool,
        categories::NewCategory {
            store_id: &store_id,
            name: "Drinks",
            parent_id: None,
            icon: None,
            description: None,
        },
    )
    .await
    .expect("create category");
    let snacks = categories::create(
        &pool,
        categories::NewCategory {
            store_id: &store_id,
            name: "Snacks",
            parent_id: None,
            icon: None,
            description: None,
        },
    )
    .await
    .expect("create category");

    let milk = products::create_product(
        &pool,
        products::NewProduct {
            store_id: &store_id,
            category_id: Some(&drinks.id),
            name: "Whole Milk 1L",
            description: None,
            tax_rate_id: None,
            supplier_id: None,
            image_path: None,
        },
    )
    .await
    .expect("create product");
    let milk_variant = products::create_variant(
        &pool,
        &milk.id,
        products::NewVariant {
            sku: "MILK-1L",
            name: "1L",
            cost_cents: 0,
            low_stock_threshold: 0,
        },
    )
    .await
    .expect("create variant");
    products::set_price(&pool, &milk_variant.id, &store_id, 249, 0)
        .await
        .expect("set price");
    inventory_service::receive(&pool, &store_id, &milk_variant.id, 12, &cashier.id)
        .await
        .expect("receive");

    let chips = products::create_product(
        &pool,
        products::NewProduct {
            store_id: &store_id,
            category_id: Some(&snacks.id),
            name: "Potato Chips",
            description: None,
            tax_rate_id: None,
            supplier_id: None,
            image_path: None,
        },
    )
    .await
    .expect("create product");
    products::create_variant(
        &pool,
        &chips.id,
        products::NewVariant {
            sku: "CHIP-1",
            name: "Chips",
            cost_cents: 0,
            low_stock_threshold: 0,
        },
    )
    .await
    .expect("create variant");

    // Filtering by category returns only that category's products.
    let drinks_only = products::browse(&pool, &store_id, Some(&drinks.id), 25, 0)
        .await
        .expect("browse drinks");
    assert_eq!(drinks_only.len(), 1);
    assert_eq!(drinks_only[0].product_name, "Whole Milk 1L");
    assert_eq!(drinks_only[0].category_name.as_deref(), Some("Drinks"));
    assert_eq!(drinks_only[0].qty_on_hand, 12);
    assert_eq!(drinks_only[0].price_cents, Some(249));

    // No category filter returns everything for the store.
    let all = products::browse(&pool, &store_id, None, 25, 0)
        .await
        .expect("browse all");
    assert_eq!(all.len(), 2);

    // A variant with no stock_levels row and no price reports the defaults.
    let chips_only = products::browse(&pool, &store_id, Some(&snacks.id), 25, 0)
        .await
        .expect("browse snacks");
    assert_eq!(chips_only.len(), 1);
    assert_eq!(chips_only[0].qty_on_hand, 0);
    assert_eq!(chips_only[0].price_cents, None);
}
