//! One-off backfill: assigns a unique EAN-13 barcode to every product
//! variant that doesn't have one yet, so the barcode print button works
//! for products created before barcodes were required.
//!
//! Usage: cargo run --bin backfill_barcodes [path/to/pos.db]
//! Defaults to the same app-data location Tauri itself opens in dev
//! (~/Library/Application Support/app.pos.desktop/pos.db on macOS).

use pos_lib::db::{self, repositories::products};
use pos_lib::security::db_key;
use std::collections::HashSet;
use std::path::PathBuf;

/// Mirrors `ean13CheckDigit` in src/lib/ean13.ts.
fn ean13_check_digit(first12: &str) -> u32 {
    let sum: u32 = first12
        .chars()
        .enumerate()
        .map(|(i, c)| {
            let d = c.to_digit(10).expect("first12 must be all digits");
            if i % 2 == 0 {
                d
            } else {
                d * 3
            }
        })
        .sum();
    (10 - (sum % 10)) % 10
}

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

    let key = db_key::get_or_create_db_key(&data_dir).expect("failed to obtain db key");
    let pool = db::connect(&db_path, &key)
        .await
        .expect("failed to open database");

    println!("Backfilling barcodes in {}", db_path.display());

    // GS1's 200-299 prefix range is reserved for internal/in-store use, so
    // generated codes can't collide with real manufacturer barcodes.
    let mut used_codes: HashSet<String> = sqlx::query_scalar("SELECT code FROM barcodes")
        .fetch_all(&pool)
        .await
        .expect("load existing barcodes")
        .into_iter()
        .collect();

    let missing = sqlx::query_as::<_, (String, String, String)>(
        "SELECT v.id, v.sku, p.name
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         LEFT JOIN barcodes b ON b.variant_id = v.id AND b.deleted = 0
         WHERE v.deleted = 0 AND p.deleted = 0 AND b.id IS NULL",
    )
    .fetch_all(&pool)
    .await
    .expect("load variants missing a barcode");

    let mut seq: u64 = 1;
    let mut count = 0;

    for (variant_id, sku, name) in missing {
        let code = loop {
            let first12 = format!("20{seq:010}");
            seq += 1;
            let check_digit = ean13_check_digit(&first12);
            let candidate = format!("{first12}{check_digit}");
            if !used_codes.contains(&candidate) {
                break candidate;
            }
        };
        used_codes.insert(code.clone());

        products::add_barcode(&pool, &variant_id, &code)
            .await
            .expect("insert barcode");

        println!("  {name} ({sku}) -> {code}");
        count += 1;
    }

    println!("Done: assigned barcodes to {count} variant(s).");
}
