//! Dev-only fake data generator: populates categories, products, variants,
//! prices, opening stock, suppliers, customers, purchase orders, and a
//! history of sales so the back-office pages (Orders, Reports, Analytics,
//! Suppliers, Purchases, Customers) have something to show without manual
//! data entry.
//!
//! Usage: cargo run --bin seed [path/to/pos.db]
//! Defaults to the same app-data location Tauri itself opens in dev
//! (~/Library/Application Support/app.pos.desktop/pos.db on macOS).

use pos_lib::db::{
    self,
    repositories::{
        categories, customers, inventory as inventory_repo, products, roles, stores, suppliers,
        tax_rates, users,
    },
};
use pos_lib::security::db_key;
use pos_lib::services::{
    purchase_service::{self, CreatePurchaseOrderInput, NewPurchaseOrderLine},
    sale_service::{self, CartLine, CheckoutInput, PaymentInput},
};
use std::path::PathBuf;

struct SeedProduct {
    category: &'static str,
    name: &'static str,
    sku: &'static str,
    barcode: &'static str,
    price_cents: i64,
    cost_cents: i64,
    low_stock_threshold: i64,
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
        cost_cents: 90,
        low_stock_threshold: 20,
        stock_qty: 120,
    },
    SeedProduct {
        category: "Beverages",
        name: "Cola 355ml Can",
        sku: "BEV-002",
        barcode: "0100000000028",
        price_cents: 149,
        cost_cents: 70,
        low_stock_threshold: 30,
        stock_qty: 200,
    },
    SeedProduct {
        category: "Beverages",
        name: "Orange Juice 1L",
        sku: "BEV-003",
        barcode: "0100000000035",
        price_cents: 399,
        cost_cents: 210,
        low_stock_threshold: 15,
        stock_qty: 60,
    },
    SeedProduct {
        category: "Beverages",
        name: "Cold Brew Coffee 300ml",
        sku: "BEV-004",
        barcode: "0100000000042",
        price_cents: 349,
        cost_cents: 180,
        low_stock_threshold: 12,
        stock_qty: 45,
    },
    SeedProduct {
        category: "Snacks",
        name: "Potato Chips 150g",
        sku: "SNK-001",
        barcode: "0200000000015",
        price_cents: 299,
        cost_cents: 140,
        low_stock_threshold: 20,
        stock_qty: 80,
    },
    SeedProduct {
        category: "Snacks",
        name: "Chocolate Bar 45g",
        sku: "SNK-002",
        barcode: "0200000000022",
        price_cents: 179,
        cost_cents: 80,
        low_stock_threshold: 30,
        stock_qty: 150,
    },
    SeedProduct {
        category: "Snacks",
        name: "Mixed Nuts 200g",
        sku: "SNK-003",
        barcode: "0200000000039",
        price_cents: 549,
        cost_cents: 300,
        low_stock_threshold: 10,
        stock_qty: 40,
    },
    SeedProduct {
        category: "Snacks",
        name: "Pretzels 250g",
        sku: "SNK-004",
        barcode: "0200000000046",
        price_cents: 249,
        cost_cents: 110,
        low_stock_threshold: 15,
        stock_qty: 70,
    },
    SeedProduct {
        category: "Bakery",
        name: "Sourdough Loaf",
        sku: "BAK-001",
        barcode: "0300000000019",
        price_cents: 549,
        cost_cents: 250,
        low_stock_threshold: 8,
        stock_qty: 25,
    },
    SeedProduct {
        category: "Bakery",
        name: "Croissant",
        sku: "BAK-002",
        barcode: "0300000000026",
        price_cents: 299,
        cost_cents: 130,
        low_stock_threshold: 15,
        stock_qty: 50,
    },
    SeedProduct {
        category: "Bakery",
        name: "Blueberry Muffin",
        sku: "BAK-003",
        barcode: "0300000000033",
        price_cents: 329,
        cost_cents: 150,
        low_stock_threshold: 10,
        stock_qty: 36,
    },
    SeedProduct {
        category: "Dairy",
        name: "Whole Milk 1L",
        sku: "DAI-001",
        barcode: "0400000000013",
        price_cents: 329,
        cost_cents: 190,
        low_stock_threshold: 20,
        stock_qty: 90,
    },
    SeedProduct {
        category: "Dairy",
        name: "Greek Yogurt 500g",
        sku: "DAI-002",
        barcode: "0400000000020",
        price_cents: 449,
        cost_cents: 250,
        low_stock_threshold: 12,
        stock_qty: 55,
    },
    SeedProduct {
        category: "Dairy",
        name: "Cheddar Cheese 200g",
        sku: "DAI-003",
        barcode: "0400000000037",
        price_cents: 599,
        cost_cents: 340,
        low_stock_threshold: 8,
        stock_qty: 30,
    },
    SeedProduct {
        category: "Household",
        name: "Paper Towels 2pk",
        sku: "HOU-001",
        barcode: "0500000000017",
        price_cents: 499,
        cost_cents: 260,
        low_stock_threshold: 12,
        stock_qty: 65,
    },
    SeedProduct {
        category: "Household",
        name: "Dish Soap 750ml",
        sku: "HOU-002",
        barcode: "0500000000024",
        price_cents: 379,
        cost_cents: 190,
        low_stock_threshold: 10,
        stock_qty: 48,
    },
    SeedProduct {
        category: "Household",
        name: "Trash Bags 30ct",
        sku: "HOU-003",
        barcode: "0500000000031",
        price_cents: 699,
        cost_cents: 380,
        low_stock_threshold: 6,
        stock_qty: 20,
    },
];

struct SeedSupplier {
    name: &'static str,
    contact_name: &'static str,
    phone: &'static str,
    email: &'static str,
}

const SEED_SUPPLIERS: &[SeedSupplier] = &[
    SeedSupplier {
        name: "Global Traders",
        contact_name: "Priya Nair",
        phone: "012 345 678",
        email: "sales@globaltraders.example",
    },
    SeedSupplier {
        name: "Metro Wholesale",
        contact_name: "Jordan Lee",
        phone: "092 456 7891",
        email: "orders@metrowholesale.example",
    },
    SeedSupplier {
        name: "Prime Distributors",
        contact_name: "Alex Chen",
        phone: "017 567 890",
        email: "hello@primedist.example",
    },
];

const SEED_CUSTOMERS: &[(&str, &str, &str)] = &[
    ("Ava Sharma", "010 234 567", "ava@example.com"),
    ("Liam Singh", "011 345 678", "liam@example.com"),
    ("Maya Patel", "012 456 789", "maya@example.com"),
    ("Noah Iyer", "015 567 8901", "noah@example.com"),
    ("Zara Gupta", "016 678 901", "zara@example.com"),
    ("Kabir Das", "070 789 012", "kabir@example.com"),
    ("Diya Joshi", "085 890 1234", "diya@example.com"),
    ("Arjun Mehta", "089 901 234", "arjun@example.com"),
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

    roles::seed_defaults(&pool).await.expect("seed roles");

    let store = stores::get_or_create_default(&pool).await.expect("store");

    // Must run before `default_actor` below: `ensure_default_admin` only
    // bootstraps the Admin account when the store has zero users, and
    // `default_actor` creates a placeholder "Cashier" user if none exists —
    // if that ran first, the cashier would permanently block the admin
    // account from ever being seeded, and the login screen would only ever
    // offer "Cashier".
    users::ensure_default_admin(&pool, &store.id)
        .await
        .expect("ensure default admin");
    let (terminal_id, cashier) = sale_service::default_actor(&pool, &store.id)
        .await
        .expect("default actor");

    let tax_rate = tax_rates::create(&pool, &store.id, "Standard", 825)
        .await
        .expect("tax rate");

    let mut category_ids = std::collections::HashMap::new();
    for name in CATEGORIES {
        let category = categories::create(
            &pool,
            categories::NewCategory {
                store_id: &store.id,
                name,
                parent_id: None,
                icon: None,
                description: None,
            },
        )
        .await
        .expect("category");
        category_ids.insert(*name, category.id);
    }

    let mut supplier_ids = Vec::new();
    for s in SEED_SUPPLIERS {
        let supplier = suppliers::create(
            &pool,
            suppliers::NewSupplier {
                store_id: &store.id,
                name: s.name,
                contact_name: Some(s.contact_name),
                phone: Some(s.phone),
                email: Some(s.email),
                address: None,
            },
        )
        .await
        .expect("supplier");
        supplier_ids.push(supplier.id);
    }

    let mut customer_ids = Vec::new();
    for (name, phone, email) in SEED_CUSTOMERS {
        let customer = customers::create(
            &pool,
            customers::NewCustomer {
                store_id: &store.id,
                name,
                phone: Some(phone),
                email: Some(email),
                notes: None,
            },
        )
        .await
        .expect("customer");
        customer_ids.push(customer.id);
    }

    let mut variant_ids = Vec::new();
    for (i, seed) in SEED_PRODUCTS.iter().enumerate() {
        let category_id = category_ids.get(seed.category).expect("known category");
        let supplier_id = &supplier_ids[i % supplier_ids.len()];

        let product = products::create_product(
            &pool,
            products::NewProduct {
                store_id: &store.id,
                category_id: Some(category_id),
                name: seed.name,
                description: None,
                tax_rate_id: Some(&tax_rate.id),
                supplier_id: Some(supplier_id),
                image_path: None,
            },
        )
        .await
        .expect("product");

        let variant = products::create_variant(
            &pool,
            &product.id,
            products::NewVariant {
                sku: seed.sku,
                name: seed.name,
                cost_cents: seed.cost_cents,
                low_stock_threshold: seed.low_stock_threshold,
            },
        )
        .await
        .expect("variant");

        products::add_barcode(&pool, &variant.id, seed.barcode)
            .await
            .expect("barcode");

        products::set_price(&pool, &variant.id, &store.id, seed.price_cents, 0)
            .await
            .expect("price");

        pos_lib::services::inventory_service::receive(
            &pool,
            &store.id,
            &variant.id,
            seed.stock_qty,
            &cashier.id,
        )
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

        variant_ids.push((variant.id, seed.price_cents, seed.cost_cents));
    }

    // A draft PO (not yet received) and a received one, so Purchases shows
    // both states.
    purchase_service::create_purchase_order(
        &pool,
        CreatePurchaseOrderInput {
            store_id: store.id.clone(),
            supplier_id: supplier_ids[0].clone(),
            reference: "PO-1001".to_string(),
            lines: vec![
                NewPurchaseOrderLine {
                    variant_id: variant_ids[0].0.clone(),
                    qty: 50,
                    unit_cost_cents: variant_ids[0].2,
                },
                NewPurchaseOrderLine {
                    variant_id: variant_ids[1].0.clone(),
                    qty: 100,
                    unit_cost_cents: variant_ids[1].2,
                },
            ],
            created_by: Some(cashier.id.clone()),
        },
    )
    .await
    .expect("draft purchase order");

    let received_po = purchase_service::create_purchase_order(
        &pool,
        CreatePurchaseOrderInput {
            store_id: store.id.clone(),
            supplier_id: supplier_ids[1].clone(),
            reference: "PO-1002".to_string(),
            lines: vec![NewPurchaseOrderLine {
                variant_id: variant_ids[2].0.clone(),
                qty: 30,
                unit_cost_cents: variant_ids[2].2,
            }],
            created_by: Some(cashier.id.clone()),
        },
    )
    .await
    .expect("received purchase order");
    purchase_service::receive_purchase_order(&pool, &received_po.id, &cashier.id)
        .await
        .expect("receive purchase order");

    // A run of completed sales across the trailing weeks so Orders, Reports,
    // and Analytics all have non-empty data. Some attributed to a customer,
    // some walk-in.
    for i in 0..24 {
        let (variant_id, price_cents, _cost) = &variant_ids[i % variant_ids.len()];
        let qty = 1 + (i % 3) as i32;
        let customer_id = if i % 3 == 0 {
            None
        } else {
            Some(customer_ids[i % customer_ids.len()].clone())
        };

        // Mirrors domain::pricing's half-up rounding exactly, so a
        // card_manual tender (which must match the total precisely, since
        // change can only be made from cash) doesn't get rejected.
        let net = price_cents * qty as i64;
        let numerator = net * 825;
        let (quotient, remainder) = (numerator / 10_000, numerator % 10_000);
        let tax = if remainder * 2 >= 10_000 {
            quotient + 1
        } else {
            quotient
        };
        let total = net + tax;

        let result = sale_service::checkout(
            &pool,
            CheckoutInput {
                sale_id: uuid::Uuid::now_v7().to_string(),
                store_id: store.id.clone(),
                terminal_id: terminal_id.clone(),
                shift_id: None,
                cashier_id: cashier.id.clone(),
                customer_id,
                lines: vec![CartLine {
                    variant_id: variant_id.clone(),
                    qty,
                    unit_price_cents: *price_cents,
                    discount: None,
                }],
                payments: vec![PaymentInput {
                    method: if i % 2 == 0 { "cash" } else { "card_manual" }.to_string(),
                    amount_cents: total,
                }],
                is_down_payment: false,
            },
        )
        .await;

        if let Err(e) = result {
            eprintln!("  skipped seed sale {i}: {e}");
        }
    }

    println!(
        "Done: {} categories, {} suppliers, {} customers, {} products seeded for store {}",
        CATEGORIES.len(),
        SEED_SUPPLIERS.len(),
        SEED_CUSTOMERS.len(),
        SEED_PRODUCTS.len(),
        store.id
    );
}
