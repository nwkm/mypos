//! One-off fix: the seed data's EAN-13 barcodes were hand-written with an
//! incorrect check digit (the app itself only validates the 13-digit shape,
//! not the checksum, so this went unnoticed until a real scanner/validator
//! rejected them). This recomputes the correct check digit for every
//! existing barcode and updates it in place, preserving the first 12 digits
//! so codes stay stable and human-recognizable.
//!
//! Usage: cargo run --bin fix_barcode_checksums [path/to/pos.db]
//! Defaults to the same app-data location Tauri itself opens in dev
//! (~/Library/Application Support/app.pos.desktop/pos.db on macOS).

use pos_lib::db;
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

    println!("Fixing barcode checksums in {}", db_path.display());

    let rows = sqlx::query_as::<_, (String, String)>(
        "SELECT id, code FROM barcodes WHERE deleted = 0 AND code GLOB '[0-9]*' AND length(code) = 13",
    )
    .fetch_all(&pool)
    .await
    .expect("load barcodes");

    let mut used_codes: HashSet<String> = rows.iter().map(|(_, code)| code.clone()).collect();
    let mut fixed = 0;

    for (id, code) in rows {
        let first12 = &code[..12];
        let correct_check = ean13_check_digit(first12);
        let correct_code = format!("{first12}{correct_check}");

        if correct_code == code {
            continue;
        }
        if used_codes.contains(&correct_code) {
            eprintln!(
                "  skipped {code}: corrected code {correct_code} collides with an existing barcode"
            );
            continue;
        }

        sqlx::query("UPDATE barcodes SET code = ?, version = version + 1, updated_at = strftime('%s','now') * 1000 WHERE id = ?")
            .bind(&correct_code)
            .bind(&id)
            .execute(&pool)
            .await
            .expect("update barcode checksum");

        used_codes.remove(&code);
        used_codes.insert(correct_code.clone());
        println!("  {code} -> {correct_code}");
        fixed += 1;
    }

    println!("Done: fixed {fixed} barcode(s).");
}
