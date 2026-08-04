//! Dev-only fake data generator: populates categories, products, variants,
//! prices, and opening stock so the app has something to ring up in cart /
//! checkout without manual data entry.
//!
//! Usage: cargo run --bin seed [path/to/pos.db]
//! Defaults to the same app-data location Tauri itself opens in dev
//! (~/Library/Application Support/app.pos.desktop/pos.db on macOS).

use pos_lib::db::{
    self,
    repositories::{categories, inventory as inventory_repo, products, stores, tax_rates},
};
use pos_lib::security::db_key;
use pos_lib::services::{inventory_service, sale_service};
use std::path::PathBuf;

struct SeedProduct {
    category: &'static str,
    name: &'static str,
    sku: &'static str,
    barcode: &'static str,
    price_cents: i64,
    stock_qty: i32,
}

const CATEGORIES: &[&str] = &["Beverages", "Snacks", "Bakery", "Dairy", "Household"];

const SEED_PRODUCTS: &[SeedProduct] = &[
    SeedProduct {
        category: "Beverages",
        name: "Sparkling Water 500ml",
        sku: "BEV-001",
        barcode: "0100000000011",
        price_cents: 199,
        stock_qty: 120,
    },
    SeedProduct {
        category: "Beverages",
        name: "Cola 355ml Can",
        sku: "BEV-002",
        barcode: "0100000000028",
        price_cents: 149,
        stock_qty: 200,
    },
    SeedProduct {
        category: "Beverages",
        name: "Orange Juice 1L",
        sku: "BEV-003",
        barcode: "0100000000035",
        price_cents: 399,
        stock_qty: 60,
    },
    SeedProduct {
        category: "Beverages",
        name: "Cold Brew Coffee 300ml",
        sku: "BEV-004",
        barcode: "0100000000042",
        price_cents: 349,
        stock_qty: 45,
    },
    SeedProduct {
        category: "Snacks",
        name: "Potato Chips 150g",
        sku: "SNK-001",
        barcode: "0200000000015",
        price_cents: 299,
        stock_qty: 80,
    },
    SeedProduct {
        category: "Snacks",
        name: "Chocolate Bar 45g",
        sku: "SNK-002",
        barcode: "0200000000022",
        price_cents: 179,
        stock_qty: 150,
    },
    SeedProduct {
        category: "Snacks",
        name: "Mixed Nuts 200g",
        sku: "SNK-003",
        barcode: "0200000000039",
        price_cents: 549,
        stock_qty: 40,
    },
    SeedProduct {
        category: "Snacks",
        name: "Pretzels 250g",
        sku: "SNK-004",
        barcode: "0200000000046",
        price_cents: 249,
        stock_qty: 70,
    },
    SeedProduct {
        category: "Bakery",
        name: "Sourdough Loaf",
        sku: "BAK-001",
        barcode: "0300000000019",
        price_cents: 549,
        stock_qty: 25,
    },
    SeedProduct {
        category: "Bakery",
        name: "Croissant",
        sku: "BAK-002",
        barcode: "0300000000026",
        price_cents: 299,
        stock_qty: 50,
    },
    SeedProduct {
        category: "Bakery",
        name: "Blueberry Muffin",
        sku: "BAK-003",
        barcode: "0300000000033",
        price_cents: 329,
        stock_qty: 36,
    },
    SeedProduct {
        category: "Dairy",
        name: "Whole Milk 1L",
        sku: "DAI-001",
        barcode: "0400000000013",
        price_cents: 329,
        stock_qty: 90,
    },
    SeedProduct {
        category: "Dairy",
        name: "Greek Yogurt 500g",
        sku: "DAI-002",
        barcode: "0400000000020",
        price_cents: 449,
        stock_qty: 55,
    },
    SeedProduct {
        category: "Dairy",
        name: "Cheddar Cheese 200g",
        sku: "DAI-003",
        barcode: "0400000000037",
        price_cents: 599,
        stock_qty: 30,
    },
    SeedProduct {
        category: "Household",
        name: "Paper Towels 2pk",
        sku: "HOU-001",
        barcode: "0500000000017",
        price_cents: 499,
        stock_qty: 65,
    },
    SeedProduct {
        category: "Household",
        name: "Dish Soap 750ml",
        sku: "HOU-002",
        barcode: "0500000000024",
        price_cents: 379,
        stock_qty: 48,
    },
    SeedProduct {
        category: "Household",
        name: "Trash Bags 30ct",
        sku: "HOU-003",
        barcode: "0500000000031",
        price_cents: 699,
        stock_qty: 20,
    },
];

fn default_db_path() -> PathBuf {
    let home = std::env::var("HOME").expect("HOME not set");
    PathBuf::from(home).join("Library/Application Support/app.pos.desktop/pos.db")
}

#[tokio::main]
async fn main() {
    let db_path = std::env::args()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(default_db_path);

    let data_dir = db_path
        .parent()
        .expect("db path has no parent dir")
        .to_path_buf();
    std::fs::create_dir_all(&data_dir).expect("failed to create app data dir");

    let key = db_key::get_or_create_db_key(&data_dir).expect("failed to obtain db key");
    let pool = db::connect(&db_path, &key)
        .await
        .expect("failed to open database");

    println!("Seeding {}", db_path.display());

    let store = stores::get_or_create_default(&pool).await.expect("store");
    let (_terminal_id, cashier) = sale_service::default_actor(&pool, &store.id)
        .await
        .expect("default actor");

    let tax_rate = tax_rates::create(&pool, &store.id, "Standard", 825)
        .await
        .expect("tax rate");

    let mut category_ids = std::collections::HashMap::new();
    for name in CATEGORIES {
        let category = categories::create(&pool, &store.id, name, None)
            .await
            .expect("category");
        category_ids.insert(*name, category.id);
    }

    for seed in SEED_PRODUCTS {
        let category_id = category_ids.get(seed.category).expect("known category");

        let product = products::create_product(
            &pool,
            products::NewProduct {
                store_id: &store.id,
                category_id: Some(category_id),
                name: seed.name,
                description: None,
                tax_rate_id: Some(&tax_rate.id),
            },
        )
        .await
        .expect("product");

        let variant = products::create_variant(&pool, &product.id, seed.sku, seed.name)
            .await
            .expect("variant");

        products::add_barcode(&pool, &variant.id, seed.barcode)
            .await
            .expect("barcode");

        products::set_price(&pool, &variant.id, &store.id, seed.price_cents, 0)
            .await
            .expect("price");

        inventory_service::receive(&pool, &store.id, &variant.id, seed.stock_qty, &cashier.id)
            .await
            .expect("receive stock");

        let qty = inventory_repo::get_stock_level(&pool, &store.id, &variant.id)
            .await
            .expect("stock level");
        println!(
            "  {} ({})  ${:.2}  qty={}",
            seed.name,
            seed.sku,
            seed.price_cents as f64 / 100.0,
            qty
        );
    }

    println!(
        "Done: {} categories, {} products seeded for store {}",
        CATEGORIES.len(),
        SEED_PRODUCTS.len(),
        store.id
    );
}
