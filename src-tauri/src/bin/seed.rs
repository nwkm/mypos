//! Dev-only fake data generator: wipes the target database and repopulates
//! it with categories, products, variants, prices, opening stock,
//! suppliers, customers, purchase orders, and a history of sales for a
//! motorbike & bike parts shop, so the back-office pages (Orders, Reports,
//! Analytics, Suppliers, Purchases, Customers) have something to show
//! without manual data entry.
//!
//! Usage: cargo run --bin seed [path/to/pos.db]
//! Defaults to the same app-data location Tauri itself opens in dev
//! (~/Library/Application Support/app.pos.desktop/pos.db on macOS).
//!
//! This DELETES the target database file (and its `-wal`/`-shm` sidecars)
//! before seeding — there is no merge with existing data.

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
    /// First 12 digits of the barcode; the EAN-13 check digit is computed
    /// and appended at seed time.
    barcode12: &'static str,
    price_cents: i64,
    cost_cents: i64,
    low_stock_threshold: i64,
    stock_qty: i32,
}

const CATEGORIES: &[&str] = &[
    "Engine Parts",
    "Brakes",
    "Tires & Wheels",
    "Chains & Sprockets",
    "Electrical & Lighting",
    "Body & Fairings",
    "Oils & Fluids",
    "Accessories",
];

const SEED_PRODUCTS: &[SeedProduct] = &[
    // Engine Parts
    SeedProduct { category: "Engine Parts", name: "Piston Kit 150cc", sku: "ENG-001", barcode12: "010000000001", price_cents: 3499, cost_cents: 2100, low_stock_threshold: 5, stock_qty: 18 },
    SeedProduct { category: "Engine Parts", name: "Cylinder Gasket Set", sku: "ENG-002", barcode12: "010000000002", price_cents: 899, cost_cents: 450, low_stock_threshold: 10, stock_qty: 40 },
    SeedProduct { category: "Engine Parts", name: "Spark Plug NGK CR8E", sku: "ENG-003", barcode12: "010000000003", price_cents: 499, cost_cents: 220, low_stock_threshold: 20, stock_qty: 85 },
    SeedProduct { category: "Engine Parts", name: "Air Filter Element", sku: "ENG-004", barcode12: "010000000004", price_cents: 799, cost_cents: 380, low_stock_threshold: 12, stock_qty: 50 },
    SeedProduct { category: "Engine Parts", name: "Carburetor Assembly", sku: "ENG-005", barcode12: "010000000005", price_cents: 5999, cost_cents: 3600, low_stock_threshold: 4, stock_qty: 10 },
    SeedProduct { category: "Engine Parts", name: "Clutch Plate Set", sku: "ENG-006", barcode12: "010000000006", price_cents: 2499, cost_cents: 1400, low_stock_threshold: 6, stock_qty: 22 },
    // Brakes
    SeedProduct { category: "Brakes", name: "Front Brake Pad Set", sku: "BRK-001", barcode12: "020000000001", price_cents: 1299, cost_cents: 650, low_stock_threshold: 10, stock_qty: 45 },
    SeedProduct { category: "Brakes", name: "Rear Brake Pad Set", sku: "BRK-002", barcode12: "020000000002", price_cents: 1199, cost_cents: 600, low_stock_threshold: 10, stock_qty: 40 },
    SeedProduct { category: "Brakes", name: "Brake Disc Rotor 220mm", sku: "BRK-003", barcode12: "020000000003", price_cents: 2999, cost_cents: 1800, low_stock_threshold: 5, stock_qty: 16 },
    SeedProduct { category: "Brakes", name: "Brake Lever Assembly", sku: "BRK-004", barcode12: "020000000004", price_cents: 1599, cost_cents: 850, low_stock_threshold: 8, stock_qty: 28 },
    SeedProduct { category: "Brakes", name: "Brake Fluid DOT4 500ml", sku: "BRK-005", barcode12: "020000000005", price_cents: 599, cost_cents: 290, low_stock_threshold: 15, stock_qty: 60 },
    SeedProduct { category: "Brakes", name: "Brake Cable", sku: "BRK-006", barcode12: "020000000006", price_cents: 699, cost_cents: 340, low_stock_threshold: 12, stock_qty: 38 },
    // Tires & Wheels
    SeedProduct { category: "Tires & Wheels", name: "Tire 80/90-17 Tube Type", sku: "TIR-001", barcode12: "030000000001", price_cents: 3299, cost_cents: 2000, low_stock_threshold: 6, stock_qty: 24 },
    SeedProduct { category: "Tires & Wheels", name: "Tire 90/90-17 Tube Type", sku: "TIR-002", barcode12: "030000000002", price_cents: 3499, cost_cents: 2150, low_stock_threshold: 6, stock_qty: 20 },
    SeedProduct { category: "Tires & Wheels", name: "Inner Tube 17in", sku: "TIR-003", barcode12: "030000000003", price_cents: 699, cost_cents: 320, low_stock_threshold: 15, stock_qty: 55 },
    SeedProduct { category: "Tires & Wheels", name: "Alloy Wheel Rim 17in", sku: "TIR-004", barcode12: "030000000004", price_cents: 8999, cost_cents: 5800, low_stock_threshold: 3, stock_qty: 8 },
    SeedProduct { category: "Tires & Wheels", name: "Wheel Bearing Set", sku: "TIR-005", barcode12: "030000000005", price_cents: 1199, cost_cents: 600, low_stock_threshold: 10, stock_qty: 32 },
    SeedProduct { category: "Tires & Wheels", name: "Valve Stem Set", sku: "TIR-006", barcode12: "030000000006", price_cents: 299, cost_cents: 120, low_stock_threshold: 20, stock_qty: 90 },
    // Chains & Sprockets
    SeedProduct { category: "Chains & Sprockets", name: "Drive Chain 428H 120L", sku: "CHN-001", barcode12: "040000000001", price_cents: 2199, cost_cents: 1300, low_stock_threshold: 8, stock_qty: 26 },
    SeedProduct { category: "Chains & Sprockets", name: "Front Sprocket 14T", sku: "CHN-002", barcode12: "040000000002", price_cents: 899, cost_cents: 450, low_stock_threshold: 10, stock_qty: 35 },
    SeedProduct { category: "Chains & Sprockets", name: "Rear Sprocket 42T", sku: "CHN-003", barcode12: "040000000003", price_cents: 1499, cost_cents: 800, low_stock_threshold: 8, stock_qty: 24 },
    SeedProduct { category: "Chains & Sprockets", name: "Chain Lube Spray 400ml", sku: "CHN-004", barcode12: "040000000004", price_cents: 649, cost_cents: 300, low_stock_threshold: 15, stock_qty: 48 },
    SeedProduct { category: "Chains & Sprockets", name: "Master Link Clip", sku: "CHN-005", barcode12: "040000000005", price_cents: 199, cost_cents: 80, low_stock_threshold: 25, stock_qty: 100 },
    SeedProduct { category: "Chains & Sprockets", name: "Chain Guard", sku: "CHN-006", barcode12: "040000000006", price_cents: 999, cost_cents: 520, low_stock_threshold: 8, stock_qty: 20 },
    // Electrical & Lighting
    SeedProduct { category: "Electrical & Lighting", name: "Headlight Bulb H4", sku: "ELC-001", barcode12: "050000000001", price_cents: 599, cost_cents: 280, low_stock_threshold: 15, stock_qty: 60 },
    SeedProduct { category: "Electrical & Lighting", name: "Tail Light Assembly", sku: "ELC-002", barcode12: "050000000002", price_cents: 1799, cost_cents: 950, low_stock_threshold: 6, stock_qty: 18 },
    SeedProduct { category: "Electrical & Lighting", name: "Turn Signal Indicator Set", sku: "ELC-003", barcode12: "050000000003", price_cents: 1299, cost_cents: 650, low_stock_threshold: 8, stock_qty: 24 },
    SeedProduct { category: "Electrical & Lighting", name: "12V Battery YTX7A", sku: "ELC-004", barcode12: "050000000004", price_cents: 3999, cost_cents: 2500, low_stock_threshold: 5, stock_qty: 14 },
    SeedProduct { category: "Electrical & Lighting", name: "CDI Ignition Module", sku: "ELC-005", barcode12: "050000000005", price_cents: 2999, cost_cents: 1800, low_stock_threshold: 5, stock_qty: 12 },
    SeedProduct { category: "Electrical & Lighting", name: "Horn 12V", sku: "ELC-006", barcode12: "050000000006", price_cents: 799, cost_cents: 380, low_stock_threshold: 10, stock_qty: 30 },
    // Body & Fairings
    SeedProduct { category: "Body & Fairings", name: "Side Mirror Pair", sku: "BOD-001", barcode12: "060000000001", price_cents: 1299, cost_cents: 650, low_stock_threshold: 10, stock_qty: 32 },
    SeedProduct { category: "Body & Fairings", name: "Fender Front", sku: "BOD-002", barcode12: "060000000002", price_cents: 1899, cost_cents: 1000, low_stock_threshold: 6, stock_qty: 16 },
    SeedProduct { category: "Body & Fairings", name: "Seat Cover", sku: "BOD-003", barcode12: "060000000003", price_cents: 999, cost_cents: 480, low_stock_threshold: 10, stock_qty: 28 },
    SeedProduct { category: "Body & Fairings", name: "Handlebar Grip Set", sku: "BOD-004", barcode12: "060000000004", price_cents: 699, cost_cents: 320, low_stock_threshold: 12, stock_qty: 42 },
    SeedProduct { category: "Body & Fairings", name: "Kick Stand", sku: "BOD-005", barcode12: "060000000005", price_cents: 1499, cost_cents: 800, low_stock_threshold: 8, stock_qty: 20 },
    SeedProduct { category: "Body & Fairings", name: "Fairing Panel Set", sku: "BOD-006", barcode12: "060000000006", price_cents: 6999, cost_cents: 4200, low_stock_threshold: 3, stock_qty: 6 },
    // Oils & Fluids
    SeedProduct { category: "Oils & Fluids", name: "Engine Oil 10W-40 1L", sku: "OIL-001", barcode12: "070000000001", price_cents: 899, cost_cents: 480, low_stock_threshold: 15, stock_qty: 70 },
    SeedProduct { category: "Oils & Fluids", name: "Engine Oil 20W-50 1L", sku: "OIL-002", barcode12: "070000000002", price_cents: 799, cost_cents: 420, low_stock_threshold: 15, stock_qty: 65 },
    SeedProduct { category: "Oils & Fluids", name: "Gear Oil 1L", sku: "OIL-003", barcode12: "070000000003", price_cents: 749, cost_cents: 380, low_stock_threshold: 12, stock_qty: 40 },
    SeedProduct { category: "Oils & Fluids", name: "Coolant 1L", sku: "OIL-004", barcode12: "070000000004", price_cents: 599, cost_cents: 300, low_stock_threshold: 12, stock_qty: 36 },
    SeedProduct { category: "Oils & Fluids", name: "Fork Oil 500ml", sku: "OIL-005", barcode12: "070000000005", price_cents: 699, cost_cents: 340, low_stock_threshold: 10, stock_qty: 28 },
    SeedProduct { category: "Oils & Fluids", name: "Chain Cleaner Spray", sku: "OIL-006", barcode12: "070000000006", price_cents: 549, cost_cents: 260, low_stock_threshold: 12, stock_qty: 34 },
    // Accessories
    SeedProduct { category: "Accessories", name: "Helmet Full Face", sku: "ACC-001", barcode12: "080000000001", price_cents: 4999, cost_cents: 2800, low_stock_threshold: 5, stock_qty: 20 },
    SeedProduct { category: "Accessories", name: "Riding Gloves", sku: "ACC-002", barcode12: "080000000002", price_cents: 1599, cost_cents: 800, low_stock_threshold: 10, stock_qty: 34 },
    SeedProduct { category: "Accessories", name: "Phone Mount Holder", sku: "ACC-003", barcode12: "080000000003", price_cents: 899, cost_cents: 420, low_stock_threshold: 12, stock_qty: 30 },
    SeedProduct { category: "Accessories", name: "Bike Cover Waterproof", sku: "ACC-004", barcode12: "080000000004", price_cents: 1999, cost_cents: 1100, low_stock_threshold: 8, stock_qty: 22 },
    SeedProduct { category: "Accessories", name: "USB Charger Socket", sku: "ACC-005", barcode12: "080000000005", price_cents: 799, cost_cents: 380, low_stock_threshold: 10, stock_qty: 26 },
    SeedProduct { category: "Accessories", name: "Tool Kit Set", sku: "ACC-006", barcode12: "080000000006", price_cents: 1899, cost_cents: 1000, low_stock_threshold: 6, stock_qty: 18 },
];

struct SeedSupplier {
    name: &'static str,
    contact_name: &'static str,
    phone: &'static str,
    email: &'static str,
}

const SEED_SUPPLIERS: &[SeedSupplier] = &[
    SeedSupplier {
        name: "Metro Moto Parts Wholesale",
        contact_name: "Sokha Reth",
        phone: "012 345 678",
        email: "sales@metromoto.example",
    },
    SeedSupplier {
        name: "RideTech Distributors",
        contact_name: "Jordan Lee",
        phone: "092 456 7891",
        email: "orders@ridetech.example",
    },
    SeedSupplier {
        name: "Prime Bike Supply Co.",
        contact_name: "Alex Chen",
        phone: "017 567 890",
        email: "hello@primebikesupply.example",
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

/// Standard EAN-13 check digit: odd positions (1-indexed, i.e. even 0-based
/// index) weight 1, even positions weight 3 — mirrors `ean13CheckDigit` in
/// `src/lib/ean13.ts` so seeded barcodes carry a correct checksum.
fn ean13_check_digit(first12: &str) -> u32 {
    let sum: u32 = first12
        .chars()
        .enumerate()
        .map(|(i, c)| {
            let d = c.to_digit(10).expect("barcode12 must be all digits");
            if i % 2 == 0 {
                d
            } else {
                d * 3
            }
        })
        .sum();
    (10 - (sum % 10)) % 10
}

fn ean13(first12: &str) -> String {
    format!("{first12}{}", ean13_check_digit(first12))
}

/// Deletes the database file and its WAL/SHM sidecars so seeding starts
/// from a clean schema instead of merging with whatever was there before.
fn wipe_existing_db(db_path: &PathBuf) {
    for suffix in ["", "-wal", "-shm"] {
        let path = PathBuf::from(format!("{}{suffix}", db_path.display()));
        if path.exists() {
            std::fs::remove_file(&path).expect("failed to remove existing db file");
        }
    }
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

    println!("Wiping {}", db_path.display());
    wipe_existing_db(&db_path);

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

        products::add_barcode(&pool, &variant.id, &ean13(seed.barcode12))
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
    for i in 0..30 {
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
